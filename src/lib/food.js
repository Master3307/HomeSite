/*
 * Small pure helpers for the food widget (components/dash/widgetsFood.jsx);
 * the diary itself is a connected Food Tracker. Tested in tests/food.test.mjs.
 */

export const MEALS = ['breakfast', 'morning_snack', 'lunch', 'afternoon_snack', 'dinner', 'evening_snack']

/** The meal it probably is, by the hour (after midnight it's still the evening). */
export function mealAt(date = new Date()) {
  const hour = date.getHours() + date.getMinutes() / 60
  if (hour < 4 || hour >= 21) return 'evening_snack'
  if (hour < 10) return 'breakfast'
  if (hour < 11.5) return 'morning_snack'
  if (hour < 14.5) return 'lunch'
  if (hour < 17) return 'afternoon_snack'
  return 'dinner'
}

/** A time for something logged on a day that's over: that meal's usual hour, there. */
const USUAL = { breakfast: 8, morning_snack: 10, lunch: 12, afternoon_snack: 15, dinner: 18, evening_snack: 21 }
export function timeFor(day, meal) {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date, USUAL[meal] ?? 12, 30).toISOString()
}

export function shiftDay(day, by) {
  return new Date(Date.parse(`${day}T12:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10)
}

/** A food's name in the visitor's language, else English, German, whatever there is. */
export function foodName(names, language = 'en') {
  const all = names ?? {}
  return all[language.slice(0, 2)] || all.en || all.de || Object.values(all).find(Boolean) || ''
}

/** "150", "150g", "1.5", "1,5" as a number (null when it isn't one). */
export function amount(text) {
  const match = /^\s*(\d{1,5}(?:[.,]\d{1,2})?)\s*(?:g|ml)?\s*$/i.exec(String(text ?? ''))
  const value = match ? Number(match[1].replace(',', '.')) : 0
  return value > 0 ? value : null
}

/** Calories of an amount; null when the food's calories aren't known (never 0). */
export function kcalOf(food, grams) {
  const per = food?.per100g?.kcal ?? food?.per100g?.energyKcal
  return Number.isFinite(per) && grams ? Math.round((per * grams) / 100) : null
}

/** The day's entries by meal, in the day's order, only meals with something in them. */
export const byMeal = (entries) => MEALS.map((meal) => ({ meal, entries: (entries ?? []).filter((entry) => entry.meal === meal) })).filter((one) => one.entries.length)
