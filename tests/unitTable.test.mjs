import assert from 'node:assert/strict'
import test from 'node:test'

import { convertUnit, unitTable } from '../src/lib/dashMath.js'

test('every unit converts to every other of its kind and back', () => {
  for (const [dimension, units] of Object.entries(unitTable())) {
    assert.equal(new Set(units.map((unit) => unit.id)).size, units.length, dimension)
    for (const from of units) {
      for (const to of units) {
        const there = convertUnit(12.5, dimension, from.id, to.id)
        const back = convertUnit(there, dimension, to.id, from.id)
        assert.ok(Math.abs(back - 12.5) < 1e-9 * 12.5 + 1e-9, `${dimension}: ${from.id} -> ${to.id}`)
      }
    }
  }
})

test('known values, and unknown units', () => {
  assert.equal(convertUnit(1, 'length', 'mi', 'm'), 1609.344)
  assert.ok(Math.abs(convertUnit(-40, 'temperature', 'degc', 'degf') + 40) < 1e-9)
  assert.ok(Math.abs(convertUnit(0, 'temperature', 'k', 'degc') + 273.15) < 1e-9)
  assert.ok(Number.isNaN(convertUnit(1, 'length', 'm', 'nope')))
  assert.ok(Number.isNaN(convertUnit(1, 'nope', 'm', 'm')))
})
