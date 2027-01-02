# Credits and scope of rights

The [MIT license](LICENSE) covers original Last Two code and writing. Third-party data, game assets, trademarks, fonts and libraries retain their respective terms.

## Match records (pro archive & outcome history)

ChainCC. League of Legends esports match dataset. [chaincc.lol/free/data](https://chaincc.lol/free/data) (accessed 2026-12-31).

Available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

- **2026 replay archive (`web/data/games.json`, `audit.json`, `lanes.json`, `roles.json`)**: Joined 2026 team and player tables by game and side, verified metadata/winner/first-selection/champion agreement, indexed ordered pick and ban slots, grouped consecutive series prefixes, and removed incomplete or conflicting records (`2,841 / 2,855` kept across 11 competitions through `2026-11-14`). Role hints use strictly prior weekly snapshots.
- **2017–2026 outcome & draft-stage history (`web/data/model.json`, `prefix.json`, `docs/model-report.json`)**: Parsed annual public team tables (`2017` through `2026-12-20`). Of `96,317` total games, `94,057` pass validation (`2,180` missing team identity, `42` conflicting result, `26` duplicate pick, `12` conflicting team). Raw CSV downloads stay in `.cache/` and are excluded from distribution. Keep this credit and change description when sharing adapted data. No endorsement is implied.

## High-elo EUW ranked matchup dataset

`heyitsfahd`. *LoLGamesDataset v1* (Kaggle, published 2026-12-02). [kaggle.com/datasets/heyitsfahd/lolgamesdataset](https://www.kaggle.com/datasets/heyitsfahd/lolgamesdataset).

Available under the **MIT License**. Only unique complete EUW1 matches carrying match-level `MASTER`, `GRANDMASTER`, or `CHALLENGER` labels and duration ≥ 10 minutes were kept (`166,709` games from `2026-10-24` to `2026-11-22`; SHA-256 `91cb32d3d24e9c300001efd03a34fb7a579c8d73ac7d93878e408f6a9d71dab4`). All player identities are dropped; only aggregated role/pair statistics and fitted weights are bundled in `web/data/ranked.json` and summarized in `docs/ranked-report.json`. Individual player ranks and exact patch IDs are unavailable in this source, so it is evaluated separately by date and never mixed into pro team strength.

## External links (not bundled or scraped)

The Matchups view includes opt-in outbound links to OP.GG live web pages (`op.gg` and `esports.op.gg`) so coaches can open current games in their own browser. **No OP.GG pages or scraped records are bundled, cached or used in training.**

## Champion catalogue

[Riot Data Dragon](https://developer.riotgames.com/docs/lol#data-dragon) provides champion identifiers, localized names and square portraits. The build uses the `16.24.1` catalogue and a `16.10.1` roster comparison. The icons under **web/icons**, the corresponding game content in **web/data**, and game assets visible in exports remain Riot Games property. Community abbreviations and role tags are lookup aids. Team names and player handles identify public match records. Last Two uses an original product mark.

Last Two isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

Review the [Riot general developer policy](https://developer.riotgames.com/policies/general) and [League developer policy](https://developer.riotgames.com/docs/lol#game-policy) before distribution. The developer is responsible for product registration, audit and rights clearance. This project is a preparation and replay tool with no live game or client integration.

## Bundled software

| Component | Purpose | Terms |
| --- | --- | --- |
| React, React DOM, Scheduler | User interface | MIT |
| Lucide React | Line icons | ISC and included notices |
| Inter variable | Latin labels | SIL Open Font License 1.1 |
| JetBrains Mono variable | Numeric data | SIL Open Font License 1.1 |
| NumPy (`requirements-train.txt`, optional) | Re-fitting statistical models locally | BSD-3-Clause (not bundled in HTML) |

Installed npm versions and development tools are pinned in **package-lock.json**. Bundling copies upstream license texts to **dist/THIRD-PARTY-LICENSES.txt** and embeds them in the portable document. **No GRID data is bundled, hosted or committed**; `tools/grid_import.py` is an optional local converter for user-supplied hackathon GRID feeds, unit-tested with synthetic fixtures (`tests/test_grid_import.py`). A local authorized official-feed smoke check is recorded in `docs/VERIFICATION.md` with zero raw data retained.
