import { useMemo, useState } from 'react'
import { ArrowRight, Check, ChartNoAxesCombined, ChevronRight, Star } from 'lucide-react'
import { active, past, type Pair } from './draft'
import { rolesAt, historical, initials, type Match } from './data'
import { contrast, drillHistory, replyCandidates, stageReport, type Shift, type Signal } from './strategy'
import { fitCount, scope } from './evidence'
import { useField,Dialog, Portrait, Select, useApp } from './ui'

export const countText = (r: Shift['early']) => r.events.length + ' / ' + r.eligible.length
export function difference(n: number) {
  return (n > 0 ? '+' : '') + n.toFixed(1)
}
function Axis({ sample }: { sample: Shift }) {
  const x = sample.early.rate * 100,
    y = sample.late.rate * 100
  return (
    <span className="axis" aria-hidden="true">
      <span className="tickLine" />
      <span className="tickLine" />
      <span className="tickLine" />
      <span className="slope" style={{ left: Math.min(x, y) + '%', width: Math.abs(y - x) + '%' }} />
      <i className="point hollow" style={{ left: x + '%' }} />
      <i className="point solid" style={{ left: y + '%' }} />
    </span>
  )
}
function Examples({ rows, id, team }: { rows: Match[]; id: string; team: string }) {
  const { replay, t } = useApp()
  const [all, show] = useState(false)
  return (
    <div className="sliceList">
      {(all ? rows : rows.slice(0, 6)).map((m) => {
        const ours = historical(m, team),
          rival = m.sides.find((x) => x !== ours)!
        const num = ours.picks.includes(id)
          ? 'P' + (ours.picks.indexOf(id) + 1)
          : 'B' + (ours.bans.indexOf(id) + 1)
        return (
          <button className="sampleRow" key={m.id} onClick={() => replay(m, team, 12)}>
            <span className="mono">{m.date.slice(0, 10)}</span>
            <span>
              G{m.n} · {initials(team)} – {initials(rival.name)}
            </span>
            <span className="mono">
              {m.region} · {num}
            </span>
            <ChevronRight size={14} />
          </button>
        )
      })}
      {!all && rows.length > 6 && (
        <button className="link" onClick={() => show(true)}>
          {t('展开全部', 'Show all')} ({rows.length})
        </button>
      )}
    </div>
  )
}
function ShiftDetail({
  sample,
  mode,
  team,
  close,
}: {
  sample: Shift
  mode: Signal
  team: string
  close: () => void
}) {
  const { s, name, t, watch, report, role } = useApp()
  const id = sample.id,
    ours = team === s.teams[0] ? 1 : 0
  const assigned = rolesAt(id,s.cutoff)[0]
  const fallback = assigned && replyCandidates(s, ours, report[ours], assigned, id)[0]
  const saved = s.watches.includes(id)
  const locked = past(s).get(id),
    played = active(s).actions.includes(id)
  return (
    <Dialog title={name(id) + ' · ' + team} close={close}>
      <div className="stack">
        <div className="row">
          <Portrait id={id} cls="avatar" />
          <b>
            {countText(sample.early)} → {countText(sample.late)}
          </b>
          <span className="num">{difference(sample.change)} pp</span>
          <button aria-pressed={saved} onClick={() => watch(id)} className="btn pushRight">
            {saved ? <Check size={15} /> : <Star size={15} />}
            {saved ? t('已收藏', 'Watching') : t('收藏', 'Watch')}
          </button>
        </div>
        <div className="infoBox">
          {locked !== undefined
            ? 'G' + (locked + 1) + t(' 已上场，本局不可用。', ' pick. Locked this game.')
            : played
              ? t('本局已选禁。', 'Already drafted.')
              : t('本局尚未选禁。', 'Still open.')}
          {fallback && (
            <div className="row subChoice">
              <span>
                {initials(s.teams[ours])} · {role(assigned)} {t('备选', 'backup')}
              </span>
              <Portrait id={fallback.id} />
              <b>{name(fallback.id)}</b> · {fallback.n} {t('次同位置记录', 'role picks')}
            </div>
          )}
        </div>
        <p className="muted">
          {mode === 'late'
            ? t(
                '只统计抵达第二轮时英雄尚可禁用的比赛。',
                'Only games where this champion reached the second ban phase.',
              )
            : t(
                '分母为进入本局时该英雄可用的场次。',
                'Denominators count games with the champion available at draft start.',
              )}{' '}
          {t('点击比赛回到第 12 手。', 'Open a game at turn 12.')}
        </p>
        {(['early', 'late'] as const).map((k) => (
          <div key={k}>
            <h3>
              {k === 'early' ? 'G1–2' : 'G3–5'}　{countText(sample[k])}
            </h3>
            {!!sample[k].events.length && <Examples rows={sample[k].events} id={id} team={team} />}
          </div>
        ))}
      </div>
    </Dialog>
  )
}
export function ShiftPlot({ rows, team }: { rows: Match[]; team: string }) {
  const { s, t, name } = useApp()
  const [mode, choose] = useField<Signal>('scout.shift.'+team,'picks'),
    [show, read] = useState(''),
    [limit, more] = useField('scout.changes.'+team,4)
  const samples = useMemo(() => contrast(rows, team, mode), [rows, team, mode])
  const sample = samples.find((x) => x.id === show)
  const early = rows.filter((x) => x.n <= 2).length
  const late = rows.length - early
  const locked = past(s)
  if (!early || !late) return null
  return (
    <section className="panel block shiftPanel">
      <div className="sectionHead">
        <h2>
          <ChartNoAxesCombined size={17} />
          {t('后段选禁变化', 'Early vs. late games')}
        </h2>
        <div className="row">
          <span className="hint">
            {early} + {late} {t('局', 'games')}
          </span>
          <Select
            label={t('选禁指标', 'Trend metric')}
            value={mode}
            items={[
              ['picks', t('选用', 'Picks')],
              ['bans', t('禁用', 'Bans')],
              ['late', t('二轮禁用', 'Late bans')],
            ]}
            onChange={(v) => {
              choose(v as Signal)
              more(4)
            }}
          />
        </div>
      </div>
      {samples.length ? (
        <>
          <div className="compareRow compareLabel">
            <span>{t('英雄', 'Champion')}</span>
            <span>
              <i className="point hollow" />
              G1–2
            </span>
            <span className="scale">
              <span>0%</span>
              <span>50%</span>
              <span>100%</span>
            </span>
            <span>
              <i className="point solid" />
              G3–5
            </span>
            <span>{t('百分点', 'Δ pp')}</span>
          </div>
          {samples.slice(0, limit).map((row) => {
            const id = row.id,
              game = locked.get(id)
            return (
              <button key={id} className="compareRow" data-change={id} onClick={() => read(id)}>
                <span className="shiftId">
                  <Portrait id={id} />
                  <b>{name(id)}</b>
                  {game !== undefined && <small>G{game + 1}</small>}
                </span>
                <span className="mono">{countText(row.early)}</span>
                <Axis sample={row} />
                <span className="mono">{countText(row.late)}</span>
                <span className="mono">{difference(row.change)}</span>
              </button>
            )
          })}
          <div className="planFoot">
            <p className="hint">
              {t(
                '按占比变化绝对值排序。两段各至少 5 局可用，合计至少 3 次。小样本仅供复盘。',
                'Largest absolute shifts. At least 5 eligible games per stage and 3 events in total. Small samples warrant review.',
              )}
            </p>
            {samples.length > 4 && (
              <button className="link" onClick={() => more(limit > 4 ? 4 : Math.min(20, samples.length))}>
                {limit > 4 ? t('收起', 'Collapse') : t('查看更多', 'Show more')} <ArrowRight size={13} />
              </button>
            )}
          </div>
        </>
      ) : (
        <div className="hint">
          {t(
            '样本不足。两个阶段各需 5 局可用，合计至少 3 次。',
            'Needs 5 eligible games per stage and at least 3 events in total.',
          )}
        </div>
      )}
      {sample && <ShiftDetail sample={sample} mode={mode} team={team} close={() => read('')} />}
    </section>
  )
}
export function DrillEvidence({ line }: { line: Pair }) {
  const { s, t, name } = useApp()
  const rows = useMemo(() => scope(s.teams[0], s.cutoff), [s.teams, s.cutoff])
  const { first, second, joint, total } = drillHistory(s, rows, line)
  return (
    <p className="drillHistory">
      {!total
        ? t('无队伍样本', 'No team sample')
        : initials(s.teams[0]) +
          ' · ' +
          name(line[0]) +
          ' ' +
          first +
          '　' +
          name(line[1]) +
          ' ' +
          second +
          '　' +
          t('同局 ', 'Together ') +
          joint +
          '/' +
          total}
    </p>
  )
}
export function RivalBans() {
  const { t, s, name, inspect, report } = useApp()
  const data = useMemo(() => stageReport(s), [s])
  if (!data.candidates.length) return null
  return (
    <div className="rivalBans">
      <p className="hint">
        {initials(s.teams[1])} · {data.late ? 'G3–5' : 'G1–2'} ·{' '}
        {data.mode === 'late'
          ? t('历史二轮禁用 / 可禁场次', 'Late bans / eligible')
          : t('历史禁用 / 可禁场次', 'Bans / eligible')}
      </p>
      <div className="row wrap">
        {data.candidates.slice(0, 3).map((x) => (
          <button
            className="choice"
            key={x.id}
            onClick={() => inspect(x.id)}
            title={
              name(x.id) +
              ' · ' +
              initials(s.teams[0]) +
              ' ' +
              rolesAt(x.id,s.cutoff).map((r) => r + ' ' + fitCount(report[0], x.id, r)).join(' / ')
            }
          >
            <Portrait id={x.id} />
            {name(x.id)}
            <span className="num">{countText(x.cur)}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
