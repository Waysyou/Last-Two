"""Create portable, web and source archives from an explicit set of files."""

import hashlib
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from run import check
from tools.case_study import DOC, generate
from tools.oracle import ROOT, audit_archive

RELEASE = ROOT / "release"


def write_zip(name: str, files: dict[str, Path]):
    out = RELEASE / name
    entries = {}
    for member, path in sorted(files.items()):
        actual = path.resolve(strict=True)
        if not actual.is_relative_to(ROOT) or not actual.is_file() or path.is_symlink():
            raise ValueError(f"Unexpected path {path.name}")
        if ".." in Path(member).parts or Path(member).is_absolute() or "\\" in member:
            raise ValueError(f"Unsafe member {member}")
        if any(
            p in {".cache", ".idea", ".venv", ".git", "node_modules", "__pycache__"}
            or p.startswith(".env")
            or "private" in p.lower()
            for p in Path(member).parts
        ):
            raise ValueError("Unexpected local asset")
        entries[member] = actual
    temporary = out.with_suffix(".zip.tmp")
    with ZipFile(temporary, "w", compression=ZIP_DEFLATED, compresslevel=7) as archive:
        for member, actual in entries.items():
            z = ZipInfo(member, date_time=(2027, 1, 1, 0, 0, 0))
            z.create_system = 3
            z.external_attr = 0o100644 << 16
            archive.writestr(z, actual.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=7)
    with ZipFile(temporary) as archive:
        if archive.testzip() or set(archive.namelist()) != set(entries):
            raise ValueError("Archive check failed")
        for member, actual in entries.items():
            if archive.read(member) != actual.read_bytes():
                raise ValueError(f"Mismatch in {member}")
    temporary.replace(out)
    print(name, len(files), "files", hashlib.sha256(out.read_bytes()).hexdigest()[:16])


def build():
    check()
    audit_archive()
    if DOC.read_text(encoding="utf-8") != generate():
        raise ValueError("Update the case study after reviewing the new inputs")
    index = ROOT / "dist" / "index.html"
    portable = RELEASE / "Last-Two.html"
    if index.read_bytes() != portable.read_bytes():
        raise ValueError("Portable and deployment versions differ")
    champions = json.loads((ROOT / "web/data/champions.json").read_bytes())
    originals = [
        "LICENSE",
        "THIRD_PARTY.md",
        "README.md",
        "AI_SHOWCASE.md",
        ".gitattributes",
        ".gitignore",
        "run.py",
        "package.json",
        "package-lock.json",
        "tsconfig.json",
        ".prettierrc.json",
        "pyproject.toml",
        "requirements-train.txt",
    ]
    files = [ROOT / file for file in originals]
    for pattern in (
        ".run/*.run.xml",
        "src/*.ts",
        "src/*.tsx",
        "src/*.css",
        "tests/*.ts",
        "tests/*.py",
        "tests/*.mjs",
        "tools/*.py",
        "tools/*.ts",
        "tools/*.mjs",
        "docs/*.md",
        "docs/*-report.json",
        "docs/replay-check.json",
        "docs/START-HERE.txt",
        "docs/screens/*.png",
    ):
        files.extend(ROOT.glob(pattern))
    files = [p for p in files if p.name != "使用说明.md"]
    files.extend(ROOT / "web/data" / f"{name}.json" for name in ("audit", "champions", "games", "lanes", "roles", "model", "prefix", "ranked"))
    files.extend(ROOT / "web/icons" / (c["id"] + ".png") for c in champions)
    samples = {f"samples/{p.name}": p for p in (ROOT / "samples").glob("0[1-4]-*.json")}
    if len(samples) != 4:
        raise ValueError("Expected 4 sample plans")
    files.extend(samples.values())
    src = {"Last-Two/" + f.relative_to(ROOT).as_posix(): f for f in files}
    if len(src) != len(files):
        raise ValueError("Duplicate source member")
    notices = ROOT / "dist" / "THIRD-PARTY-LICENSES.txt"
    write_zip("Last-Two-Source.zip", src)
    write_zip("Last-Two-Web.zip", {"index.html": index, notices.name: notices})
    standalone = {
        "Last-Two.html": portable,
        "START-HERE.txt": ROOT / "docs" / "START-HERE.txt",
        "使用说明.md": ROOT / "docs" / "使用说明.md",
        "LICENSE": ROOT / "LICENSE",
        notices.name: notices,
        **samples,
    }
    write_zip("Last-Two-Offline.zip", standalone)


if __name__ == "__main__":
    build()
