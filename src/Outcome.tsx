import {useState} from 'react'
import {ChartNoAxesColumn, ChevronRight} from 'lucide-react'
import {initials} from './data'
import {active,order} from './draft'
import {completedDraft,evaluation,trajectory,stageAudit} from './model'
import {Dialog,Portrait,useApp} from './ui'
import {ladder,source} from './matchups'

const percent=(v:number,digits=1)=>(100*v).toFixed(digits)+'%'
export const number=(v:number)=>v.toLocaleString('en-US')
export function Evaluation(){
 const {t}=useApp()
 const {all,game5}=evaluation.results
 return <div className="stack modelNotes">
 <h3>{t('赛果模型怎么验证','How the model was tested')}</h3>
 <p>{t('职业赛胜负模型用 2017 至 2025 年数据拟合，2025 年只用于选参数和最终重训。测试时模型系数固定，每周只用至少一周前的记录更新战队与英雄表现。','We chose settings using 2025 games, then fit on 2017–25. For the 2026 test, the model stayed fixed. Each weekly update used results at least a week old.')}</p>
 <table className="metricTable">
 <caption>{t('预测胜方的准确率','Correct winner predictions')}</caption>
 <thead><tr><th>{t('测试集','Test set')}</th><th>{t('场次','Games')}</th><th>{t('仅看战队','Teams¹')}</th><th>{t('加上选人','+ Picks')}</th></tr></thead>
 <tbody>{[[t('2026 全部','All 2026'),all],[t('可复盘的第五局','Game 5 replays'),game5],[t('资料冻结在 2025 年','2025 history only'),evaluation.frozen]].map(([label,row])=>{
 const r=row as typeof all
 return <tr key={String(label)}><td>{String(label)}</td><td>{number(r.full.n)}</td><td>{percent(r.team.accuracy)}</td><td>{percent(r.full.accuracy)}</td></tr>
 })}</tbody></table>
 <small>{t('两组都考虑蓝红方。第五局样本小，加入选人后只猜对 31 局，少于只看战队时的 36 局。','¹ Both models include map side. In the small Game 5 sample, adding picks got 31 right compared with 36 for teams alone.')}</small>
 <p>{t('模型根据队伍近期表现、英雄使用及历史结果估计整局胜率。没有使用当局赛果、经济或击杀。不能用它推断换一个英雄就能多赢几场。','The estimate uses team form, champion usage and prior results. It never sees gold, kills or the outcome of this game. It cannot tell you what changing a pick would cause.')}</p>
 </div>
}
export function Sources(){
 const {t}=useApp()
 return <>
 <h3>{t('对位样本','Matchup samples')}</h3>
 <p>{t('职业赛按实际位置与补丁分组。','Pro games are grouped by recorded role and patch.')} ChainCC · {number(source.valid)} {t('局，数据截至','games through')} {source.through}.</p>
 <p><a href="https://www.kaggle.com/datasets/heyitsfahd/lolgamesdataset" target="_blank" rel="noreferrer">heyitsfahd · LoLGamesDataset v1 (MIT) ↗</a><br/>
 {t('欧服排位采用对局级大师以上标签。没有逐人段位和版本号，仅按日期独立评估。OP.GG 链接指向当前网页，未用于训练。','EUW ranks are match labels. Individual ranks and patch IDs are unavailable. Ranked data is tested separately by date. OP.GG links open live pages and supply no training data.')}</p>
 <small>{number(ladder.fit)} {t('局训练','ranked games for fitting')} · {number(ladder.test)} {t('局留出','held out')} · {ladder.start} – {ladder.through}</small>
 <Evaluation/>
 </>
}
export function Outcome(){
 const {s,t}=useApp()
 const [show,read]=useState(false)
 const result=completedDraft(s)
 if(result.status==='draft')return null
 if(result.status!=='ready')return <small data-testid="no-estimate">{result.status==='date'?t('这个版本没有对应的模型快照。','No model snapshot for this patch.'):t('双方近期都需要至少 10 场历史记录才能估算。','An estimate needs 10 recent games for each known team.')}</small>
 const teams=s.teams.map(initials)
 const title=t('查看赛后模型估计','Review the model estimate')
 return <>
 <button type="button" data-testid="outcome" className="btn modelReveal" onClick={()=>read(true)}><ChartNoAxesColumn size={16}/>{title}<ChevronRight size={15}/></button>
 {show&&<Dialog title={t('完整阵容胜率估计','Win estimate after all ten picks')} close={()=>read(false)}>
 <div className="stack modelDialog">
  <div className="estimate">
   <div className="row spread"><strong>{teams[0]}　{percent(result.full,0)}</strong><strong>{percent(1-result.full,0)}　{teams[1]}</strong></div>
   <div className="estimateBar"><div style={{width:percent(result.full)}}/></div>
   <div className="row spread"><span>{t('只看队伍和地图方','Teams and map side only')}</span><b>{teams[0]}　{percent(result.team,0)}</b></div>
  </div>
  {s.games.length===5&&<p className="warn">{t('第五局的测试表现较弱。59 局中只猜对 31 局，别用这个数字决定选人。','Use extra caution in Game 5. The model got only 31 of 59 historical Game 5 winners right.')}</p>}
  <small>{t('参考数据截至','History through')} {result.through} · {t('此前 26 周','26 weeks')} · {teams[0]} {result.counts[0]} / {teams[1]} {result.counts[1]}</small>
  <Evaluation/>
 </div></Dialog>}
 </>
}

export function DraftEstimate({candidate}:{candidate:string}){
 const {s,t,name}=useApp()
 const g=active(s)
 const [show,read]=useState(false)
 const [at,review]=useState(0)
 const estimate=trajectory(s,candidate)
 if(!estimate)return null
 const now=g.actions.length
 const n=estimate.values.length-1
 const pos=Math.min(n,at)
 const seq=order(g.first)
 const step=pos?seq[pos-1]:undefined
 const id=pos?g.actions[pos-1]||candidate:''
 const teams=s.teams.map(initials)
 const val=estimate.values[pos]
 const delta=100*(estimate.values[n]-estimate.values[now])
 const metric=stageAudit.scores[pos]
 const preview=pos>now
 const title=t('胜率估计','Win estimate')
 return <>
 <button className="btn previewButton" data-testid="estimate" title={title} aria-label={title} onClick={()=>{review(n);read(true)}}><ChartNoAxesColumn size={16}/><span>{title}</span></button>
 {show&&<Dialog title={t('推演胜率 · ','Practice estimate · ')+s.teams[0]} close={()=>read(false)}>
 <div className="stack modelDialog">
 <div className="estimate" aria-live="polite">
 <div className="row spread">
 <div className="row">
 {step?<><Portrait id={id} cls="avatar"/>
 <span>{preview?t('预览','Preview'):t('第 ','Turn ')+pos+t(' 手','')} · {teams[step.team]} {step.kind==='ban'?t('禁用','ban'):t('选用','pick')} {name(id)}</span></>:<span>{t('选禁前','Before the draft')}</span>}
 </div>
 <strong>{percent(val)}</strong></div>
 <div className="estimateBar"><div style={{width:percent(val)}}/></div>
 <input type="range" className="timeSlider" min={0} max={n} step={1} value={pos} onChange={e=>review(+e.target.value)} disabled={n===0} aria-label={t('查看到第几手','Review a turn')}/>
 <div className="row spread"><button className="link" onClick={()=>review(0)}>{t('选禁前','Start')} · {percent(estimate.values[0])}</button>
 <button className="link" onClick={()=>review(now)}>{t('当前','Current')} · {percent(estimate.values[now])}</button>
 {n>now&&<button className="link" onClick={()=>review(n)}>{t('预览','Preview')} · {(delta>0.05?'+':'')+(Math.abs(delta)<.05?'0.0':delta.toFixed(1))} pp</button>}</div>
 </div>
 <p>{step?.kind==='ban'||(g.actions.length<20&&seq[now]?.kind==='ban')?t('禁人会改变可用组合。验证时加入禁人没有提升，模型只随选人更新。','Bans change the available pairs. They did not improve validation scores, so the estimate updates on picks.'):t('拖动查看已走过的每一步。预览不会锁定英雄。','Move the slider to review each turn. Previewing a champion leaves the board unchanged.')}</p>
 <p className="muted">{t('模型只看到当时已经选出的英雄。它无法证明换一个选择能提高胜率。','The model sees only picks revealed by this turn. A higher estimate does not establish that a different pick would improve the outcome.')}</p>
 <div className="infoBox">{t('相同进度的胜方预测 · ','Winner accuracy at this turn · ')}{percent(metric.accuracy)} / {number(metric.n)} {t('局','games')}<br/>
 {t('其中第五局 · ','Game 5 replays · ')}{percent(stageAudit.game5[pos].accuracy)} / {stageAudit.game5[pos].n} {t('局','games')}</div>
 <small>{t('资料截至 ','History through ')}{estimate.through} · {teams[0]} {estimate.counts[0]} / {teams[1]} {estimate.counts[1]} {t('局','games')}</small>
 </div></Dialog>}
 </>
}
