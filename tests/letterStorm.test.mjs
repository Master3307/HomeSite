import assert from 'node:assert/strict'
import test from 'node:test'

import { drift, shapeOf } from '../src/lib/letterPhysics.js'
import { mixText } from '../src/lib/letterStorm.js'

const noise = () => '#'

test('a word turns from its first letter to its last and ends exactly right', () => {
  assert.equal(mixText('Settings', 'Einstellungen', 0, () => 'S'), 'Settings')
  assert.equal(mixText('Settings', 'Einstellungen', 1, noise), 'Einstellungen')
  assert.equal(mixText('Über uns', 'Us', 1, noise), 'Us')
  const half = mixText('aaaaaaaaaa', 'bbbbbbbbbb', 0.5, noise)
  assert.match(half, /^b+#+a+$/)
})

test('before its turn the old text stands, a new one is noise with its spaces', () => {
  assert.equal(mixText('Hello you', 'Hallo du', -1, noise), 'Hello you')
  assert.equal(mixText(null, 'Hallo du!', -1, noise), '##### ##!')
})

/* A letter C, open to the right: 20 × 20 in a 40 × 40 picture, strokes 4 thick. And a small block. */
const picture = (inked) => shapeOf(Uint8Array.from({ length: 1600 }, (_, i) => (inked(i % 40, Math.floor(i / 40)) ? 255 : 0)), 40, 20)
const C = picture((x, y) => x >= 10 && x < 30 && y >= 10 && y < 30 && (x < 14 || y < 14 || y >= 26))
const BLOCK = picture((x, y) => x >= 17 && x < 23 && y >= 17 && y < 23)
const letter = (shape, x, y, vx = 0, vy = 0) => ({ shape, size: 40, x, y, vx, vy, turn: 0, spin: 0, cruise: 1000, age: 9, free: true })

test('letters bump where they are drawn, not around themselves', () => {
  // The C's back is at x = 100, its middle stays open.
  const c = letter(C, 100 + (C.offset[0] + 0.5) * 40, 100 + C.offset[1] * 40)
  const inside = letter(BLOCK, 122, 100)
  drift([c, inside], 0.001, 400, 300)
  assert.deepEqual([inside.vx, c.vx], [0, 0], 'in the opening nothing touches')
  const flying = letter(BLOCK, 122, 100, -100)
  for (let i = 0; i < 30; i += 1) drift([c, flying], 0.016, 400, 300)
  assert.ok(flying.vx > c.vx && c.vx < 0, 'it goes in and bounces off the back')
})

test('without gravity they keep going, turn when hit at the side and stay in the window', () => {
  const [a, b] = [letter(C, 60, 100, 80), letter(C, 160, 112, -80)]
  for (let i = 0; i < 60; i += 1) drift([a, b], 0.016, 400, 300)
  assert.ok(a.vx < 0 && b.vx > 0)
  assert.ok(a.spin !== 0 && b.spin !== 0)
  for (let i = 0; i < 3000; i += 1) drift([a, b], 0.016, 400, 300)
  for (const { x, y, vx, vy } of [a, b]) {
    assert.ok(x > 0 && x < 400 && y > 0 && y < 300)
    assert.ok(Math.hypot(vx, vy) > 0 && Math.hypot(vx, vy) < 200)
  }
})
