"""Synthetic unit tests for the local GRID LoL importer (zero real GRID data)."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from tools.grid_import import convert_grid_feed, expected_order


def _make_game_envelopes(
    series_id: str,
    game_id: str,
    teams: list[dict],
    first_idx: int,
    blue_idx: int,
    picks: tuple[list[str], list[str]],
    bans: tuple[list[str], list[str]],
    winner_idx: int | None,
    *,
    seq_start: int = 1,
    include_undo: bool = False,
    valid: bool = True,
    fmt: str = "best-of-3",
) -> list[dict]:
    seq = seq_start
    envelopes: list[dict] = []

    def push(occurred: str, events: list[dict]) -> None:
        nonlocal seq
        envelopes.append(
            {
                "id": f"env-{seq}",
                "correlationId": f"cor-{seq}",
                "occurredAt": occurred,
                "seriesId": series_id,
                "sequenceNumber": seq,
                "events": events,
            }
        )
        seq += 1

    push(
        "2026-06-01T18:00:00.000Z",
        [
            {
                "id": f"start-{game_id}",
                "type": "series-started-game",
                "actor": {"type": "series", "id": series_id},
                "action": "started",
                "target": {"type": "game", "id": game_id},
                "seriesState": {"id": series_id, "teams": teams},
                "includesFullState": False,
            }
        ],
    )
    cursors = [[0, 0], [0, 0]]  # [ban_cursor, pick_cursor]
    for turn, (t_idx, kind) in enumerate(expected_order(first_idx)):
        pool = bans[t_idx] if kind == "ban" else picks[t_idx]
        slot_k = 0 if kind == "ban" else 1
        cname = pool[cursors[t_idx][slot_k]]
        cursors[t_idx][slot_k] += 1
        ts = f"2026-06-01T18:{turn // 2:02d}:{(turn % 2) * 30:02d}.000Z"
        if include_undo and turn == 0:
            push(
                ts,
                [
                    {
                        "id": f"bad-{game_id}",
                        "type": f"team-{kind}ned-character" if kind == "ban" else "team-picked-character",
                        "actor": {"type": "team", "id": teams[t_idx]["id"]},
                        "action": f"{kind}ned" if kind == "ban" else "picked",
                        "target": {"type": "character", "state": {"name": "Teemo"}},
                    },
                    {
                        "id": f"undo-{game_id}",
                        "type": f"team-!{kind}ned-character" if kind == "ban" else "team-!picked-character",
                        "actor": {"type": "team", "id": teams[t_idx]["id"]},
                        "action": f"!{kind}ned" if kind == "ban" else "!picked",
                        "target": {"type": "character", "state": {"name": "Teemo"}},
                    },
                ],
            )
        push(
            ts,
            [
                {
                    "id": f"draft-{game_id}-{turn}",
                    "type": "team-banned-character" if kind == "ban" else "team-picked-character",
                    "actor": {"type": "team", "id": teams[t_idx]["id"]},
                    "action": "banned" if kind == "ban" else "picked",
                    "target": {"type": "character", "state": {"name": cname}},
                }
            ],
        )

    game_teams = []
    for i, team in enumerate(teams):
        side = "blue" if i == blue_idx else "red"
        roles = ["top", "jungle", "middle", "bottom", "support"]
        game_teams.append(
            {
                "id": team["id"],
                "name": team["name"],
                "side": side,
                "won": (winner_idx == i) if winner_idx is not None else False,
                "players": [
                    {"character": {"name": ch}, "role": r}
                    for ch, r in zip(picks[i], roles, strict=True)
                ],
            }
        )
    if winner_idx is not None:
        push(
            "2026-06-01T18:45:00.000Z",
            [
                {
                    "id": f"win-{game_id}",
                    "type": "team-won-game",
                    "actor": {"type": "team", "id": teams[winner_idx]["id"]},
                    "action": "won",
                    "target": {"type": "game", "id": game_id},
                    "seriesState": {
                        "id": series_id,
                        "valid": valid,
                        "format": {"name-shortened": fmt},
                        "teams": teams,
                        "games": [{"id": game_id, "teams": game_teams, "started": True, "finished": True}],
                    },
                    "includesFullState": True,
                }
            ],
        )
    return envelopes


class GridImportTests(unittest.TestCase):
    def _write_jsonl(self, envelopes: list[dict]) -> Path:
        tmp = tempfile.NamedTemporaryFile("w", suffix=".jsonl", delete=False, encoding="utf-8")
        try:
            for env in envelopes:
                tmp.write(json.dumps(env) + "\n")
            return Path(tmp.name)
        finally:
            tmp.close()

    def test_converts_red_first_pick_and_aliases_with_undo(self):
        teams = [{"id": "10", "name": "Cloud9 Kia"}, {"id": "20", "name": "FlyQuest"}]
        # Game 1: team 0 is RED (blue_idx=1) and picks FIRST (first_idx=0).
        envs = _make_game_envelopes(
            "900001",
            "g1",
            teams,
            first_idx=0,
            blue_idx=1,
            picks=(
                ["Gnar", "Wukong", "Renata Glasc", "Kai'Sa", "Nunu & Willump"],
                ["Sion", "Sejuani", "Orianna", "Varus", "Nautilus"],
            ),
            bans=(
                ["Poppy", "Trundle", "Vi", "Swain", "Ahri"],
                ["Azir", "Jarvan IV", "Rumble", "Lee Sin", "Xin Zhao"],
            ),
            winner_idx=0,
            include_undo=True,
        )
        path = self._write_jsonl(envs)
        try:
            payload = convert_grid_feed(path, patch="16.24")
        finally:
            path.unlink(missing_ok=True)
        self.assertEqual(payload["version"], "last-two/1")
        s = payload["series"]
        self.assertEqual(s["teams"], ["Cloud9 Kia", "FlyQuest"])
        self.assertEqual(s["format"], 3)
        self.assertEqual(len(s["games"]), 1)
        g = s["games"][0]
        self.assertEqual(g["first"], 0)
        self.assertEqual(g["blue"], 1)
        self.assertEqual(g["result"], 0)
        self.assertEqual(len(g["actions"]), 20)
        self.assertIn("MonkeyKing", g["actions"])
        self.assertIn("Renata", g["actions"])
        self.assertIn("Nunu", g["actions"])
        self.assertNotIn("Teemo", g["actions"])
        self.assertEqual(g["pins"]["MonkeyKing"], "jng")
        self.assertEqual(g["pins"]["Renata"], "mid")
        self.assertIn("2026-06-01T18:00:00.000Z", s["notes"])

    def test_drops_rolled_back_game_and_prefers_valid_session(self):
        teams = [{"id": "1", "name": "Alpha"}, {"id": "2", "name": "Beta"}]
        aborted = [
            {
                "id": "a1",
                "occurredAt": "2026-06-02T10:00:00Z",
                "seriesId": "900002",
                "sequenceNumber": 1,
                "events": [
                    {
                        "id": "e1",
                        "type": "series-started-game",
                        "actor": {"type": "series", "id": "900002"},
                        "action": "started",
                        "target": {"type": "game", "id": "bad-game"},
                    },
                    {
                        "id": "e2",
                        "type": "team-banned-character",
                        "actor": {"type": "team", "id": "1"},
                        "action": "banned",
                        "target": {"type": "character", "state": {"name": "Aatrox"}},
                    },
                    {
                        "id": "e3",
                        "type": "series-!started-game",
                        "actor": {"type": "series", "id": "900002"},
                        "action": "!started",
                        "target": {"type": "game", "id": "bad-game"},
                    },
                ],
            }
        ]
        good = _make_game_envelopes(
            "900002",
            "good-game",
            teams,
            first_idx=1,
            blue_idx=0,
            picks=(
                ["Aatrox", "Lee Sin", "Ahri", "Jhin", "Leona"],
                ["Ornn", "Vi", "Syndra", "Ashe", "Rell"],
            ),
            bans=(
                ["Azir", "Orianna", "Poppy", "Trundle", "Swain"],
                ["Gnar", "Rumble", "Sejuani", "Lucian", "Milio"],
            ),
            winner_idx=1,
            seq_start=2,
        )
        session2 = [
            {
                "id": "s2-1",
                "occurredAt": "2026-06-05T10:00:00Z",
                "seriesId": "900002",
                "sequenceNumber": 1,
                "events": [
                    {
                        "id": "s2-e1",
                        "type": "grid-started-feed",
                        "actor": {"type": "grid", "id": "grid"},
                        "action": "started",
                        "target": {"type": "feed", "id": "f2"},
                        "seriesState": {"id": "900002", "valid": False, "games": []},
                        "includesFullState": True,
                    }
                ],
            }
        ]
        path = self._write_jsonl(aborted + good + session2)
        try:
            payload = convert_grid_feed(path, strict=True)
        finally:
            path.unlink(missing_ok=True)
        self.assertEqual(len(payload["series"]["games"]), 1)
        self.assertEqual(payload["series"]["games"][0]["result"], 1)
        self.assertIn("bad-game", payload["series"]["notes"])
        self.assertIn("Multi-session feed", payload["series"]["notes"])

    def test_rejects_fearless_reuse_and_invalid_in_strict_mode(self):
        teams = [{"id": "1", "name": "Alpha"}, {"id": "2", "name": "Beta"}]
        g1 = _make_game_envelopes(
            "900003",
            "g1",
            teams,
            first_idx=0,
            blue_idx=0,
            picks=(
                ["Aatrox", "Lee Sin", "Ahri", "Jhin", "Leona"],
                ["Ornn", "Vi", "Syndra", "Ashe", "Rell"],
            ),
            bans=(
                ["Azir", "Orianna", "Poppy", "Trundle", "Swain"],
                ["Gnar", "Rumble", "Sejuani", "Lucian", "Milio"],
            ),
            winner_idx=0,
            valid=False,
        )
        g2_reuse = _make_game_envelopes(
            "900003",
            "g2",
            teams,
            first_idx=1,
            blue_idx=1,
            picks=(
                ["Aatrox", "Jarvan IV", "Ryze", "Varus", "Karma"],
                ["Sion", "Xin Zhao", "Viktor", "Corki", "Nami"],
            ),
            bans=(
                ["Akali", "Yone", "Neeko", "Lulu", "Bard"],
                ["KSante", "Viego", "Taliyah", "Xayah", "Rakan"],
            ),
            winner_idx=1,
            seq_start=100,
        )
        p_invalid = self._write_jsonl(g1)
        p_reuse = self._write_jsonl(g1 + g2_reuse)
        try:
            with self.assertRaisesRegex(ValueError, "valid=false"):
                convert_grid_feed(p_invalid, strict=True)
            with self.assertRaisesRegex(ValueError, "Fearless-locked"):
                convert_grid_feed(p_reuse)
        finally:
            p_invalid.unlink(missing_ok=True)
            p_reuse.unlink(missing_ok=True)

    def test_draft_actions_fallback_and_non_standard_order(self):
        teams = [{"id": "1", "name": "BlueOrg"}, {"id": "2", "name": "RedOrg"}]
        picks = (
            ["Aatrox", "Lee Sin", "Ahri", "Jhin", "Leona"],
            ["Ornn", "Vi", "Syndra", "Ashe", "Rell"],
        )
        bans = (
            ["Azir", "Orianna", "Poppy", "Trundle", "Swain"],
            ["Gnar", "Rumble", "Sejuani", "Lucian", "Milio"],
        )
        cursors = [[0, 0], [0, 0]]
        draft_actions = []
        for turn, (t_idx, kind) in enumerate(expected_order(1)):
            pool = bans[t_idx] if kind == "ban" else picks[t_idx]
            slot_k = 0 if kind == "ban" else 1
            cname = pool[cursors[t_idx][slot_k]]
            cursors[t_idx][slot_k] += 1
            draft_actions.append(
                {
                    "id": f"da-{turn}",
                    "sequenceNumber": turn + 1,
                    "type": kind,
                    "drafter": {"id": teams[t_idx]["id"]},
                    "draftable": {"name": cname},
                    "occurredAt": f"2026-07-01T12:{turn:02d}:00.000Z",
                }
            )
        env = {
            "id": "snap-1",
            "occurredAt": "2026-07-01T13:00:00.000Z",
            "seriesId": "900004",
            "sequenceNumber": 1,
            "events": [
                {
                    "id": "ev-1",
                    "type": "series-ended-game",
                    "actor": {"type": "series", "id": "900004"},
                    "action": "ended",
                    "target": {"type": "game", "id": "g-snap"},
                    "seriesState": {
                        "id": "900004",
                        "valid": True,
                        "format": "best-of-3",
                        "teams": teams,
                        "games": [
                            {
                                "id": "g-snap",
                                "started": True,
                                "finished": True,
                                "draftActions": list(reversed(draft_actions)),
                                "teams": [
                                    {
                                        "id": "1",
                                        "name": "BlueOrg",
                                        "side": "blue",
                                        "won": False,
                                        "players": [{"character": {"name": "Aatrox"}, "roles": []}],
                                    },
                                    {
                                        "id": "2",
                                        "name": "RedOrg",
                                        "side": "red",
                                        "won": True,
                                        "players": [{"character": {"name": "Vi"}, "roles": ["jungle"]}],
                                    },
                                ],
                            }
                        ],
                    },
                    "includesFullState": True,
                }
            ],
        }
        p_ok = self._write_jsonl([env])
        bad_env = json.loads(json.dumps(env))
        bad_actions = bad_env["events"][0]["seriesState"]["games"][0]["draftActions"]
        # Swap turn 1 and turn 2 so the order is illegal (AA instead of AB).
        bad_actions[-2]["drafter"]["id"] = teams[1]["id"]
        p_bad = self._write_jsonl([bad_env])
        try:
            payload = convert_grid_feed(p_ok)
            self.assertEqual(payload["series"]["games"][0]["first"], 1)
            self.assertEqual(payload["series"]["games"][0]["blue"], 0)
            self.assertEqual(payload["series"]["games"][0]["result"], 1)
            self.assertEqual(payload["series"]["games"][0]["pins"], {"Vi": "jng"})
            with self.assertRaisesRegex(ValueError, "deviates from standard draft order"):
                convert_grid_feed(p_bad)
        finally:
            p_ok.unlink(missing_ok=True)
            p_bad.unlink(missing_ok=True)


if __name__ == "__main__":
    unittest.main()
