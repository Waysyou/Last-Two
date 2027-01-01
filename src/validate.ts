import { BOTH, ROLES, catalogFor, has, matches, type Role } from './data'
import { finished, order, picks, type Series } from './draft'

export const VERSION = 'last-two/1'
export const encode = (s: Series) => JSON.stringify({ version: VERSION, series: s }, null, 2)
function expect(valid: unknown, message: string): asserts valid {
  if (!valid) throw Error(message)
}
const text = (v: unknown, max: number, empty = false) =>
  typeof v === 'string' && v.length <= max && (empty || !!v.trim())
const duo = (v: unknown) => Array.isArray(v) && v.length === 2
function unique(heroes: string[]) {
  return new Set(heroes).size === heroes.length
}
function shape(v: object, keys: string[]) {
  expect(
    !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).every((k) => keys.includes(k)),
    'Invalid fields',
  )
}
export function validate(s: Series) {
  shape(s, [
    'teams',
    'format',
    'title',
    'games',
    'patch',
    'plans',
    'book',
    'notes',
    'watches',
    'cutoff',
    'study',
    'requireExperience','autoBook',
  ])
  expect(
    s.requireExperience === undefined || typeof s.requireExperience === 'boolean',
    'Invalid practice filter',
  )
  expect(s.autoBook===undefined||typeof s.autoBook==='boolean','Invalid playbook origin')
  if (s.study !== undefined) {
    shape(s.study, ['first', 'denials'])
    expect(
      BOTH.includes(s.study.first) &&
        [0, 1, 2].includes(s.study.denials) &&
        (s.study.first === 1 || s.study.denials !== 2),
      'Invalid pressure test',
    )
  }
  expect(s.format === 3 || s.format === 5, 'Invalid format')
  expect(
    duo(s.teams) && s.teams.every((x) => text(x, 60)) && unique(s.teams.map((x) => x.trim().toLowerCase())),
    'Invalid teams',
  )
  expect(text(s.title, 165) && text(s.notes, 6000, true), 'Invalid notes')
  expect(typeof s.patch === 'string' && /^16\.(0[1-9]|1\d|2[0-4])$/.test(s.patch), 'Unsupported patch')
  expect(
    s.cutoff === undefined ||
      (typeof s.cutoff === 'string' && /^2026-\d\d-\d\d \d\d:\d\d:\d\d$/.test(s.cutoff)),
    'Invalid cutoff',
  )
  expect(
    Array.isArray(s.watches) && s.watches.length <= 180 && s.watches.every(has) && unique(s.watches),
    'Invalid shortlist',
  )
  const legal = new Set(catalogFor(s.patch)),
    prior = new Set<string>()
  expect(Array.isArray(s.games) && s.games.length >= 1 && s.games.length <= s.format, 'Invalid game count')
  for (const [i, g] of s.games.entries()) {
    shape(g, ['blue', 'first', 'result', 'actions', 'redo', 'ref', 'recordedPins', 'manual', 'pins'])
    expect(!finished({ ...s, games: s.games.slice(0, i) }), 'Series already over')
    expect(
      BOTH.includes(g.blue) && BOTH.includes(g.first) && (g.result === null || BOTH.includes(g.result)),
      'Invalid team',
    )
    expect(
      Array.isArray(g.actions) && Array.isArray(g.redo) && g.actions.length + g.redo.length <= 20,
      'Invalid history',
    )
    const seq = g.actions.concat(g.redo)
    expect(seq.every((x) => legal.has(x) && !prior.has(x)) && unique(seq), 'Champion conflict')
    expect(
      (g.result === null || g.actions.length === 20) && (i === s.games.length - 1 || g.result !== null),
      'Missing result',
    )
    expect(
      g.recordedPins === undefined || (g.recordedPins === true && g.actions.length === 20 && g.ref),
      'Invalid recorded roles',
    )
    if (g.ref !== undefined) {
      const reference = matches.get(g.ref)
      expect(
        reference &&
          reference.n === i + 1 &&
          s.teams.every((n) => reference.sides.some((side) => side.name === n)) &&
          reference.patch === s.patch &&
          s.cutoff === matches.get(reference.series)?.date &&
          s.games[0].ref === reference.series,
        'Invalid replay',
      )
    }
    expect(g.pins && typeof g.pins === 'object' && !Array.isArray(g.pins), 'Invalid role pins')
    if(g.manual!==undefined){
      expect(!!g.recordedPins&&!!g.manual&&!Array.isArray(g.manual)&&typeof g.manual==='object','Invalid manual positions')
      expect(Object.entries(g.manual).every(([id,r])=>has(id)&&g.pins[id]===r),'Manual position mismatch')
    }
    for (const [id, r] of Object.entries(g.pins)) {
      expect(
        has(id) &&
          ROLES.includes(r) &&
          g.actions.includes(id) &&
          order(g.first)[g.actions.indexOf(id)].kind === 'pick',
        'Invalid role assignment',
      )
    }
    BOTH.forEach((t) =>
      expect(
        unique(
          picks(g, t)
            .map((id) => g.pins[id])
            .filter(Boolean),
        ),
        'Duplicate position',
      ),
    )
    g.actions.forEach((id, j) => {
      if (order(g.first)[j].kind === 'pick') prior.add(id)
    })
  }
  expect(Array.isArray(s.plans) && s.plans.length === s.format, 'Missing plan')
  for (const lineup of s.plans) {
    expect(duo(lineup) && lineup.every((r) => Array.isArray(r) && r.length === 5), 'Invalid lineup')
    lineup.flat().forEach((cell) => {
      if (cell !== null) {
        shape(cell, ['id', 'fixed'])
        expect(legal.has(cell.id) && typeof cell.fixed === 'boolean', 'Invalid reservation')
      }
    })
  }
  shape(s.book, ['roles', 'pairs', 'enabled'])
  const b = s.book
  expect(duo(b.roles) && unique(b.roles) && b.roles.every((r: Role) => ROLES.includes(r)), 'Invalid roles')
  expect(
    Array.isArray(b.pairs) &&
      b.pairs.length <= 16 &&
      Array.isArray(b.enabled) &&
      b.enabled.length === b.pairs.length &&
      b.enabled.every((x) => typeof x === 'boolean'),
    'Invalid pair count',
  )
  expect(
    b.pairs.every((p) => duo(p) && unique(p) && p.every((id) => legal.has(id))) &&
      unique(b.pairs.map((p) => [...p].sort().join('/'))),
    'Invalid pair',
  )
  return s
}
export function decode(raw: string): Series {
  expect(raw.length < 200000, 'File too large')
  const obj = JSON.parse(raw)
  expect(obj?.version === VERSION, 'Unknown file format')
  return validate(obj.series)
}
