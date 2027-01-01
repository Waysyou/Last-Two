"""Launch the portable Last Two build from PyCharm or a terminal (stdlib only)."""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import re
import shutil
import subprocess
import sys
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SITE = ROOT / "dist"
APP = SITE / "index.html"


def build() -> None:
    npm = shutil.which("npm.cmd" if sys.platform.startswith("win") else "npm")
    if not npm:
        raise SystemExit("Install Node.js with npm, or open the portable Last-Two.html release.")
    if not (ROOT / "node_modules" / "esbuild").is_dir():
        subprocess.run([npm, "ci", "--no-audit", "--no-fund"], cwd=ROOT, check=True)
    subprocess.run([npm, "run", "build"], cwd=ROOT, check=True)


def check() -> None:
    if not APP.is_file():
        raise SystemExit("No build found. Run python run.py --rebuild --check")
    body = APP.read_text(encoding="utf-8")
    digest = re.search(r"script-src 'sha256-([a-zA-Z0-9/+]+=*)'", body)
    start, end = body.find("<script>"), body.find("</script>")
    if not digest or start < 0 or end <= start or body.count("</script>") != 1:
        raise SystemExit("Missing application script or content security policy.")
    data = body[start + len("<script>") : end].encode("utf-8")
    calculated = base64.b64encode(hashlib.sha256(data).digest()).decode()
    if calculated != digest.group(1):
        raise SystemExit("Application script differs from the build. Rebuild before running.")
    portraits = body.count("data:image/png;base64,")
    if portraits != len(json.loads((ROOT / "web/data/champions.json").read_text(encoding="utf-8"))):
        raise SystemExit("Portrait count does not match the catalogue.")
    print(f"Verified portable build: {portraits} portraits, {APP.stat().st_size / 1048576:.2f} MiB")


def serve(port: int, lang: str, launch: bool) -> None:
    handler = partial(SimpleHTTPRequestHandler, directory=str(SITE))
    with ThreadingHTTPServer(("127.0.0.1", port), handler) as server:
        url = f"http://127.0.0.1:{server.server_port}/?lang={lang}"
        print(url + "  (Ctrl+C to stop)", flush=True)
        if launch:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


def main() -> None:
    parser = argparse.ArgumentParser(description="Last Two / Fearless Draft Room")
    parser.add_argument("--rebuild", action="store_true", help="Type-check and bundle the app")
    parser.add_argument("--check", action="store_true", help="Verify the build and exit")
    parser.add_argument("--serve", action="store_true", help="Serve the dist folder on loopback")
    parser.add_argument("--port", type=int, default=8765, help="Use 0 to select an available port")
    parser.add_argument("--lang", choices=("zh", "en"), default="en")
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    if args.rebuild or (not APP.exists() and not args.check):
        build()
    check()
    if args.check:
        return
    if args.serve:
        serve(args.port, args.lang, not args.no_browser)
    else:
        url = APP.as_uri() + "?lang=" + args.lang
        print(url)
        if not args.no_browser:
            webbrowser.open(url)


if __name__ == "__main__":
    main()
