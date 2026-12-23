import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import { roomOf } from '../src/lib/catRooms.js'
import { moodFor } from '../src/lib/lobbyCatBrain/moods.js'

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
const remarks = JSON.parse(read('src/locales/en/lobby-cat.json')).notice.site
const routes = [...read('src/App.jsx').matchAll(/<Route path="([^"*]+)"/g)].map(([, path]) => path)

test('the cat has remarks and an emoji of its own for every page', () => {
  assert.ok(routes.length > 25)
  for (const route of [...routes, '/no/such/page']) {
    const room = roomOf(route.replace(/:\w+/g, 'x'))
    assert.equal(room === 'lost', route === '/no/such/page', route)
    assert.ok(remarks[room]?.length >= 2, `${route}: ${room}`)
    assert.ok(moodFor(`notice.site.${room}`, { random: () => 0 }), room)
  }
})

test('an address that does not exist is not one of its rooms', () => {
  for (const path of ['/cult/a/b', '/dashboard', '/about/x', '/homes']) assert.equal(roomOf(path), 'lost', path)
  assert.equal(roomOf('/cult/@fern'), 'profile')
})
