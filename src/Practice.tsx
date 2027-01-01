import { useContext, useMemo, useState } from 'react'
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
import { rehearse, samePair } from './lasttwo'
import { counterplay, openingKey, simulationKey } from './pressure'
import { scope } from './evidence'
import { contrast, drillHistory } from './strategy'
import { stageAudit, trajectory } from './model'
import { publicPatch } from './matchups'
import { countText, difference } from './ShiftPlot'
import { useApp, Portrait, RoleMark, useField, ViewMemory } from './ui'

// Featured demo console fixture; guarded by canGuide(s) in App.tsx.
const blocked = historical(demo, 'FlyQuest').bans.slice(3) as Pair
const denial = 'Swain'
const keyOf = (p: Pair) => [...p].sort().join('|')
const pct = (n: number, d: number) => (d ? Math.round((100 * n) / d) + '%' : '—')
const signed = (n: number | null) => (n === null ? '—' : n > 0 ? '+' + n : String(n))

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

export function Practice() {
  const { s, t, name, role, go, set, open, report } = useApp()
  const cache = useContext(ViewMemory)
  const g = active(s)
  const [step, advance] = useField('practice.step', 0)
  const [, choose] = useField<Pair | undefined>('lab.bans' + openingKey(s), undefined)
  const [version] = useField('lab.version', 0)
  const [familiar, change] = useField('practice.familiar', false)
  const [hoverPair, setHoverPair] = useState<Pair | null>(null)

  const run = useMemo(() => rehearse(s, 0, 1), [s])
  const runSecond = useMemo(() => rehearse(s, 1, 1), [s])
  const option = run.extra.find((e) => e.i === (familiar ? 4 : 3)) ?? run.extra[0]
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
  const locked = past(s)
  const est = useMemo(() => trajectory(s), [s])
  const estNow = est ? est.values[est.values.length - 1] : undefined
  const g5Audit = stageAudit.game5[g.actions.length]
  const rival = report[1]
  const cellIndex = useMemo(
    () => new Map(run.tests.map((x) => [keyOf(x.pair), x])),
    [run.tests],
  )
  const gainKeys = useMemo(() => new Set(option.gains.map((x) => keyOf(x.pair))), [option.gains])
  const scores = run.tests.map((v) => ({ kept: v.safe, gain: gainKeys.has(keyOf(v.pair)) }))
  const gainCount = scores.filter((x) => x.gain).length
  const restCount = scores.length - run.safe - gainCount
  const words = (p: Pair) => p.map(name).join(' + ')
  const usPicks = picks(g, 0)
  const rivalPicks = picks(g, 1)
  const usCode = initials(s.teams[0])
  const rivalCode = initials(s.teams[1])
  const rolePair = (h: { first: number; second: number }) =>
    `${role(s.book.roles[0])} ${h.first}${t(' 场', '')} · ${role(s.book.roles[1])} ${h.second}${t(' 场', '')}`
  const topPriorNote = (() => {
    if (!topDrill || !topHistory) return ''
    const zeroRoles = [
      topHistory.first === 0 ? `${name(topDrill.line[0])} ${role(s.book.roles[0])}` : '',
      topHistory.second === 0 ? `${name(topDrill.line[1])} ${role(s.book.roles[1])}` : '',
    ].filter(Boolean)
    return zeroRoles.length
      ? ` · ${zeroRoles.join(' / ')} ${t('0 场', '0 games')}`
      : ` · ${rolePair(topHistory)}`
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
    cache.set(simulationKey(s, bans, version) + 'taken', simulateDenial ? [denial] : [])
    if (apply) set({ ...s, book })
    go('lab')
  }

  return (
    <article className="practice consoleHome" data-testid="practice">
      <header className="consoleHeader">
        <div>
          <span className="consoleMeta">
            LCS · {t('第 ', 'Game ')}
            {s.games.length} · {g.blue === 0 ? t('蓝方', 'Blue side') : t('红方', 'Red side')} ·{' '}
            {g.first === 0 ? t('先选', 'First pick') : t('后选', 'Second pick')}
          </span>
          <h1>
            {s.teams[0]} <span>2 – 2</span> {s.teams[1]}
          </h1>
          <p className="muted">
            {demo.date.slice(0, 10)} · {t('版本 ', 'Patch ') + publicPatch(s.patch)} · {locked.size}{' '}
            {t('名英雄跨局锁定，只剩打野和中路', 'Fearless locks · Jungle & Mid left')}
          </p>
        </div>
        <div className="consoleActions">
          <button className="btn subtleBtn" onClick={() => open('archives')}>
            <History size={15} />
            {t('切换比赛', 'Pro games')}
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

        <button className="summaryStat" onClick={() => viewAll(false, blocked, step > 0)}>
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
            {estNow !== undefined ? `${usCode} ${(100 * estNow).toFixed(1)}%` : '—'}
          </strong>
          <span className="statNote">
            {t('第 ', 'Turn ')}
            {g.actions.length}
            {t(' 手', '')}
            {g5Audit
              ? ` · ${t('决胜局准确率', 'G5 acc')} ${Math.round(100 * g5Audit.accuracy)}% (n=${g5Audit.n})`
              : ''}
          </span>
        </button>
      </section>

      <div className="consoleMainGrid">
        <section className="panel consoleSurface practiceMain">
          <div className="surfaceTop">
            <div>
              <span className="contextPill">
                {t(
                  '第 5 局推演预览 · 第 12 手后（已略首轮 6 禁与我方 2 禁）',
                  'G5 preview · After turn 12 (first 6 & our 2 bans omitted)',
                )}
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
              <small>{usCode}</small>
              <div>
                {usPicks.map((cid) => (
                  <span key={cid} title={name(cid)}>
                    <Portrait id={cid} />
                  </span>
                ))}
              </div>
            </div>
            <span className="stripDivider" aria-hidden="true" />
            <div className="miniTeam">
              <div>
                {rivalPicks.map((cid) => (
                  <span key={cid} title={name(cid)}>
                    <Portrait id={cid} />
                  </span>
                ))}
              </div>
              <small>{rivalCode}</small>
            </div>
            <span className="stripDivider" aria-hidden="true" />
            <div className="practiceBans">
              <span>{t(`假设 ${rivalCode} 禁`, `If ${rivalCode} bans`)}</span>
              {blocked.map((id) => (
                <span className="miniBan" key={id} title={name(id)}>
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
                    {scores.map((x, i) => (
                      <i className={x.kept ? 'kept' : x.gain ? 'gain' : ''} key={i} />
                    ))}
                  </div>
                  <p className="muted tinyNote">
                    {t(
                      `原稳 ${run.safe} · 新增 ${gainCount} · 其余 ${restCount}　|　赛前同位置：`,
                      `Base ${run.safe} · +${gainCount} new · ${restCount} rest · Prior: `,
                    )}
                    {option.line
                      .map(
                        (id, i) =>
                          `${name(id)} ${role(s.book.roles[i])} ${i ? history.second : history.first}${t(' 场', '')}`,
                      )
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
                    `${rivalCode} 还能先抢走 1 人，再轮到 ${usCode} 连选两人。`,
                    `${rivalCode} still picks once before ${usCode} locks both.`,
                  )}
                </p>
                <button className="btn primary" data-testid="take-swain" onClick={() => advance(1)}>
                  {t(`模拟 ${rivalCode} 抢走${name(denial)}`, `Let ${rivalCode} take ${name(denial)}`)}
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

          <div className="prepSection">
            <span className="groupMicro">
              {t(`已准备的 ${run.live.length} 组预案（赛前同位置出场）`, `Prepared pairs (${run.live.length}) · prior role games`)}
            </span>
            <div className="prepLedger">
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
          </div>
        </section>

        <section className="panel consoleSurface threatPanel">
          <div className="surfaceHead">
            <div>
              <h2>{t('最危险的双禁组合', 'Ban-pair risk')}</h2>
              <p className="muted">
                {t('21 种唯一组合，点击进入实验室排查', '21 unique pairs · click any to inspect')}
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
              role="grid"
              aria-label={t('上三角双禁风险图', 'Upper-triangle ban-pair risk grid')}
              onMouseLeave={() => setHoverPair(null)}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHoverPair(null)
              }}
            >
              <div className="triRow" role="row">
                <div className="triCorner" role="columnheader" aria-label={t('对手禁选', 'Rival bans')} />
                {cols.map((cid) => {
                  const isActive = hoverPair?.includes(cid)
                  return (
                    <div
                      key={cid}
                      role="columnheader"
                      className={'triColHead' + (isActive ? ' active' : '')}
                      title={name(cid)}
                    >
                      <Portrait id={cid} />
                      <span aria-hidden="true">{name(cid)}</span>
                    </div>
                  )
                })}
              </div>

              {rows.map((a, ri) => (
                <div className="triRow" role="row" key={a}>
                  <div
                    role="rowheader"
                    className={'triRowHead' + (hoverPair?.includes(a) ? ' active' : '')}
                    title={name(a)}
                  >
                    <Portrait id={a} />
                    <span aria-hidden="true">{name(a)}</span>
                  </div>
                  {cols.map((b, ci) => {
                    if (ci < ri) return <div className="triBlank" role="gridcell" key={b} />
                    const test = cellIndex.get(keyOf([a, b]))!
                    const isCurrent = samePair([a, b], blocked)
                    const status = !test.lines.length ? 'broken' : test.safe ? 'safe' : 'risk'
                    const label =
                      `${name(a)} + ${name(b)} · ` +
                      (status === 'safe'
                        ? t('稳住（防 1 次抢选）', 'Safe vs. 1 steal')
                        : status === 'risk'
                          ? t('怕抢选', 'Fragile')
                          : t('归零', '0 pairs left')) +
                      (isCurrent ? t(' · 当前预览', ' · current preview') : '')
                    return (
                      <div className="triSlot" role="gridcell" key={b}>
                        <button
                          type="button"
                          className={'triCell ' + status + (isCurrent ? ' isCurrent' : '')}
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
                      </div>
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
                t(
                  `白框为当前假设（${words(blocked)}）；点击任意一格进入实验室`,
                  `Outlined cell = current preview (${words(blocked)}) · click any cell to inspect`,
                )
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
                {rivalCode} {t('后期偏好变化', 'late-game shifts')}
              </h2>
              <p className="muted mono">
                {t('赛前 ', 'Prior ')}
                {rivalRows.length} {t('局', 'games')} · {t('胜负', 'W–L')} {rival.wins}–
                {rivalRows.length - rival.wins} · {t('首龙', 'First dragon')}{' '}
                {pct(rival.dragon, rival.dragonN)} · {t('15 分钟经济差', 'Gold @15m')}{' '}
                {signed(rival.gd)}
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
              const lockedIn = locked.get(row.id)
              return (
                <button
                  key={row.id}
                  type="button"
                  className={'calmShiftRow' + (lockedIn !== undefined ? ' isLocked' : '')}
                  title={
                    lockedIn !== undefined
                      ? `${name(row.id)} · G${lockedIn + 1}${t(' 已选用，本局跨局锁定', ' pick · locked this game')}`
                      : name(row.id)
                  }
                  onClick={() => go('scout')}
                >
                  <span className="calmShiftId">
                    <Portrait id={row.id} />
                    <span className="calmShiftName">
                      <b>
                        {name(row.id)}
                        {lockedIn !== undefined && (
                          <span className="lockTag">G{lockedIn + 1}</span>
                        )}
                      </b>
                      <small className="mobileCounts mono">
                        {countText(row.early)} → {countText(row.late)}
                      </small>
                    </span>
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
            <span className="deskShiftHint">
              {t(
                '赛前选用率变化：空心点为 G1–2，实心点为 G3–5 · G4 等标记表示本局已锁定。',
                'Pick-rate shift (prior games): hollow dot G1–2 · solid dot G3–5 · G4 = locked out.',
              )}
            </span>
            <span className="mobShiftHint">
              {t(
                '赛前选用率变化：G1–2 → G3–5 · G4 等标记表示本局已锁定。',
                'Pick-rate shift (prior games): G1–2 → G3–5 · G4 = locked out.',
              )}
            </span>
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
              <button type="button" className="calmLinkRow" onClick={() => viewAll(false, blocked, step > 0)}>
                <Check size={15} className="linkIcon" />
                <div>
                  <b>{t('两位置均出场过：', 'Role-experienced backup: ') + words(altDrill.line)}</b>
                  <small>
                    {run.safe} → {altDrill.safe} / {run.total}
                    {altHistory
                      ? ` · ${rolePair(altHistory)} · ${t('同局', 'together')} ${altHistory.joint}`
                      : ''}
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
