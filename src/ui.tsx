import { createContext, useContext, useEffect, type SetStateAction, useRef, useState, type ReactNode } from 'react'
import { ArrowLeftRight, ChevronDown, Plus, Search, X } from 'lucide-react'
import { rolesAt, initials, ROLES, searchChamp, searchRank, type Role, type Team, type Match } from './data'
import type { Series } from './draft'
import type { Report } from './evidence'
export type Page = 'practice' | 'matchups' | 'draft' | 'lab' | 'series' | 'scout' | 'brief'
export type Modal =
  | 'new'
  | 'load'
  | 'rules'
  | 'archives'
  | 'library'
  | 'settings'
  | 'result'
  | 'pick'
  | 'reserve'
  | 'help'
  | null
export type Language = 'en' | 'zh'
export type Ctx = {
  s: Series
  set: (s: Series) => void
  lang: Language
  t: (zh: string, en: string) => string
  name: (id: string) => string
  role: (r: Role) => string
  go: (page: Page) => void
  report: Report[]
  open: (m: Modal) => void
  toast: (str: string) => void
  save: (label: string, state?: Series) => void
  restore: (s: Series, note?: string) => void
  replay: (m: Match, our: string, at: number) => void
  fork: (idx: number, at: number) => void
  watch: (id: string) => void
  inspect: (id: string) => void
  importSeries: () => void
}

export const ViewMemory=createContext<Map<string,unknown>>(new Map())
// Preferences live only until a different series is opened. Persist immediately
// so selecting a matchup and navigating away in the same event is safe.
export function useField<T>(key:string,initial:T) {
 const cache=useContext(ViewMemory)
 const [,refresh]=useState(0)
 const get=()=>cache.has(key)?cache.get(key) as T:initial
 function change(next:SetStateAction<T>){
 const value=typeof next==='function'?(next as (old:T)=>T)(get()):next
 cache.set(key,value)
 refresh(x=>x+1)
 }
 return [get(),change] as const
}
export const Context = createContext<Ctx>(null!)
export const useApp = () => useContext(Context)
declare global {
  interface Window {
    LT_ICONS: Record<string, string>
  }
}
export function Portrait({ id, cls = '', dim = false }: { id: string; cls?: string; dim?: boolean }) {
  const { name } = useApp()
  return (
    <span className={'portrait ' + cls + (dim ? ' dim' : '')}>
      <img src={window.LT_ICONS[id]} width={128} height={128} draggable={false} alt={name(id)} />
    </span>
  )
}
export function RoleMark({ r, size = 18 }: { r: Role; size?: number }) {
  const paths = {
    top: 'M3 18V3H18M4 4L11 11M9 16h7V9m-5 4 8-8m-6 0h6v6',
    jng: 'M3 5q5 2 9 15Q12 8 20 3M8 3l3 8M20 9l-4 8M4 12l4 6',
    mid: 'M3 12V3h9m0 18h9v-9M3 18 18 3h3v3L6 21H3z',
    bot: 'M4 10V4h6m4 16h6v-6M4 20 20 4M4 20v-5m0 5h5m4-7 5 5',
    sup: 'M3 6h6l3 4 3-4h6l-3 5h-3l-3 9-3-9H6zM11 4h2',
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[r]} />
    </svg>
  )
}
export function Brand() {
  return (
    <span className="brand">
      <svg width="35" height="32" viewBox="0 0 36 32" fill="none" aria-hidden="true">
        <path fill="currentColor" d="M1 4h17l-5 7H6L1 4zm9 10h10L9 29H0l10-15zM24 4h11L17 29H7L24 4z" />
        <path fill="#f6f9ff" d="M24 21h11l-6 8H18l6-8z" />
      </svg>
      <strong>Last Two</strong>
    </span>
  )
}
export function TeamTag({ team, code = false }: { team: Team; code?: boolean }) {
  const { s } = useApp()
  return <span className={'teamtag t' + team}>{code ? initials(s.teams[team]) : s.teams[team]}</span>
}
export function PanelTitle({
  icon,
  title,
  sub,
  extra,
}: {
  icon?: ReactNode
  title: string
  sub?: ReactNode
  extra?: ReactNode
}) {
  return (
    <div className="panelTitle">
      <div>
        <h2>
          {icon}
          {title}
        </h2>
        {sub && <div className="muted">{sub}</div>}
      </div>
      {extra}
    </div>
  )
}
export function Dialog({
  title,
  children,
  close,
  wide = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null),
    { t } = useApp()
  useEffect(() => {
    const node = ref.current!,
      old = document.body.style.overflow
    node.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      node.close()
      document.body.style.overflow = old
    }
  }, [])
  return (
    <dialog
      className={wide ? 'wide' : ''}
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const r = ref.current!.getBoundingClientRect()
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
        }
      }}
    >
      <div className="dhead">
        <h2>{title}</h2>
        <button type="button" className="icon" aria-label={t('关闭', 'Close')} onClick={close}>
          <X size={18} />
        </button>
      </div>
      <div className="dbody">{children}</div>
    </dialog>
  )
}
export function SearchBox({
  value,
  update,
  placeholder,
  autoFocus = false,
}: {
  value: string
  update: (s: string) => void
  placeholder: string
  autoFocus?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (autoFocus) {
      const timeout = setTimeout(() => input.current?.focus(), 80)
      return () => clearTimeout(timeout)
    }
  }, [autoFocus])
  return (
    <label className="search">
      <Search size={16} />
      <input
        ref={input}
        aria-label={placeholder}
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        onChange={(e) => update(e.target.value)}
      />
      {value && (
        <button
          type="button"
          aria-label="Clear"
          onClick={() => {
            update('')
            input.current?.focus()
          }}
        >
          <X size={14} />
        </button>
      )}
    </label>
  )
}
export function RoleButtons({ value, onChange }: { value: Role | ''; onChange: (r: Role | '') => void }) {
  const { t, role } = useApp()
  return (
    <div className="roles">
      <button type="button" aria-pressed={!value} onClick={() => onChange('')}>
        {t('全部', 'All')}
      </button>
      {ROLES.map((x) => (
        <button
          key={x}
          type="button"
          title={role(x)}
          aria-label={role(x)}
          aria-pressed={value === x}
          onClick={() => onChange(value === x ? '' : x)}
        >
          <RoleMark r={x} />
        </button>
      ))}
    </div>
  )
}
export function ChooseChampion({
  candidates,
  defaultRole = '',
  date,
  pick,
  selected = '',
  details,
}: {
  candidates: string[]
  defaultRole?: Role | ''
  date?:string|null
  pick: (id: string) => void
  selected?: string
  details?: (id: string) => string
}) {
  const { t, name,s } = useApp()
  const [q, query] = useState(''),
    [r, filter] = useState<Role | ''>(defaultRole)
  const visible = candidates
    .filter((id) => (!r || rolesAt(id,date===null?undefined:date??s.cutoff).includes(r)) && searchChamp(id, q))
    .sort((a, b) => searchRank(a, q) - searchRank(b, q))
  return (
    <>
      <div className="paletteFilter">
        <SearchBox autoFocus value={q} update={query} placeholder={t('按英雄名搜索', 'Find champion')} />
        <RoleButtons value={r} onChange={filter} />
      </div>
      <div className="miniGrid">
        {visible.map((id) => (
          <button
            key={id}
            type="button"
            data-option={id}
            title={name(id)}
            aria-pressed={id === selected}
            onClick={() => pick(id)}
          >
            <Portrait id={id} />
            <span>{name(id)}</span>
            {details && <small>{details(id)}</small>}
          </button>
        ))}
        {!visible.length && (
          <button
            className="empty"
            onClick={() => {
              query('')
              filter('')
            }}
          >
            {t('没有匹配项，清空筛选', 'No matches · clear filters')}
          </button>
        )}
      </div>
    </>
  )
}
export function PairView({ pair, small = false }: { pair: string[]; small?: boolean }) {
  const { name } = useApp()
  return (
    <span className={'pairView' + (small ? ' small' : '')}>
      {pair.map((id, i) => (
        <span key={id + i}>
          {i !== 0 && <Plus size={13} />}
          <Portrait id={id} />
          <b>{name(id)}</b>
        </span>
      ))}
    </span>
  )
}
export function TeamToggle({
  value,
  update,
  labels,
}: {
  value: Team | null
  update: (v: Team) => void
  labels?: [string, string]
}) {
  const { s } = useApp()
  return (
    <div className="seg">
      {([0, 1] as Team[]).map((i) => (
        <button
          type="button"
          key={i}
          aria-pressed={i === value}
          onClick={() => update(i)}
          title={labels?.[i] ?? s.teams[i]}
        >
          <span>{labels?.[i] ?? s.teams[i]}</span>
        </button>
      ))}
    </div>
  )
}
export function TurnOptions({
  blue,
  first,
  onBlue,
  onFirst,
  labels,
}: {
  blue: Team
  first: Team
  onBlue: (n: Team) => void
  onFirst: (n: Team) => void
  labels?: [string, string]
}) {
  const { t, s } = useApp(),
    pair = labels ?? s.teams
  return (
    <div className="turnOpts">
      <div className="field">
        <label>{t('蓝色方', 'Blue side')}</label>
        <TeamToggle value={blue} update={onBlue} labels={pair} />
      </div>
      <ArrowLeftRight className="muted" size={16} />
      <div className="field">
        <label>{t('先选方', 'First pick')}</label>
        <TeamToggle value={first} update={onFirst} labels={pair} />
      </div>
    </div>
  )
}
export function Select({
  value,
  onChange,
  items,
  label,
  cls = '',
}: {
  value: string
  onChange: (value: string) => void
  items: [string, string][]
  label: string
  cls?: string
}) {
  return (
    <div className={'select ' + cls}>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} title={label}>
        {items.map(([id, txt]) => (
          <option key={id} value={id}>
            {txt}
          </option>
        ))}
      </select>
      <ChevronDown size={14} />
    </div>
  )
}
export function download(name: string, text: string, kind = 'application/json') {
  const a = document.createElement('a'),
    href = URL.createObjectURL(new Blob([text], { type: kind + ';charset=utf-8' }))
  a.href = href
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 3000)
}
