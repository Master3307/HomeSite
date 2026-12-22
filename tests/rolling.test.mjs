import assert from 'node:assert/strict'
import test from 'node:test'

import { ROLL_MS, rollDuration, rollStep } from '../src/lib/rolling.js'

test('clocks roll up over 59, countdowns roll down through 00', () => {
  assert.equal(rollStep('59', '00'), 1)
  assert.equal(rollStep('00', '59'), -1)
  assert.equal(rollStep('09', '10'), 1)
  assert.equal(rollStep('10', '09'), -1)
})

test('counters follow the value, separators and jumps included', () => {
  assert.equal(rollStep('21,339', '21,340'), 1)
  assert.equal(rollStep('9,999', '10,000'), 1)
  assert.equal(rollStep('120', '87'), -1)
})

test('a digit never rolls longer than it has', () => {
  assert.equal(rollDuration(5000), ROLL_MS)
  assert.equal(rollDuration(100), 80)
})
