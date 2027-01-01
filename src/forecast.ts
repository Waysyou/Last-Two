import { BOTH, ROLES, catalogFor, type Team } from './data'
import { active, finished, order, slot, type Series, type Pair } from './draft'
import { availableLines } from './lasttwo'
import { committed, projected, setPlan, type Cell } from './planner'
import { fitCount, type Report } from './evidence'
export function exposure(s: Series) {
  // For each planned game count paths *entering* it. Never count a previous
  // ban as a Fearless lock. Unfilled positions have no assumed champion.
  const project = projected(s),
    book = availableLines(s.book)
  const used = new Map<string, number>()
  return project.map((sides, i) => {
    const empty = i > slot(s) && finished(s)
    const blocked = new Map(used)
    const live = book.filter((pair) => pair.every((id) => !blocked.has(id)))
    const clash = sides.flat().filter((x) => x && used.has(x.id))
    const missing = sides.flat().filter((x) => !x).length
    const taken = sides.flat().flatMap((x) => (x ? [x.id] : []))
    if (!empty) for (const id of taken) if (!used.has(id)) used.set(id, i)
    const changed = live.filter((p) => p.some((id) => taken.includes(id)))
    return { i, blocked, live, changed, missing, clash, sides, empty }
  })
}
export function holdPair(s: Series, i: number, pair: Pair) {
  if (finished(s) || i < slot(s) || i >= s.format || s.games[i]?.actions.length === 20)
    throw Error('closed game')
  let next = s
  const existing = committed(s, i)
  s.book.roles.forEach((role, k) => {
    const pick = existing?.[0][ROLES.indexOf(role)]
    if (pick && pick.id !== pair[k]) throw Error('position already taken')
    if (!pick) next = setPlan(next, { game: i, role, team: 0 }, pair[k])
  })
  return next
}
export function capacity(s: Series, report: Report, side: Team) {
  const activeGame = active(s)
  const picked = new Set<string>()
  for (const g of s.games)
    g.actions.forEach((id, i) => {
      if (order(g.first)[i].kind === 'pick') picked.add(id)
    })
  const here = committed(s, slot(s))
  const projectedPlan = projected(s)
  const ids = catalogFor(s.patch)
  return ROLES.map((role, index) => {
    const needed = finished(s) ? 0 : s.format - s.games.length + (here?.[side][index] ? 0 : 1)
    const unavailable = new Set(picked)
    projectedPlan.forEach((lineup, i) => {
      if (i >= slot(s))
        for (const t of BOTH)
          lineup[t].forEach((cell, j) => {
            if (cell && (side !== t || index !== j)) unavailable.add(cell.id)
          })
    })
    const count = (id: string) => fitCount(report, id, role)
    const pool = ids
      .filter(
        (id) =>
          !unavailable.has(id) &&
          !!count(id) &&
          (s.games.length !== s.format || !activeGame.actions.includes(id)),
      )
      .sort((a, b) => count(b) - count(a))
    const now = pool.filter((id) => !activeGame.actions.includes(id))
    return {
      role,
      needed,
      pool,
      now,
      short: pool.length < needed || (!here?.[side][index] && now.length === 0),
    }
  })
}
export function reservationsFor(s: Series, id: string, omit?: Cell) {
  const slots: Cell[] = []
  projected(s).forEach((lineup, game) => {
    for (const team of BOTH)
      lineup[team].forEach((slot, i) => {
        const role = ROLES[i]
        if (slot?.id === id && (game !== omit?.game || team !== omit.team || role !== omit.role))
          slots.push({ game, team, role })
      })
  })
  return slots
}
