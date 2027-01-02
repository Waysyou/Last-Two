# PyCharm workflow

The project was developed and verified in **PyCharm 2024.2.1** on Windows. PyCharm's Python tooling anchors the parts of the product where silent mistakes would break trust: archive parsing, priority/turn order, independent reply enumeration, matchup preparation, and statistical model fitting. The Python and TypeScript implementations are kept separate so they cross-check each other. Codex and local terminal tools assisted development, bundling and browser verification.

## Reproduce locally

1. Open the directory containing `run.py` in PyCharm. Select a Python 3.11+ interpreter (reference machine: CPython 3.13.5 in `.venv`).
2. **Runtime & bundling require only the Python standard library.** Install the optional training dependency only if you want to re-fit the models or draft-stage estimator:
   ```sh
   pip install -r requirements-train.txt
   ```
   (`numpy==2.5.2`; if your `.venv` was created without pip, run `python -m pip --python .\.venv\Scripts\python.exe install --only-binary=:all: -r requirements-train.txt`.)
3. Run `npm ci` in the project terminal (reference: Node 24.16.0 / npm 11).
4. Use the shared XML definitions under **Run** (stored in [.run](../.run/)). Each configuration also maps to a plain terminal command.

| Configuration | Command | Purpose |
| --- | --- | --- |
| **Last Two** | `python run.py --lang en` | Open the portable build in **English** (default) |
| **Chinese preview** | `python run.py --lang zh` | Open the portable build in Chinese |
| **Judge preview** | `python run.py --serve --lang en` | Serve `dist/` on `127.0.0.1:8765` in English |
| **Build and check** | `python run.py --rebuild --check` | Type-check, bundle, verify CSP script SHA-256 and 173 portraits |
| **Archive tests** | `python -m unittest discover -s tests -v` | Run 13 Python unit tests (`9` archive/oracle/case-study + `4` synthetic GRID importer) |
| **Case study** | `python -m tools.case_study --check` | Independently recompute the 21-row decision table and verify public match IDs |
| **Prepare data** | `python -m tools.prepare` | Optional refresh of ChainCC 2026 replay tables and catalogue |
| **Import GRID series** | `python -m tools.grid_import <file>` | Convert a local GRID LoL `.jsonl` / `.jsonl.zst` feed to a `last-two/1` worksheet (zero data bundled) |
| **Build matchups** | `python -m tools.matchups` | Rebuild pro same-role matchups and weekly as-of role snapshots |
| **Train pro model** | `python -m tools.train` | Re-fit the 2017–2026 pro win-rate model (optional NumPy) |
| **Check draft stages** | `python -m tools.stages` | Re-calibrate draft-stage prefix multipliers on 2025 and score 2026 (optional NumPy) |
| **Train ranked model** | `python -m tools.ranked` | Re-fit the independent EUW Master+ matchup model (optional NumPy) |

Never commit `.cache/`, personal `.idea/` state or private coaching notes. `.run/*.run.xml` stays checked in so judges can reproduce every workflow cleanly.

## One diagnostic path

Open [test_archive.py](../tests/test_archive.py) and step from `test_replay` into [prepare.py](../tools/prepare.py). Confirm that `first_pick` is separated from map side (`Blue`/`Red`): in Cloud9 vs FlyQuest Game 5 (May 23, 2026), Cloud9 is red **and** picks first, giving the closing order **Dr. Mundo → Sejuani → Swain → Azir**. Then inspect `turns` in [case_study.py](../tools/case_study.py) and compare with [lasttwo.ts](../src/lasttwo.ts) via `npm run audit:model`.

The JetBrains/Python runner passes **13 tests**, and all four training/analysis modules import cleanly with `numpy==2.5.2` inside `.venv`. See [VERIFICATION.md](VERIFICATION.md) for the complete test matrix and honest scope limits.
