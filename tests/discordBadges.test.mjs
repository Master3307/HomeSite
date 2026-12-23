import assert from 'node:assert/strict'
import { test } from 'node:test'

import { discordBadges, monthsSince, nameplateOf } from '../src/lib/discordBadges.js'

const now = new Date('2026-12-23T12:00:00Z')

test('badges come from the flags, in Discord’s order', () => {
  assert.deepEqual(discordBadges({ flags: 64 }, now).map((badge) => badge.name), ['HypeSquad Bravery'])
  assert.deepEqual(discordBadges({ flags: (1 << 22) | (1 << 9) | 1 }, now).map((badge) => badge.id), ['flag-0', 'flag-22', 'flag-9'])
  assert.deepEqual(discordBadges({}, now), [])
})

test('the boost badge follows the months', () => {
  assert.equal(monthsSince('2026-03-05T21:02:22Z', now), 9)
  assert.equal(monthsSince('2026-11-24T00:00:00Z', now), 0)
  const url = (iso) => discordBadges({ boostingSince: iso }, now)[0].url
  assert.match(url('2026-03-05T21:02:22Z'), /996b3e87/)
  assert.match(url('2026-12-20T00:00:00Z'), /51040c70/)
  assert.match(url('2020-01-01T00:00:00Z'), /ec922022/)
  assert.deepEqual(discordBadges({ boostingSince: 'nonsense' }, now), [])
})

test('only a plain asset path becomes a nameplate', () => {
  assert.equal(nameplateOf({ nameplate: { asset: 'nameplates/a_b/123/' } }).still, 'https://cdn.discordapp.com/assets/collectibles/nameplates/a_b/123/static.png')
  assert.equal(nameplateOf({ nameplate: { asset: '../x?y' } }), null)
  assert.equal(nameplateOf(null), null)
})
