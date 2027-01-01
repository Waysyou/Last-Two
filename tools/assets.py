"""Fetch the documented Data Dragon assets for this non-commercial coaching app."""

import concurrent.futures
import json
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CDN = "https://ddragon.leagueoflegends.com/cdn/"
VERSION = "16.24.1"
SPRING = "16.10.1"
HEADERS = {"User-Agent": "LastTwo-DatasetFetcher/0.1 (public data download; non-commercial)"}


def fetch(url: str, path: Path, signature: bytes = b"") -> Path:
    if path.is_file() and path.read_bytes().startswith(signature):
        return path
    path.parent.mkdir(parents=True, exist_ok=True)
    for attempt in range(3):
        try:
            with urllib.request.urlopen(
                urllib.request.Request(url, headers=HEADERS), timeout=24
            ) as resp:
                contents = resp.read()
            if not contents or not contents.startswith(signature):
                raise ValueError(f"Unexpected data for {path.name}")
            path.write_bytes(contents)
            return path
        except (OSError, ValueError):
            if attempt == 2:
                raise
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError("fetch failed")


def catalogue(locale: str, version: str = VERSION) -> dict:
    url = f"{CDN}{version}/data/{locale}/champion.json"
    data = json.loads(fetch(url, ROOT / ".cache" / (version + locale + ".json"), b"{").read_bytes())
    if data["version"] != version:
        raise ValueError("Unexpected patch")
    return data["data"]


def save_icon(champion: str):
    target = ROOT / "web" / "icons" / f"{champion}.png"
    return fetch(f"{CDN}{VERSION}/img/champion/{target.name}", target, b"\x89PNG\r\n\x1a\n")


if __name__ == "__main__":
    champs = catalogue("en_US")
    catalogue("zh_CN")
    catalogue("en_US", SPRING)
    missing = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
        for future in concurrent.futures.as_completed([executor.submit(save_icon, c) for c in champs]):
            try:
                future.result()
            except (OSError, ValueError) as exc:
                missing.append(str(exc))
    print(f"Data Dragon {VERSION}: {len(champs) - len(missing)}/{len(champs)} portraits")
    if missing:
        raise RuntimeError(missing)
