import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BOTH, ROLES, catalogFor, demo, games, names, resolveTeam, series, type Role } from '../src/data'
import { active, branch, canPlay, change, create, loadTape, type Series } from '../src/draft'
import { recorded, swapChoices, swapEarlier, commonCases } from '../src/branches'
import { scope, poolCounts } from '../src/evidence'
import { holdPair, exposure, capacity } from '../src/forecast'
import { issues, propose, setPlan } from '../src/planner'
import { startReplay, sampleDrills, forkWithBans, counterplay } from '../src/pressure'
import { contrast, practiceChoices, drillHistory, observed, stageReport } from '../src/strategy'
import { decode, encode, validate } from '../src/validate'
import { afterBans, assess, openRoles, checkpoint, rehearse, trace } from '../src/lasttwo'
const base = () => loadTape(demo, 'Cloud9')
test('Roster short codes resolve to real teams, but custom names stay local', () => {
  const aliases: Record<string, string> = {
    C9: 'Cloud9',
    fly: 'FlyQuest',
    gen: 'Gen.G',
    ＢＬＧ: 'Bilibili Gaming',
    tes: 'Top Esports',
    KT: 'KT Rolster',
    LNG: 'LNG Esports',
    T1: 'T1',
    FNC: 'Fnatic',
    KC: 'Karmine Corp',
    JDG: 'JD Gaming',
    IG: 'Invictus Gaming',
    DK: 'Dplus Kia',
    HLE: 'Hanwha Life Esports',
    WBG: 'Weibo Gaming',
  }
  for (const [k, v] of Object.entries(aliases)) assert.equal(resolveTeam(k), v)
  for (const team of names) assert.equal(resolveTeam(team), team)
  assert.equal(resolveTeam('Winter squad'), 'Winter squad')
})
test('Follow the source result to the next game with the recorded map side and pick priority', () => {
  for (const matches of series.values()) {
    for (let i = 0; i < matches.length - 1; i++) {
      const m = matches[i],
        next = matches[i + 1]
      for (const side of BOTH) {
        const name = m.sides[side].name
        const g = loadTape(m, name, 20)
        const out = recorded(g)
        assert.equal(out?.winner, m.sides[side].won ? 0 : 1)
        assert(out?.next)
        assert.deepEqual(active(out.end), active(loadTape(next, name, 0)))
        validate(out.end)
      }
    }
  }
  const seriesEnd = recorded(loadTape(demo, 'Cloud9', 20))
  assert(seriesEnd && !seriesEnd.next)
  assert.equal(active(seriesEnd.end).result, 0)
  assert.equal(recorded(base()), null)
})
test('Match comparison keeps only shared bans, holds score and future actions fixed', () => {
  const s = base()
  const options = swapChoices(s, 'MonkeyKing')
  assert.equal(options.i, 3)
  assert.equal(options.lane, 'jng')
  assert(!options.candidates.includes('Gnar'))
  assert(!options.candidates.includes('JarvanIV'))
  assert(options.candidates.includes('Sejuani'))
  const x = swapEarlier(s, 'MonkeyKing', 'Sejuani')
  assert.notEqual(s, x)
  assert.equal(active(x).actions.length, 12)
  assert.deepEqual(
    s.games.map((g) => g.result),
    x.games.map((g) => g.result),
  )
  assert(canPlay(x, 'MonkeyKing') && !canPlay(x, 'Sejuani'))
  assert.throws(() => swapEarlier(s, 'MonkeyKing', 'Gnar'))
  const result = commonCases(s, x)
  assert.deepEqual([result.before.total, result.before.safe, result.after.safe], [15, 3, 1])
  assert.equal(result.lost.length, 2)
  assert.equal(result.gained.length, 0)
  assert.deepEqual(commonCases(x, s).gained, result.lost)
  assert.deepEqual(decode(encode(x)), x)
  // Even a champion in the unused redo suffix must become locked.
  const rewind = branch(loadTape(demo, 'Cloud9', 20), 4, 12)
  const altered = swapEarlier(rewind, 'MonkeyKing', 'Sejuani')
  assert(!active(altered).redo.includes('Sejuani'))
  assert(active(rewind).redo.includes('Sejuani'))
})
test('Every earlier C9 pick supports a legally filtered substitution, in both directions', () => {
  for (const team of ['Cloud9', 'FlyQuest']) {
    const s = loadTape(demo, team)
    const ids = s.games.slice(0, 4).flatMap((g) => [...g.actions.slice(6, 12), ...g.actions.slice(16)])
    for (const id of ids) {
      const { candidates } = swapChoices(s, id)
      for (const val of [candidates[0], candidates.at(-1)!]) {
        const next = swapEarlier(s, id, val)
        validate(next)
        assert(!canPlay(next, val))
        assert(canPlay(next, id))
      }
    }
  }
})
test('Historical denominators and pick shifts use only the appropriate phase within the cutoff', () => {
  const s = base(),
    team = 'FlyQuest',
    rows = scope(team, s.cutoff)
  assert.equal(rows.length, 48)
  const first = contrast(rows, team, 'picks')[0]
  assert.equal(first.id, 'Neeko')
  assert.deepEqual(
    [
      first.early.events.length,
      first.early.eligible.length,
      first.late.events.length,
      first.late.eligible.length,
    ],
    [1, 30, 3, 7],
  )
  const late = observed('Galio', scope(team, s.cutoff, { late: 'late' }), team, 'late')
  assert.deepEqual([late.events.length, late.eligible.length], [2, 11])
  assert(
    late.eligible.every((m) =>
      m.sides.every(
        (side) => !side.bans.slice(0, 3).includes('Galio') && !side.picks.slice(0, 3).includes('Galio'),
      ),
    ),
  )
  assert(stageReport(s).candidates.every((c) => canPlay(s, c.id)))
  assert.deepEqual(drillHistory(s, scope('Cloud9', s.cutoff), ['Vi', 'Lissandra']), {
    first: 4,
    second: 0,
    joint: 0,
    total: 55,
  })
  for (const metric of ['bans', 'picks', 'late'] as const) {
    const report = contrast(rows, team, metric)
    assert(
      report.every((x) =>
        [x.early, x.late].every((p) => p.events.length <= p.eligible.length && p.eligible.length >= 5),
      ),
    )
  }
})
test('Historical role suggestions and the training editor stay legal on a range of draft prefixes', () => {
  for (let i = 0; i < games.length; i += 87) {
    const m = games[i],
      s = loadTape(m, m.sides[0].name, 12)
    const report = poolCounts(s, 0)
    const { book } = sampleDrills(s, report)
    const ctx = checkpoint({ ...s, book })
    validate({ ...s, book })
    assert.equal(ctx.live.length, Math.min(3, book.pairs.length))
    assert(ctx.universe.every((id) => canPlay(s, id)))
    assert(ROLES.includes(book.roles[0]))
  }
})
test('Inserting a ban pair respects each team’s order and our existing second bans', () => {
  for (const side of BOTH) {
    const team = demo.sides[side].name
    for (const prefix of [12, 13, 14, 15, 16, 17, 20]) {
      const s = loadTape(demo, team, prefix)
      const friendly = demo.sides[side].bans.slice(3) as [string, string]
      const rival = demo.sides[1 - side].bans.slice(3) as [string, string]
      const branch = forkWithBans(s, rival, friendly)
      assert.deepEqual(active(branch).actions, active(loadTape(demo, team, 16)).actions)
      validate(branch)
      assert.throws(() => forkWithBans(s, rival, rival))
    }
  }
  assert.throws(() => forkWithBans(loadTape(demo, 'Cloud9', 11), ['Trundle', 'Ahri'], ['Poppy', 'Swain']))
})
test('Pre-secured endpoints, removal examples and opponent denial order', () => {
  const s = base()
  const ref = counterplay(s, ['Poppy', 'Trundle'], '', ['Swain'])
  assert.equal(ref.survivors.length, 0)
  const second: Series = { ...s, study: { first: 1, denials: 1 } }
  const locked = counterplay(second, ['Vi', 'Lissandra'], 'Swain', ['Sejuani'])
  assert.deepEqual(locked.survivors, [['Poppy', 'Swain']])
  const start = change(s, (g) => {
    g.actions[6] = 'Sejuani'
    g.pins.Sejuani = 'jng'
  })
  validate(start)
  const ctx = checkpoint(start)
  assert(!ctx.universe.includes('Sejuani'))
  assert.deepEqual(ctx.secured, ['Sejuani'])
  assert(!assess(ctx.live, [], 0, 1, ctx.secured).safe)
  assert(assess(ctx.live, [], 1, 2, ctx.secured).safe)
  assert(!assess(ctx.live, ['Swain'], 1, 0, ctx.secured).safe)
  assert.equal(rehearse(start, 1, 2).safe, afterBans(ctx.live, ctx.universe, 1, 2, ctx.secured).safe)
  assert.equal(trace(loadTape(demo, 'Cloud9', 20)).live.length, 1)
})
test('Forecast treats available starts, actual picks, blanks and duplicate pins separately', () => {
  const fresh = create(['Cloud9', 'FlyQuest'], 5)
  const hold = holdPair(fresh, 4, ['Sejuani', 'Swain'])
  const reports = BOTH.map((t) => poolCounts(fresh, t))
  const plan = propose(hold, reports, 'both')
  assert.equal(issues(plan).length, 0)
  const ex = exposure(plan)
  assert.equal(ex[4].blocked.size, 40)
  assert(!ex[4].blocked.has('Sejuani') && !ex[4].blocked.has('Swain'))
  assert(ex[4].live.some((x) => x.includes('Sejuani')))
  const bad = setPlan(plan, { team: 1, role: 'sup', game: 1 }, 'Sejuani')
  assert(issues(bad).length >= 1)
  assert.equal(capacity(hold, reports[0], 0).find((r) => r.role === 'jng')?.needed, 5)
  assert.throws(() => holdPair(base(), 0, ['Vi', 'Lissandra']))
})
test('Invalid study budgets are rejected on import', () => {
  for (const study of [
    { first: 0, denials: 2 },
    { first: 2, denials: 1 },
    { first: 1, denials: -1 },
    { first: 1, denials: 0, extra: true },
  ])
    assert.throws(() => validate({ ...base(), study } as Series))
  const team = create(['North', 'South'], 3)
  assert.equal(catalogFor(team.patch).length, 173)
  const list = sampleDrills(team, poolCounts(team, 0), ['bot', 'sup'] as [Role, Role])
  validate({ ...team, book: list.book })
})

test('Rewinding a revealed game clears end-of-game role information', () => {
  const tape = loadTape(demo, 'Cloud9', 20)
  assert.equal(Object.keys(active(tape).pins).length, 10)
  const earlier = branch(tape, 4, 12)
  assert.deepEqual(active(earlier).pins, {})
  assert.deepEqual(earlier.games.slice(0, 4), tape.games.slice(0, 4))
  validate(earlier)
})
test('Role locks enforce the two columns of the playbook', () => {
  const s = change(base(), (g) => {
    g.actions[6] = 'Sejuani'
    g.pins.Sejuani = 'mid'
  })
  assert.deepEqual(checkpoint(s).live, [])
  assert.deepEqual(trace(s).live, [])
  const swapped = change(s, (g) => {
    g.pins.Sejuani = 'jng'
  })
  assert.deepEqual(checkpoint(swapped).live, [['Sejuani', 'Swain']])
})

test('Every claimed gain corresponds to the same bans becoming safe and does not count a reopened line twice', () => {
  const s = base()
  for (const [first, budget] of [
    [0, 0],
    [0, 1],
    [1, 1],
    [1, 2],
  ] as const) {
    const run = rehearse(s, first, budget)
    for (const drill of run.extra) {
      const changed = structuredClone(s)
      changed.book.enabled[drill.i] = true
      const after = rehearse(changed, first, budget)
      const outcomes = after.tests.filter((x, i) => x.safe && !run.tests[i].safe)
      assert.deepEqual(
        drill.gains.map((x) => x.pair),
        outcomes.map((x) => x.pair),
      )
      assert.equal(drill.delta, drill.gains.length)
      assert.equal(
        drill.restored,
        drill.restoredOnly.length + drill.gains.filter((c) => !c.before.lines.length).length,
      )
      for (const c of drill.restoredOnly) {
        assert.equal(c.after.safe, false)
        assert.equal(c.before.lines.length, 0)
        assert.deepEqual(c.after.lines, [drill.line])
      }
    }
  }
  const vi = rehearse(s, 0, 1).extra[0]
  assert.equal(vi.gains.length, 8)
  assert.equal(vi.restoredOnly.length, 2)
  assert(vi.gains.some((x) => x.pair.join('/') === 'Poppy/Trundle'))
})
test('Restricting new drills by pre-series role history keeps the ban population and active lines unchanged', () => {
  const s = base(),
    r = poolCounts(s, 0)
  const before = rehearse(s, 0, 1)
  assert.deepEqual(practiceChoices(s, r, before.extra)[0].line, ['Vi', 'Lissandra'])
  s.requireExperience = true
  const choice = practiceChoices(s, r, before.extra)
  assert.equal(choice.length, 1)
  assert.deepEqual(choice[0].line, ['Sejuani', 'Ahri'])
  assert.equal(choice[0].safe, 7)
  const filtered = rehearse(s, 0, 1)
  assert.deepEqual(filtered.tests, before.tests)
  assert.deepEqual(filtered.live, before.live)
  assert.deepEqual(filtered.universe, before.universe)
  assert.deepEqual(filtered.extra, before.extra)
  assert.deepEqual(decode(encode(s)), s)
  assert.throws(() => decode(encode(s).replace('"requireExperience": true', '"requireExperience": "true"')))
})

test('Other opponents get role-specific, legal drills at turn twelve while the featured worksheet is stable', () => {
  assert.deepEqual(startReplay(demo, 'Cloud9', 12), base())
  for (let i = 0; i < games.length; i++) {
    for (const side of games[i].sides) {
      const s = startReplay(games[i], side.name, 12)
      validate(s)
      assert.deepEqual(s.book.roles, openRoles(s))
      const frozen = checkpoint(s)
      assert.equal(frozen.live.length, 3)
      assert.equal(frozen.viable(s.book.pairs).length, 6)
    }
  }
  const fromZero = startReplay(demo, 'FlyQuest', 0)
  assert.equal(active(fromZero).actions.length, 0)
  assert.deepEqual(fromZero.book, sampleDrills(fromZero, poolCounts(fromZero, 0)).book)
})
