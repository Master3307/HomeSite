import assert from 'node:assert/strict'
import test from 'node:test'

import { edgesOf, isSeen } from '../src/lib/catPerch.js'

const NONE = 'rgba(0, 0, 0, 0)'
const plain = { backgroundColor: NONE, backgroundImage: 'none', borderTopLeftRadius: '0px' }
for (const side of ['Top', 'Bottom', 'Left']) Object.assign(plain, { [`border${side}Width`]: '0px', [`border${side}Style`]: 'none', [`border${side}Color`]: NONE })
const line = (...sides) => Object.assign({}, ...sides.map((side) => ({ [`border${side}Width`]: '1px', [`border${side}Style`]: 'solid', [`border${side}Color`]: 'color(srgb 1 1 1 / 0.12)' })))
const size = { width: 400, height: 200 }

test('reads whether a colour can be seen', () => {
  for (const color of [NONE, 'transparent', 'color(srgb 1 1 1 / 0)', 'oklab(0.5 0.1 0.1 / 0.01)']) assert.equal(isSeen(color), false, color)
  for (const color of ['rgb(0, 0, 0)', 'rgba(0, 0, 0, 0.1)', 'color(srgb 1 1 1 / 0.12)', 'oklab(0.5 0.1 0)']) assert.equal(isSeen(color), true, color)
})

test('the cat sits on cards and lines, not on buttons or plain areas', () => {
  assert.deepEqual(edgesOf(plain, size), [])
  assert.deepEqual(edgesOf({ ...plain, ...line('Top') }, size), ['top'])
  assert.deepEqual(edgesOf({ ...plain, ...line('Bottom') }, size), ['bottom'])
  assert.deepEqual(edgesOf({ ...plain, ...line('Top', 'Bottom', 'Left') }, size), ['top', 'bottom'])
  const filled = { ...plain, backgroundColor: 'rgb(40, 30, 60)', borderTopLeftRadius: '16px' }
  assert.deepEqual(edgesOf(filled, size), ['top', 'bottom'])
  assert.deepEqual(edgesOf(filled, { width: 400, height: 40 }), []) // a button
  assert.deepEqual(edgesOf({ ...filled, borderTopLeftRadius: '0px' }, size), []) // a page's background
  assert.deepEqual(edgesOf({ ...filled, borderTopLeftRadius: '0px' }, { width: 400, height: 1 }), ['top']) // a divider
  assert.deepEqual(edgesOf(filled, { width: 60, height: 60 }), []) // a picture
})
