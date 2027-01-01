import { ArrowRight, Download, Printer } from 'lucide-react'
import { BOTH, ROLES, initials, metadata } from './data'
import { active, order, past, sameTape, score, slot } from './draft'
import { availableLines, rehearse, trace } from './lasttwo'
import { assumption } from './pressure'
import { issues } from './planner'
import { exposure } from './forecast'
import { Brand, download, PairView, Portrait, useApp } from './ui'
import { pct } from './Scout'
import {publicPatch} from './matchups'
import { scope } from './evidence'
import { contrast, drillHistory, practiceChoices } from './strategy'
import { countText, difference } from './ShiftPlot'
const clean = (s: string) => s.replace(/[\\*_[\]#<>|\x60]/g, (x) => '\\' + x).replace(/[\n\r]/g, ' ')
export function Brief() {
  const { s, set, t, role, name, report, go } = useApp()
  const { first, denials } = assumption(s),
    g = active(s),
    seq = order(g.first)
  const run = rehearse(s, first, denials),
    drill = practiceChoices(s, report[0], run.extra)[0],
    traceInfo = trace(s)
  const problem = issues(s),
    route = exposure(s).filter((x) => !x.empty),
    lines = availableLines(s.book)
  const label = (i: number) => 'G' + (i + 1)
  const teams = s.teams.map(initials)
  const title = s.teams.join('  vs  '),
    header = [
      'BO' + s.format,
      score(s).join(' – '),
      label(slot(s)),
      t('版本 ','Patch ') + publicPatch(s.patch),
      g.ref && sameTape(s) ? t('实战', 'Replay') : t('推演', 'Rehearsal'),
    ].join('　·　')
  const setup =
    t('先选', 'First pick') +
    ' ' +
    teams[g.first] +
    '　/　' +
    t('蓝色方', 'Blue') +
    ' ' +
    teams[g.blue] +
    '　/　' +
    past(s).size +
    ' ' +
    t('跨局锁定', 'Fearless locks')
  const context =
    s.book.roles.map(role).join(' + ') +
    '　·　' +
    (first ? t('我方后选', 'We pick second') : t('我方先选', 'We pick first')) +
    '　·　' +
    denials +
    t(' 次抢选', denials === 1 ? ' denial' : ' denials')
  const cutoff = s.cutoff
    ? t('仅统计早于 ', 'Before ') + s.cutoff
    : t('2026 全部入选样本', 'Full 2026 sample')
  const fallback = s.requireExperience
    ? t('暂无两人均有位置记录的补练', 'No eligible drill with both roles seen')
    : t('清单中没有可测试的额外组合', 'No available extra drill')
  const drillLabel = s.requireExperience ? t('有记录的补练', 'Roles seen') : t('优先补练', 'Next drill')
  const failure = run.failed
    .slice(0, 4)
    .map((x) => x.pair.map(name).join(' + '))
    .join('　/　')
  const source =
    'ChainCC 2026 · CC BY 4.0 · ' +
    metadata.url +
    '  ·  ' +
    t('清洗、重建与统计', 'Adapted and aggregated') +
    '  ·  Riot Data Dragon ' +
    metadata.catalogue
  const stats = report.map((r, i) => [
    s.teams[i],
    t('首龙', 'Dragon') + ' ' + pct(r.dragon, r.dragonN) + ' (n=' + r.dragonN + ')',
    t('一塔', 'Tower') + ' ' + pct(r.tower, r.towerN) + ' (n=' + r.towerN + ')',
    'GD15 ' + (r.gd ?? '—') + ' (n=' + r.gdN + ')',
  ])
  const plan = route.flatMap((v) =>
    BOTH.map((team) => [
      label(v.i),
      teams[team],
      ...v.sides[team].map((x) => (x ? name(x.id) : '—')),
      team === 0 ? v.live.length + ' / ' + lines.length : '—',
    ]),
  )
  const headings = [t('局次', 'Game'), t('队伍', 'Team'), ...ROLES.map(role), t('我方可用', 'Our pairs left')]
  const banned = t('两禁后', 'After bans') + ' ' + run.open + ' / ' + run.total
  const safe = t('抢选保底', 'Covered') + ' ' + run.safe + ' / ' + run.total
  const impact = t('两禁无解', 'Broken') + ' ' + run.failed.length + ' / ' + run.total
  const current = t('实盘剩余', 'Board left') + ' ' + traceInfo.live.length + ' / ' + lines.length
  const explain = t(
    '按前 12 手及我方已录入二轮禁人计算。穷举清单内每一对禁用，统计保底情况。训练组合均为假设，不预测胜率。',
    'Tests each unique on-list ban pair at the opening checkpoint, holding our entered late bans. Training lines are hypothetical. Counts do not predict wins.',
  )
  const change = contrast(scope(s.teams[1], s.cutoff), s.teams[1], 'picks')[0]
  const shift = change
    ? teams[1] +
      ' · ' +
      name(change.id) +
      '　G1–2 ' +
      countText(change.early) +
      '　→　G3–5 ' +
      countText(change.late) +
      '　(' +
      difference(change.change) +
      ' pp)'
    : ''
  const prior = drill && drillHistory(s, scope(s.teams[0], s.cutoff), drill.line)
  const proof =
    prior && run.total
      ? t('同位置出场 ', 'Role picks ') +
        prior.first +
        ' / ' +
        prior.second +
        '　·　' +
        t('同局搭配 ', 'Together ') +
        prior.joint +
        '/' +
        prior.total
      : ''
  const warn = problem.length
    ? problem.length + t(' 个冲突，请先在跨局规划中核对。', ' conflicts. Review Series before using.')
    : ''
  const suggestion =
    drill && run.total
      ? drill.line.map(name).join(' + ') + '　' + run.safe + ' → ' + drill.safe + ' / ' + run.total
      : fallback
  const gained = drill?.gains.map((x) => x.pair.map(name).join(' + ')).join(' / ')
  const ordering = g.actions.map(
    (id, i) =>
      '#' +
      (i + 1) +
      ' ' +
      teams[seq[i].team] +
      ' ' +
      (seq[i].kind === 'ban' ? 'B' : 'P') +
      seq[i].num +
      ' ' +
      name(id),
  )
  function exportText() {
    const table = (rows: string[][]) => rows.map((row) => '| ' + row.map(clean).join(' | ') + ' |').join('\n')
    const doc = [
      '# Last Two · ' + clean(title),
      header + '  \n' + clean(setup),
      '## ' + t('教练笔记', 'Coach notes'),
      s.notes
        .split('\n')
        .map((x) => '> ' + clean(x))
        .join('\n'),
      '## ' + clean(context),
      [banned, safe, impact, current].join(' · '),
      t('当前清单', 'Active lines') + ' · ' + lines.map((p) => p.map(name).join(' + ')).join(' / '),
      drillLabel + ' · ' + suggestion,
      proof,
      gained ? t('加练后新增保底的禁法', 'Newly covered bans after this drill') + ' · ' + gained : '',
      t('可直接拆完的两禁（前四组）', 'Breaking bans (up to four)') + ' · ' + (failure || '—'),
      explain,
      '## ' + t('完整选禁', 'Draft log'),
      ordering.map((x) => '- ' + clean(x)).join('\n') || '—',
      '## ' + t('各局计划', 'Series plan'),
      warn,
      table([headings, headings.map(() => '---'), ...plan]),
      t('未完赛局次含假设安排，空位待定。', 'Unfinished games include planned picks. Dashes are open slots.'),
      '## ' + t('历史倾向', 'History') + ' · ' + cutoff,
      clean(shift),
      stats.map((x) => '- ' + x.map(clean).join(' · ')).join('\n'),
      t('关注英雄', 'Watchlist') + ' · ' + s.watches.map(name).join(' / '),
      source,
      'https://creativecommons.org/licenses/by/4.0/',
    ]
    download('LastTwo-' + label(slot(s)) + '.md', doc.filter(Boolean).join('\n\n') + '\n', 'text/markdown')
  }
  return (
    <div className="pageStack briefPage">
      <div className="pageTitle no-print">
        <div>
          <h1>{t('战术卡', 'Coach brief')}</h1>
          <p className="muted">{t('当前分支 · A4 打印版', 'Current branch · A4 print view')}</p>
        </div>
        <div className="row">
          <button className="btn" onClick={exportText}>
            <Download size={16} />
            Markdown
          </button>
          <button className="btn primary" onClick={() => window.print()}>
            <Printer size={16} />
            {t('打印 / 保存 PDF', 'Print / PDF')}
          </button>
        </div>
      </div>
      <section className="paper">
        <div className="paperTop">
          <div>
            <div className="paperKicker">{header}</div>
            <h1>{title}</h1>
            <p>{setup}</p>
          </div>
          <Brand />
        </div>
        <div className="paperSection">
          <h2>
            01　Last Two　<span>{context}</span>
          </h2>
          <div className="paperMetrics">
            {[banned, safe, impact, current].map((v) => (
              <b key={v}>{v}</b>
            ))}
          </div>
          <div className="paperRow">
            <b>{drillLabel}</b>
            <span>{suggestion}</span>
            <small>{proof}</small>
          </div>
          <div className="paperRow">
            <b>{t('高危两禁', 'Breaking bans')}</b>
            <span>
              {failure || '—'}
              {run.failed.length > 4 ? ' …' : ''}
            </span>
          </div>
          <div className="paperRow">
            <b>{t('已启用', 'Playbook')}</b>
            <div className="row wrap">
              {lines.map((p) => (
                <PairView key={p.join()} pair={p} small />
              ))}
            </div>
          </div>
          <p>{explain}</p>
          {g.actions.length >= 12 && run.open === 0 && traceInfo.live.length === 0 && (
            <p>
              <strong>
                {t(
                  '提示：本局目标位置可能已选定。打印给队员前请切到待准备的目标局（例如 G5）。',
                  'Note: These roles may already be filled in this game. Switch to the target game (e.g. G5) before sharing.',
                )}
              </strong>
            </p>
          )}
        </div>
        <div className="paperSection">
          <h2>
            02　{t('本局选禁', 'Draft log')} <span>{g.actions.length} / 20</span>
          </h2>
          <div className="paperLog">
            {seq.map((step, i) => (
              <div key={i} className={step.kind}>
                <small>
                  {i + 1} · {teams[step.team]} {step.kind === 'ban' ? 'B' : 'P'}
                  {step.num}
                </small>
                {g.actions[i] ? (
                  <>
                    <Portrait id={g.actions[i]} />
                    <b>{name(g.actions[i])}</b>
                  </>
                ) : (
                  <b>—</b>
                )}
              </div>
            ))}
          </div>
        </div>
        <div className="paperSection">
          <h2>
            03　{t('各局计划', 'Series plan')}{' '}
            <span>{t('未来阵容和未锁位置为预案', 'Unplayed slots are projections')}</span>
          </h2>
          {warn && (
            <button className="link danger" onClick={() => go('series')}>
              {warn}
              <ArrowRight size={15} />
            </button>
          )}
          <div className="tableScroll">
            <table>
              <thead>
                <tr>
                  {headings.map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {plan.map((row, i) => (
                  <tr key={i}>
                    {row.map((x, j) => (
                      <td key={j}>{x}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="paperSection">
          <h2>
            04　{t('历史倾向', 'Team tendencies')}　<span>{cutoff}</span>
          </h2>
          {stats.map((row, i) => (
            <div className="paperStats" key={i}>
              {row.map((x, j) => (
                <span key={j}>{x}</span>
              ))}
            </div>
          ))}
          {shift && (
            <p>
              {t('选用变化', 'Pick shift')}　{shift}
            </p>
          )}
          {!!s.watches.length && (
            <p>
              {t('关注', 'Watch')}　{s.watches.map(name).join(' / ')}
            </p>
          )}
        </div>
        <div className="paperSection notes">
          <h2>05　{t('教练笔记', 'Coach notes')}</h2>
          <textarea
            className="no-print"
            aria-label={t('笔记', 'Notes')}
            maxLength={6000}
            rows={4}
            placeholder={t(
              '第一轮要保谁？拿不到主组合怎么办？下一局要留谁？',
              'Opening priorities, pivots and champions to keep for later…',
            )}
            value={s.notes}
            onChange={(e) => set({ ...s, notes: e.target.value })}
          />
          <div className="printOnly">{s.notes || '　　　　　　　　　　　　　　　　　　　　　　　　'}</div>
        </div>
        <div className="paperFoot">
          {source} ·{' '}
          <a href="https://creativecommons.org/licenses/by/4.0/">creativecommons.org/licenses/by/4.0/</a>
        </div>
      </section>
    </div>
  )
}
