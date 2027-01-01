"""Reproducible, strictly forward outcome experiment for finished drafts.

Only public team tables are read. Features never access in-game statistics.
The optional training tools require NumPy. Production inference does not.
"""
import argparse
import csv
import gzip
import hashlib
import json
import math
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import date, timedelta
from pathlib import Path
import numpy as np

from tools.assets import ROOT,fetch
from tools.oracle import data

START = 2017
END = 2026
HISTORY = ROOT / ".cache" / "training"
HISTORY.mkdir(exist_ok=True,parents=True)
CAT = data("champions")
LOOKUP = {x["en"]:i for i,x in enumerate(CAT)}
K=len(CAT)
FEATURES = ["slow_elo","fast_elo","recent_results","schedule_depth",
            "recent_champ","long_champ","recent_pick_share","change_in_usage",
            "team_comfort","team_results","team_novel"]
BASE=4
GLOB=4

@dataclass(slots=True)
class Game:
    id: str
    day: date
    league: str
    n: int
    patch: str
    team: tuple
    tid: tuple
    heroes: tuple
    won: int
    @property
    def week(self):
        return self.day - timedelta(days=self.day.weekday())


def parse(rows):
    if len(rows)!=2 or {x["side"] for x in rows}!={"Blue","Red"}:
        return "side"
    a,b=sorted(rows,key=lambda x:x["side"])
    if {a["result"],b["result"]}!={"TRUE","FALSE"}:
        return "conflicting result"
    if any(not x["team_id"] or not x["team_name"].strip() for x in (a,b)):
        return "missing team identity"
    if a["team_id"]==b["team_id"] or a["team_name"]==b["team_name"] or a["opponent_team_name"]!=b["team_name"] or b["opponent_team_name"]!=a["team_name"]:
        return "conflicting team"
    if any(a[k]!=b[k] for k in ("game_id","league","patch","game_number","date")):
        return "metadata"
    try:
        heroes=tuple(tuple(LOOKUP[t[f"pick{i}"]] for i in range(1,6)) for t in (a,b))
        if len(set(heroes[0]+heroes[1]))!=10:
            return "duplicate pick"
    except KeyError:
        return "missing pick"
    return Game(a["game_id"],date.fromisoformat(a["date"][:10]),a["league"],int(a["game_number"]),a["patch"],
        (a["team_name"],b["team_name"]),(a["team_id"],b["team_id"]),heroes,int(a["result"]=="TRUE"))


def read_history(end=END):
    result=[]
    excluded=Counter()
    inputs={}
    seen=set()
    for year in range(START,end+1):
        source=f"https://chaincc.lol/data/chaincc-teams-{year}.csv.gz"
        name="teams.csv.gz" if year==2026 else f"teams-{year}.csv.gz"
        path=fetch(source,ROOT/".cache"/name,b"\x1f\x8b")
        groups=defaultdict(list)
        with gzip.open(path,"rt",encoding="utf-8-sig",newline="") as f:
            for row in csv.DictReader(f):
                groups[row["game_id"]].append(row)
        inputs[str(year)]=dict(sha256=hashlib.sha256(path.read_bytes()).hexdigest(),games=len(groups))
        for game_id,rows in groups.items():
            if game_id in seen:raise ValueError("Duplicate match")
            seen.add(game_id)
            g=parse(rows)
            if isinstance(g,Game):
                if g.day.year!=year:raise ValueError("Unexpected year")
                result.append(g)
            else:excluded[g]+=1
    result.sort(key=lambda x:(x.day,x.id))
    return result,dict(inputs=inputs,rejected=dict(excluded),total=len(seen),valid=len(result))


@dataclass(slots=True)
class Form:
    slow: float=0.
    fast: float=0.
    appearances: float=0.
    wins: float=0.
    plays: np.ndarray=field(default_factory=lambda:np.zeros((2,K)))
    history: list=field(default_factory=list)

    def fade(self,turnover):
        self.slow*=.60 if turnover else .995
        self.fast*=.30 if turnover else .975
        ratio=.40 if turnover else .94
        self.appearances*=ratio
        self.wins*=ratio
        self.plays*=ratio

    def vector(self):
        n=self.appearances
        return np.array([self.slow/200,self.fast/200,(self.wins-.5*n)/(n+10),math.log1p(n)])

    def familiarity(self):
        picks,res=self.plays
        return np.array([np.log1p(picks),res/(picks+6),np.exp(-picks*2)])


def logistic(z):
    return 1/(1+np.exp(-np.clip(z,-30,30)))


class Tracker:
    """A public-history snapshot. Draws no data from the draft being scored."""
    def __init__(self):
        self.teams=defaultdict(Form)
        self.names={}
        self.pool=np.zeros((4,K))
        self.latest=None

    def update(self,g):
        blue,red=(self.teams[t] for t in g.tid)
        for n,t in zip(g.team,g.tid,strict=True):self.names[n]=t
        residuals={}
        for attr,k in (("slow",23),("fast",52)):
            x,y=getattr(blue,attr),getattr(red,attr)
            expected=1/(1+10**((y-x-20)/400))
            error=g.won-expected
            setattr(blue,attr,x+k*error)
            setattr(red,attr,y-k*error)
            residuals[attr]=error
        for t,(profile,ids) in enumerate(zip((blue,red),g.heroes,strict=True)):
            profile.history.append(g.day)
            profile.appearances+=1
            profile.wins+=abs(g.won-t)
            score=residuals["slow"]*(1-2*t)
            for c in ids:
                profile.plays[0,c]+=1
                profile.plays[1,c]+=score
                self.pool[0,c]+=1
                self.pool[1,c]+=score
                self.pool[2,c]+=1
                self.pool[3,c]+=score
        self.latest=g.day

    def fade(self,turnover):
        for t in self.teams.values(): t.fade(turnover)
        self.pool[:2]*=.2 if turnover else .78
        self.pool[2:]*=.75 if turnover else .965

    def trends(self):
        # Shrink noisy champion outcomes toward zero, with two time scales.
        short,rs,long,rl=self.pool
        ratio=(long.sum()+1)/(short.sum()+1)
        return np.array([rs/(short+80),rl/(long+250),np.log1p(short),np.log((short+10)/(long/ratio+10))])

def periods(games):
    # Exclude at least seven days of results to keep prior features independent
    # of every sibling game, even in series crossing a week boundary.
    weeks=defaultdict(list)
    for g in games:weeks[g.week].append(g)
    w=games[0].week
    state=Tracker()
    step=timedelta(weeks=1)
    while w<=games[-1].week+step*2:
        yield w,state,weeks[w]
        prior=w-step
        for g in weeks[prior]:
            state.update(g)
        state.fade(prior.year!=w.year)
        w+=step


def gather(state,week,entries,rows,counts):
    if not entries:return
    snap=state.trends()
    cache={}
    for i,g in entries:
        side=[]
        seen=[]
        for tid,picks in zip(g.tid,g.heroes,strict=True):
            if tid not in cache:
                team=state.teams[tid]
                cache[tid]=(team.vector(),team.familiarity(),recent(team,week))
            base,usage,n=cache[tid]
            side.append(np.concatenate([base,snap[:,picks].sum(axis=1),usage[:,picks].sum(axis=1)]))
            seen.append(n)
        counts[i]=min(seen)
        rows[i]=side[0]-side[1]


def build_features(games,archive=()):
    rows=np.zeros((len(games),len(FEATURES)))
    counts=np.zeros(len(games),dtype=int)
    opening={row["id"]:row["series"] for row in archive}
    dates={g.id:g.week for g in games}
    agenda=defaultdict(list)
    for i,g in enumerate(games):
        # A verified replay series can span Sunday and Monday UTC. Freeze
        # both the simulation and the audit at the opening game's snapshot.
        week=dates.get(opening.get(g.id),g.week)
        if week>g.week:raise ValueError("Invalid series origin")
        agenda[week].append((i,g))
    for week,state,_ in periods(games):
        gather(state,week,agenda[week],rows,counts)
    return rows,counts


def static_reference(games):
    """One fixed history state for the entire test year. No 2026 updates."""
    train=[g for g in games if g.day.year<END]
    test=[g for g in games if g.day.year==END]
    rows=np.zeros((len(test),len(FEATURES)))
    counts=np.zeros(len(test),dtype=int)
    for week,state,_ in periods(train):
        pass
    gather(state,week,list(enumerate(test)),rows,counts)
    return rows,str(state.latest)


def recent(team,week):
    start=week-timedelta(weeks=27)
    return sum(d>=start for d in team.history)


def fit(x,y,penalty=32):
    # L2 on slopes only. The intercept absorbs the side advantage.
    scale=x.std(axis=0).clip(min=1e-7)
    xx=np.column_stack([np.ones(len(x)),x/scale])
    w=np.zeros(xx.shape[1])
    reg=np.eye(len(w))*penalty
    reg[0,0]=0
    for _ in range(40):
        p=logistic(xx@w)
        grad=xx.T@(p-y)+reg@w
        curv=xx.T@(xx*(p*(1-p))[:,None])+reg
        d=np.linalg.solve(curv,grad)
        w-=d
        if np.max(np.abs(d))<1e-9:break
    return w[0],w[1:]/scale


def predict(model,x):
    bias,weights=model
    return logistic(bias+x[:,:len(weights)]@weights)


def loss(y,p):
    return -(y*np.log(p.clip(min=1e-9))+(1-y)*np.log((1-p).clip(min=1e-9)))


def stats(y,p):
    n=len(y)
    if not n:return {"n":0}
    order=np.argsort(p,kind="stable")
    sorted_p=p[order]
    _,inv,count=np.unique(sorted_p,return_inverse=True,return_counts=True)
    ranks=(count.cumsum()-(count-1)/2)[inv]
    a=int(y.sum())
    area=(float(ranks[y[order]==1].sum())-a*(a+1)/2)/(a*(n-a)) if a and a<n else None
    return dict(n=n,accuracy=float(((p>=.5)==y).mean()),brier=float(np.mean((p-y)**2)),logloss=float(loss(y,p).mean()),auc=area)


def choose(x,y,years):
    # Time ranges and regularizers are chosen only on the 2025 development year.
    chosen={}
    scores=[]
    for tag,cols in (("team",BASE),("full",len(FEATURES))):
        trials=[]
        for begin in (2017,2021,2023,2024):
            for ridge in (10,150):
                use=(years>=begin)&(years<2025)
                test=years==2025
                model=fit(x[use,:cols],y[use],ridge)
                result=stats(y[test],predict(model,x[test]))
                trials.append(dict(group=tag,start=begin,through=2024,penalty=ridge,nfit=int(use.sum()),**result))
        scores.extend(trials)
        chosen[tag]=min(trials,key=lambda v:v["logloss"])
    return chosen,scores


def round_floats(x,n=6):
    if isinstance(x,(float,np.floating)):return round(float(x),n)
    if isinstance(x,(int,np.integer)):return int(x)
    if isinstance(x,(list,tuple,np.ndarray)):return [round_floats(a,n) for a in x]
    if isinstance(x,dict):return {k:round_floats(v,n) for k,v in x.items()}
    return x


def write(path,doc,indent=None):
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(round_floats(doc),ensure_ascii=False,allow_nan=False,indent=indent,separators=(",",":") if indent is None else None)+"\n",encoding="utf-8",newline="\n")


MIN_GAMES = 10
DRAWS = 2500
SEED = 20261231


def intervals(y, team, full, weeks):
    """Paired block bootstrap. Draw whole weeks to keep series together."""
    if len(y)==0:return {}
    _,inv=np.unique(weeks,return_inverse=True)
    n=np.bincount(inv)
    if len(n)<4:return {"weeks":len(n)}
    delta=np.column_stack([
        ((full>=.5)==y).astype(float)-((team>=.5)==y).astype(float),
        loss(y,team)-loss(y,full),
        (team-y)**2-(full-y)**2,
    ])
    pooled=np.vstack([np.bincount(inv,weights=d) for d in delta.T])
    draw=np.random.default_rng(SEED).multinomial(len(n),np.ones(len(n))/len(n),size=DRAWS)
    samples=(draw@pooled.T)/(draw@n)[:,None]
    q=np.quantile(samples,[.025,.975],axis=0)
    return {"weeks":len(n),**{name:[delta[:,i].mean(),*q[:,i]] for i,name in enumerate(("accuracyGain","lossReduction","brierReduction"))}}


def calibration(y,p):
    result=[]
    for i in range(10):
        idx=(p>=i/10)&(p<(i+1)/10)
        if idx.any():result.append({"bin":i,"n":int(idx.sum()),"predicted":p[idx].mean(),"observed":y[idx].mean()})
    return result


def snapshots(games,archive,models):
    # These are reusable log-odds contributions for each team and champion, never
    # stored predictions. An edited draft uses exactly the same linear model.
    valid={g.id:g for g in games}
    final=games[-1].week+timedelta(weeks=2)
    links={}
    teams=defaultdict(dict)
    for row in archive:
        if row["n"]!=1:continue
        g=valid.get(row["id"])
        if g is None:continue
        links[g.id]=str(g.week)
        for name,tid in zip(g.team,g.tid,strict=True):
            teams[g.week][name]=tid
    all_names={x["name"] for g in archive for x in g["sides"]}
    snapshots={}
    w0=models["team"][1]
    w1=models["full"][1]
    zero=w1[-1]
    for week,state,_ in periods(games):
        if week==final:
            teams[week]={name:state.names[name] for name in sorted(all_names) if name in state.names}
        if week not in teams:continue
        profiles={}
        for name,tid in teams[week].items():
            t=state.teams[tid]
            count=recent(t,week)
            vec=t.vector()
            impact=w1[BASE+GLOB:]@t.familiarity()-zero
            delta={str(i):v for i,v in enumerate(impact) if abs(v)>1e-6}
            profiles[name]=[w0@vec,w1[:BASE]@vec,count,delta]
        # The omitted zero-usage term cancels. Both sides pick exactly five.
        snapshots[str(week)]=dict(through=str(state.latest),teams=profiles,hero=w1[BASE:BASE+GLOB]@state.trends())
    return {"keys":links,"latest":str(final),"snapshots":snapshots}


def publish(games,summary,x,y,volume,years,best,trials):
    models={}
    specs={}
    for tag,cols in (("team",BASE),("full",len(FEATURES))):
        use=(years>=best[tag]["start"])&(years<END)
        model=fit(x[use,:cols],y[use],best[tag]["penalty"])
        models[tag]=model
        specs[tag]=dict(n=int(use.sum()),features=FEATURES[:cols],bias=model[0],weights=model[1],choice=best[tag])
    test=years==END
    hold_y=y[test]
    blue=np.full(len(hold_y),y[years<END].mean())
    team=predict(models["team"],x[test])
    full=predict(models["full"],x[test])
    history=volume[test]
    rows=[g for g in games if g.day.year==END]
    weeks=np.array([g.week.toordinal() for g in rows])
    archive=data("games")
    ids={m["id"] for m in archive}
    on_board=np.array([g.id in ids for g in rows])
    ready=history>=MIN_GAMES
    mask={
        "all":np.ones(len(rows),dtype=bool),
        "sufficientHistory":ready,
        "archive":on_board,
        "displayedArchive":on_board&ready,
        "game5":on_board&np.array([g.n==5 for g in rows]),
        "cloud9":np.array(["Cloud9" in g.team for g in rows]),
        "lastThreePatches":np.array([g.patch in ("16.22","16.23","16.24") for g in rows]),
    }
    results={}
    for key,f in mask.items():
        results[key]=dict(team=stats(hold_y[f],team[f]),full=stats(hold_y[f],full[f]),blue=stats(hold_y[f],blue[f]),
            paired=intervals(hold_y[f],team[f],full[f],weeks[f]))
    frozen,cut=static_reference(games)
    fixed=dict(through=cut,**{k:stats(hold_y,predict(m,frozen)) for k,m in models.items()})
    print("One snapshot",round_floats(fixed),flush=True)
    stats_doc=dict(frozen=fixed,fit=specs["full"]["n"],fromYear=best["full"]["start"],dev=best["full"]["n"],through=str(games[-1].day),
        test=len(rows),minHistory=MIN_GAMES,results=results)
    report=dict(**summary,**stats_doc,models=specs,validation=trials,source="https://chaincc.lol/free/data",
        calibration={"team":calibration(hold_y,team),"full":calibration(hold_y,full)},
        bootstrap={"unit":"ISO week","draws":DRAWS,"seed":SEED,"order":["difference","lower95","upper95"]})
    write(ROOT/"docs/model-report.json",report,2)
    print("2026 walk-forward",round_floats(results["all"]),flush=True)
    print("Replay subset",round_floats(results["displayedArchive"]),flush=True)
    target=ROOT/"web/data/model.json"
    export=snapshots(games,archive,models)
    write(target,dict(metadata=stats_doc,bias=[models[t][0] for t in ("team","full")],**export))
    write(HISTORY/"expected.json",{g.id:[team[i],full[i],history[i]] for i,g in enumerate(rows) if g.id in ids})
    print("Snapshot weeks",len(export["snapshots"]),"series",len(export["keys"]),"bytes",target.stat().st_size)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--develop",action="store_true",help="Fit and rank only on data through 2025")
    args=parser.parse_args()
    games,summary=read_history(END-1 if args.develop else END)
    print("raw",summary["total"],"valid",summary["valid"],"rejected",summary["rejected"],flush=True)
    x,volume=build_features(games,() if args.develop else data('games'))
    years=np.array([g.day.year for g in games])
    y=np.array([g.won for g in games])
    best,trials=choose(x,y,years)
    print("Fit-range selection on 2025",round_floats(best),flush=True)
    write(HISTORY/"dev-results.json",trials,2)
    if args.develop:return
    publish(games,summary,x,y,volume,years,best,trials)


if __name__=="__main__":main()
