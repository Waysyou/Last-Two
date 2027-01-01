import {canGuide} from './Practice'
import {useField} from './ui'
import { useMemo, useState, type CSSProperties } from 'react'
import {
  ArrowRight,
  ArrowRightLeft,
  Ban,
  BookOpen,
  Check,
  ChevronRight,
  CircleHelp,
  GitFork,
  History,
  LockKeyhole,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  Target,
  Trash2,
  X,
  Zap,
} from 'lucide-react'
import { ROLES, catalogFor, initials, type Duo, type Role } from './data'
import { active, example, past, slot, type Pair, type Playbook } from './draft'
import { openRoles, partners, rehearse, samePair, trace, type Fit } from './lasttwo'
import { assumption,openingKey,simulationKey,priorBans, counterplay, forkWithBans, ownBans, rivalBans, sampleDrills } from './pressure'
import { ChooseChampion, Dialog, PairView, Portrait, Select, TeamToggle, useApp } from './ui'
import { fitCount } from './evidence'
import { practiceChoices } from './strategy'
import { DrillEvidence, RivalBans } from './ShiftPlot'
type Run = ReturnType<typeof rehearse>
const tone = (a: Fit) => (!a.lines.length ? 'broken' : a.safe ? 'safe' : 'risk')
const keyOf = (x: Pair) => [...x].sort().join('|')

function Heatmap({ run, value, choose }: { run: Run; value?: Pair; choose: (x: Pair) => void }) {
  const { name, t } = useApp(),
    ids = run.universe
  const index = new Map(run.tests.map((x) => [keyOf(x.pair), x]))
  return (
    <div className="heatBlock">
      <div className="heatScroll">
        <div
          className="heat"
          style={{ '--n': ids.length, '--heatmin': ids.length * 36 + 108 + 'px' } as CSSProperties}
        >
          <div className="axisTitle">
            <Ban size={14} />
            {t('对手两禁', 'Rival bans')}
          </div>
          {ids.map((id) => (
            <div key={id} className="heatHead" title={name(id)}>
              <Portrait id={id} />
            </div>
          ))}
          {ids.map((a) => (
            <div className="heatRow" key={a}>
              <div className="heatH" title={name(a)}>
                <span>{name(a)}</span>
                <Portrait id={a} />
              </div>
              {ids.map((b) => {
                if (a === b)
                  return (
                    <div className="heatSelf" key={b}>
                      ·
                    </div>
                  )
                const test = index.get(keyOf([a, b]))!,
                  status = tone(test)
                const text =
                  name(a) +
                  ' + ' +
                  name(b) +
                  ' · ' +
                  (status === 'safe'
                    ? t('保底', 'Covered')
                    : status === 'risk'
                      ? t('可被抢断', 'Exposed')
                      : t('无解', 'Broken')) +
                  ' · ' +
                  test.lines.length
                return (
                  <button
                    key={b}
                    className={'heatCell ' + status}
                    title={text}
                    aria-label={text}
                    aria-pressed={!!value && samePair(test.pair, value)}
                    onClick={() => choose(test.pair)}
                    data-ban={a + '-' + b}
                    style={{ '--strength': Math.max(0, 105 - test.lines.length * 28) + '%' } as CSSProperties}
                  >
                    {status === 'safe' && <Check size={13} />}{' '}
                    {status === 'broken' ? <X size={15} /> : test.lines.length}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="legend">
        <span className="safe">
          <Check size={13} />
          {t('保底', 'Covered')}
        </span>
        <span className="risk">
          <i />
          {t('可抢断', 'Exposed')}
        </span>
        <span className="broken">
          <X size={12} />
          {t('无解', 'Broken')}
        </span>
        <small>{t('数字为剩余组合数', 'Pairs left after bans')}</small>
      </div>
    </div>
  )
}
function Metric({
  label,
  value,
  total,
  cls = '',
}: {
  label: string
  value: number
  total: number
  cls?: string
}) {
  return (
    <div className={'metric ' + cls}>
      <div>
        <span>{label}</span>
        <strong>
          {value}
          <small> / {total}</small>
        </strong>
      </div>
      <span className="meter">
        <i style={{ width: (100 * value) / (total || 1) + '%' }} />
      </span>
    </div>
  )
}
function BanTransfer({ pair, close }: { pair: Pair; close: () => void }) {
  const { s, t, restore, name, report } = useApp(),
    g = active(s),
    fixed = ownBans(s)
  const [mine, fill] = useState(fixed)
  const excluded = new Set([...past(s).keys(), ...g.actions.slice(0, 12), ...pair, ...mine])
  const candidates = catalogFor(s.patch)
    .filter((x) => !excluded.has(x))
    .sort((a, b) => (report[1].map.get(b)?.picks || 0) - (report[1].map.get(a)?.picks || 0))
  return (
    <Dialog wide title={t('带入第 17 手', 'Play from turn 17')} close={close}>
      <div className="stack">
        <div className="row wrap">
          <span className="faint">
            {initials(s.teams[1])} · {t('对手禁用', 'Rival bans')}
          </span>
          <PairView pair={pair} />
        </div>
        <div className="row wrap">
          <span className="faint">
            {initials(s.teams[0])} · {t('我方禁用', 'Our bans')} {mine.length}/2
          </span>
          {mine.map((id, i) => (
            <button
              key={id}
              className="btn"
              disabled={i < fixed.length}
              onClick={() => fill(mine.filter((x) => x !== id))}
            >
              {name(id)} {i < fixed.length ? <LockKeyhole size={14} /> : <X size={14} />}
            </button>
          ))}
        </div>
        {mine.length !== 2 && (
          <ChooseChampion
            key={mine.length}
            candidates={candidates}
            pick={(id) => fill([...mine, id])}
            details={(id) => {
              const n = report[1].map.get(id)?.picks || 0
              return n + t(' 次选用', n === 1 ? ' pick' : ' picks')
            }}
          />
        )}
        <p className="muted">
          {t(
            '沿用实盘的先选方。已录入的我方次轮禁用保留，原分支可从方案找回。',
            'Retains the board’s pick priority and our entered bans. The original branch stays in Library.',
          )}
        </p>
        <button
          className="btn primary full"
          data-testid="play-branch"
          disabled={mine.length !== 2}
          onClick={() => restore(forkWithBans(s, pair, mine as Pair))}
        >
          <GitFork size={16} />
          {t('保存原分支，继续选人', 'Fork & continue drafting')}
        </button>
      </div>
    </Dialog>
  )
}
function Replies({ pair, run, choose }: { pair: Pair; run: Run; choose: (p: Pair) => void }) {
  const { s, t, name } = useApp(),
    g = active(s),
    { first, denials } = assumption(s)
  const [version]=useField('lab.version',0)
  const probe=simulationKey(s,pair,version)
 const [lock, chooseLock] = useField(probe+'lock',''),
    [taken, deny] = useField<string[]>(probe+'taken',[]),
    [transfer, send] = useState(false)
  const { fit, validLock, exposed, loss, survivors } = counterplay(s, pair, lock, taken)
  const status = tone(fit),
    rival = rivalBans(s)
  const sentence =
    fit.lines.length === 0
      ? t(
          '现有搭配全部失效。补练不含这两人的组合。',
          'No pair survives. Drill a pair without either champion.',
        )
      : !denials
        ? t('仅测试禁人，不考虑抢选。', 'This test stops after bans.')
        : run.secured.length === 2
          ? t('两名英雄都已锁定。', 'Both champions are secured.')
          : first === 0
            ? fit.safe
              ? t(
                  '对手先选一人。我方连选两人，至少能保住一套。',
                  'They take one. Our back-to-back picks can still finish a pair.',
                )
              : t('对手只要抢走 ', 'They can break every pair by taking ') +
                fit.kills.map(name).join(' / ') +
                t(' 中任意一名就能拆完。', '.')
            : fit.safe
              ? t(
                  '先锁下高亮英雄之一，再按对手的选择补齐。',
                  'Start with a highlighted champion. Then respond to their picks.',
                )
              : t(
                  '无论我方先拿哪一个，搭档都可能被抢完。',
                  'Every possible opener can lose all of its partners.',
                )
  const showPartner = first === 1 && fit.targets.length > 0
  const outside = rival.length === 2 && !rival.every((id) => run.universe.includes(id))
  return (
    <div className="replyBody">
      <div className="testTabs">
        <button
          className="link"
          onClick={() => choose((run.failed[0] || run.tests.find((x) => !x.safe) || run.tests[0]).pair)}
        >
          {t('最差局面', 'Worst case')}
        </button>
        {run.tests.some((x) => x.safe) && (
          <button className="link" onClick={() => choose(run.tests.find((x) => x.safe)!.pair)}>
            {t('保底示例', 'Covered case')}
          </button>
        )}
        {rival.length === 2 && (
          <button className="link" onClick={() => choose(rival as Pair)}>
            {t('当前两禁', 'Board bans')}
          </button>
        )}
      </div>
      <div className={'responseBanner ' + status}>
        <div className="row spread">
          <PairView pair={pair} />
          <b className="tag">
            {!fit.lines.length
              ? t('无解', 'Broken')
              : fit.safe
                ? t('有保底', 'Covered')
                : t('可抢断', 'Exposed')}
          </b>
        </div>
        <p>{sentence}</p>
        {outside && samePair(rival, pair) && (
          <small>{t('含清单外禁用，不计入矩阵。', 'Off-list bans do not affect the matrix counts.')}</small>
        )}
      </div>
      {showPartner && (
        <div className="decision">
          <h3>
            {t('我方第 4 选', 'Our fourth pick')}
            <small>{t('数字为可搭配人数', 'Partner counts')}</small>
          </h3>
          <div className="chips">
            {fit.targets.map((id) => (
              <button
                key={id}
                aria-pressed={validLock === id}
                className={'choice ' + (fit.locks.includes(id) ? 'good' : '')}
                onClick={() => {
                  chooseLock(id === validLock ? '' : id)
                  deny([])
                }}
              >
                <Portrait id={id} />
                {name(id)} <b>{partners(fit.lines, id).length}</b>
              </button>
            ))}
          </div>
        </div>
      )}
      {denials > 0 && exposed.length > 0 && (
        <div className="decision">
          <h3>
            {t('模拟抢选', 'Simulate denial')}
            <small>
              {loss.length} / {denials}
            </small>
          </h3>
          <div className="chips">
            {exposed.map((id) => (
              <button
                key={id}
                className="choice steal"
                aria-pressed={loss.includes(id)}
                onClick={() =>
                  deny(loss.includes(id) ? loss.filter((x) => x !== id) : [...loss, id].slice(-denials))
                }
              >
                <Portrait id={id} />
                <span>{name(id)}</span>
                {loss.includes(id) && <Ban size={14} />}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="decision">
        <h3>
          {t('剩余组合', 'Replies left')}
          <small>
            {survivors.length} / {run.live.length}
          </small>
        </h3>
        <div className="replyList">
          {survivors.map((p) => (
            <PairView key={keyOf(p)} small pair={p} />
          ))}
          {!survivors.length && <span className="noneLeft">{t('当前无可用组合', 'No listed response')}</span>}
        </div>
      </div>
      <RivalBans />
      <button
        className="btn full sendBan"
        disabled={g.actions.length < 12 || first !== g.first}
        onClick={() => send(true)}
      >
        <GitFork size={15} />
        {g.actions.length < 12
          ? t('完成前 12 手后可带入', 'Finish 12 turns to play this')
          : first !== g.first
            ? t('切回实盘先后手再带入', 'Restore board priority to play')
            : t('带入这两禁继续 BP', 'Play these bans on board')}
        <ArrowRight size={14} />
      </button>
      {transfer && <BanTransfer pair={pair} close={() => send(false)} />}
    </div>
  )
}
type Drill = Run['extra'][number]
function Impact({
  run,
  drill,
  close,
  apply,
}: {
  run: Run
  drill: Drill
  close: () => void
  apply: (p: Pair) => void
}) {
  const { s, t, name } = useApp()
  const { first, denials } = assumption(s)
  const [pick, highlight] = useState(drill.gains[0] || drill.restoredOnly[0])
  const rows = (items: Drill['gains']) => (
    <div className="gainList">
      {items.map((change) => (
        <button
          className="listBtn gainCase"
          key={keyOf(change.pair)}
          aria-pressed={pick === change}
          onClick={() => highlight(change)}
          data-gain={change.pair.join('-')}
        >
          <PairView pair={change.pair} small />
          <span className="mono">
            {change.before.lines.length} → {change.after.lines.length}
          </span>
        </button>
      ))}
    </div>
  )
  const safe = pick?.after.safe
  const strategy = !pick
    ? ''
    : !safe
      ? t('仍可被抢断，关键英雄为 ', 'Still exposed. A denial of any one of these breaks the pair: ') +
        pick.after.kills.map(name).join(' / ')
      : !denials
        ? t('只测两禁，未加入抢选。', 'Bans only. Denials are off.')
        : first === 0
          ? t(
              '任意一次抢选后，我方连选仍能组成一对。',
              'After any single denial, our back-to-back picks still complete a pair.',
            )
          : t('我方第 4 选优先锁定 ', 'Secure one of these on our fourth pick: ') +
            pick.after.locks.map(name).join(' / ')
  return (
    <Dialog title={t('补练前后', 'Drill comparison')} close={close} wide>
      <div className="stack">
        <div className="row spread wrap">
          <PairView pair={drill.line} />
          <strong className="mono">
            {t('保底', 'Covered')}　{run.safe} → {drill.safe} / {run.total}
          </strong>
        </div>
        <DrillEvidence line={drill.line} />
        {!pick ? (
          <p className="muted">
            {t('没有新增保底或恢复的局面。', 'No additional cases covered or reopened.')}
          </p>
        ) : (
          <>
            <p className="muted">
              {t(
                '选择一组对手禁用。数字是加练前后的可选组合数。',
                'Select a rival ban pair. Numbers show the options left before and after training.',
              )}
            </p>
            {!!drill.gains.length && (
              <div>
                <h3>
                  {t('新增保底', 'Newly covered')}　{drill.gains.length}
                </h3>
                {rows(drill.gains)}
              </div>
            )}
            {!!drill.restoredOnly.length && (
              <div>
                <h3>
                  {t('恢复可选，仍可抢断', 'Reopened but exposed')}　{drill.restoredOnly.length}
                </h3>
                {rows(drill.restoredOnly)}
              </div>
            )}
            <div className="gainPreview">
              <div className="row wrap">
                <b>{t('禁用', 'Bans')}</b>
                <PairView pair={pick.pair} small />
              </div>
              <p>{strategy}</p>
              <div className="row wrap">
                <b>{t('加练后', 'After')}</b>
                {pick.after.lines.map((pair) => (
                  <PairView key={keyOf(pair)} pair={pair} small />
                ))}
              </div>
              <button
                className="btn primary full"
                data-testid="drill-rehearse"
                onClick={() => apply(pick.pair)}
              >
                {t('加入并演练这组禁用', 'Add drill & test these bans')}
                <ArrowRight size={15} />
              </button>
            </div>
          </>
        )}
      </div>
    </Dialog>
  )
}
function Editor({ close }: { close: () => void }) {
  const { s, t, set, role, report, name, save, toast } = useApp()
  const [list, edit] = useState<Playbook>(structuredClone(s.book))
  const [first, pick] = useState('')
  const [builder, start] = useState(false)
  const [filter, setRole] = useState<Duo<Role>>(list.roles)
  const samples = useMemo(() => sampleDrills(s, report[0], filter), [s, report, filter])
  const remaining = openRoles(s)
  function replace(b: Playbook) {
    edit(b)
    pick('')
    start(false)
    setRole(b.roles)
  }
  function remove(i: number) {
    edit({
      ...list,
      pairs: list.pairs.filter((_, j) => j !== i),
      enabled: list.enabled.filter((_, j) => j !== i),
    })
  }
  function select(id: string) {
    if (!first) {
      pick(id)
      return
    }
    edit({ ...list, pairs: [...list.pairs, [first, id]], enabled: [...list.enabled, true] })
    start(false)
    pick('')
  }
  const selRole = first ? list.roles[1] : list.roles[0]
  return (
    <Dialog title={t('编辑训练清单', 'Edit playbook')} wide close={close}>
      <div className="stack">
        <p className="muted">
          {t(
            '两列对应两个位置。一组只记一次，换位不重复计数。关掉的组合仍确定压力测试的英雄范围。',
            'One pair per line, ordered by role. Reversing a pair does not count twice. Disabled lines keep champions in the test pool.',
          )}
        </p>
        <div className="sampleMaker">
          <div className="row wrap">
            {filter.map((r, i) => (
              <Select
                key={i}
                label={t('位置', 'Role') + ' ' + (i + 1)}
                value={r}
                items={ROLES.map((x) => [x, role(x)])}
                onChange={(v) => {
                  const order = filter.slice() as Duo<Role>
                  const value = v as Role
                  if (order[1 - i] === value) order[1 - i] = order[i]
                  order[i] = value
                  setRole(order)
                }}
              />
            ))}
            <button className="btn" onClick={() => setRole(remaining)}>
              <ArrowRightLeft size={14} />
              {t('匹配空位', 'Open roles')}
            </button>
            <button
              className="btn mint"
              disabled={!samples.book.pairs.length}
              onClick={() => replace(samples.book)}
            >
              {t('生成并替换', 'Generate & replace')}
            </button>
          </div>
          <p className="hint">
            {t(
              '按两个位置的历史使用次数和搭配生成，取前三组启用。样本不足时使用位置标签。生成仅替换下方草稿。',
              'Uses earlier role and pair counts, then role tags when data runs out. Replaces the draft below and enables the first three.',
            )}
          </p>
        </div>
        <div className="row spread">
          <h3>
            {list.roles.map(role).join(' + ')}　{list.pairs.length}/16
          </h3>
          <button className="link" onClick={() => replace(example())}>
            <RotateCcw size={13} />
            {t('载入中野示例', 'Jungle–mid example')}
          </button>
        </div>
        {list.pairs.map((pair, i) => (
          <div className="row editRow" key={keyOf(pair)}>
            <button
              className="choice"
              aria-pressed={list.enabled[i]}
              onClick={() => edit({ ...list, enabled: list.enabled.map((x, j) => (i === j ? !x : x)) })}
            >
              {list.enabled[i] ? <Check size={13} /> : <Minus size={13} />}
              {list.enabled[i] ? t('启用', 'Active') : t('备选', 'Extra')}
            </button>
            <PairView pair={pair} small />
            <button
              className="icon pushRight"
              title={t('交换位置', 'Swap positions')}
              aria-label={t('交换位置', 'Swap positions')}
              onClick={() => edit({ ...list, pairs: list.pairs.map((x, j) => (j === i ? [x[1], x[0]] : x)) })}
            >
              <ArrowRightLeft size={14} />
            </button>
            <button className="icon" aria-label={t('移除', 'Remove')} onClick={() => remove(i)}>
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        {builder ? (
          <>
            <div className="row">
              <b>
                {first ? name(first) + ' + ' : ''}
                {t('选择', 'Choose ') + role(selRole)}
              </b>
              <button className="link" onClick={() => (first ? pick('') : start(false))}>
                {t('返回', 'Back')}
              </button>
            </div>
            <ChooseChampion
              key={first}
              candidates={catalogFor(s.patch).filter(
                (x) => x !== first && (!first || !list.pairs.some((p) => samePair(p, [first, x]))),
              )}
              defaultRole={selRole}
              pick={select}
              details={(id) => fitCount(report[0], id, selRole) + t(' 次选用', ' picks')}
            />
          </>
        ) : (
          <button className="btn" disabled={list.pairs.length >= 16} onClick={() => start(true)}>
            <Plus size={16} />
            {t('手动添加一组', 'Add a custom pair')}
          </button>
        )}
        <button
          className="btn primary full"
          disabled={!list.pairs.length || builder}
          onClick={() => {
            save(s.title + ' · ' + t('更改清单前', 'Before playbook edit'))
            set({ ...s,autoBook:false, book: list })
            close()
            toast(t('清单已更新，旧版本已保留', 'Playbook updated. Previous version saved.'))
          }}
        >
          {t('应用清单', 'Apply playbook')}
          <Check size={15} />
        </button>
      </div>
    </Dialog>
  )
}
function Method({ close }: { close: () => void }) {
  const { t,s } = useApp()
  const {first,denials}=assumption(s)
  const run=rehearse(s,first,denials)
  const past=priorBans(s,run.universe)
  return (
    <Dialog title={t('如何阅读这次试算', 'Reading the pressure test')} close={close}>
      <div className="stack guide">
        <h3>{t('同一批禁法比较每套训练', 'One common set of bans')}</h3>
        <p>
          {t(
            '固定前 12 手、前几局的全局锁定与已输入的我方二轮禁人。把清单里启用和未启用的所有可禁英雄放在一起，穷举不重复的两禁。后续实盘抢选只在下方的变化记录中体现。',
            'Freeze the first 12 turns, prior Fearless locks and our entered second bans. Enumerate unordered pairs of bannable champions across active and extra lines. Later board picks appear in the trace below.',
          )}
        </p>
        {!!past.total&&<div className="infoBox">
  <h3>{initials(s.teams[1])} · {t('此前的二轮禁用','Previous second-round bans')}</h3>
  <p>{t('此前 '+past.total+' 场里，有 '+past.count[2]+' 场禁了这批英雄中的两人，'+past.count[1]+' 场只禁了一人。','Across '+past.total+' previous games, '+initials(s.teams[1])+' banned both champions from this pool '+past.count[2]+' times. They banned exactly one in '+past.count[1]+' games.')}</p>
  <small>{t('未按当时是否可禁筛选。训练清单是人为设定，不能推断禁人概率。','Counts include games in which these champions were unavailable. The practice list is a coaching choice.')}</small>
  </div>}
 <h3>{t('保底具体意味着什么', 'What “covered” means')}</h3>
        <p>
          {t(
            '我方先选时，最后四手为对、我、我、对。对手只有一手能抢断，取走任意一人后都能成对才算保底。若我方后选，我们先拿一个支点，搭档数量必须大于对手可抢的人数。',
            'When we pick first, the rival has one pick before our double turn. Every allowed denial must leave a pair. When we pick second, secure one endpoint with more partners than the number of denials.',
          )}
        </p>
        <p>
          {t(
            '已在指定位置拿到的人不会被再抢。抢选按最坏情况处理，包括对手可能不擅长的英雄。假定其他位置可以补齐，不评估阵容强度。',
            'An already secured champion cannot be stolen. Denials are adversarial, regardless of rival proficiency. We assume other positions can be filled. Composition strength is outside this test.',
          )}
        </p>
        <div className="infoBox">
          {t(
            '每种禁法只记一次，没有权重。分数表示可抵御多少种情况，与禁用概率及获胜概率无关。',
            'Each ban pair counts once. Coverage measures resistance to scenarios. It estimates neither ban frequency nor win chance.',
          )}
        </div>
      </div>
    </Dialog>
  )
}
function HistoryTrace() {
  const { s, t, name, fork } = useApp()
  const tr = trace(s),
    num = s.book.enabled.filter(Boolean).length
  return (
    <section className="panel block">
      <div className="sectionHead">
        <h2>
          <History size={18} />
          {t('实盘组合变化', 'Board trace')}
        </h2>
        <span className="muted">{t('点击回到该手前', 'Click to fork before a turn')}</span>
      </div>
      <div className="traceList">
        <div className="traceTag">
          <LockKeyhole size={15} />
          <span>{t('进入本局', 'Entering game')}</span>
          <b>
            {tr.before.length} / {num}
          </b>
        </div>
        {tr.rows.map((r) => (
          <button
            className="traceTag"
            key={r.index}
            title={r.lost.map((p) => p.map(name).join(' + ')).join(' / ')}
            onClick={() => fork(slot(s), r.index)}
          >
            <span className="mono">#{r.index + 1}</span>
            <Portrait id={r.id} />
            <span>{name(r.id)}</span>
            <b>
              {r.was} → {r.remain}
            </b>
            <GitFork size={13} />
          </button>
        ))}
        {!tr.rows.length && (
          <span className="muted">
            {t('目前没有改变组合的选禁。', 'No turn has changed the available pairs.')}
          </span>
        )}
      </div>
    </section>
  )
}
export function Lab() {
  const { s, t, role, set, toast, name, save, report,go } = useApp(),
    g = active(s)
  const [detail, explain] = useState<Drill>()
  const { first, denials } = assumption(s)
  const run = useMemo(() => rehearse(s, first, denials), [s, first, denials])
  const [selected, select] = useField<Pair|undefined>('lab.bans'+openingKey(s),undefined),
    [edit, editor] = useState(false),
    [how, method] = useState(false)
  const [version, reset] = useField('lab.version',0)
  const rival = rivalBans(s)
  const chosen =
    selected && (run.tests.some((x) => samePair(x.pair, selected)) || samePair(selected, rival))
      ? selected
      : rival.length === 2
        ? (rival as Pair)
        : (run.failed[0] || run.tests.find((x) => !x.safe) || run.tests[0])?.pair
  const drills = practiceChoices(s, report[0], run.extra),
    best = drills[0]
  const matchesRoles = s.book.roles.every((r) => openRoles(s).includes(r))
  function toggle(i: number, pair = chosen) {
    if (pair) select(pair)
    const enabled = s.book.enabled.map((v, j) => (i === j ? !v : v))
    set({ ...s,autoBook:false, book: { ...s.book, enabled } })
    toast(
      (enabled[i] ? t('已加入 · ', 'Added · ') : t('已暂停 · ', 'Paused · ')) +
        s.book.pairs[i].map(name).join(' + '),
    )
  }
  return (
    <div className="labPage pageStack">
      <div className="pageTitle">
        <div>
          <h1>
            Last Two <span className="subHeading">{s.book.roles.map(role).join(' + ')}</span>
            <button className="tiny" onClick={() => method(true)} aria-label={t('计算方法', 'Method')}>
              <CircleHelp size={17} />
            </button>
          </h1>
          <p className="muted">
            {g.actions.length < 12
              ? t('第一轮未结束 · 暂按当前局面', 'Opening in progress')
              : t('第 12 手局面 · 保留我方二轮禁用', 'After the first six picks. Your second-round bans stay in place.')}
          </p>
        </div>
        <div className="labControls">{canGuide(s)&&<button className="btn" onClick={()=>go('practice')}>{t('示例推演','Guided example')}</button>}
          <div className="control">
            <span>{t('我方顺序', 'Pick order')}</span>
            <TeamToggle
              value={first}
              update={(v) =>
                set({ ...s, study: { first: v, denials: v === 0 && denials > 1 ? 1 : denials } })
              }
              labels={[t('先选', 'First'), t('后选', 'Second')]}
            />
          </div>
          <div className="control">
            <span>{t('对手抢选', 'Picks they can take')}</span>
            <div className="seg">
              {([0, 1, 2] as const).map((v) => (
                <button
                  key={v}
                  disabled={first === 0 && v === 2}
                  aria-pressed={denials === v}
                  onClick={() => set({ ...s, study: { first, denials: v } })}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
      {(first !== g.first || (!matchesRoles && g.actions.length >= 12)) && (
        <div className="warn row wrap">
          {first !== g.first && (
            <button className="link" onClick={() => set({ ...s, study: undefined })}>
              <RotateCcw size={14} />
              {t('假设先后手已变化，恢复实盘', 'Hypothetical priority · restore board')}
            </button>
          )}
          {!matchesRoles && g.actions.length >= 12 && (
            <button className="link" onClick={() => editor(true)}>
              {t('实盘空位为 ', 'Open roles are ') + openRoles(s).map(role).join(' + ')} ·{' '}
              {t('调整清单', 'Adapt playbook')}
            </button>
          )}
        </div>
      )}
      <div className="panel coverage">
        <Metric label={t('两禁后可用', 'Open after bans')} value={run.open} total={run.total} />
        <Metric label={t('抢选后保底', 'Safe after picks')} value={run.safe} total={run.total} cls="safe" />
        <Metric
          label={t('两禁无解', 'No pair left')}
          value={run.failed.length}
          total={run.total}
          cls="broken"
        />
        <div className="quickWin">
          <span className="kicker">
            <Zap size={14} />
            {s.requireExperience ? t('有位置记录的补练', 'With role history') : t('优先补练', 'Try next')}
          </span>
          {best && run.total ? (
            <div className="row spread">
              <button
                className="gainButton"
                data-testid="drill-cases"
                aria-label={t('查看补练新增的禁法', 'Inspect drill coverage')}
                title={t('查看补练前后', 'Compare covered cases')}
                onClick={() => explain(best)}
              >
                <PairView pair={best.line} small />
                <ChevronRight size={14} />
              </button>
              <button
                className="addDrill"
                data-testid="add-best"
                aria-label={t('加入推荐组合', 'Add recommended pair')}
                title={t('加入训练', 'Add drill')}
                onClick={() => toggle(best.i)}
              >
                +{best.delta}
                <Plus size={13} />
              </button>
            </div>
          ) : (
            <button className="link" onClick={() => editor(true)}>
              {t('编辑清单', 'Edit playbook')} <ChevronRight size={14} />
            </button>
          )}
        </div>
      </div>
      <div className="labGrid">
        <section className="panel block">
          <div className="sectionHead">
            <h2>
              <Target size={18} />
              {t('两禁矩阵', 'Ban matrix')}
            </h2>
            <span className="muted">
              {run.universe.length} {t('名英雄', 'champions')} · {run.total} {t('种禁法', 'cases')}
            </span>
          </div>
          {run.total ? (
            <Heatmap run={run} value={chosen} choose={select} />
          ) : (
            <div className="empty">
              {t(
                '清单里可禁的英雄不足两人，请更换搭配。',
                'Fewer than two bannable champions. Revise the roster.',
              )}
              <button className="btn" onClick={() => editor(true)}>
                {t('编辑清单', 'Edit playbook')}
              </button>
            </div>
          )}
        </section>
        <section className="panel block">
          <div className="sectionHead">
            <h2>
              <ShieldCheck size={18} />
              {t('应对顺序', 'Response')}
            </h2>
            <button
              className="tiny"
              onClick={() => {
                reset((x) => x + 1)
                select(undefined)
              }}
            >
              <RotateCcw size={14} />
              {t('复位', 'Reset')}
            </button>
          </div>
          {chosen && run.total ? (
            <Replies
              pair={chosen}
              key={keyOf(chosen) + first + denials + version}
              run={run}
              choose={select}
            />
          ) : (
            <div className="empty">{t('从左侧选择一种禁法。', 'Choose a ban pair.')}</div>
          )}
        </section>
      </div>
      <div className="labGrid lowerLab">
        <section className="panel block">
          <div className="sectionHead">
            <h2>
              <BookOpen size={18} />
              {s.autoBook?t('按当前选人生成','Suggested pairs'):t('启用的预案', 'Active playbook')}
            </h2>
            <button className="btn small" onClick={() => editor(true)}>
              {t('编辑清单', 'Edit pairs')}
            </button>
          </div>
          {s.book.pairs.map((line, i) =>
            !s.book.enabled[i] ? null : (
              <div className="lineItem" key={i}>
                <div className="pairEvidence">
                  <PairView pair={line} small />
                  <DrillEvidence line={line} />
                </div>
                <small className={run.live.includes(line) ? 'safe' : 'amber'}>
                  {run.live.includes(line) ? t('可用', 'In pool') : t('已受限', 'Blocked')}
                </small>
                <button
                  className="icon"
                  title={t('暂停', 'Pause')}
                  aria-label={t('暂停', 'Pause') + ' ' + line.map(name).join('+')}
                  onClick={() => toggle(i)}
                >
                  <Minus size={15} />
                </button>
              </div>
            ),
          )}
          {run.secured.length > 0 && (
            <p className="hint">
              {t('已锁', 'Secured')} · {run.secured.map(name).join(' / ')}
            </p>
          )}
          <p className="hint">
            {t(
              '同位置出场和同局搭配次数。清单为训练假设。',
              'Games played in these roles and together. Edit a pair to keep this list.',
            )}
          </p>
        </section>
        <section className="panel block">
          <div className="sectionHead wrap">
            <h2>
              <Zap size={18} />
              {t('补练收益', 'Drill impact')}
            </h2>
            <button
              className="showUsed"
              data-testid="experienced"
              aria-pressed={!!s.requireExperience}
              title={t(
                '仅筛补练建议。队伍在两个指定位置都用过对应英雄，可以在不同局。',
                'Filter extra drills by prior team picks in both roles. The two appearances may be in separate games.',
              )}
              onClick={() => set({ ...s, requireExperience: !s.requireExperience })}
            >
              <span className="tick">{s.requireExperience && <Check size={11} />}</span>
              {t('两人均有位置记录', 'Both roles seen')}
            </button>
          </div>
          {drills.map((x) => (
            <div className="lineItem" key={x.i}>
              <div className="pairEvidence">
                <PairView pair={x.line} small />
                <DrillEvidence line={x.line} />
              </div>
              <button
                className="gainButton mono"
                aria-label={t('查看补练收益', 'Compare drill') + ' ' + x.line.map(name).join(' + ')}
                onClick={() => explain(x)}
              >
                {run.safe} → {x.safe}
                <ChevronRight size={14} />
              </button>
              <button
                className="addDrill"
                aria-label={t('加入', 'Add') + ' ' + x.line.map(name).join('+')}
                onClick={() => toggle(x.i)}
              >
                +{x.delta}
                <Plus size={13} />
              </button>
            </div>
          ))}
          {!drills.length && (
            <div className="hint">
              {s.requireExperience && run.extra.length
                ? t('备选中没有两个位置都上过场的组合。', 'No candidate has prior appearances in both roles.')
                : t('暂无备选组合。', 'No other pairs available.')}
            </div>
          )}
          <p className="hint">
            {s.requireExperience
              ? t(
                  '队伍在两个指定位置均有记录，可不同局。已启用组合和禁法不变。',
                  'Both champions appeared in role, possibly in separate games. Active lines and ban pool stay fixed.',
                )
              : t(
                  '按新增保底数排序。点开数字查看每种禁法。',
                  'Ranked by additional cases covered. Select a count to see the bans.',
                )}
          </p>
        </section>
      </div>
      <HistoryTrace />
      {edit && <Editor close={() => editor(false)} />}
      {how && <Method close={() => method(false)} />}
      {detail && (
        <Impact
          drill={detail}
          run={run}
          close={() => explain(undefined)}
          apply={(pair) => {
            save(s.title + ' · ' + t('补练前', 'Before drill'))
            toggle(detail.i, pair)
            explain(undefined)
            requestAnimationFrame(() => {
              const target = document.querySelector<HTMLElement>('.labGrid .heatCell[aria-pressed="true"]')
              target?.focus({ preventScroll: true })
              target?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
              if (window.innerWidth > 960) window.scrollTo({ top: 0, behavior: 'instant' })
              else document.querySelector('.responseBanner')?.scrollIntoView({ block: 'center' })
            })
          }}
        />
      )}
    </div>
  )
}
