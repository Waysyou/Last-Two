import { byId, catalogFor, historical, priors, ROLES, type Match, type Role } from './data'
import { active, canPlay, roleFit, type Pair, type Series } from './draft'
import { fitCount, scope, type Report } from './evidence'

export type Signal = 'picks' | 'bans' | 'late'
type RecordSet = { events: Match[]; eligible: Match[]; rate: number }
export function observed(id: string, rows: Match[], team: string, mode: Signal): RecordSet {
  const eligible = rows.filter((m) => {
    if (priors.get(m.id)?.has(id) || (!byId[id].spring && +m.patch < 16.13)) return false
    if (mode === 'late')
      return m.sides.every((x) => !x.picks.slice(0, 3).includes(id) && !x.bans.slice(0, 3).includes(id))
    return true
  })
  const events = eligible.filter((m) => {
    const side = historical(m, team)
    return mode === 'late' ? side.bans.slice(3).includes(id) : side[mode].includes(id)
  })
  return { events, eligible, rate: events.length / (eligible.length || 1) }
}
export type Shift = ReturnType<typeof shiftFor>
export function shiftFor(id: string, rows: Match[], team: string, mode: Signal) {
  const early = observed(
    id,
    rows.filter((m) => m.n <= 2),
    team,
    mode,
  )
  const late = observed(
    id,
    rows.filter((m) => m.n > 2),
    team,
    mode,
  )
  const change = 100 * (late.rate - early.rate)
  return { id, early, late, change }
}
// Same eligible population on both sides of the comparison. A team can only
// ban a champion in phase two if the champion reached that phase in the sample.
export function contrast(rows: Match[], team: string, mode: Signal) {
  const seen = new Set(rows.flatMap((m) => historical(m, team)[mode === 'picks' ? 'picks' : 'bans']))
  return [...seen]
    .map((id) => shiftFor(id, rows, team, mode))
    .filter(
      (x) =>
        x.early.eligible.length >= 5 &&
        x.late.eligible.length >= 5 &&
        x.late.events.length + x.early.events.length >= 3,
    )
    .sort(
      (a, b) =>
        Math.abs(b.change) - Math.abs(a.change) ||
        b.late.events.length - a.late.events.length ||
        a.id.localeCompare(b.id),
    )
}
export function drillHistory(s: Series, rows: Match[], pair: Pair) {
  const [a, b] = s.book.roles.map((r) => ROLES.indexOf(r))
  const ours = rows.map((m) => historical(m, s.teams[0]))
  const first = ours.filter((x) => x.byRole[a] === pair[0]).length
  const second = ours.filter((x) => x.byRole[b] === pair[1]).length
  const joint = ours.filter((x) => x.byRole[a] === pair[0] && x.byRole[b] === pair[1]).length
  return { first, second, joint, total: rows.length }
}
export function replyCandidates(s: Series, team: 0 | 1, roster: Report, role: Role, against: string) {
  return catalogFor(s.patch)
    .filter((id) => id !== against && canPlay(s, id) && fitCount(roster, id, role) > 0)
    .sort(
      (a, b) => fitCount(roster, b, role) - fitCount(roster, a, role) || roleFit(b, role, s.cutoff) - roleFit(a, role, s.cutoff),
    )
    .map((id) => ({ id, n: fitCount(roster, id, role), team }))
}
export function stageReport(s: Series) {
  // Keep the exact prefix, including game number and priority. Do not select
  // samples by a future pick or by their result.
  const g = active(s),
    late = s.games.length >= 3
  const stage = scope(s.teams[1], s.cutoff, { late: late ? 'late' : 'early' })
  const other = scope(s.teams[1], s.cutoff, { late: late ? 'early' : 'late' })
  const mode = g.actions.length >= 12 ? 'late' : 'bans'
  const candidates = catalogFor(s.patch)
    .filter((id) => canPlay(s, id))
    .map((id) => ({
      id,
      cur: observed(id, stage, s.teams[1], mode),
      other: observed(id, other, s.teams[1], mode),
    }))
    .filter((row) => row.cur.eligible.length >= 5 && row.cur.events.length >= 2)
    .sort(
      (a, b) =>
        b.cur.events.length - a.cur.events.length || b.cur.rate - a.cur.rate || a.id.localeCompare(b.id),
    )
  return { candidates, mode, late }
}

// This is a constraint on additional drills, never on the matrix's ban pool.
// One prior appearance in each assigned position is enough. Joint history is shown separately.
export function practiceChoices<T extends { line: Pair }>(s: Series, report: Report, choices: T[]): T[] {
  if (!s.requireExperience) return choices
  return choices.filter(({ line }) => line.every((id, i) => fitCount(report, id, s.book.roles[i]) > 0))
}


// Our fourth pick precedes two opponent picks if we have second priority.
// Commit to the champion with the most partners using only the bans. Break
// ties in the order originally listed. If a future opponent pick conflicts,
// we cannot know how the opponent would react, so flag it as unobservable.
export function commitment(lines:Pair[],bans:Set<string>,first:0|1){
 const left=lines.filter(line=>line.every(id=>!bans.has(id)))
 let anchor=''
 if(first===1&&left.length){
  const depth=new Map<string,number>()
  for(const id of left.flat())depth.set(id,(depth.get(id)||0)+1)
  anchor=[...depth].sort((a,b)=>b[1]-a[1])[0][0]
 }
 return {anchor,options:anchor?left.filter(p=>p.includes(anchor)):left}
}
export function response(plan:ReturnType<typeof commitment>,rival:string[]){
 if(plan.anchor&&rival.includes(plan.anchor))return null
 return plan.options.some(p=>p.every(id=>!rival.includes(id)))
}
