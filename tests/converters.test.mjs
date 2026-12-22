import assert from 'node:assert/strict'
import test from 'node:test'

import { CONVERTER_KINDS, convertKind, INGREDIENTS, READ_KINDS, readKind, startOf, unitsOf } from '../src/lib/converters.js'
import { unitTable } from '../src/lib/dashMath.js'

const near = (value, expected, within = 0.01) => assert.ok(Math.abs(value - expected) <= within, `${value} is not ${expected}`)

test('every kind of the calculator is in the list, none twice', () => {
  assert.equal(new Set(CONVERTER_KINDS).size, CONVERTER_KINDS.length)
  for (const kind of Object.keys(unitTable())) assert.ok(CONVERTER_KINDS.includes(kind), kind)
})

test('every unit goes to every other and back', () => {
  for (const kind of CONVERTER_KINDS.filter((id) => !['currency', 'text', ...READ_KINDS].includes(id))) {
    const units = unitsOf(kind)
    assert.ok(units.length > 1, kind)
    for (const id of startOf(kind)) assert.ok(units.some((unit) => unit.id === id), `${kind} starts with ${id}`)
    for (const { id: from } of units) for (const { id: to } of units) near(convertKind(convertKind(12.5, kind, from, to), kind, to, from), 12.5, 1e-6)
  }
})

test('known values', () => {
  near(convertKind(5, 'fuel', 'l100', 'mpgus'), 47.04)
  near(convertKind(20, 'fuel', 'kml', 'l100'), 5)
  near(convertKind(1, 'cooking', 'cup', 'g', { ingredient: 'sugar' }), 200, 1)
  near(convertKind(250, 'cooking', 'g', 'ml', { ingredient: 'water' }), 250)
  near(convertKind(100, 'glucose', 'mgdl', 'mmol'), 5.55)
  near(convertKind(42, 'shoes', 'eu', 'cm'), 27)
  near(convertKind(42, 'shoes', 'eu', 'usm'), 9, 0.25)
  assert.ok(Object.values(INGREDIENTS).every((density) => density > 0.2 && density < 2))
  assert.ok(!Number.isFinite(convertKind(0, 'fuel', 'l100', 'mpgus')))
  assert.ok(Number.isNaN(convertKind(1, 'fuel', 'l100', 'nope')))
})

test('numbers, colours, dates and coordinates in every writing', () => {
  const read = (kind, text, options) => Object.fromEntries(readKind(kind, text, options).map((row) => [row.id, row.value]))
  assert.equal(read('numbers', '255')[16], 'FF')
  assert.equal(read('numbers', '0b101')[10], '5')
  assert.equal(read('numbers', 'MMXXVI')[10], '2026')
  assert.equal(read('numbers', 'ff')[10], '255')
  assert.equal(read('numbers', '0.375').fraction, '3/8')
  assert.equal(read('numbers', '1 1/2').percent, '150 %')
  assert.equal(read('color', '#ff0000').rgb, 'rgb(255, 0, 0)')
  assert.equal(read('color', 'ff0000').hex, '#ff0000')
  assert.equal(read('moment', '1700000000').iso, '2023-11-14T22:13:20.000Z')
  assert.equal(read('moment', '1700000000000').unix, '1700000000')
  assert.equal(read('moment', '2023-11-14T22:13:20Z').unix, '1700000000')
  assert.equal(read('coords', "52°31'12\"N 13°24'18\"E").decimal, '52.52, 13.405')
  for (const kind of READ_KINDS) {
    assert.deepEqual(readKind(kind, ''), [])
    assert.deepEqual(readKind(kind, '¿?'), [])
  }
})
