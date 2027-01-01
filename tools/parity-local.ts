import {readFileSync} from 'node:fs'
import {loadTape,active,picks,alignment} from '../src/draft'
import {games,ROLES} from '../src/data'
import assert from 'node:assert/strict'
import {completedDraft,evaluation,trajectory} from '../src/model'
const refs=JSON.parse(readFileSync('.cache/training/expected.json','utf8'))
const stages=JSON.parse(readFileSync('.cache/training/prefix-expected.json','utf8'))
let checked=0,stageError=0
let n=0,bad=0,errs=0,an=0,max=0,op=0,g5=0,g5miss=0
for(const g of games){
 const a=refs[g.id]
 for(const [i,team] of g.sides.entries()){
   const s=loadTape(g,team.name,20)
   const result=completedDraft(s)
   if(result.status!=='ready'){if(a?.[2]>=10)bad++;continue}
   const curve=trajectory(s)!
   assert.equal(curve.values.length,21)
   assert.equal(curve.values.length,stages[g.id].length)
   for(let j=0;j<=20;j++){
    stageError=Math.max(stageError,Math.abs(curve.values[j]-(i?1-stages[g.id][j]:stages[g.id][j])))
    checked++
   }
   const delta=Math.max(Math.abs(result.team-(i?1-a[0]:a[0])),Math.abs(result.full-(i?1-a[1]:a[1])))
   if(delta>0.00001) {if(errs++<4)console.log(g.id,result,a)}
   max=Math.max(max,delta);n++
 }
 for(const team of g.sides){
 const st=loadTape(g,team.name,12),h=active(st),seen=picks(h,0)
 const pos=alignment(seen,{},st.cutoff)
 const wrong=ROLES.some((r,i)=>!!pos[r]!==seen.includes(team.byRole[i]))
 an++;if(wrong)op++
 if(g.n===5){g5++;if(wrong)g5miss++}
 }
}
console.log({n,max,bad,errs,an,op,g5,g5miss,checked,stageError})
assert.equal(n,2*evaluation.results.displayedArchive.full.n)
assert.equal(bad+errs,0)
assert.equal(checked,21*n)
assert(stageError<.00001)
