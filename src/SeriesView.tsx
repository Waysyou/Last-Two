import { useMemo, useState } from 'react'
import {
  ArrowRight,
  Check,
  CircleAlert,
  Eraser,
  GitFork,
  Layers3,
  LockKeyhole,
  Pin,
  Plus,
  RotateCw,
  Sparkles,
  Target,
  X,
} from 'lucide-react'
import { ROLES, catalogFor, initials, type Team } from './data'
import { active, finished, past, slot, type Pair } from './draft'
import { availableLines } from './lasttwo'
import {
  bestReplacement,
  clearSuggestions,
  committed,
  issues,
  planAt,
  propose,
  setPlan,
  type Cell,
  type Conflict,
} from './planner'
import { capacity, exposure, holdPair, reservationsFor } from './forecast'
import { fitCount } from './evidence'
import { useField,ChooseChampion, Dialog, PairView, Portrait, RoleMark, TeamToggle, useApp } from './ui'

function Reserve({ c, close }: { c: Cell; close: () => void }) {
  const { s, role, t, report, set, toast, name } = useApp()
  const entry = planAt(s, c),
    g = s.games[c.game],
    actions = g?.actions || []
  const fit = (id: string) => fitCount(report[c.team], id, c.role)
  const [value, choose] = useState(entry?.id || '')
  const ids = useMemo(() => catalogFor(s.patch), [s.patch])
  const byPopularity = [...ids].sort((a, b) => fit(b) - fit(a))
  const lookup = useMemo(() => new Map(ids.map((id) => [id, reservationsFor(s, id, c)])), [s, c, ids])
  const use = lookup.get(value) || []
  function details(id: string) {
    const booked = lookup.get(id)!
    return booked.length
      ? booked.map((x) => 'G' + (x.game + 1)).join(' ')
      : actions.includes(id)
        ? t('本局已用', 'Used')
        : fit(id) + t(' 次', fit(id) === 1 ? ' pick' : ' picks')
  }
  function submit(id: string | null) {
    set(setPlan(s, c, id))
    close()
    toast(id ? t('已固定预留', 'Reservation pinned') : t('已取消预留', 'Reservation removed'))
  }
  return (
    <Dialog wide title={'G' + (c.game + 1) + '　' + s.teams[c.team] + '　/　' + role(c.role)} close={close}>
      <div className="stack">
        <div className="row wrap">
          <p className="muted">
            {t(
              '固定预留会保留到你手动更改。允许暂存冲突，以便重排其他局。',
              'Pinned picks survive auto-fill. Save a conflict to reassign another slot later.',
            )}
          </p>
        </div>
        <ChooseChampion
          defaultRole={c.role}
          candidates={byPopularity}
          pick={choose}
          selected={value}
          details={details}
        />
        <div className="row wrap">
          {!!value && (
            <>
              <Portrait id={value} cls="avatar" />
              <strong>{name(value)}</strong>
              {use.length > 0 || actions.includes(value) ? (
                <small className="amber">
                  {t('冲突', 'Conflict')} ·{' '}
                  {use.map((x) => 'G' + (x.game + 1) + ' ' + initials(s.teams[x.team])).join(' / ') ||
                    t('本局已用', 'Used this game')}
                </small>
              ) : (
                <small>
                  {fit(value)} {t('次同位置记录', 'role picks')}
                </small>
              )}
            </>
          )}
          <div className="row pushRight">
            {entry && (
              <button className="btn" onClick={() => submit(null)}>
                <X size={14} />
                {t('清空', 'Clear')}
              </button>
            )}
            <button
              className="btn primary"
              data-testid="reserve"
              disabled={!value}
              onClick={() => submit(value)}
            >
              <Pin size={14} />
              {t('固定预留', 'Pin pick')}
            </button>
          </div>
        </div>
      </div>
    </Dialog>
  )
}
function ConflictList({ list }: { list: Conflict[] }) {
  const { s, t, set, name, report, role } = useApp()
  const labels = {
    locked: t('已上场', 'Already played'),
    repeated: t('重复预留', 'Double booked'),
    here: t('本局已用', 'Used here'),
    wrongRole: t('位置已占', 'Role filled'),
    unavailable: t('版本不可用', 'Off roster'),
  }
  return (
    <section className="panel block conflicts">
      <div className="sectionHead">
        <h2>
          <CircleAlert size={18} /> {list.length} {t('个安排需要调整', 'conflicts to resolve')}
        </h2>
      </div>
      {list.map((x) => {
        const id = committed(s, x.game)?.[x.team][ROLES.indexOf(x.role)]
          ? undefined
          : bestReplacement(s, x, report[x.team])[0]
        return (
          <div className="lineItem" key={[x.game, x.team, x.id, x.role].join('-')}>
            <span>
              G{x.game + 1} · {initials(s.teams[x.team])} · {role(x.role)}
            </span>
            <b>{name(x.id)}</b>
            <small>
              {labels[x.reason]}
              {x.source !== undefined ? ' · G' + (x.source + 1) : ''}
            </small>
            {id && (
              <button className="btn small" data-testid="fix" onClick={() => set(setPlan(s, x, id))}>
                <RotateCw size={13} />
                {t('改为 ', 'Use ') + name(id)}
              </button>
            )}
            <button
              className="icon"
              aria-label={t('清空预留', 'Clear reservation')}
              onClick={() => set(setPlan(s, x, null))}
            >
              <X size={16} />
            </button>
          </div>
        )
      })}
    </section>
  )
}
function DuoPlan({ idx, close }: { idx: number; close: () => void }) {
  const { s, t, set, role, toast, save, name, go } = useApp()
  const live = exposure(s)[idx],
    rows = availableLines(s.book),
    assigned = committed(s, idx)?.[0]
  function apply(pair: Pair) {
    save(s.title + ' · ' + t('预留前', 'Before reservation'))
    set(holdPair(s, idx, pair))
    close()
    toast(t('已固定两人，检查跨局冲突', 'Both picks pinned. Check for conflicts.'))
  }
  return (
    <Dialog title={'G' + (idx + 1) + '　/　' + s.book.roles.map(role).join(' + ')} close={close}>
      <div className="stack">
        <p className="muted">
          {t(
            '将一组 Last Two 预案放到我方两个位置。覆盖旧预留前会存一份快照。',
            'Reserve both positions for a Last Two pairing. A snapshot is saved before replacing reservations.',
          )}
        </p>
        {rows.map((p) => {
          const occupied = s.book.roles.some((r, i) => {
            const here = assigned?.[ROLES.indexOf(r)]
            return here && here.id !== p[i]
          })
          const locks = p.filter((id) => live.blocked.has(id))
          return (
            <button key={p.join('-')} disabled={occupied} className="listBtn" onClick={() => apply(p)}>
              <PairView pair={p} small />
              <small className={occupied || locks.length ? 'amber' : 'safe'}>
                {occupied
                  ? t('位置已选', 'Role taken')
                  : locks.length
                    ? locks.map((id) => name(id) + ' G' + (live.blocked.get(id)! + 1)).join(' / ')
                    : t('前局未用', 'Clear so far')}
              </small>
              <ArrowRight size={15} />
            </button>
          )
        })}
        <button className="btn" onClick={() => go('lab')}>
          {t('编辑清单', 'Edit playbook')}
          <ArrowRight size={14} />
        </button>
      </div>
    </Dialog>
  )
}
export function Planner() {
  const { s, t, name, role, report, set, fork, inspect, toast, save, go } = useApp()
  const [side, team] = useField<Team>('series.side',0),
    [strict, restrict] = useField('series.strict',false)
  const [cell, reserve] = useState<Cell>(),
    [duo, place] = useState<number>()
  const stage = slot(s),
    summary = exposure(s),
    problems = issues(s),
    done = finished(s)
  const count = availableLines(s.book).length,
    locks = past(s),
    depth = capacity(s, report[side], side)
  const last = summary.at(-1)!,
    now = active(s)
  const need = summary.filter((x) => !x.empty).reduce((a, x) => a + x.missing, 0)
  function fill() {
    const next = propose(s, report, 'both', strict)
    const total = exposure(next).reduce((n, x) => n + x.missing, 0)
    save(s.title + ' · ' + t('补全前', 'Before fill'))
    set(next)
    toast(
      total
        ? total + t(' 个空位仍待安排', ' slots still open')
        : t('双边阵容已补全，预留不变', 'Both lineups filled. Pins kept.'),
    )
  }
  return (
    <div className="pageStack planPage">
      <div className="pageTitle">
        <div>
          <h1>
            {t('跨局规划', 'Series plan')} <span className="subHeading">BO{s.format}</span>
          </h1>
          <p className="muted">
            {t('双方选用后，后续局次均不可用。', 'Picks lock for both teams across games.')}
          </p>
        </div>
        {!done && (
          <div className="row wrap">
            <button className="showUsed" aria-pressed={strict} onClick={() => restrict(!strict)}>
              <span className="tick">{strict && <Check size={11} />}</span>
              {t('仅用队伍有记录的位置', 'Only past role picks')}
            </button>
            <button className="btn" onClick={() => set(clearSuggestions(s))}>
              <Eraser size={15} />
              {t('清空建议', 'Clear suggestions')}
            </button>
            <button className="btn primary" data-testid="fill" onClick={fill}>
              <Sparkles size={16} />
              {t('补全双方', 'Fill both teams')}
            </button>
          </div>
        )}
      </div>
      {!!problems.length && <ConflictList list={problems} />}
      <section className="panel block planBlock">
        <div className="sectionHead">
          <TeamToggle value={side} update={team} />
          <div className="legend planLegend">
            <span>
              <LockKeyhole size={12} />
              {t('已选', 'Played')}
            </span>
            <span className="safe">
              <Pin size={12} />
              {t('固定', 'Pinned')}
            </span>
            <span>
              <Sparkles size={12} />
              {t('建议', 'Suggested')}
            </span>
            <small>
              {need} {t('个空位', 'open slots')}
            </small>
          </div>
        </div>
        <div className="tableScroll">
          <div className="lineups">
            <div className="planHead">
              <span>{t('局次', 'Game')}</span>
              {ROLES.map((r) => (
                <span key={r}>
                  <RoleMark r={r} size={16} />
                  {role(r)}
                </span>
              ))}
              <span title={t('按前几局选人及预留计算', 'Based on previous picks and reservations')}>
                Last Two
              </span>
            </div>
            {summary.map(({ i, empty, live, sides }) => {
              const current = i === stage,
                g = s.games[i],
                real = committed(s, i)?.[side]
              return (
                <div className={'gameLine ' + (current ? 'on' : '') + (empty ? ' skipped' : '')} key={i}>
                  <button
                    className="gameLabel"
                    disabled={!g}
                    onClick={() => (current ? go('draft') : fork(i, 12))}
                    title={current ? t('回到选禁', 'Back to board') : t('从第 12 手分支', 'Fork at turn 12')}
                  >
                    <b>G{i + 1}</b>
                    <small className={g && g.result !== null ? 't' + g.result : ''}>
                      {empty
                        ? t('未进行', 'Unused')
                        : g && g.result !== null
                          ? g.result === 0
                            ? 'W'
                            : 'L'
                          : current
                            ? t('本局', 'Now')
                            : t('预案', 'Plan')}
                    </small>
                    {g && !current && <GitFork size={12} />}
                  </button>
                  {ROLES.map((r, k) => {
                    const planned = sides[side][k],
                      id = planned?.id,
                      used = !!real?.[k]
                    const c = { game: i, role: r, team: side },
                      bad = problems.some((x) => x.team === side && x.game === i && x.role === r)
                    const freq = id ? fitCount(report[side], id, r) : 0
                    return (
                      <button
                        key={r}
                        className={
                          'planCell ' +
                          (used ? 'real' : planned?.fixed ? 'fixed' : id ? 'suggested' : 'blank') +
                          (bad ? ' conflict' : '')
                        }
                        data-slot={i + '-' + side + '-' + r}
                        disabled={empty}
                        aria-label={
                          'G' + (i + 1) + ' ' + role(r) + ' ' + (id ? name(id) : t('预留英雄', 'Reserve'))
                        }
                        title={
                          id
                            ? name(id) + ' · ' + freq + t(' 次同位置记录', ' prior role picks')
                            : t('预留英雄', 'Reserve a pick')
                        }
                        onClick={() => (used && id ? inspect(id) : reserve(c))}
                      >
                        {id && !empty ? (
                          <>
                            <Portrait id={id} />
                            <span>
                              {name(id)}
                              {!used && (
                                <small>
                                  {freq
                                    ? freq + t(' 次', freq === 1 ? ' pick' : ' picks')
                                    : t('无样本', 'No sample')}
                                </small>
                              )}
                            </span>
                            {bad ? (
                              <CircleAlert size={13} />
                            ) : used ? (
                              <LockKeyhole size={12} />
                            ) : planned?.fixed ? (
                              <Pin size={13} />
                            ) : (
                              <Sparkles size={12} />
                            )}
                          </>
                        ) : !empty ? (
                          <Plus size={16} />
                        ) : (
                          <MinusMark />
                        )}
                      </button>
                    )
                  })}
                  <button
                    className={'carry ' + (live.length === 0 ? 'danger' : '')}
                    disabled={empty}
                    onClick={() => (g?.actions.length === 20 ? go('lab') : place(i))}
                    title={t(
                      '本局开始前尚存的组合 · 点击预留',
                      'Pairs entering this game · click to reserve',
                    )}
                  >
                    {empty ? (
                      '—'
                    ) : (
                      <>
                        <b>
                          {live.length}
                          <small> / {count}</small>
                        </b>
                        <span className="meter">
                          <i style={{ width: (100 * live.length) / (count || 1) + '%' }} />
                        </span>
                      </>
                    )}
                  </button>
                </div>
              )
            })}
          </div>
        </div>
        <div className="planFoot">
          <div className="hint">
            {t(
              'Last Two 为每局开始前可用的组合数，空位不计。',
              'Last Two counts pairs entering each game. Empty slots are excluded.',
            )}
          </div>
          {!done && (
            <button
              className="btn small"
              onClick={() => place(s.format - 1)}
              disabled={stage === s.format - 1 && now.actions.length === 20}
            >
              <Target size={15} />
              {t('为决胜局预留组合', 'Reserve a final pair')}
            </button>
          )}
        </div>
      </section>
      <div className="labGrid planDetail">
        <section className="panel block">
          <div className="sectionHead">
            <h2>
              <Layers3 size={18} />
              {t('位置储备', 'Role depth')}
            </h2>
            <span className="muted">
              {initials(s.teams[side])} · {t('可用 / 需要', 'Pool / needed')}
            </span>
          </div>
          {depth.map(({ role: r, pool, needed, short }) => (
            <div className="depthRow" key={r}>
              <span>
                <RoleMark r={r} />
                {role(r)}
              </span>
              <div className="depthIcons">
                {pool.slice(0, 7).map((id) => (
                  <button key={id} title={name(id)} onClick={() => inspect(id)}>
                    <Portrait id={id} />
                  </button>
                ))}
                {pool.length > 7 && <small>+{pool.length - 7}</small>}
              </div>
              <b className={short ? 'amber' : ''}>
                {pool.length} / {needed}
              </b>
            </div>
          ))}
          <p className="hint">
            {t(
              '按过往同位置出场记录统计，扣除已选和其他位置预留。单局禁用只影响本局。',
              'Prior role picks, excluding played champions and reservations elsewhere. A ban lasts one game.',
            )}
          </p>
        </section>
        <section className="panel block">
          <div className="sectionHead">
            <h2>
              <LockKeyhole size={17} />
              {t('全局锁定', 'Fearless locks')}
            </h2>
            <span className="muted">
              {locks.size} · {t('点击试换', 'Click to swap')}
            </span>
          </div>
          {stage === 0 && (
            <div className="infoBox">
              {t(
                '首局没有跨局锁定。双方在本局选出的 10 名英雄都将退出后续英雄池。',
                'No locks entering Game 1. All ten picks will be unavailable in the next game.',
              )}
            </div>
          )}
          {s.games.slice(0, stage).map((_, i) => (
            <div className="lockRow" key={i}>
              <button className="link" onClick={() => fork(i, 12)}>
                G{i + 1}
                <GitFork size={12} />
              </button>
              <div className="lockIcons">
                {[...locks]
                  .filter((x) => x[1] === i)
                  .map(([id]) => (
                    <button key={id} title={name(id)} onClick={() => inspect(id)}>
                      <Portrait id={id} />
                    </button>
                  ))}
              </div>
            </div>
          ))}
          {!last.empty && (
            <p className="hint">
              {t('按当前安排，进入决胜局剩余', 'At the final game, this plan leaves')}{' '}
              <b>
                {last.live.length} / {count}
              </b>{' '}
              {t('套预案。', 'listed pairs.')}
            </p>
          )}
          <button className="link" onClick={() => go('lab')}>
            {t('调整 Last Two 清单', 'Edit Last Two pairs')} <ArrowRight size={14} />
          </button>
        </section>
      </div>
      <p className="hint">
        {t('补全保留固定预留，优先使用同位置历史记录。', 'Auto-fill keeps pins and favors past role picks.')}
      </p>
      {cell && <Reserve c={cell} close={() => reserve(undefined)} />}
      {duo !== undefined && <DuoPlan idx={duo} close={() => place(undefined)} />}
    </div>
  )
}
function MinusMark() {
  return <span>–</span>
}
