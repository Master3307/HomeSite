import assert from 'node:assert/strict'
import { test } from 'node:test'

import { formatLocal, readable, toWall, wallTime } from '../src/lib/fdcTime.js'

const settings = (prefs) => {
  globalThis.localStorage = { getItem: () => JSON.stringify(prefs) }
}
const at = '2026-12-23T00:12:13Z'

test('moments are shown with the clock and the time zone chosen in Settings', () => {
  settings({ clock: '24', timeZone: 'Asia/Tokyo' })
  assert.equal(formatLocal(at, 'en', { hour: '2-digit', minute: '2-digit' }), '09:12')
  assert.match(formatLocal(at, 'en-US'), /Dec 23, 2026.*09:12$/)
  assert.equal(toWall(new Date(at)).getHours(), 9)
  settings({ clock: '12', timeZone: 'America/New_York' })
  assert.match(formatLocal(at, 'de', { dateStyle: 'medium', timeStyle: 'short' }), /22\.12\.2026.*7:12.PM/)
})

test('without a choice the language decides, and dates get no clock', () => {
  settings({ timeZone: 'UTC' })
  assert.match(formatLocal(at, 'en-US', { timeStyle: 'short' }), /12:12.AM/)
  assert.equal(formatLocal(at, 'de', { timeStyle: 'short' }), '00:12')
  settings({ clock: '24' })
  assert.equal(formatLocal('2026-12-23T12:00:00Z', 'en-US', { month: 'short' }), 'Dec')
  assert.equal(wallTime(new Date(2026, 0, 1, 18, 5), 'en-US'), '18:05')
})

test("raw times in the server's log are written like the others", () => {
  settings({ clock: '24', timeZone: 'Europe/Berlin' })
  assert.match(readable('started an FDC until 2026-12-22T23:00:00.000Z'), /^started an FDC until .*2026.*00:00$/)
  assert.equal(readable(undefined), '')
})
