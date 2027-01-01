"""Prepare same-role comparisons and as-of role hints from licensed match logs.

The wide table is independent of the eleven-competition replay archive. Games
need a verified result, two matching lineups and one participant per side/role.
"""
import hashlib
from collections import Counter, defaultdict
from datetime import date, timedelta

from tools.assets import ROOT
from tools.oracle import data
from tools.prepare import POSITIONS, PREFERRED, optional_number, previous_players, records, write

CAT=data("champions")
LOOKUP={c["en"]:i for i,c in enumerate(CAT)}
ONE=timedelta(days=1)
WEEK=7*ONE


def game_entry(rows,rosters):
    if len(rows)!=2 or {x["side"] for x in rows}!={"Blue","Red"}:raise ValueError("sides")
    a,b=sorted(rows,key=lambda x:x["side"])
    if any(a[k]!=b[k] for k in ("patch","league","game_id","date")) or not a["patch"]:
        raise ValueError("metadata")
    if {a["result"],b["result"]}!={"TRUE","FALSE"}:raise ValueError("outcome")
    if a["team_name"]!=b["opponent_team_name"] or b["team_name"]!=a["opponent_team_name"] or a["team_name"]==b["team_name"]:
        raise ValueError("teams")
    if len(rosters)!=10:raise ValueError("roster length")
    units=[]
    for team in (a,b):
        group={r["position"]:r for r in rosters if r["side"]==team["side"]}
        if group.keys()!=set(POSITIONS):raise ValueError("role")
        ordered=[group[p] for p in POSITIONS]
        if any(t[k]!=team[k] for t in ordered for k in ("result","team_name","league","date","patch")):raise ValueError("player metadata")
        if {t["champion"] for t in ordered}!={team[f"pick{i+1}"] for i in range(5)}:raise ValueError("picks")
        units.append(ordered)
    lineup=[[LOOKUP[t["champion"]] for t in u] for u in units]
    if len(set(lineup[0]+lineup[1]))!=10:raise ValueError("repeat")
    diff=[]
    for p,q in zip(*units,strict=True):
        x,y=(optional_number(row["golddiffat15"]) for row in (p,q))
        diff.append(x if x is not None and y is not None and x==-y else None)
    return [a["date"][:10],a["patch"],a["league"],a["game_id"],int(a["result"]=="TRUE"),*lineup,diff]


def wider():
    sides,rosters=defaultdict(list),defaultdict(list)
    for r in records("teams"):sides[r["game_id"]].append(r)
    for r in records("players"):rosters[r["game_id"]].append(r)
    valid=[]
    rejected=Counter()
    for k,pair in sides.items():
        try:valid.append(game_entry(pair,rosters[k]))
        except ValueError as exc:rejected[str(exc)]+=1
        except KeyError:rejected["champion"]+=1
    valid.sort(key=lambda x:(x[0],x[3]))
    return valid,dict(total=len(sides),valid=len(valid),excluded=rejected,
        gdPairs=sum(v is not None for row in valid for v in row[-1]),patches=Counter(row[1] for row in valid))


def recent_positions(games):
    # Replay estimates use the start of the series' UTC week. Never use the
    # current day's games or a distribution calculated on the full 2026 season.
    observed=defaultdict(list)
    for r in previous_players():
        if r["position"] in POSITIONS and r["champion"] in LOOKUP:
            observed[date.fromisoformat(r["date"][:10])].append((LOOKUP[r["champion"]],r["position"]))
    for day,_,_,_,_,a,b,_ in games:
        for side in (a,b):observed[date.fromisoformat(day)].extend(zip(side,POSITIONS,strict=True))
    weights=[Counter() for _ in CAT]
    start=date(2025,1,1)
    last=max(observed)
    stop=last+timedelta(days=7-last.weekday())
    output={}
    d=start
    while d<=stop:
        if d.weekday()==0:
            for w in weights:
                for p in w:w[p]*=.94
            if d>=date(2025,12,29):
                snapshot=[]
                for c,w in zip(CAT,weights,strict=True):
                    positions=[p for p,n in w.most_common() if n>=.075*w.total()]
                    for p,keys in PREFERRED.items():
                        if c["id"] in keys.split() and p not in positions:positions.append(p)
                    if c["id"]=="Locke" and not positions:positions=["mid"]
                    if not positions:raise ValueError("Missing historical position "+c["id"])
                    snapshot.append("".join(str(POSITIONS.index(p)) for p in positions))
                output[str(d)]=snapshot
        for i,p in observed[d]:weights[i][p]+=1
        d+=ONE
    return output


def main():
    games,meta=wider()
    if not games:raise ValueError(meta)
    meta["through"]=games[-1][0]
    meta["inputs"]={f:hashlib.sha256((ROOT/".cache"/(f+".csv.gz")).read_bytes()).hexdigest()
                    for f in ("teams","players","players-2025")}
    snaps=recent_positions(games)
    print(meta,"role weeks",len(snaps))
    write("lanes.json",dict(metadata=meta,games=games))
    write("roles.json",snaps)


if __name__=="__main__":main()
