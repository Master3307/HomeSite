import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createShell, words } from '../src/lib/shell.js'
import { ansi, aptt, sheep } from '../src/lib/masterrc.js'
import { filesFor, FORTUNES, HOME, NEEDS, SITE } from '../src/lib/shellFiles.js'

const START = '/home/me/site'
const shell = () => createShell({ files: { etc: { hostname: 'box' }, home: { me: { site: { 'about.txt': 'hello', 'setup.txt': 'pc', interests: { linux: {}, gaming: {} }, '.env': 'x' } } } }, home: '/home/me', start: START, user: 'me' })
const say = (sh, line) => sh.run(line).out.map((entry) => entry.text ?? entry.names.map((item) => item.name).join(' ')).join('|')

test('a line is split like in a shell', () => {
  assert.deepEqual(words(`echo "a b" c\\ d&&ls;x>y`).map((word) => word.text ?? word.operator), ['echo', 'a b', 'c d', '&&', 'ls', ';', 'x', '>', 'y'])
})

test('files can be looked at, made, moved and removed', () => {
  const sh = shell()
  assert.equal(say(sh, 'ls'), 'about.txt interests setup.txt')
  assert.equal(say(sh, 'cat about.txt'), 'hello')
  assert.equal(say(sh, 'cd interests && pwd'), `${START}/interests`)
  assert.equal(say(sh, 'cd .. ; echo hi > "a b" ; cat a\\ b'), 'hi')
  assert.equal(say(sh, 'mkdir x && mv "a b" x && ls x'), 'a b')
  assert.equal(say(sh, 'rm x'), "rm: cannot remove 'x': Is a directory")
  assert.equal(say(sh, 'rm -r x && rm *.txt && ls'), 'interests')
  assert.equal(say(sh, 'cd nowhere && pwd'), "cd: The directory 'nowhere' does not exist")
  assert.match(say(sh, 'constructor'), /Unknown command/)
  assert.equal(say(sh, 'cat __proto__'), 'cat: __proto__: No such file or directory')
  assert.match(say(sh, 'cp -r interests interests/linux'), /subdirectory of itself/)
})

test('every way of removing everything is noticed, and nothing else', () => {
  const wipes = ['rm -rf /', 'rm -fr /', 'rm -r -f /', 'rm -rf --no-preserve-root /', 'rm --recursive --force --no-preserve-root /', 'sudo rm -rf /', 'rm -rf /*', 'rm / -rf', 'cd / && rm -rf *', 'rm -rf ~', 'rm -Rf /home', `rm -rf ${START}/`, 'rm -rf //', 'rm -rf /etc/..//home', 'echo bye; rm -rf /']
  for (const line of wipes) assert.equal(shell().run(line).effect?.type, 'wipe', line)
  for (const line of ['rm /', 'rm -rf interests', 'rm -rf .', 'rm -rf /etc', 'echo rm -rf /', 'rm -rf --preserve-root /', 'rm -rf "/ "', 'rm -rf']) assert.notEqual(shell().run(line).effect?.type, 'wipe', line)
})

test('Tab completes commands and paths', () => {
  const sh = shell()
  assert.equal(sh.complete('wh').line, 'whoami ')
  assert.equal(sh.complete('cat ab').line, 'cat about.txt ')
  assert.equal(sh.complete('ls && cd int').line, 'ls && cd interests/')
  assert.equal(sh.complete('cat interests/li').line, 'cat interests/linux/')
  assert.deepEqual(sh.complete('cat ').options.map((entry) => entry.name), ['about.txt', 'interests', 'setup.txt'])
  assert.deepEqual(sh.complete('cat zzz'), { line: 'cat zzz', options: [] })
  sh.run('touch "a b"')
  assert.equal(sh.complete('cat a\\ ').line, 'cat a\\ b ')
  assert.equal(sh.complete('sudo pac').line, 'sudo pacman ')
})

test('fish: aliases, eza listings and suggestions', () => {
  const shell = createShell({ files: { home: { me: { site: { '.env': 'x', 'a.txt': 'hello', sub: {} } } } }, home: '/home/me', start: '/home/me/site', user: 'me' })
  const [la] = shell.run('la').out
  assert.deepEqual(la.names.map(({ name, size }) => [name, size]), [['.env', '1'], ['a.txt', '5'], ['sub', '-']])
  assert.equal(la.long && la.header, true)
  assert.equal(shell.run('ll').out[0].names.length, 2)
  assert.equal(shell.run('ls').out[0].long, false)
  assert.equal(shell.run('celar').effect.type, 'clear')
  assert.equal(shell.run('pamcan -Syu').out[0].error, true)
  assert.equal(shell.known('la'), true)
  shell.run('cat a.txt')
  assert.equal(shell.suggest('cat'), ' a.txt')
  assert.equal(shell.suggest('cat a.txt'), '')
})

test('masterrc: colour codes, the sheep, and the site is only updated once', () => {
  assert.deepEqual(ansi('a\x1b[1;34mb\x1b[0mc'), [{ text: 'a' }, { text: 'b', bold: true, color: 4 }, { text: 'c' }])
  assert.match(sheep('moo'), /^ _{5}\n< moo >\n -{5}\n/)
  assert.match(sheep('one two three four five six seven eight nine ten'), /\/ one .*\\\n\\ .*ten +\//)
  const arrives = (fresh) => aptt({ fresh, fortune: 'moo' }).filter((entry) => entry.arrive).length
  assert.deepEqual([arrives(true), arrives(false)], [1, 0])
})

test('the real files: the site needs its data folder, the page the system, and updates come from masterrc', () => {
  const real = () => createShell({ files: filesFor((key) => key, ['linux']), home: HOME, start: SITE, user: 'me', needs: NEEDS, fortunes: FORTUNES, random: () => 0 })
  const effect = (line) => real().run(line).effect
  for (const line of ['rm -r data', 'rm -rf data/*', 'cd .. && rm -rf HomeSite', 'mv data /tmp']) assert.deepEqual([effect(line)?.type, effect(line)?.site, effect(line)?.system], ['wipe', true, false], line)
  for (const line of ['rm -rf /etc', 'rm -r /usr/bin', 'sudo rm -rf /boot']) assert.deepEqual([effect(line)?.type, effect(line)?.site, effect(line)?.system], ['wipe', false, true], line)
  assert.deepEqual([effect('rm -rf /')?.site, effect('rm -rf /')?.system], [true, true])
  for (const line of ['rm data/cat.json', 'rm -rf ../masterrc', 'rm /usr/bin/sl']) assert.equal(effect(line), undefined, line)
  for (const line of ['aptt', 'masterrc aptt', 'updates', 'sudo aptt', 'masterrc upgrades']) assert.equal(effect(line)?.type, 'update', line)
  assert.match(real().run('masterrc').out[0].text, /MasterRC commands/)
  assert.match(real().run('masterrc nope').out[0].text, /^Unknown command: nope/)
  const written = real()
  written.run('masterrc help > help.txt')
  assert.doesNotMatch(written.run('cat help.txt').out[0].text, /\x1b/)
  for (const line of ['reload', 'refresh']) assert.equal(effect(line)?.type, 'reload', line)
  for (const line of ['exit', 'quit', 'close', 'logout']) assert.equal(effect(line)?.type, 'exit', line)
  const broken = real()
  broken.run('rm /usr/bin/ls')
  assert.match(broken.run('ls').out[0].text, /Unknown command/)
  assert.equal(real().run('open ../masterrc').effect.url, 'https://github.com/Master3307/masterrc')
})
