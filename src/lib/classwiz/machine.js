/*
 * The scientific calculator emulator behind its keys: press('sin') in,
 * frame() (the dots of the display) out. After CASIO's ClassWiz CW series:
 * home screen with apps, menus for everything that has no key of its own.
 */
import { backspace, emptyDoc, enclose, insert, insertFraction, left, right, rowAt, template, vertical } from './doc.js'
import { APP_MENUS, form, near, run } from './forms.js'
import { KEYMAPS } from './keymaps.js'
import { CONSTANTS, CONVERSIONS, CalcError, PREFIXES, add, baseRow, compile, evaluateBase, formatsOf, num, solve, sub, val, valueRow } from './math.js'
import { HEIGHT, WIDTH, blank, dot, fill, flat, invert, layout, nameOf, strip, textWidth, write } from './screen.js'

const APPS = [['calculate', 'Calculate'], ['statistics', 'Statistics'], ['distribution', 'Distribution'], ['table', 'Table'], ['equation', 'Equation'], ['inequality', 'Inequality'], ['complex', 'Complex'], ['basen', 'Base-N'], ['matrix', 'Matrix'], ['vector', 'Vector'], ['ratio', 'Ratio'], ['mathbox', 'Math Box']]
const LINES = new Set(['calculate', 'complex', 'basen'])
/* What a key types; [nodes, slot to go on in]. */
const TYPES = { add: '+', sub: '−', mul: '×', div: '÷', ans: 'Ans', sin: 'sin(', cos: 'cos(', tan: 'tan(', asin: 'sin⁻¹(', acos: 'cos⁻¹(', atan: 'tan⁻¹(', ln: 'ln(', log10: 'log(' }
const PLAIN = new Set([...'0123456789.()=,πeiABCDEFMxyz', '(-)', '˚'])
const OPERATORS = new Set(['÷R', 'P', '𝐂', '!', '%', '∠'])
const SLOTTED = { sqrt: ['sqrt', 'a'], root: ['root', 'n'], pow: ['pow', 'a'], log: ['log', 'b'], exp: ['exp', 'a'], mixed: ['mixed', 'w'], abs: ['abs', 'a'], int: ['int', 'f'], diff: ['diff', 'f'], sum: ['sum', 'f'], prod: ['prod', 'f'] }
const VARIABLES = ['A', 'B', 'C', 'D', 'E', 'F', 'M', 'x', 'y', 'z']
const BASES = [[10, 'Decimal', 'Dec'], [16, 'Hexadecimal', 'Hex'], [2, 'Binary', 'Bin'], [8, 'Octal', 'Oct']]
const FORMATS = { standard: 'Standard', decimal: 'Decimal', prime: 'Prime Factor', improper: 'Improper Fraction', mixed: 'Mixed Fraction', rect: 'Rectangular Coord', polar: 'Polar Coord', eng: 'ENG Notation', sexa: 'Sexagesimal' }
const SETTINGS = { angle: 'deg', output: 'math', number: ['norm', 1], fraction: 'improper', complex: 'rect', mark: 'dot', group: false, contrast: 3 }

const copy = (value) => JSON.parse(JSON.stringify(value))
/* What was typed, with a decimal comma where that's set (then ; between values). */
const dressed = (row, set) => (set.mark !== 'comma' ? row : row.map((node) => (node === '.' ? ',' : node === ',' ? ';' : typeof node === 'string' ? node : Object.fromEntries(Object.entries(node).map(([slot, nodes]) => [slot, Array.isArray(nodes) ? dressed(nodes, set) : nodes])))))
const plainValue = ({ re, im, er, ei }) => ({ re, im, er, ei })
/* The variables in a row; the x of ∫, Σ and d/dx is their own. */
const variablesIn = (row) => row.flatMap((node) => (typeof node === 'string' ? (VARIABLES.includes(node) ? [node] : []) : Object.entries(node).flatMap(([slot, nodes]) => (Array.isArray(nodes) ? variablesIn(nodes).filter((name) => slot !== 'f' || name !== 'x') : []))))
const start = () => ({ model: 'cw', on: true, screen: 'calc', app: 'calculate', at: 0, doc: emptyDoc(), result: null, format: null, history: [], ans: num(0), pre: num(0), vars: {}, f: [], g: [], base: 10, last: 0, kind: null, forms: {}, settings: { ...SETTINGS } })

export function createCalculator(saved = null, { random = Math.random } = {}) {
  let s = { ...start(), ...saved }
  let layer = null // shift, alpha, or sto: waits for the variable
  let menus = [] // [{ items, at, cols }], the open one last
  let error = null
  let edit = null // what's being typed into a cell
  let cell = { r: 0, c: 0 }
  let shown = null // the answer of a form: { items | table, at, r, c }
  let define = null // { name, doc }: f(x) or g(x) being written
  let undo = null
  let ask = null // CALC and SOLVE: { names, i, doc, target }, the variables asked for one by one
  let inserting = false // INS: the next template takes in what's right of the cursor

  const env = () => ({ angle: s.settings.angle, vars: s.vars, ans: s.ans, pre: s.pre, f: s.f, g: s.g, complex: s.app === 'complex', random, round: (n) => (s.settings.number[0] === 'fix' ? Number(n.toFixed(s.settings.number[1])) : Number(n.toPrecision(s.settings.number[0] === 'sci' ? s.settings.number[1] || 10 : 10))) })
  const show = (value, format = null) => valueRow(value, format, s.settings)
  const attempt = (work) => {
    try {
      return work()
    } catch (caught) {
      error = caught instanceof CalcError ? caught.kind : 'Syntax ERROR'
      return undefined
    }
  }

  /* ---------- forms ---------- */

  const blankCell = (look, r, c) => {
    const first = look.start ? look.start[r] : null
    if (look.exprs > r && look.list) return []
    return look.grow ? null : num(first ?? 0)
  }
  const cells = () => (s.forms[s.kind] ??= Array.from({ length: form(s.kind).rows }, (_, r) => Array.from({ length: form(s.kind).cols }, (_, c) => blankCell(form(s.kind), r, c))))
  const isExpr = () => form(s.kind).exprs > cell.r
  const openForm = (kind) => {
    s.kind = kind
    s.screen = 'form'
    ;[menus, shown, edit, cell] = [[], null, null, { r: 0, c: 0 }]
  }
  const move = (dr, dc) => {
    const grid = shown?.table ? shown.table.rows : cells()
    const place = shown?.table ? shown : cell
    place.r = Math.max(0, Math.min(grid.length - 1, place.r + dr))
    place.c = Math.max(0, Math.min(grid[0].length - 1, place.c + dc))
  }
  const commit = () => {
    const look = form(s.kind)
    const value = isExpr() ? edit.row : attempt(() => compile(edit.row)(env()))
    if (value === undefined) return
    const grid = cells()
    grid[cell.r][cell.c] = value
    edit = null
    if (look.grow) {
      if (cell.r === grid.length - 1 && grid.length < 80) grid.push(Array(look.cols).fill(null))
      cell.r += 1
    } else if (cell.c < look.cols - 1) cell.c += 1
    else if (cell.r < grid.length - 1) cell = { r: cell.r + 1, c: 0 }
  }
  const work = () => {
    const answer = attempt(() => run(s.kind, cells(), env(), (value) => show(value)))
    if (answer) shown = { ...answer, at: 0, r: 0, c: 0 }
  }

  /* ---------- typing ---------- */

  const doc = () => ask?.doc ?? define?.doc ?? (s.screen === 'form' ? edit : s.screen === 'calc' ? s.doc : null)
  const typing = (operator = false) => {
    if (ask) return ask.doc
    if (s.screen === 'form' && !define) {
      shown = null
      edit ??= emptyDoc()
    } else if (!define && s.result) {
      // after an answer: an operator goes on with it, anything else starts over
      s.doc = emptyDoc(operator ? ['Ans'] : [])
      ;[s.result, s.format] = [null, null]
    }
    if (!define && s.screen === 'calc') undo = copy(s.doc)
    return doc()
  }
  const put = (nodes, slot = null, operator = false) => {
    if (s.screen === 'home') return
    insert(typing(operator), copy(nodes), slot)
  }
  const type = (key) => {
    if (s.screen === 'home') return
    if (s.app === 'basen') {
      if ([...'+−×÷()'].includes(TYPES[key] ?? key) || ['ans', '(-)'].includes(key)) put([TYPES[key] ?? key], null, key in TYPES && key !== 'ans')
      else if ('0123456789ABCDEF'.slice(0, s.base).includes(key) && key.length === 1) put([key])
      return
    }
    const takesIn = inserting
    inserting = false
    if (takesIn && (SLOTTED[key] || key === 'frac')) enclose(typing(), key === 'frac' ? 'frac' : SLOTTED[key][0])
    else if (key === 'frac') insertFraction(typing(true))
    else if (key === 'cube') put([template('pow', { a: ['3'], fixed: true })], null, true)
    else if (key === 'cbrt') put([template('root', { n: ['3'] })], 'a')
    else if (key === 'e^' || key === 'ten^') {
      const at = typing()
      const row = rowAt(at.row, at.cur)
      // a number right before it would run into the 10
      insert(at, [...(/^[0-9.]$/.test(row[at.cur.at(-1) - 1]) ? ['×'] : []), ...(key === 'e^' ? ['e'] : ['1', '0'])])
      insert(at, [template('pow')], 'a')
    }
    else if (key === 'sq') put([template('pow', { a: ['2'], fixed: true })], null, true)
    else if (key === 'inverse') put([template('pow', { a: ['−', '1'], fixed: true })], null, true)
    else if (SLOTTED[key]) put([template(SLOTTED[key][0])], SLOTTED[key][1], ['pow', 'exp'].includes(key))
    else if (TYPES[key]) put([TYPES[key]], null, ['add', 'sub', 'mul', 'div'].includes(key))
    else if (PLAIN.has(key)) put([key])
  }

  const answered = (value, pair = null) => {
    s.pre = s.ans
    s.ans = plainValue(value)
    ;[s.result, s.format] = [pair ? { ...value, pair } : value, null]
    if (JSON.stringify(s.history.at(-1)?.row) !== JSON.stringify(s.doc.row) || pair) s.history = [...s.history, { row: copy(s.doc.row), value: s.result }].slice(-30)
    s.back = s.history.length - 1
  }
  const calculate = (row = s.doc.row) => {
    if (!row.length) return
    if (s.app === 'basen') {
      const value = attempt(() => evaluateBase(s.doc.row, s.base, s.last))
      if (value !== undefined) [s.result, s.last] = [{ whole: value }, value]
      return
    }
    const value = attempt(() => compile(row)(env()))
    if (value) answered(value)
  }

  /* CALC works the line out for values asked for, SOLVE looks for the value that makes both sides equal. */
  const askFor = (solving) => {
    if (s.screen !== 'calc' || s.app === 'basen' || !s.doc.row.length) return
    const at = s.doc.row.indexOf('=')
    const names = [...new Set(variablesIn(solving || at < 0 ? s.doc.row : s.doc.row.slice(at + 1)))]
    const target = solving ? (names.includes('x') ? 'x' : names[0]) : null
    if (solving && !target) return void (error = 'Variable ERROR')
    ;[s.result, s.format] = [null, null]
    ask = { names: solving ? [...names.filter((name) => name !== target), target] : names, i: 0, doc: emptyDoc(), target }
    if (!names.length) finish()
  }
  const finish = () => {
    const { target } = ask
    const at = s.doc.row.indexOf('=')
    ask = null
    if (!target) return calculate(s.doc.row.slice(at + 1))
    const found = attempt(() => {
      const [f, g] = (at < 0 ? [s.doc.row, ['0']] : [s.doc.row.slice(0, at), s.doc.row.slice(at + 1)]).map((row) => compile(row))
      const side = (x) => {
        const there = { ...env(), vars: { ...s.vars, [target]: val(x) } }
        return sub(f(there), g(there)).re
      }
      const x = solve(side, (s.vars[target] ?? num(0)).re)
      return [near(x), val(Math.abs(side(x)) < 1e-9 ? 0 : side(x))]
    })
    if (!found) return
    s.vars = { ...s.vars, [target]: plainValue(found[0]) }
    answered(found[0], [[`${nameOf(target)}=`, found[0]], ['L−R=', found[1]]])
  }
  const given = () => {
    if (ask.doc.row.length) {
      const value = attempt(() => compile(ask.doc.row)(env()))
      if (!value) return
      s.vars = { ...s.vars, [ask.names[ask.i]]: plainValue(value) }
    }
    ask.i += 1
    ask.doc = emptyDoc()
    if (ask.i >= ask.names.length) finish()
  }
  /* The answer on the display, worked out first where there's none yet; null when that fails. */
  const current = () => {
    if (s.screen !== 'calc' || s.app === 'basen') return null
    if (!s.result) calculate()
    return error ? null : s.result ?? s.ans
  }
  const recall = (direction) => {
    const next = s.result ? (s.back ?? s.history.length) + direction : direction < 0 ? s.history.length - 1 : -1
    if (!s.history[next]) return
    s.back = next
    s.doc = emptyDoc(copy(s.history[next].row))
    ;[s.result, s.format] = [s.history[next].value, null]
  }

  const toMemory = (how) => {
    const value = current()
    if (value) s.vars = { ...s.vars, M: plainValue(how(s.vars.M ?? num(0), value)) }
  }

  /* ---------- menus: items [label, action | more items, is it the chosen one?] ---------- */

  const open = (items, more = {}) => menus.push({ items, at: Math.max(0, items.findIndex((item) => item[2] === true)), ...more })
  const typed = (label, nodes, slot = null, operator = false) => [label, () => put(nodes, slot, operator)]
  const fixedPow = (a) => template('pow', { a, fixed: true })
  const catalog = () => {
    if (s.app === 'basen' && s.screen === 'calc') return ['and', 'or', 'xor', 'xnor'].map((name) => typed(name, [name], null, true)).concat([typed('Not(', ['Not(']), typed('Neg(', ['Neg('])])
    const slotted = (label, key) => [label, () => type(key)]
    return [
      ['Func Analysis', [slotted('Derivative(d/dx)', 'diff'), slotted('Integration(∫)', 'int'), slotted('Summation(Σ)', 'sum'), slotted('Product(Π)', 'prod'), typed('f(', ['f(']), typed('g(', ['g(']), slotted('Logarithm(logab)', 'log'), typed('Common Log(log)', ['log(']), typed('Natural Log(ln)', ['ln('])]],
      ['Probability', [typed('%', ['%'], null, true), typed('Factorial(!)', ['!'], null, true), typed('Permutation(P)', ['P'], null, true), typed('Combination(C)', ['𝐂'], null, true), typed('Random Number', ['Ran#']), typed('Random Integer', ['RanInt#('])]],
      ['Numeric Calc', [slotted('Absolute Value', 'abs'), typed('Round Off', ['Rnd(']), typed('Integer Part', ['Int(']), typed('Largest Integer', ['Intg(']), typed('GCD', ['GCD(']), typed('LCM', ['LCM(']), typed('Remainder(÷R)', ['÷R'], null, true)]],
      ['Angle/Coord/Sexa', [typed('Degrees(°)', ['°'], null, true), typed('Radians(ʳ)', ['ʳ'], null, true), typed('Gradians(ᵍ)', ['ᵍ'], null, true), typed('Rect to Polar', ['Pol(']), typed('Polar to Rect', ['Rec(']), typed('Deg Min Sec', ['˚'])]],
      ['Hyperbolic/Trig', ['sinh(', 'cosh(', 'tanh(', 'sinh⁻¹(', 'cosh⁻¹(', 'tanh⁻¹(', 'sin(', 'cos(', 'tan(', 'sin⁻¹(', 'cos⁻¹(', 'tan⁻¹('].map((name) => typed(name, [name])), { cols: 2 }],
      ['Engineer Symbol', Object.keys(PREFIXES).map((name) => typed(name, [`u:${name}`], null, true)), { cols: 2 }],
      ['Sci Constants', Object.entries(CONSTANTS).map(([name, list]) => [name, list.map(([id]) => typed(id, [`k:${id}`])), { cols: 2 }])],
      ['Unit Conversions', Object.entries(CONVERSIONS).map(([name, list]) => [name, list.flatMap(([from, to]) => [typed(`${from}▸${to}`, [`c:${from}▸${to}`], null, true), typed(`${to}▸${from}`, [`c:${to}▸${from}`], null, true)])])],
      ...(s.app === 'complex' ? [['Complex', [typed('i', ['i']), typed('∠', ['∠'], null, true), typed('Argument', ['Arg(']), typed('Conjugate', ['Conjg(']), typed('Real Part', ['ReP(']), typed('Imaginary Part', ['ImP('])]]] : []),
      ['Others', [typed('Ans', ['Ans']), typed('PreAns', ['PreAns']), typed('π', ['π']), typed('e', ['e']), typed('√(', ['√(']), typed('x³', [fixedPow(['3'])], null, true), typed('=', ['='])], { cols: 2 }],
    ]
  }
  const inCatalog = (name) => catalog().find(([label]) => label === name)?.[1]
  const settingsMenu = () => {
    const set = s.settings
    const choose = (key, list) => list.map(([label, value]) => [label, () => (set[key] = value), JSON.stringify(set[key]) === JSON.stringify(value)])
    const digits = (kind, from, to) => choose('number', Array.from({ length: to - from + 1 }, (_, i) => [`${kind === 'fix' ? 'Fix' : kind === 'sci' ? 'Sci' : 'Norm'} ${from + i}`, [kind, from + i]]))
    return [
      ['Calc Settings', [
        ['Input/Output', choose('output', [['MathI/MathO', 'math'], ['MathI/DecimalO', 'decimal']]), { radio: true }],
        ['Angle Unit', choose('angle', [['Degree', 'deg'], ['Radian', 'rad'], ['Gradian', 'gra']]), { radio: true }],
        ['Number Format', [['Fix', digits('fix', 0, 9), { radio: true, cols: 2 }], ['Sci', digits('sci', 1, 10), { radio: true, cols: 2 }], ['Norm', digits('norm', 1, 2), { radio: true }]]],
        ['Fraction Result', choose('fraction', [['Mixed', 'mixed'], ['Improper', 'improper']]), { radio: true }],
        ['Complex Result', choose('complex', [['a+bi', 'rect'], ['r∠θ', 'polar']]), { radio: true }],
        ['Decimal Mark', choose('mark', [['Dot', 'dot'], ['Comma', 'comma']]), { radio: true }],
        ['Digit Separator', choose('group', [['On', true], ['Off', false]]), { radio: true }],
      ]],
      ['System Settings', [['Contrast', choose('contrast', [['1 Light', 1], ['2', 2], ['3', 3], ['4', 4], ['5 Dark', 5]]), { radio: true }]]],
      ['Reset', [
        ['Settings & Data', () => (s = { ...s, settings: { ...SETTINGS }, history: [], forms: {}, doc: emptyDoc(), result: null })],
        ['Variable Memory', () => ([s.vars, s.ans, s.pre] = [{}, num(0), num(0)])],
        ['Initialize All', () => (s = { ...start(), model: s.model, screen: 'home' })],
      ]],
    ]
  }
  const variablesMenu = () => VARIABLES.map((name) => [`${nameOf(name)}=${flat(valueRow(s.vars[name] ?? num(0), null, s.settings))}`, [['Recall', () => put([name])], ['Store', () => (s.vars = { ...s.vars, [name]: plainValue(s.result && !('whole' in s.result) ? s.result : s.ans) })]]])
  const functionsMenu = () => [typed('f(x)', ['f(']), typed('g(x)', ['g(']), ...['f', 'g'].map((name) => [`Define ${name}(x)`, () => (define = { name, doc: emptyDoc(copy(s[name])) })])]
  const toolsMenu = () => (s.screen === 'form' ? [['Delete All', () => ((s.forms[s.kind] = undefined), (cell = { r: 0, c: 0 }), (shown = null))], ...(form(s.kind).grow ? [['Delete Row', () => (cells().length > 1 ? cells().splice(cell.r, 1) : null, move(0, 0))]] : []), ['Execute', () => work()]] : [...(s.app === 'basen' ? [] : [['Calc with Values', () => askFor(false)], ['Solve for x', () => askFor(true)], ['Add to M', () => toMemory(add)], ['Subtract from M', () => toMemory(sub)]]), ['Undo', () => undo && ((s.doc = undo), (s.result = null))], ['Delete History', () => (s.history = [])]])
  const formatMenu = () => {
    if (s.app === 'basen') return BASES.map(([base, label]) => [label, () => ((s.base = base), s.result ? (s.doc = emptyDoc(baseRow(s.last, base))) : (s.doc = emptyDoc())), s.base === base])
    if (!s.result || s.result.pair || s.screen !== 'calc') return null
    return formatsOf(s.result, s.app === 'complex').map((k) => [FORMATS[k], () => (s.format = k === 'standard' ? { k: s.settings.fraction === 'mixed' ? 'mixed' : 'standard' } : { k })])
  }
  const wired = (items) => items.map(([label, action]) => [label, typeof action === 'string' ? () => openForm(action) : wired(action)])
  const openApp = (id) => {
    if (s.app !== id && LINES.has(id)) [s.doc, s.result, s.format] = [emptyDoc(), null, null]
    ;[s.app, menus, edit, shown, define] = [id, [], null, null, null]
    if (LINES.has(id)) s.screen = 'calc'
    else if (id === 'table') openForm('table')
    else {
      s.screen = 'apps'
      open(wired(APP_MENUS[id]))
    }
  }
  const goHome = () => {
    ;[s.screen, menus, edit, shown, define] = ['home', [], null, null, null]
    s.at = Math.max(0, APPS.findIndex(([id]) => id === s.app))
  }

  const inMenu = (key) => {
    const menu = menus.at(-1)
    const { items, cols = 1 } = menu
    const last = items.length - 1
    if (key === 'up') menu.at = menu.at - cols < 0 ? (cols === 1 ? last : menu.at) : menu.at - cols
    else if (key === 'down') menu.at = menu.at + cols > last ? (cols === 1 ? 0 : menu.at) : menu.at + cols
    else if (key === 'pageup') menu.at = Math.max(0, menu.at - 4 * cols)
    else if (key === 'pagedown') menu.at = Math.min(last, menu.at + 4 * cols)
    else if (cols > 1 && (key === 'left' || key === 'right')) menu.at = Math.max(0, Math.min(last, menu.at + (key === 'left' ? -1 : 1)))
    else if (key === 'back' || key === 'left' || key === 'ac') {
      if (key === 'ac' && s.screen !== 'apps') menus = []
      else menus.pop()
      if (!menus.length && s.screen === 'apps') goHome()
    } else if (key === 'ok' || key === 'exe' || (key === 'right' && Array.isArray(items[menu.at][1]))) {
      const [, action, more] = items[menu.at]
      if (Array.isArray(action)) open(action, typeof more === 'object' ? more : {})
      else {
        if (menu.radio && !menu.close) items.forEach((item, i) => (item[2] = i === menu.at))
        else menus = []
        action()
      }
    }
  }

  /* ---------- keys ---------- */

  function press(input) {
    if (!s.on) {
      if (input === 'on') s.on = true
      return
    }
    if (input === 'shift' || input === 'alpha') return void (layer = layer === input ? null : input)
    const map = KEYMAPS[s.model]
    const was = layer
    layer = null
    const letter = VARIABLES.includes(input) ? input : map.alpha?.[input]
    if (was === 'sto') return void (VARIABLES.includes(letter) && (s.vars = { ...s.vars, [letter]: plainValue(s.result ?? s.ans) }))
    const bases = s.app === 'basen' && s.screen === 'calc' && !was
    const key = (bases && (map.base?.[input] ?? (s.base === 16 && /^[A-F]$/.test(letter) ? letter : null))) || (map[was ?? 'plain']?.[input] ?? input)
    if (key === 'off') return void ([s.on, menus, error] = [false, [], null])
    if (error) {
      error = null
      if (['ac', 'left', 'right', 'back', 'ok', 'exe'].includes(key)) return
    }
    if (Array.isArray(key)) return void (menus.length || s.app === 'basen' || put(key, null, OPERATORS.has(key[0])))
    if (key === 'qr') return void (error = 'No QR Code')
    if (key.startsWith('app:')) return openApp(key.slice(4))
    if (key.startsWith('base:')) return void formatMenu().find((item) => item[1] && BASES.find(([base]) => `base:${base}` === key)[1] === item[0])[1]()
    if (key === 'ins') return void (inserting = !inserting)
    if (key === 'on' || key === 'home') ask = null
    if (key === 'on' || key === 'home') return void (key === 'home' ? goHome() : (menus = s.screen === 'apps' ? menus : []))
    const lists = { settings: settingsMenu, catalog, tools: toolsMenu, variable: variablesMenu, function: functionsMenu, format: formatMenu, optn: s.screen === 'form' ? toolsMenu : catalog, const: () => inCatalog('Sci Constants'), conv: () => inCatalog('Unit Conversions'), hyp: () => inCatalog('Hyperbolic/Trig')?.slice(0, 6), drg: () => inCatalog('Angle/Coord/Sexa')?.slice(0, 3), reset: () => settingsMenu()[2][1] }
    if (lists[key]) {
      if (s.screen === 'apps' || (s.screen === 'home' && key !== 'settings')) return
      menus = []
      const items = lists[key]()
      if (items) open(items, { cols: key === 'variable' || key === 'hyp' ? 2 : 1, close: true, radio: key === 'format' && s.app === 'basen' })
      return
    }
    if (menus.length) return void inMenu(key)
    if (s.screen === 'home') {
      const step = { left: -1, right: 1, up: -3, down: 3, pageup: -6, pagedown: 6 }[key]
      if (step && APPS[s.at + step]) s.at += step
      else if (key === 'ok' || key === 'exe') openApp(APPS[s.at][0])
      return
    }
    const at = doc()
    const arrows = { left: () => left(at), right: () => right(at), up: () => vertical(at, -1), down: () => vertical(at, 1) }
    if (ask) {
      if (arrows[key]) arrows[key]()
      else if (key === 'del') backspace(at)
      else if (key === 'ac') ask = ask.doc.row.length ? { ...ask, doc: emptyDoc() } : null
      else if (key === 'back') ask = null
      else if (key === 'exe' || key === 'ok') given()
      else type(key)
      return
    }
    if (define) {
      if (arrows[key]) arrows[key]()
      else if (key === 'del') backspace(at)
      else if (key === 'ac') define.doc = emptyDoc()
      else if (key === 'back') define = null
      else if (key === 'exe' || key === 'ok') {
        s[define.name] = define.doc.row
        define = null
      } else type(key)
      return
    }
    if (s.screen === 'form') return void inForm(key, arrows)
    const toggle = { approx: 'decimal', sd: 'decimal', sexa: 'sexa', fact: 'prime' }[key] ?? (key === 'dms' && s.result ? 'sexa' : null)
    if (key === 'exe') calculate()
    else if (key === 'calc' || key === 'solve') askFor(key === 'solve')
    else if (toggle) {
      const value = current()
      if (value && s.result && formatsOf(s.result).includes(toggle)) s.format = s.format?.k === toggle ? null : { k: toggle }
    } else if (key === 'mixedform') {
      if (current() && s.result) s.format = { k: s.format?.k === 'mixed' || (!s.format && s.settings.fraction === 'mixed') ? 'improper' : 'mixed' }
    } else if (key === 'eng' || key === 'back-eng') {
      if (current() && s.result && !s.result.im) s.format = { k: 'eng', by: s.format?.k === 'eng' ? (s.format.by ?? 0) + (key === 'eng' ? -1 : 1) : key === 'eng' ? 0 : 1 }
    } else if (key === 'sto') layer = current() ? 'sto' : null
    else if (key === 'mplus' || key === 'mminus') toMemory(key === 'mplus' ? add : sub)
    else if (key === 'undo') {
      if (undo) [s.doc, s.result, undo] = [undo, null, null]
    } else if (key === 'ac') [s.doc, s.result, s.format] = [emptyDoc(), null, null]
    else if (key === 'del') {
      if (s.result) [s.result, s.format] = [null, null]
      else {
        undo = copy(s.doc)
        backspace(s.doc)
      }
    } else if (key === 'left' || key === 'right') {
      if (s.result) [s.doc.cur, s.result, s.format] = [[key === 'left' ? s.doc.row.length : 0], null, null]
      else if (!arrows[key]() && s.doc.row.length) s.doc.cur = [key === 'left' ? s.doc.row.length : 0]
    } else if (key === 'up' || key === 'down') {
      if (s.app !== 'basen' && (s.result || !arrows[key]())) recall(key === 'up' ? -1 : 1)
    } else if (key !== 'back' && key !== 'ok' && !key.startsWith('page')) type(key)
  }

  function inForm(key, arrows) {
    if (edit) {
      if (arrows[key]) {
        if (!arrows[key]() && (key === 'up' || key === 'down')) commit()
      } else if (key === 'del') backspace(edit)
      else if (key === 'ac' || key === 'back') edit = null
      else if (key === 'exe' || key === 'ok') commit()
      else type(key)
      return
    }
    const step = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1], pageup: [-4, 0], pagedown: [4, 0] }[key]
    if (step) {
      if (shown?.items) shown.at = Math.max(0, Math.min(shown.items.length - 1, shown.at + (step[0] || step[1])))
      else move(...step)
    } else if (shown && ['ac', 'back', 'exe', 'ok'].includes(key)) shown = null
    else if (key === 'back') s.app === 'table' ? goHome() : openApp(s.app)
    else if (key === 'exe' || key === 'ok') work()
    else if (key === 'del') cells()[cell.r][cell.c] = blankCell(form(s.kind), cell.r, cell.c)
    else if (key !== 'ac') type(key)
  }

  /* ---------- the display ---------- */

  /* `all`: every sign there is, for the faint ones that are off. */
  const status = (p, all = false) => {
    // white letters on a dark tag
    const tag = (text, x) => {
      const w = textWidth(text)
      write(p, text, x + 1, 1)
      invert(p, x, 0, w + 2, 9)
    }
    if (all || layer) tag(layer === 'sto' ? 'STO' : layer === 'alpha' ? 'A' : 'S', 2)
    if (inserting) write(p, '▸', 14, 0)
    write(p, s.settings.output === 'math' ? '√□' : '√.', 24, 1)
    if (s.app === 'basen') tag(BASES.find(([base]) => base === s.base)[2], 42)
    else for (const [angle, x] of [['deg', 42], ['rad', 51], ['gra', 60]]) if (all || angle === s.settings.angle) tag(angle[0].toUpperCase(), x)
    if (all || s.settings.number[0] === 'fix') write(p, 'FIX', 72, 1)
    if (all || s.settings.number[0] === 'sci') write(p, 'SCI', 91, 1)
    if (all || (s.app === 'complex' && s.settings.complex !== 'polar')) write(p, 'i', 110, 1)
    if (all || (s.app === 'complex' && s.settings.complex === 'polar')) write(p, '∠', 116, 1)
    // the sun: runs on light
    for (const [x, y] of [[3, 0], [0, 3], [6, 3], [3, 6], [1, 1], [5, 1], [1, 5], [5, 5]]) dot(p, 180 + x, 1 + y)
    fill(p, 182, 3, 3, 3)
    if (all) write(p, '▲▼', 160, 1)
    else if (s.screen === 'calc' && s.app !== 'basen') {
      if (s.history.length && (!s.result || s.back > 0)) write(p, '▲', 160, 1)
      if (s.result && s.back < s.history.length - 1) write(p, '▼', 160 + textWidth('▲') + 1, 1)
    }
  }
  /* The line being typed, scrolled so that the cursor shows. */
  const typedLine = (p, at, { x = 2, top = 11, bottom = HEIGHT, lead = '', blink = true, cursor = true, bold = true } = {}) => {
    if (lead) x = write(p, lead, x, top, bold ? 'bold' : 'small') + 1
    const box = layout(dressed(at.row, s.settings), bold, cursor ? at.cur : null)
    const room = WIDTH - x - 3
    const spot = box.cursor
    let dx = 0
    let dy = 0
    if (spot && box.w > room) dx = Math.max(0, Math.min(box.w - room, spot.x - Math.floor(room * 0.7)))
    const tall = box.up + box.down
    if (spot && tall > bottom - top) dy = Math.max(0, Math.min(tall - (bottom - top), box.up + spot.y - Math.floor((bottom - top) / 2)))
    const layer = blank()
    const y = top + box.up - dy
    box.draw(layer, x - dx, y)
    for (let j = top; j < bottom; j += 1) for (let i = x; i < WIDTH; i += 1) if (layer[j * WIDTH + i]) dot(p, i, j)
    if (spot && blink) for (let j = y + spot.y - spot.up; j < y + spot.y + spot.down; j += 1) if (j >= top && j < bottom) fill(p, x + spot.x - dx, j, spot.w, 1)
    if (dx) write(p, '◂', 0, Math.min(HEIGHT - 8, y - 3))
    if (box.w - dx > room) write(p, '▸', WIDTH - 3, Math.min(HEIGHT - 8, y - 3))
    return top + tall
  }
  const answer = (p, row, bottom = HEIGHT - 1, lead = '') => {
    let box = layout(row)
    if (box.w + textWidth(lead, 'bold') > WIDTH - 4 || box.up + box.down > 52) box = layout(row, false)
    const x = Math.max(2, WIDTH - 2 - box.w)
    const y = bottom - box.down
    const from = x - (lead ? textWidth(lead, 'bold') + 3 : 0)
    fill(p, from - 2, y - box.up - 1, WIDTH, box.up + box.down + 2, 0)
    box.draw(p, x, y)
    if (lead) write(p, lead, from, y - 4, 'bold')
    return y - box.up - 2
  }
  const bar = (p, at, visible, all, top = 0, height = HEIGHT) => {
    if (all <= visible) return
    const size = Math.max(6, Math.round((height * visible) / all))
    fill(p, WIDTH - 2, top + Math.round(((height - size) * at) / (all - visible)), 2, size)
  }
  const drawMenu = (p, { items, at, cols = 1, radio }) => {
    const lines = Math.ceil(items.length / cols)
    const line = Math.floor(at / cols)
    const first = Math.max(0, Math.min(line - 1, lines - 4))
    const w = Math.floor((WIDTH - 5) / cols)
    items.forEach(([label, action, chosen], i) => {
      const y = (Math.floor(i / cols) - first) * 16
      if (y < 0 || y > 48) return
      const x = (i % cols) * w
      const mark = radio ? (chosen === true ? '◉ ' : '○ ') : ''
      write(p, mark + label, x + 3, y + 3, 'tall', w - (Array.isArray(action) && cols === 1 ? 12 : 5))
      if (Array.isArray(action) && cols === 1) write(p, '▸', w - 6, y + 3, 'tall')
      if (i === at) invert(p, x, y, w - 1, 15)
    })
    bar(p, first, 4, lines)
  }
  const drawHome = (p) => {
    const first = Math.max(0, Math.min(Math.floor(s.at / 3), Math.ceil(APPS.length / 3) - 2)) * 3
    APPS.slice(first, first + 6).forEach(([id, name], i) => {
      const [x, y] = [(i % 3) * 63, Math.floor(i / 3) * 32]
      ICONS[id](p, x + 31, y + 9)
      write(p, name, x + Math.floor((62 - textWidth(name, 'tall')) / 2), y + 20, 'tall')
      if (first + i === s.at) {
        invert(p, x, y, 62, 31)
        for (const [cx, cy] of [[x, y], [x + 61, y], [x, y + 30], [x + 61, y + 30]]) dot(p, cx, cy, 0)
      }
    })
    bar(p, first / 3, 2, APPS.length / 3)
  }
  /* A grid of cells with the chosen one written out below. */
  const drawGrid = (p, { rows, heads, labels, r, c, list }) => {
    const cols = rows[0].length
    const lead = list ? Math.max(...labels.map((label) => textWidth(label))) + 5 : labels ? 9 : rows.length > 4 || heads ? 13 : 0
    const w = Math.floor((WIDTH - 3 - lead) / cols)
    const top = heads ? 9 : 0
    const visible = heads ? 4 : 5
    heads?.forEach((head, i) => write(p, head, lead + i * w + Math.floor((w - textWidth(head)) / 2), 0, 'small', w - 1))
    if (heads) fill(p, 0, 8, WIDTH - 3, 1)
    const first = Math.max(0, Math.min(r - Math.floor(visible / 2), rows.length - visible))
    rows.slice(first, first + visible).forEach((row, i) => {
      const y = top + i * 9
      if (labels) write(p, labels[first + i] ?? '', 1, y + 1)
      else if (lead) write(p, String(first + i + 1), 1, y + 1)
      row.forEach((text, j) => {
        const x = lead + j * w
        const tw = textWidth(text)
        write(p, text, list ? x + 2 : x + Math.max(2, w - 2 - tw), y + 1, 'small', w - 3)
        if (first + i === r && j === c) invert(p, x, y, w - 1, 9)
      })
    })
    bar(p, first, visible, rows.length, top, 45 - top)
    fill(p, 0, 46, WIDTH, 1)
  }

  /** The dots now on; `blink`: whether the cursor shows at this moment. */
  function frame(blink = true) {
    const p = blank()
    if (!s.on) return p
    if (menus.length) {
      drawMenu(p, menus.at(-1))
      return p
    }
    if (error) {
      write(p, error, 4, 10, 'bold')
      write(p, 'AC :Cancel', 4, 34, 'tall')
      write(p, '◂ ▸:Goto', 4, 48, 'tall')
      return p
    }
    if (s.screen === 'home') drawHome(p)
    else if (define) {
      status(p)
      typedLine(p, define.doc, { lead: `${define.name}(\uE003)=`, blink })
    } else if (s.screen === 'form') {
      const look = form(s.kind)
      if (shown?.items) {
        let y = 1
        for (const [label, row] of shown.items.slice(shown.at)) {
          let box = layout(row)
          const lead = textWidth(label, 'bold') + 4
          if (box.w + lead > WIDTH - 6) box = layout(row, false)
          if (y + box.up + box.down > HEIGHT && y > 1) break
          write(p, label, 3, y + box.up - 4, 'bold')
          box.draw(p, label ? Math.max(3 + lead, WIDTH - 6 - box.w) : 3, y + box.up)
          y += box.up + box.down + 5
        }
        bar(p, shown.at, 1, shown.items.length)
        return p
      }
      const table = shown?.table
      const rows = table ? table.rows : cells().map((row) => row.map((value) => (value === null ? '' : flat(Array.isArray(value) ? value : show(value)))))
      const place = table ? shown : cell
      drawGrid(p, { rows: table ? rows.map((row) => row.map(flat)) : rows, heads: table ? table.heads : look.heads, labels: table ? null : look.labels, r: place.r, c: place.c, list: !table && look.list })
      if (edit) typedLine(p, edit, { top: 50, blink })
      else {
        const value = table ? rows[place.r][place.c] : cells()[place.r][place.c]
        const row = value === null ? null : Array.isArray(value) ? value : show(value)
        // two storeys don't fit in the bottom line
        if (row?.length) {
          const tall = layout(row)
          if (tall.up + tall.down > 13 || tall.w > WIDTH - 6) write(p, flat(row), Math.max(2, WIDTH - 3 - textWidth(flat(row), 'tall')), 51, 'tall', WIDTH - 4)
          else answer(p, row, HEIGHT - 1)
          fill(p, 0, 46, WIDTH, 1)
        }
      }
    } else if (ask) {
      status(p)
      typedLine(p, s.doc, { bottom: 38, cursor: false, blink: false })
      const name = ask.names[ask.i]
      fill(p, 0, 38, WIDTH, HEIGHT - 38, 0)
      if (ask.target === name) write(p, 'Solve for', 2, 41)
      if (ask.doc.row.length) typedLine(p, ask.doc, { top: 51, lead: `${nameOf(name)}=`, blink })
      else {
        write(p, `${nameOf(name)}=`, 2, 51, 'bold')
        const now = flat(show(s.vars[name] ?? num(0)))
        write(p, now, WIDTH - 3 - textWidth(now, 'tall'), 51, 'tall')
      }
    } else {
      status(p)
      typedLine(p, s.doc, { blink, cursor: !s.result })
      if (s.result) {
        if (s.result.pair) s.result.pair.toReversed().reduce((bottom, [label, value]) => answer(p, show(value, s.format), bottom, label), HEIGHT - 1)
        else answer(p, 'whole' in s.result ? baseRow(s.result.whole, s.base) : show(s.result, s.format))
      }
    }
    return p
  }

  // saved while an app's menu was open: open it again
  if (s.screen === 'apps') openApp(s.app)

  return {
    press,
    frame,
    /** The signs of the top line that are off, which still show a little; null where there is none. */
    get ghost() {
      if (!s.on || menus.length || error || (s.screen !== 'calc' && !define)) return null
      const p = blank()
      status(p, true)
      return p
    },
    get model() {
      return s.model
    },
    setModel(model) {
      ;[s.model, layer] = [KEYMAPS[model] ? model : 'cw', null]
      s.settings.mark = s.model === 'de' ? 'comma' : 'dot'
    },
    /** What was worked out, newest first: { at, row, answer, text }; the rows as strips of dots. */
    get history() {
      return s.history.map(({ row, value }, at) => {
        const answer = value.pair ? [...value.pair[0][0], ...show(value.pair[0][1])] : show(value)
        const typed = dressed(row, s.settings)
        return { at, row: strip(typed), answer: strip(answer), text: `${flat(typed)} = ${flat(answer)}` }
      }).toReversed()
    },
    recall(at) {
      if (!s.history[at]) return
      if (s.screen !== 'calc' || s.app === 'basen') openApp('calculate')
      ;[menus, error, ask, define] = [[], null, null, null]
      s.doc = emptyDoc(copy(s.history[at].row))
      ;[s.on, s.result, s.format, s.back] = [true, s.history[at].value, null, at]
    },
    forget() {
      s.history = []
    },
    save: () => copy(s),
    get on() {
      return s.on
    },
    get contrast() {
      return s.settings.contrast
    },
    get base() {
      return s.app === 'basen' ? s.base : 0
    },
    /** The display in words, for screen readers. */
    get text() {
      if (!s.on) return ''
      if (menus.length) return menus.at(-1).items[menus.at(-1).at][0]
      if (error) return error
      if (s.screen === 'home') return APPS[s.at][1]
      if (s.screen === 'form' && !define) return shown?.items ? shown.items.map(([label, row]) => label + flat(row)).join(', ') : edit ? flat(edit.row) : ''
      if (ask) return `${nameOf(ask.names[ask.i])}=${flat(dressed(ask.doc.row, s.settings))}`
      const answer = s.result ? ('whole' in s.result ? baseRow(s.result.whole, s.base).join('') : s.result.pair ? s.result.pair.map(([label, value]) => label + flat(show(value))).join(', ') : flat(show(s.result, s.format))) : ''
      return `${flat(dressed(doc()?.row ?? [], s.settings))}${answer ? ` = ${answer}` : ''}`
    },
  }
}

/* The apps' pictures, drawn around their middle. */
const word = (text) => (p, x, y) => write(p, text, x - Math.floor(textWidth(text, 'bold') / 2), y - 4, 'bold')
const box = (p, x, y, w, h) => {
  fill(p, x, y, w, h)
  fill(p, x + 1, y + 1, w - 2, h - 2, 0)
}
const ICONS = {
  calculate: (p, x, y) => {
    write(p, '×', x - 8, y - 7, 'bold')
    write(p, '÷', x + 2, y - 7, 'bold')
    write(p, '+', x - 3, y + 1, 'bold')
    write(p, '−', x + 7, y + 1, 'bold')
  },
  statistics: (p, x, y) => {
    fill(p, x - 11, y - 7, 1, 15)
    fill(p, x - 11, y + 7, 23, 1)
    ;[5, 9, 13, 7].forEach((h, i) => fill(p, x - 8 + i * 5, y + 7 - h, 4, h))
  },
  distribution: (p, x, y) => {
    fill(p, x - 14, y + 7, 29, 1)
    for (let i = -13; i <= 13; i += 1) {
      const h = Math.round(13 * Math.exp(-(i * i) / 32))
      if (Math.abs(i) < 5) fill(p, x + i, y + 7 - h, 1, h)
      else fill(p, x + i, y + 6 - h, 1, 2)
    }
  },
  table: (p, x, y) => {
    fill(p, x - 11, y - 7, 23, 4)
    for (let i = 0; i < 4; i += 1) fill(p, x - 11, y - 7 + i * 5, 23, 1)
    for (let i = 0; i < 3; i += 1) fill(p, x - 11 + i * 11, y - 7, 1, 16)
  },
  equation: word('xy=0'),
  inequality: word('xy>0'),
  complex: (p, x, y) => {
    fill(p, x - 12, y + 7, 25, 1)
    fill(p, x - 12, y - 7, 1, 15)
    for (let i = 0; i < 12; i += 1) fill(p, x - 11 + i, y + 6 - i, 2, 1)
    write(p, 'i', x + 5, y - 6, 'bold')
  },
  basen: (p, x, y) => {
    write(p, '10', x - 14, y - 4, 'bold')
    write(p, '▸', x - 0, y - 4, 'bold')
    write(p, 'A', x + 7, y - 4, 'bold')
  },
  matrix: (p, x, y) => {
    for (const side of [-1, 1]) {
      fill(p, x + side * 11, y - 7, 1, 15)
      fill(p, x + side * 11 - (side > 0 ? 2 : 0), y - 7, 3, 1)
      fill(p, x + side * 11 - (side > 0 ? 2 : 0), y + 7, 3, 1)
    }
    for (const dx of [-7, -1, 5]) for (const dy of [-5, -1, 3]) fill(p, x + dx, y + dy, 3, 3)
  },
  vector: (p, x, y) => {
    for (let i = 0; i < 13; i += 1) fill(p, x - 9 + i, y + 6 - i, 2, 1)
    fill(p, x, y - 7, 6, 2)
    fill(p, x + 4, y - 7, 2, 6)
  },
  ratio: word('a:b'),
  mathbox: (p, x, y) => {
    box(p, x - 14, y - 5, 13, 13)
    box(p, x + 1, y - 7, 13, 13)
    fill(p, x - 9, y, 3, 3)
    for (const [dx, dy] of [[3, -5], [9, -5], [6, -2], [3, 1], [9, 1]]) fill(p, x + dx, y + dy, 2, 2)
  },
}
