import assert from 'node:assert/strict'
import { test } from 'node:test'

import katex from 'katex'

import { INPUT_STYLES, MATH_SYMBOLS, SYMBOL_TABS, latexCommands } from '../src/components/dash/mathSymbols.js'
import { SYMBOL_CATALOG, unitSymbols } from '../src/components/dash/symbolCatalog.js'
import { analyze } from '../src/lib/dashMath.js'

test('every function the symbol browser offers can be calculated, in each input style', () => {
  const two = new Set(['min', 'max', 'gcd', 'lcm', 'ncr', 'npr', 'avg', 'hypot', 'atan2'])
  for (const symbol of MATH_SYMBOLS.filter((entry) => entry.group === 'functions')) {
    for (const style of INPUT_STYLES) {
      const value = symbol.id === 'acosh' ? '2' : two.has(symbol.id) ? '4' : '0.5'
      const text = symbol[style].replace('§, ', `${value}, 2`).replace('§', value)
      const copy = analyze(text)?.rows?.[0]?.copy
      assert.ok(copy !== undefined && Number.isFinite(Number(copy)), `${style}: ${text} -> ${copy}`)
    }
  }
})

test('logarithms with a base are read with braces and with brackets', () => {
  for (const text of ['\\log_{2}{8}', '\\log_{2}(8)', '\\log_2(8)', '\\log_{2}(2(3+1))']) assert.equal(Number(analyze(text).rows[0].copy), 3, text)
  assert.equal(Number(analyze('\\log_{10}(1000)').rows[0].copy), 3)
})

const answer = (text) => Number(analyze(text)?.rows?.[0]?.copy)

test('brackets for rounding, binomials and the less common functions calculate', () => {
  for (const text of ['⌊2.5⌋', '\\lfloor 2.5 \\rfloor', '\\left\\lfloor 2.5 \\right\\rfloor']) assert.equal(answer(text), 2, text)
  for (const text of ['⌈2.1⌉', '\\lceil 2.1 \\rceil']) assert.equal(answer(text), 3, text)
  assert.equal(answer('\\binom{5}{2}'), 10)
  assert.equal(answer('\\lg(100)'), 2)
  assert.ok(Math.abs(answer('coth(1)') - 1 / Math.tanh(1)) < 1e-9)
})

test('the catalog has every operator and arrow of Unicode, each once, with working units', () => {
  const ids = SYMBOL_CATALOG.map((symbol) => symbol.id)
  assert.equal(new Set(ids).size, ids.length)
  const chars = new Set(SYMBOL_CATALOG.map((symbol) => symbol.unicode))
  for (const [first, last] of [[0x2190, 0x21ff], [0x2200, 0x22ff], [0x2a00, 0x2aff]]) for (let code = first; code <= last; code++) assert.ok(chars.has(String.fromCodePoint(code)), code.toString(16))
  const groups = Object.values(SYMBOL_TABS).flat()
  for (const symbol of [...MATH_SYMBOLS, ...SYMBOL_CATALOG]) assert.ok(groups.includes(symbol.group), symbol.group)
  for (const unit of unitSymbols(() => '')) for (const style of INPUT_STYLES) assert.ok(analyze(`5${unit[style]}`)?.rows?.length, `${style}: 5${unit[style]}`)
})

test('every LaTeX command of the catalog can be drawn', () => {
  for (const symbol of SYMBOL_CATALOG) {
    // A bare mark needs a letter in front, and most have no LaTeX at all.
    if (/^\p{M}/u.test(symbol.latex)) continue
    katex.renderToString(symbol.latex.replaceAll('§', 'x'), { strict: 'ignore', throwOnError: true })
  }
})

test('typing a backslash finds the whole catalog, the building blocks first', () => {
  const commands = (typed) => latexCommands(typed, undefined, SYMBOL_CATALOG).map((entry) => entry.command)
  assert.equal(commands('\\sq')[0], '\\sqrt')
  assert.ok(commands('\\subsete').includes('\\subseteq'))
  assert.ok(commands('\\leftrightharp').includes('\\leftrightharpoons'))
})
