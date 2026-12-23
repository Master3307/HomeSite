import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'

const require = createRequire(import.meta.url)
const assets = require('../server/services/bongoAssets.cjs')
const { seasonalOutfit } = require('../server/services/lobbyStyle.cjs')
const on = (state, ...date) => seasonalOutfit({ wearSeason: true, seasonSkipped: null, ...state }, new Date(...date, 12).getTime())
const items = [['skin', 776, 778, 570, 228], ['hat', 743, 204, 223, 273, 823], ['bongos', 1570, 1319]].flatMap(([slot, ...ids]) => ids.map((id) => ({ id: String(id), slot })))

test('the lobby cat dresses for the season, in clothes that are imported', async (t) => {
  t.mock.method(assets, 'readCatalog', () => ({ items }))
  assert.deepEqual((await on({}, 2026, 11, 20)).outfit, { skin: '776', hat: '743', bongos: '1570' }) // a Sunday in Advent
  const eve = await on({}, 2026, 11, 24)
  assert.deepEqual(eve.outfit, { skin: '778', hat: '204', bongos: '1319' }) // its presents aren't imported
  assert.equal(eve.until, new Date(2026, 11, 25).getTime())
  assert.equal((await on({}, 2027, 0, 1)).label, 'newYear')
  assert.equal((await on({}, 2027, 1, 10)).label, 'winter')
  assert.equal((await on({}, 2026, 9, 31)).label, 'halloween')
  assert.equal(await on({}, 2026, 5, 1), null)
  // Switched off, or another look was picked this winter.
  assert.equal(await on({ wearSeason: false }, 2026, 11, 24), null)
  assert.equal(await on({ seasonSkipped: 'winter-2026' }, 2027, 0, 1), null)
  assert.equal((await on({ seasonSkipped: 'winter-2026' }, 2027, 9, 31)).label, 'halloween')
})
