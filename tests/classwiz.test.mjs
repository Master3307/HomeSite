import assert from 'node:assert/strict'
import test from 'node:test'

import { form, run } from '../src/lib/classwiz/forms.js'
import { createCalculator } from '../src/lib/classwiz/machine.js'
import { compile, evaluateBase, num, solve, val, valueRow } from '../src/lib/classwiz/math.js'
import { HEIGHT, WIDTH, flat, layout } from '../src/lib/classwiz/screen.js'

const press = (keys, saved) => {
  const calculator = createCalculator(saved)
  keys.split(' ').forEach((key) => calculator.press(key))
  return calculator
}
const env = { angle: 'deg', vars: {}, random: Math.random }
const show = (value) => valueRow(value, null, { angle: 'deg' })
const answers = (kind, cells) => run(kind, cells.map((row) => row.map((n) => (typeof n === 'number' ? (Number.isInteger(n) ? num(n) : val(n)) : n))), env, show).items.map(([label, row]) => label + flat(row))

test('exact answers in textbook form', () => {
  for (const [keys, answer] of [
    ['1 frac 2 right add 1 frac 3 exe', '5⌟6'],
    ['sin 6 0 ) exe', '√(3)⌟2'],
    ['sqrt 1 2 exe', '2√(3)'],
    ['shift 7 div 3 exe', 'π⌟3'],
    ['shift sub 2 sq exe', '−4'],
    ['6 div 2 ( 1 add 2 ) exe', '1'],
    ['. 1 add . 2 exe', '3⌟10'],
    ['log 2 right 8 exe', '3'],
    ['2 pow 1 0 exe', '1024'],
    ['1 div 0 exe', null],
  ]) {
    const { text } = press(keys)
    if (answer) assert.equal(text.split(' = ').at(-1), answer, keys)
    else assert.equal(text, 'Math ERROR')
  }
})

test('≈ and FORMAT change how the answer is written, an operator goes on with it', () => {
  assert.match(press('1 frac 2 exe shift exe').text, /= 0\.5$/)
  assert.match(press('1 0 8 0 exe format down down ok').text, /= 2\^3×3\^3×5$/)
  assert.equal(press('7 exe add 1 exe').text, 'Ans+1 = 8')
})

test('integral, derivative and sum from the catalog', () => {
  assert.match(press('catalog ok down ok x sq right 0 right 1 exe').text, /= 1⌟3$/)
  assert.match(press('catalog ok ok x pow 3 right right 2 exe').text, /= 12$/)
  assert.match(press('catalog ok down down ok x right 1 right 1 0 0 exe').text, /= 5050$/)
  assert.ok(Math.abs(solve((x) => Math.cos(x) - x, 0) - 0.7390851332151607) < 1e-12)
})

test('deleting and INS', () => {
  assert.equal(press('1 2 del').text, '1')
  // a fraction taken apart leaves what was in it
  assert.equal(press('5 frac del').text, '5')
  assert.match(press('9 left shift del sqrt right exe').text, /= 3$/)
})

test('equations, inequalities, matrices', () => {
  assert.deepEqual(answers('sim:2', [[2, 3, 7], [1, -1, 1]]), ['x=2', 'y=1'])
  assert.deepEqual(answers('poly:2', [[1, -3, 2]]), ['x₁=2', 'x₂=1', 'Min x=3⌟2', 'Min y=−1⌟4'])
  assert.deepEqual(answers('poly:3', [[1, -6, 11, -6]]), ['x₁=3', 'x₂=2', 'x₃=1'])
  assert.deepEqual(answers('ineq:2:≤', [[1, -1, -2]]), ['−1≤\uE003≤2'])
  assert.deepEqual(answers('mat:det:3', [[2, 0, 1], [1, 3, 2], [1, 1, 4]]), ['det=18'])
  assert.deepEqual(answers('ratio:d', [[3], [8], [12]]), ['x=9⌟2'])
})

test('statistics and distributions', () => {
  assert.deepEqual(answers('stat1', [[1, null], [2, 2], [3, 1]]).slice(0, 4), ['\uE001=2', 'Σx=8', 'Σx²=18', 'σ²x=1⌟2'])
  assert.deepEqual(answers('dist:ncd', [[-1], [1], [1], [0]]), ['p=0.6826894921'])
  assert.deepEqual(answers('dist:inv', [[0.975], [1], [0]]), ['xInv=1.959963985'])
})

test('Base-N counts in 32 bits', () => {
  assert.equal(evaluateBase([...'FF+1'], 16), 256)
  assert.equal(evaluateBase(['Not(', '0', ')'], 10), -1)
  assert.throws(() => evaluateBase([...'2147483647+1'], 10))
})

test('complex numbers only in their app', () => {
  assert.throws(() => compile(['i'])(env))
  assert.equal(flat(show(compile(['(', '1', '+', 'i', ')', { t: 'pow', a: ['4'] }])({ ...env, complex: true }))), '−4')
})

test('the state survives being saved, and the display is always full of dots', () => {
  const saved = JSON.parse(JSON.stringify(press('5 exe variable ok down ok').save()))
  assert.equal(press('shift 4 mul 2 exe', { ...saved, doc: { row: [], cur: [0] }, result: null }).text, 'A×2 = 10')
  const machines = ['cw', 'ex', 'es'].map((model) => createCalculator({ model }))
  // any key anywhere: never a crash, always 192 × 63 dots
  let seed = 7
  const keys = 'home settings back up down left right ok shift variable function catalog tools x frac sqrt pow sq log ans sin ( ) 7 1 2 0 . exp format exe del ac add sub mul div pageup pagedown alpha menu optn calc int neg dms inverse sto rcl eng sd mplus hyp ln log10 3 4 5 8 9'.split(' ')
  for (let i = 0; i < 18000; i += 1) {
    const calculator = machines[i % 3]
    seed = (seed * 1103515245 + 12345) % 2147483648
    calculator.press(keys[seed % keys.length])
    if (i % 10 === 0) assert.equal(calculator.frame().length, WIDTH * HEIGHT)
    if (i % 50 === 0) assert.equal(typeof calculator.text, 'string')
  }
})

test('an app menu is back after a reload', () => {
  const saved = JSON.parse(JSON.stringify(press('home right ok').save()))
  assert.equal(createCalculator(saved).text, '1-Variable')
})

test('the older keypads: SHIFT, ALPHA, CALC, SOLVE, STO, M+', () => {
  const ex = (keys) => press(keys, { model: 'ex' })
  assert.match(ex('2 alpha ( add 1 calc 5 exe').text, /= 11$/)
  assert.match(ex('alpha ( sq sub 2 alpha calc 0 shift calc 1 exe').text, /1\.414213562/)
  assert.match(ex('7 sto sin ac alpha sin mul 2 exe').text, /= 14$/)
  assert.match(ex('5 mplus ac 3 mplus ac alpha mplus exe').text, /= 8$/)
  assert.equal(ex('5 shift mul 2 exe').text, '5P2 = 20')
  assert.match(ex('2 shift log 3 exe').text, /= 2000$/)
  assert.match(ex('shift sqrt 2 7 exe').text, /= 3$/)
  assert.match(ex('1 frac 4 exe sd').text, /= 0\.25$/)
  assert.match(ex('neg 3 sq exe').text, /= −9$/)
  assert.match(ex('1 div 0 exe').text, /Math ERROR/)
  // ES PLUS: the letters sit elsewhere, 3 opens Base-N, where the keys choose the base
  const es = press('shift 3 pow neg dms add 1 exe', { model: 'es' })
  assert.equal(es.text, 'AB+1 = AC')
  assert.match(press('3 alpha ) calc 4 exe', { model: 'es' }).text, /= 12$/)
})

test('the German model: comma, semicolon, π in front of Ans', () => {
  const calculator = createCalculator()
  calculator.setModel('de')
  'ans shift ans . 5 exe'.split(' ').forEach((key) => calculator.press(key))
  assert.match(calculator.text, /^πAns0?,5 =|^πAns,5 =/)
  '/ac 1 . 5 add 1 exe shift exe'.slice(1).split(' ').forEach((key) => calculator.press(key))
  assert.equal(calculator.text, '1,5+1 = 2,5')
  // what the real one can't: SOLVE from TOOLS, integrals from the catalog
  'ac x sq sub 9 tools down ok 1 exe'.split(' ').forEach((key) => calculator.press(key))
  assert.match(calculator.text, /= .*=3/)
  'ac catalog ok down ok x right 0 right 4 exe'.split(' ').forEach((key) => calculator.press(key))
  assert.match(calculator.text, /= 8$/)
})

test('history: newest first, and one goes back on the display', () => {
  const calculator = press('1 add 1 exe ac 2 mul 3 exe ac')
  assert.deepEqual(calculator.history.map((entry) => entry.text), ['2×3 = 6', '1+1 = 2'])
  calculator.recall(0)
  assert.equal(calculator.text, '1+1 = 2')
  calculator.setModel('ex')
  assert.equal(calculator.text, '1+1 = 2')
  calculator.forget()
  assert.equal(calculator.history.length, 0)
})

test('every form has cells for what it needs', () => {
  assert.equal(form('mat:mul:3').rows, 6)
  assert.equal(form('dist:ncd').labels.length, 4)
  assert.ok(layout(['1']).w > 0)
})
