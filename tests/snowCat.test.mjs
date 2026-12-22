import assert from 'node:assert/strict'
import test from 'node:test'

import { isSnowy, quietTime } from '../src/lib/snowCat.js'

test('snow only falls in winter, and not before someone was away for a while', () => {
  assert.deepEqual([...Array(12).keys()].filter((month) => isSnowy(new Date(2026, month, 15))), [0, 1, 11])
  assert.equal(quietTime(() => 0), 90_000)
  assert.ok(quietTime(() => 0.999) < 300_000)
})
