import assert from 'node:assert/strict'
import test from 'node:test'

import { pageOf } from '../src/lib/pageArea.js'
import { callCat, catAtHome, catState, setCatPage, catOptionsOf, fromPlace, nearHome, placeOn, snapToCard, toPlace, widthInHome } from '../src/lib/catPlace.js'

const size = { width: 132, height: 90 }
const desktop = { width: 1920, height: 1080 }
const phone = { width: 375, height: 700 }

test('the same relative spot on every screen, never outside it', () => {
  const corner = toPlace({ left: 1920 - 132, top: 1080 - 90 }, size, desktop)
  assert.deepEqual(fromPlace(corner, size, phone), { left: 375 - 132, top: 700 - 90 })
  assert.deepEqual(toPlace({ left: -50, top: 5000 }, size, desktop), { x: 0, y: 1 })
  assert.deepEqual(fromPlace({ x: 1, y: 1 }, size, { width: 100, height: 50 }), { left: 0, top: 0 })
})

test('on /cult it starts at its usual place, elsewhere at its own spot', () => {
  const place = { x: 0.5, y: 0.5 }
  const own = {}
  const cult = { always: true }
  const dash = {}
  assert.equal(catAtHome({ place, own, home: cult, movedHere: false }), true)
  assert.equal(catAtHome({ place, own, home: cult, movedHere: true }), false)
  assert.equal(catAtHome({ place, own, home: dash, movedHere: false }), false)
  assert.equal(catAtHome({ place, own, home: null, movedHere: false }), false)
  assert.equal(catAtHome({ place: null, own, home: dash, movedHere: false }), true)
  assert.equal(catAtHome({ place: null, own, home: null, movedHere: false }), null)
  // Only allowed to roam on the dash: it can't get lost on /cult.
  assert.equal(catAtHome({ place, own: { roam: 'dash' }, home: cult, movedHere: true }), true)
  assert.equal(catAtHome({ place, own: { roam: 'off' }, home: dash, movedHere: true }), true)
})

test('the cat keeps to sensible sizes, and only shows counters under it', () => {
  assert.equal(catOptionsOf(' Mochi ', { size: 50 }).name, 'Mochi')
  assert.equal(catOptionsOf('', { size: 50 }).width, 66)
  assert.equal(catOptionsOf('', { size: 9999 }).size, 250)
  assert.equal(catOptionsOf('', { counters: 'mine', countersAt: 'beside' }).counters, 'off')
  assert.deepEqual(catOptionsOf('Mochi', catOptionsOf('Mochi', { size: 80, flip: true })), catOptionsOf('Mochi', { size: 80, flip: true }))
})

test('snaps lightly onto the top edge of a card, and to its middle', () => {
  const card = { left: 100, right: 500, top: 300 }
  const at = (left, bottom) => ({ left, right: left + 100, top: bottom - 60, bottom })
  assert.equal(snapToCard(at(150, 310), [card]), null) // not close enough to the edge
  assert.equal(snapToCard(at(480, 300), [card]), null) // only partly over it: no pull sideways
  assert.deepEqual(snapToCard(at(454, 300), [card]), { index: 0, x: 1, left: 450, top: 240 }) // over the corner
  assert.deepEqual(snapToCard(at(150, 304), [card]), { index: 0, x: 0.25, left: 150, top: 240 })
  assert.deepEqual(snapToCard(at(253, 297), [card]), { index: 0, x: 0.5, left: 250, top: 240 })
  assert.equal(snapToCard(at(150, 30), [{ ...card, top: 30 }]), null) // no room above it
})

test('jumps into its home from close by only', () => {
  const home = { left: 200, top: 100 }
  assert.equal(nearHome({ left: 208, top: 108 }, home), true)
  assert.equal(nearHome({ left: 220, top: 100 }, home), false)
  assert.equal(nearHome({ left: 200, top: 100 }, null), false)
})

test('its home shrinks with a small widget, and never grows', () => {
  assert.equal(widthInHome(132, null), 132)
  assert.equal(widthInHome(132, { width: 400, height: 300 }), 132)
  for (const room of [{ width: 187, height: 155 }, { width: 400, height: 77 }]) {
    const scale = widthInHome(200, room) / 132
    assert.ok(268 * scale <= room.width && 166 * scale <= room.height)
  }
})

test('by itself only on its own pages, anywhere else when it was called', () => {
  const kept = { x: 0.2, y: 0.2 }
  const visit = { x: 0.5, y: 0.5 }
  assert.equal(placeOn({ kept }, '/'), null)
  assert.equal(placeOn({ kept }, '/culture'), null)
  assert.equal(placeOn({ kept }, '/cult/members'), kept)
  assert.equal(placeOn({ kept, dash: { widget: false } }, '/dash'), null)
  assert.equal(placeOn({ kept, dash: { widget: true } }, '/dash'), kept)
  assert.equal(placeOn({ kept, visit }, '/maps'), visit)
})

test('called it leaves its home, also where it may not roam by itself', () => {
  const place = { x: 0.5, y: 0.5 }
  const home = { always: true }
  assert.equal(catAtHome({ place, home, movedHere: false, own: { roam: 'dash' } }), true)
  assert.equal(catAtHome({ place, home, movedHere: false, own: { roam: 'dash' }, visit: place }), false)
})

test('a called cat stays while the tabs of the hub are switched, and leaves with the page', () => {
  assert.equal(pageOf('/hub/live'), pageOf('/hub'))
  assert.notEqual(pageOf('/cult/members'), pageOf('/cult/birthdays'))
  globalThis.document = { documentElement: { clientWidth: 1920 } }
  globalThis.window = { innerHeight: 1080 }
  setCatPage('/hub/overview')
  callCat({ x: 400, y: 300 })
  setCatPage('/hub/settings/backup')
  assert.ok(catState().visit)
  setCatPage('/maps')
  assert.equal(catState().visit, null)
  delete globalThis.document
  delete globalThis.window
})
