import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clump, corner, crest, pressed, reaches, roomOver, rounded, settle, soften, thaw } from '../src/lib/snowPile.js'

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

test('a full pile has round shoulders and no flat top', () => {
  const ramp = Array.from({ length: 5 }, (_, i) => rounded(i * 2.8, 11))
  assert.equal(ramp[0], 0)
  assert.equal(ramp[4], 11)
  // Never a straight line: each step up is smaller than the one before.
  for (let i = 2; i < ramp.length; i++) assert.ok(ramp[i] - ramp[i - 1] < ramp[i - 1] - ramp[i - 2])
  assert.ok(crest(1) === 1 && crest(-1) < 0.75 && crest(-6) === crest(-1))
})

test('it starts as clumps, ends up everywhere and makes room quickly', () => {
  const bumps = [-1, -0.5, 0, 0.5, 1]
  const covered = (share) => bumps.filter((bump) => clump(share, bump) > 0).length
  assert.equal(covered(0), 1)
  assert.ok(covered(0.15) < 5)
  assert.equal(covered(0.6), 5)
  for (const bump of bumps) for (let share = 0.1; share <= 1; share += 0.1) assert.ok(clump(share, bump) >= clump(share - 0.1, bump))
  assert.ok(settle(11, 0, 1, 1, true) < 1)
  // Melting takes its time.
  assert.ok(settle(11, 0, 1) > 10)
  assert.ok(settle(0, 11, 1) < 1)
})

test('hollows melt into it, somewhere else and at another time in every drift', () => {
  const along = (age, wave = [1, 3, 5]) => Array.from({ length: 300 }, (_, i) => thaw(i * 4, age, wave))
  for (const age of [0, 300, 1500]) {
    const melted = along(age)
    assert.ok(melted.every((share) => share >= 0 && share <= 1))
    assert.ok(Math.max(...melted) - Math.min(...melted) > 0.3)
  }
  const most = (a, b) => Math.max(...a.map((share, i) => Math.abs(share - b[i])))
  assert.ok(most(along(0), along(400)) > 0.2)
  // Too slow to see it move.
  assert.ok(most(along(400), along(403)) < 0.03)
})

test('when a falling flake gets somewhere', () => {
  assert.equal(reaches(500, 1000, 20_000, 4000), 6000)
  // Already past it: the next time round, however often it fell.
  assert.equal(reaches(500, 1000, 20_000, 12_000), 18_000)
  assert.equal(reaches(500, 1000, 20_000, 64_000), 6000)
})

test('what snowballs leave adds up, but never past the deepest', () => {
  let height = 0
  for (let i = 0; i < 20; i++) height = pressed(height, 11, 4, 0)
  assert.ok(height > 3 && height < 9)
  for (let i = 0; i < 5000; i++) height = pressed(height, 11, 4, 0)
  assert.ok(height <= 11)
  assert.ok(pressed(0, 11, 4, 60) < 0.01)
})

test('the edge under the snow follows round and cut corners', () => {
  const [round, cut] = [{ size: 20, cut: false }, { size: 20, cut: true }]
  assert.deepEqual([corner(0, round), corner(20, round), corner(0, cut), corner(20, cut)], [20, 0, 20, 0])
  assert.equal(corner(10, cut), 10)
  assert.ok(corner(10, round) < 3)
  assert.equal(corner(0, { size: 0, cut: false }), 0)
})
