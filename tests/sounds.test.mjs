import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'

import { readPrefs } from '../src/lib/prefs.js'
import { gainOf, tapOf } from '../src/lib/sounds.js'

const { cleanUpdates } = createRequire(import.meta.url)('../server/services/accountPrefs.cjs')

test('sounds are on until switched off, and broken values become the default', () => {
  const stored = (value) => (globalThis.localStorage = { getItem: () => JSON.stringify(value) })
  stored({})
  assert.deepEqual(readPrefs().sounds, { ui: true, cat: true, volume: 3 })
  stored({ sounds: { ui: false, volume: 9 } })
  assert.deepEqual(readPrefs().sounds, { ui: false, cat: true, volume: 3 })
  assert.equal(gainOf(5), 1)
  assert.ok(gainOf(1) < 0.05)
})

test('the account keeps them', () => {
  assert.deepEqual(cleanUpdates({ sounds: { ui: false, cat: true, volume: 5, x: 1 } }, new Set()).updates, { sounds: { ui: false, cat: true, volume: 5 } })
  assert.equal(cleanUpdates({ sounds: { volume: 80 } }, new Set()).updates.sounds.volume, 3)
  assert.ok(cleanUpdates({ sounds: 'off' }, new Set()).error)
})

test('the tap is tiny, starts softly and ends in silence', () => {
  const tap = tapOf(48_000)
  assert.ok(tap.length <= 48_000 * 0.03)
  assert.ok(Math.abs(tap[0]) < 0.001 && Math.abs(tap.at(-1)) < 0.001)
  assert.ok(tap.every((sample) => Math.abs(sample) <= 1))
  assert.ok(tap.some((sample) => Math.abs(sample) > 0.3))
})
