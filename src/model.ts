import phases from '../web/data/prefix.json'
import raw from '../web/data/model.json'
import {type Team,type Duo,heroIndex, matches,opposite} from './data'
import {active, CURRENT,picks,canPlay,order, type Series} from './draft'

// Blue-side log odds. Role assignments and the actual result never enter either score.
type Form=[number,number,number,Record<string,number>]
type Snapshot={through:string,teams:Record<string,Form>,hero:number[]}
type Model={keys:Record<string,string>,latest:string,snapshots:Record<string,Snapshot>,bias:Duo<number>}
const model=raw as unknown as Model
export const evaluation=raw.metadata
export const sigmoid=(logit:number)=>1/(1+Math.exp(-logit))
export function snapshot(s:Series) {
 const origin=s.games[0].ref
 if(!origin) return s.cutoff || s.patch!==CURRENT ? undefined : model.snapshots[model.latest]
 const key=model.keys[origin]
 const first=matches.get(origin)
 if(!key||!first||first.date!==s.cutoff||first.patch!==s.patch||
 !s.teams.every(n=>first.sides.some(t=>t.name===n)))return undefined
 return model.snapshots[key]
}
export function completedDraft(s:Series) {
 const g=active(s)
 if(g.actions.length!==20)return {status:'draft'} as const
 const data=snapshot(s)
 if (!data)return {status:'date'} as const
 if(!s.teams.every(team=>Object.hasOwn(data.teams,team)))return {status:'team'} as const
 const counts=s.teams.map(n=>data.teams[n][2])
 if (Math.min(...counts)<evaluation.minHistory)return {status:'sparse',counts,through:data.through} as const
 function terms(team:Team) {
 const [strength,base,,experience]=data!.teams[s.teams[team]]
 const comp=picks(g,team).reduce((value,id)=>{
  const idx=heroIndex.get(id)!
  return value+data!.hero[idx]+(experience[idx]??0)
 },0)
 return {strength,full:base+comp}
 }
 const blue=terms(g.blue),red=terms(opposite(g.blue))
 const us=g.blue===0?1:-1
 return {status:'ready',counts,through:data.through,team:sigmoid(us*(model.bias[0]+blue.strength-red.strength)),full:sigmoid(us*(model.bias[1]+blue.full-red.full))} as const
}

// A preview consumes only the visible draft prefix and, optionally, one
// legal candidate. Bans stay neutral when the held-out calibration says so.
export const stageAudit=phases
export function trajectory(s:Series,preview=''){
 const g=active(s)
 const data=snapshot(s)
 if(!data||!s.teams.every(team=>Object.hasOwn(data.teams,team)))return
 const profiles=s.teams.map(team=>data.teams[team])
 if (profiles.some(v=>v[2]<evaluation.minHistory))return
 const sign=g.blue===0?1:-1
 const prior=sign*model.bias[0]+profiles[0][0]-profiles[1][0]
 const gap=sign*model.bias[1]+profiles[0][1]-profiles[1][1]-prior
 let value=0,removed=0,num=0
 const moves=order(g.first)
 const values=[sigmoid(prior)]
 const list=preview&&canPlay(s,preview)?[...g.actions,preview]:g.actions
 for(const [i,id] of list.entries()){
 const {team,kind}=moves[i],pick=kind==='pick',who=pick?team:opposite(team)
 const idx=heroIndex.get(id)!
 const unit=data.hero[idx]+(profiles[who][3][idx]??0)-phases.center[pick?1:0]
 const addition=(team===0?1:-1)*unit
 if(pick){value+=addition;num++}else removed+=addition
 const step=phases.steps.find(c=>i+1>=c.start&&i+1<=c.end)!
 values.push(sigmoid(prior+step.pick*(value+num*gap/10)+step.ban*removed))
 }
 return {values,through:data.through,counts:profiles.map(v=>v[2])}
}
