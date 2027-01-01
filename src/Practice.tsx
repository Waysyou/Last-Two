import { useMemo, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronRight,
  FileText,
  Grid2x2,
  History,
  Layers3,
  Plus,
  RotateCcw,
  Slash,
  Zap,
} from 'lucide-react'
import { demo, initials, historical } from './data'
import { active, example, past, picks, sameTape, type Series, type Pair } from './draft'
import { rehearse } from './lasttwo'
import { counterplay, openingKey, simulationKey } from './pressure'
import { scope } from './evidence'
import { contrast, drillHistory } from './strategy'
import { trajectory } from './model'
import { publicPatch } from './matchups'
import { countText, difference } from './ShiftPlot'
import { useApp, Portrait, RoleMark, useField } from './ui'

export function canGuide(s: Series) {
  const g = active(s)
  return (
    g.ref === demo.id &&
    s.teams[0] === 'Cloud9' &&
    g.actions.length === 12 &&
    sameTape(s) &&
    !Object.keys(g.pins).length &&
    JSON.stringify(s.book) === JSON.stringify(example()) &&
    !s.requireExperience &&
    (!s.study || (s.study.first === 0 && s.study.denials === 1))
  )
}

const blocked = historical(demo, 'FlyQuest').bans.slice(3) as Pair
const denial = 'Swain'
const keyOf = (p: Pair) => [...p].sort().join('|')
const pct = (n: number, d: number) => (d ? Math.round((100 * n) / d) + '%' : '—')

export function Practice() {
  const { s, t, name, role, go, set, open, report } = useApp()
  const g = active(s)
  const [step, advance] = useField('practice.step', 0)
  const [, choose] = useField<Pair | undefined>('lab.bans' + openingKey(s), undefined)
  const [version] = useField('lab.version', 0)
  const [, deny] = useField<string[]>(simulationKey(s, blocked, version) + 'taken', [])
  const [familiar, change] = useField('practice.familiar', false)
  const [hoverPair, setHoverPair] = useState<Pair | null>(null)

  const run = useMemo(() => rehearse(s, 0, 1), [s])
  const runSecond = useMemo(() => rehearse(s, 1, 1), [s])
  const option = run.extra.find((e) => e.i === (familiar ? 4 : 3))!
  const topDrill = run.extra[0]
  const altDrill = run.extra.find((e) => e.i === 4)
  const useNew = step === 2
  const book = { ...s.book, enabled: s.book.enabled.map((v, i) => v || i === option.i) }
  const scenario = useNew ? { ...s, book } : s
  const tested = counterplay(scenario, blocked, '', step ? [denial] : [])
  const line = tested.survivors[0]
  const shown = line ?? s.book.pairs[0]
  const sample = useMemo(() => scope(s.teams[0], s.cutoff), [s.teams, s.cutoff])
  const rivalRows = useMemo(() => scope(s.teams[1], s.cutoff), [s.teams, s.cutoff])
  const history = useMemo(() => drillHistory(s, sample, option.line), [s, sample, option])
  const topHistory = useMemo(
    () => (topDrill ? drillHistory(s, sample, topDrill.line) : undefined),
    [s, sample, topDrill],
  )
  const altHistory = useMemo(
    () => (altDrill ? drillHistory(s, sample, altDrill.line) : undefined),
    [s, sample, altDrill],
  )
  const shifts = useMemo(
    () => contrast(rivalRows, s.teams[1], 'picks').slice(0, 4),
    [rivalRows, s.teams],
  )
  const est = useMemo(() => trajectory(s), [s])
  const estNow = est ? est.values[est.values.length - 1] : undefined
  const rival = report[1]
  const cellIndex = useMemo(
    () => new Map(run.tests.map((x) => [keyOf(x.pair), x])),
    [run.tests],
  )
  const scores = run.tests.map((v) => [
    v.safe,
    option.gains.some((x) => x.pair === v.pair || x.pair.join('|') === v.pair.join('|')),
  ])
  const words = (p: Pair) => p.map(name).join(' + ')
  const usPicks = picks(g, 0)
  const rivalPicks = picks(g, 1)
  const rolePair = (h: { first: number; second: number }) =>
    `${role(s.book.roles[0])} ${h.first} · ${role(s.book.roles[1])} ${h.second}`
  const topPriorNote = (() => {
    if (!topDrill || !topHistory) return ''
    if (topHistory.first === 0) return ` · ${name(topDrill.line[0])} ${role(s.book.roles[0])} 0`
    if (topHistory.second === 0)
      return ` · ${name(topDrill.line[1])} ${role(s.book.roles[1])} ${t('0 场', '0 prior')}`
    return ` · ${rolePair(topHistory)}`
  })()
  const hoverTest = hoverPair ? cellIndex.get(keyOf(hoverPair)) : undefined
  const hoverStatus = hoverTest
    ? !hoverTest.lines.length
      ? t('归零（无预案可用）', 'Wipeout (0 pairs left)')
      : hoverTest.safe
        ? t('稳住（防 1 次抢选）', 'Safe vs. 1 steal')
        : t('怕抢选（可被单抢打穿）', 'Fragile (1 steal breaks it)')
    : ''
  const cols = run.universe.slice(1)
  const rows = run.universe.slice(0, -1)

  function viewAll(apply = false, bans: Pair = blocked, simulateDenial = step > 0) {
    choose(bans)
    deny(simulateDenial ? [denial] : [])
    if (apply) set({ ...s, book })
    go('lab')
  }

  return (
    <article className="practice consoleHome" data-testid="practice">
      <header className="consoleHeader">
        <div>
          <span className="consoleMeta">
            LCS · {t('第 5 局', 'Game 5')} · {g.blue === 0 ? t('蓝方', 'Blue side') : t('红方', 'Red side')} ·{' '}
            {g.first === 0 ? t('先选', 'First pick') : t('后选', 'Second pick')}
          </span>
          <h1>
            Cloud9 <span>2 – 2</span> FlyQuest
          </h1>
          <p className="muted">
            {demo.date.slice(0, 10)} · {t('版本 ', 'Patch ') + publicPatch(s.patch)} ·{' '}
            {past(s).size} {t('名英雄跨局锁定，只剩打野和中路', 'Fearless locks · Jungle & Mid left')}
          </p>
        </div>
        <div className="consoleActions">
          <button className="btn subtleBtn" onClick={() => open('archives')}>
            <History size={15} />
            {t('切换比赛', 'Pro games')}
          </button>
          <button className="btn subtleBtn" onClick={() => go('brief')}>
            <FileText size={15} />
            {t('战术卡', 'Brief')}
          </button>
          <button className="btn" onClick={() => go('draft')} data-testid="full-board">
            {t('完整 BP', 'Open draft')}
            <ArrowRight size={15} />
          </button>
        </div>
      </header>

      <section className="consoleSummary panel" aria-label={t('关键指标', 'Key metrics')}>
        <button className="summaryStat" onClick={() => viewAll(false, blocked, false)}>
          <span className="statLabel">{t('双禁后仍有预案', 'Open after bans')}</span>
          <strong className="mono">
            {run.open}
            <small> / {run.total}</small>
          </strong>
          <span className="statNote">
            {run.failed.length} {t('组双禁直接归零', 'ban pairs leave 0')}
          </span>
          <span className="statBar" aria-hidden="true">
            <i style={{ width: `${(100 * run.open) / run.total}%` }} />
          </span>
        </button>

        <button className="summaryStat" onClick={() => viewAll(false, blocked, false)}>
          <span className="statLabel">{t('防 1 次抢选', 'Safe vs. 1 steal')}</span>
          <strong className="mono isMint">
            {run.safe}
            <small> / {run.total}</small>
          </strong>
          <span className="statNote mono">
            {t('后选对照', 'If picking 2nd')}: {runSecond.safe} / {runSecond.total}
          </span>
          <span className="statBar" aria-hidden="true">
            <i className="isMint" style={{ width: `${(100 * run.safe) / run.total}%` }} />
          </span>
        </button>

        <button className="summaryStat" onClick={() => viewAll(false, blocked, true)}>
          <span className="statLabel">{t('最推荐补练', 'Top backup to drill')}</span>
          <strong className="statPair">{topDrill ? words(topDrill.line) : '—'}</strong>
          <span className="statNote">
            {topDrill ? (
              <>
                <b className="mono isMint">
                  {run.safe} → {topDrill.safe}
                </b>
                {topPriorNote}
              </>
            ) : (
              '—'
            )}
          </span>
        </button>

        <button className="summaryStat" onClick={() => go('draft')}>
          <span className="statLabel">{t('当前胜率参考', 'Win estimate')}</span>
          <strong className="mono">
            {estNow !== undefined
              ? `${initials(s.teams[0])} ${(100 * estNow).toFixed(1)}%`
              : '—'}
          </strong>
          <span className="statNote">
            {t('第 12 手 · 决胜局样本小 (n=59)', 'Turn 12 · Small G5 sample (n=59)')}
          </span>
        </button>
      </section>

      <div className="consoleMainGrid">
        <section className="panel consoleSurface practiceMain">
          <div className="surfaceTop">
            <div>
              <span className="contextPill">
                {t('第 5 局快照 · 轮到 C9 选最后两人前', 'G5 snapshot · Turn 12 · Before C9 locks')}
              </span>
              <h2>
                {!line
                  ? t('准备的三组都选不出来了', 'No prepared pair left')
                  : useNew
                    ? t('这组备选能抗住抢选', 'This pair is still open')
                    : t('只剩一组中野可选', 'One prepared pair left')}
              </h2>
            </div>
            {(useNew || step > 0) && (
              <button
                className="tiny"
                onClick={() => {
                  advance(0)
                  change(false)
                }}
              >
                <RotateCcw size={13} />
                {t('重来', 'Reset')}
              </button>
            )}
          </div>

          <div className="draftStrip">
            <div className="miniTeam">
              <small>{initials(s.teams[0])}</small>
              <div>
                {usPicks.map((cid) => (
                  <Portrait key={cid} id={cid} />
                ))}
              </div>
            </div>
            <span className="stripDivider" aria-hidden="true" />
            <div className="miniTeam">
              <div>
                {rivalPicks.map((cid) => (
                  <Portrait key={cid} id={cid} />
                ))}
              </div>
              <small>{initials(s.teams[1])}</small>
            </div>
            <span className="stripDivider" aria-hidden="true" />
            <div className="practiceBans">
              <span>{t('FLY 二轮禁', 'FLY bans')}</span>
              {blocked.map((id) => (
                <span className="miniBan" key={id}>
                  <i>
                    <Portrait id={id} />
                    <Slash size={20} />
                  </i>
                  {name(id)}
                </span>
              ))}
              {step > 0 && (
                <span className="miniBan simulated">
                  {t('模拟抢选：', 'Steal: ')}
                  {name(denial)}
                </span>
              )}
            </div>
          </div>

          <div className="practiceResult" aria-live="polite">
            <div className="pickDuo">
              {shown.map((id, i) => (
                <div key={id} className={'bigPick ' + (!line && id === denial ? 'gone' : '')}>
                  <div className="pickImage">
                    <Portrait id={id} />
                    {!line && id === denial && <span>{t('被抢选', 'Taken')}</span>}
                  </div>
                  <b>{name(id)}</b>
                  <small>
                    <RoleMark r={s.book.roles[i]} size={13} />
                    {role(s.book.roles[i])}
                  </small>
                </div>
              ))}
              <Plus className="duoPlus" size={18} />
            </div>

            {useNew && (
              <div className="gainInline">
                <div className="caseNumber">
                  <span>{run.safe}</span>
                  <ArrowRight size={15} />
                  {option.safe}
                  <small>/ {run.total}</small>
                </div>
                <div className="gainDetails">
                  <div className="caseTicks compactTicks" aria-hidden="true">
                    {scores.map(([kept, gain], i) => (
                      <i className={kept ? 'kept' : gain ? 'gain' : ''} key={i} />
                    ))}
                  </div>
                  <p className="muted tinyNote">
                    {t('历史同位置：', 'Prior in role: ')}
                    {option.line
                      .map((id, i) => `${name(id)} ${role(s.book.roles[i])} ${i ? history.second : history.first}`)
                      .join(' · ')}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="practiceAction consoleActionRow">
            {step === 0 ? (
              <>
                <p>
                  {t(
                    'FLY 还能先抢走 1 人，再轮到 C9 连选两人。',
                    'FLY still picks once before C9 locks both.',
                  )}
                </p>
                <button className="btn primary" data-testid="take-swain" onClick={() => advance(1)}>
                  {t('模拟 FLY 抢走斯维因', 'Let FLY take Swain')}
                  <ArrowRight size={15} />
                </button>
              </>
            ) : step === 1 ? (
              <>
                <p>{t('换一组不依赖被禁/被抢英雄的备选。', 'Try a backup unaffected by these bans or steal.')}</p>
                <button className="btn primary" data-testid="try-pair" onClick={() => advance(2)}>
                  {t('试试 ', 'Try ') + words(option.line)}
                  <ArrowRight size={15} />
                </button>
              </>
            ) : (
              <>
                <button className="link alternative" data-testid="compare-pair" onClick={() => change(!familiar)}>
                  {t('对比 ', 'Compare ') + words(s.book.pairs[familiar ? 3 : 4])}
                  <ChevronRight size={14} />
                </button>
                <button className="btn primary" data-testid="keep-pair" onClick={() => viewAll(true)}>
                  {t('加入备选并验证全部 21 禁', 'Add pair & test all 21 bans')}
                  <ArrowRight size={15} />
                </button>
              </>
            )}
          </div>

          <div className="prepLedger" aria-label={t('已准备的三组预案', 'Prepared pairs')}>
            {run.live.map((p) => {
              const lost = p.find((id) => blocked.includes(id)) || (step && p.includes(denial) ? denial : null)
              const h = drillHistory(s, sample, p)
              return (
                <div key={p.join('-')} className={'prepRow' + (lost ? ' isOut' : '')}>
                  <div className="smallDuo">
                    {p.map((id) => (
                      <Portrait key={id} id={id} />
                    ))}
                  </div>
                  <b>{words(p)}</b>
                  <span className="prepStatus">
                    {lost ? (
                      name(lost) + (lost === denial ? t(' 被抢走', ' taken') : t(' 被禁用', ' banned'))
                    ) : (
                      <>
                        <Check size={13} />
                        {t('可用', 'Open')} · {rolePair(h)}
                      </>
                    )}
                  </span>
                </div>
              )
            })}
          </div>
        </section>

        <section className="panel consoleSurface threatPanel">
          <div className="surfaceHead">
            <div>
              <h2>{t('最危险的双禁组合', 'Ban-pair risk')}</h2>
              <p className="muted">
                {t('21 种唯一组合，无重复镜像', '21 unique pairs · click any to inspect')}
              </p>
            </div>
            <button className="link" onClick={() => viewAll(false, blocked, false)} data-testid="all-bans">
              <Grid2x2 size={14} />
              {t('完整实验室', 'Full lab')}
            </button>
          </div>

          {run.failed.length > 0 && (
            <div className="wipeList">
              <span className="groupMicro">
                {t('会打穿全部预案（归零）', 'Leaves 0 pairs')} · {run.failed.length}
              </span>
              {run.failed.slice(0, 4).map((x) => (
                <button
                  key={x.pair.join('-')}
                  type="button"
                  className="wipeRow"
                  onClick={() => viewAll(false, x.pair, false)}
                >
                  <span className="smallDuo">
                    {x.pair.map((id) => (
                      <Portrait key={id} id={id} />
                    ))}
                  </span>
                  <b>{words(x.pair)}</b>
                  <span className="wipeTag">{t('归零', '0 left')}</span>
                  <ChevronRight size={14} />
                </button>
              ))}
            </div>
          )}

          <div className="triWrap">
            <div className="triHeader">
              <span className="groupMicro">{t('全部 21 组总览', 'All 21 pairs')}</span>
              <span className="triLegend">
                <span>
                  <i className="lgSafe" />
                  {t('稳', 'Safe')} {run.safe}
                </span>
                <span>
                  <i className="lgRisk" />
                  {t('险', 'Fragile')} {run.open - run.safe}
                </span>
                <span>
                  <i className="lgOut" />
                  {t('归零', '0 left')} {run.failed.length}
                </span>
              </span>
            </div>

            <div
              className="triGrid"
              role="group"
              aria-label={t('上三角双禁风险图', 'Upper-triangle ban-pair risk grid')}
              onMouseLeave={() => setHoverPair(null)}
            >
              <div className="triCorner" aria-hidden="true" />
              {cols.map((cid) => {
                const isActive = hoverPair?.includes(cid)
                return (
                  <div
                    key={cid}
                    className={'triColHead' + (isActive ? ' active' : '')}
                    title={name(cid)}
                  >
                    <Portrait id={cid} />
                  </div>
                )
              })}

              {rows.map((a, ri) => (
                <div className="triRow" key={a}>
                  <div
                    className={'triRowHead' + (hoverPair?.includes(a) ? ' active' : '')}
                    title={name(a)}
                  >
                    <Portrait id={a} />
                    <span>{name(a)}</span>
                  </div>
                  {cols.map((b, ci) => {
                    if (ci < ri) return <span className="triBlank" key={b} aria-hidden="true" />
                    const test = cellIndex.get(keyOf([a, b]))!
                    const status = !test.lines.length ? 'broken' : test.safe ? 'safe' : 'risk'
                    const label =
                      `${name(a)} + ${name(b)} · ` +
                      (status === 'safe'
                        ? t('稳住（防 1 次抢选）', 'Safe vs. 1 steal')
                        : status === 'risk'
                          ? t('怕抢选', 'Fragile')
                          : t('归零', '0 pairs left'))
                    return (
                      <button
                        key={b}
                        type="button"
                        className={'triCell ' + status}
                        title={label}
                        aria-label={label}
                        onMouseEnter={() => setHoverPair([a, b])}
                        onFocus={() => setHoverPair([a, b])}
                        onClick={() => viewAll(false, [a, b], false)}
                      >
                        {status === 'safe' ? (
                          <Check size={12} strokeWidth={2.6} />
                        ) : status === 'broken' ? (
                          '×'
                        ) : (
                          <i className="riskDot" aria-hidden="true" />
                        )}
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>

            <p className="triReadout" aria-live="polite">
              {hoverPair ? (
                <>
                  <b>{words(hoverPair)}</b> · {hoverStatus}
                </>
              ) : (
                t('悬停或点击任意一格，查看该双禁对策', 'Hover or click any cell to inspect that ban pair')
              )}
            </p>
          </div>
        </section>
      </div>

      <div className="consoleLowerGrid">
        <section className="panel consoleSurface">
          <div className="surfaceHead">
            <div>
              <h2>
                {initials(s.teams[1])} {t('后期偏好变化', 'late-game shifts')}
              </h2>
              <p className="muted mono">
                {t('赛前 ', 'Prior ')}
                {rivalRows.length} {t('局', 'games')} · {t('胜', 'W')} {rival.wins}–{rivalRows.length - rival.wins} ·{' '}
                {t('首龙', 'First dragon')} {pct(rival.dragon, rival.dragonN)} ·{' '}
                {t('15 分钟经济差', 'Gold @15m')} {rival.gd ?? '—'}
              </p>
            </div>
            <button className="link" onClick={() => go('scout')}>
              {t('完整侦察', 'Scout')}
              <ChevronRight size={14} />
            </button>
          </div>

          <div className="calmShiftList">
            {shifts.map((row) => {
              const x = row.early.rate * 100
              const y = row.late.rate * 100
              return (
                <button key={row.id} type="button" className="calmShiftRow" onClick={() => go('scout')}>
                  <span className="calmShiftId">
                    <Portrait id={row.id} />
                    <b>{name(row.id)}</b>
                  </span>
                  <span className="mono shiftCounts">{countText(row.early)}</span>
                  <span className="miniAxis" aria-hidden="true">
                    <span className="miniSlope" style={{ left: Math.min(x, y) + '%', width: Math.abs(y - x) + '%' }} />
                    <i className="miniPt hollow" style={{ left: x + '%' }} />
                    <i className="miniPt solid" style={{ left: y + '%' }} />
                  </span>
                  <span className="mono shiftCounts">{countText(row.late)}</span>
                  <span className={'mono shiftDelta ' + (row.change > 0 ? 'pos' : 'neg')}>
                    {difference(row.change)} pp
                  </span>
                </button>
              )
            })}
          </div>
          <p className="muted tinyNote shiftLegend">
            {t('空心点为 G1–2，实心点为 G3–5；仅使用本场之前的数据。', 'Hollow dot: G1–2 · Solid dot: G3–5 · Strictly prior games.')}
          </p>
        </section>

        <section className="panel consoleSurface">
          <div className="surfaceHead">
            <div>
              <h2>{t('接下来去哪排查', 'More checks')}</h2>
              <p className="muted">
                {t('所有分析都在本地离线完成', 'Everything runs locally & offline')}
              </p>
            </div>
          </div>

          <div className="calmLinkList">
            {altDrill && (
              <button type="button" className="calmLinkRow" onClick={() => viewAll(false, blocked, true)}>
                <Check size={15} className="linkIcon" />
                <div>
                  <b>{t('稳妥备选：', 'Familiar backup: ') + words(altDrill.line)}</b>
                  <small>
                    {run.safe} → {altDrill.safe} / {run.total}
                    {altHistory ? ` · ${rolePair(altHistory)}` : ''}
                  </small>
                </div>
                <ChevronRight size={15} />
              </button>
            )}
            <button type="button" className="calmLinkRow" onClick={() => go('matchups')}>
              <Zap size={15} className="linkIcon" />
              <div>
                <b>{t('同位置对位', 'Lane matchups')}</b>
                <small>{t('对比职业赛场与欧服大师以上样本', 'Pro history + EUW Master+ reference')}</small>
              </div>
              <ChevronRight size={15} />
            </button>
            <button type="button" className="calmLinkRow" onClick={() => go('series')}>
              <Layers3 size={15} className="linkIcon" />
              <div>
                <b>{t('跨局替换测试', 'Series swap')}</b>
                <small>{t('如第 4 局提前拿瑟庄妮，第 5 局会少哪些牌', 'See how a G4 pick reshapes Game 5 bans')}</small>
              </div>
              <ChevronRight size={15} />
            </button>
            <button type="button" className="calmLinkRow" onClick={() => go('brief')}>
              <FileText size={15} className="linkIcon" />
              <div>
                <b>{t('教练战术卡', 'Coach brief')}</b>
                <small>{t('导出 PDF / Markdown 给赛前会议使用', 'Print A4 or export Markdown notes')}</small>
              </div>
              <ChevronRight size={15} />
            </button>
          </div>
        </section>
      </div>
    </article>
  )
}
