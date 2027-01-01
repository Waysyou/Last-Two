import { useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, GitFork } from 'lucide-react'
import { initials } from './data'
import { commonCases, swapChoices, swapEarlier } from './branches'
import { fitCount } from './evidence'
import { ChooseChampion, Dialog, PairView, Portrait, useApp } from './ui'
export function Swap({ id, back }: { id: string; back: () => void }) {
  const { s, t, name, role, report, restore, open } = useApp()
  const { i, team, lane, candidates } = useMemo(() => swapChoices(s, id), [s, id])
  const [value, choose] = useState('')
  const count = (x: string) => fitCount(report[team], x, lane)
  const listed = new Set(s.book.pairs.flat())
  const ranked = candidates.slice().sort((a, b) => +listed.has(b) - +listed.has(a) || count(b) - count(a))
  const next = value ? swapEarlier(s, id, value) : null
  const calc = next && commonCases(s, next)
  const old = calc?.initial.length,
    now = calc?.alternate.length
  const witness = calc?.lost[0] || calc?.gained[0]
  return (
    <Dialog
      wide
      title={t('替换先前选人', 'Change a past pick') + ' · G' + (i + 1) + ' ' + initials(s.teams[team])}
      close={() => open(null)}
    >
      <div className="stack">
        <div className="row">
          <button className="icon" aria-label={t('返回', 'Back')} onClick={back}>
            <ArrowLeft size={15} />
          </button>
          <span>{role(lane)}</span>
          <Portrait id={id} cls="avatar" />
          <b>{name(id)}</b>
          <ArrowRight size={15} />
          {value ? (
            <>
              <Portrait id={value} cls="avatar" />
              <b>{name(value)}</b>
            </>
          ) : (
            <span className="muted">{t('选择替代英雄', 'Select replacement')}</span>
          )}
        </div>
        <p className="muted">
          {t(
            '保留其他选禁和赛果，排除与后续选禁冲突的英雄。替换后整场按假设分支处理。',
            'Other turns and scores stay fixed. Picks that collide with later turns are excluded. This creates a hypothetical series.',
          )}
        </p>
        <ChooseChampion
          candidates={ranked}
          defaultRole={lane}
          selected={value}
          pick={choose}
          details={(x) =>
            count(x) + t(' 次', count(x) === 1 ? ' pick' : ' picks') + (listed.has(x) ? ' · LT' : '')
          }
        />
        {calc && (
          <div className="swapMetrics">
            <div className="row spread">
              <b>
                G{s.games.length} · {t('剩余组合', 'Open pairs')}
              </b>
              <strong className="num">
                {old} → {now}
              </strong>
            </div>
            {calc.before.total > 0 ? (
              <>
                <div className="row spread">
                  <b>{t('同一批禁法下保底', 'Covered on common bans')}</b>
                  <strong className="num">
                    {calc.before.safe} → {calc.after.safe} / {calc.before.total}
                  </strong>
                </div>
                {witness && (
                  <div className="row wrap">
                    <span>
                      {calc.lost.length ? t('失去保底', 'Coverage lost') : t('新增保底', 'Coverage gained')}
                    </span>
                    <PairView small pair={witness} />
                  </div>
                )}
                <p className="hint">
                  {t(
                    '仅比较两种局面下都合法的禁法，分母可能小于完整矩阵。',
                    'Only mutually legal ban pairs count. This denominator can differ from the full matrix.',
                  )}
                </p>
              </>
            ) : (
              <p className="hint">
                {t('共同可禁英雄不足两人。', 'Too few shared targets for a matched test.')}
              </p>
            )}
          </div>
        )}
        <button
          className="btn primary full"
          data-testid="swap-commit"
          disabled={!next}
          onClick={() => next && restore(next)}
        >
          <GitFork size={16} />
          {t('另存并带入本局', 'Fork & return to this game')}
        </button>
      </div>
    </Dialog>
  )
}
