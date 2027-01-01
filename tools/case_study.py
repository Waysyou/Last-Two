"""Independently reproduce the G5 worksheets and their evidence trail."""

import argparse
from itertools import combinations
from json import loads

from tools.oracle import DRAFT_ORDER, ROOT, data, withstand
from tools.prepare import PLAYED

DOC = ROOT / "docs" / "CASE_STUDY.md"


def sample(stem):
    return loads((ROOT / "samples" / f"{stem}.json").read_bytes())["series"]


def team(game, name):
    return next(s for s in game["sides"] if s["name"] == name)


def turns(match):
    """Interleave the ordered source columns independently of blue side."""
    actors = [match["sides"][i] for i in (match["first"], 1 - match["first"])]
    queue = [[*s["bans"][:3], *s["picks"][:3], *s["bans"][3:], *s["picks"][3:]] for s in actors]
    return [queue[int(c == "B")].pop(0) for c in DRAFT_ORDER]


def neeko(history):
    seen = {}
    events = [[], []]
    n = [0, 0]
    for g in history:
        used = seen.setdefault(g["series"], set())
        stage = int(g["n"] > 2)
        if "Neeko" not in used:
            n[stage] += 1
            if "Neeko" in team(g, "FlyQuest")["picks"]:
                events[stage].append(g["id"])
        used.update(champ for side in g["sides"] for champ in side["picks"])
    return list(zip(events, n))


def available(s):
    if s["book"]["roles"] != ["jng", "mid"] or len(s["games"][-1]["actions"]) != 12:
        raise ValueError("Expected the turn-12 jungle/mid checkpoint")
    blocked = {
        a for game in s["games"][:-1] for i, a in enumerate(game["actions"]) if 6 <= i < 12 or i >= 16
    }
    blocked.update(s["games"][-1]["actions"])
    book = s["book"]
    eligible = {c for pair in book["pairs"] for c in pair} - blocked
    active = [
        p for p, on in zip(book["pairs"], book["enabled"], strict=True) if on and eligible.issuperset(p)
    ]
    return eligible, active


def compare(lines, pool):
    results = {}
    for bans in combinations(sorted(pool), 2):
        clear = withstand(lines, bans, True, 0)
        safe = withstand(lines, bans, True, 1)
        results[bans] = "covered" if safe else "exposed" if clear else "broken"
    return results


def count(d):
    return sum(x == "covered" for x in d.values())


def row(p):
    return " + ".join(p)


def generate():
    games = data("games")
    demo = next(g for g in games if g["id"] == PLAYED)
    series = [g for g in games if g["series"] == demo["series"]]
    at = series[0]["date"]
    history = {
        name: [g for g in games if g["date"] < at and any(x["name"] == name for x in g["sides"])]
        for name in ["Cloud9", "FlyQuest"]
    }
    picks = {hero for game in series[:-1] for side in game["sides"] for hero in side["picks"]}
    s = sample("01-c9-g5")
    trained = sample("02-vi-lissandra")
    alt = sample("03-sejuani-g4")
    for n, game in enumerate(series):
        if s["games"][n]["actions"] != turns(game)[: 12 if n == 4 else 20]:
            raise ValueError("Worksheet and archive differ")
    if trained["games"] != s["games"]:
        raise ValueError("Drill comparison must preserve all games")
    paired = list(zip(s["games"], alt["games"], strict=True))
    diff = [
        (i, x, y)
        for i, (g, h) in enumerate(paired)
        for x, y in zip(g["actions"], h["actions"], strict=True)
        if x != y
    ]
    if diff != [(3, "MonkeyKing", "Sejuani")] or any(g["result"] != h["result"] for g, h in paired):
        raise ValueError("Expected exactly one G4 pick change")
    pool, base = available(s)
    pool2, plus = available(trained)
    other, sub = available(alt)
    if (
        pool != pool2
        or demo["first"] != 1
        or demo["sides"][1]["name"] != "Cloud9"
        or len(picks) != 40
        or not pool.isdisjoint(picks)
    ):
        raise ValueError("Review first pick, locks and pool")
    before = compare(base, pool)
    after = compare(plus, pool)
    common = pool & other
    a = compare(base, common)
    b = compare(sub, common)
    early, late = neeko(history["FlyQuest"])
    closing = " → ".join(turns(demo)[16:]).replace("DrMundo", "Dr. Mundo")
    report = [
        "# Can Cloud9 finish the draft after one denial?",
        "",
        f"Open [worksheet 01](../samples/01-c9-g5.json). The archive entry is {PLAYED}, {demo['date']}, patch {demo['patch']}. Game 5 starts at 2–2 with {len(picks)} champions locked.",
        "",
        f"Cloud9 has first pick on red. The reconstructed last four picks are {closing}. Their order follows the team pick slots and first-pick flag. The dataset does not supply per-turn timestamps.",
        "",
        "## Evidence available before Game 1",
        "",
        f"Before {at} there are {len(history['Cloud9'])} Cloud9 games and {len(history['FlyQuest'])} FlyQuest games. Count openings where Neeko was available under Fearless rules, including games where she was later banned.",
        "",
        "| FlyQuest | Picks / openings | Source game IDs |",
        "|---|---:|---|",
        *[
            f"| {label} | {len(ids)} / {n} | {', '.join(ids)} |"
            for label, (ids, n) in [("G1–2", early), ("G3–5", late)]
        ],
        "",
        "Review the games before reacting to the difference. The later sample is small.",
        "",
        "## Which pair to practice",
        "",
        "Start with "
        + ", ".join(map(row, base))
        + ". These are practice examples. Only match records come from the archive. The seven names across active and paused drills define both columns.",
        "",
        f"Of {len(before)} ban pairs, {sum(v != 'broken' for v in before.values())} leave a listed finish and {count(before)} survive any one denial. [Worksheet 02](../samples/02-vi-lissandra.json) adds Vi + Lissandra and covers {count(after)}. Totals count cases with equal weight. They do not estimate a win rate.",
        "",
        "| One extra drill | Prior role picks | Prior joint picks | After bans | First, 1 denial | Second, 1 denial | Second, 2 denials |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    roles = [team(g, "Cloud9")["byRole"][1:3] for g in history["Cloud9"]]
    for pair, enabled in zip(s["book"]["pairs"], s["book"]["enabled"], strict=True):
        if enabled:
            continue
        tested = base + [pair]
        appearances = [sum(p[k] == pair[k] for p in roles) for k in (0, 1)]
        counts = [
            sum(withstand(tested, ban, f, n) for ban in before)
            for f, n in [(True, 0), (True, 1), (False, 1), (False, 2)]
        ]
        report.append(
            f"| {row(pair)} | {appearances[0]} and {appearances[1]} | {roles.count(pair)} / {len(roles)} | "
            + " | ".join(map(str, counts))
            + " |"
        )
    report += [
        "",
        "A zero for one role warrants a scrim test. **Both roles seen** limits suggested additions to pairs with prior appearances in each role. It keeps the same scenarios.",
        "",
        "| Rival bans | Original | With Vi + Lissandra |",
        "|---|---|---|",
        *[f"| {row(ban)} | {status} | {after[ban]} |" for ban, status in before.items()],
        "",
        "Broken means no pair survives bans. Exposed means one targeted pick can cut all remaining lines. Covered means we can still complete a pair.",
        "",
        "## Should we save Sejuani?",
        "",
        f"[Worksheet 03](../samples/03-sejuani-g4.json) replaces Wukong with Sejuani in Game 4. Holding other actions and results fixed, compare the {len(a)} ban pairs legal in both branches. Coverage shrinks from {count(a)} to {count(b)}. Sejuani cannot be banned in the alternate history because she was already played.",
        "",
        "Lost coverage on "
        + ", ".join(row(ban) for ban in a if a[ban] == "covered" and b[ban] != "covered")
        + ". This comparison says nothing about whether Game 4 would have ended the same way.",
        "",
        "## Reproduction",
        "",
        "Run **Case study** in PyCharm or run **python -m tools.case_study --check**. Python enumerates replies independently of the TypeScript coverage shortcut.",
        "",
        "Adapted from [ChainCC 2026](https://chaincc.lol/free/data) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [methods](METHOD.md) and [credits](../THIRD_PARTY.md).",
        "",
    ]
    return "\n".join(report)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    output = generate()
    if args.check:
        if DOC.read_text(encoding="utf-8") != output:
            raise SystemExit("Rebuild the case study and check the differences.")
        print("Archive, four outcome columns and matched comparison agree with the case study.")
    else:
        DOC.parent.mkdir(exist_ok=True)
        DOC.write_text(output, encoding="utf-8", newline="\n")
        print("Wrote", DOC.name)
