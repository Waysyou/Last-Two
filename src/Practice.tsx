import {useMemo} from 'react'
import {ArrowRight,Check,ChevronRight,Grid2x2,RotateCcw,Slash,Plus,History} from 'lucide-react'
import {demo,initials,historical} from './data'
import {active,example,past,sameTape,type Series,type Pair} from './draft'
import {rehearse} from './lasttwo'
import {counterplay,openingKey,simulationKey} from './pressure'
import {scope} from './evidence'
import {drillHistory} from './strategy'
import {publicPatch} from './matchups'
import {useApp,Portrait,RoleMark,useField} from './ui'

export function canGuide(s:Series){
 const g=active(s)
 return g.ref===demo.id&&s.teams[0]==='Cloud9'&&g.actions.length===12&&sameTape(s)&&!Object.keys(g.pins).length&&JSON.stringify(s.book)===JSON.stringify(example())&&!s.requireExperience&&(!s.study||(s.study.first===0&&s.study.denials===1))
}
const blocked=historical(demo,'FlyQuest').bans.slice(3) as Pair
const denial='Swain'

export function Practice(){
 const {s,t,name,role,go,set,open}=useApp()
 const [step,advance]=useField('practice.step',0)
 const [,choose]=useField<Pair|undefined>('lab.bans'+openingKey(s),undefined)
 const [version]=useField('lab.version',0)
 const [,deny]=useField<string[]>(simulationKey(s,blocked,version)+'taken',[])
 const [familiar,change]=useField('practice.familiar',false)
 const run=useMemo(()=>rehearse(s,0,1),[s])
 const option=run.extra.find(e=>e.i===(familiar?4:3))!
 const useNew=step===2
 const book={...s.book,enabled:s.book.enabled.map((v,i)=>v||i===option.i)}
 const scenario=useNew?{...s,book}:s
 const tested=counterplay(scenario,blocked,'',step?[denial]:[])
 const line=tested.survivors[0]
 const shown=line??s.book.pairs[0]
 const sample=scope(s.teams[0],s.cutoff)
 const history=drillHistory(s,sample,option.line)
 const scores=run.tests.map((v)=>[v.safe,option.gains.some(x=>x.pair===v.pair||x.pair.join('|')===v.pair.join('|'))])
 const words=(p:Pair)=>p.map(name).join(' + ')
 function viewAll(apply=false){
  choose(blocked)
  deny(step?[denial]:[])
  if(apply)set({...s,book})
  go('lab')
 }
 return <article className="practice" data-testid="practice">
 <div className="practiceIntro">
 <span className="kicker">{t('示例推演','Practice draft')}　/　LCS　/　{t('第 5 局','GAME 5')}</span>
 <div className="row spread wrap"><h1>Cloud9 <span>2 – 2</span> FlyQuest</h1>
 <button className="btn" onClick={()=>go('draft')} data-testid="full-board">{t('打开完整 BP','Open full draft')}<ArrowRight size={16}/></button></div>
 <p className="muted">{t('双方已用过的 ','')}{past(s).size}{t(' 名英雄不能再选。C9 还差打野和中路。',' champions are locked from earlier games. Cloud9 still needs a jungler and a mid laner.')}</p>
 </div>
 <div className="practiceGrid">
 <section className="panel practiceMain">
 <div className="practiceBans">
 <span>{t('FLY 禁用','FLY bans')}</span>{blocked.map(id=><span className="miniBan" key={id}><i><Portrait id={id}/><Slash size={24}/></i>{name(id)}</span>)}
 {step>0&&<span className="miniBan simulated">{t('假设 FLY 抢走 ','What if FLY takes ')}{name(denial)}?</span>}
 </div>
 <div className="practiceResult" aria-live="polite">
 <h2>{!line?t('准备的三组都选不出来了','No prepared pair left'):useNew?t('这组仍然能选','This pair is still open'):t('只剩一组中野可选','One prepared pair left')}</h2>
 <div className="pickDuo">
 {shown.map((id,i)=><div key={id} className={'bigPick '+(!line&&id===denial?'gone':'')}>
 <div className="pickImage"><Portrait id={id}/>{!line&&id===denial&&<span>{t('被抢选','Taken')}</span>}</div>
 <b>{name(id)}</b><small><RoleMark r={s.book.roles[i]} size={15}/>{role(s.book.roles[i])}</small></div>)}
 <Plus className="duoPlus" size={22}/>
 </div>
 </div>
 <div className="practiceAction">
 {step===0?<><p>{t('FLY 还能先选一人，随后 C9 连选两人。','FLY gets one pick before Cloud9 picks twice.')}</p>
 <button className="btn primary" data-testid="take-swain" onClick={()=>advance(1)}>{t('假设 FLY 抢走斯维因','Let FLY take Swain')}<ArrowRight size={17}/></button></>:step===1?<><p>{t('试一组不受影响的中野。','Try a backup that needs none of those champions.')}</p>
 <button className="btn primary" data-testid="try-pair" onClick={()=>advance(2)}>{t('试试 ','Try ')+words(option.line)}<ArrowRight size={17}/></button></>:<>
 <p>{t('模拟有效。加入备选后再测试其他禁法。','This works against the simulated pick. Test it against other bans.')}</p>
 <button className="btn primary" data-testid="keep-pair" onClick={()=>viewAll(true)}>{t('加入备选并测试全部禁法','Add pair and test 21 bans')}<ArrowRight size={17}/></button></>}
 </div>
 </section>
 <aside className="panel practiceSide">
 {!useNew?<><h2>{t('C9 的训练清单','Practice pairs')}</h2><p className="muted">{t('用于这次推演的示例组合。','Examples for this exercise.')}</p>
 <div className="prepared">
 {run.live.map(p=>{
 const lost=p.find(id=>blocked.includes(id))||((step&&p.includes(denial))?denial:null)
 return <div key={p.join('-')} className={lost?'unavailable':''}>
 <div className="smallDuo">{p.map(id=><Portrait key={id} id={id}/>)}</div>
 <div><b>{words(p)}</b><small>{lost?name(lost)+(lost===denial?t(' 被抢走',' taken'):t(' 被禁用',' banned')):t('仍可选','Available')}</small></div>
 {!lost&&<Check size={17}/>}
 </div>
 })}
 </div>
 <div className="coachNote"><b>{t('实战里发生了什么？','What happened in the match?')}</b>
 <p>{t('FLY 实际选了蒙多，C9 随后拿到瑟庄妮和斯维因。抢斯维因是假设。','FlyQuest picked Dr. Mundo. Cloud9 got Sejuani and Swain. Taking Swain is a what-if.')}</p></div>
 </>:<>
 <h2>{t('抵御更多禁法','More ways to finish')}</h2>
 <div className="caseNumber"><span>{run.safe}</span><ArrowRight size={18}/>{option.safe}<small>/ {run.total}</small></div>
 <div className="caseTicks" aria-hidden="true">{scores.map(([kept,gain],i)=><i className={kept?'kept':gain?'gain':''} key={i}/>)}</div>
 <p className="muted">{t('在同一批 7 名英雄的 21 种双禁中，多应对 ','Out of the same 21 ban pairs, Cloud9 can now handle ')+option.delta+t(' 种。每种都允许 FLY 再抢一人。',' more, even if FLY takes one champion first.')}</p>
 <div className="coachNote">
 <b>{t('C9 在此前的 ','Cloud9’s previous ')+history.total+t(' 局',' games')}</b>
 <p>{option.line.map((id,i)=>name(id)+' '+role(s.book.roles[i])+' · '+(i?history.second:history.first)).join('　')}</p>
 <p>{history.joint?t('同时选用 ','Played together ')+history.joint:t('没有一起用过这组中野。','No games together in these roles.')}</p>
 </div>
 <button className="link alternative" data-testid="compare-pair" onClick={()=>change(!familiar)}>{t('对比 ','Compare ')+words(s.book.pairs[familiar?3:4])}<ChevronRight size={16}/></button>
 </>}
 <div className="row spread practiceNext">
 <button className="link" onClick={()=>viewAll()} data-testid="all-bans"><Grid2x2 size={15}/>{useNew?t('查看原三组','Keep original pairs'):t('查看全部 21 种禁法','See all 21 ban pairs')}</button>
 {step>0&&<button className="tiny" onClick={()=>{advance(0);change(false)}}><RotateCcw size={14}/>{t('重来','Reset')}</button>}
 </div>
 </aside>
 </div>
 <div className="row spread wrap practiceSource">
 <span>{demo.date.slice(0,10)} · {t('版本 ','Patch ')+publicPatch(s.patch)} · {initials(s.teams[0])} {t('红方先选','red side, first pick')}</span>
 <button className="link" onClick={()=>open('archives')}><History size={15}/>{t('换一场职业赛','Browse pro games')}</button>
 </div>
 </article>
}
