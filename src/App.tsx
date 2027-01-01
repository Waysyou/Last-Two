import { useState, useMemo, useRef, useEffect, useCallback, type ReactNode, type ChangeEvent } from 'react'
import {
  ChartNoAxesCombined,
  ChevronDown,
  CircleHelp,
  FileText,
  FolderOpen,
  History,
  Info,
  Layers3,
  ListFilter,
  Plus,
  RotateCcw,
  Save,
  Upload,
  Download,
  Swords,
  Target,
  X,
  ArrowRight,
} from 'lucide-react'
import { createRoot } from 'react-dom/client'
import {
  BOTH,
  byId,
  demo,
  resolveTeam,
  initials,
  matches,
  metadata,
  modeLabel,
  names,
  opposite,
  regions,
  games,
  type Role,
  type Team,
  type Match,
  type Duo,
} from './data'
import {
  active,
  advance,
  branch,
  closeGame,
  create,
  emptyGame,
  finished,
  loadTape,
  score,
  sameTape,
  slot,
  type Series,
} from './draft'
import { poolCounts } from './evidence'
import { validate, encode, decode } from './validate'
import {
  Brand,
  Context,
  Dialog,
  Select,
  SearchBox,
  TurnOptions,
  download,
  useApp,
  type Ctx,
  type Modal,
  type Page,
  type Language,
} from './ui'
import {canGuide,Practice} from './Practice'
import {Sources} from './Outcome'
import {publicPatch} from './matchups'
import {Matchups} from './LaneView'
import {ViewMemory} from './ui'
import { Board } from './Board'
import { startReplay,refreshBook } from './pressure'
import { Lab } from './Lab'
import { Planner } from './SeriesView'
import { Scout, ChampionReport } from './Scout'
import { Brief } from './Brief'

const STORE = 'lasttwo:1'
type Save = { label: string; when: string; data: Series }
const quickDemo = () => loadTape(demo, 'Cloud9', 12)
function initial() {
  const def = {
    s: quickDemo(),
    saved: [] as Save[],
    lang: 'en' as Language,
    page:'practice' as Page,
    unavailable: false,
  }
  try {
    const str = localStorage.getItem(STORE)
    if (!str) return def
    const x = JSON.parse(str)
    const saved = (x.saved as Save[]).slice(0, 24).map((v) => ({ ...v, data: validate(v.data) }))
    return {
      s: validate(x.s),
      saved,
      lang: x.v===2&&x.lang === 'zh' ? ('zh' as const) : ('en' as const),
      page: (x.v===2 && ['practice','draft','lab','series','scout','matchups','brief'].includes(x.page) ? x.page : 'practice') as Page,
      unavailable: false,
    }
  } catch {
    return { ...def, unavailable: true }
  }
}
const nav = [
  ['draft', Swords, '选禁台', 'Draft'],
  ['lab', Target, 'Last Two', 'Last Two'],
  ['series', Layers3, '跨局规划', 'Series'],
  ['scout', ChartNoAxesCombined, '战队侦察', 'Scout'],
  ['brief', FileText, '战术卡', 'Brief'],
] as const
function App() {
  const init = useMemo(initial, [])
  const [s, updateSeries] = useState(()=>refreshBook(init.s)),
    [saved, shelf] = useState(init.saved)
  const [writeFail, failed] = useState(init.unavailable)
  const hint = new URLSearchParams(location.search).get('lang')
  const [lang, language] = useState<Language>(hint === 'zh' || hint === 'en' ? hint : init.lang)
  const [page, show] = useState<Page>(init.page==='practice'&&canGuide(init.s)?'practice':init.page==='practice'?'draft':init.page),
    [modal, open] = useState<Modal>(null)
  const effectivePage: Page = page === 'practice' && !canGuide(s) ? 'draft' : page
  const [note, notify] = useState(''),
    [look, see] = useState(''),
    [epoch, reset] = useState(0)
  const memory=useMemo(()=>new Map<string,unknown>(),[epoch])
  const file = useRef<HTMLInputElement>(null),
    timer = useRef(0)
  const t = useCallback((zh: string, en: string) => (lang === 'zh' ? zh : en), [lang])
  const name = (id: string) => byId[id]?.[lang] || id
  const role = (r: Role) =>
    ({
      top: t('上路', 'Top'),
      jng: t('打野', 'Jungle'),
      mid: t('中路', 'Mid'),
      bot: t('下路', 'Bot'),
      sup: t('辅助', 'Support'),
    })[r]
  const report = useMemo(() => BOTH.map((i) => poolCounts(s, i)), [s.teams, s.cutoff])
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
    document.title = t('Last Two · 全局 BP 战术室', 'Last Two · Fearless Draft Room')
  }, [lang, t])
  useEffect(() => {
    if (page === 'practice' && !canGuide(s)) {
      show('draft')
      notify(t('当前对局已变化，已切换到完整选禁台', 'Switched from featured demo to Draft board'))
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => notify(''), 3300)
    }
  }, [page, s, t])
  useEffect(() => {
    if (init.unavailable) return
    try {
      localStorage.setItem(STORE, JSON.stringify({ v:2,s,saved, lang, page: effectivePage }))
      failed(false)
    } catch {
      failed(true)
    }
  }, [s, saved, lang, effectivePage, init])
  function set(next:Series){
    updateSeries(next.games===s.games?next:refreshBook(next))
  }
  function toast(str: string) {
    window.clearTimeout(timer.current)
    notify(str)
    timer.current = window.setTimeout(() => notify(''), 3300)
  }
  function go(dest: Page) {
    open(null)
    show(dest)
    window.scrollTo(0, 0)
  }
  function save(label: string, data = s) {
    shelf((old) =>
      [{ label, when: new Date().toISOString(), data }, ...old.filter((x) => x.data !== data)].slice(0, 24),
    )
  }
  function restore(next: Series, msg?: string) {
    save(s.title + ' · G' + s.games.length + ' / ' + active(s).actions.length)
    set(next)
    go('draft')
    reset((v) => v + 1)
    toast(msg || t('原分支已存入方案库', 'Previous branch saved'))
  }
  function replay(m: Match, side: string, at: number) {
    const next = startReplay(m, side, at)
    restore(
      next,
      m === demo && side === 'Cloud9'
        ? undefined
        : t('生成训练示例 · ', 'Practice examples · ') + next.book.roles.map(role).join(' + '),
    )
  }
  function fork(index: number, at: number) {
    const forked = branch(s, index, at)
    restore({
      ...forked,
      title: s.title.replace(/ · G\d+↳\d+$/, '').slice(0, 150) + ' · G' + (index + 1) + '↳' + at,
    })
  }
  function watch(id: string) {
    set({ ...s, watches: s.watches.includes(id) ? s.watches.filter((c) => c !== id) : [...s.watches, id] })
  }
  async function importFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      if (f.size > 200000) throw Error('file')
      const obj = decode(await f.text())
      restore(obj, t('已导入并验证方案', 'Plan imported and checked'))
    } catch {
      toast(
        t(
          '文件格式、英雄冲突或局次校验失败。保留当前工作区。',
          'Invalid file or draft conflict. Current workspace kept.',
        ),
      )
      open(null)
    }
  }
  const ctx: Ctx = {
    s,
    set,
    lang,
    t,
    name,
    role,
    go,
    report,
    open,
    toast,
    save,
    restore,
    replay,
    fork,
    watch,
    inspect: (id) => {
      see(id)
      open('pick')
    },
    importSeries: () => file.current?.click(),
  }
  return (
    <ViewMemory.Provider value={memory}><Context.Provider value={ctx}>
      <header className="appHeader no-print">
        <div className="shell bar">
          <button className="brandButton" onClick={() => go(canGuide(s)?'practice':'draft')} aria-label="Last Two">
            <Brand />
          </button>
          <nav className="nav">
            {nav.map(([slug, Icon, zh, en]) => (
              <button
                key={slug}
                data-page={slug}
                aria-current={effectivePage === slug||effectivePage==='practice'&&slug==='lab'||effectivePage==='matchups'&&slug==='scout' ? 'page' : undefined}
                onClick={() => go(slug)}
              >
                <Icon size={17} />
                {t(zh, en)}
              </button>
            ))}
          </nav>
          <div className="headTools">
            <button
              className="icon help"
              title={t('使用说明', 'How to use')}
              aria-label={t('帮助', 'Help')}
              onClick={() => open('help')}
            >
              <CircleHelp size={18} />
            </button>
            <button
              className="language"
              aria-label={t('Switch to English', '切换到中文')}
              onClick={() => language(lang === 'en' ? 'zh' : 'en')}
            >
              {t('EN', '中文')}
            </button>
            <button
              className="btn"
              aria-label={t('方案库', 'Library')}
              title={t('方案库', 'Library')}
              onClick={() => open('library')}
            >
              <FolderOpen size={16} />
              <span>{t('方案库', 'Library')}</span>
            </button>
            <button className="btn primary" data-testid="new" onClick={() => open('new')}>
              <Plus size={16} />
              {t('新建系列赛', 'New series')}
            </button>
          </div>
        </div>
      </header>
      <main className="shell">
        {writeFail && (
          <div role="alert" className="warn">
            {t('无法自动保存，请导出方案备份。', 'Autosave unavailable. Export a backup in Library.')}
          </div>
        )}
        {effectivePage!=='practice'&&<MatchStrip />}
         {(effectivePage==='scout'||effectivePage==='matchups')&&<div className="row scoutTabs">
          <div className="seg"><button aria-pressed={effectivePage==='scout'} onClick={()=>go('scout')}>{t('队伍','Teams')}</button>
          <button data-testid="matchups" aria-pressed={effectivePage==='matchups'} onClick={()=>go('matchups')}>{t('英雄对位','Matchups')}</button></div>
         </div>}
        <div key={epoch}>
          {effectivePage==='practice'?<Practice/>:effectivePage==='matchups'?<Matchups/>:effectivePage === 'draft' ? (
            <Board />
          ) : page === 'lab' ? (
            <Lab />
          ) : page === 'series' ? (
            <Planner />
          ) : page === 'scout' ? (
            <Scout />
          ) : (
            <Brief />
          )}
        </div>
      </main>
      <footer className="shell footer no-print">
        <div>
          <span>LAST TWO &nbsp;/&nbsp; 2.0</span>
          <span className="sep" />{' '}
          <button onClick={() => open('rules')}>
            <Info size={14} />
            {t('数据、方法与声明', 'Data, method & credits')}
          </button>
        </div>
        <span>
          {writeFail ? t('仅本次会话', 'Session only') : t('保存在本机', 'Saved locally')} · ChainCC 2026 ·
          Data Dragon {metadata.catalogue}
        </span>
      </footer>
      <div className="shell legal no-print">
        <Attribution />
      </div>
      <input type="file" hidden ref={file} onChange={importFile} accept=".json,application/json" />
      {modal === 'library' && <Library saved={saved} update={shelf} />}
      {modal === 'new' && <NewSeries />}
      {modal === 'archives' && <Archive />}
      {modal === 'result' && <Results />}
      {modal === 'settings' && <Settings />}
      {modal === 'pick' && <ChampionReport id={look} />}
      {modal === 'rules' && <Rules />}
      {modal === 'help' && <Help />}
      {note && (
        <div className="toast" role="status" onClick={() => notify('')}>
          {note}
        </div>
      )}
    </Context.Provider></ViewMemory.Provider>
  )
}
function MatchStrip() {
  const { s, open, t, fork } = useApp(),
    g = active(s),
    m = g.ref ? matches.get(g.ref) : undefined
  const [a, b] = score(s),
    replay = m && sameTape(s)
  return (
    <div className="strip no-print">
      <div className="stripTitle">
        <button
          className="openTape"
          title={t('载入职业比赛', 'Load a pro game')}
          data-testid="archive"
          onClick={() => open('archives')}
        >
          <History size={15} />
          <span>
            {m
              ? modeLabel(m.region) +
                ' ' +
                (m.split || m.date.slice(0, 4)) +
                (m.playoffs ? t(' 季后赛', ' Playoffs') : '')
              : t('比赛库', 'Pro replays')}
          </span>
          <ChevronDown size={14} />
        </button>
        <span className="matchLabel">
          {initials(s.teams[0])}
          <b>
            {a} – {b}
          </b>
          {initials(s.teams[1])}
        </span>
        <span className="typeBadge">
          {m ? (replay ? t('复盘', 'Replay') : t('分支', 'Branch')) : t('自定义', 'Custom')}
        </span>
      </div>
      <div className="gamebar">
        <span className="mono">BO{s.format}</span>
        {Array.from({ length: s.format }, (_, i) => {
          const d = s.games[i]
          return (
            <button
              key={i}
              title={d && d.result !== null ? s.teams[d.result] : t('局次', 'Game') + ' ' + (i + 1)}
              aria-pressed={slot(s) === i}
              disabled={!d}
              onClick={() => (slot(s) === i ? open('settings') : fork(i, 12))}
            >
              G{i + 1}
              {d && d.result !== null && <i className={'res t' + d.result}>{d.result === 0 ? 'W' : 'L'}</i>}
            </button>
          )
        })}
      </div>
      <div className="stripR">
        <span className="mono" title={'Data Dragon '+s.patch}>{t('版本 ','Patch ')+publicPatch(s.patch)}</span>
        <button className="under" onClick={() => open('settings')}>
          <ListFilter size={15} />
          {t('本局设置', 'Game setup')}
        </button>
      </div>
    </div>
  )
}
function Form({
  title,
  children,
  submit,
  label,
  disabled = false,
}: {
  title: string
  children: ReactNode
  submit: () => void
  label: string
  disabled?: boolean
}) {
  const { open } = useApp()
  return (
    <Dialog title={title} close={() => open(null)}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          if (!disabled) submit()
        }}
      >
        {children}
        <button className="btn primary full" disabled={disabled}>
          {label}
          <ArrowRight size={16} />
        </button>
      </form>
    </Dialog>
  )
}
function NewSeries() {
  const { s, open, restore, t } = useApp()
  const [a, left] = useState(s.teams[0]),
    [b, right] = useState(s.teams[1]),
    [cap, format] = useState<3 | 5>(5)
  const [blue, side] = useState<Team>(0),
    [first, priority] = useState<Team>(0),
    [patch, version] = useState('16.24')
  const labels: Duo<string> = [resolveTeam(a) || 'A', resolveTeam(b) || 'B']
  const wrong = !a.trim() || !b.trim() || labels[0].toLowerCase() === labels[1].toLowerCase()
  return (
    <Form
      title={t('新建系列赛', 'New series')}
      submit={() => restore({...create(labels, cap, first, blue, patch),autoBook:true})}
      label={t('开始第 1 局', 'Start Game 1')}
      disabled={wrong}
    >
      <div className="twoFields">
        {[a, b].map((n, i) => (
          <label key={i} className="field">
            {i ? t('对手', 'Opponent') : t('我方', 'Our team')}
            <input
              list="teams"
              value={n}
              maxLength={60}
              onFocus={(e) => e.target.select()}
              onChange={(e) => (i ? right : left)(e.target.value)}
            />
          </label>
        ))}
      </div>
      <datalist id="teams">
        {names.map((x) => (
          <option key={x} value={x}>
            {initials(x)}
          </option>
        ))}
      </datalist>
      <p className={wrong ? 'danger' : 'muted'}>
        {wrong
          ? t('请填写不同队名。', 'Enter two distinct teams.')
          : t(
              '输入 C9、FLY 等队名简称可关联比赛库。',
              'Use a team code like C9 or FLY to link match history.',
            )}
      </p>
      <div className="twoFields">
        <div className="field">
          <label>{t('赛制', 'Format')}</label>
          <div className="seg">
            {([3, 5] as const).map((x) => (
              <button type="button" key={x} aria-pressed={cap === x} onClick={() => format(x)}>
                BO{x}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label>{t('英雄目录', 'Roster patch')}</label>
          <Select
            label={t('英雄目录', 'Roster')}
            value={patch}
            onChange={version}
            items={['16.24', '16.10'].map((x) => [x, t('版本 ','Patch ')+publicPatch(x)])}
          />
        </div>
      </div>
      <TurnOptions first={first} blue={blue} onFirst={priority} onBlue={side} labels={labels} />
      <div className="infoBox">
        {t(
          '全局 BP · 双方已选英雄跨局锁定，普通禁用仅本局生效。选边与先选相互独立。',
          'Hard Fearless · Picks lock for both teams. Bans reset each game. Side and pick priority are independent.',
        )}
      </div>
      <button className="under" type="button" onClick={() => open('archives')}>
        <History size={15} />
        {t('或者从真实比赛开始', 'Or load a recorded match')}
      </button>
    </Form>
  )
}
function Settings() {
  const { s, t, restore } = useApp(),
    g = active(s)
  const [blue, side] = useState(g.blue),
    [first, order] = useState(g.first)
  return (
    <Form
      title={t('第', 'Game ') + s.games.length + t(' 局设置', ' setup')}
      label={g.actions.length ? t('保存旧分支并重新开局', 'Save branch & restart game') : t('应用', 'Apply')}
      submit={() => {
        const d = { ...emptyGame(first, blue), ref: g.ref }
        restore({ ...s, study: undefined, games: [...s.games.slice(0, -1), d] })
      }}
    >
      <TurnOptions first={first} blue={blue} onFirst={order} onBlue={side} />
      <p className="muted">
        {t(
          '之前的赛果和跨局安排保留，原分支存入方案库。',
          'A restart retains earlier games, plans and pairs. Restore the previous branch from Library.',
        )}
      </p>
    </Form>
  )
}
function Results() {
  const { s, t, set, open, go } = useApp(),
    g = active(s)
  const [first, order] = useState<Team>(opposite(g.first)),
    [blue, side] = useState<Team>(opposite(g.blue))
  const [winner, pick] = useState<Team | null>(null)
  const next = winner === null ? s : closeGame(s, winner)
  const done = finished(next)
  return (
    <Form
      title={t('记录本局胜者', 'Record a result')}
      disabled={winner === null}
      label={done ? t('结束系列赛', 'Finish series') : t('进入下一局', 'Start next game')}
      submit={() => {
        set(done ? next : advance(next, first, blue))
        open(null)
        go(done ? 'brief' : 'draft')
      }}
    >
      <p className="muted">{t('选择本局胜方。', 'Who won this game?')}</p>
      <div className="seg">
        {BOTH.map((team) => (
          <button key={team} type="button" aria-pressed={winner === team} onClick={() => pick(team)}>
            {s.teams[team]}
          </button>
        ))}
      </div>
      <div className="infoBox">
        {score(next).join(' – ')}　
        {done
          ? t('系列赛结束', 'Series decided')
          : t('下一局将锁定本局双方选出的 10 名英雄。', 'All ten picks will be locked next game.')}
      </div>
      {!done && <TurnOptions first={first} blue={blue} onFirst={order} onBlue={side} />}
    </Form>
  )
}
function Library({ saved, update }: { saved: Save[]; update: (s: Save[]) => void }) {
  const { t, s, restore, open, save, toast, importSeries } = useApp()
  const [label, rename] = useState(
    (s.title + ' · G' + s.games.length + ' / ' + active(s).actions.length).slice(0, 105),
  )
  const [pending, confirm] = useState<number | null>(null)
  return (
    <Dialog title={t('本地方案与分支', 'Library & branches')} close={() => open(null)}>
      <div className="stack">
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault()
            if (label.trim()) {
              save(label.trim())
              toast(t('已保存分支', 'Saved a branch'))
              open(null)
            }
          }}
        >
          <input
            aria-label={t('方案名称', 'Plan name')}
            maxLength={110}
            value={label}
            onChange={(e) => rename(e.target.value)}
          />
          <button className="btn primary" disabled={!label.trim()}>
            <Save size={15} />
            {t('另存', 'Save')}
          </button>
        </form>
        <div className="row">
          <button
            className="btn grow"
            onClick={() => download('LastTwo-G' + s.games.length + '.json', encode(s))}
          >
            <Download size={16} />
            {t('导出当前方案', 'Export plan')}
          </button>
          <button className="btn grow" onClick={importSeries}>
            <Upload size={16} />
            {t('导入 JSON', 'Import JSON')}
          </button>
        </div>
        <p className="muted">
          {t(
            '仅保留最近 24 个分支，切换前自动保存。导出文件可跨设备恢复。如需导入本地官方 GRID 日志，可先运行 python -m tools.grid_import 转换。',
            'Keeps 24 local snapshots. Switching saves your work. Export a file to move devices. To load a local GRID LoL feed, convert it first with python -m tools.grid_import.',
          )}
        </p>
        <button className="listBtn" onClick={() => restore(quickDemo())}>
          <RotateCcw size={16} />
          {t('恢复示例 · C9 对 FLY 第五局', 'Reset demo · C9 vs FLY Game 5')}
          <ArrowRight size={15} />
        </button>
        {saved.map((v, i) => (
          <div className="lineItem" key={v.when}>
            <button className="pushLeft" onClick={() => restore(v.data)}>
              <b>{v.label}</b>
              <small>
                {new Date(v.when).toLocaleString()} · BO{v.data.format}
              </small>
            </button>
            {pending === i ? (
              <button
                className="btn danger"
                onClick={() => {
                  update(saved.filter((_, j) => i !== j))
                  confirm(null)
                }}
              >
                {t('确认移除', 'Remove?')}
              </button>
            ) : (
              <button className="icon" title={t('移除', 'Remove')} onClick={() => confirm(i)}>
                <X size={15} />
              </button>
            )}
          </div>
        ))}
      </div>
    </Dialog>
  )
}
function Archive() {
  const { t, open, replay } = useApp()
  const [q, search] = useState('Cloud9'),
    [league, choose] = useState(''),
    [n, game] = useState(''),
    [limit, more] = useState(25),
    [at, cursor] = useState('12')
  const shortcuts = games.filter((g) => g.n === 5 && g.sides.some((x) => x.name === 'Cloud9'))
  const filtered = games
    .filter(
      (g) =>
        (!league || league === g.region) &&
        (!n || +n === g.n) &&
        q
          .trim()
          .toLowerCase()
          .split(/\s+/)
          .every((word) =>
            [
              g.date,
              g.region,
              g.patch,publicPatch(g.patch),
              g.id,
              ...g.sides.map((v) => v.name),
              ...g.sides.map((v) => initials(v.name)),
            ].some((x) => x.toLowerCase().includes(word)),
          ),
    )
    .reverse()
  return (
    <Dialog wide title={t('载入职业比赛', 'Replay a pro draft')} close={() => open(null)}>
      <div className="stack">
        <div className="archiveCards">
          {shortcuts.map((g) => (
            <button key={g.id} data-testid={'quick-' + g.id} onClick={() => replay(g, 'Cloud9', +at)}>
              <small>
                {modeLabel(g.region)} · {g.date.slice(0, 10)}
              </small>
              <b>
                C9 <i>vs</i> {initials(g.sides.find((x) => x.name !== 'Cloud9')!.name)}
              </b>
              <small>
                G5　·　
                {g.first === teamNoLocal(g)
                  ? t('C9 先选', 'C9 picks first')
                  : t('C9 后选', 'C9 picks second')}
              </small>
            </button>
          ))}
        </div>
        <div className="toolbar">
          <SearchBox value={q} update={search} placeholder={t('队名、日期、版本', 'Team, date, patch')} />
          <Select
            label={t('赛事', 'Event')}
            value={league}
            onChange={choose}
            items={[
              ['', t('所有赛事', 'All events')],
              ...regions.map((r): [string, string] => [r, modeLabel(r)]),
            ]}
          />
          <Select
            label={t('局次', 'Game')}
            value={n}
            onChange={game}
            items={[
              ['', t('全部局次', 'All games')],
              ...['1', '2', '3', '4', '5'].map((i): [string, string] => [i, 'G' + i]),
            ]}
          />
          <Select
            label={t('回放起点', 'Start at')}
            value={at}
            onChange={cursor}
            items={[
              ['0', t('选禁前', 'From start')],
              ['12', t('二轮禁人前', 'Before ban 2')],
              ['16', t('最后四手前', 'Before last picks')],
              ['20', t('完整战报', 'Full draft')],
            ]}
          />
        </div>
        <div className="hint">
          {filtered.length.toLocaleString()} / {games.length.toLocaleString()}　
          {t(
            '选择要执教的队伍，自动带入之前各局的锁定。',
            'Choose the team to coach. Previous picks are imported automatically.',
          )}
        </div>
        <div className="archiveList">
          {filtered.slice(0, limit).map((g) => (
            <div className="archiveRow" key={g.id}>
              <span>
                {g.date.slice(0, 10)}
                <small>
                  {g.region} · {t('版本 ','Patch ')+publicPatch(g.patch)}
                </small>
              </span>
              <b>G{g.n}</b>
              {g.sides.map((x, i) => (
                <button key={i} onClick={() => replay(g, x.name, +at)}>
                  <i className="mapName">{i ? t('红', 'RED') : t('蓝', 'BLU')}</i>
                  <span>{x.name}</span>
                  {g.first === i && <em>1P</em>}
                </button>
              ))}
            </div>
          ))}
          {limit < filtered.length && (
            <button className="btn full" onClick={() => more(limit + 75)}>
              {t('加载更多', 'Load more')}
            </button>
          )}
          {!filtered.length && <div className="empty">{t('没有匹配的比赛', 'No games match')}</div>}
        </div>
      </div>
    </Dialog>
  )
}
function teamNoLocal(m: Match) {
  return m.sides[0].name === 'Cloud9' ? 0 : 1
}
function Help() {
  const { t, open, go, restore } = useApp()
  return (
    <Dialog title={t('一分钟上手', 'One-minute walkthrough')} close={() => open(null)}>
      <div className="stack guide">
        <h3>01　{t('接手一场 2 比 2 的决胜局', 'Take over a tied Game 5')}</h3>
        <p>
          {t(
            '默认示例停在第五局第 12 手。点“实战下一手”回放一次，或选一名不同英雄并确认，创建自己的路线。点击时间轴任一格可以退回那手之前。',
            'Try letting FlyQuest take Swain. Compare a backup pair, then open Draft to replay a pick or try your own. Click a turn to rewind.',
          )}
        </p>
        <p className="muted">
          {t(
            '可直接搜索 J4、MF、TF、LB、ASol、猪妹、미포 等简称。已锁英雄仍会显示原因，按一次回车预览，再按一次确认。',
            'Search by name or shorthand, including J4, MF, TF, LB and ASol. Press Enter to preview. Press again to confirm.',
          )}
        </p>
        <h3>02　{t('尝试拆掉你的中野组合', 'Try breaking the jungle–mid plan')}</h3>
        <p>
          {t(
            '进入 Last Two，点开带叉的格子。试着补练一套，再切换先后手。勾号表示能抵御设定的抢选。',
            'In Last Two, select two bans. Add a pair or change who picks first. A check means at least one pair survives every allowed reply.',
          )}
        </p>
        <h3>03　{t('从较早一局分叉', 'Try an earlier game')}</h3>
        <p>
          {t(
            '点 G1 回到第一轮结束。去跨局规划给 G5 预留英雄，再补全其他位置。',
            'Select G1 to go back to its first three picks per team. In Series, save a champion for Game 5. Your previous plan stays in Library.',
          )}
        </p>
        <h3>04　{t('导出教练简报', 'Print a game plan')}</h3>
        <p>
          {t(
            '在战术卡补充训练要求并打印。方案可保存为 JSON，在另一台电脑接着推演。',
            'Add coaching notes in Brief and print. Export your plan from Library to keep working on another device.',
          )}
        </p>
        <div className="row">
          <button className="btn" onClick={() => {restore(quickDemo());go('practice')}}>
            <RotateCcw size={15} />
            {t('打开示例', 'Load demo')}
          </button>
          <button className="btn primary grow" onClick={() => go('lab')}>
            Last Two <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </Dialog>
  )
}
export function Attribution() {
  return (
    <p className="disclaimer">
      Last Two isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone
      officially involved in producing or managing Riot Games properties. Riot Games, and all associated
      properties are trademarks or registered trademarks of Riot Games, Inc.
    </p>
  )
}
function Rules() {
  const { t, open } = useApp()
  return (
    <Dialog title={t('数据来源、计算和边界', 'Data, methods and limits')} close={() => open(null)}>
      <div className="stack guide">
        <h3>ChainCC · CC BY 4.0</h3>
        <p>
          {t(
            '按位置核对 2026 年战队和选手记录，重建选禁顺序。',
            'Replays use verified team and player records from 11 competitions in 2026.',
          )}{' '}
          {metadata.games} / {metadata.inputGames} {t('局，最后一局', 'games · last record')}{' '}
          {metadata.latest}.
        </p>
        <p className="guideLinks">
          <a href={metadata.url} target="_blank" rel="noreferrer">
            ChainCC dataset ↗
          </a>
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
            CC BY 4.0 ↗
          </a>
          <a href="https://developer.riotgames.com/docs/lol#data-dragon" target="_blank" rel="noreferrer">
            Data Dragon ↗
          </a>
        </p>
        <p>
          {t(
            '英雄资料来自 Riot Data Dragon。复盘按系列赛开赛周之前的分路记录和人工默认值推测位置，可手动修改。不同版本使用同一版头像。',
            'Names and portraits come from Riot Data Dragon. Replay roles use games before the opening week and manual defaults. You can change each position. Patch 26.x appears as 16.x in the data.',
          )}
        </p>
        <h3>{t('全局 BP 与先选权', 'Fearless and first selection')}</h3>
        <p>
          {t(
            '按 first_pick 字段区分 A 先选、B 后选，与蓝红方无关。单队选禁按记录顺序排列，双方交错基于下列赛制假设，数据源无逐手时间戳。锁定英雄来自双方之前各局的选人。',
            'A picks first per the first_pick field, independent of blue/red. Per-team picks and bans follow the source. Interleaving follows the template below, without event timestamps. Previous picks by either side are locked.',
          )}
        </p>
        <div className="infoBox mono">ABABAB　/　ABBAAB　/　BABA　/　BAAB</div>
        <p>
          {t(
            '历史模式的选禁统计仅使用本系列赛开始前的记录。实际局次和赛制长度由可验证记录推断，短系列可能实际为更长赛制。仅限赛前排练和赛后复盘，不连接游戏客户端。',
            'Replay tendencies use strictly earlier series. Best-of length is inferred from observed games, so short series may have had a longer format. For preparation and review. No game client connection.',
          )}
        </p>
        <Sources/>
        <Attribution />
      </div>
    </Dialog>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
