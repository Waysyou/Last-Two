import { ROLES, catalogFor, matches, series, teamNo, type Team } from './data'
import {
  active,setObserved,inputPins,
  advance,
  alignment,
  change,
  closeGame,
  finished,
  order,
  past,
  picks,
  sameTape,
  slot,
  type Series,
} from './draft'
import { afterBans, checkpoint } from './lasttwo'
import { assumption } from './pressure'
import { validate } from './validate'

export function recorded(s: Series) {
  const g = active(s),
    m = g.ref ? matches.get(g.ref) : undefined
  if (!m || !sameTape(s) || g.actions.length !== 20 || g.result !== null) return null
  const winner: Team = m.sides[teamNo(m, s.teams[0])].won ? 0 : 1
  const next = series.get(m.series)![m.n]
  const end = closeGame(s, winner)
  if (finished(end)) return { winner, next: undefined, end }
  if (!next) return null
  const blue = teamNo(next, s.teams[0])
  return { winner, next, end: advance(end, next.first === blue ? 0 : 1, blue) }
}
// Scores stay fixed. A replacement may have been banned in an earlier game,
// but must not collide with any pick then or any draft action from then on.
export function swapChoices(s: Series, id: string) {
  const i = past(s).get(id)
  if (i === undefined) throw Error('Not an earlier pick')
  const g = s.games[i],
    step = g.actions.indexOf(id)
  const team = order(g.first)[step].team
  const role = alignment(picks(g, team), g.pins, s.cutoff)
  const lane = ROLES.find((x) => role[x] === id)!
  const blocked = new Set([...past(s, i).keys(), ...s.games.slice(i).flatMap((match) => match.actions)])
  const candidates = catalogFor(s.patch).filter((x) => !blocked.has(x))
  return { i, step, team, lane, candidates }
}
export function swapEarlier(s: Series, id: string, value: string) {
  const { i, step, lane, candidates } = swapChoices(s, id)
  if (!candidates.includes(value)) throw Error('Incompatible with series history')
  const games = structuredClone(s.games)
  const g = games[i]
  g.actions[step] = value
  delete g.pins[id]
  g.pins[value] = lane
  if(g.recordedPins){g.manual={...g.manual,[value]:lane};delete g.manual[id]}
  // Redo is hypothetical. Discard only its suffix starting at the newly locked pick.
  for (const m of games.slice(i + 1)) {
    const j = m.redo.indexOf(value)
    if (j !== -1) m.redo = m.redo.slice(0, j)
  }
  const next = {
    ...s,
    games,
    title: s.title.replace(/ · G\d+↳\d+$/, '').slice(0, 150) + ' · G' + (i + 1) + '↳' + step,
  }
  return validate(next)
}
export function commonCases(s: Series, x: Series) {
  if (slot(s) !== slot(x)) throw Error('Compare the same game')
  const { first, denials } = assumption(s)
  const a = checkpoint(s),
    b = checkpoint(x)
  const pool = a.universe.filter((id) => b.universe.includes(id))
  const before = afterBans(a.live, pool, first, denials, a.secured)
  const after = afterBans(b.live, pool, first, denials, b.secured)
  const lost = before.tests.filter((v, i) => v.safe && !after.tests[i].safe).map((x) => x.pair)
  const gained = after.tests.filter((v, i) => v.safe && !before.tests[i].safe).map((x) => x.pair)
  return { before, after, lost, gained, pool, initial: a.live, alternate: b.live }
}
export function revealRoles(s: Series) {
  if (active(s).actions.length !== 20 || !sameTape(s)) return s
  const m = matches.get(active(s).ref!)!
  return change(s, (g) => {
    setObserved(g,m,inputPins(g))
  })
}
