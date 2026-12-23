import assert from 'node:assert/strict'
import test from 'node:test'

import { adventCandles, favoriteRoom, holidayOf, isUsualHour, noteHour, noteRoom } from '../src/lib/lobbyCatBrain/habits.js'
import { ENTRANCES, notNow, pickEntrance } from '../src/lib/catEntrance.js'
import { along } from '../src/lib/catMoves.js'

test('knows the room someone likes most, once it is clear', () => {
  const memory = {}
  for (let i = 0; i < 7; i += 1) noteRoom(memory, 'maps')
  assert.equal(favoriteRoom(memory), null)
  assert.equal(noteRoom(memory, 'maps'), 8)
  assert.equal(favoriteRoom(memory), 'maps')
  for (let i = 0; i < 5; i += 1) noteRoom(memory, 'dash')
  assert.equal(favoriteRoom(memory), null)
  assert.equal(favoriteRoom({}), null)
})

test('knows when someone usually comes, across midnight too', () => {
  const memory = {}
  for (let i = 0; i < 9; i += 1) noteHour(memory, i % 2 ? 23 : 0)
  assert.equal(isUsualHour(memory, 0), false) // too early to tell
  noteHour(memory, 14)
  assert.equal(isUsualHour(memory, 0), true)
  assert.equal(isUsualHour(memory, 14), false)
  assert.equal(isUsualHour({}, 14), false)
})

test('Advent and the holidays', () => {
  // 2026: the Sundays are 29 November, 6, 13 and 20 December.
  assert.equal(adventCandles(new Date(2026, 10, 28)), 0)
  assert.equal(adventCandles(new Date(2026, 10, 29)), 1)
  assert.equal(adventCandles(new Date(2026, 11, 5)), 1)
  assert.equal(adventCandles(new Date(2026, 11, 6)), 2)
  assert.equal(adventCandles(new Date(2026, 11, 22)), 4)
  assert.equal(adventCandles(new Date(2026, 11, 24)), 0)
  // 2028: Christmas Eve is the fourth Sunday itself.
  assert.equal(adventCandles(new Date(2028, 11, 23)), 3)
  assert.equal(holidayOf(new Date(2026, 11, 22)), 'advent')
  assert.equal(holidayOf(new Date(2026, 11, 24)), 'christmas')
  assert.equal(holidayOf(new Date(2027, 0, 1)), 'newYear')
  assert.equal(holidayOf(new Date(2026, 9, 31)), 'halloween')
  assert.equal(holidayOf(new Date(2026, 6, 1)), null)
})

test('never enters the same way twice in a row', () => {
  for (const last of ENTRANCES) for (const at of [0, 0.3, 0.6, 0.999]) assert.notEqual(pickEntrance(last, () => at), last)
  assert.ok(ENTRANCES.includes(pickEntrance(null, () => 0.999)))
  for (let at = 0; at < 1; at += 0.01) assert.notEqual(pickEntrance(null, () => at, ['zombie']), 'zombie')
  assert.deepEqual(notNow(new Date(2026, 11, 22)), ['pumpkin'])
  assert.deepEqual(notNow(new Date(2026, 9, 30)), ['sled'])
  assert.deepEqual(notNow(new Date(2026, 5, 1)), ['sled', 'pumpkin'])
})

test('the swing goes smoothly through every point of its path', () => {
  const path = [[0, 1], [4, 2], [5, 9], [5, 9]]
  assert.deepEqual(path.map((_, i) => along(path, i / 3)), path)
  const [x] = along(path, 0.5)
  assert.ok(x > 4 && x < 5.5)
})
