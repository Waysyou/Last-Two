# Last Two

[![CI](https://github.com/Waysyou/Last-Two/actions/workflows/ci.yml/badge.svg)](https://github.com/Waysyou/Last-Two/actions/workflows/ci.yml)
![License: MIT](https://img.shields.io/badge/license-MIT-69dfbd.svg)
![Offline Single HTML](https://img.shields.io/badge/runtime-offline%20%C2%B7%20no%20API%20key-2a2d31.svg)

**Not another draft dashboard. A Fearless draft room built around one coaching question: which two bans break your Game 5 plan—and which one extra pairing to practice tonight.**

[**Live Demo**](https://waysyou.github.io/Last-Two/) · [Case study](docs/CASE_STUDY.md) · [Method](docs/METHOD.md) · [PyCharm](docs/JETBRAINS.md) · [Verification](docs/VERIFICATION.md) · [中文指南](docs/使用说明.md) · [Credits](THIRD_PARTY.md)

![Last Two showing Cloud9's remaining jungle and mid combinations under each pair of bans](docs/screens/lab.png)

Cloud9 and FlyQuest enter Game 5 tied at 2–2. Forty champions are already locked. Poppy and Trundle are banned in rehearsal. What if FlyQuest also denies Swain?

Three example finishes collapse to zero. One additional drill—**Vi + Lissandra**—keeps a legal answer alive and lifts coverage against one targeted pick from **5 / 21 to 13 / 21** across the same ban pairs. The evidence panel immediately flags the catch: Cloud9 had **4** prior Vi jungle games and **0** Lissandra mid games across the 55 earlier games in the sample. Toggle **Both roles seen** to inspect **Sejuani + Ahri** (`7 / 21`, with prior role picks `6` and `1` and prior joint appearances `0 / 55`).

Version **2.0.0** opens on a zero-click **Coach Console** (four-metric strip, 21-pair upper-triangle risk grid, `G4` Fearless lock badges, dynamic turn-12 Game 5 accuracy of `54%`, `n=59`, and a single-click denial simulation), plus a strictly forward-validated **pro win-rate model** with **draft-stage prefix estimates**, **role/patch matchup lookups** backed by an independent **high-elo EUW ranked dataset**, and a **causal replay check** that keeps claims conservative.

This is an independent entry for the [Cloud9 × JetBrains hackathon, Category 2](https://cloud9.devpost.com/details/submission-specifics). Coverage counts draft scenarios, and win-rate estimates come with explicit sample sizes, patch context and Game 5 uncertainty warnings.

## Open it

Open the [**live hosted demo**](https://waysyou.github.io/Last-Two/) directly in your browser, or download the single portable **Last-Two.html** (`12.06 MiB`, `12,641,388` bytes) and double-click it offline. **Both default to English**; click **中文** at the top right for Chinese. No account, API key, installation or network connection is needed after loading.

To run from source, use Python 3.11+ and Node.js with npm. Development used Python 3.13.5 and Node.js 24.16.0. Runtime data, fonts and all 173 champion portraits are bundled.

```sh
npm ci
python run.py --rebuild --check
python run.py --serve --lang en
```

The launcher serves on [127.0.0.1:8765](http://127.0.0.1:8765/?lang=en). Use `--port 0` for a free port, `--lang zh` for Chinese, `--no-browser` for unattended checks, or omit `--serve` to open the built file directly. Retraining the statistical models is optional and uses `requirements-train.txt` (`numpy==2.5.2`); runtime and bundling use only the Python standard library.

To deploy online, serve `dist/` unchanged over HTTPS with `index.html` at the root. Do not minify or rewrite script bytes because the Content Security Policy validates the exact SHA-256 hash of the inline script.

## Reproduce the decision in 90 seconds

1. **Coach Console** opens on the tied Game 5 scenario (C9 is red **and** picks first) with four summary metrics, the 21-pair upper-triangle risk grid, `G4` Fearless lock badges and turn-12 G5 accuracy (`54%`, `n=59`). Click **Let FLY take Swain** to see zero surviving example lines, preview **Vi + Lissandra**, then click **Open draft**.
2. **Draft** starts after turn 12. Type `J4` to inspect the earlier lock, press Escape to clear, and open **Win estimate** at any turn to inspect the phase-specific probability estimate (previews never alter the draft).
3. **Scout** separates **Teams** (Neeko's 1/30 vs. 3/7 shift across stages before the series opened) and **Matchups** (pro patch/role evidence kept strictly separate from EUW Master+ ranked data, plus opt-in external OP.GG lookup links).
4. **Last Two** tests 7 champions (21 unordered ban pairs). Ban Swain + Trundle to break all active lines. Ban Poppy + Trundle and simulate a Swain denial, then add **Vi + Lissandra** to watch the 8 newly guaranteed cases appear. Toggle **Pick order** to see the best drill change.
5. **Series** swaps G4 Wukong for Sejuani across the 15 shared legal ban pairs (coverage 3 → 1), or forks at G1 to reserve a Game 5 pair across all 50 slots. Restore the G5 snapshot in **Library**, click **Reveal all**, add coaching notes in **Brief**, and export PDF or Markdown.

![Vi and Lissandra still available after Poppy and Trundle are banned and Swain is denied](docs/screens/answer.png)

## What is new in 2.0.0

- **Zero-click Coach Console (`src/Practice.tsx`)**: Immediately shows four key metrics, all 21 unique ban-pair cells in an accessible upper-triangle risk grid, `G4` lock badges on Fearless shifts, dynamic turn-12 Game 5 accuracy (`54%`, `n=59`), and a single-click Swain denial check before opening the full 20-turn workspace.
- **Strictly forward pro win-rate & draft-stage estimates (`tools/train.py`, `tools/stages.py`)**: Trained on 84,450 valid ChainCC pro games (`2017–2025`, out of 94,057 valid / 96,317 total through `2026-12-20`). On 2026 held-out games (`n = 9,607`), full-draft accuracy is **63.30%** vs. **62.20%** team-only and **53.64%** blue-side baseline. On `9,423` complete pick/ban test drafts, phase accuracy moves from **62.25%** (turns 0–6) to **62.64%** (turn 12) and **63.37%** (turn 20); Game 5 (`n = 59`) is flagged separately rather than borrowing full-sample accuracy.
- **Independent high-elo matchup layer (`tools/matchups.py`, `tools/ranked.py`)**: Separates pro patch-aware lane comparisons from **166,709** EUW Master/GM/Challenger games (`2026-10-24` to `2026-11-22`, Kaggle MIT dataset). Ranked test accuracy (`n = 28,023`): **52.65%** side, **53.68%** role, **53.77%** role+pair. External OP.GG links open live pages on click and supply no bundled or trained data.
- **Causal replay check (`tools/replay-check.ts`)**: Across the latest 224 series (`1,252` team perspectives, `68` anchor conflicts removed → `1,184` comparable), adding a 4th practice pair raised committed legal replies from **1,098** to **1,143** (Last Two) vs. **1,138** (frequency baseline); Game 5 (`n = 110`): `106 / 109 / 107`. Because the 5-case gap is small, docs claim only that adding a backup pair helps—not that our ranking universally beats frequency.
- **Role-override safety & English-default launcher**: Manual lane assignments survive reveal and rewind; automatic drills follow visible picks while manual lists stay intact; `run.py` and the main PyCharm run config default to English with a separate **Chinese preview** config.

## Use your own plan

- **New series**: BO3 or BO5, independent map side and pick priority, full 20 turns, manual role overrides, undo/redo, branches and results. Search accepts official names and shorthand (`J4`, `MF`, `TF`, `LB`, `ASol`, `TK`, CJK/Korean names).
- **Last Two**: Edit up to 16 pairs for any two roles; test 0, 1 or 2 denials where legal; jump from any cell straight to turn 17.
- **Series**: Rectangular Hungarian assignment over 50 slots with locked picks, manual reservations and conflict warnings.
- **Library**: Up to 24 local snapshots plus JSON import/export ([four example worksheets](samples/) included).
- **Optional local GRID import (`tools/grid_import.py`)**: Converts a locally held GRID LoL series feed (`.jsonl` or `.jsonl.zst`, with `zstandard`, Python 3.14 `compression.zstd`, or `zstd` CLI) into a `last-two/1` JSON worksheet preserving real turn order, UTC timestamps, rollback handling, and multi-session selection. No GRID data is bundled, downloaded or committed; import outputs default to `*.grid.json` (gitignored).

```sh
python -m tools.grid_import path/to/events_SERIES_grid.jsonl.zst
```

## Verify

```sh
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

`qa`, `a11y`, `proof` and `tools/record.mjs` use Playwright with installed Microsoft Edge by default (or `LT_BROWSER=chromium` after `npx playwright install chromium`). See [Verification](docs/VERIFICATION.md) for exact scope and limits.

## Implementation

| Area | Entry points |
| --- | --- |
| Python data preparation & independent oracle | [prepare](tools/prepare.py), [oracle](tools/oracle.py), [case study](tools/case_study.py) |
| Statistical models & matchups (optional NumPy) | [train](tools/train.py), [stages](tools/stages.py), [ranked](tools/ranked.py), [matchups](tools/matchups.py) |
| Turn order, validation & branching | [draft](src/draft.ts), [branches](src/branches.ts), [validate](src/validate.ts) |
| Last Two, causal check & practice view | [lasttwo](src/lasttwo.ts), [pressure](src/pressure.ts), [replay-check](tools/replay-check.ts), [Practice](src/Practice.tsx) |
| Five-game allocation & probability UI | [planner](src/planner.ts), [model](src/model.ts), [Outcome](src/Outcome.tsx), [LaneView](src/LaneView.tsx) |
| Offline React app & packaging | [App](src/App.tsx), [bundle](tools/bundle.mjs), [package](tools/package.py), [run](run.py) |

The replay archive contains **2,841** usable drafts from **1,118** series starts across 11 competitions (`107` Cloud9 games, through `2026-11-14`). Historical pro modeling uses **94,057** valid ChainCC games (`2017` to `2026-12-20`) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). High-elo ranked matchup evaluation uses **166,709** EUW games from [heyitsfahd/lolgamesdataset](https://www.kaggle.com/datasets/heyitsfahd/lolgamesdataset) (MIT). Champion assets come from [Riot Data Dragon](https://developer.riotgames.com/docs/lol#data-dragon) `16.24.1` (compared with `16.10.1`). See [THIRD_PARTY.md](THIRD_PARTY.md) and [LICENSE](LICENSE).

Last Two isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
