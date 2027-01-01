"""An independent, date-limited EUW solo/duo experiment. No player identities.

Source: heyitsfahd, LoLGamesDataset v1, MIT (Kaggle, 2026-12-02).
A row is a player, a training observation is one unique complete match.
"""
from collections import Counter
import argparse
import csv
from datetime import date, timedelta
import hashlib
import io
from itertools import groupby
import json
from operator import itemgetter
import time
import urllib.request
from zipfile import ZipFile

import numpy as np
from tools.train import CAT, HISTORY, K, ROOT, write, logistic, loss, stats, round_floats

SOURCE="https://www.kaggle.com/datasets/heyitsfahd/lolgamesdataset"
ORIGIN="https://api.kaggle.com/v1/datasets/download/heyitsfahd/lolgamesdataset?datasetVersionNumber=1"
EXPECTED="91cb32d3d24e9c300001efd03a34fb7a579c8d73ac7d93878e408f6a9d71dab4"
POSITIONS=("TOP","JUNGLE","MIDDLE","BOTTOM","UTILITY")
ALLOWED=("MASTER","GRANDMASTER","CHALLENGER")
IDS={c["id"].lower():i for i,c in enumerate(CAT)}
IDS["wukong"]=IDS["monkeyking"]
EPOCH=date(1970,1,1)
def day_number(v):return (date.fromisoformat(v)-EPOCH).days
def iso(v):return (EPOCH+timedelta(days=int(v))).isoformat()


def download():
    target=HISTORY/"ranked-v1.zip"
    if not target.is_file():
        partial=target.with_suffix(".partial")
        for attempt in range(4):
            try:
                start=partial.stat().st_size if partial.exists() else 0
                headers={"User-Agent":"LastTwo-Research/1.1 (non-commercial dataset download)"}
                if start:headers["Range"]=f"bytes={start}-"
                with urllib.request.urlopen(urllib.request.Request(ORIGIN,headers=headers),timeout=60) as resp:
                    if resp.status==206 and not resp.headers["Content-Range"].startswith(f"bytes {start}-"):
                        raise ValueError("Unexpected byte range")
                    with partial.open("ab" if resp.status==206 else "wb") as out:
                        while block:=resp.read(1048576):
                            if out.tell()==0 and block[:2]!=b"PK":raise ValueError("Invalid download")
                            out.write(block)
                with ZipFile(partial) as z:
                    if z.getinfo("games.csv").file_size!=1038618962:raise ValueError("Unexpected CSV version")
                partial.replace(target)
                break
            except OSError:
                if attempt==3:raise
                time.sleep(1+attempt)
    with target.open("rb") as f:
        if hashlib.file_digest(f,"sha256").hexdigest()!=EXPECTED:
            raise ValueError("Source changed. Re-audit the dataset before retraining.")
    return target


def parse_ranked(group):
    if len(group)!=10:return "size"
    first=group[0]
    if any(r[:4]!=first[:4] for r in group):return "mixed metadata"
    if int(first[2])<600:return "under ten minutes"
    draft=[-1]*10
    result=None
    for row in group:
        if row[5] not in POSITIONS or row[6] not in ("blue","red"):return "position"
        side=int(row[6]=="red")
        i=POSITIONS.index(row[5])+5*side
        if draft[i]!=-1:return "position"
        if row[-1] not in {"true","false"}:return "outcome"
        won=int(row[-1]=="true")^side
        if result is not None and result!=won:return "outcome"
        result=won
        id=IDS.get(row[4].lower())
        if id is None:return "unknown champion "+row[4]
        draft[i]=id
    if len(set(draft))!=10:return "duplicate champion"
    return int(first[3])//86400000,result,bytes(draft)


def extract():
    path=download()
    seen=set()
    omitted=Counter()
    pool=Counter()
    regions=Counter()
    high={}
    duplicates=set()
    n=0
    with ZipFile(path) as z,z.open("games.csv") as f:
        reader=csv.reader(io.TextIOWrapper(f,encoding="utf-8-sig",newline=""))
        header=next(reader)
        if header[:7]!=["matchid","rank","gameDuration","gameStartTimestamp","championName","role","side"] or header[-1]!="win":
            raise ValueError("Unexpected column layout")
        for name,rows in groupby(reader,itemgetter(0)):
            group=list(rows)
            n+=len(group)
            regions[name.split("_")[0]]+=len(group)
            if not name.startswith("EUW1_"):continue
            key=int(name[5:])
            if key in seen:
                duplicates.add(key)
                high.pop(key,None)
                continue
            seen.add(key)
            if len(group)!=10:
                omitted["size"]+=1
                continue
            rank=group[0][1]
            if any(row[1]!=rank for row in group):
                omitted["mixed rank"]+=1
                continue
            pool[rank]+=1
            if rank not in ALLOWED:continue
            parsed=parse_ranked(group)
            if isinstance(parsed,str):omitted[parsed]+=1
            else:high[key]=(*parsed,rank)
    summary=dict(source=SOURCE,sha256=EXPECTED,rows=n,rowsByRegion=regions,uniqueEUW=len(seen),repeatedGroups=len(duplicates),firstRankLabels=pool,excluded=omitted,kept=len(high),usableLabels=Counter(v[3] for v in high.values()))
    matches=sorted(high.items(),key=lambda r:(r[1][0],r[0]))
    days=np.array([v[0] for _,v in matches],dtype=np.int32)
    y=np.array([v[1] for _,v in matches],dtype=np.int32)
    x=np.frombuffer(b"".join(v[2] for _,v in matches),dtype=np.uint8).reshape(-1,10).astype(np.int32)
    summary["dates"]={iso(d):int(n) for d,n in zip(*np.unique(days,return_counts=True),strict=True)}
    np.savez_compressed(HISTORY/"ranked.npz",x=x,y=y,day=days,info=json.dumps(summary,sort_keys=True))
    print("High rank sample",summary,flush=True)
    return x,y,days,summary

# All positions use the recorded role in this separate retrospective diagnostic.
# We never pass these assignments into a draft, a ban decision or the pro model.
def role_index(x):
    return np.tile(np.arange(5)*K,2)+x


def pair_index(x):
    a,b=x[:,:5],x[:,5:]
    return np.arange(5)*K*K+np.minimum(a,b)*K+np.maximum(a,b),np.where(a<b,1.,-1.)


def train_rank(x,y,role_penalty,pair_penalty=0,steps=105):
    """Fit a ridge logistic regression with sparse signed indicators.

    Optimize the summed log loss with a diagonal quadratic upper bound.
    For m unit entries in any row, (a dot v)^2 <= m * sum(a_i^2 v_i^2).
    The diagonal below therefore bounds the Hessian including the L2 penalty.
    """
    features=role_index(x)
    levels=5*K
    direction=np.array([1.]*5+[-1.]*5)
    if pair_penalty:
        pair,sign=pair_index(x)
        used,pair=np.unique(pair.ravel(),return_inverse=True)
        features=np.column_stack([features,pair.reshape(len(x),5)+levels])
        sign=np.column_stack([np.broadcast_to(direction,(len(x),10)),sign])
    else:
        used=np.array([],dtype=int)
        sign=direction
    # Fit the intercept simultaneously (last column).
    columns=levels+len(used)+1
    indices=features.ravel()
    counts=np.bincount(indices,minlength=columns)
    counts[-1]=len(y)
    reg=np.full(columns,pair_penalty,dtype=float)
    reg[:levels]=role_penalty
    reg[-1]=0
    step=1/((features.shape[1]+1)*counts/4+reg)
    w=np.zeros(columns)
    next_w=w.copy()
    for i in range(steps):
        z=next_w[-1]+(next_w[features]*sign).sum(axis=1)
        error=logistic(z)-y
        gradient=np.bincount(indices,weights=(error[:,None]*sign).ravel(),minlength=columns)
        gradient[-1]=error.sum()
        updated=next_w-step*(gradient+reg*next_w)
        next_w=updated+(updated-w)*(i/(i+3))
        w=updated
    pair_terms=np.zeros(5*K*K)
    pair_terms[used]=w[levels:-1]
    return w[-1],w[:levels],pair_terms


def rank_predict(model,x):
    bias,role_terms,pair_terms=model
    values=role_terms[role_index(x)]
    pair,sign=pair_index(x)
    return logistic(bias+values[:,:5].sum(axis=1)-values[:,5:].sum(axis=1)+(pair_terms[pair]*sign).sum(axis=1))


DEVELOP=day_number("2026-11-12")
TEST=day_number("2026-11-18")


def select_rank(x,y,dates):
    fit=dates<DEVELOP
    val=(dates>=DEVELOP)&(dates<TEST)
    trials=[]
    def trial(a,b):
        model=train_rank(x[fit],y[fit],a,b)
        p=rank_predict(model,x[val])
        score=dict(role=a,pair=b,**stats(y[val],p))
        trials.append(score)
        print("2026-11-12 to 17 selection",round_floats(score),flush=True)
        return score
    pick=lambda xs:min(xs,key=lambda trial:trial["logloss"])
    role=pick([trial(k,0) for k in (10,50,200)])
    pair=pick([trial(role["role"],k) for k in (3,18,100)])
    return dict(role=role,pair=pair),trials


def export_ranked(x,y,days,summary,chosen,trials):
    fit=days<TEST
    test=days>=TEST
    hold_y=y[test]
    audit={}
    outputs={"side":np.full(len(hold_y),y[fit].mean())}
    for tag,spec in chosen.items():
        model=train_rank(x[fit],y[fit],spec["role"],spec["pair"])
        outputs[tag]=rank_predict(model,x[test])
        audit[tag]=dict(choice=spec,intercept=model[0],nonzero=int(np.count_nonzero(model[1])+np.count_nonzero(model[2])))
        # Optional local artifact. Only aggregated samples and metrics ship.
        np.savez_compressed(HISTORY/("ranked-"+tag+".npz"),bias=model[0],roles=model[1],matchups=model[2])
    results={name:stats(hold_y,p) for name,p in outputs.items()}
    daily={}
    for d in np.unique(days[test]):
        mask=days[test]==d
        daily[iso(d)]={name:stats(hold_y[mask],p[mask]) for name,p in outputs.items()}
    delta=loss(hold_y,outputs["role"])-loss(hold_y,outputs["pair"])
    print("Held out by day",round_floats(results),"paired mean reduction",float(delta.mean()),flush=True)
    meta=dict(through=iso(days[-1]),start=iso(days[0]),total=len(x),fit=int(fit.sum()),development=int((days<DEVELOP).sum()),validation=int((fit&(days>=DEVELOP)).sum()),test=len(hold_y),valStart=iso(DEVELOP),testStart=iso(TEST),results=results)
    write(ROOT/"docs/ranked-report.json",dict(**summary,**meta,models=audit,validationScores=trials,daily=daily,logLossReduction=float(delta.mean())),2)
    # Release only grouped role matchups. Theme: the same pair, observed from
    # either side. No player information or individual games are exported.
    pair,sign=pair_index(x)
    win=np.where(sign==1,y[:,None],1-y[:,None])
    count=np.bincount(pair.ravel(),minlength=K*K*5)
    wins=np.bincount(pair.ravel(),weights=win.ravel(),minlength=K*K*5).astype(int)
    if count.sum()!=5*len(x):raise ValueError("Lost a role")
    data={str(i):[count[i],wins[i]] for i in np.flatnonzero(count)}
    write(ROOT/"web/data/ranked.json",{"metadata":meta,"pairs":data})
    print("Total role matchup groups",len(data),flush=True)
    for a,b,r in (("lissandra","akali",2),("vi","sejuani",1),("ahri","akali",2)):
        i,j=IDS[a],IDS[b]
        key=r*K*K+min(i,j)*K+max(i,j)
        print(a,b,int(count[key]),int(wins[key] if i<j else count[key]-wins[key]),flush=True)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cached",action="store_true",help="Reuse the local validated array for tuning")
    parser.add_argument("--develop",action="store_true",help="Only score the development window")
    args=parser.parse_args()
    if args.cached:
        with np.load(HISTORY/"ranked.npz",allow_pickle=False) as f:
            x,y,days,summary=f["x"],f["y"],f["day"],json.loads(str(f["info"]))
            if summary["sha256"]!=EXPECTED:raise ValueError("Unexpected local dataset")
    else:
        x,y,days,summary=extract()
    chosen,trials=select_rank(x[days<TEST],y[days<TEST],days[days<TEST])
    write(HISTORY/"ranked-trials.json",trials,2)
    if not args.develop:export_ranked(x,y,days,summary,chosen,trials)


if __name__=="__main__":main()
