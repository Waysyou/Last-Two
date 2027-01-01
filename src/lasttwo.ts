import type { Role, Team } from './data'
import type { Draft, Pair, Playbook, Series } from './draft'
import { active,inputPins, order, past, picks, alignment } from './draft'
import { ROLES, catalogFor } from './data'

export type Denials = 0 | 1 | 2
export type Fit = { lines: Pair[]; safe: boolean; locks: string[]; kills: string[]; targets: string[] }
export const distinct = (ids: string[]) => [...new Set(ids)]
export function combos(ids: string[]): Pair[] {
  return ids.flatMap((a, i) => ids.slice(i + 1).map((b): Pair => [a, b]))
}
export function availableLines(book: Playbook) {
  return book.pairs.filter((_, i) => book.enabled[i])
}
export function partners(lines: Pair[], id: string) {
  return distinct(lines.filter((p) => p.includes(id)).map(([a, b]) => (a === id ? b : a)))
}
// Openings use the team's pick priority, never its map side. In BAAB, if A is us,
// the opponent has one denial before our consecutive picks. Otherwise we must
// lock one endpoint that still has a partner after all permitted denials.
export function assess(
  lines: Pair[],
  blocked: Iterable<string>,
  first: Team,
  denials: Denials,
  secured: string[] = [],
): Fit {
  const out = new Set(blocked)
  const live = lines.filter((p) => !p.some((x) => out.has(x)) && secured.every((x) => p.includes(x)))
  const ids = distinct(live.flat()),
    targets = ids.filter((x) => !secured.includes(x))
  const kills = targets.filter((id) => live.every((p) => p.includes(id)))
  const locks = targets.filter((id) => secured.length > 0 || partners(live, id).length > denials)
  const safe =
    live.length > 0 &&
    (denials === 0 || secured.length === 2 || (first === 0 ? !kills.length : locks.length > 0))
  return { lines: live, safe, locks, kills, targets }
}

export function afterBans(
  lines: Pair[],
  pool: string[],
  first: Team,
  denials: Denials,
  secured: string[] = [],
) {
  const tests = combos(pool).map((pair) => ({ pair, ...assess(lines, pair, first, denials, secured) }))
  const failed = tests.filter((r) => !r.lines.length)
  const open = tests.length - failed.length
  const safe = tests.filter((r) => r.safe).length
  return { tests, failed, open, safe, total: tests.length }
}
export function anchors(g: Draft, roles: Role[], upto: number, cutoff?:string) {
  const locks = picks(g, 0, upto)
  const assignment = alignment(locks, inputPins(g),cutoff)
  return roles.map((r) => assignment[r]).filter((x): x is string => !!x)
}
export function openRoles(s: Series): [Role, Role] {
  const g = active(s),
    assigned = alignment(picks(g, 0, 12), inputPins(g),s.cutoff)
  const left = ROLES.filter((x) => !assigned[x])
  return left.length === 2 ? [left[0], left[1]] : ['jng', 'mid']
}
// Rewind only phase-two opposition for an apples-to-apples pressure test.
// Already entered own bans remain firm. Actual late picks stay in the normal board.
export function checkpoint(s: Series) {
  const g = active(s),
    locks = past(s),
    pool = catalogFor(s.patch)
  const opening = alignment(picks(g, 0, 12), inputPins(g),s.cutoff)
  const secured = anchors(g, s.book.roles, 12,s.cutoff)
  const unavailable = new Set([
    ...locks.keys(),
    ...g.actions.slice(0, 12),
    ...g.actions.slice(12, 16).filter((_, i) => order(g.first)[12 + i].team === 0),
  ])
  for (const id of secured) unavailable.delete(id)
  const universe = distinct(s.book.pairs.flat()).filter(
    (x) => !unavailable.has(x) && !secured.includes(x) && pool.includes(x),
  )
  const viable = (list: Pair[]) =>
    list.filter(
      (p) =>
        p.every((x) => pool.includes(x) && !unavailable.has(x)) &&
        s.book.roles.every((r, k) => !opening[r] || p[k] === opening[r]),
    )
  const live = viable(availableLines(s.book))
  return { unavailable, secured, universe, viable, live }
}
export function rehearse(s: Series, first: Team, denials: Denials) {
  const ctx = checkpoint(s)
  const compare = (lines: Pair[]) => afterBans(ctx.viable(lines), ctx.universe, first, denials, ctx.secured)
  const start = compare(ctx.live)
  const extra = s.book.pairs
    .flatMap((line, i) => {
      if (s.book.enabled[i] || !ctx.viable([line]).length) return []
      const now = compare([...ctx.live, line])
      // Compare exactly the same bans. Restoring an option and guaranteeing a finish are distinct.
      const changes = now.tests.flatMap((after, index) => {
        const before = start.tests[index]
        if (before.safe || !after.lines.length || (!after.safe && before.lines.length)) return []
        return [{ pair: after.pair, before, after }]
      })
      const gains = changes.filter((x) => x.after.safe)
      const restoredOnly = changes.filter((x) => !x.after.safe)
      return [
        {
          line,
          i,
          open: now.open,
          safe: now.safe,
          delta: now.safe - start.safe,
          restored: now.open - start.open,
          gains,
          restoredOnly,
        },
      ]
    })
    .sort((a, b) => b.safe - a.safe || b.open - a.open || a.i - b.i)
  return { ...ctx, ...start, extra }
}
export function dependencies(s: Series, id: string) {
  return s.book.pairs.filter((line, i) => s.book.enabled[i] && line.includes(id))
}
export function trace(s: Series) {
  // A chosen champion may be flexed. Use current pins to make assignments explicit.
  const draft = active(s),
    locked = past(s),
    legal = new Set(catalogFor(s.patch))
  const rows = []
  const all = availableLines(s.book)
  const before = all.filter((p) => p.every((x) => !locked.has(x) && legal.has(x)))
  let previous = before
  for (let i = 0; i < draft.actions.length; i++) {
    const assignment = alignment(picks(draft, 0, i + 1), i<19?inputPins(draft):draft.pins,s.cutoff)
    const owned = s.book.roles.flatMap((r) => (assignment[r] ? [assignment[r]!] : []))
    const blocked = new Set(draft.actions.slice(0, i + 1).filter((id) => !owned.includes(id)))
    const live = before.filter(
      (p) =>
        p.every((x) => !blocked.has(x)) &&
        s.book.roles.every((r, k) => !assignment[r] || p[k] === assignment[r]),
    )
    const lost = previous.filter((p) => !live.includes(p))
    if (lost.length || live.length !== previous.length)
      rows.push({ index: i, id: draft.actions[i], lost, remain: live.length, was: previous.length })
    previous = live
  }
  return { before, rows, live: previous }
}
export function samePair(a: string[], b: string[]) {
  return a.length === b.length && a.every((x) => b.includes(x))
}
