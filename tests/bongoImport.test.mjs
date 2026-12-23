import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'

import { importChanges } from '../shared/bongo-assets.mjs'
const { changesOf } = createRequire(import.meta.url)('../server/services/bongoAssets.cjs')

const hat = (id, name, file) => ({ id, name, slot: 'hat', layers: { sprite: file, icon: `${id}Icon.png` } })
const planned = (id, name, file) => ({ item: { id, name, tags: [] }, slot: 'hat', files: { sprite: file, icon: `${id}Icon.png` } })
const names = (list) => list.map((entry) => entry.name)

test('before an import: new, changed and kept cosmetics, new and changed files', () => {
  const catalog = { items: [hat('1', 'Tophat', 'a.png'), hat('2', 'Beanie', 'b.png'), hat('3', 'Gone', 'c.png'), hat('4', 'Same', 'd.png')], themes: [{ id: 'gravel', icon: 'g.png' }] }
  const plan = {
    items: [planned('1', 'Tophat', 'a.png'), planned('2', 'Wool Hat', 'b.png'), planned('4', 'Same', 'd.png'), planned('5', 'Crown', 'e.png')],
    themes: [{ id: 'gravel', name: 'Gravel', icon: 'g.png' }, { id: 'snow', name: 'Snow', icon: null }],
    sprites: [],
  }
  const changes = importChanges(catalog, plan, ['a.png', 'e.png'], ['e.png'])
  assert.deepEqual(names(changes.items.added), ['Crown'])
  assert.deepEqual(names(changes.items.updated), ['Tophat', 'Wool Hat'])
  assert.equal(changes.items.updated[1].old.name, 'Beanie')
  assert.deepEqual(names(changes.kept), ['Gone'])
  assert.deepEqual(names(changes.themes.added), ['Snow'])
  assert.deepEqual(changes.themes.updated, [])
  assert.deepEqual(changes.files, { added: ['e.png'], changed: ['a.png'] })
  assert.equal(importChanges(null, plan, ['a.png'], ['a.png']).items.added.length, 4)
})

test('after an import: the history lists what changed', () => {
  const theme = (id, file) => ({ id, icon: null, parts: { Frame: { file } } })
  const previous = { themes: [theme('gravel', 'f.png'), theme('old', 'o.png')], hashes: { 'f.png': '1', 'o.png': '1', 'x.png': '1' } }
  const catalog = { themes: [theme('gravel', 'f.png'), theme('old', 'o.png'), theme('snow', 's.png')], hashes: { 'f.png': '2', 'o.png': '1', 's.png': '1' } }
  const items = { added: ['5'], updated: [] }
  assert.deepEqual(changesOf(previous, catalog, items), {
    items,
    themes: { added: ['snow'], updated: ['gravel'] },
    files: { added: ['s.png'], changed: ['f.png'], removed: ['x.png'], more: 0 },
  })
})
