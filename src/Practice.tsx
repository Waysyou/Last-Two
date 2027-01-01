import { useMemo } from 'react'
import {
  ArrowRight,
  Ban,
  Check,
  ChevronRight,
  FileText,
  Grid2x2,
  History,
  Layers3,
  Plus,
  RotateCcw,
  Slash,
  Swords,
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

  function viewAll(apply = false, bans: Pair = blocked, simulateDenial = step > 0) {
    choose(bans)
    deny(simulateDenial ? [denial] : [])
    if (apply) set({ ...s, book })
    go('lab')
  }

  return (
    <article className="practice consoleHome" data-testid="practice">
      <div className="practiceIntro consoleHeader">
        <div>
          <span className="kicker">
            {t('战术控制台', 'Draft console')} · LCS · {t('第 5 局', 'GAME 5')} ·{' '}
            {g.blue === 0 ? t('蓝方', 'BLUE') : t('红方', 'RED')} ·{' '}
            {g.first === 0 ? t('先选', '1ST PICK') : t('后选', '2ND PICK')}
          </span>
          <h1>
            Cloud9 <span>2 – 2</span> FlyQuest
          </h1>
          <p className="muted">
            {demo.date.slice(0, 10)} · {t('版本 ', 'Patch ') + publicPatch(s.patch)} ·{' '}
            {past(s).size} {t('名英雄跨局锁定，还差打野和中路', 'Fearless locks · Jungle & Mid still open')}
          </p>
        </div>
        <div className="consoleActions">
          <button className="btn" onClick={() => open('archives')}>
            <History size={15} />
            {t('切换比赛', 'Pro games')}
          </button>
          <button className="btn" onClick={() => go('brief')}>
            <FileText size={15} />
            {t('战术卡', 'Brief')}
          </button>
          <button className="btn primary" onClick={() => go('draft')} data-testid="full-board">
            {t('打开完整 BP', 'Open full draft')}
            <ArrowRight size={15} />
          </button>
        </div>
      </div>

      <section className="kpiStrip" aria-label={t('关键指标', 'Key metrics')}>
        <button className="kpiCard" onClick={() => viewAll(false, blocked, false)}>
          <small>{t('双禁后仍有解', 'Open after bans')}</small>
          <strong className="mono">
            {run.open} <span>/ {run.total}</span>
          </strong>
          <span className="kpiSub">
            {run.failed.length} {t('组双禁直接归零', 'ban pairs leave 0')}
          </span>
        </button>

        <button className="kpiCard" onClick={() => viewAll(false, blocked, false)}>
          <small>{t('防 1 次抢选（先选）', 'Safe vs. 1 steal')}</small>
          <strong className="mono mint">
            {run.safe} <span>/ {run.total}</span>
          </strong>
          <span className="kpiSub mono">
            {t('后选对照', 'Pick 2nd')}: {runSecond.safe} / {runSecond.total}
          </span>
        </button>

        <button
          className="kpiCard"
          onClick={() => viewAll(false, blocked, true)}
        >
          <small>{t('今晚优先加练', 'Top drill tonight')}</small>
          <strong>{topDrill ? words(topDrill.line) : '—'}</strong>
          <span className="kpiSub">
            {topDrill && (
              <>
                <b className="mono mint">
                  {run.safe} → {topDrill.safe}
                </b>
                {topHistory && Math.min(topHistory.first, topHistory.second) === 0
                  ? ` · ${t('中路 0 场', '0 prior in role')}`
                  : ''}
              </>
            )}
          </span>
        </button>

        <button className="kpiCard" onClick={() => go('draft')}>
          <small>{t('阶段胜率预估', 'Win estimate')}</small>
          <strong className="mono">
            {estNow !== undefined
              ? `${initials(s.teams[0])} ${(100 * estNow).toFixed(1)}%`
              : '—'}
          </strong>
          <span className="kpiSub">
            {t('第 12 手 · 第 5 局谨慎参考 (31/59)', 'Turn 12 · G5 caution (31/59)')}
          </span>
        </button>

        <button className="kpiCard" onClick={() => go('scout')}>
          <small>
            {initials(s.teams[1])} {t('赛前侦察', 'scouting')}
          </small>
          <strong className="mono">
            {rivalRows.length} <span>{t('局', 'games')}</span>
          </strong>
          <span className="kpiSub mono">
            {t('胜', 'W')} {rival.wins}/{rivalRows.length} · {t('龙', 'Drg')} {pct(rival.dragon, rival.dragonN)} · GD15 {rival.gd ?? '—'}
          </span>
        </button>
      </section>

      <div className="practiceGrid consoleGrid">
        <section className="panel consolePanel">
          <div className="consoleHead">
            <div>
              <h2>{t('全部 21 组双禁矩阵', 'Ban-pair threat matrix')}</h2>
              <p className="muted">
                {t('点击任一格直接进入实验室排查', 'Click any cell to inspect in Last Two')}
              </p>
            </div>
            <button className="link" onClick={() => viewAll(false, blocked, false)} data-testid="all-bans">
              <Grid2x2 size={14} />
              {t('完整矩阵', 'Full matrix')}
            </button>
          </div>

          <div className="miniHeat" role="group" aria-label={t('双禁风险概览', 'Ban-pair risk grid')}>
            <div className="miniCorner" aria-hidden="true">
              <Ban size={12} />
            </div>
            {run.universe.map((cid) => (
              <div key={cid} className="miniHead" title={name(cid)}>
                <Portrait id={cid} />
              </div>
            ))}
            {run.universe.map((a) => (
              <div className="miniRow" key={a}>
                <div className="miniSide" title={name(a)}>
                  <span>{name(a)}</span>
                </div>
                {run.universe.map((b) => {
                  if (a === b)
                    return (
                      <span className="miniSelf" key={b} aria-hidden="true">
                        ·
                      </span>
                    )
                  const test = cellIndex.get(keyOf([a, b]))!
                  const status = !test.lines.length ? 'broken' : test.safe ? 'safe' : 'risk'
                  const label =
                    `${name(a)} + ${name(b)} · ` +
                    (status === 'safe'
                      ? t('可抵御', 'Safe')
                      : status === 'risk'
                        ? t('可被抢断', 'Exposed')
                        : t('归零', 'Broken'))
                  return (
                    <button
                      key={b}
                      type="button"
                      className={'miniCell ' + status}
                      title={label}
                      aria-label={label}
                      onClick={() => viewAll(false, [a, b], false)}
                    >
                      {status === 'safe' ? '✓' : status === 'broken' ? '×' : '!'}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>

          <div className="miniLegend">
            <span>
              <i className="safe" />
              {t('稳住', 'Safe')} ({run.safe})
            </span>
            <span>
              <i className="risk" />
              {t('怕抢选', 'Exposed')} ({run.open - run.safe})
            </span>
            <span>
              <i className="broken" />
              {t('归零', 'Broken')} ({run.failed.length})
            </span>
          </div>

          {run.failed.length > 0 && (
            <div className="wipeoutBox">
              <b>{t('会直接打穿预案的双禁', 'Wipeout ban pairs')}</b>
              <div className="row wrap">
                {run.failed.slice(0, 4).map((x) => (
                  <button
                    key={x.pair.join('-')}
                    type="button"
                    className="wipeChip"
                    onClick={() => viewAll(false, x.pair, false)}
                  >
                    {words(x.pair)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="panel consolePanel practiceMain">
          <div className="consoleBoardStrip">
            <div className="miniTeam">
              <small>{initials(s.teams[0])}</small>
              <div>
                {usPicks.map((cid) => (
                  <Portrait key={cid} id={cid} />
                ))}
              </div>
            </div>
            <Swords size={14} className="vsIcon" aria-hidden="true" />
            <div className="miniTeam">
              <div>
                {rivalPicks.map((cid) => (
                  <Portrait key={cid} id={cid} />
                ))}
              </div>
              <small>{initials(s.teams[1])}</small>
            </div>
          </div>

          <div className="practiceBans">
            <span>{t('FLY 禁用', 'FLY bans')}</span>
            {blocked.map((id) => (
              <span className="miniBan" key={id}>
                <i>
                  <Portrait id={id} />
                  <Slash size={24} />
                </i>
                {name(id)}
              </span>
            ))}
            {step > 0 && (
              <span className="miniBan simulated">
                {t('假设抢走 ', 'What if FLY takes ')}
                {name(denial)}?
              </span>
            )}
          </div>

          <div className="practiceResult" aria-live="polite">
            <h2>
              {!line
                ? t('准备的三组都选不出来了', 'No prepared pair left')
                : useNew
                  ? t('这组仍然能选', 'This pair is still open')
                  : t('只剩一组中野可选', 'One prepared pair left')}
            </h2>
            <div className="pickDuo">
              {shown.map((id, i) => (
                <div key={id} className={'bigPick ' + (!line && id === denial ? 'gone' : '')}>
                  <div className="pickImage">
                    <Portrait id={id} />
                    {!line && id === denial && <span>{t('被抢选', 'Taken')}</span>}
                  </div>
                  <b>{name(id)}</b>
                  <small>
                    <RoleMark r={s.book.roles[i]} size={14} />
                    {role(s.book.roles[i])}
                  </small>
                </div>
              ))}
              <Plus className="duoPlus" size={20} />
            </div>
          </div>

          <div className="practiceAction">
            {step === 0 ? (
              <>
                <p>{t('FLY 还能先选一人，随后 C9 连选两人。', 'Quick check: test one steal before C9 locks two.')}</p>
                <button className="btn primary" data-testid="take-swain" onClick={() => advance(1)}>
                  {t('假设 FLY 抢走斯维因', 'Let FLY take Swain')}
                  <ArrowRight size={16} />
                </button>
              </>
            ) : step === 1 ? (
              <>
                <p>{t('试一组不受影响的中野。', 'Try a backup that needs none of those champions.')}</p>
                <button className="btn primary" data-testid="try-pair" onClick={() => advance(2)}>
                  {t('试试 ', 'Try ') + words(option.line)}
                  <ArrowRight size={16} />
                </button>
              </>
            ) : (
              <>
                <p>{t('模拟有效。加入备选后再测试其他禁法。', 'Works against the steal. Add it to test all 21 bans.')}</p>
                <button className="btn primary" data-testid="keep-pair" onClick={() => viewAll(true)}>
                  {t('加入备选并测试全部禁法', 'Add pair and test 21 bans')}
                  <ArrowRight size={16} />
                </button>
              </>
            )}
          </div>

          <div className="prepared compactPrepared">
            {run.live.map((p) => {
              const lost = p.find((id) => blocked.includes(id)) || (step && p.includes(denial) ? denial : null)
              const h = drillHistory(s, sample, p)
              return (
                <div key={p.join('-')} className={lost ? 'unavailable' : ''}>
                  <div className="smallDuo">
                    {p.map((id) => (
                      <Portrait key={id} id={id} />
                    ))}
                  </div>
                  <div>
                    <b>{words(p)}</b>
                    <small>
                      {lost
                        ? name(lost) + (lost === denial ? t(' 被抢走', ' taken') : t(' 被禁用', ' banned'))
                        : `${t('可用', 'Available')} · ${h.first}/${h.second}`}
                    </small>
                  </div>
                  {!lost && <Check size={15} />}
                </div>
              )
            })}
          </div>

          {(useNew || step > 0) && (
            <div className="row spread consoleFooterRow">
              {useNew ? (
                <button className="link alternative" data-testid="compare-pair" onClick={() => change(!familiar)}>
                  {t('对比 ', 'Compare ') + words(s.book.pairs[familiar ? 3 : 4])}
                  <ChevronRight size={15} />
                </button>
              ) : (
                <span className="muted tinyNote">
                  {t('实战里 FLY 选了蒙多，C9 拿到瑟庄妮 + 斯维因。', 'Actual match: FLY picked Dr. Mundo; C9 got Sejuani + Swain.')}
                </span>
              )}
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
            </div>
          )}
        </section>

        <aside className="panel consolePanel practiceSide">
          <div className="consoleHead">
            <div>
              <h2>
                {initials(s.teams[1])} {t('后期偏好变化', 'Fearless shifts')}
              </h2>
              <p className="muted">
                {t('严格赛前样本 · G1–2 → G3–5', 'Strictly prior games · G1–2 → G3–5')}
              </p>
            </div>
            <button className="link" onClick={() => go('scout')}>
              {t('侦察页', 'Scout')}
              <ChevronRight size={14} />
            </button>
          </div>

          <div className="shiftList">
            {shifts.map((row) => (
              <button key={row.id} type="button" className="shiftItem" onClick={() => go('scout')}>
                <Portrait id={row.id} />
                <div className="shiftMeta">
                  <b>{name(row.id)}</b>
                  <small className="mono">
                    {countText(row.early)} → {countText(row.late)}
                  </small>
                </div>
                <span className={'mono shiftDelta ' + (row.change > 0 ? 'pos' : 'neg')}>
                  {difference(row.change)} pp
                </span>
              </button>
            ))}
          </div>

          <div className="coachNote">
            <b>
              {useNew
                ? t('补练效果', 'Coverage gain')
                : t('稳妥备选（两位置均出场过）', 'Familiar backup (both roles seen)')}
            </b>
            {useNew ? (
              <>
                <div className="caseNumber">
                  <span>{run.safe}</span>
                  <ArrowRight size={15} />
                  {option.safe}
                  <small>/ {run.total}</small>
                </div>
                <div className="caseTicks compactTicks" aria-hidden="true">
                  {scores.map(([kept, gain], i) => (
                    <i className={kept ? 'kept' : gain ? 'gain' : ''} key={i} />
                  ))}
                </div>
                <p>
                  {option.line.map((id, i) => `${name(id)} ${role(s.book.roles[i])} · ${i ? history.second : history.first}`).join('　')}
                </p>
              </>
            ) : (
              altDrill && (
                <p>
                  <b className="plainText">{words(altDrill.line)}</b> ·{' '}
                  <span className="mono">
                    {run.safe} → {altDrill.safe} / {run.total}
                  </span>
                  {altHistory && ` (${altHistory.first}/${altHistory.second} ${t('历史', 'prior')})`}
                </p>
              )
            )}
          </div>

          <div className="consoleQuickLinks">
            <button type="button" onClick={() => go('matchups')}>
              <Zap size={14} />
              <span>{t('同位置对位（职业 + 欧服）', 'Lane matchups (Pro + EUW)')}</span>
              <ChevronRight size={14} />
            </button>
            <button type="button" onClick={() => go('series')}>
              <Layers3 size={14} />
              <span>{t('跨局替换测试（如 G4 换人）', 'Series swap (test G4 pick)')}</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </aside>
      </div>
    </article>
  )
}
