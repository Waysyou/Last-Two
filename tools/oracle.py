"""Independent exhaustive checker for the Last Two coaching lab and archive."""

from collections import Counter
from itertools import combinations
from json import loads
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PAIRS = ("SW", "PW", "TA", "VL", "SA", "VW")
HEROES = "SPTVWAL"
DRAFT_ORDER = "ABABAB" + "ABBAAB" + "BABA" + "BAAB"


def withstand(lines, denied, first_pick, budget):
    """Simulate the actual move order for the final two positions, including pass."""
    live = [set(pair) for pair in lines if set(pair).isdisjoint(denied)]
    if not live:
        return False
    candidates = set.union(*live)
    if first_pick:
        # Their fourth -> our fourth & fifth -> their last.
        return all(
            any(not pair.intersection(take) for pair in live)
            for take in combinations(candidates, min(budget, 1))
        )
    # Our fourth -> their fourth & fifth -> our last.
    return any(
        all(
            any(anchor in pair and not pair.intersection(take) for pair in live)
            for count in range(budget + 1)
            for take in combinations(candidates - {anchor}, count)
        )
        for anchor in candidates
    )


def benchmark():
    for label, lines in [("base", PAIRS[:3]), *[("+" + p, PAIRS[:3] + (p,)) for p in PAIRS[3:]]]:
        bans = list(combinations(HEROES, 2))
        result = [
            sum(withstand(lines, b, first, n) for b in bans)
            for first, n in [(True, 0), (True, 1), (False, 1), (False, 2)]
        ]
        yield label, result


def data(name):
    return loads((ROOT / "web" / "data" / f"{name}.json").read_bytes())


def audit_archive():
    games, champions, summary = data("games"), data("champions"), data("audit")
    deck = {row["id"] for row in champions}
    if len(deck) != len(champions):
        raise ValueError("Duplicate identifier")
    prior = {}
    counts = Counter()
    for game in games:
        past = prior.setdefault(game["series"], set())
        if len(past) != (game["n"] - 1) * 10:
            raise ValueError(f"Missing locks for {game['id']}")
        new, played = set(), set()
        for team in game["sides"]:
            if len(team["picks"]) != 5 or set(team["picks"]) != set(team["byRole"]):
                raise ValueError(f"Bad role mapping in {game['id']}")
            new.update(team["bans"] + team["picks"])
            played.update(team["picks"])
        if len(new) != 20 or new & past or not new <= deck:
            raise ValueError(f"Illegal actions in {game['id']}")
        counts[game["region"]] += 1
        past.update(played)
    if counts != summary["regions"] or len(games) != summary["games"]:
        raise ValueError("Inconsistent counts")
    return len(games), len(prior), len(champions)


if __name__ == "__main__":
    print("Verified games, series starts, champions:", audit_archive())
    print("Plan   After bans / First pick, 1 / Second pick, 1 / Second pick, 2")
    for name, metrics in benchmark():
        print(f"{name:<7}" + "   ".join(f"{x}/21" for x in metrics))
