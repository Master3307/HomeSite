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

test("the lobby cat's own clothes are saved, only item ids count", () => {
  assert.deepEqual(cleanUpdates({ catOutfit: { skin: '751', hat: 204, bongos: null, name: 'x' } }, new Set()).updates.catOutfit, { skin: '751', hat: '204', bongos: null })
  assert.deepEqual(cleanUpdates({ catOutfit: { skin: '../x' } }, new Set()).updates.catOutfit, { skin: null, hat: null, bongos: null })
  assert.deepEqual(cleanUpdates({ catOutfit: null }, new Set()).updates, { catOutfit: null })
  assert.ok(cleanUpdates({ catOutfit: 'santa' }, new Set()).error)
})

test('the futuristic look can only be kept once it is unlocked', () => {
  const save = (future) => cleanUpdates({ future }, new Set()).updates?.future
  assert.deepEqual(save({ unlocked: true, on: true, seen: true, x: 1 }), { unlocked: true, on: true, seen: true })
  assert.deepEqual(save({ on: true }), { unlocked: false, on: false, seen: false })
  assert.equal(save(true), undefined)
})
