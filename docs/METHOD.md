# How Last Two makes a recommendation

The unit of analysis is **a finish the coach is prepared to play**. The coach chooses two roles, usually the two spots still open after six picks, and writes down acceptable pairs. Every result can be traced to a turn or a pair of bans.

## 1. Reconstruct the draft

[ChainCC](https://chaincc.lol/free/data) supplies two 2026 tables. [Python](../tools/prepare.py) joins a pair of opposing team records to the ten player positions, verifies agreement on match metadata, winner, first selection and champion sets, then indexes the per-team pick and ban slots. For a series prefix we require consecutive game numbers, the same competition, split, playoff flag, patch and team pair, and a gap greater than zero and below 12 hours between consecutive games. Game 1 resets the group. A gap prevents using dependent later games.

Of 2,855 games from 11 competitions, 2,841 pass. One repeated a champion, six had a missing champion or ban, six lacked the required earlier prefix and one reused a prior pick. The [build audit](../web/data/audit.json) records totals. There are 1,118 observed starts. They need not be complete series. BO3 or BO5 is inferred from the observed prefix. A short record may have belonged to a longer series.

The side taking first pick is **A**, from the source's `first_pick` field. Map side remains separate, consistent with [First Selection](https://lolesports.com/en-US/news/season-start-2026-lol-esports). The inferred twenty-turn template is below.

| Turns | Phase | Acting sides |
| --- | --- | --- |
| 1–6 | First bans | A B A B A B |
| 7–12 | First picks | A B B A A B |
| 13–16 | Second bans | B A B A |
| 17–20 | Closing picks | B A A B |

The source records each team's slot order, without individual turn timestamps. The app interleaves those slots. It never carries ordinary bans into the next game. All earlier picks from both teams are unavailable to both sides for subsequent picks and bans. Each side and its pick priority can be changed independently between games. A majority ends the series.

## 2. Freeze the question

Take the first 12 turns or the visible opening so far. Retain previous locks and any of our already entered second-phase bans. Treat the two opposing second bans as variables. Remove unavailable heroes from the union of **all** listed pairs, including disabled drills. Explicit role assignments override estimated positions. A hero already secured in a requested position cannot be banned or stolen and forces that column of each remaining pair.

Enumerate each unordered pair of different bannable heroes in this set once. A matrix with seven names displays 42 mirrored active cells and counts 21 cases. No relative likelihood is assigned. An off-list observed ban can be inspected separately. Results for the actual later picks appear in **Board trace**. A role mismatch is signalled in the lab. A user can generate another list for the open roles.

## 3. Check the final four turns

Treat a surviving pair as an edge between its two heroes. A **broken** case has no edge left after bans. **Exposed** means the opponent can stop every planned finish. **Covered** means there is a legal way to complete a listed pair regardless of permitted targeted denials. We assume the other positions can be filled.

- When our side has first pick, the rival acts once before our consecutive choices. One denial defeats every line exactly when a single unheld hero belongs to every surviving pair.
- When our side picks second, we select one endpoint before the rival picks twice. We must find an opener with more distinct available partners than the allowed denial budget. A secured endpoint lets us complete a remaining line immediately.
- Zero denials measures availability after bans alone. A one-denial budget when we pick second is a restricted scenario. Two permits both opposing picks to target the plan. Opponent proficiency and composition fit are outside this worst-case calculation.

The [TypeScript decision](../src/lasttwo.ts) is checked against explicit move enumeration in the [tests](../tests/core.test.ts) and a separate [Python implementation](../tools/oracle.py). See the [21-row decision record](CASE_STUDY.md).

## 4. Choose a practice session

Enable one additional listed pair at a time while keeping the same pool. Rank by covered cases, then by cases still open after bans, then original list order. The detail view separates new guarantees from reopened but vulnerable options. **Both roles seen** restricts suggestions to pairs with prior team picks in each position. It does not remove bans or rewrite the active book. Prior joint appearances are displayed separately.

The featured Cloud9 example is deliberately hand-authored. Only the played draft and its results are historical. Other archive loads generate editable examples for the open roles using earlier pair counts, individual role counts and a diversity penalty. At turn zero they start with jungle and mid. Suggested positions use an assignment over at most 120 permutations. Season-wide usage tags and manual defaults are static catalogue metadata, so these exercises are unsuitable for a leakage-free win prediction benchmark.

## 5. Carry the cost into the series

[Series planning](../src/planner.ts) solves a maximum-weight assignment over both teams and all remaining slots, using the rectangular Hungarian algorithm with an empty fallback for each slot. Real picks and manual pins are fixed. Current bans disallow a pick in their own game only. The score favors filled positions, then observed team-role use, logarithmic pick counts and role tags with a small earlier-game preference. A strict filter requires observed team use. An unresolved manual conflict stays visible until repaired.

A [past-pick swap](../src/branches.ts) keeps the score and other entered actions fixed. It rejects collisions with earlier picks and later actions. Coverage comparisons use only ban pairs legal in both histories. This measures a planning trade-off under a stated assumption. It cannot recover unobserved game results.

## 6. Read scouting counts

In replay mode, team statistics stop **before the series opened**. A manual series uses the full included sample. G1–2 and G3–5 denominators count openings where earlier Fearless locks and the catalogue allowed the champion. A late-ban denominator also requires the hero to have reached turn 13. The shift plot needs at least five eligible games on each side and three total events. Point differences are percentage points. Open a row to inspect source IDs and drafts.

First dragon, first tower and gold difference at 15 use their own nonmissing samples. Tiny denominators, changes in patch, schedule, roster and opponent quality can all distort these observations. The tool does not infer causation, vision paths, or win probabilities.

## 7. Pro win-rate model (`tools/train.py`)

To separate *team strength* from *draft value*, `tools/train.py` fits two strictly forward logistic regression models on annual [ChainCC](https://chaincc.lol/free/data) team tables (`2017` through `2026-12-20`; `94,057` valid out of `96,317` total games; `2,180` missing team identity, `42` conflicting result, `26` duplicate pick, `12` conflicting team). No in-game statistics are ever read.

- Hyperparameters and lookback window are selected strictly on `2025` (`n = 9,564`). Final models fit on `2017–2025` (`n = 84,450`) and evaluate once on `2026` (`n = 9,607`).
- Held-out 2026 scores ([model-report.json](model-report.json)): blue-side baseline `53.64%` (`0.6905` logloss), team + side `62.20%` (`0.6468`), full draft + team **`63.30%`** (`0.6413`, `+1.09 pp`, 50-week bootstrap `[+0.41, +1.76]`).
- Small subsets are displayed with explicit warnings: on Game 5 (`n = 59`), full-draft accuracy is `52.54%` vs. `61.02%` team-only (`logloss reduction 0.0014`, 95% CI `[-0.0238, +0.0243]`).

## 8. Draft-stage prefix estimator (`tools/stages.py`)

A full-draft model must not be applied blindly to half-built drafts. `tools/stages.py` calibrates two multipliers (pick score weight and opposing-option removal weight) on `2025` complete pick/ban games (`n = 9,359`) and evaluates them on `2026` (`n = 9,423`).

- Ban weights tuned to `0` on 2025 validation, so bans update available combinations rather than adding speculative win-rate shifts.
- Accuracy moves from `62.25%` (turns 0–6) to `62.64%` (turn 12, 3 picks per team) and `63.37%` (turn 20). Python and TypeScript agree on all **113,694** checked stage predictions (`max error 1.36e-6`).

## 9. Matchups & independent EUW ranked model (`tools/matchups.py`, `tools/ranked.py`)

- **Pro lane comparisons (`web/data/lanes.json`, `roles.json`)**: Uses verified 10-player pro lineups with matching opposite-signed `golddiffat15` records and strictly prior weekly decaying role snapshots. Current-patch counts and broader recent-patch counts are shown separately.
- **High-elo ranked data (`web/data/ranked.json`, [ranked-report.json](ranked-report.json))**: Independently downloads and filters Kaggle `heyitsfahd/lolgamesdataset` v1 (MIT, EUW1 `2026-10-24`–`2026-11-22`, match-level `MASTER`/`GRANDMASTER`/`CHALLENGER` labels, ≥ 10 min → `166,709` games). On held-out dates (`2026-11-18`–`2026-11-22`, `n = 28,023`), accuracy is `52.65%` side, `53.68%` role, and `53.77%` role+pair (`logloss reduction 0.000666`). Because individual player ranks and exact patch IDs are absent, ranked data is never mixed into pro team strength. OP.GG links are live outbound references only.

## 10. Strict causal replay check (`tools/replay-check.ts`)

Counting surviving pairs *after* viewing an opponent's later pick overstates real-time usability for the team picking second. `tools/replay-check.ts` locks our commitment **before** revealing the rival's actual picks on the latest 224 held-out series (`1,252` perspectives, [replay-check.json](replay-check.json)).

- Excluding `68` perspectives where our committed hero collided with the rival's actual pick leaves **`1,184` comparable views**: original 3 pairs `1,098`, +Last Two 4th pair `1,143`, +frequency 4th pair `1,138`.
- On Game 5 (`n = 110` comparable, `6` conflicts excluded): `106`, `109`, and `107`.
- **Interpretation**: Adding a fourth backup pair consistently helps, while the 5-case gap between Last Two and frequency ordering is small and does not establish general superiority.

## Rebuild the data

The included snapshot is sufficient to run. To refresh from public sources or retrain locally (optional `requirements-train.txt` = `numpy==2.5.2`):

```sh
python -m tools.assets
python -m tools.prepare
python -m tools.matchups
python -m tools.train
python -m tools.stages
python -m tools.ranked
python -m tools.oracle
npm run samples
python -m tools.case_study
python -m unittest discover -s tests -v
npm run build
npm test
npm run audit:model
npm run audit:replay
```

Names and portraits come from [Data Dragon](https://developer.riotgames.com/docs/lol#data-dragon) `16.24.1`. We compare with the `16.10.1` roster and exclude later additions on patches before `16.13`. This approximates historical membership without reproducing temporary tournament disables, balance patches or older artwork. [Source and license details](../THIRD_PARTY.md).
