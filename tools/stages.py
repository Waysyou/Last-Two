"""Out-of-time calibration for draft prefixes. No hidden picks or live client.

Two calibrated multipliers apply to the pre-match pick scores and the
opposing team's removed options. Only 2025 games select the multipliers.
The 2026 outcomes are used for reporting only.
"""
import argparse
from collections import Counter,defaultdict

import numpy as np

from tools.oracle import data
from tools.prepare import records
from tools.train import BASE,GLOB,LOOKUP,ROOT,HISTORY,read_history,build_features,fit,logistic,loss,periods,stats,write,round_floats
import csv
import gzip

BANS="ABABAB"+"ABBAAB"+"BABA"+"BAAB"
KINDS=[0]*6+[1]*6+[0]*4+[1]*4
PHASES=[(1,6),(7,12),(13,16),(17,19)]
LEVELS=(0,.25,.5,.75,1.,1.25)


def prefix_inputs(game,rows):
    blue,red=sorted(rows,key=lambda r:r["side"])
    if {blue["first_pick"],red["first_pick"]}!={"TRUE","FALSE"}:return "priority"
    first=int(blue["first_pick"]=="FALSE")
    try:
        bans=[[LOOKUP[r["ban"+str(i+1)]] for i in range(5)] for r in (blue,red)]
    except KeyError:return "missing ban"
    if len(set(bans[0]+bans[1]+list(game.heroes[0]+game.heroes[1])))!=20:return "repeated champion"
    tracks=[[iter(row) for row in (bans[i],game.heroes[i])] for i in (0,1)]
    actions=[]
    for who,kind in zip(BANS,KINDS,strict=True):
        side=first^int(who=="B")
        actions.append((side,kind,next(tracks[side][kind])))
    return actions


def known(games,year):
    if year==2025:
        with gzip.open(ROOT/".cache/teams-2025.csv.gz","rt",encoding="utf-8-sig",newline="") as f:
            table=list(csv.DictReader(f))
    else:table=records("teams")
    rows=defaultdict(list)
    for r in table:rows[r["game_id"]].append(r)
    result={}
    errors=Counter()
    for game in games:
        if game.day.year!=year:continue
        moves=prefix_inputs(game,rows[game.id])
        if isinstance(moves,str):errors[moves]+=1
        else:result[game.id]=moves
    return result,dict(errors)


def summarize_weeks(games,archive,actions,weights):
    # Record raw match terms. Centering constants are estimated exclusively
    # from the calibration year, once per set of fitted coefficients.
    start={m["id"]:m["series"] for m in archive}
    weeks={g.id:g.week for g in games}
    agenda=defaultdict(list)
    for g in games:
        if g.id in actions:agenda[weeks.get(start.get(g.id),g.week)].append(g)
    results={k:{} for k in weights}
    for week,state,_ in periods(games):
        if week not in agenda:continue
        for tag,models in weights.items():
            if tag=="dev" and week.year>2025: continue
            b0,w0=models["team"]
            b1,w1=models["full"]
            hero=w1[BASE:BASE+GLOB]@state.trends()
            cache={}
            for g in agenda[week]:
                if tag=="dev" and g.day.year>2025:continue
                for tid in g.tid:
                    if tid in cache:continue
                    t=state.teams[tid]
                    cache[tid]=(w0@t.vector(),w1[:BASE]@t.vector(),hero+w1[BASE+GLOB:]@t.familiarity()-w1[-1])
                a,b=(cache[tid] for tid in g.tid)
                prior=b0+a[0]-b[0]
                delta=b1+a[1]-b[1]-prior
                individual=np.zeros(20)
                orientation=np.zeros(20)
                for j,(side,kind,c) in enumerate(actions[g.id]):
                    # A ban removes an option for the other side in this approximation.
                    owner=side if kind else 1-side
                    individual[j]=(a,b)[owner][2][c]
                    orientation[j]=1-2*side
                results[tag][g.id]=(prior,delta,individual,orientation)
    return results


def terms(samples,rows,center=None):
    vals=[samples[g.id] for g in rows]
    base=np.array([v[0] for v in vals])
    gap=np.array([v[1] for v in vals])
    moves=np.vstack([v[2] for v in vals])
    signs=np.vstack([v[3] for v in vals])
    picks=np.array(KINDS)
    if center is None:center=[float(moves[:,picks==k].mean()) for k in range(2)]
    changes=(moves-np.take(center,picks))*signs
    exposed=gap[:,None]*(picks.cumsum()/10)+(changes*picks).cumsum(axis=1)
    removed=(changes*(1-picks)).cumsum(axis=1)
    return center,base,exposed,removed


def grid(y,base,exposed,removed):
    selected=[]
    for lo,hi in PHASES:
        choices=[]
        for a in ([0.] if hi<=6 else LEVELS):
            for b in LEVELS:
                z=base[:,None]+a*exposed[:,lo-1:hi]+b*removed[:,lo-1:hi]
                choices.append((float(loss(y[:,None],logistic(z)).mean()),a,b))
        value,a,b=min(choices)
        selected.append(dict(start=lo,end=hi,pick=a,ban=b,logloss=value))
    selected.append(dict(start=20,end=20,pick=1.,ban=0.))
    return selected


def estimates(steps,base,exposed,removed):
    result=[logistic(base)]
    for choice in steps:
        for index in range(choice["start"]-1,choice["end"]):
            result.append(logistic(base+exposed[:,index]*choice["pick"]+removed[:,index]*choice["ban"]))
    return np.column_stack(result)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--develop",action="store_true")
    args=parser.parse_args()
    games,_=read_history(2025 if args.develop else 2026)
    archive=[] if args.develop else data("games")
    x,_=build_features(games,archive)
    y=np.array([g.won for g in games])
    years=np.array([g.day.year for g in games])
    weights={}
    for tag,end in (("dev",2024),("final",2025)):
        if tag=="final" and args.develop:continue
        mask=years<=end
        weights[tag]={"team":fit(x[mask,:BASE],y[mask],150),"full":fit(x[mask],y[mask],10)}
    moves,dev_errors=known(games,2025)
    if not args.develop:
        held,test_errors=known(games,2026)
        moves.update(held)
    summaries=summarize_weeks(games,archive,moves,weights)
    dev=[g for g in games if g.day.year==2025 and g.id in moves]
    target=np.array([g.won for g in dev])
    _,base,difference,removed=terms(summaries["dev"],dev)
    steps=grid(target,base,difference,removed)
    print("2025",len(dev),dev_errors,round_floats(steps),flush=True)
    write(HISTORY/"phase-tuning.json",steps)
    if args.develop:return
    center=terms(summaries["final"],dev)[0]
    tested=[g for g in games if g.day.year==2026 and g.id in moves]
    target=np.array([g.won for g in tested])
    _,base,difference,removed=terms(summaries["final"],tested,center)
    p=estimates(steps,base,difference,removed)
    mask=np.array([g.id in held for g in games])
    bias,w=weights["final"]["full"]
    if not np.allclose(logistic(bias+x[mask]@w),p[:,20],atol=1e-10,rtol=0):raise ValueError("Final score mismatch")
    ids={row["id"] for row in archive}
    stats_by_stage=[stats(target,p[:,j]) for j in range(21)]
    mask=np.array([g.id in ids for g in tested])
    g5=mask&np.array([g.n==5 for g in tested])
    stats_g5=[stats(target[g5],p[g5,j]) for j in range(21)]
    doc=dict(center=center,steps=steps,validation=len(dev),test=len(tested),validationExcluded=dev_errors,testExcluded=test_errors,scores=stats_by_stage,game5=stats_g5)
    write(ROOT/"web/data/prefix.json",doc)
    write(HISTORY/"prefix-expected.json",{g.id:p[i] for i,g in enumerate(tested) if g.id in ids})
    print("2026",len(tested),test_errors,"archive",mask.sum(),flush=True)
    print("Key turns",round_floats({j:stats_by_stage[j] for j in (0,6,12,16,19,20)}),flush=True)


if __name__=="__main__":main()
