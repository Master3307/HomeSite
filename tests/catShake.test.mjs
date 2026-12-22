import assert from 'node:assert/strict'
import test from 'node:test'

import { createShakeMeter } from '../src/lib/catShake.js'

/* The strongest level while swinging `width` px to and fro `perSecond` times for two seconds. */
function shake(width, perSecond, view) {
  const add = createShakeMeter(view)
  let most = 0
  for (let ms = 0; ms <= 2000; ms += 16) most = Math.max(most, add(500 + (width / 2) * Math.sin((ms / 1000) * perSecond * Math.PI * 2), 300, ms + 1))
  return most
}

test('the rougher the shaking, the higher the level', () => {
  assert.equal(shake(120, 3), 1)
  assert.equal(shake(400, 4), 2)
  assert.equal(shake(700, 5), 3)
  // Less room on a phone.
  assert.equal(shake(220, 6, 390), 3)
})

test('dragging it somewhere is not shaking', () => {
  const add = createShakeMeter()
  for (let ms = 0; ms <= 1000; ms += 16) assert.equal(add(ms * 5, 300 + Math.sin(ms / 20) * 6, ms + 1), 0)
  assert.equal(shake(10, 8), 0)
  assert.equal(shake(300, 0.5), 0)
})
