import { useMemo, useState } from 'react'
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  ChevronRight,
  Crosshair,
  Filter,
  History,
  LockKeyhole,
  RotateCcw,
  Search,
  Star,
  Users,
} from 'lucide-react'
import {
  BOTH,
  ROLES,
  byId,rolesAt,
  evidence,
  historical,
  initials,
  matches,
  modeLabel,
  names,
  regions,
  searchRank,
  teamNo,
  type Match,
  type Role,
} from './data'
import { active, bans, canPlay, past } from './draft'
import { scope, summarize, type Slice, type Usage, type Report } from './evidence'
import { reservationsFor } from './forecast'
import { Dialog, Portrait, RoleButtons, RoleMark, SearchBox, Select, TeamToggle, useApp } from './ui'
import {useField} from './ui'
import {starter,fromChampion,publicPatch,type Matchup} from './matchups'
import { Swap } from './Swap'
import { ShiftPlot } from './ShiftPlot'
export const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) + '%' : '—')
const signed = (n: number | null) => (n === null ? '—' : n > 0 ? '+' + n : n.toString())
const count = (x: Usage, k: Role | '') => (k ? x.roles[ROLES.indexOf(k)] : x.picks)

function Sample({ m, team, id }: { m: Match; team: string; id?: string }) {
  const { replay, t } = useApp(),
    side = historical(m, team)
  const rival = m.sides[1 - teamNo(m, team)]
  return (
    <button
      className="sampleRow"
      onClick={() => replay(m, team, 12)}
      title={m.id + ' · ' + t('从第 12 手复盘', 'Replay from turn 12')}
    >
      <span>
        {m.date.slice(0, 10)}
        <small>
          {modeLabel(m.region)} · {publicPatch(m.patch)} · G{m.n}
        </small>
      </span>
      <span>
        {initials(team)} <i>vs</i> {initials(rival.name)}
        <small>
          {m.first === teamNo(m, team) ? t('先选', 'First pick') : t('后选', 'Second pick')} ·{' '}
          {side.won ? 'W' : 'L'}
        </small>
      </span>
      {id ? (
        <b>
          {side.picks.includes(id)
            ? t('选用', 'Pick') + ' ' + (side.picks.indexOf(id) + 1)
            : t('禁用', 'Ban') + ' ' + (side.bans.indexOf(id) + 1)}
        </b>
      ) : (
        <span className="sampleFaces">
          {side.byRole.map((c) => (
            <Portrait key={c} id={c} />
          ))}
        </span>
      )}
      <ChevronRight size={15} />
    </button>
  )
}
function Macro({ data, n }: { data: Report; n: number }) {
  const { t } = useApp()
  const list = [
    [t('样本局数', 'Games'), n, t('胜场 ', 'Wins ') + data.wins + ' / ' + n],
    [t('首条小龙', 'First dragon'), pct(data.dragon, data.dragonN), data.dragon + ' / ' + data.dragonN],
    [t('首座防御塔', 'First tower'), pct(data.tower, data.towerN), data.tower + ' / ' + data.towerN],
    [t('15 分钟平均经济差', 'Mean GD @ 15'), signed(data.gd), 'n = ' + data.gdN],
  ]
  return (
    <div className="macro panel">
      {list.map(([label, value, detail]) => (
        <div className="macroStat" key={label}>
          <span>{label}</span>
          <b>{value}</b>
          <small>{detail}</small>
        </div>
      ))}
    </div>
  )
}
function ScoutRows({ team, data, rows }: { team: string; data: Report; rows: Match[] }) {
  const { s, t, name, watch, inspect } = useApp()
  const slot='scout.rows.'+team+'.'
  const [q, search] = useField(slot+'query',''),
    [sort, order] = useField(slot+'sort','picks'),
    [lane, filter] = useField<Role | ''>(slot+'role',''),
    [limit, more] = useField(slot+'limit',10)
  const [hide, restrict] = useField(slot+'eligible',false),
    [source, read] = useState('')
  const reserved = past(s),
    board = active(s)
  const sample = source && data.map.get(source)
  const measure = (v: Usage) =>
    sort === 'picks'
      ? count(v, lane)
      : sort === 'bans'
        ? v.bans
        : sort === 'first'
          ? v.first
          : sort === 'late'
            ? v.late
            : count(v, lane) / (v.ready || 1)
  const list = [...data.map.values()]
    .filter((v) => searchRank(v.id, q) < 9 && (!lane || count(v, lane) > 0) && (!hide || canPlay(s, v.id)))
    .sort(
      (a, b) =>
        searchRank(a.id, q) - searchRank(b.id, q) ||
        measure(b) - measure(a) ||
        b.picks - a.picks ||
        a.id.localeCompare(b.id),
    )
  const labels: [[string, string], ...[string, string][]] = [
    ['picks', t('选用次数', 'Picks')],
    ['rate', t('按可用局数', 'Pick / eligible')],
    ['first', t('本队首选', 'Team opener')],
    ['bans', t('禁用次数', 'Bans')],
    ['late', t('二轮禁用', 'Late bans')],
  ]
  const priorList = sample ? sample.samples.map((id) => matches.get(id)!) : []
  function labelled(v: Usage) {
    const i = reserved.get(v.id)
    return i !== undefined
      ? 'G' + (i + 1)
      : board.actions.includes(v.id)
        ? t('本局已用', 'In draft')
        : rolesAt(v.id,s.cutoff).map((x) => x.toUpperCase()).join(' / ')
  }
  return (
    <section className="panel block scoutRows">
      <div className="sectionHead">
        <h2>
          <BarChart3 size={17} />
          {t('选禁倾向', 'Draft tendencies')}
        </h2>
        <Select label={t('排序', 'Sort')} items={labels} value={sort} onChange={order} />
      </div>
      <div className="paletteFilter">
        <SearchBox placeholder={t('英雄、简称', 'Name or alias')} value={q} update={search} />
        <RoleButtons value={lane} onChange={filter} />
      </div>
      <div className="sortRow">
        <span className="hint">{t('点数字查看样本', 'Select counts for games')}</span>
        <button className="showUsed" aria-pressed={hide} onClick={() => restrict(!hide)}>
          <span className="tick">{hide ? '✓' : ''}</span>
          {t('仅本局可选', 'Board eligible')}
        </button>
      </div>
      <div className="tableScroll">
        <div className="scoutTable">
          <div className="statRow statHeader">
            <span>{t('英雄', 'Champion')}</span>
            <span>{t('选用 / 可用', 'Picks / eligible')}</span>
            <span>{t('首选', 'Open')}</span>
            <span>{t('禁用', 'Bans')}</span>
            <span>{t('二禁', 'Late')}</span>
            <span>
              <Star size={13} />
            </span>
          </div>
          {list.slice(0, limit).map((v) => (
            <div className="statRow" key={v.id}>
              <button className="champStat" title={name(v.id)} onClick={() => inspect(v.id)}>
                <Portrait id={v.id} />
                <span>
                  {name(v.id)}
                  <small>{labelled(v)}</small>
                </span>
              </button>
              <button className="pickMeter" onClick={() => read(v.id)}>
                <span>
                  <b>
                    {count(v, lane)} / {v.ready}
                  </b>
                  <small>{pct(count(v, lane), v.ready)}</small>
                </span>
                <span className="meter">
                  <i style={{ width: pct(count(v, lane), v.ready) }} />
                </span>
              </button>
              {[v.first, v.bans, v.late].map((x, i) => (
                <button key={i} onClick={() => read(v.id)}>
                  {x}
                </button>
              ))}
              <button
                className="tiny"
                aria-label={t('收藏', 'Watch') + ' ' + name(v.id)}
                aria-pressed={s.watches.includes(v.id)}
                onClick={() => watch(v.id)}
              >
                <Star size={14} fill={s.watches.includes(v.id) ? 'currentColor' : 'none'} />
              </button>
            </div>
          ))}
        </div>
      </div>
      {list.length > limit && (
        <button className="btn full" onClick={() => more(limit + 30)}>
          {t('显示更多', 'Show more')}　{limit} / {list.length}
        </button>
      )}
      {!list.length && (
        <div className="empty">
          <Search size={18} />
          {t('没有匹配的选禁', 'No matching picks or bans')}
        </div>
      )}
      <p className="hint">
        {t(
          '可用局数扣除之前各局已选、尚未进入英雄目录的情况。首选为本队第一个选人，二禁是本队第 4 或第 5 禁。位置筛选只限制选用数，其他列仍统计该英雄的所有位置。',
          'Eligible games exclude earlier Fearless locks and pre-release games. Open is the team’s first pick. Late counts its last two bans. Role filters restrict the pick count only.',
        )}
      </p>
      {sample && (
        <Dialog title={name(sample.id) + ' · ' + team + '　/　' + priorList.length} close={() => read('')}>
          <p className="hint">
            {t(
              '当前筛选内本队全部选用和禁用，点击复盘。',
              'All team picks and bans in the current sample. Select to replay.',
            )}
          </p>
          {priorList.map((m) => (
            <Sample key={m.id} m={m} team={team} id={sample.id} />
          ))}
        </Dialog>
      )}
      <span className="visuallyHidden">{rows.length}</span>
    </section>
  )
}
function PlayerPools({ data }: { data: Report }) {
  const { t, name, role, inspect } = useApp()
  const total = (pool: Map<string, number>) => [...pool.values()].reduce((n, v) => n + v, 0)
  const [expand, all] = useState(false)
  return (
    <section className="panel block">
      <div className="sectionHead">
        <h2>
          <Users size={18} />
          {t('选手英雄池', 'Player pools')}
        </h2>
        <button className="link" onClick={() => all(!expand)}>
          {expand ? t('收起', 'Collapse') : t('全部选手', 'All players')}
        </button>
      </div>
      {data.players.map((map, i) => (
        <div key={i} className="playerPool">
          <span title={role(ROLES[i])}>
            <RoleMark r={ROLES[i]} />
          </span>
          <div>
            {[...map]
              .sort((a, b) => total(b[1]) - total(a[1]))
              .slice(0, expand ? Infinity : 1)
              .map(([p, v]) => (
                <div key={p} className="profile">
                  <div className="profileName">
                    <b>{p}</b>
                    <small>
                      {total(v)} {t('局', 'games')} · {v.size} {t('名英雄', 'unique')}
                    </small>
                  </div>
                  <div className="profileFaces">
                    {[...v]
                      .sort((a, b) => b[1] - a[1])
                      .slice(0, expand ? Infinity : 5)
                      .map(([id, times]) => (
                        <button key={id} title={name(id) + ' × ' + times} onClick={() => inspect(id)}>
                          <Portrait id={id} />
                          <small>{times}</small>
                        </button>
                      ))}
                  </div>
                </div>
              ))}
          </div>
        </div>
      ))}
      <p className="hint">
        {t(
          '默认展示各位置出场最多的选手，图标角标为使用次数。',
          'Most appearances per role shown first. Badges count games played.',
        )}
      </p>
    </section>
  )
}
export function Scout() {
  const { s, t, open } = useApp()
  const [team, select] = useField('scout.team',s.teams[1]),
    [slice, change] = useField<Slice>('scout.filters',{}),
    [limit, more] = useField('scout.limit',6)
  const rows = useMemo(() => scope(team, s.cutoff, slice), [team, slice, s.cutoff])
  const data = useMemo(() => summarize(team, rows), [team, rows])
  const all = evidence(team, s.cutoff)
  const patches = [...new Set(all.map((m) => m.patch))].sort().reverse()
  const opts = (names: string[]) => names.map((x): [string, string] => [x, x])
  function pick(v: string) {
    select(v)
    change({})
    more(6)
  }
  const side = team === s.teams[0] ? 0 : team === s.teams[1] ? 1 : null
  const pool = names.filter((x) => !s.teams.includes(x))
  const source = () =>
    s.cutoff ? t('严格早于 ', 'Before ') + s.cutoff : t('完整 2026 快照', 'Full 2026 snapshot')
  return (
    <div className="pageStack scout">
      <div className="pageTitle">
        <div>
          <h1>
            {t('对手侦察', 'Scouting')} <span className="subHeading">{team}</span>
          </h1>
          <p className="muted">
            {source()} · {rows.length} / {all.length} {t('局', 'games')}
          </p>
        </div>
        <div className="row wrap">
          <TeamToggle value={side} update={(v) => pick(s.teams[v])} />
          <Select
            label={t('选择队伍', 'Select team')}
            value={team}
            items={opts([...s.teams, ...pool])}
            onChange={pick}
          />
        </div>
      </div>
      <div className="toolbar scoutFilter panel">
        <Filter size={16} />
        <Select
          label={t('赛事', 'Event')}
          value={slice.region || ''}
          items={[
            ['', t('全部赛事', 'All events')],
            ...regions.map((r): [string, string] => [r, modeLabel(r)]),
          ]}
          onChange={(v) => change({ ...slice, region: v })}
        />
        <Select
          label={t('版本', 'Patch')}
          value={slice.patch || ''}
          items={[['', t('所有版本', 'All patches')], ...patches.map((v):[string,string]=>[v,publicPatch(v)])]}
          onChange={(v) => change({ ...slice, patch: v })}
        />
        <Select
          label={t('局次', 'Game')}
          value={slice.late || ''}
          items={[
            ['', t('全部局次', 'All games')],
            ['early', 'G1 – G2'],
            ['late', 'G3 – G5'],
            ['final', 'G5'],
          ]}
          onChange={(v) => change({ ...slice, late: v as Slice['late'] })}
        />
        <Select
          label={t('地图方', 'Map side')}
          value={slice.side || ''}
          items={[
            ['', t('全部地图方', 'Either side')],
            ['blue', t('蓝色方', 'Blue')],
            ['red', t('红色方', 'Red')],
          ]}
          onChange={(v) => change({ ...slice, side: v as Slice['side'] })}
        />
        <Select
          label={t('先选权', 'Priority')}
          value={slice.order || ''}
          items={[
            ['', t('任意先后手', 'Either priority')],
            ['first', t('先选', 'First pick')],
            ['second', t('后选', 'Second pick')],
          ]}
          onChange={(v) => change({ ...slice, order: v as Slice['order'] })}
        />
        <Select
          label={t('最近场次', 'Sample size')}
          value={String(slice.limit || '')}
          items={[
            ['', t('全部记录', 'All dates')],
            ...['5', '10', '20', '50'].map((n): [string, string] => [n, t('最近 ' + n + ' 局', 'Last ' + n)]),
          ]}
          onChange={(v) => change({ ...slice, limit: +v })}
        />
        <button className="icon" aria-label={t('重置', 'Reset filters')} onClick={() => change({})}>
          <RotateCcw size={15} />
        </button>
      </div>
      {!!rows.length && rows.length < 10 && (
        <div className="warn">
          {t(
            '少于 10 局，仅供逐局核查。没有足够证据判断稳定偏好。',
            'Fewer than 10 games. Inspect the replays before drawing conclusions.',
          )}
        </div>
      )}
      {rows.length ? (
        <>
          <Macro data={data} n={rows.length} />
          <ShiftPlot team={team} rows={rows} />
          <div className="labGrid scoutColumns">
            <ScoutRows key={team} team={team} data={data} rows={rows} />
            <div className="pageStack">
              <PlayerPools data={data} />
              <section className="panel block">
                <div className="sectionHead">
                  <h2>
                    <History size={17} />
                    {t('样本比赛', 'Source games')}
                  </h2>
                  <span className="muted">{t('点击复盘', 'Click to replay')}</span>
                </div>
                {rows.slice(0, limit).map((m) => (
                  <Sample key={m.id} m={m} team={team} />
                ))}
                {rows.length > limit && (
                  <button className="link" onClick={() => more(limit + 20)}>
                    {t('更多记录', 'More games')} <ArrowRight size={14} />
                  </button>
                )}
              </section>
            </div>
          </div>
        </>
      ) : (
        <div className="empty panel">
          <BookOpen size={22} />
          {all.length
            ? t('筛选条件下没有比赛。', 'No matches for these filters.')
            : t(
                '此队在截止时间前没有可核查记录。可切换其他队伍。',
                'No verified games before this cutoff. Choose another team.',
              )}
          <button className="btn" onClick={() => (all.length ? change({}) : open('archives'))}>
            {all.length ? t('清空筛选', 'Reset filters') : t('浏览比赛库', 'Browse replays')}
          </button>
        </div>
      )}
    </div>
  )
}
export function ChampionReport({ id }: { id: string }) {
  const { s, t, name, role, report, open, watch,go } = useApp(),
    g = active(s)
  const [swapping, changePick] = useState(false)
  const [,compare]=useField<Matchup>('matchups',starter)
 const [,backToDraft]=useField('matchups.browse',false)
  if (swapping) return <Swap id={id} back={() => changePick(false)} />
  const used = past(s).get(id),
    entry = g.actions.indexOf(id)
  const line = s.book.pairs.filter((x, i) => s.book.enabled[i] && x.includes(id))
  const pinned = s.watches.includes(id),
    holds = reservationsFor(s, id).filter((x) => x.game >= s.games.length)
  const lock =
    used !== undefined
      ? t('全局锁定于 ', 'Locked in ') + 'G' + (used + 1)
      : entry >= 0
        ? (bans(g, 0).includes(id) || bans(g, 1).includes(id)
            ? t('本局已禁', 'Banned')
            : t('本局已选', 'Picked')) +
          ' · #' +
          (entry + 1)
        : canPlay(s, id)
          ? t('本局可用', 'Eligible')
          : t('本局不可选', 'Not available')
  return (
    <Dialog
      title={t(name(id)+' / '+byId[id].en,name(id))}
      close={() => open(null)}
    >
      <div className="stack">
        <div className="row heroProfile">
          <Portrait id={id} />
          <div>
            <h3>{rolesAt(id,s.cutoff).map(role).join(' / ')}</h3>
            <p className="hint">
              <LockKeyhole size={13} /> {lock}
            </p>
          </div>
          <button className="btn pushRight" aria-pressed={pinned} onClick={() => watch(id)}>
            <Star size={15} fill={pinned ? 'currentColor' : 'none'} />
            {pinned ? t('已收藏', 'Watching') : t('收藏', 'Watch')}
          </button>
        </div>
        <button className="btn" data-testid="see-matchups" onClick={()=>{compare(fromChampion(s,id));backToDraft(false);go('matchups')}}><Crosshair size={15}/>{t('查看对位和高手实战','Matchups and ranked games')}<ChevronRight size={15}/></button>
        {used !== undefined && (
          <button className="btn mint" data-testid="swap" onClick={() => changePick(true)}>
            <History size={15} />
            {t('替换 G', 'Change G') + (used + 1) + t(' 这一手，重算当前局', ' pick & compare this game')}
            <ArrowRight size={14} />
          </button>
        )}
        <div>
          <h3>
            <Crosshair size={15} />
            {t('当前对局的两队记录', 'Team history')}
          </h3>
          <p className="hint">
            {s.cutoff ? t('截至系列赛前', 'Before this series') : t('全部 2026 记录', 'All 2026 records')} ·{' '}
            {t('独立于侦察页筛选', 'Unfiltered by Scout controls')}
          </p>
        </div>
        {BOTH.map((i) => {
          const row = report[i].map.get(id)
          return (
            <div key={i} className="profileStats">
              <b>{s.teams[i]}</b>
              {row ? (
                <>
                  <div>
                    <span>{t('选用 / 可用', 'Picks / eligible')}</span>
                    <b>
                      {row.picks} / {row.ready}
                    </b>
                  </div>
                  <div>
                    <span>{t('禁用', 'Bans')}</span>
                    <b>{row.bans}</b>
                  </div>
                  <div>
                    <span>{t('二轮禁', 'Late bans')}</span>
                    <b>{row.late}</b>
                  </div>
                </>
              ) : (
                <span className="muted">{t('无选禁记录', 'No picks or bans')}</span>
              )}
            </div>
          )
        })}
        <div className="guide">
          <h3>Last Two · {line.length}</h3>
          {line.map((p) => (
            <span className="hint" key={p.join('')}>
              {p.map(name).join(' + ')}
            </span>
          ))}
          {holds.map((h) => (
            <span key={h.game + h.role + h.team} className="amber">
              {t('预留', 'Reserved')} · G{h.game + 1} · {s.teams[h.team]} · {role(h.role)}
            </span>
          ))}
        </div>
        <p className="hint">
          {t('检索别名 · '+byId[id].alias.trim(),byId[id].alias.split(' ').filter(x=>/^[A-Za-z0-9]{2,}$/.test(x)).length?'Search aliases · '+byId[id].alias.split(' ').filter(x=>/^[A-Za-z0-9]{2,}$/.test(x)).join(', '):'')}
        </p>
      </div>
    </Dialog>
  )
}
