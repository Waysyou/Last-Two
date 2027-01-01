"""Run via PyCharm unittest runner or python -m unittest discover -s tests."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from collections import Counter

from tools.case_study import DOC, available, compare, count, generate, sample, turns
from tools.oracle import ROOT, audit_archive, benchmark, data, withstand
from tools.prepare import PLAYED, validate_prefixes


class Replays(unittest.TestCase):
    def test_coverage(self):
        expected = data("audit")
        count, series, _ = audit_archive()
        self.assertGreater(count, 2500)
        self.assertEqual(series, expected["series"])
        self.assertEqual(count + sum(expected["excluded"].values()), expected["inputGames"])

    def test_replay(self):
        tape = next(x for x in data("games") if x["id"] == PLAYED)
        self.assertEqual(tape["sides"][tape["first"]]["name"], "Cloud9")
        self.assertEqual(tape["sides"][1]["picks"], ["Gnar", "Jhin", "Alistar", "Sejuani", "Swain"])
        self.assertEqual(tape["sides"][0]["picks"][-2:], ["DrMundo", "Azir"])
        self.assertEqual(tape["first"], 1)

    def test_gaps_and_fearless(self):
        games = data("games")
        demo = next(g["series"] for g in games if g["id"] == PLAYED)
        seq = [g for g in games if g["series"] == demo]
        counts = Counter()
        self.assertEqual(len(validate_prefixes(seq[:1] + seq[2:], counts)), 1)
        self.assertEqual(counts["missing earlier game"], 3)
        seq[1]["sides"][0]["picks"][0] = seq[0]["sides"][1]["picks"][0]
        self.assertEqual(len(validate_prefixes(seq, Counter())), 1)

    def test_all_profiles(self):
        results = dict(benchmark())
        self.assertEqual(results["base"][:3], [19, 5, 6])
        self.assertEqual(results["+VL"][:3], [21, 13, 6])
        self.assertEqual(results["+SA"][:3], [20, 7, 12])
        self.assertEqual(results["+VW"][:3], [19, 6, 12])

    def test_priority_changes_training(self):
        self.assertTrue(withstand(("SW", "VL"), "PT", True, 1))
        self.assertFalse(withstand(("SW", "VL"), "PT", False, 1))
        self.assertFalse(withstand(("SW", "SA"), "PT", True, 1))
        self.assertTrue(withstand(("SW", "SA"), "PT", False, 1))
        self.assertFalse(withstand(("SW", "SA"), "PT", False, 2))

    def test_published_case_matches_archive(self):
        self.assertEqual(generate(), DOC.read_text(encoding="utf-8"))
        tape = next(g for g in data("games") if g["id"] == PLAYED)
        self.assertEqual(turns(tape)[16:], ["DrMundo", "Sejuani", "Swain", "Azir"])

    def test_added_drill_and_matched_branch(self):
        pool, lines = available(sample("01-c9-g5"))
        trained, extra = available(sample("02-vi-lissandra"))
        rival, other = available(sample("03-sejuani-g4"))
        self.assertEqual(pool, trained)
        base = compare(lines, pool)
        added = compare(extra, pool)
        self.assertEqual([len(base), count(base), count(added)], [21, 5, 13])
        self.assertEqual(sum(added[p] == "exposed" and base[p] == "broken" for p in base), 2)
        common = pool & rival
        a, b = compare(lines, common), compare(other, common)
        self.assertEqual([len(a), count(a), count(b)], [15, 3, 1])

    def test_five_game_plan(self):
        plan = sample("04-reserve-g5")
        ids = [p["id"] for game in plan["plans"] for team in game for p in team]
        self.assertEqual(len(set(ids)), 50)
        self.assertTrue(all(p["fixed"] for p in plan["plans"][4][0][1:3]))
        self.assertEqual([p["id"] for p in plan["plans"][4][0][1:3]], ["Sejuani", "Swain"])

    def test_offline_assets(self):
        for champ in data("champions"):
            payload = (ROOT / "web" / "icons" / f"{champ['id']}.png").read_bytes()
            self.assertEqual(payload[:8], b"\x89PNG\r\n\x1a\n")
            self.assertEqual(int.from_bytes(payload[16:20], "big"), 128)
            self.assertEqual(int.from_bytes(payload[20:24], "big"), 128)
            self.assertTrue(champ["roles"])


if __name__ == "__main__":
    unittest.main()
