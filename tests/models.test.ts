import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BOTH,ROLES,demo, games, roleWeek,rolesAt,allIds, heroIndex} from '../src/data'
import {alignment,active,create,loadTape,change,rewind,play,pin,sameTape,picks} from '../src/draft'
import {openRoles,checkpoint} from '../src/lasttwo'
import {fromChampion,fromDraft,rankedMatch,proMatch,publicPatch,starter,external,source,ladder} from '../src/matchups'
import {priorBans,refreshBook,startReplay} from '../src/pressure'
import {commitment,response} from '../src/strategy'
import {validate,encode,decode} from '../src/validate'
import {revealRoles} from '../src/branches'
import {completedDraft,trajectory,evaluation,stageAudit} from '../src/model'
import rankedData from '../web/data/ranked.json'
import logs from '../web/data/lanes.json'
import roleData from '../web/data/roles.json'
import replay from '../docs/replay-check.json'
const current=()=>loadTape(demo,'Cloud9',12)
test('Raw roles never appear in a prefix. Manual overrides survive reveal and rewind',()=>{
 let s=loadTape(demo,'Cloud9',20)
 assert(sameTape(s))
 s=pin(s,0,'Gnar','jng')
 assert(!sameTape(s))
 assert.equal(active(s).pins.Gnar,'jng')
 assert.equal(active(s).pins.Sejuani,'top')
 assert.deepEqual(openRoles(s),['top','mid'])
 assert.equal(fromDraft(s,'jng')?.a,'Gnar')
 const undo=rewind(decode(encode(validate(s))),12)
 assert.deepEqual(active(undo).pins,{Gnar:'jng'})
 assert.deepEqual(openRoles(undo),openRoles(s))
 assert.deepEqual(checkpoint(undo).secured,['Gnar'])
 assert(sameTape(pin(s,0,'Gnar',undefined)))
 const pinned=pin(current(),0,'Jhin','mid')
 const full=revealRoles(change(pinned,g=>{g.actions=active(loadTape(demo,'Cloud9',20)).actions}))
 assert.equal(active(full).pins.Jhin,'mid')
 assert.equal(active(full).pins.Swain,'bot')
 assert.equal(active(rewind(full,7)).pins.Jhin,undefined)
 assert.throws(()=>validate(change(s,g=>{g.manual={Gnar:'sup'}})))
})
test('The picked champion opens against the assigned counterpart or asks for one',()=>{
 const s=current()
 assert.deepEqual(fromChampion(s,'Jhin'),{lane:'bot',a:'Jhin',b:'Kalista'})
 assert.deepEqual(fromChampion(s,'Kalista'),{lane:'bot',a:'Kalista',b:'Jhin'})
 assert.deepEqual(fromChampion(s,'Akali'),{lane:'mid',a:'Akali',b:''})
 const swap=pin(s,0,'Jhin','mid')
 assert.deepEqual(fromChampion(swap,'Jhin'),{lane:'mid',a:'Jhin',b:'Akali'})
 assert.equal(fromDraft(swap,'bot'),null)
})
test('Generated book follows visible picks. Manual book survives a rewind',()=>{
 const match=games.find(g=>g.id!==demo.id&&openRoles(loadTape(g,g.sides[0].name,12)).join()!=='jng,mid')!
 const team=match.sides[0].name
 const a=startReplay(match,team,0),b=startReplay(match,team,12)
 assert.notDeepEqual(a.book,b.book)
 assert.deepEqual(refreshBook(rewind(b,0)).book,a.book)
 const manual=refreshBook(rewind({...b,autoBook:false},0))
 assert.deepEqual(manual.book,b.book)
 const late=refreshBook(startReplay(match,team,20))
 assert.deepEqual(late.book,b.book)
})
test('Second priority commits before seeing either opposing pick',()=>{
 const setup=commitment([['Sejuani','Swain'],['Trundle','Ahri']],new Set(),1)
 assert.equal(setup.anchor,'Sejuani')
 assert.equal(response(setup,['Swain','Gnar']),false)
 assert.equal(response(setup,['Sejuani','Gnar']),null)
 const other=commitment([['Sejuani','Swain'],['Trundle','Ahri']],new Set(),0)
 assert.equal(response(other,['Swain']),true)
 const row=replay.last20
 assert.equal(row.comparable+row.anchorConflict,row.n)
 assert.equal(row.robustCommitted-row.frequencyCommitted,row.robustBetter-row.frequencyBetter)
 assert(row.roleMatched<=row.comparable&&row.robustCommitted>=row.roleRobust)
 const history=priorBans(current(),checkpoint(current()).universe)
 assert.equal(history.total,48)
 assert.equal(history.count[2],0)
})
test('Historical role suggestions use past weekly snapshots across all replays',()=>{
 const all=new Set(games.map(g=>g.date.slice(0,10)))
 for(const date of all){
  const week=roleWeek(date)
  assert(week<=date&&Date.parse(date)-Date.parse(week)<7*86400000)
 }
 for(const [week,positions]of Object.entries(roleData)){
  assert.equal(positions.length,allIds.length)
  assert.equal(new Date(week).getUTCDay(),1)
  for(const id of allIds){
   const hint=rolesAt(id,week)
   assert(hint.length&&hint.every(r=>ROLES.includes(r)))
  }
 }
 assert.equal(rolesAt('Gnar',current().cutoff)[0],'top')
 assert.equal(alignment(picks(active(current()),0),{},current().cutoff).bot,'Jhin')
})
test('Historical matchup searches never include the cutoff date or a newer patch',()=>{
 const cutoff=current().cutoff!
 const day=cutoff.slice(0,10)
 const exact=proMatch({...starter,a:'Anivia',b:'Ryze'},'16.10',cutoff)
 assert(exact.total>0)
 assert.equal(exact.eligible,279)
 assert(exact.examples.every(m=>m.patch==='16.10'&&m.date<day))
 const wide=proMatch({...starter,a:'Anivia',b:'Ryze'},'16.10',cutoff,true)
 assert(wide.exactPairs===exact.total&&wide.total>=exact.total)
 assert(wide.examples.every(m=>m.date<day&&['16.08','16.09','16.10'].includes(m.patch)))
 const exactNow=proMatch(starter,'16.24')
 assert.equal(exactNow.exact,10)
 assert.equal(exactNow.total,0)
 assert.equal(proMatch(starter,'16.24',undefined,true).eligible,61)
 assert.equal(publicPatch('16.10'),'26.10')
 assert.equal(publicPatch('16.07'),'26.7')
 const m={...starter,a:'Syndra',b:'Viktor'}
 const first=proMatch(m,'16.24')
 const swap=proMatch({...m,a:m.b,b:m.a},'16.24')
 assert(first.total>0&&first.total===first.wins+swap.wins)
 assert.equal(first.gd,swap.gd===null?null:-swap.gd)
 assert.equal(source.valid,logs.games.length)
})
test('A ranked game contributes exactly five matchups and filters are external links only',()=>{
 assert.equal(Object.values(rankedData.pairs).reduce((n,v)=>n+v[0],0),5*ladder.total)
 assert.equal(ladder.fit+ladder.test,ladder.total)
 assert.equal(ladder.development+ladder.validation,ladder.fit)
 assert.equal(heroIndex.get('Aatrox'),0)
 const a=rankedMatch(starter)
 const b=rankedMatch({...starter,a:'Akali',b:'Lissandra'})
 assert.equal(a.total,360)
 assert.equal(a.wins,187)
 assert.equal(b.wins,173)
 assert(a.interval![0]<.5&&a.interval![1]>.5)
 const links=external(starter)
 const data=new URL(links.counter)
 assert.equal(data.searchParams.get('tier'),'master_plus')
 assert.equal(data.searchParams.get('target_champion'),'akali')
 assert.equal(data.searchParams.get('region'),'global')
 assert.equal(new URL(links.kr).searchParams.get('region'),'kr')
 assert.equal(new URL(links.pro).hostname,'esports.op.gg')
})
test('Visible state controls every phase prediction including previews, results are never used',()=>{
 const s=current(),g=active(s),m=loadTape(demo,'Cloud9',20)
 const projected=trajectory(m)!
 assert.equal(completedDraft(s).status,'draft')
 assert.equal(projected.values.length,21)
 assert.equal(trajectory(s)!.values.length,13)
 const trial=play(s,'Poppy')
 assert.deepEqual(trajectory(trial)!.values,trajectory(s,'Poppy')!.values)
 assert.equal(trajectory(trial)!.values[13],projected.values[12])
 assert.deepEqual(trajectory(s,g.actions[0]),trajectory(s))
 for(let i=0;i<=20;i++){
  const earlier=rewind(m,i)
  assert.deepEqual(trajectory(earlier)?.values,projected.values.slice(0,i+1))
  assert.deepEqual(trajectory(change(earlier,x=>{x.redo=[]})),trajectory(earlier))
 }
 const r=completedDraft(m)
 assert.equal(r.status,'ready')
 assert(Math.abs(r.full-projected.values[20])<1e-12)
 for(const winner of BOTH){
  const amended=change(m,x=>{x.result=winner})
  assert.deepEqual(completedDraft(amended),r)
  assert.deepEqual(trajectory(amended),projected)
 }
 const flip=trajectory(loadTape(demo,'FlyQuest',20))!
 projected.values.forEach((val,i)=>assert(Math.abs(val+flip.values[i]-1)<1e-12))
 assert.equal(stageAudit.scores[6].logloss,stageAudit.scores[0].logloss)
})
test('Estimated probabilities are suppressed without matching history',()=>{
 const fake=change(create(['Team A','Team B'],3),g=>{g.actions=allIds.slice(0,20)})
 assert.equal(completedDraft(fake).status,'team')
 assert.equal(trajectory(fake),undefined)
 assert.equal(completedDraft({...fake,patch:'16.10'}).status,'date')
 const invalid=loadTape(demo,'Cloud9',20)
 assert.equal(completedDraft({...invalid,cutoff:'2026-12-31'}).status,'date')
 let shown=0,correct=0
 for(const row of games){
  const estimate=completedDraft(loadTape(row,row.sides[0].name,20))
  if(estimate.status==='ready'){
   assert(estimate.through<row.date.slice(0,10))
   assert(Math.min(...estimate.counts)>=evaluation.minHistory)
   shown++;correct+=+((estimate.full>=.5)===row.sides[0].won)
  }
 }
 const displayed=evaluation.results.displayedArchive.full
 assert.equal(shown,displayed.n)
 assert(Math.abs(correct/shown-displayed.accuracy)<.000001)
})
