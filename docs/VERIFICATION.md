# Verification (v2.0.0)

All checks below target the offline v2.0.0 build and bundled data snapshot with no live game client, external runtime API or private team data. Reference machine: Windows, Python 3.13.5 (`.venv` with optional `numpy==2.5.2`), Node.js 24.16.0 and headless Microsoft Edge.

| Check | Result and scope |
| --- | --- |
| Python unittest | **13 / 13 passed** (`9` archive/oracle/case-study tests + `4` synthetic GRID importer tests covering red-first priority, aliases, undo/rollback, multi-session selection, `draftActions` fallback, string `format` / list `roles`, Fearless rejection and non-standard order rejection). Also smoke-tested locally against one real official GRID LoL BO3 feed (`2885344`, 3 games × 20 turns, decoded cleanly via `src/validate.ts`), then deleted immediately with zero GRID data retained. |
| Oracle & case study | **Passed**. Verified `(2841, 1118, 173)` replay archive; exact agreement across `base`, `+VL`, `+SA`, `+VW` (`19/21`, `5/21`, `6/21`, `0/21` base) and Game 4 swap (`3 → 1 / 15`). |
| Training imports (`.venv`) | **Passed** with `numpy==2.5.2` (`requirements-train.txt`): `tools.train`, `tools.ranked`, `tools.stages` and `tools.matchups` all import cleanly. |
| TypeScript & unit tests | **36 / 36 passed** (`tsc --noEmit` + `tsx --test`). Covers draft turns, all 2,841 replays from both perspectives, role-override persistence across reveal/rewind, visible-only auto-books, prefix prediction & missing-history suppression, causal commitment order, and import fail-closed checks. |
| Python ↔ TS parity (`audit:model`) | **Passed**. Checked **5,414** full-draft predictions and **113,694** stage-by-stage predictions across `5,682` turn perspectives; `bad: 0`, `errs: 0`, max absolute error `1.36e-6`. |
| Browser end-to-end (`tests/browser.mjs`) | **Passed** (no page errors, no outside requests). BO3 (60 manual actions / 30 distinct picks) and BO5 (100 manual actions / 50 distinct picks) played to deciding games; 60 layout checks across both languages, portrait loading, print previews, imports/exports and invalid-import isolation. |
| Accessibility (`npm run a11y`) | **0 violations across 20 views/dialogs** (`practice`, `denied`, `solution`, `draft`, `stage`, `lab`, `series`, `scout`, `matchups`, `latest`, `position`, `model`, `sources`, `brief`, `new`, `archives`, `library`, `help`, `book`, `impact`) under `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` via axe-core. |
| Proof export (`npm run proof`) | Exports genuine EN + ZH screenshots across Practice, Draft, Lab, Comparison, Scout, Matchups, Model, Series, Five-games and Answer plus A4 Coach PDFs & Markdown briefs from the bundled HTML after importing all four sample JSONs. |
| Demo capture dry run (`tools/record.mjs`) | **Passed**: `Checked 18 scenes, 38 clicks` (English default Practice landing, denial, full board, scouting, Last Two matrix, comparison, priority flip, G4 swap, series reservation, estimate modal, method modal and brief note). |

## Statistical & causal validation summaries

| Experiment | Held-out sample | Result |
| --- | --- | --- |
| Pro win-rate model ([model-report.json](model-report.json)) | 2026 (`n = 9,607`, fit on `2017–2025` `84,450` valid games) | Blue `53.64%` → Team `62.20%` → Full `63.30%` (`+1.09 pp`, 50-week bootstrap `[+0.41, +1.76]`). Game 5 (`n = 59`): Team `61.02%` vs. Full `52.54%` (flagged separately). |
| Draft-stage prefix estimator ([prefix.json](../web/data/prefix.json)) | 2026 complete pick/ban (`n = 9,423`) | Turns 0–6 `62.25%` → Turn 12 `62.64%` → Turn 20 `63.37%`; ban weights tuned to `0` on 2025 validation. |
| EUW Master+ ranked matchups ([ranked-report.json](ranked-report.json)) | `2026-11-18` to `2026-11-22` (`n = 28,023`, kept `166,709` total) | Side `52.65%` → Role `53.68%` → Role+pair `53.77%` (logloss reduction `0.000666`). Match-level ranks only; no patch IDs. |
| Causal replay check ([replay-check.json](replay-check.json)) | Latest 224 series (`1,252` views, `68` anchor conflicts excluded → `1,184` comparable) | Base 3 pairs `1,098`, +Last Two 4th pair `1,143`, +frequency 4th pair `1,138`. Game 5 (`n = 110`): `106 / 109 / 107`. Extra pair clearly helps; 5-case ordering gap is inconclusive. |

## Local reproduction

```sh
npm ci
python run.py --rebuild --check
npm run samples
python -m unittest discover -s tests -v
python -m tools.oracle
python -m tools.case_study --check
npm test
npm run audit:model
npm run qa
npm run a11y
npm run proof
python -m tools.package
```

To re-run the optional training scripts in `.venv`, install `requirements-train.txt` first. The browser scripts default to installed Microsoft Edge with networking disabled; set `LT_BROWSER=chromium` for Playwright Chromium or `LT_URL` to test a served build. `tools/package.py` verifies zip integrity, member byte equality and exact equality between `dist/index.html` and `release/Last-Two.html`.

## Limits

- Checks verify legal transitions, parity, layout, accessibility rules and historical hold-out metrics. They do **not** claim coaching adoption, measured time savings, tournament eligibility or scrim outcomes.
- Mobile sizes are headless browser viewports (`320`–`390` px); physical phones, Safari and Firefox were not tested.
- Automated axe checks do not replace a manual screen-reader audit.
- Reconstructed draft order interleaves per-team slots without event-level timestamps.
- The demo video uses a scripted browser cursor and generated English narration over footage of the real offline application.
