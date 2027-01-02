# Last Two

**Not another draft dashboard—a Fearless draft room that tells coaches which two bans break a Game 5 plan and which one extra practice pairing keeps the draft alive.**

Category 2 · League of Legends · Macro Scouting & Draft Management System · [Live Demo](https://waysyou.github.io/Last-Two/) · [GitHub](https://github.com/Waysyou/Last-Two)

## Inspiration

It is Game 5, tied 2–2. Forty champions are locked. Cloud9 needs a jungler and a mid laner, and FlyQuest gets one pick before Cloud9's double turn. A spreadsheet tells you who is left. It cannot tell you which **one pairing to practice tonight** so a single targeted ban or steal does not collapse the entire plan.

## What it does

**Last Two 2.0** opens on a zero-click **Coach Console**—four key metrics, a 21-pair upper-triangle risk grid, `G4` Fearless lock badges, dynamic turn-12 Game 5 accuracy (`54%`, `n=59`), and a single-click Swain denial check—before opening the full offline workspace:

- **Coach Console & full 20-turn draft**: See wipeout ban pairs immediately, test the Swain denial in one click, or click **Open draft** to step through all 20 turns of BO3/BO5 Fearless drafts with independent map side and pick priority, multilingual search (`J4`, `MF`, `TF`, `LB`, `ASol`, `TK`, CJK), undo/redo, branches and manual role pins.
- **Last Two counterfactual lab**: Enumerate every unordered pair of opposing phase-2 bans, simulate 0, 1 or 2 targeted denials, rank one extra practice drill, inspect newly guaranteed cases, and check **prior team role appearances** before committing scrim time.
- **Five-game Series planner**: Swap an earlier game pick (e.g. Game 4 Wukong → Sejuani) and compare coverage on the exact subset of legal ban pairs shared by both branches; reserve a Game 5 pair across all 50 slots via rectangular Hungarian matching.
- **Teams & Matchups scouting**: Separate pre-series team tendencies (with small-sample shift checks like FlyQuest Neeko 1/30 vs. 3/7), patch-aware pro lane matchups, and an independent EUW Master+ ranked dataset—plus opt-in OP.GG lookup links that never bundle scraped pages.
- **Stage-aware win-rate preview**: Inspect calibrated probability updates as picks arrive (previews never alter the draft), with explicit sample sizes and a separate warning for Game 5.
- **Exportable Brief & Library**: Type notes, print one-page A4 PDFs, export Markdown, keep 24 local snapshots and exchange JSON worksheets offline—including an optional local converter (`tools/grid_import.py`) for user-supplied GRID LoL series feeds (zero GRID data bundled or redistributed).

## Evidence & honesty

- **Pro win-rate model (ChainCC, 2017–2026-12-20)**: `94,057` valid games (`84,450` fit / `9,607` held-out 2026 test). Full-draft accuracy **63.30%** vs. **62.20%** team-only and **53.64%** blue-side baseline (`+1.09 pp`, 50-week bootstrap `[+0.41, +1.76]`). Game 5 (`n = 59`) is shown with an explicit uncertainty warning rather than full-sample accuracy.
- **Draft-stage prefix check (`n = 9,423` complete drafts)**: Turns 0–6 `62.25%` → Turn 12 `62.64%` → Turn 20 `63.37%`. Ban weights tuned to `0` on 2025 validation, so bans restrict legal pools without adding speculative win-rate shifts.
- **High-elo ranked matchups (Kaggle EUW1, MIT, `2026-10-24`–`2026-11-22`)**: `166,709` Master/GM/Challenger games kept (`28,023` test: `52.65%` side, `53.68%` role, `53.77%` role+pair). Kept strictly separate from pro team strength.
- **Causal replay check (`1,184` comparable views across 224 held-out series)**: Adding a fourth practice pair raised legal committed replies from **1,098** to **1,143** (Last Two) vs. **1,138** (frequency baseline); Game 5 (`n = 110`): `106 / 109 / 107`. We report the `5`-case gap conservatively rather than claiming universal superiority.

## How we built it

- **PyCharm 2024.2.1** anchors the Python data pipeline, archive parser, independent reply enumerator (`tools/oracle.py`), matchup builder and optional NumPy model trainers (`requirements-train.txt`), all exposed as shared Run configurations in `.run/` (defaulting to English, with a separate Chinese preview).
- **React 19 + TypeScript** run all draft logic, coverage checks, Hungarian slot matching and calibrated model inference locally in the browser. A single `12.06 MiB` (`12,641,388` bytes) offline HTML bundles data, fonts and 173 portraits with a strict SHA-256 CSP—zero accounts, keys, backend or client hooks.
- **Cross-checked verification**: `13` Python tests (`9` archive/oracle/case-study + `4` synthetic GRID importer), `36` TypeScript tests, `113,694` Python↔TS stage parity checks (`max diff 1.36e-6`), `20` WCAG axe-core views (`0` violations), `60` responsive layout checks, and BO3/BO5 played manually to deciding games (60/100 actions). Codex and local terminal tools assisted development.

## What we learned

1. **Red side can pick first.** Separating map side from `first_pick` flips which drill matters most (`Vi + Lissandra` leads picking first, `13/21`; `Sejuani + Ahri` leads picking second with one denial, `12/21`, with prior joint count `0/55`).
2. **Counterfactuals need shared legal domains.** Swapping G4 Wukong for Sejuani leaves 15 ban pairs legal in both branches (coverage `3 → 1`).
3. **Causal replay exposes hidden assumptions.** Locking a second-pick response before seeing the opponent's actual choice removed `68` conflicting perspectives and narrowed the gap between ordering heuristics—preventing overclaiming.

## Next validation

Run two timed preparation tasks with LoL coaches/analysts on the same archived series: measure time to find a breaking ban pair, rate of illegal Fearless reservations, and whether staff can explain the fallback without opening a spreadsheet. The local GRID `.jsonl.zst` importer is already implemented in `tools/grid_import.py`; future validation may test additional authorized team feeds with zero GRID data retained or redistributed.

## Sources & legal

Match data adapted from [ChainCC](https://chaincc.lol/free/data) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). EUW ranked evaluation uses [heyitsfahd/lolgamesdataset](https://www.kaggle.com/datasets/heyitsfahd/lolgamesdataset) (MIT). Champion names and portraits come from [Riot Data Dragon](https://developer.riotgames.com/docs/lol#data-dragon) `16.24.1` (compared with `16.10.1`). OP.GG links are live outbound references only. Original code is MIT-licensed ([LICENSE](../LICENSE)).

Last Two isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
