import { ROLES, rolesAt, catalogFor, has, matches, opposite, series, teamNo } from './data'
import type { Duo, Match, Role, Team } from './data'
export type Step = { team: Team; kind: 'pick' | 'ban'; num: number; index: number; phase: 0 | 1 | 2 | 3 }
export const ORDER = ['ABABAB', 'ABBAAB', 'BABA', 'BAAB'] as const
function makeOrder(first: Team) {
  const result: Step[] = []
  ORDER.forEach((phase, p) => {
    const kind = p % 2 === 0 ? 'ban' : 'pick'
    for (const item of phase) {
      const team = item === 'A' ? first : opposite(first)
      result.push({
        team,
        kind,
        num: 1 + result.filter((x) => x.kind === kind && x.team === team).length,
        index: result.length,
        phase: p as Step['phase'],
      })
    }
  })
  return result
}
const orders = [makeOrder(0), makeOrder(1)]
export const order = (first: Team) => orders[first]
export type Draft = {
  first: Team
  blue: Team
  actions: string[]
  redo: string[]
  result: Team | null
  ref?: string
  recordedPins?: boolean
  manual?: Record<string,Role>
  pins: Record<string, Role>
}
export type Pair = [string, string]
export type Playbook = { roles: Duo<Role>; pairs: Pair[]; enabled: boolean[] }
export type Slot = { id: string; fixed: boolean }
export type Lineup = Duo<(Slot | null)[]>
export type Series = {
  title: string
  teams: Duo<string>
  format: 3 | 5
  patch: string
  games: Draft[]
  plans: Lineup[]
  book: Playbook
  notes: string
  watches: string[]
  cutoff?: string
  study?: { first: Team; denials: 0 | 1 | 2 }
  requireExperience?: boolean
  autoBook?: boolean
}
export const CURRENT = '16.24'
export const example = (): Playbook => ({
  roles: ['jng', 'mid'],
  pairs: [
    ['Sejuani', 'Swain'],
    ['Poppy', 'Swain'],
    ['Trundle', 'Ahri'],
    ['Vi', 'Lissandra'],
    ['Sejuani', 'Ahri'],
    ['Vi', 'Swain'],
  ],
  enabled: [true, true, true, false, false, false],
})
export const emptyGame = (first: Team = 0, blue: Team = 0): Draft => ({
  first,
  blue,
  actions: [],
  redo: [],
  pins: {},
  result: null,
})
export const emptyPlan = (): Lineup => [Array(5).fill(null), Array(5).fill(null)]
export function create(
  teams: Duo<string>,
  format: 3 | 5,
  first: Team = 0,
  blue: Team = 0,
  patch = CURRENT,
): Series {
  if (teams.some((n) => !n.trim()) || teams[0].trim().toLowerCase() === teams[1].trim().toLowerCase())
    throw Error('teams')
  return {
    title: teams.join(' vs '),
    teams,
    format,
    patch,
    games: [emptyGame(first, blue)],
    plans: Array.from({ length: format }, emptyPlan),
    book: example(),
    notes: '',
    watches: [],
  }
}
export const active = (s: Series) => s.games[s.games.length - 1]
export const slot = (s: Series) => s.games.length - 1
export function score(s: Series): Duo<number> {
  return [s.games.filter((g) => g.result === 0).length, s.games.filter((g) => g.result === 1).length]
}
export const finished = (s: Series) => Math.max(...score(s)) > s.format / 2
export function past(s: Series, upTo = slot(s)) {
  const locks = new Map<string, number>()
  s.games.slice(0, upTo).forEach((g, i) =>
    g.actions.forEach((id, j) => {
      if (order(g.first)[j].kind === 'pick') locks.set(id, i)
    }),
  )
  return locks
}
export function picks(g: Draft, team: Team, limit = g.actions.length) {
  return g.actions.slice(0, limit).filter((_, i) => {
    const step = order(g.first)[i]
    return step.kind === 'pick' && step.team === team
  })
}
export function bans(g: Draft, team: Team, limit = g.actions.length) {
  return g.actions.slice(0, limit).filter((_, i) => {
    const step = order(g.first)[i]
    return step.kind === 'ban' && step.team === team
  })
}
export function transcript(m: Match, teams: Duo<string>) {
  const first = teamNo(m, teams[0]) === m.first ? 0 : 1
  return order(first).map(
    (p) => m.sides[teamNo(m, teams[p.team])][p.kind === 'pick' ? 'picks' : 'bans'][p.num - 1],
  )
}
export function loadTape(m: Match, team: string, at = 12): Series {
  if (!m.sides.some((x) => x.name === team)) throw Error('team')
  const tape = series.get(m.series)!
  const teams: Duo<string> = [team, m.sides[opposite(teamNo(m, team))].name]
  const cap =
    tape.length > 3 ||
    tape.slice(0, 3).filter((x) => x.sides[teamNo(x, team)].won).length === 3 ||
    (tape.length === 3 && tape.every((x) => !x.sides[teamNo(x, team)].won))
      ? 5
      : 3
  const s = create(teams, cap, 0, 0, m.patch)
  s.cutoff = tape[0].date
  s.title = teams.join(' vs ') + ' · ' + m.date.slice(5, 10)
  s.games = tape.slice(0, m.n).map((row) => {
    const blue: Team = teamNo(row, team)
    const d = emptyGame(blue === row.first ? 0 : 1, blue)
    d.ref = row.id
    d.actions = transcript(row, teams).slice(0, row === m ? at : 20)
    if (row !== m) d.result = row.sides[blue].won ? 0 : 1
    if (d.actions.length === 20) {
      setObserved(d,row)
    }
    return d
  })
  return s
}
export function sameTape(s: Series) {
  return s.games.every((g) => {
    if (!g.ref) return false
    const m = matches.get(g.ref)
    if (!m || teamNo(m, s.teams[0]) !== g.blue || (m.first === g.blue ? 0 : 1) !== g.first) return false
    if(g.recordedPins&&m.sides.some(side=>side.byRole.some((id,i)=>g.pins[id]!==ROLES[i])))return false
    const tape = transcript(m, s.teams)
    return (
      g.actions.every((a, i) => a === tape[i]) &&
      (g.result === null || m.sides[teamNo(m, s.teams[g.result])].won)
    )
  })
}
export function referenceAction(s: Series) {
  const g = active(s),
    m = g.ref && matches.get(g.ref)
  return m && sameTape(s) ? transcript(m, s.teams)[g.actions.length] : undefined
}
export function canPlay(s: Series, id: string) {
  const g = active(s)
  return (
    g.result === null &&
    g.actions.length < 20 &&
    has(id) &&
    catalogFor(s.patch).includes(id) &&
    !g.actions.includes(id) &&
    !past(s).has(id)
  )
}
export function change(s: Series, mutate: (g: Draft) => void): Series {
  const g = structuredClone(active(s))
  mutate(g)
  return { ...s, games: [...s.games.slice(0, -1), g] }
}
export function play(s: Series, id: string): Series {
  if (!canPlay(s, id)) throw Error('unavailable')
  return change(s, (g) => {
    g.actions.push(id)
    g.redo = g.redo[0] === id ? g.redo.slice(1) : []
  })
}
export function rewind(s: Series, to: number): Series {
  if (to < 0 || to > active(s).actions.length) throw Error('step')
  return change(s, (g) => {
    g.redo = g.actions.slice(to).concat(g.redo)
    g.actions.length = to
    g.result = null
    if (to < 20 && g.recordedPins) {
      g.pins = {...inputPins(g)}
      delete g.recordedPins
      delete g.manual
    }
    for (const key of Object.keys(g.pins)) if (!g.actions.includes(key)) delete g.pins[key]
  })
}
export function closeGame(s: Series, who: Team) {
  if (active(s).actions.length !== 20 || active(s).result !== null || finished(s)) throw Error('unfinished')
  return change(s, (g) => {
    g.result = who
  })
}
export function advance(s: Series, first: Team, blue: Team): Series {
  if (active(s).result === null || finished(s) || s.games.length >= s.format) throw Error('series')
  const g = emptyGame(first, blue)
  const ref = matches.get(active(s).ref || '')
  if (ref) g.ref = series.get(ref.series)?.[slot(s) + 1]?.id
  return { ...s, study: undefined, games: [...s.games, g] }
}
export const branch = (s: Series, index: number, to: number) =>
  rewind({ ...s, study: undefined, games: s.games.slice(0, index + 1) }, to)
export function roleFit(id: string, r: Role, cutoff?: string) {
  const pos = rolesAt(id,cutoff).indexOf(r)
  return pos < 0 ? 0 : pos === 0 ? 10 : 7
}
export function alignment(ids: string[], pins: Draft['pins'] = {}, cutoff?:string): Partial<Record<Role, string>> {
  // Five positions, at most 120 permutations. Honour explicit assignments before heuristics.
  let best = -1,
    result: Partial<Record<Role, string>> = {}
  const used: Partial<Record<Role, string>> = {}
  function visit(i: number, total: number) {
    if (i === ids.length) {
      if (total > best) {
        best = total
        result = { ...used }
      }
      return
    }
    const id = ids[i]
    for (const role of ROLES) {
      if (used[role] || (pins[id] && pins[id] !== role)) continue
      used[role] = id
      visit(i + 1, total + roleFit(id, role,cutoff))
      delete used[role]
    }
  }
  visit(0, 0)
  return result
}
// Replay roles are revealed at turn 20 only. Human assignments remain
// independent and can survive a rewind if the champion is still visible.
export const inputPins=(g:Draft)=>g.recordedPins?g.manual||{}:g.pins
function assign(mapping:Draft['pins'],list:string[],id:string,role?:Role){
 if (!role){delete mapping[id];return}
 const swap=list.find(x=>mapping[x]===role)
 if(swap&&swap!==id){
 const old=mapping[id]
 if(old)mapping[swap]=old
 else delete mapping[swap]
 }
 mapping[id]=role
}
export function setObserved(g:Draft,m:Match,overrides:Draft['pins']={}){
 const input={...overrides}
 g.pins={}
 g.recordedPins=true
 m.sides.forEach(side=>side.byRole.forEach((id,i)=>{g.pins[id]=ROLES[i]}))
 // Re-tape previously swapped games without inventing a historical player
 // for a substituted pick. The substitution is a coach's explicit assignment.
 for(const id of Object.keys(g.pins))if(!g.actions.includes(id))delete g.pins[id]
 for(const [id,r] of Object.entries(input)) {
 const team=order(g.first)[g.actions.indexOf(id)].team
 assign(g.pins,picks(g,team),id,r)
 }
 if(Object.keys(input).length)g.manual=input
 else delete g.manual
}
export function pin(s: Series, team: Team, id: string, role: Role | undefined) {
  const list = picks(active(s), team)
  if (!list.includes(id)) throw Error('no such pick')
  return change(s, (g) => {
   if(g.recordedPins&&g.ref){
    const manual={...inputPins(g)}
    assign(manual,list,id,role)
    setObserved(g,matches.get(g.ref)!,manual)
   }else assign(g.pins,list,id,role)
  })
}
