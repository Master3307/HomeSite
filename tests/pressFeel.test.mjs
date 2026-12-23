import assert from 'node:assert/strict'
import test from 'node:test'

import { pressedScale } from '../src/lib/pressFeel.js'

test('a pressed button gives way a few pixels, whatever its size', () => {
  assert.equal(pressedScale(32, 32).toFixed(3), '0.930')
  assert.ok(Math.abs(700 * (1 - pressedScale(700, 60)) - 7) < 1e-9)
  assert.equal(pressedScale(0, 0).toFixed(3), '0.930')
})
