import { ROLES, catalogFor, historical, demoId, type Match, type Duo, type Role } from './data'
import {
  active,inputPins,
  alignment,
  bans,
  loadTape,
  order,
  picks,
  play,
  rewind,
  roleFit,
  type Pair,
  type Series,
  type Playbook,
} from './draft'
import { assess, checkpoint, openRoles, partners, samePair, type Denials } from './lasttwo'
import { fitCount, poolCounts, scope, type Report } from './evidence'

export function assumption(s: Series) {
  return s.study || { first: active(s).first, denials: 1 as Denials }
}
export function rivalBans(s: Series) {
  return bans(active(s), 1).slice(3, 5)
}
export function ownBans(s: Series) {
  return bans(active(s), 0).slice(3, 5)
}
export function forkWithBans(s: Series, opponent: Pair, friendly: Pair) {
  const g = active(s)
  if (g.actions.length < 12) throw Error('opening incomplete')
  const agenda = [...opponent, ...friendly]
  if (new Set(agenda).size !== 4 || !ownBans(s).every((id, i) => id === friendly[i]))
    throw Error('invalid bans')
  let next = rewind(s, 12)
  const queue = [friendly.slice(), opponent.slice()]
  for (const step of order(g.first).slice(12, 16)) next = play(next, queue[step.team].shift()!)
  return {
    ...next,
    autoBook:false,
    study: undefined,
    title: s.title.replace(/ · G\d+↳\d+$/, '').slice(0, 150) + ' · G' + s.games.length + '↳16',
  }
}
export function sampleDrills(s: Series, report: Report, roles: Duo<Role> = openRoles(s)) {
  const asBook = { ...s, book: { ...s.book, roles } }
  const block = checkpoint(asBook)
  const g = active(s)
  const held = alignment(picks(g, 0, 12), inputPins(g), s.cutoff)
  const observed = new Map<string, number>()
  for (const row of scope(s.teams[0], s.cutoff)) {
    const key = roles.map((r) => historical(row, s.teams[0]).byRole[ROLES.indexOf(r)]).join('|')
    observed.set(key, (observed.get(key) || 0) + 1)
  }
  const pool = catalogFor(s.patch).filter((id) => !block.unavailable.has(id) && !block.secured.includes(id))
  const lists = roles.map((r) =>
    held[r]
      ? [held[r]!]
      : pool
          .filter((id) => fitCount(report, id, r) > 0 || roleFit(id, r, s.cutoff) > 0)
          .sort((a, b) => fitCount(report, b, r) - fitCount(report, a, r) || roleFit(b, r, s.cutoff) - roleFit(a, r, s.cutoff))
          .slice(0, 12),
  )
  const combos = lists[0].flatMap((a) =>
    lists[1]
      .filter((b) => b !== a)
      .map((b) => {
        const count = observed.get(a + '|' + b) || 0
        const weight =
          count * 60 +
          fitCount(report, a, roles[0]) +
          fitCount(report, b, roles[1]) +
          0.2 * (roleFit(a, roles[0], s.cutoff) + roleFit(b, roles[1], s.cutoff))
        return { line: [a, b] as Pair, weight, count }
      }),
  )
  const samples: typeof combos = []
  const seen = new Map<string, number>()
  // Greedily diversify the examples, leaving the exact pressure test to rehearse().
  for (let i = 0; i < 6; i++) {
    const score = (x: (typeof combos)[number]) =>
      x.weight - 45 * x.line.reduce((n, id) => n + (seen.get(id) || 0), 0)
    const next = combos
      .filter((x) => !samples.some((y) => samePair(x.line, y.line)))
      .sort((a, b) => score(b) - score(a))[0]
    if (!next) break
    samples.push(next)
    next.line.forEach((id) => seen.set(id, (seen.get(id) || 0) + 1))
  }
  const book: Playbook = { roles, pairs: samples.map((x) => x.line), enabled: samples.map((_, i) => i < 3) }
  return { book, samples }
}
// A coaching response for one specified ban pair. If we pick second we must
// commit an endpoint now, before the other side's two consecutive selections.
export function counterplay(s: Series, blocked: Pair, lock: string, denied: string[]) {
  const { first, denials } = assumption(s)
  const { live, secured } = checkpoint(s)
  const fit = assess(live, blocked, first, denials, secured)
  const validLock = first === 1 && fit.targets.includes(lock) ? lock : ''
  const exposed =
    first === 0
      ? fit.targets
      : validLock
        ? partners(fit.lines, validLock).filter((x) => !secured.includes(x))
        : []
  const loss = denied.filter((id) => exposed.includes(id)).slice(0, denials)
  const survivors = fit.lines.filter(
    (p) => (!validLock || p.includes(validLock)) && !loss.some((x) => p.includes(x)),
  )
  return { fit, validLock, exposed, loss, survivors }
}

// The illustrative seven-name pool belongs to exactly one team and game.
// Other replays start from the two remaining roles, public pre-series evidence
// and the visible prefix. A turn-zero launch must not inspect later actions.
export function startReplay(m: Match, team: string, at: number) {
  const s = loadTape(m, team, at)
  if (m.id === demoId && team === 'Cloud9') return s
  return refreshBook({...s,autoBook:true})
}

// Only generated plans follow the visible opening. As soon as the coach
// edits or activates a pair it becomes a manual plan and is left untouched.
export function refreshBook(s:Series){
 if(!s.autoBook)return s
 const g=active(s)
 const point=g.actions.length>12?rewind(s,12):s
 const {book}=sampleDrills(point,poolCounts(point,0))
 return {...s,book}
}
export function openingKey(s:Series){
 const g=active(s)
 return JSON.stringify([s.games.length,g.first,g.blue,g.actions.slice(0,16),inputPins(g),s.book.roles])
}
export function simulationKey(s:Series,pair:Pair,version:number){
 const {first,denials}=assumption(s)
 return JSON.stringify([version,openingKey(s),pair.slice().sort(),first,denials,s.book.pairs])
}
export function priorBans(s:Series,pool:string[]){
 const previous=scope(s.teams[1],s.cutoff)
 const count=[0,0,0]
 for(const row of previous){
 const bans=historical(row,s.teams[1]).bans.slice(3)
 count[bans.filter(id=>pool.includes(id)).length]++
 }
 return {count,total:previous.length}
}
