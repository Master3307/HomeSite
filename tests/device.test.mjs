import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleanDevice, isWeak, levelOf, stutters } from '../src/lib/device.js'

test('a device starts on automatic, but keeps what was chosen while it was synced', () => {
  assert.equal(cleanDevice(null).motion, 'auto')
  assert.equal(cleanDevice(null, 'full').motion, 'auto')
  assert.equal(cleanDevice(null, 'none').motion, 'none')
  assert.equal(cleanDevice({ motion: 'full' }, 'none').motion, 'full')
  assert.equal(cleanDevice({ motion: 'broken', level: 'broken' }).motion, 'auto')
})

test('what was measured only counts on automatic', () => {
  assert.equal(levelOf(cleanDevice({ motion: 'auto', level: 'light' })), 'light')
  assert.equal(levelOf(cleanDevice({ motion: 'full', level: 'light' })), 'full')
  assert.equal(levelOf(cleanDevice(null)), 'full')
})

test('weak devices and stutters are told from good ones', () => {
  assert.ok(!isWeak({ sum: 10, software: false }))
  assert.ok(isWeak({ sum: 60, software: false }))
  assert.ok(isWeak({ sum: 5, software: true }))
  assert.ok(isWeak({ sum: 10, software: false, cores: 2 }))
  assert.ok(!stutters(Array(180).fill(16.7)))
  assert.ok(!stutters(Array(100).fill(20)))
  assert.ok(stutters(Array(40).fill(37)))
  // LibreWolf's clock only knows whole 16.7 ms.
  assert.ok(!stutters(Array.from({ length: 90 }, (_, i) => (i % 12 ? 16.7 : 33.4))))
  // One hiccup, or a window that wasn't drawn meanwhile.
  assert.ok(!stutters([...Array(100).fill(17), 400]))
  assert.ok(!stutters([...Array(40).fill(80), 5000]))
})
