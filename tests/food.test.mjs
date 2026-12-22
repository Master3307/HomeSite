import assert from 'node:assert/strict'
import { test } from 'node:test'

import { amount, byMeal, foodName, kcalOf, mealAt, shiftDay, timeFor } from '../src/lib/food.js'

test('the meal by the hour, after midnight still the evening', () => {
  const at = (h, m = 0) => mealAt(new Date(2026, 0, 5, h, m))
  assert.deepEqual([at(2), at(7), at(11), at(12), at(16), at(19), at(23)], ['evening_snack', 'breakfast', 'morning_snack', 'lunch', 'afternoon_snack', 'dinner', 'evening_snack'])
})

test('days, amounts, names and unknown calories', () => {
  assert.equal(shiftDay('2026-03-01', -1), '2026-02-28')
  assert.equal(new Date(timeFor('2026-03-29', 'lunch')).getDate(), 29)
  assert.deepEqual([amount('150 g'), amount('1,5'), amount('0'), amount('a'), amount('-2')], [150, 1.5, null, null, null])
  assert.equal(foodName({ de: 'Apfel', en: 'Apple' }, 'de-DE'), 'Apfel')
  assert.equal(foodName({ de: 'Apfel', en: null }, 'uk'), 'Apfel')
  assert.equal(kcalOf({ per100g: { kcal: 52 } }, 150), 78)
  assert.equal(kcalOf({ per100g: { kcal: null } }, 150), null)
  assert.deepEqual(byMeal([{ meal: 'dinner' }, { meal: 'breakfast' }]).map((one) => one.meal), ['breakfast', 'dinner'])
})
