import assert from 'node:assert/strict'
import { test } from 'node:test'

import { countWords, embeds, frontmatterLines, link, nextLine, pastedName, prefix, wrap } from '../src/lib/noteText.js'

const apply = (text, change) => (change ? text.slice(0, change.from) + change.text + text.slice(change.to) : null)

test('bold goes on and off, italic inside bold stays apart', () => {
  const on = wrap('a word', 2, 6, '**')
  assert.equal(apply('a word', on), 'a **word**')
  assert.equal(apply('a **word**', wrap('a **word**', ...on.select, '**')), 'a word')
  assert.equal(apply('**word**', wrap('**word**', 2, 6, '*')), '***word***')
})

test('lines become lists and tasks, and plain again', () => {
  assert.equal(apply('one\n\ntwo', prefix('one\n\ntwo', 0, 8, 'task')), '- [ ] one\n\n- [ ] two')
  assert.equal(apply('- [ ] one', prefix('- [ ] one', 3, 3, 'list')), '- one')
  assert.equal(apply('- one', prefix('- one', 5, 5, 'list')), 'one')
  assert.equal(apply('', prefix('', 0, 0, 'heading')), '## ')
})

test('Enter carries lists on and ends them on an empty line', () => {
  assert.equal(apply('- [x] done', nextLine('- [x] done', 10)), '- [x] done\n- [ ] ')
  assert.equal(apply('  9. nine', nextLine('  9. nine', 9)), '  9. nine\n  10. ')
  assert.equal(apply('- a\n- ', nextLine('- a\n- ', 6)), '- a\n')
  assert.equal(nextLine('plain', 5), null)
})

test('links, files, names, properties, words', () => {
  assert.equal(apply('see here', link('see here', 4, 8, 'https://a.b')), 'see [here](https://a.b)')
  assert.equal(apply('hi', embeds('hi', 2, ['Assets/a b.PNG', 'Assets/c.pdf'])), 'hi\n![[Assets/a b.PNG]]\n[[Assets/c.pdf]]\n')
  assert.equal(pastedName('image.png', new Date(2026, 0, 2, 3, 4, 5)), 'Pasted 2026-01-02 03.04.05.png')
  assert.equal(pastedName('cat.png'), 'cat.png')
  assert.equal(frontmatterLines('---\na: 1\n---\ntext'), 3)
  assert.equal(frontmatterLines('text\n---\n'), 0)
  assert.equal(countWords("Don't stop – über 3 Äpfel"), 5)
})
