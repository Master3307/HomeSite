import assert from 'node:assert/strict'
import test from 'node:test'

import { tapTotals } from '../src/lib/tapTotals.js'

const totals = (total, mine = null) => ({ total, mine, myPets: mine, pets: { total } })
const start = { server: null, extra: { tap: 0, pet: 0 }, shown: {} }

test('a late, older total does not freeze the counters', () => {
  let state = tapTotals(start, { server: totals(100, 10) })
  state = tapTotals(state, { extra: { tap: 20, pet: 20 } })
  state = tapTotals(state, { server: totals(120, 30), extra: { tap: 0, pet: 0 } })
  state = tapTotals(state, { server: totals(100, 10) }) // read before the batch, arrives after it
  state = tapTotals(state, { extra: { tap: 1, pet: 1 } })
  assert.deepEqual(state.shown, { taps: 121, pets: 121, myTaps: 31, myPets: 31 })
})

test("everyone else's taps are added, guests have no own count", () => {
  let state = tapTotals(start, { server: totals(100) })
  state = tapTotals(state, { server: totals(140) })
  assert.deepEqual(state.shown, { taps: 140, pets: 140, myTaps: null, myPets: null })
})
