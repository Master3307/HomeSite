import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clump, pressed, roomOver, settle, soften } from '../src/lib/snowPile.js'

test('settled snow stays away from what is above it, in soft slopes', () => {
  const text = { left: 80, right: 160, top: 70, bottom: 92 }
  const room = roomOver([text], 0, 100, 60, 11)
  assert.equal(room[0], 11)
  assert.equal(room[28], 5) // 8 px up to the text, 3 of them stay free
  assert.equal(room[59], 11)
  const soft = soften(room, 2)
  assert.ok(soft[17] > 5 && soft[17] < 11)
  for (let i = 1; i < soft.length; i++) assert.ok(Math.abs(soft[i] - soft[i - 1]) <= 2)
  // Something right on the edge leaves none, what's below it doesn't matter.
  assert.equal(roomOver([{ ...text, bottom: 130 }], 0, 100, 60, 11)[28], 0)
  assert.equal(roomOver([{ ...text, top: 100, bottom: 130 }], 0, 100, 60, 11)[28], 11)
})

test('it starts as clumps, ends up everywhere and makes room quickly', () => {
  const bumps = [-1, -0.5, 0, 0.5, 1]
  const covered = (share) => bumps.filter((bump) => clump(share, bump) > 0).length
  assert.equal(covered(0), 1)
  assert.ok(covered(0.15) < 5)
  assert.equal(covered(0.6), 5)
  for (const bump of bumps) for (let share = 0.1; share <= 1; share += 0.1) assert.ok(clump(share, bump) >= clump(share - 0.1, bump))
  assert.ok(settle(11, 0, 1) < 1)
  assert.ok(settle(0, 11, 1) < 1)
})

test('what snowballs leave adds up, but never past the deepest', () => {
  let height = 0
  for (let i = 0; i < 20; i++) height = pressed(height, 11, 4, 0)
  assert.ok(height > 3 && height < 9)
  for (let i = 0; i < 5000; i++) height = pressed(height, 11, 4, 0)
  assert.ok(height <= 11)
  assert.ok(pressed(0, 11, 4, 60) < 0.01)
})
