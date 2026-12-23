import assert from 'node:assert/strict'
import { test } from 'node:test'

import { areaOf, pageOf } from '../src/lib/pageArea.js'

test('pages belong to the cult, the dash or the rest of the site', () => {
  assert.equal(areaOf('/cult/members'), 'cult')
  assert.equal(areaOf('/cultivate'), 'site')
  assert.equal(areaOf('/dash'), 'dash')
  assert.equal(areaOf('/'), 'site')
})

test('shared pages belong to none: they look like where they were opened from', () => {
  for (const path of ['/settings', '/settings/look', '/privacy', '/terms', '/credits', '/license']) assert.equal(areaOf(path), null, path)
})

test('the hub is one page, whatever tab is open', () => {
  assert.equal(pageOf('/hub/settings/bongo'), pageOf('/hub'))
  assert.equal(pageOf('/cult/'), '/cult')
  assert.equal(pageOf('/'), '/')
})
