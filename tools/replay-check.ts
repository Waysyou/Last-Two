/** Lock all candidates before looking at either team's actual late choices.
 * Descriptive replay check only. An alternative pick could have changed the game.
 */
import {writeFileSync} from 'node:fs'
import {series,opposite,BOTH,ROLES} from '../src/data'
import {loadTape,active,type Pair} from '../src/draft'
import {poolCounts,scope} from '../src/evidence'
import {sampleDrills} from '../src/pressure'
import {commitment,response} from '../src/strategy'
import {rehearse} from '../src/lasttwo'

const tapes=[...series.values()].sort((a,b)=>a[0].date.localeCompare(b[0].date)||a[0].id.localeCompare(b[0].id))
const last=tapes.slice(Math.floor(tapes.length*.8))
const evaluation=new Set(last.map(t=>t[0].id))
const counts=()=>({attempts:0,comparable:0,anchorConflict:0,baseCommitted:0,robustCommitted:0,frequencyCommitted:0,robustBetter:0,frequencyBetter:0,baseIncompatible:0,robustIncompatible:0,frequencyIncompatible:0,roleMatched:0,roleBase:0,roleRobust:0,roleFrequency:0,shortHistory:0,limitedPairs:0,n:0,incorrectRoles:0,disagree:0,bansHit:[0,0,0],baseOpen:0,baseReply:0,baseChoices:0,robustOpen:0,robustReply:0,robustChoices:0,frequencyOpen:0,frequencyReply:0,frequencyChoices:0,robustOnly:0,frequencyOnly:0,simulatedCases:0,simulatedBase:0,simulatedRobust:0,simulatedFrequency:0})
const tests={last20:counts(),game5:counts(),all:counts(),last20First:counts(),last20Second:counts()}
for(const tape of tapes)for(const g of tape) for(const us of BOTH){
 const last20=evaluation.has(g.series)
 const groups=[tests.all,...(last20?[tests.last20,us===g.first?tests.last20First:tests.last20Second]:[]),...(g.n===5?[tests.game5]:[])]
 for(const row of groups)row.attempts++
 const own=g.sides[us]
 const s=loadTape(g,own.name,12)
 if(scope(own.name,s.cutoff).length<10){
   for(const row of groups)row.shortHistory++
   continue
 }
 const {book,samples}=sampleDrills(s,poolCounts(s,0))
 if(samples.length<6){for(const row of groups)row.limitedPairs++;continue}
 const first=active(s).first
 const run=rehearse({...s,book},first,1)
 const base=book.pairs.slice(0,3)
 const robust=run.extra[0]
 const frequent=run.extra.slice().sort((a,b)=>samples[b.i].weight-samples[a.i].weight||a.i-b.i)[0]
 // From here on, use recorded late actions only for scoring.
 const opponent=g.sides[opposite(us)]
 const bans=new Set([...opponent.bans.slice(3),...own.bans.slice(3)])
 const plans=[base,[...base,robust.line],[...base,frequent.line]].map(lines=>commitment(lines,bans,first))
 const opposing=opponent.picks.slice(3,first===0?4:5)
 const [prev,trial,control]=plans.map(plan=>response(plan,opposing))
 const answers=new Set([...bans,...opposing])
 const after=(pairs:Pair[],out:Set<string>)=>pairs.filter(line=>!line.some(id=>out.has(id))).length
 const correct=book.roles.every(r=>own.picks.slice(3).includes(own.byRole[ROLES.indexOf(r)]))
 const hit=opponent.bans.slice(3).filter(id=>run.universe.includes(id)).length
 for(const row of groups){
  row.n++;if(!correct)row.incorrectRoles++
  if(prev===null)row.baseIncompatible++
  if(trial===null)row.robustIncompatible++
  if(control===null)row.frequencyIncompatible++
  if(prev===null||trial===null||control===null)row.anchorConflict++
  else{
   row.comparable++;row.baseCommitted+=+prev;row.robustCommitted+=+trial;row.frequencyCommitted+=+control
   if(trial&&!control)row.robustBetter++
   if(control&&!trial)row.frequencyBetter++
   if(correct){row.roleMatched++;row.roleBase+=+prev;row.roleRobust+=+trial;row.roleFrequency+=+control}
  }
  row.bansHit[hit]++
  if(robust.i!==frequent.i)row.disagree++
  const extra=[...base,robust.line],popular=[...base,frequent.line]
  const e=after(extra,answers),p=after(popular,answers)
  if(e&&!p)row.robustOnly++
  if(p&&!e)row.frequencyOnly++
  for(const [tag,pairs] of [['base',base],['robust',extra],['frequency',popular]] as const){
   row[`${tag}Open` as const]+=+(after(pairs,bans)>0)
   row[`${tag}Reply` as const]+=+(after(pairs,answers)>0)
   row[`${tag}Choices` as const]+=after(pairs,answers)
  }
  row.simulatedCases+=run.total
  row.simulatedBase+=run.safe
  row.simulatedRobust+=robust.safe
  row.simulatedFrequency+=frequent.safe
 }
}
const doc={series:tapes.length,heldOutSeries:last.length,first:last[0][0].date,through:last.at(-1)!.at(-1)!.date,...tests}
writeFileSync('docs/replay-check.json',JSON.stringify(doc,null,2)+'\n')
console.log({series:doc.heldOutSeries,first:doc.first,through:doc.through,...tests.last20})
