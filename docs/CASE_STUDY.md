# Can Cloud9 finish the draft after one denial?

Open [worksheet 01](../samples/01-c9-g5.json). The archive entry is LOLTMNT02_411078, 2026-05-23 23:28:19, patch 16.10. Game 5 starts at 2–2 with 40 champions locked.

Cloud9 has first pick on red. The reconstructed last four picks are Dr. Mundo → Sejuani → Swain → Azir. Their order follows the team pick slots and first-pick flag. The dataset does not supply per-turn timestamps.

## Evidence available before Game 1

Before 2026-05-23 20:10:31 there are 55 Cloud9 games and 48 FlyQuest games. Count openings where Neeko was available under Fearless rules, including games where she was later banned.

| FlyQuest | Picks / openings | Source game IDs |
|---|---:|---|
| G1–2 | 1 / 30 | LOLTMNT01_366087 |
| G3–5 | 3 / 7 | LOLTMNT01_358010, LOLTMNT02_380920, LOLTMNT02_391955 |

Review the games before reacting to the difference. The later sample is small.

## Which pair to practice

Start with Sejuani + Swain, Poppy + Swain, Trundle + Ahri. These are practice examples. Only match records come from the archive. The seven names across active and paused drills define both columns.

Of 21 ban pairs, 19 leave a listed finish and 5 survive any one denial. [Worksheet 02](../samples/02-vi-lissandra.json) adds Vi + Lissandra and covers 13. Totals count cases with equal weight. They do not estimate a win rate.

| One extra drill | Prior role picks | Prior joint picks | After bans | First, 1 denial | Second, 1 denial | Second, 2 denials |
|---|---:|---:|---:|---:|---:|---:|
| Vi + Lissandra | 4 and 0 | 0 / 55 | 21 | 13 | 6 | 0 |
| Sejuani + Ahri | 6 and 1 | 0 / 55 | 20 | 7 | 12 | 0 |
| Vi + Swain | 4 and 0 | 0 / 55 | 19 | 6 | 12 | 3 |

A zero for one role warrants a scrim test. **Both roles seen** limits suggested additions to pairs with prior appearances in each role. It keeps the same scenarios.

| Rival bans | Original | With Vi + Lissandra |
|---|---|---|
| Ahri + Lissandra | exposed | exposed |
| Ahri + Poppy | exposed | covered |
| Ahri + Sejuani | exposed | covered |
| Ahri + Swain | broken | exposed |
| Ahri + Trundle | exposed | covered |
| Ahri + Vi | exposed | exposed |
| Lissandra + Poppy | covered | covered |
| Lissandra + Sejuani | covered | covered |
| Lissandra + Swain | exposed | exposed |
| Lissandra + Trundle | exposed | exposed |
| Lissandra + Vi | covered | covered |
| Poppy + Sejuani | exposed | covered |
| Poppy + Swain | exposed | covered |
| Poppy + Trundle | exposed | covered |
| Poppy + Vi | covered | covered |
| Sejuani + Swain | exposed | covered |
| Sejuani + Trundle | exposed | covered |
| Sejuani + Vi | covered | covered |
| Swain + Trundle | broken | exposed |
| Swain + Vi | exposed | exposed |
| Trundle + Vi | exposed | exposed |

Broken means no pair survives bans. Exposed means one targeted pick can cut all remaining lines. Covered means we can still complete a pair.

## Should we save Sejuani?

[Worksheet 03](../samples/03-sejuani-g4.json) replaces Wukong with Sejuani in Game 4. Holding other actions and results fixed, compare the 15 ban pairs legal in both branches. Coverage shrinks from 3 to 1. Sejuani cannot be banned in the alternate history because she was already played.

Lost coverage on Lissandra + Poppy, Poppy + Vi. This comparison says nothing about whether Game 4 would have ended the same way.

## Reproduction

Run **Case study** in PyCharm or run **python -m tools.case_study --check**. Python enumerates replies independently of the TypeScript coverage shortcut.

Adapted from [ChainCC 2026](https://chaincc.lol/free/data) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [methods](METHOD.md) and [credits](../THIRD_PARTY.md).
