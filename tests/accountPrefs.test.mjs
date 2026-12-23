import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
const { cleanUpdates } = createRequire(import.meta.url)('../server/services/accountPrefs.cjs')

test('every step of the animations setting is saved, anything else is not', () => {
  for (const motion of ['full', 'light', 'reduce', 'none']) assert.deepEqual(cleanUpdates({ motion }, new Set()).updates, { motion })
  assert.ok(cleanUpdates({ motion: 'fast' }, new Set()).error)
})
