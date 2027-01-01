import {useMemo,useState} from 'react'
import {ArrowLeftRight,ArrowUpRight,ChevronDown,ChevronRight,ExternalLink,Swords} from 'lucide-react'
import {allIds,ROLES,rolesAt,initials,matches,type Role} from './data'
import {CURRENT} from './draft'
import {external,fromDraft,ladder,proMatch,publicPatch,rankedMatch,source,starter,type Matchup} from './matchups'
import {ChooseChampion,Dialog,Portrait,Select,useApp,useField} from './ui'
import {number} from './Outcome'

const pct=(n:number)=>(n*100).toFixed(1)+'%'
function Rate({result,champion}:{result:{wins:number,total:number,interval:number[]|null},champion:string}){
 const {t,name}=useApp()
 const {wins,total,interval}=result
 const rate=total?wins/total:0
 if(!total||!interval)return null
 return <div className="winLine">
 <div className="row spread"><span>{name(champion)} · {t('所在队胜负','team record')}</span><b>{wins} W　{total-wins} L</b></div>
 {total>=30&&<>
 <div className="rateLine"><strong>{pct(rate)}</strong>
 <div className="rangeBar" role="img" aria-label={t('95% 区间','95% interval')+' '+pct(interval[0])+' – '+pct(interval[1])}>
 <span style={{left:pct(interval[0]),width:pct(interval[1]-interval[0])}}/><b style={{left:pct(rate)}}/></div></div>
 <small>{t('95% 参考区间','95% Wilson interval')}　{pct(interval[0])} – {pct(interval[1])}</small>
 </>}
 {total<30&&<small>{t('不足 30 局，暂不显示胜率。','Fewer than 30 games. Too few to show a rate.')}</small>}
 </div>
}
function Links({item}:{item:Matchup}){
 const {t,name,role}=useApp()
 const urls=external(item)
 const rows=[
 [t('韩服高手实战','KR ranked games'),name(item.a)+' · '+role(item.lane)+' · Master+',urls.kr],
 [t('指定英雄对位','Head-to-head games'),name(item.a)+' vs '+name(item.b)+' · KR',urls.direct],
 [t('职业选手排位','Pro player games'),name(item.a)+' · OP.GG Esports',urls.pro],
 [t('全球大师以上','Global Master+'),name(item.a)+' vs '+name(item.b),urls.counter],
 [t('韩服王者榜','KR leaderboard'),'Challenger',urls.ladder],
 ]
 return <section className="panel matchLinks">
 <div><div className="row"><ExternalLink size={16}/><h2>{t('去 OP.GG 查实战','Look up games on OP.GG')}</h2></div>
 <p className="hint">{t('将打开外部页面。请核对实际显示的版本、段位和位置。','Opens the current site. Check the patch, rank and role shown there.')}</p></div>
 <div>{rows.map(([label,detail,url])=><a key={label} href={url} target="_blank" rel="noreferrer noopener">
 <span><b>{label}</b><small>{detail}</small></span><ArrowUpRight size={16}/></a>)}</div>
 </section>
}
export function Matchups(){
 const {s,t,name,role,replay}=useApp()
 const [item,change]=useField<Matchup>('matchups',starter)
 const {a,b,lane}=item
 const [side,pick]=useState<'a'|'b'>()
 const [chooseLane,offer]=useState(false)
 const [browse,setBrowse]=useField('matchups.browse',false)
 const [wide,expand]=useField('matchups.include',false)
 const historical=Boolean(s.cutoff&&!browse)
 const patch=historical?s.patch:CURRENT
 const cutoff=historical?s.cutoff:undefined
 const from=fromDraft(s,lane)
 const pro=useMemo(()=>proMatch(item,patch,cutoff,wide),[item,patch,cutoff,wide])
 const ranked=rankedMatch(item)
 const ready=ROLES.filter(r=>!!fromDraft(s,r))
 function useDraft(){
 if(from)change(from)
 else offer(true)
 }
 function edit(id:string){
 if(side)change({...item,[side]:id})
 pick(undefined)
 }
 return <div className="pageStack comparisons">
 <div className="pageTitle">
 <div>
 <h1>{t('英雄对位','Lane matchups')}</h1>
 <div className="muted">{historical?t('只看系列赛前的比赛 · ','Games before ')+s.cutoff!.slice(0,10):t('单独查阅近期记录，不改变当前 BP。','Recent samples are separate from the draft.')}</div>
 </div>
 {s.cutoff&&<div className="seg">
 <button aria-pressed={historical} onClick={()=>setBrowse(false)}>{t('赛前记录','Before series')}</button>
 <button data-testid="latest" aria-pressed={!historical} onClick={()=>setBrowse(true)}>{t('近期样本','Recent data')}</button>
 </div>}
 </div>
 <section className="panel matchBar">
 <Select label={t('位置','Role')} value={lane} items={ROLES.map(r=>[r,role(r)])} onChange={r=>change({...item,lane:r as Role})}/>
 <div className="matchPair">{(['a','b'] as const).map((key,i)=>
 <div key={key}>{i===1&&<button className="icon" disabled={!b} aria-label={t('交换英雄','Swap champions')} onClick={()=>change({a:b,b:a,lane})}><ArrowLeftRight size={17}/></button>}
 <button className="versusPick" data-testid={'match-'+key} onClick={()=>pick(key)}>
 {item[key]&&<Portrait id={item[key]}/>}<span>{item[key]?name(item[key]):t('挑选对手','Choose opponent')}</span><ChevronDown size={16}/>
 </button></div>)}</div>
 <button className="btn" disabled={!ready.length} onClick={useDraft} title={ready.length?t('使用双方已选的同位置英雄','Use the two assigned picks'):t('双方还没有选出同位置英雄','No opposing picks assigned to the same role yet')}><Swords size={15}/>{t('从选禁台带入','Use draft picks')}</button>
 </section>
 {chooseLane&&<Dialog title={t('双方已有选人的分路','Available draft matchups')} close={()=>offer(false)}>
 <div className="stack">{ready.map(r=>{
 const row=fromDraft(s,r)!
 return <button className="listBtn" key={r} onClick={()=>{change(row);offer(false)}}>{role(r)} · {name(row.a)} vs {name(row.b)}<ChevronRight size={16}/></button>
 })}</div></Dialog>}
 {!b?<section className="panel empty"><p>{t('选禁台上这个位置还没有对手。请自行选择要研究的英雄。','No opponent is assigned to this role yet. Choose one to compare.')}</p>
 <button className="btn" onClick={()=>pick('b')}>{t('选择对手','Choose opponent')}</button>
 <a href={external(item).pro} target="_blank" rel="noreferrer">{t('职业选手排位','Pro player games')} · {name(item.a)} <ArrowUpRight size={14}/></a></section>:<div className="matchGrid">
 <div className="pageStack">
 <section className="panel matchCard">
 <div className="row spread wrap"><h2>{t('职业比赛','Pro games')} <span className="matchPatch">{t('版本 ','Patch ')}{publicPatch(patch)}</span></h2>
 <button className="link" aria-pressed={wide} onClick={()=>expand(!wide)} data-testid="older">{wide?t('只看本版本','Only this patch'):t('加看前两个版本','Include two earlier patches')}</button></div>
 <div className="sampleCount"><strong>{number(pro.total)}</strong><div>{t('场对位','games with this matchup')}<small>{wide?t('近 60 天内的两个旧版本 · 本版本 ','Earlier patches within 60 days · This patch ')+pro.exactPairs+' / '+pro.exact:t('本版本已收录 ','From ')+number(pro.exact)+t(' 场比赛',' tracked games on this patch')}</small></div></div>
 {!pro.total?<p className="muted">{t('没有找到双方在这个位置直接交手的记录。','No games with both champions in this role.')}</p>:<>
 <Rate result={pro} champion={a}/>
 {!!pro.gdCount&&<div className="row spread wrap"><span>{name(a)} · {t('15 分钟平均经济差','mean gold difference at 15')}</span><b className="mono">{pro.gd!>0?'+':''}{number(pro.gd!)} <small>n = {pro.gdCount}</small></b></div>}
 <details><summary>{t('逐局核查','See individual games')}</summary>
 <div className="laneGames">
 {pro.examples.map(g=>{
 const m=matches.get(g.id)
 const info=<><span>{g.date} · {g.league}<small>{m?m.sides.map(x=>initials(x.name)).join(' – '):g.id} · {publicPatch(g.patch)}</small></span>
 <span className="mono">{name(a)} · {g.won?'W':'L'}<small>GD15 {g.gd===null?'—':(g.gd>0?'+':'')+number(g.gd)}</small></span></>
 return m?<button key={g.id} className="recheck" onClick={()=>replay(m,m.sides[g.blue?0:1].name,12)}>{info}<ChevronRight size={15}/></button>:<div key={g.id} className="recheck">{info}</div>
 })}</div></details>
 </>}
 <small>ChainCC · {t('实际位置。仅记录双方可核对的经济差。','Recorded positions. Gold differences must agree on both sides.')} {!historical&&t('截至 ','Through ')+source.through}</small>
 </section>
 {historical?<div className="panel matchCard separation"><div><h2>{t('想看高手排位？','Looking for ranked games?')}</h2>
 <p className="muted">{t('近期排位不计入这场复盘。','Recent ranked games are excluded from this replay.')}</p></div>
 <button className="btn" onClick={()=>setBrowse(true)}>{t('查看近期样本','See recent data')}<ChevronRight size={16}/></button></div>:<section className="panel matchCard">
 <div className="row spread wrap"><h2>{t('欧服排位','EUW ranked')}<span className="matchPatch">{t('大师以上标签','Master+ label')}</span></h2><small>{ladder.start} – {ladder.through}</small></div>
 <div className="sampleCount"><strong>{number(ranked.total)}</strong><div>{t('场对位','games with this matchup')}<small>{t('未提供补丁号。按整局胜负统计。','Patch unknown. Results are for the whole game.')}</small></div></div>
 <Rate result={ranked} champion={a}/>
 <details><summary>{t('这个样本可靠吗？','How useful is this sample?')}</summary>
 <div className="stack">
 <p className="muted">{t('每局只有一个段位标签，不代表十人全是大师。95% 区间是粗略参考，不能排除玩家重复出场和版本变化。','Each game has a single rank label. Individual ranks are unknown. Intervals ignore repeat players and patch changes.')}</p>
 <p className="muted">{t('在最后五天留出的 ','In the final ')+number(ladder.test)+t(' 局中，按双方分路英雄预测胜负，准确率为 ',' held-out games, champion and role predicted the winning side ')+pct(ladder.results.role.accuracy)+t('，加上对位关系后为 ',' of the time. Adding opponent matchups gave ')+pct(ladder.results.pair.accuracy)+t('。职业赛模型单独训练。','. The pro model is trained separately.')}</p>
 </div></details>
 </section>}
 </div>
 <Links item={item}/>
 </div>}
 {side&&<Dialog title={role(lane)+' · '+t('选择英雄','Choose a champion')} close={()=>pick(undefined)} wide>
 <ChooseChampion date={cutoff??null} candidates={allIds.filter(id=>id!==item[side==='a'?'b':'a'])} pick={edit} selected={item[side]} details={id=>rolesAt(id,cutoff).map(role).join(' / ')}/>
 </Dialog>}
 </div>
}
