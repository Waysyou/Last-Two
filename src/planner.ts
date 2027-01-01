import { BOTH, ROLES, rolesAt, catalogFor, type Role, type Team } from './data'
import { alignment, order, picks, roleFit, score, type Series, type Lineup } from './draft'
import { fitCount, type Report } from './evidence'
export type Cell = { game: number; team: Team; role: Role }
export type Conflict = Cell & {
  id: string
  reason: 'locked' | 'repeated' | 'here' | 'wrongRole' | 'unavailable'
  source?: number
}
export function planAt(s: Series, c: Cell) {
  return s.plans[c.game][c.team][ROLES.indexOf(c.role)]
}
export function setPlan(s: Series, c: Cell, id: string | null, fixed = true) {
  const plans = structuredClone(s.plans)
  plans[c.game][c.team][ROLES.indexOf(c.role)] = id ? { id, fixed } : null
  return { ...s, plans }
}
export function committed(s: Series, i: number) {
  const g = s.games[i]
  if (!g) return null
  const rows: Lineup = [[], []]
  for (const t of BOTH) {
    const assigned = alignment(picks(g, t), g.pins, s.cutoff)
    rows[t] = ROLES.map((role) => (assigned[role] ? { id: assigned[role]!, fixed: true } : null))
  }
  return rows
}
export function projected(s: Series): Lineup[] {
  return s.plans.map((p, i) => {
    const existing = committed(s, i)
    if (!existing) return p
    return BOTH.map((t) =>
      ROLES.map((_, r) => existing[t][r] || (s.games[i].actions.length === 20 ? null : p[t][r])),
    ) as Lineup
  })
}
export function reservations(s: Series, id: string, after = s.games.length - 1) {
  const cells: Cell[] = []
  s.plans.forEach((p, i) => {
    if (i > after)
      for (const t of BOTH)
        ROLES.forEach((role, r) => {
          if (p[t][r]?.id === id) cells.push({ role, team: t, game: i })
        })
  })
  return cells
}
export function issues(s: Series) {
  const out: Conflict[] = [],
    booked = new Map<string, number>(),
    real = new Map<string, number>(),
    legal = new Set(catalogFor(s.patch))
  for (let i = 0; i < s.format; i++) {
    const g = s.games[i]
    if (g) {
      for (const t of BOTH) for (const id of picks(g, t)) real.set(id, i)
      if (g.actions.length === 20) continue
    }
    const current = committed(s, i)
    for (const team of BOTH)
      ROLES.forEach((role, j) => {
        const id = s.plans[i][team][j]?.id
        if (!id) return
        const info = { game: i, team, role, id }
        const taken = real.get(id)
        if (!legal.has(id)) out.push({ ...info, reason: 'unavailable' })
        else if (taken !== undefined && taken < i) out.push({ ...info, reason: 'locked', source: taken })
        else if (g?.actions.includes(id) && current?.[team][j]?.id !== id)
          out.push({ ...info, reason: 'here' })
        else if (current?.[team][j] && current[team][j]?.id !== id) out.push({ ...info, reason: 'wrongRole' })
        else if (booked.has(id)) out.push({ ...info, reason: 'repeated', source: booked.get(id) })
        else booked.set(id, i)
      })
  }
  return out
}

// Maximum weight matching across *all* requested slots, with dummy columns for
// unavailable roles. Hungarian algorithm, rectangular n <= m, O(n²m).
export function assignment(w: number[][]) {
  const n = w.length
  if (!n) return []
  const m = w[0].length
  if (n > m || w.some((r) => r.length !== m)) throw Error('matrix')
  const u = Array(n + 1).fill(0),
    v = Array(m + 1).fill(0),
    p = Array(m + 1).fill(0),
    prev = Array(m + 1).fill(0)
  for (let i = 1; i <= n; i++) {
    p[0] = i
    const unused = Array(m + 1).fill(Infinity),
      seen = Array(m + 1).fill(false)
    let j = 0
    do {
      seen[j] = true
      const row = p[j]
      let delta = Infinity,
        next = 0
      for (let k = 1; k <= m; k++) {
        if (seen[k]) continue
        const cost = -w[row - 1][k - 1] - u[row] - v[k]
        if (cost < unused[k]) {
          unused[k] = cost
          prev[k] = j
        }
        if (unused[k] < delta) {
          delta = unused[k]
          next = k
        }
      }
      for (let k = 0; k <= m; k++) {
        if (seen[k]) {
          u[p[k]] += delta
          v[k] -= delta
        } else unused[k] -= delta
      }
      j = next
    } while (p[j])
    do {
      const k = prev[j]
      p[j] = p[k]
      j = k
    } while (j)
  }
  const match = Array<number>(n).fill(-1)
  for (let j = 1; j <= m; j++) if (p[j]) match[p[j] - 1] = j - 1
  return match
}
export function propose(s: Series, reports: Report[], team: Team | 'both', strict = false) {
  const plans = structuredClone(s.plans)
  const blocked = new Set<string>(),
    slots: Cell[] = []
  for (const g of s.games)
    g.actions.forEach((id, k) => {
      if (order(g.first)[k].kind === 'pick') blocked.add(id)
    })
  for (let i = 0; i < s.format; i++) {
    if (s.games[i]?.actions.length === 20) continue
    const current = committed(s, i)
    for (const t of BOTH)
      ROLES.forEach((role, r) => {
        const entry = plans[i][t][r]
        if (entry?.fixed || (team !== 'both' && t !== team)) {
          if (entry) blocked.add(entry.id)
          return
        }
        plans[i][t][r] = null
        if (!current?.[t][r]) slots.push({ team: t, role, game: i })
      })
  }
  const ids = catalogFor(s.patch).filter((id) => !blocked.has(id))
  const weights = slots.map((c) =>
    ids
      .map((id) => {
        if (s.games[c.game]?.actions.includes(id)) return -10000
        const count = fitCount(reports[c.team], id, c.role),
          pos = roleFit(id, c.role, s.cutoff)
        if (!count && (!pos || strict)) return -10000
        const frequency = 100 * Math.log2(count + 1)
        const stage = s.format - c.game
        const signal = frequency + pos * 2
        // Maximise filled slots first, then prefer champions actually fielded by the team.
        return 1e6 + (count ? 1e5 : 0) + signal * (1 + stage * 0.035)
      })
      .concat(Array(slots.length).fill(0)),
  )
  assignment(weights).forEach((col, row) => {
    const c = slots[row]
    if (col < ids.length && weights[row][col] > 0)
      plans[c.game][c.team][ROLES.indexOf(c.role)] = { id: ids[col], fixed: false }
  })
  return { ...s, plans }
}
export function clearSuggestions(s: Series) {
  const plans = structuredClone(s.plans)
  plans.forEach((pair, i) => {
    if (s.games[i]?.actions.length === 20) return
    for (const t of BOTH) pair[t] = pair[t].map((x) => (x?.fixed ? x : null))
  })
  return { ...s, plans }
}
export function matchPoint(s: Series) {
  return score(s).some((v) => v === Math.floor(s.format / 2))
}
export function bestReplacement(s: Series, c: Cell, report: Report) {
  const ignore = new Set(
    projected(s)
      .flat(2)
      .flatMap((x) => (x ? [x.id] : [])),
  )
  for (const g of s.games)
    for (const id of g.actions) if (order(g.first)[g.actions.indexOf(id)].kind === 'pick') ignore.add(id)
  const picksHere = s.games[c.game]?.actions || []
  return catalogFor(s.patch)
    .filter(
      (id) =>
        !ignore.has(id) &&
        !picksHere.includes(id) &&
        (rolesAt(id,s.cutoff).includes(c.role) || fitCount(report, id, c.role) > 0),
    )
    .sort(
      (a, b) =>
        fitCount(report, b, c.role) - fitCount(report, a, c.role) || roleFit(b, c.role, s.cutoff) - roleFit(a, c.role, s.cutoff),
    )
}
