import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Ban,
  Check,
  Compass,
  CornerDownLeft,
  FastForward,
  GitFork,
  History,
  Info,
  LockKeyhole,
  Redo2,
  RotateCcw,
  Star,
  Target,
  Undo2,
  X,
} from 'lucide-react'
import {
  byId,rolesAt,
  catalogFor,
  historical,
  initials,
  matches,
  opposite,
  ROLES,
  searchRank,
  type Team,
  type Role,
} from './data'
import {
  active,
  alignment,
  canPlay,
  change,
  finished,
  order,
  past,
  picks,
  pin,
  play,
  referenceAction,
  rewind,
  sameTape,
  transcript,
  type Draft,
  type Step,
} from './draft'
import { Outcome,DraftEstimate } from './Outcome'
import { reservations } from './planner'
import { recorded, revealRoles } from './branches'
import { dependencies, trace } from './lasttwo'
import { Dialog, Portrait, RoleButtons, RoleMark, SearchBox, Select, useApp } from './ui'

function TeamWing({ side, g, current }: { side: Team; g: Draft; current?: Step }) {
  const { s, t, role, name, set, inspect } = useApp()
  const [focus, assign] = useState('')
  const sequence = order(g.first)
  const chosen = picks(g, side),
    map = alignment(chosen, g.pins, s.cutoff)
  const rows = sequence.filter((x) => x.team === side)
  const color = g.blue === side ? 'blue' : 'red',
    isActive = current?.team === side,
    team = s.teams[side]
  function lane(id: string) {
    return ROLES.find((x) => map[x] === id)
  }
  const v = g.ref ? matches.get(g.ref) : undefined
  const done = v && sameTape(s) && g.actions.length === 20 ? historical(v, team) : null
  return (
    <section className={`panel wing t${side} ${color} ${isActive ? 'current' : ''}`}>
      <div className="wingHead">
        <div className="squad">
          <div className="teamCode">{initials(team)}</div>
          <div>
            <h2 title={team}>{team}</h2>
            <span>
              <b>{side ? t('对手', 'Rival') : t('我方', 'Ours')}</b> ·{' '}
              {color === 'blue' ? t('蓝色方', 'Blue') : t('红色方', 'Red')} ·{' '}
              {g.first === side ? t('先选', 'Picks first') : t('后选', 'Picks second')}
            </span>
          </div>
        </div>
        {isActive && <span className="liveDot" />}
      </div>
      <div className="picks">
        {rows
          .filter((x) => x.kind === 'pick')
          .map((step) => {
            const id = g.actions[step.index],
              r = id ? lane(id) : undefined,
              now = current === step
            return (
              <div key={step.index} className={'pickSlot ' + (id ? 'filled' : '') + (now ? ' isTurn' : '')}>
                <span className="slotNumber">0{step.num}</span>
                {id ? (
                  <>
                    <button type="button" className="slotDetail" title={name(id)} onClick={() => inspect(id)}>
                      <Portrait id={id} />
                      <span className="pickName">
                        <b>{name(id)}</b>
                        <small>
                          {done
                            ? done.players[done.byRole.indexOf(id)]
                            : byId[id].en === name(id)
                              ? r
                                ? role(r)+(g.pins[id]?'':t(' · 推测',' · est.'))
                                : ''
                              : byId[id].en}
                        </small>
                      </span>
                    </button>
                    <button
                      className={'pinLane ' + (g.pins[id] ? 'pinned' : '')}
                      title={g.pins[id]?t('更改位置','Change position'):t('推测位置，点击调整','Estimated position. Click to change.')}
                      aria-label={name(id) + ' ' + t('设置位置', 'assign role')}
                      onClick={() => assign(id)}
                    >
                      {r ? <RoleMark r={r} size={20} /> : <Compass size={17} />}
                    </button>
                  </>
                ) : (
                  <div className="openSlot">
                    <span className="ghostIcon">{now ? <Target size={20} /> : <span />}</span>
                    {now ? t('选择中', 'Picking') : t('待选', 'Open')}
                  </div>
                )}
              </div>
            )
          })}
      </div>
      <div className="wingBans">
        <div className="banHeading">
          <span>{t('禁用', 'Bans')}</span>
          <b>{rows.filter((r) => r.kind === 'ban' && g.actions[r.index]).length} / 5</b>
        </div>
        <div className="banSlots">
          {rows
            .filter((r) => r.kind === 'ban')
            .map((step) => {
              const id = g.actions[step.index],
                now = current === step
              return (
                <button
                  key={step.index}
                  title={id ? name(id) : t('禁用', 'Ban') + ' ' + step.num}
                  aria-label={id ? name(id) : t('空禁用位', 'Empty ban slot') + ' ' + step.num}
                  disabled={!id}
                  onClick={() => inspect(id)}
                  className={'banSlot ' + (now ? 'isTurn' : '') + (id ? ' filled' : '')}
                >
                  {id ? <Portrait id={id} /> : now ? <Ban size={19} /> : <span>{step.num}</span>}
                </button>
              )
            })}
        </div>
      </div>
      {!!focus && (
        <Dialog title={t('分配位置', 'Assign position') + ' · ' + name(focus)} close={() => assign('')}>
          <div className="stack">
            <p className="muted">
              {t(
                '按英雄位置初步匹配。手动指定后，将用于后续跨局规划和 Last Two 分析。',
                'Default roles are estimates. Pin the position for planning and Last Two analysis.',
              )}
            </p>
            {ROLES.map((r) => (
              <button
                key={r}
                className="listBtn"
                onClick={() => {
                  set(pin(s, side, focus, r))
                  assign('')
                }}
              >
                <RoleMark r={r} />
                {role(r)}
                {map[r] && <span className="faint">{name(map[r]!)}</span>}
                {g.pins[focus] === r && <Check size={15} />}
              </button>
            ))}
            <button
              className="btn"
              onClick={() => {
                set(pin(s, side, focus, undefined))
                assign('')
              }}
            >
              {t('恢复自动匹配', 'Use auto assignment')}
            </button>
          </div>
        </Dialog>
      )}
    </section>
  )
}

function Timeline({ g, undo }: { g: Draft; undo: (n: number) => void }) {
  const { s, set, name, t } = useApp()
  const seq = order(g.first),
    current = g.actions.length,
    locked = g.result !== null
  const phases = [
    t('首轮禁用', 'Ban 1'),
    t('首轮选择', 'Pick 1'),
    t('次轮禁用', 'Ban 2'),
    t('最终选择', 'Pick 2'),
  ]
  return (
    <section className="panel timeline">
      <div className="timeActions">
        <b>{t('选禁顺序', 'Draft order')}</b>
        <div className="row">
          <button
            className="icon"
            title={t('撤销', 'Undo')}
            aria-label={t('撤销', 'Undo')}
            disabled={locked || !current}
            onClick={() => undo(current - 1)}
          >
            <Undo2 size={16} />
          </button>
          <button
            className="icon"
            title={t('重做', 'Redo')}
            aria-label={t('重做', 'Redo')}
            disabled={locked || !g.redo.length}
            onClick={() => set(revealRoles(play(s, g.redo[0])))}
          >
            <Redo2 size={16} />
          </button>
        </div>
      </div>
      <div className="timelineScroll">
        {phases.map((label, p) => (
          <div key={label} className={'timeGroup ' + (seq[current]?.phase === p ? 'on' : '')}>
            <div className="groupLabel">{label}</div>
            <div className="phaseSteps">
              {seq
                .filter((x) => x.phase === p)
                .map((x) => {
                  const id = g.actions[x.index],
                    turn = x.index === current
                  return (
                    <button
                      key={x.index}
                      title={
                        initials(s.teams[x.team]) +
                        ' · ' +
                        (id ? name(id) + ' · ' + t('回到这手之前', 'Rewind to here') : x.kind + ' ' + x.num)
                      }
                      data-step={x.index}
                      aria-label={label + ' ' + (x.index + 1) + ' ' + (id ? name(id) : '')}
                      disabled={!id}
                      className={`timeStep t${x.team} ${x.kind} ${turn ? 'now' : ''}`}
                      onClick={() => undo(x.index)}
                    >
                      {id ? <Portrait id={id} /> : <span>{x.index + 1}</span>}
                    </button>
                  )
                })}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function EndDraft() {
  const { s, set, t, open, go, fork } = useApp(),
    g = active(s)
  const match = g.ref && matches.get(g.ref),
    record = recorded(s)
  const result = match && sameTape(s) ? match.sides.find((x) => x.won)?.name : null
  const lines = trace(s)
  return (
    <section className="panel endDraft">
      <div className="finishGlyph">
        <Check size={43} />
      </div>
      <span className="kicker">20 / 20</span>
      <h1>{finished(s) ? t('系列赛结束', 'Series complete') : t('本局选禁完成', 'Draft complete')}</h1>
      {result && (
        <span>
          {t('历史胜方', 'Recorded winner')} · {result}
        </span>
      )}
      <p className="muted">
        {t('清单中仍可组成', 'Listed pairs remaining')}　{lines.live.length} /{' '}
        {s.book.enabled.filter(Boolean).length}
      </p>
      <Outcome/>
      {record && (
        <button
          className="btn"
          data-testid="continue-tape"
          onClick={() => {
            set(record.end)
            go(record.next ? 'draft' : 'brief')
          }}
        >
          <History size={15} />
          {record.next
            ? t('按实战进入 G', 'Follow tape to G') + record.next.n
            : t('按实战结束系列赛', 'Use recorded result')}
        </button>
      )}
      {g.result === null ? (
        <button className="btn primary" onClick={() => open('result')}>
          {t('记录结果，继续系列赛', 'Record result & continue')}
          <ArrowRight size={15} />
        </button>
      ) : (
        <button className="btn primary" onClick={() => go('brief')}>
          {t('查看战术卡', 'Open brief')}
          <ArrowRight size={16} />
        </button>
      )}
      <div className="row">
        <button className="btn" onClick={() => fork(s.games.length - 1, 12)}>
          <GitFork size={15} />
          {t('重推第二轮', 'Replay second bans')}
        </button>
        {g.result !== null && (
          <button className="btn" onClick={() => set(change(s, (x) => (x.result = null)))}>
            {t('修改胜者', 'Edit result')}
          </button>
        )}
      </div>
    </section>
  )
}
export function Board() {
  const { s, set, t, name, go, open, report, watch, inspect, save, fork, toast } = useApp()
  const g = active(s),
    step = order(g.first)[g.actions.length],
    acting = step?.team ?? 0,
    isBan = step?.kind === 'ban'
  const [q, query] = useState(''),
    [r, filter] = useState<Role | ''>(''),
    [favorite, onlyStar] = useState(false)
  const [sort, sortBy] = useState('history'),
    [sel, select] = useState(''),
    [locked, reveal] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const used = useMemo(() => past(s), [s]),
    current = new Set(g.actions)
  const tape = referenceAction(s),
    demoMatch = g.ref ? matches.get(g.ref) : null
  const lines = trace(s)
  const all = catalogFor(s.patch)
  const pool = report[isBan ? opposite(acting) : acting]
  function interest(id: string) {
    const count = pool.map.get(id)
    return count?.picks || 0
  }
  const candidates = all.filter(
    (x) =>
      (locked || !!q.trim() || (!used.has(x) && !current.has(x))) &&
      (!favorite || s.watches.includes(x)) &&
      (!r || rolesAt(x,s.cutoff).includes(r)) &&
      searchRank(x, q) < 9,
  )
  candidates.sort(
    (a, b) =>
      searchRank(a, q) - searchRank(b, q) ||
      (sort === 'history' ? interest(b) - interest(a) : 0) ||
      byId[a].en.localeCompare(byId[b].en),
  )
  const selected = sel && canPlay(s, sel) ? sel : ''
  const nextImpact = selected ? reservations(s, selected) : []
  const reliance = selected ? dependencies(s, selected) : []
  const canFollow = !!tape
  const planTeam = isBan ? opposite(acting) : acting
  const plan = s.plans[s.games.length - 1][planTeam].filter((x) => x && canPlay(s, x.id))
  const title = step
    ? [
        t('首轮禁用', 'Opening bans'),
        t('首轮选择', 'Opening picks'),
        t('第二轮禁用', 'Second bans'),
        t('最终选择', 'Closing picks'),
      ][step.phase]
    : ''
  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0
  }, [q, r, favorite, sort, locked, step?.index])
  useEffect(() => {
    select('')
    query('')
    filter('')
    onlyStar(false)
  }, [g.first, g.blue, g.actions.length, s.games.length])
  function commit(id: string) {
    if (!canPlay(s, id)) return
    if (tape && id !== tape) {
      save(s.title + ' · ' + t('实战起点', 'Tape') + ' #' + (g.actions.length + 1))
      toast(t('实战快照已保存，正在推演新分支', 'Tape saved. Rehearsing a branch.'))
    }
    set(revealRoles(play(s, id)))
    select('')
    query('')
  }
  function back(i: number) {
    if (g.result !== null) {
      fork(s.games.length - 1, i)
      return
    }
    set(rewind(s, i))
    select('')
  }
  function replayAll() {
    if (!canFollow || !demoMatch) return
    const full = transcript(demoMatch, s.teams)
    set(
      revealRoles(
        change(s, (d) => {
          d.actions = full
          d.redo = []
        }),
      ),
    )
    select('')
  }
  function onSearch(value: string) {
    query(value)
    select('')
  }
  const emptyText =
    q || r || favorite
      ? t('没有符合筛选的英雄', 'No matching champions')
      : t('没有可用英雄', 'No available champions')
  const threatened = selected && nextImpact.length > 0 && !isBan
  return (
    <div className="draftPage">
      <div className="draftGrid">
        <TeamWing side={0} g={g} current={step} />
        {step ? (
          <div
            className={'panel pool t' + acting}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                select('')
                query('')
              }
              if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.target instanceof HTMLInputElement) {
                e.preventDefault()
                if (selected) commit(selected)
                else if (q.trim() && candidates[0] && canPlay(s, candidates[0])) select(candidates[0])
              }
            }}
          >
            <div className="turnHead">
              <div className="turnCount">
                {String(step.index + 1).padStart(2, '0')}
                <span>/20</span>
              </div>
              <div className="turnText">
                <small>
                  {title}　·　{step.num}/5
                </small>
                <h1>
                  <span>{initials(s.teams[acting])}</span>{' '}
                  {isBan ? t('禁用', 'to ban') : t('选人', 'to pick')}
                </h1>
              </div>
              {canFollow ? (
                <div className="replayButtons">
                  <button
                    className="btn"
                    data-testid="follow"
                    onClick={() => commit(tape!)}
                    title={t('按比赛记录推进一手', 'Advance one recorded action')}
                  >
                    <History size={15} />
                    {t('实战下一手', 'Replay turn')}
                  </button>
                  <button
                    type="button"
                    className="icon"
                    onClick={replayAll}
                    title={t('揭晓本局剩余选择', 'Reveal remaining turns')}
                    aria-label={t('揭晓全部', 'Reveal all')}
                  >
                    <FastForward size={16} />
                  </button>
                </div>
              ) : (
                <button
                  className="icon pushRight"
                  title={t('重新设置', 'Restart game')}
                  aria-label={t('重新设置', 'Restart game')}
                  onClick={() => open('settings')}
                >
                  <RotateCcw size={17} />
                </button>
              )}
            </div>
            <div className="filterLine">
              <SearchBox
                value={q}
                update={onSearch}
                placeholder={t('搜索英雄或简称，如 J4', 'Champion or alias, e.g. J4')}
              />
              <RoleButtons
                value={r}
                onChange={(a) => {
                  filter(a)
                  select('')
                }}
              />
              <button
                className="icon"
                aria-pressed={favorite}
                aria-label={t('只看收藏', 'Favourites only')}
                title={t('只看收藏', 'Favourites only')}
                onClick={() => {
                  onlyStar(!favorite)
                  select('')
                }}
              >
                <Star size={16} fill={favorite ? 'currentColor' : 'none'} />
              </button>
            </div>
            <div className="sortRow">
              <Select
                label={t('英雄排序', 'Sort champions')}
                items={[
                  [
                    'history',
                    t('按 ', 'By ') +
                      initials(s.teams[isBan ? opposite(acting) : acting]) +
                      t(' 选用次数', ' picks'),
                  ],
                  ['abc', t('英文名称', 'A to Z')],
                ]}
                value={sort}
                onChange={sortBy}
              />
              <button className="showUsed" aria-pressed={locked} onClick={() => reveal(!locked)}>
                <span className="tick">{locked && <Check size={11} />}</span>
                {t('显示已锁', 'Show locked')}
              </button>
              <span className="mono countColor">
                {candidates.length} / {all.length}
              </span>
            </div>
            {plan.length > 0 && !q && !r && !favorite && (
              <div className="plannedNow">
                <span>
                  {initials(s.teams[planTeam])} {t('计划', 'plan')}
                </span>
                {plan.map(
                  (x, j) =>
                    x && (
                      <button
                        key={x.id + j}
                        aria-pressed={sel === x.id}
                        onClick={() => select(x.id)}
                        title={name(x.id)}
                      >
                        <Portrait id={x.id} />
                        {name(x.id)}
                      </button>
                    ),
                )}
              </div>
            )}
            <div className="gridScroll" ref={listRef}>
              <div className="champGrid">
                {candidates.map((id) => {
                  const unavailable = used.has(id) || current.has(id),
                    freq = interest(id)
                  return (
                    <button
                      key={id}
                      className={'champTile ' + (unavailable ? 'unavailable' : '')}
                      data-champion={id}
                      aria-label={name(id)}
                      aria-pressed={id === selected}
                      title={
                        t(byId[id].en + ' · ' + byId[id].zh,byId[id].en) +
                        (unavailable
                          ? ' · ' +
                            (used.has(id) ? 'G' + (used.get(id)! + 1) : t('当局已用', 'Used this game'))
                          : ' · ' + freq + t(' 次选用', ' prior picks'))
                      }
                      onClick={() => (unavailable ? inspect(id) : select(sel === id ? '' : id))}
                    >
                      <Portrait id={id} />
                      <span className="tileLabel">{name(id)}</span>
                      {unavailable ? (
                        <i className="lockChip">
                          <LockKeyhole size={10} />
                          {used.has(id) ? 'G' + (used.get(id)! + 1) : '•'}
                        </i>
                      ) : s.watches.includes(id) ? (
                        <i className="starChip">
                          <Star size={11} fill="currentColor" />
                        </i>
                      ) : null}
                    </button>
                  )
                })}
              </div>
              {!candidates.length && (
                <div className="empty">
                  <span>{emptyText}</span>
                  <button
                    className="btn"
                    onClick={() => {
                      query('')
                      filter('')
                      onlyStar(false)
                    }}
                  >
                    {t('清空筛选', 'Clear filters')}
                  </button>
                </div>
              )}
            </div>
            <div className="commitBar">
              {selected ? (
                <>
                  <Portrait id={selected} />
                  <div className="chosen">
                    <div className="row">
                      <b>{name(selected)}</b>
                      <button
                        className="tiny"
                        title={t('英雄数据', 'Champion stats')}
                        onClick={() => inspect(selected)}
                      >
                        <Info size={14} />
                      </button>
                      <button className="tiny" title={t('收藏', 'Watch')} onClick={() => watch(selected)}>
                        <Star size={14} fill={s.watches.includes(selected) ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                    <small className={threatened || reliance.length ? 'amber' : ''}>
                      {threatened
                        ? t('影响预留 ', 'Reserved ') + nextImpact.map((x) => 'G' + (x.game + 1)).join(' / ')
                        : reliance.length
                          ? t('涉及 ', 'Touches ') + reliance.length + t(' 套组合', ' planned pairs')
                          : initials(s.teams[isBan ? opposite(acting) : acting]) +
                            ' · ' +
                            interest(selected) +
                            t(' 次选用', ' prior picks')}
                    </small>
                  </div>
                  <button
                    className="icon removeSel"
                    aria-label={t('取消选择', 'Clear candidate')}
                    onClick={() => select('')}
                  >
                    <X size={15} />
                  </button>
                </>
              ) : (
                <>
                  <div className="emptySelect">{isBan ? <Ban size={18} /> : <Target size={18} />}</div>
                  <div className="chosen">
                    <b>{t('待选英雄', 'No selection')}</b>
                    <small>{t('输入简称或点选头像', 'Search by name or alias')}</small>
                  </div>
                </>
              )}
              <button
                className="btn commit"
                data-testid="commit"
                disabled={!selected}
                onClick={() => commit(selected)}
              >
                {isBan ? t('确认禁用', 'Lock ban') : t('确认选择', 'Lock pick')}
                <CornerDownLeft size={15} />
              </button>
            </div>
          </div>
        ) : (
          <EndDraft />
        )}
        <TeamWing side={1} g={g} current={step} />
      </div>
      <Timeline g={g} undo={back} />
      <div className="insightBar">
        <div className="row">
          <span className="sigil">
            <Target size={19} />
          </span>
          <div>
            <b>Last Two</b>{' '}
            <span className="muted">
              　{t('可用组合', 'Open pairs')} {lines.live.length} / {s.book.enabled.filter(Boolean).length}
            </span>
            <p>
              {lines.rows.length
                ? t('最近变动', 'Last change') +
                  ' #' +
                  (lines.rows.at(-1)!.index + 1) +
                  ' · ' +
                  name(lines.rows.at(-1)!.id)
                : t('未损失组合', 'No pairs lost')}
            </p>
          </div>
        </div>
        <div className="row hintButtons">
          {step&&<DraftEstimate candidate={selected}/>}
          <button type="button" className="btn" onClick={() => go('series')}>
            <LockKeyhole size={14} />
            {used.size} {t('跨局锁定', 'locked')}
          </button>
          <button type="button" className="btn mint" onClick={() => go('lab')}>
            {t('测试两禁', 'Test bans')}
            <ArrowRight size={15} />
          </button>
        </div>
      </div>
    </div>
  )
}
