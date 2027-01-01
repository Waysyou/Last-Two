"""Convert a local GRID LoL series feed (.jsonl or .jsonl.zst) into a Last Two JSON plan.

Compliance note:
  GRID starter data from the Cloud9 x JetBrains hackathon is proprietary and must
  NEVER be committed, bundled, or redistributed. This script only reads a file you
  already hold locally and writes a standalone Last Two worksheet (`last-two/1`)
  for local review via Library -> Import JSON.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
VERSION = "last-two/1"
ORDER = ("ABABAB", "ABBAAB", "BABA", "BAAB")
ROLES = ("top", "jng", "mid", "bot", "sup")
SUPPORTED_PATCH = re.compile(r"^16\.(0[1-9]|1\d|2[0-4])$")
DEFAULT_PATCH = "16.24"
DRAFT_EVENTS = {
    "team-picked-character": ("pick", False),
    "team-banned-character": ("ban", False),
    "team-!picked-character": ("pick", True),
    "team-!banned-character": ("ban", True),
}
ROLE_ALIASES = {
    "top": "top",
    "toplane": "top",
    "jungle": "jng",
    "jng": "jng",
    "jg": "jng",
    "mid": "mid",
    "middle": "mid",
    "midlane": "mid",
    "bot": "bot",
    "bottom": "bot",
    "adc": "bot",
    "adcarry": "bot",
    "sup": "sup",
    "support": "sup",
    "utility": "sup",
}


def _norm(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", value.lower())


def load_champion_lookup(catalogue_path: Path | None = None) -> tuple[dict[str, str], dict[str, list[str]]]:
    path = catalogue_path or (ROOT / "web" / "data" / "champions.json")
    catalogue = json.loads(path.read_text(encoding="utf-8"))
    lookup: dict[str, str] = {}
    roles: dict[str, list[str]] = {}
    for entry in catalogue:
        cid = entry["id"]
        roles[cid] = list(entry.get("roles") or [])
        for key in (cid, entry.get("en", "")):
            if key:
                lookup[_norm(key)] = cid
    # Common GRID/broadcast aliases not always matching internal IDs.
    lookup.setdefault("wukong", "MonkeyKing")
    lookup.setdefault("renataglasc", "Renata")
    lookup.setdefault("nunuwillump", "Nunu")
    return lookup, roles


def expected_order(first: int) -> list[tuple[int, str]]:
    seq: list[tuple[int, str]] = []
    for phase_index, phase in enumerate(ORDER):
        kind = "ban" if phase_index % 2 == 0 else "pick"
        for marker in phase:
            team = first if marker == "A" else 1 - first
            seq.append((team, kind))
    return seq


@contextmanager
def open_grid_stream(path: Path) -> Iterator[Iterator[dict[str, Any]]]:
    """Stream JSON envelopes from `.jsonl` or `.jsonl.zst` without loading all data into memory."""
    if not path.is_file():
        raise FileNotFoundError(f"GRID feed not found: {path}")

    def parse_lines(lines: Iterator[str]) -> Iterator[dict[str, Any]]:
        for lineno, raw in enumerate(lines, start=1):
            text = raw.strip()
            if not text:
                continue
            try:
                yield json.loads(text)
            except json.JSONDecodeError as exc:
                raise ValueError(f"Invalid JSON at line {lineno} in {path.name}: {exc}") from exc

    if path.suffix.lower() != ".zst":
        with path.open("r", encoding="utf-8") as handle:
            yield parse_lines(handle)
        return

    # 1) Python 3.14+ stdlib compression.zstd
    try:
        from compression import zstd as std_zstd  # type: ignore[attr-defined]

        with std_zstd.open(path, "rt", encoding="utf-8") as handle:
            yield parse_lines(handle)
        return
    except ImportError:
        pass

    # 2) Optional third-party zstandard package
    try:
        import zstandard  # type: ignore[import-not-found]

        with path.open("rb") as raw_file:
            dctx = zstandard.ZstdDecompressor()
            with dctx.stream_reader(raw_file) as reader:
                import io

                with io.TextIOWrapper(reader, encoding="utf-8") as text_stream:
                    yield parse_lines(text_stream)
        return
    except ImportError:
        pass

    # 3) Local `zstd` CLI if installed
    zstd_bin = shutil.which("zstd")
    if zstd_bin:
        proc = subprocess.Popen(
            [zstd_bin, "-dc", str(path)],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
        )
        assert proc.stdout is not None
        try:
            yield parse_lines(proc.stdout)
            stderr = proc.stderr.read() if proc.stderr else ""
            rc = proc.wait()
            if rc != 0:
                raise RuntimeError(f"zstd exited with {rc}: {stderr.strip()}")
        finally:
            if proc.poll() is None:
                proc.terminate()
                proc.wait(timeout=5)
        return

    raise RuntimeError(
        "Reading .jsonl.zst requires Python 3.14+ (compression.zstd), "
        "`pip install zstandard`, or the `zstd` CLI. "
        "You can also decompress one file locally (`zstd -d file.jsonl.zst`) and pass the `.jsonl` path."
    )


def _split_sessions(envelopes: Iterator[dict[str, Any]]) -> list[list[dict[str, Any]]]:
    """Split multi-session GRID feeds (e.g. sequenceNumber restarting at 1 / grid-started-feed)."""
    sessions: list[list[dict[str, Any]]] = []
    current: list[dict[str, Any]] = []
    last_seq = 0
    for env in envelopes:
        events = env.get("events") or []
        seq = env.get("sequenceNumber")
        starts_feed = any(e.get("type") == "grid-started-feed" for e in events)
        seq_reset = isinstance(seq, int) and last_seq > 0 and seq <= last_seq and seq == 1
        if current and (starts_feed or seq_reset):
            sessions.append(current)
            current = []
            last_seq = 0
        current.append(env)
        if isinstance(seq, int):
            last_seq = seq
    if current:
        sessions.append(current)
    return sessions


def _extract_champion(event: dict[str, Any], lookup: dict[str, str]) -> str:
    target = event.get("target") or {}
    state = target.get("state") or {}
    candidates = [state.get("name"), state.get("id"), target.get("name"), target.get("id")]
    for raw in candidates:
        if isinstance(raw, str) and raw.strip():
            cid = lookup.get(_norm(raw))
            if cid:
                return cid
    raise ValueError(f"Unknown champion in GRID event: {candidates}")


def _extract_team_id(event: dict[str, Any]) -> str | None:
    actor = event.get("actor") or {}
    for candidate in (actor.get("id"), (actor.get("state") or {}).get("id")):
        if candidate is not None and str(candidate).strip():
            return str(candidate)
    return None


def _extract_game_id(event: dict[str, Any]) -> str | None:
    target = event.get("target") or {}
    if target.get("type") == "game" and target.get("id") is not None:
        return str(target["id"])
    series_state = event.get("seriesState") or {}
    games = series_state.get("games") or []
    if len(games) == 1 and games[0].get("id") is not None:
        return str(games[0]["id"])
    for game in reversed(games):
        if game.get("started") and not game.get("finished") and game.get("id") is not None:
            return str(game["id"])
    return None


def _merge_team_meta(dest: dict[str, dict[str, Any]], teams: list[dict[str, Any]]) -> None:
    for team in teams or []:
        tid = team.get("id")
        if tid is None:
            continue
        key = str(tid)
        entry = dest.setdefault(key, {"id": key, "name": key})
        name = team.get("name")
        if isinstance(name, str) and name.strip():
            entry["name"] = name.strip()


def _parse_session(
    envelopes: list[dict[str, Any]],
    lookup: dict[str, str],
) -> dict[str, Any]:
    team_meta: dict[str, dict[str, Any]] = {}
    final_state: dict[str, Any] | None = None
    series_id = ""
    current_game_id: str | None = None
    rolled_back: set[str] = set()
    game_order: list[str] = []
    game_drafts: dict[str, list[dict[str, Any]]] = {}
    game_sides: dict[str, dict[str, str]] = {}
    game_winners: dict[str, str] = {}
    game_roles: dict[str, dict[str, str]] = {}

    for env in envelopes:
        if not series_id and env.get("seriesId") is not None:
            series_id = str(env["seriesId"])
        occurred = str(env.get("occurredAt") or "")
        for event in env.get("events") or []:
            etype = event.get("type") or ""
            ss = event.get("seriesState") or {}
            if ss.get("teams"):
                _merge_team_meta(team_meta, ss["teams"])
            if event.get("includesFullState") and ss:
                final_state = ss
                for game in ss.get("games") or []:
                    gid = str(game["id"]) if game.get("id") is not None else None
                    if not gid:
                        continue
                    _merge_team_meta(team_meta, game.get("teams") or [])
                    sides = game_sides.setdefault(gid, {})
                    for gt in game.get("teams") or []:
                        gtid = str(gt["id"]) if gt.get("id") is not None else None
                        if not gtid:
                            continue
                        side = str(gt.get("side") or "").lower()
                        if side in ("blue", "red"):
                            sides[gtid] = side
                        if gt.get("won") is True:
                            game_winners[gid] = gtid
                        for player in gt.get("players") or []:
                            char = player.get("character") or {}
                            cname = char.get("name") or char.get("id")
                            role_raw = player.get("role") or player.get("position")
                            if not role_raw and isinstance(player.get("roles"), list) and player["roles"]:
                                role_raw = player["roles"][0]
                            if isinstance(cname, str) and isinstance(role_raw, str):
                                cid = lookup.get(_norm(cname))
                                role = ROLE_ALIASES.get(_norm(role_raw))
                                if cid and role:
                                    game_roles.setdefault(gid, {})[cid] = role

            if etype == "series-started-game":
                gid = _extract_game_id(event)
                if gid:
                    current_game_id = gid
                    if gid not in game_order:
                        game_order.append(gid)
                continue

            if etype == "series-!started-game":
                gid = _extract_game_id(event)
                if gid:
                    rolled_back.add(gid)
                    if current_game_id == gid:
                        current_game_id = None
                continue

            if etype == "team-won-game":
                gid = _extract_game_id(event) or current_game_id
                tid = _extract_team_id(event)
                if gid and tid:
                    game_winners[gid] = tid
                continue

            if etype in DRAFT_EVENTS:
                kind, is_undo = DRAFT_EVENTS[etype]
                gid = _extract_game_id(event) or current_game_id
                if not gid:
                    raise ValueError(f"Draft event {etype} occurred without an active game ID")
                if gid not in game_order:
                    game_order.append(gid)
                tid = _extract_team_id(event)
                if not tid:
                    raise ValueError(f"Draft event {etype} missing actor team ID")
                cid = _extract_champion(event, lookup)
                actions = game_drafts.setdefault(gid, [])
                if is_undo:
                    for idx in range(len(actions) - 1, -1, -1):
                        item = actions[idx]
                        if item["team_id"] == tid and item["kind"] == kind and item["champion"] == cid:
                            del actions[idx]
                            break
                else:
                    actions.append(
                        {"team_id": tid, "kind": kind, "champion": cid, "occurred_at": occurred}
                    )

    # Prefer final full state game order & draftActions fallback when event stream lacked draft events.
    if final_state:
        final_ids: list[str] = []
        for game in final_state.get("games") or []:
            gid = str(game["id"]) if game.get("id") is not None else None
            if not gid or gid in rolled_back:
                continue
            final_ids.append(gid)
            if not game_drafts.get(gid) and game.get("draftActions"):
                ordered = sorted(
                    game["draftActions"],
                    key=lambda a: (int(a.get("sequenceNumber", 0)), str(a.get("id", ""))),
                )
                rebuilt = []
                for act in ordered:
                    atype = str(act.get("type") or "").lower()
                    if atype not in ("pick", "ban"):
                        continue
                    drafter = act.get("drafter") or {}
                    dtid = str(drafter.get("id") or "")
                    dobj = act.get("draftable") or {}
                    cname = dobj.get("name") or dobj.get("id") or ""
                    cid = lookup.get(_norm(str(cname)))
                    if not dtid or not cid:
                        raise ValueError(f"Unparseable draftAction in game {gid}: {act}")
                    rebuilt.append(
                        {
                            "team_id": dtid,
                            "kind": atype,
                            "champion": cid,
                            "occurred_at": str(act.get("occurredAt") or ""),
                        }
                    )
                if rebuilt:
                    game_drafts[gid] = rebuilt
        if final_ids:
            active_seen = [gid for gid in game_order if gid not in rolled_back]
            if set(active_seen).issubset(final_ids):
                game_order = final_ids
            else:
                for gid in final_ids:
                    if gid not in game_order:
                        game_order.append(gid)

    kept_games = [gid for gid in game_order if gid not in rolled_back and game_drafts.get(gid)]
    valid = True if final_state is None else bool(final_state.get("valid", True))
    raw_format = (final_state or {}).get("format")
    if isinstance(raw_format, dict):
        fmt_raw = str(raw_format.get("name-shortened") or raw_format.get("name") or "")
    else:
        fmt_raw = str(raw_format or "")
    best_of = 3 if "3" in fmt_raw and len(kept_games) <= 3 else 5

    return {
        "series_id": series_id,
        "valid": valid,
        "best_of": best_of,
        "team_meta": team_meta,
        "game_ids": kept_games,
        "game_drafts": game_drafts,
        "game_sides": game_sides,
        "game_winners": game_winners,
        "game_roles": game_roles,
        "rolled_back": sorted(rolled_back),
    }


def _select_session(parsed_sessions: list[dict[str, Any]]) -> tuple[dict[str, Any], list[str]]:
    if not parsed_sessions:
        raise ValueError("GRID feed contains no events")
    if len(parsed_sessions) == 1:
        return parsed_sessions[0], []
    # Prefer valid sessions with played games; break ties by game count then latest session index.
    ranked = sorted(
        enumerate(parsed_sessions),
        key=lambda item: (1 if item[1]["valid"] else 0, len(item[1]["game_ids"]), item[0]),
        reverse=True,
    )
    chosen_idx, chosen = ranked[0]
    notes = [
        f"Multi-session feed ({len(parsed_sessions)} sessions); used session {chosen_idx + 1} "
        f"with {len(chosen['game_ids'])} game(s)."
    ]
    return chosen, notes


def _build_pins(
    game_picks_by_team: list[list[str]],
    explicit_roles: dict[str, str],
) -> dict[str, str]:
    pins: dict[str, str] = {}
    for team_picks in game_picks_by_team:
        used_roles: set[str] = set()
        for cid in team_picks:
            role = explicit_roles.get(cid)
            if role and role in ROLES and role not in used_roles:
                pins[cid] = role
                used_roles.add(role)
    return pins


def convert_grid_feed(
    path: Path,
    *,
    strict: bool = False,
    patch: str = DEFAULT_PATCH,
    max_games: int | None = None,
    catalogue_path: Path | None = None,
) -> dict[str, Any]:
    if not SUPPORTED_PATCH.match(patch):
        raise ValueError(f"Unsupported Last Two patch '{patch}'. Expected 16.01 through 16.24.")
    lookup, _ = load_champion_lookup(catalogue_path)
    with open_grid_stream(path) as envelopes:
        raw_sessions = _split_sessions(envelopes)
    parsed = [_parse_session(sess, lookup) for sess in raw_sessions]
    session, warnings = _select_session(parsed)

    if not session["valid"]:
        msg = f"GRID series {session['series_id'] or path.name} is marked valid=false."
        if strict:
            raise ValueError(msg)
        warnings.append(msg)

    if session["rolled_back"]:
        warnings.append(f"Dropped rolled-back game ID(s): {', '.join(session['rolled_back'])}.")

    team_ids = sorted(session["team_meta"].keys())
    if len(team_ids) < 2:
        raise ValueError(f"Need 2 teams in GRID feed, found {len(team_ids)}")
    if len(team_ids) > 2:
        # Derive the two active teams from the first kept game's draft actions.
        first_gid = session["game_ids"][0]
        seen: list[str] = []
        for act in session["game_drafts"][first_gid]:
            if act["team_id"] not in seen:
                seen.append(act["team_id"])
        if len(seen) != 2:
            raise ValueError("Unable to identify the two active teams in GRID feed")
        team_ids = seen
    team_index = {tid: idx for idx, tid in enumerate(team_ids)}
    team_names = [
        str(session["team_meta"][tid]["name"])[:60].strip() or f"Team {i + 1}"
        for i, tid in enumerate(team_ids)
    ]
    if team_names[0].lower() == team_names[1].lower():
        team_names = [f"{team_names[0]} (A)", f"{team_names[1]} (B)"]

    selected_ids = session["game_ids"][:max_games] if max_games else session["game_ids"]
    if not selected_ids:
        raise ValueError("No League of Legends draft games found in GRID feed")

    best_of = 5 if len(selected_ids) > 3 else session["best_of"]
    if len(selected_ids) > best_of:
        raise ValueError(f"Feed has {len(selected_ids)} games, exceeding BO{best_of}")

    games_out: list[dict[str, Any]] = []
    prior_picks: set[str] = set()
    wins = [0, 0]
    note_lines = [
        f"Imported locally from GRID feed (series {session['series_id'] or path.stem}).",
        "True turn order and UTC timestamps come from the local file. Do not commit GRID outputs.",
    ]
    if warnings:
        note_lines.extend(f"Warning: {w}" for w in warnings)

    for g_idx, gid in enumerate(selected_ids, start=1):
        if max(wins) > best_of / 2:
            note_lines.append(f"Warning: Stopped after BO{best_of} clinch before extra game ID {gid}.")
            break
        draft = session["game_drafts"][gid]
        if len(draft) > 20:
            raise ValueError(f"Game {g_idx} ({gid}) has {len(draft)} draft actions (expected <= 20)")
        first_tid = draft[0]["team_id"]
        if first_tid not in team_index:
            raise ValueError(f"Game {g_idx} ({gid}) references unknown actor team {first_tid}")
        first = team_index[first_tid]
        template = expected_order(first)

        sides = session["game_sides"].get(gid, {})
        blue = next((team_index[t] for t, side in sides.items() if side == "blue" and t in team_index), first)

        actions_out: list[str] = []
        seen_in_game: set[str] = set()
        picks_by_team: list[list[str]] = [[], []]
        for turn_idx, act in enumerate(draft):
            tid = act["team_id"]
            if tid not in team_index:
                raise ValueError(f"Game {g_idx} ({gid}) turn {turn_idx + 1} has unknown team {tid}")
            t_idx = team_index[tid]
            expected_team, expected_kind = template[turn_idx]
            if (t_idx, act["kind"]) != (expected_team, expected_kind):
                raise ValueError(
                    f"Game {g_idx} ({gid}) turn {turn_idx + 1} deviates from standard draft order: "
                    f"got ({team_names[t_idx]}, {act['kind']}), "
                    f"expected ({team_names[expected_team]}, {expected_kind})"
                )
            cid = act["champion"]
            if cid in seen_in_game:
                raise ValueError(f"Game {g_idx} ({gid}) repeats champion {cid}")
            if cid in prior_picks:
                raise ValueError(f"Game {g_idx} ({gid}) reuses Fearless-locked champion {cid}")
            seen_in_game.add(cid)
            actions_out.append(cid)
            if act["kind"] == "pick":
                picks_by_team[t_idx].append(cid)

        winner_tid = session["game_winners"].get(gid)
        result: int | None = None
        if len(actions_out) == 20 and winner_tid in team_index:
            result = team_index[winner_tid]
        elif g_idx < len(selected_ids):
            raise ValueError(f"Game {g_idx} ({gid}) is missing a completed 20-turn draft or winner before Game {g_idx + 1}")

        # Stop if a majority has already been clinched (Last Two forbids extra games after series end).
        pins = _build_pins(picks_by_team, session["game_roles"].get(gid, {}))
        games_out.append(
            {
                "first": first,
                "blue": blue,
                "actions": actions_out,
                "redo": [],
                "pins": pins,
                "result": result,
            }
        )
        if result is not None:
            wins[result] += 1
        prior_picks.update(picks_by_team[0] + picks_by_team[1])

        stamps = [a["occurred_at"] for a in draft if a.get("occurred_at")]
        span = f"{stamps[0]} -> {stamps[-1]}" if len(stamps) >= 2 else (stamps[0] if stamps else "no timestamps")
        note_lines.append(
            f"G{g_idx}: {team_names[first]} first pick, {team_names[blue]} blue side, "
            f"{len(actions_out)} turns ({span})."
        )

    title = f"GRID · {team_names[0]} vs {team_names[1]}"[:165]
    notes = "\n".join(note_lines)[:6000]
    return {
        "version": VERSION,
        "series": {
            "title": title,
            "teams": team_names,
            "format": best_of,
            "patch": patch,
            "games": games_out,
            "plans": [[([None] * 5), ([None] * 5)] for _ in range(best_of)],
            "book": {"roles": ["jng", "mid"], "pairs": [], "enabled": []},
            "notes": notes,
            "watches": [],
        },
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Convert a local GRID LoL series feed (.jsonl or .jsonl.zst) into a Last Two JSON plan."
    )
    parser.add_argument("input", type=Path, help="Local path to a GRID LoL feed file")
    parser.add_argument(
        "-o",
        "--output",
        type=Path,
        default=None,
        help="Output JSON path (default: <input-stem>.grid.json; gitignored pattern)",
    )
    parser.add_argument(
        "--patch",
        default=DEFAULT_PATCH,
        help=f"Last Two roster patch code (16.01-16.24, default {DEFAULT_PATCH})",
    )
    parser.add_argument(
        "--max-games",
        type=int,
        default=None,
        help="Optional limit on number of games to import from the series",
    )
    parser.add_argument(
        "--strict",
        action="store_true",
        help="Reject GRID feeds marked valid=false instead of warning",
    )
    args = parser.parse_args(argv)
    output_path = args.output or args.input.with_name(args.input.stem.replace(".jsonl", "") + ".grid.json")
    payload = convert_grid_feed(args.input, strict=args.strict, patch=args.patch, max_games=args.max_games)
    encoded = json.dumps(payload, indent=2, ensure_ascii=False)
    if len(encoded) >= 200000:
        raise ValueError("Generated JSON exceeds Last Two's 200,000-character import limit")
    output_path.write_text(encoded + "\n", encoding="utf-8")
    series = payload["series"]
    print(
        f"Wrote {output_path} ({series['title']}, BO{series['format']}, "
        f"{len(series['games'])} game(s)). Import via Library -> Import JSON."
    )
    print("Reminder: keep GRID-derived files local; do not commit or redistribute them.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
