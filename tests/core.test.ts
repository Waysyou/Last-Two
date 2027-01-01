import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BOTH, ROLES, searchRank, byId, demo, games, matches, priors, historical, series } from '../src/data'
import {
  advance,
  active,
  alignment,
  canPlay,
  change,
  closeGame,
  create,
  loadTape,
  past,
  picks,
  pin,
  play,
  referenceAction,
  rewind,
  sameTape,
  score,
  order,
  transcript,
  finished,
  branch,
} from '../src/draft'
import { validate, decode, encode } from '../src/validate'
import { availableLines, assess, afterBans, combos, partners, rehearse, trace } from '../src/lasttwo'
import { propose, issues, assignment, setPlan, clearSuggestions, projected } from '../src/planner'
import { poolCounts, summarize, scope } from '../src/evidence'
const fixture = () => loadTape(demo, 'Cloud9')
test('nickname lookup with Latin abbreviations, spacing, CJK and accents', () => {
  const inputs: Record<string, string> = {
    J4: 'JarvanIV',
    'j 4': 'JarvanIV',
    ＭＦ: 'MissFortune',
    tf: 'TwistedFate',
    Lb: 'Leblanc',
    aSol: 'AurelionSol',
    WW: 'Warwick',
    GP: 'Gangplank',
    Noc: 'Nocturne',
    Sej: 'Sejuani',
    Ali: 'Alistar',
    ez: 'Ezreal',
    TK: 'TahmKench',
    'J.4': 'JarvanIV',
    트페: 'TwistedFate',
    미포: 'MissFortune',
    猪妹: 'Sejuani',
    烬: 'Jhin',
    好運姐: 'MissFortune',
    セジュアニ: 'Sejuani',
    'ngô không': 'MonkeyKing',
    ルブラン: 'Leblanc',
    wr0ng: 'none',
  }
  for (const [q, id] of Object.entries(inputs)) {
    const ranked = Object.keys(byId)
      .filter((x) => searchRank(x, q) < 9)
      .sort((a, b) => searchRank(a, q) - searchRank(b, q))
    assert.equal(ranked[0] || 'none', id, q)
  }
  assert.equal(searchRank('Vi', 'vi'), 0)
  assert(searchRank('Viego', 'vi') < 9)
})
test('20 turns for both priorities and both map sides', () => {
  for (const blue of BOTH)
    for (const first of BOTH) {
      const s = create(['C9', 'FQ'], 5, first, blue)
      const rows = order(active(s).first)
      assert.equal(rows.length, 20)
      assert.equal(rows.map((x) => (x.team === first ? 'A' : 'B')).join(''), 'ABABABABBAABBABABAAB')
      assert.equal(rows.map((x) => x.kind[0]).join(''), 'bbbbbbppppppbbbbpppp')
      for (const team of BOTH)
        for (const kind of ['pick', 'ban'])
          assert.deepEqual(
            rows.filter((r) => r.team === team && r.kind === kind).map((r) => r.num),
            [1, 2, 3, 4, 5],
          )
    }
})
test('all retained games replay their own picks and bans under the data priority, both perspectives', () => {
  for (const m of games) {
    for (const side of BOTH) {
      const t = m.sides[side],
        s = loadTape(m, t.name, 20)
      validate(s)
      assert.equal(past(s).size, (m.n - 1) * 10)
      assert.deepEqual(picks(active(s), 0), t.picks)
      assert.deepEqual(picks(active(s), 1), m.sides[1 - side].picks)
      assert(sameTape(s))
      assert.equal(active(s).actions.length, 20)
      assert.deepEqual(new Set(active(s).actions), new Set(m.sides.flatMap((x) => [...x.picks, ...x.bans])))
      assert.equal(s.cutoff, matches.get(m.series)!.date)
    }
  }
})
test('C9 red first pick, actual closing sequence and regular ban reset', () => {
  let s = fixture()
  assert.equal(active(s).first, 0)
  assert.equal(active(s).blue, 1)
  assert.deepEqual(active(s).actions.slice(6), ['Gnar', 'Kalista', 'Renata', 'Jhin', 'Alistar', 'Akali'])
  assert.deepEqual(transcript(demo, s.teams).slice(16), ['DrMundo', 'Sejuani', 'Swain', 'Azir'])
  assert.deepEqual(score(s), [2, 2])
  assert(!past(s).has('Gnar'))
  assert(!past(s).has('Jhin'))
  assert(!canPlay(s, 'MonkeyKing'))
  assert(!canPlay(s, 'Locke'))
  assert(!canPlay(s, 'unknown'))
  assert(!canPlay(s, 'Gnar'))
  assert(!!referenceAction(s))
  s = play(s, referenceAction(s)!)
  const original = active(s).actions
  const prev = rewind(s, 12)
  assert.equal(active(prev).redo[0], original[12])
  s = play(prev, 'Swain')
  assert(!sameTape(s))
  assert(!referenceAction(s))
  assert(!canPlay(s, 'Swain'))
  assert.throws(() => play(s, 'Swain'))
  assert.throws(() => closeGame(s, 1))
})
test('BO3 and BO5 close on majority wins. Earlier branch releases future picks', () => {
  for (const cap of [3, 5] as const) {
    let s = create(['A', 'B'], cap)
    for (let i = 0; i < Math.ceil(cap / 2); i++) {
      for (let j = 0; j < 20; j++) s = play(s, Object.keys(byId).find((id) => canPlay(s, id))!)
      const pick = picks(active(s), 1)[0],
        ban = active(s).actions[0]
      s = closeGame(s, 1)
      if (!finished(s)) {
        s = advance(s, 1, 0)
        assert(!canPlay(s, pick))
        assert(canPlay(s, ban))
      }
    }
    assert(finished(s))
    assert.throws(() => advance(s, 1, 1))
    assert.equal(past(branch(s, 0, 12)).size, 0)
    validate(decode(encode(s)))
  }
})
test('explicit manual lanes win out over flex priors', () => {
  const s = fixture()
  assert.equal(alignment(picks(active(s), 0)).bot, 'Jhin')
  const x = pin(pin(s, 0, 'Gnar', 'bot'), 0, 'Jhin', 'top')
  const y = pin(x, 0, 'Gnar', 'top')
  assert.equal(active(y).pins.Jhin, 'bot')
  validate(y)
  assert.throws(() => pin(s, 1, 'Gnar', 'top'))
})
test('exact game tree and graph result agree for every enabled subset, both priority orders, every denial budget', () => {
  const s = fixture(),
    pool = [...new Set(s.book.pairs.flat())]
  for (let mask = 0; mask < 64; mask++) {
    const lines = s.book.pairs.filter((_, i) => mask & (1 << i))
    for (const first of BOTH)
      for (const denials of [0, 1, 2] as const)
        for (const b of combos(pool)) {
          const open = lines.filter((p) => p.every((x) => !b.includes(x)))
          const ids = pool.filter((x) => !b.includes(x))
          const fit = assess(lines, b, first, denials)
          const steals = (a: string[], limit: number) => [
            [],
            ...(limit ? a.map((x) => [x]) : []),
            ...(limit === 2 ? combos(a) : []),
          ]
          const ok =
            first === 0
              ? steals(ids, Math.min(1, denials)).every((lost) =>
                  open.some((p) => p.every((x) => !lost.includes(x))),
                )
              : ids.some((x) =>
                  steals(
                    ids.filter((y) => x !== y),
                    denials,
                  ).every((lost) => open.some((p) => p.includes(x) && p.every((y) => !lost.includes(y)))),
                )
          assert.equal(ok, fit.safe)
        }
  }
  assert.deepEqual(partners(availableLines(s.book), 'Swain'), ['Sejuani', 'Poppy'])
})
test('opposite order reverses the practice benefit', () => {
  const s = fixture(),
    r = rehearse(s, 0, 1),
    rev = rehearse(s, 1, 1)
  assert.deepEqual([r.open, r.total, r.safe, rev.safe], [19, 21, 5, 6])
  assert.deepEqual(
    r.extra.map((x) => [x.i, x.safe]),
    [
      [3, 13],
      [4, 7],
      [5, 6],
    ],
  )
  assert.deepEqual(
    rev.extra.map((x) => [x.i, x.safe]),
    [
      [4, 12],
      [5, 12],
      [3, 6],
    ],
  )
  const all = afterBans(s.book.pairs, r.universe, 0, 1)
  assert.equal(all.safe, 16)
  const gutted = play(play(play(s, 'Trundle'), 'Irelia'), 'Swain')
  assert.equal(trace(gutted).live.length, 0)
})
test('independent assignment beats the greedy choice and leaves blanks when needed', () => {
  assert.deepEqual(
    assignment([
      [9, 8],
      [8, 1],
    ]),
    [1, 0],
  )
  assert.deepEqual(
    assignment([
      [7, 6, 0],
      [4, 2, 0],
      [8, 5, 0],
    ]),
    [1, 2, 0],
  )
  assert.deepEqual(assignment([]), [])
})
test('all ten positions across five games use each champion once, respect pins and flag contradictions', () => {
  let s = create(['Cloud9', 'FlyQuest'], 5)
  const reports = BOTH.map((t) => poolCounts(s, t))
  s = setPlan(s, { game: 4, team: 0, role: 'jng' }, 'Sejuani')
  s = propose(s, reports, 'both')
  const ids = s.plans.flat(2).map((c) => c!.id)
  assert.equal(new Set(ids).size, 50)
  assert.equal(ids.length, 50)
  assert.deepEqual(issues(s), [])
  assert.equal(s.plans[4][0][1]?.id, 'Sejuani')
  const manual = clearSuggestions(s)
  assert.equal(manual.plans.flat(2).filter(Boolean).length, 1)
  assert.equal(issues(setPlan(manual, { game: 2, team: 1, role: 'sup' }, 'Sejuani'))[0].reason, 'repeated')
  const actual = fixture()
  assert.equal(projected(actual)[0].flat().filter(Boolean).length, 10)
  assert(
    issues(setPlan(actual, { game: 4, team: 1, role: 'jng' }, 'MonkeyKing')).some(
      (x) => x.reason === 'locked',
    ),
  )
  const fresh = create(['LocalA', 'LocalB'], 3)
  assert.equal(
    propose(
      fresh,
      BOTH.map((t) => poolCounts(fresh, t)),
      'both',
      true,
    )
      .plans.flat(2)
      .filter(Boolean).length,
    0,
  )
})
test('evidence ends at the series start and counts available games per champion', () => {
  const s = fixture(),
    m = scope('FlyQuest', s.cutoff)
  assert(m.every((x) => x.date < s.cutoff! && x.series !== demo.series))
  const seq = series.get(demo.series)!
  assert.equal(seq.length, 5)
  const stat = summarize('Cloud9', seq)
  assert.equal(stat.map.get('Gnar')?.ready, 5)
  assert.equal(stat.map.get('Sion')?.ready, 1)
  assert.equal(stat.map.get('Gnar')?.first, 1)
  assert.equal(priors.get(demo.id)!.size, 40)
  assert.equal(historical(demo, 'FlyQuest').picks[3], 'DrMundo')
  assert.equal(ROLES.length, 5)
})
test('import fails closed on duplicate, invalid picks, wrong roster or future result', () => {
  const s = fixture()
  assert.deepEqual(decode(encode(s)), s)
  for (const broken of [
    change(s, (g) => g.actions.push('Gnar')),
    change(s, (g) => g.actions.push('MonkeyKing')),
    change(s, (g) => g.actions.push('toString')),
    change(s, (g) => (g.result = 0)),
    { ...s, teams: ['bad', 'bad'] },
    { ...s, games: [] },
    { ...s, format: 1 },
    { ...s, plans: [] },
    { ...s, book: { ...s.book, enabled: [] } },
  ])
    assert.throws(() => decode(JSON.stringify({ version: 'last-two/1', series: broken })))
  assert.throws(() => decode('{}'))
  assert.throws(() => decode('xxx'))
})
