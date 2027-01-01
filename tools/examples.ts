/** Four reproducible, editable coaching worksheets. These are not team playbooks. */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { demo, series } from '../src/data'
import { loadTape, type Series } from '../src/draft'
import { commonCases, swapEarlier } from '../src/branches'
import { rehearse } from '../src/lasttwo'
import { issues, projected, propose } from '../src/planner'
import { poolCounts } from '../src/evidence'
import { holdPair } from '../src/forecast'
import { encode, decode } from '../src/validate'

const original = loadTape(demo, 'Cloud9', 12)
const drill = structuredClone(original)
drill.book.enabled[3] = true
const swapped = swapEarlier(original, 'MonkeyKing', 'Sejuani')
const compare = commonCases(original, swapped)
const gameOne = loadTape(series.get(demo.series)![0], 'Cloud9', 0)
const reserved = holdPair(gameOne, 4, gameOne.book.pairs[0])
const plan = propose(reserved, [poolCounts(reserved, 0), poolCounts(reserved, 1)], 'both')
const full = projected(plan)
  .flat(2)
  .flatMap((x) => (x ? [x.id] : []))
assert.deepEqual([full.length, new Set(full).size, issues(plan).length], [50, 50, 0])
assert.deepEqual([compare.before.safe, compare.after.safe, compare.after.total], [3, 1, 15])
const baseline = rehearse(original, 0, 1),
  extended = rehearse(drill, 0, 1)
assert.deepEqual([baseline.open, baseline.safe, extended.safe, extended.total], [19, 5, 13, 21])
assert.deepEqual(extended.universe, baseline.universe)
const out = new URL('../samples/', import.meta.url)
await mkdir(out, { recursive: true })
async function save(id: string, source: Series, title: string, notes: string) {
  const file = encode({ ...source, title, notes })
  assert.equal(encode(decode(file)), file)
  await writeFile(new URL(id + '.json', out), file + '\n')
}
await save(
  '01-c9-g5',
  original,
  'C9 vs FLY · G5 · Turn 12',
  'If they ban Poppy and Trundle, try denying Swain. Which pair can we still finish? Only the draft prefix is historical. The practice lines are examples.',
)
await save(
  '02-vi-lissandra',
  drill,
  'C9 vs FLY · Additional drill',
  'Try the same Poppy and Trundle bans, then deny Swain again. Practice Vi + Lissandra as a fallback. Check prior role counts before committing scrim time.',
)
await save(
  '03-sejuani-g4',
  swapped,
  'C9 vs FLY · Sejuani in G4',
  'What if we picked Sejuani in G4 instead of Wukong? This branch holds the score and every other action fixed. It covers 1 of 15 shared ban pairs, down from 3.',
)
await save(
  '04-reserve-g5',
  plan,
  'C9 vs FLY · Five-game rehearsal',
  'This is a plan, not a replay. Keep Sejuani and Swain for G5. Try moving either into an earlier game and inspect the conflict before applying a replacement.',
)
console.log('4 round-trip plans checked · 5 → 13 of 21 · matched 3 → 1 of 15 · 50 distinct slots')
