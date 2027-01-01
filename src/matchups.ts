import dataset from '../web/data/lanes.json'
import ranked from '../web/data/ranked.json'
import {heroIndex,rolesAt,ROLES,allIds, type Role, type Team} from './data'
import {CURRENT,type Series,alignment,picks,active} from './draft'
type Row=[string,string,string,string,Team,number[],number[],(number|null)[]]
const data=dataset.games as unknown as Row[]
const n=allIds.length
export const source=dataset.metadata
export const ladder=ranked.metadata
export const dateLabel=(date:string)=>date.slice(0,10)
// The 2026 release notes say 26.xx. The match logs and Data Dragon use 16.xx.
export const publicPatch=(patch:string)=>patch.startsWith('16.')?'26.'+Number(patch.slice(3)):patch
export const currentPatch=publicPatch(CURRENT)
export type Matchup={lane:Role,a:string,b:string}
export const starter:Matchup={lane:'mid',a:'Lissandra',b:'Akali'}
export function fromDraft(s:Series,lane:Role){
 const g=active(s)
 const at=(side:Team)=>alignment(picks(g,side),g.pins,s.cutoff)[lane]
 const a=at(0),b=at(1)
 return a&&b?{a,b,lane}:null
}

export function fromChampion(s:Series,id:string):Matchup{
 const g=active(s)
 const left=alignment(picks(g,0),g.pins,s.cutoff)
 const right=alignment(picks(g,1),g.pins,s.cutoff)
 const lane=ROLES.find(r=>left[r]===id||right[r]===id)||rolesAt(id,s.cutoff)[0]
 const other=right[lane]===id?left[lane]:right[lane]
 return {a:id,b:other||'',lane}
}

export function interval(wins:number,total:number) {
 if(total<1)return null
 const z=1.959963985
 const p=wins/total, denom=1+z*z/total
 const center=(p+z*z/(2*total))/denom
 const span=z*Math.sqrt((p*(1-p)+z*z/(4*total))/total)/denom
 return [Math.max(0,center-span),Math.min(1,center+span)]
}
export function rankedMatch({lane,a,b}:Matchup){
 const i=heroIndex.get(a)!,j=heroIndex.get(b)!
 const key=ROLES.indexOf(lane)*n*n+Math.min(i,j)*n+Math.max(i,j)
 const [total,first]=(ranked.pairs as Record<string,number[]>)[String(key)]||[0,0]
 const wins=i<j?first:total-first
 return {total,wins,interval:interval(wins,total)}
}
export function proMatch({a,b,lane}:Matchup,patch:string,cutoff?:string,expand=false){
 const i=heroIndex.get(a)!, j=heroIndex.get(b)!, r=ROLES.indexOf(lane)
 const day=cutoff?dateLabel(cutoff):undefined
 const ref=day||(patch===CURRENT?source.through:[...data].reverse().find(m=>m[1]===patch)?.[0]||source.through)
 const start=new Date(Date.parse(ref)-60*86400000).toISOString().slice(0,10)
 const endCode=+patch.slice(3)
 let eligible=0,exact=0
 const examples=[]
 for(const [date,v,league,id,won,blue,red,gold] of data) {
 if(day&&date>=day)continue
 if(v!==patch&&!(expand&&date>=start&&date<=ref&&v.startsWith(patch.slice(0,3))&&+v.slice(3)<endCode&&+v.slice(3)>=endCode-2))continue
 if(v===patch)exact++
 eligible++
 const first=blue[r]===i&&red[r]===j,second=blue[r]===j&&red[r]===i
 if(!first&&!second)continue
 const diff=gold[r]
 examples.push({date,patch:v,league,id,won:first?!!won:!won,blue:first,gd:diff===null?null:first?diff:-diff})
 }
 const total=examples.length,wins=examples.filter(x=>x.won).length
 const gold=examples.flatMap(x=>x.gd===null?[]:[x.gd])
 return {eligible,exact,total,wins,exactPairs:examples.filter(e=>e.patch===patch).length,examples:examples.reverse(),interval:interval(wins,total),
 gdCount:gold.length,gd:gold.length?Math.round(gold.reduce((s,g)=>s+g,0)/gold.length):null}
}
const route={top:'top',jng:'jungle',mid:'mid',bot:'adc',sup:'support'}
// Outbound navigation only. No background requests, OP.GG content or credentials.
export function external({a,b,lane}:Matchup){
 const slug=a.toLowerCase(),other=b.toLowerCase(),role=route[lane]
 const root='https://op.gg/lol/champions/'+slug+'/'
 const query=(region:string,target:boolean)=>new URLSearchParams({region,...(target?{target_champion:other}:{}),tier:'master_plus',type:'ranked'}).toString()
 return {
  pro:'https://esports.op.gg/probuilds/champions/'+slug,
  kr:root+'masters-build/'+role+'?'+query('kr',false),
  counter:root+'counters/'+role+'?'+query('global',true),
  direct:root+'masters-build/'+role+'?region=kr&target_champion='+other,
  ladder:'https://op.gg/lol/leaderboards/tier?region=kr&tier=challenger',
 }
}
