/*
 * The calculator's apps with a form: values go into cells, EXE works them
 * out. Every kind says what its cells look like (`form(kind)`) and what comes
 * out (`run`): items [label, nodes], or a table.
 */
import { CalcError, add, compile, div, mul, nearFraction, neg, num, of, power, solve, sqrt, sub, val } from './math.js'

const chars = (text) => [...String(text)]
const fail = (kind) => {
  throw new CalcError(kind)
}
const isZero = (v) => Math.abs(v.re) < 1e-13 && Math.abs(v.im) < 1e-13
export const near = (n) => val(n, 0, nearFraction(n, 999))

/** The menus of the apps: [label, kind | more items]. */
export const APP_MENUS = {
  statistics: [['1-Variable', 'stat1'], ['y=a+bx', 'reg:lin'], ['y=a+bx+cx²', 'reg:quad'], ['y=a+b·ln(x)', 'reg:log'], ['y=a·e^(bx)', 'reg:exp'], ['y=a·b^x', 'reg:ab'], ['y=a·x^b', 'reg:pow'], ['y=a+b/x', 'reg:inv']],
  distribution: [['Binomial PD', 'dist:bpd'], ['Binomial CD', 'dist:bcd'], ['Normal PD', 'dist:npd'], ['Normal CD', 'dist:ncd'], ['Inverse Normal', 'dist:inv'], ['Poisson PD', 'dist:ppd'], ['Poisson CD', 'dist:pcd']],
  equation: [['Simul Equation', [['2 Unknowns', 'sim:2'], ['3 Unknowns', 'sim:3'], ['4 Unknowns', 'sim:4']]], ['Polynomial', [['ax²+bx+c', 'poly:2'], ['ax³+bx²+cx+d', 'poly:3'], ['ax⁴+bx³+cx²+…', 'poly:4']]], ['Solver', 'solver']],
  inequality: [['ax²+bx+c', 2], ['ax³+bx²+cx+d', 3], ['ax⁴+bx³+cx²+…', 4]].map(([label, n]) => [label, ['>', '<', '≥', '≤'].map((sign) => [`${label.length > 9 ? '…' : label}${sign}0`, `ineq:${n}:${sign}`])]),
  matrix: [['A+B', 'add'], ['A−B', 'sub'], ['A×B', 'mul'], ['Determinant', 'det'], ['Inverse', 'inv'], ['Transpose', 'trn'], ['A²', 'sq']].map(([label, op]) => [label, [2, 3, 4].map((n) => [`${n}×${n}`, `mat:${op}:${n}`])]),
  vector: [['A+B', 'add'], ['A−B', 'sub'], ['Dot Product', 'dot'], ['Cross Product', 'cross'], ['Angle', 'angle'], ['Unit Vector', 'unit'], ['Length', 'len']].map(([label, op]) => [label, (op === 'cross' ? [3] : [2, 3]).map((n) => [`${n} Dimensions`, `vec:${op}:${n}`])]),
  ratio: [['A:B=x:D', 'ratio:d'], ['A:B=C:x', 'ratio:c']],
  mathbox: [['Dice Roll', [['1 Die', 'dice:1'], ['2 Dice', 'dice:2'], ['3 Dice', 'dice:3']]], ['Coin Toss', [['1 Coin', 'coin:1'], ['2 Coins', 'coin:2'], ['3 Coins', 'coin:3']]]],
}

const DISTRIBUTIONS = { bpd: ['x', 'N', 'p'], bcd: ['x', 'N', 'p'], npd: ['x', 'σ', 'μ'], ncd: ['Lower', 'Upper', 'σ', 'μ'], inv: ['Area', 'σ', 'μ'], ppd: ['x', 'λ'], pcd: ['x', 'λ'] }
const LETTERS = ['a', 'b', 'c', 'd', 'e']

/** What a kind's cells look like: { rows, cols, heads, labels, start, exprs, grow }. */
export function form(kind) {
  const [type, a, b] = kind.split(':')
  const n = Number(a)
  const fields = (labels, start = [], exprs = 0) => ({ rows: labels.length, cols: 1, labels, start, exprs, list: true })
  switch (type) {
    case 'stat1':
      return { rows: 1, cols: 2, heads: ['x', 'Freq'], grow: true }
    case 'reg':
      return { rows: 1, cols: 2, heads: ['x', 'y'], grow: true }
    case 'dist':
      return fields(DISTRIBUTIONS[a], DISTRIBUTIONS[a].map((name) => (name === 'σ' ? 1 : 0)))
    case 'table':
      return fields(['f(x)', 'g(x)', 'Start', 'End', 'Step'], [null, null, 1, 5, 1], 2)
    case 'sim':
      return { rows: n, cols: n + 1, heads: [...['x', 'y', 'z', 't'].slice(0, n), '='] }
    case 'poly':
    case 'ineq':
      return { rows: 1, cols: n + 1, heads: LETTERS.slice(0, n + 1) }
    case 'solver':
      return fields(['Eq', 'x≈'], [null, 1], 1)
    case 'mat':
      return { rows: ['add', 'sub', 'mul'].includes(a) ? 2 * Number(b) : Number(b), cols: Number(b), heads: null, block: Number(b) }
    case 'vec':
      return { rows: ['unit', 'len'].includes(a) ? 1 : 2, cols: Number(b), heads: null, block: 1 }
    case 'ratio':
      return fields(a === 'd' ? ['A', 'B', 'D'] : ['A', 'B', 'C'], [1, 1, 1])
    default:
      return fields(['Attempts'], [100])
  }
}

/* ---------- equations ---------- */

/** Gauss with exact fractions where it can; null when there is no single solution. */
function eliminate(matrix) {
  const m = matrix.map((row) => [...row])
  const n = m.length
  let det = num(1)
  for (let i = 0; i < n; i += 1) {
    let pivot = i
    for (let r = i + 1; r < n; r += 1) if (Math.abs(m[r][i].re) > Math.abs(m[pivot][i].re)) pivot = r
    if (isZero(m[pivot][i])) return { m, det: num(0) }
    if (pivot !== i) {
      ;[m[i], m[pivot]] = [m[pivot], m[i]]
      det = neg(det)
    }
    det = mul(det, m[i][i])
    m[i] = m[i].map((v, _, row) => div(v, row[i]))
    for (let r = 0; r < n; r += 1) if (r !== i && !isZero(m[r][i])) m[r] = m[r].map((v, c, row) => sub(v, mul(row[i], m[i][c])))
  }
  return { m, det }
}

const evaluate = (coefs, x) => coefs.reduce((sum, c) => add(mul(sum, x), c), num(0))

/** Every root (complex too) of a polynomial, exact when they are fractions or from a quadratic. */
export function roots(coefs) {
  while (coefs.length > 1 && isZero(coefs[0])) coefs = coefs.slice(1)
  const n = coefs.length - 1
  if (n < 1) fail()
  if (n === 1) return [div(neg(coefs[1]), coefs[0])]
  if (n === 2) {
    const [a, b, c] = coefs
    const root = sqrt(sub(mul(b, b), mul(num(4), mul(a, c))), true)
    return [add(neg(b), root), sub(neg(b), root)].map((top) => div(top, mul(num(2), a)))
  }
  // Durand-Kerner for a first look
  const plain = coefs.map((c) => val(c.re / coefs[0].re, 0, null))
  let found = Array.from({ length: n }, (_, i) => power(val(0.4, 0.9, null, null), num(i), true))
  for (let turn = 0; turn < 500; turn += 1) {
    let moved = 0
    found = found.map((x, i) => {
      const below = found.reduce((all, y, j) => (i === j ? all : mul(all, sub(x, y))), num(1))
      if (!below.re && !below.im) return add(x, val(1e-6, 1e-6, null, null))
      const step = div(evaluate(plain, x), below)
      moved = Math.max(moved, Math.hypot(step.re, step.im))
      return sub(x, step)
    })
    if (moved < 1e-15) break
  }
  // A fraction among them: divide it out and go on exactly.
  for (const x of found) {
    if (Math.abs(x.im) > 1e-4) continue
    for (const digits of [1e12, 1e8, 1e5]) {
      const guess = nearFraction(Math.round(x.re * digits) / digits, 1000)
      if (!guess || !coefs.every((c) => c.er)) continue
      const exact = of(guess)
      const left = evaluate(coefs, exact)
      if (left.re || !left.er) continue
      const rest = []
      for (const c of coefs.slice(0, -1)) rest.push(rest.length ? add(mul(rest.at(-1), exact), c) : c)
      return [exact, ...roots(rest)]
    }
  }
  return found.map((x) => (Math.abs(x.im) < 1e-9 ? val(x.re) : val(Math.abs(x.re) < 1e-13 ? 0 : x.re, x.im, null, null)))
}
const inOrder = (list) => list.toSorted((a, b) => Number(Boolean(a.im)) - Number(Boolean(b.im)) || b.re - a.re || b.im - a.im)
const unique = (list) => list.filter((x, i) => !list.slice(0, i).some((y) => Math.hypot(x.re - y.re, x.im - y.im) < 1e-7))
const index = (i) => '₁₂₃₄'[i]

function inequality(coefs, sign, show) {
  const real = unique(inOrder(roots(coefs)).filter((x) => !x.im)).toReversed()
  const at = (x) => evaluate(coefs, val(x)).re
  const good = (y) => (sign === '>' || sign === '≥' ? y > 0 : y < 0)
  const closed = sign === '≥' || sign === '≤'
  const less = closed ? '≤' : '<'
  const points = real.map((x) => x.re)
  const pieces = [...points, null].map((_, i) => good(at(i === 0 ? (points[0] ?? 0) - 1 : i === points.length ? points.at(-1) + 1 : (points[i - 1] + points[i]) / 2)))
  // stretches of good pieces; a closed one also runs through a touching root
  const parts = []
  let from = null
  pieces.forEach((ok, i) => {
    if (ok && from === null) from = i
    const goesOn = pieces[i + 1] && ok && closed
    if (ok && !goesOn) {
      parts.push([from, i])
      from = null
    }
  })
  const alone = closed ? real.filter((_, i) => !pieces[i] && !pieces[i + 1]) : []
  if (parts.length === 1 && parts[0][0] === 0 && parts[0][1] === points.length) return [['', chars('All Real Numbers')]]
  const items = [
    ...parts.map(([a, b]) => ['', [...(a > 0 ? [...show(real[a - 1]), less] : []), 'x', ...(b < points.length ? [less, ...show(real[b])] : [])], a > 0 ? real[a - 1].re : -Infinity]),
    ...alone.map((x) => ['', ['x', '=', ...show(x)], x.re]),
  ].sort((a, b) => a[2] - b[2])
  return items.length ? items : [['', chars('No Solution')]]
}

/* ---------- statistics ---------- */

const total = (list) => list.reduce((sum, x) => sum + x, 0)
function oneVariable(cells) {
  const data = cells.filter(([x]) => x).map(([x, f]) => [x.re, f ? f.re : 1])
  if (data.some(([, f]) => f < 0)) fail()
  const n = total(data.map(([, f]) => f))
  if (!n) fail()
  const [sum, squares] = [total(data.map(([x, f]) => x * f)), total(data.map(([x, f]) => x * x * f))]
  const mean = sum / n
  const spread = total(data.map(([x, f]) => f * (x - mean) ** 2))
  const items = [['\uE001=', near(mean)], ['Σx=', near(sum)], ['Σx²=', near(squares)], ['σ²x=', near(spread / n)], ['σx=', near(Math.sqrt(spread / n))], ...(n > 1 ? [['s²x=', near(spread / (n - 1))], ['sx=', near(Math.sqrt(spread / (n - 1)))]] : []), ['n=', num(n)]]
  if (!data.every(([, f]) => Number.isInteger(f)) || n > 10000) return items
  const sorted = data.flatMap(([x, f]) => Array(f).fill(x)).sort((a, b) => a - b)
  const middle = (list) => (list.length ? (list[Math.floor((list.length - 1) / 2)] + list[Math.ceil((list.length - 1) / 2)]) / 2 : mean)
  const half = Math.floor(sorted.length / 2)
  return [...items, ['min=', near(sorted[0])], ['Q₁=', near(middle(sorted.slice(0, half)))], ['Med=', near(middle(sorted))], ['Q₃=', near(middle(sorted.slice(-half || sorted.length)))], ['max=', near(sorted.at(-1))]]
}
function regression(cells, type) {
  const data = cells.filter(([x, y]) => x && y).map(([x, y]) => [x.re, y.re])
  if (data.length < (type === 'quad' ? 3 : 2)) fail()
  if (type === 'quad') {
    const s = (p, q = 0) => val(total(data.map(([x, y]) => x ** p * y ** q)))
    const { m, det } = eliminate([[s(0), s(1), s(2), s(0, 1)], [s(1), s(2), s(3), s(1, 1)], [s(2), s(3), s(4), s(2, 1)]])
    if (isZero(det)) fail()
    return ['a', 'b', 'c'].map((name, i) => [`${name}=`, near(m[i][3].re)])
  }
  const x = { lin: (v) => v, log: Math.log, exp: (v) => v, ab: (v) => v, pow: Math.log, inv: (v) => 1 / v }[type]
  const y = ['exp', 'ab', 'pow'].includes(type) ? Math.log : (v) => v
  const points = data.map(([a, b]) => [x(a), y(b)])
  if (points.flat().some((v) => !Number.isFinite(v))) fail()
  const n = points.length
  const [mx, my] = [total(points.map(([a]) => a)) / n, total(points.map(([, b]) => b)) / n]
  const [sxx, syy, sxy] = [total(points.map(([a]) => (a - mx) ** 2)), total(points.map(([, b]) => (b - my) ** 2)), total(points.map(([a, b]) => (a - mx) * (b - my)))]
  if (!sxx) fail()
  const slope = sxy / sxx
  const start = my - slope * mx
  return [
    ['a=', near(['exp', 'ab', 'pow'].includes(type) ? Math.exp(start) : start)],
    ['b=', near(type === 'ab' ? Math.exp(slope) : slope)],
    ...(syy ? [['r=', near(sxy / Math.sqrt(sxx * syy))]] : []),
    ['n=', num(n)],
    ['\uE001=', near(total(data.map(([a]) => a)) / n)],
    ['\uE002=', near(total(data.map(([, b]) => b)) / n)],
  ]
}

/* ---------- distributions ---------- */

/* Φ(z) by its series (small z) and continued fraction (large z). */
function phi(z) {
  if (z < 0) return 1 - phi(-z)
  if (z > 38) return 1
  const density = Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)
  if (z < 5) {
    let [sum, term] = [z, z]
    for (let k = 3; term > 1e-17 * sum; k += 2) sum += term *= (z * z) / k
    return 0.5 + density * sum
  }
  let fraction = z
  for (let k = 60; k > 0; k -= 1) fraction = z + k / fraction
  return 1 - density / fraction
}
function inversePhi(p) {
  if (p <= 0 || p >= 1) fail()
  let [low, high] = [-40, 40]
  for (let i = 0; i < 200 && high - low > 1e-15; i += 1) {
    const middle = (low + high) / 2
    if (phi(middle) < p) low = middle
    else high = middle
  }
  return (low + high) / 2
}
function distribution(type, v) {
  const n = v.map((value) => value.re)
  const count = (x) => (Number.isInteger(x) && x >= 0 && x < 100000 ? x : fail())
  const binomial = (x, N, p) => {
    if (p < 0 || p > 1) fail()
    if (x > N) return 0
    if (p === 0 || p === 1) return Number(x === (p ? N : 0))
    let log = 0
    for (let i = 1; i <= x; i += 1) log += Math.log((N - x + i) / i)
    return Math.exp(log + x * Math.log(p) + (N - x) * Math.log(1 - p))
  }
  const poisson = (x, l) => {
    if (l <= 0) fail()
    let log = -l
    for (let i = 1; i <= x; i += 1) log += Math.log(l / i)
    return Math.exp(log)
  }
  const upTo = (x, f) => total(Array.from({ length: count(x) + 1 }, (_, i) => f(i)))
  const wide = (s) => (s > 0 ? s : fail())
  switch (type) {
    case 'bpd':
      return ['p=', binomial(count(n[0]), count(n[1]), n[2])]
    case 'bcd':
      return ['p=', upTo(Math.min(n[0], count(n[1])), (x) => binomial(x, n[1], n[2]))]
    case 'npd':
      return ['p=', Math.exp(-(((n[0] - n[2]) / wide(n[1])) ** 2) / 2) / (n[1] * Math.sqrt(2 * Math.PI))]
    case 'ncd':
      return ['p=', phi((n[1] - n[3]) / wide(n[2])) - phi((n[0] - n[3]) / n[2])]
    case 'inv':
      return ['xInv=', n[2] + wide(n[1]) * inversePhi(n[0])]
    case 'ppd':
      return ['p=', poisson(count(n[0]), n[1])]
    default:
      return ['p=', upTo(n[0], (x) => poisson(x, n[1]))]
  }
}

/* ---------- working a form out ---------- */

/** cells[row][col]: values, or rows of nodes for expressions. → { items } | { table } */
export function run(kind, cells, env, show) {
  const [type, a, b] = kind.split(':')
  const shown = (items) => items.map(([label, value]) => [label, show(value)])
  const column = cells.map(([value]) => value)
  switch (type) {
    case 'stat1':
      return { items: shown(oneVariable(cells)) }
    case 'reg':
      return { items: shown(regression(cells, a)) }
    case 'dist':
      return { items: shown([distribution(a, column)].map(([label, n]) => [label, val(n)])) }
    case 'table': {
      const [f, g, start, end, step] = column
      const used = [['f(x)', f], ['g(x)', g]].filter(([, row]) => row?.length)
      const most = used.length > 1 ? 30 : 45
      const lines = Math.floor((end.re - start.re) / step.re + 1e-9) + 1
      if (!used.length || !(lines >= 1)) fail()
      if (lines > most) fail('Range ERROR')
      const cell = (row, x) => {
        try {
          return show(compile(row)({ ...env, x }))
        } catch {
          return chars('ERROR')
        }
      }
      return { table: { heads: ['x', ...used.map(([name]) => name)], rows: Array.from({ length: lines }, (_, i) => add(start, mul(step, num(i)))).map((x) => [show(x), ...used.map(([, row]) => cell(row, x))]) } }
    }
    case 'sim': {
      const { m, det } = eliminate(cells)
      if (isZero(det)) return { items: [['', chars(m.some((row) => row.slice(0, -1).every(isZero) && !isZero(row.at(-1))) ? 'No Solution' : 'Infinite Sol')]] }
      return { items: shown(m.map((row, i) => [`${['x', 'y', 'z', 't'][i]}=`, row.at(-1)])) }
    }
    case 'poly': {
      const coefs = cells[0]
      if (isZero(coefs[0])) fail()
      const list = unique(inOrder(roots(coefs)))
      const items = list.map((x, i) => [list.length > 1 ? `x${index(i)}=` : 'x=', x])
      if (Number(a) === 2) {
        const x = div(neg(coefs[1]), mul(num(2), coefs[0]))
        const name = coefs[0].re > 0 ? 'Min' : 'Max'
        items.push([`${name} x=`, x], [`${name} y=`, evaluate(coefs, x)])
      }
      return { items: shown(items) }
    }
    case 'ineq':
      if (isZero(cells[0][0])) fail()
      return { items: inequality(cells[0], b, show) }
    case 'solver': {
      const at = column[0].indexOf('=')
      const [left, right] = at < 0 ? [column[0], ['0']] : [column[0].slice(0, at), column[0].slice(at + 1)]
      const [f, g] = [compile(left), compile(right)]
      const side = (x) => sub(f({ ...env, x: val(x) }), g({ ...env, x: val(x) })).re
      const x = solve(side, column[1].re)
      return { items: shown([['x=', near(x)], ['L−R=', val(Math.abs(side(x)) < 1e-9 ? 0 : side(x))]]) }
    }
    case 'mat': {
      const n = Number(b)
      const [A, B] = [cells.slice(0, n), cells.slice(n)]
      const times = (P, Q) => P.map((row) => Q[0].map((_, c) => row.reduce((sum, v, i) => add(sum, mul(v, Q[i][c])), num(0))))
      if (a === 'det') return { items: shown([['det=', eliminate(A).det]]) }
      let out
      if (a === 'inv') {
        const { m, det } = eliminate(A.map((row, r) => [...row, ...row.map((_, c) => num(Number(r === c)))]))
        if (isZero(det)) fail()
        out = m.map((row) => row.slice(n))
      } else out = { add: () => A.map((row, r) => row.map((v, c) => add(v, B[r][c]))), sub: () => A.map((row, r) => row.map((v, c) => sub(v, B[r][c]))), mul: () => times(A, B), sq: () => times(A, A), trn: () => A[0].map((_, c) => A.map((row) => row[c])) }[a]()
      return { table: { heads: null, rows: out.map((row) => row.map(show)) } }
    }
    case 'vec': {
      const [A, B] = cells
      const dot = (p, q) => p.reduce((sum, v, i) => add(sum, mul(v, q[i])), num(0))
      const length = (p) => sqrt(dot(p, p))
      if (a === 'dot') return { items: shown([['A•B=', dot(A, B)]]) }
      if (a === 'len') return { items: shown([['|A|=', length(A)]]) }
      if (a === 'angle') {
        const cosine = div(dot(A, B), mul(length(A), length(B)))
        return { items: shown([['θ=', compile(['cos⁻¹(', 'Ans', ')'])({ ...env, ans: Math.abs(cosine.re) > 1 ? num(Math.sign(cosine.re)) : cosine })]]) }
      }
      const out = { add: () => A.map((v, i) => add(v, B[i])), sub: () => A.map((v, i) => sub(v, B[i])), unit: () => A.map((v) => div(v, length(A))), cross: () => [0, 1, 2].map((i) => sub(mul(A[(i + 1) % 3], B[(i + 2) % 3]), mul(A[(i + 2) % 3], B[(i + 1) % 3]))) }[a]()
      return { table: { heads: null, rows: [out.map(show)] } }
    }
    case 'ratio': {
      const [A, B, C] = column
      return { items: shown([['x=', a === 'd' ? div(mul(A, C), B) : div(mul(B, C), A)]]) }
    }
    default: {
      // Math Box: dice sums, heads
      const tries = column[0].re
      if (!Number.isInteger(tries) || tries < 1 || tries > 250) fail('Range ERROR')
      const [count, sides] = [Number(a), type === 'dice' ? 6 : 2]
      const seen = new Map()
      for (let value = type === 'dice' ? count : 0; value <= (type === 'dice' ? 6 * count : count); value += 1) seen.set(value, 0)
      for (let i = 0; i < tries; i += 1) {
        let value = 0
        for (let k = 0; k < count; k += 1) value += Math.floor(env.random() * sides) + (type === 'dice' ? 1 : 0)
        seen.set(value, seen.get(value) + 1)
      }
      return { table: { heads: [type === 'dice' ? 'Sum' : 'Heads', 'Freq', 'Rel Fr'], rows: [...seen].map(([value, freq]) => [chars(value), chars(freq), chars(Number((freq / tries).toFixed(4)))]) } }
    }
  }
}
