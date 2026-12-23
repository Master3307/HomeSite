import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
const { cleanUpdates } = createRequire(import.meta.url)('../server/services/accountPrefs.cjs')

test('every step of the animations setting is saved, anything else is not', () => {
  for (const motion of ['full', 'light', 'reduce', 'none']) assert.deepEqual(cleanUpdates({ motion }, new Set()).updates, { motion })
  assert.ok(cleanUpdates({ motion: 'fast' }, new Set()).error)
})

test('the winter settings are saved, broken parts become the defaults', () => {
  const winter = { snow: 'off', amount: 1, speed: 5, size: 2, opacity: 4, settle: false, christmas: false }
  assert.deepEqual(cleanUpdates({ winter }, new Set()).updates, { winter })
  assert.deepEqual(cleanUpdates({ winter: { snow: 'heavy', amount: 99, speed: '4' } }, new Set()).updates.winter, { snow: 'auto', amount: 3, speed: 3, size: 3, opacity: 3, settle: true, christmas: true })
})
