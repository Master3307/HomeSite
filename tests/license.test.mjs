import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')

test('/license shows the real license and NOTICE, with year and name', () => {
  assert.equal(read('public/LICENSE.txt'), read('LICENSE'))
  assert.equal(read('public/NOTICE.txt'), read('NOTICE'))
  assert.match(read('LICENSE'), /Copyright \d{4}-\d{4} MrKoby07/)
})

test('every row of CREDITS.md has a name with a link, what for and a license column', () => {
  const rows = read('CREDITS.md').split('\n').filter((line) => line.startsWith('| [') )
  assert.ok(rows.length > 40)
  for (const row of rows) assert.match(row, /^\| \[[^\]]+\]\(https:\/\/[^)]+\) \| [^|]+ \|[^|]*\|$/)
})
