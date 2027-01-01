import { byId, evidence, historical, priors, ROLES, teamNo, type Match, type Role, type Team } from './data'
import { active, bans, past, picks, type Series } from './draft'

export type Slice = {
  region?: string
  patch?: string
  late?: 'early' | 'late' | 'final'
  side?: 'blue' | 'red'
  order?: 'first' | 'second'
  limit?: number
}
export function scope(team: string, cutoff?: string, slice: Slice = {}) {
  return evidence(team, cutoff)
    .filter((m) => {
      const slot = teamNo(m, team)
      return (
        (!slice.region || m.region === slice.region) &&
        (!slice.patch || m.patch === slice.patch) &&
        (!slice.late || (slice.late === 'early' ? m.n <= 2 : slice.late === 'late' ? m.n >= 3 : m.n === 5)) &&
        (!slice.side || slot === (slice.side === 'blue' ? 0 : 1)) &&
        (!slice.order || (slot === m.first) === (slice.order === 'first'))
      )
    })
    .slice(-(slice.limit || Infinity))
    .reverse()
}
export type Usage = {
  id: string
  ready: number
  picks: number
  bans: number
  first: number
  late: number
  roles: number[]
  samples: string[]
}
export function summarize(team: string, rows: Match[]) {
  const map = new Map<string, Usage>(),
    used = new Map<string, number>()
  let dragon = 0,
    dragonN = 0,
    tower = 0,
    towerN = 0,
    gd = 0,
    gdN = 0,
    wins = 0,
    preLocke = 0
  const players = ROLES.map(() => new Map<string, Map<string, number>>())
  rows.forEach((row) => {
    if (+row.patch < 16.13) preLocke++
    for (const id of priors.get(row.id) || []) used.set(id, (used.get(id) || 0) + 1)
    const side = historical(row, team)
    if (side.dragon !== null) {
      dragon += Number(side.dragon)
      dragonN++
    }
    if (side.tower !== null) {
      tower += Number(side.tower)
      towerN++
    }
    if (side.gd15 !== null) {
      gd += side.gd15
      gdN++
    }
    if (side.won) wins++
    function get(id: string) {
      if (!map.has(id))
        map.set(id, {
          id,
          ready: 0,
          picks: 0,
          bans: 0,
          first: 0,
          late: 0,
          roles: [0, 0, 0, 0, 0],
          samples: [],
        })
      const stat = map.get(id)!
      stat.samples.push(row.id)
      return stat
    }
    side.bans.forEach((id, i) => {
      const x = get(id)
      x.bans++
      if (i >= 3) x.late++
    })
    side.picks.forEach((id, i) => {
      const x = get(id)
      x.picks++
      if (!i) x.first++
      const r = side.byRole.indexOf(id)
      x.roles[r]++
      const player = side.players[r]
      const pool = players[r].get(player) || new Map<string, number>()
      pool.set(id, 1 + (pool.get(id) || 0))
      players[r].set(player, pool)
    })
  })
  for (const x of map.values()) {
    x.ready = rows.length - (used.get(x.id) || 0) - (!byId[x.id].spring ? preLocke : 0)
  }
  return { map, players, dragon, dragonN, tower, towerN, gdN, gd: gdN ? Math.round(gd / gdN) : null, wins }
}
export type Report = ReturnType<typeof summarize>
export function poolCounts(s: Series, t: Team) {
  return summarize(s.teams[t], scope(s.teams[t], s.cutoff))
}
export function fitCount(report: Report, id: string, role: Role) {
  return report.map.get(id)?.roles[ROLES.indexOf(role)] || 0
}
export function optionsFor(s: Series, team: Team, role: Role, report: Report) {
  const g = active(s),
    used = past(s)
  const denied = new Set([...picks(g, team === 1 ? 0 : 1), ...bans(g, team), ...bans(g, team === 1 ? 0 : 1)])
  return [...report.map.values()]
    .filter((x) => x.roles[ROLES.indexOf(role)] > 0 && !used.has(x.id) && !denied.has(x.id))
    .sort((a, b) => fitCount(report, b.id, role) - fitCount(report, a.id, role))
}
