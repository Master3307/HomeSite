/*
 * The maths of the scientific calculator emulator (components/dash/ClassWiz.jsx).
 * An expression is a row of nodes: strings ("7", "+", "sin(", "π", "x") and
 * templates with slots of their own ({ t: 'frac', a: [...], b: [...] }).
 * compile(row) reads it with the ClassWiz's order of operations; values carry
 * their exact form (fractions, roots, π) next to the decimal one.
 */

export class CalcError extends Error {
  constructor(kind = 'Math ERROR') {
    super(kind)
    this.kind = kind
  }
}
const fail = (kind) => {
  throw new CalcError(kind)
}

/* ---------- exact numbers: up to two terms n/d·√r, optionally all times π ---------- */

export const gcd = (a, b) => {
  a = Math.abs(a)
  b = Math.abs(b)
  while (b) [a, b] = [b, a % b]
  return a
}
const safe = (...numbers) => numbers.every(Number.isSafeInteger)

/** n = k²·r with r free of squares, or null when it's too big to tell quickly. */
function squarefree(n) {
  if (n > 1e9) return null
  let k = 1
  for (let i = 2; i * i <= n; i += 1) while (n % (i * i) === 0) [n, k] = [n / (i * i), k * i]
  return [k, n]
}

function exact(terms, p = 0) {
  const sums = new Map()
  for (const [n, d, r] of terms) {
    const [n0, d0] = sums.get(r) ?? [0, 1]
    const sum = [n0 * d + n * d0, d0 * d]
    if (!safe(...sum)) return null
    const g = (gcd(...sum) || 1) * (sum[1] < 0 ? -1 : 1)
    sums.set(r, [sum[0] / g, sum[1] / g])
  }
  const t = [...sums].filter(([, [n]]) => n).map(([r, [n, d]]) => [n, d, r]).sort((a, b) => a[2] - b[2])
  return t.length > 2 ? null : { t, p: t.length ? p : 0 }
}
const ZERO = { t: [], p: 0 }
export const rational = (n, d = 1) => exact([[n, d, 1]])
const xNum = (x) => x.t.reduce((sum, [n, d, r]) => sum + (n / d) * Math.sqrt(r), 0) * (x.p ? Math.PI : 1)
const xNeg = (x) => x && { t: x.t.map(([n, d, r]) => [-n, d, r]), p: x.p }
function xAdd(a, b) {
  if (!a || !b) return null
  if (!a.t.length) return b
  if (!b.t.length) return a
  return a.p === b.p ? exact([...a.t, ...b.t], a.p) : null
}
function xMul(a, b) {
  if (!a || !b) return null
  if (!a.t.length || !b.t.length) return ZERO
  if (a.p + b.p > 1) return null
  const terms = []
  for (const [n, d, r] of a.t)
    for (const [m, e, s] of b.t) {
      const root = squarefree(r * s)
      if (!root || !safe(n * m * root[0], d * e)) return null
      terms.push([n * m * root[0], d * e, root[1]])
    }
  return exact(terms, a.p + b.p)
}
function xDiv(a, b) {
  if (!a || !b?.t.length) return null
  if (!a.t.length) return ZERO
  if (b.p && !a.p) return null
  const [u, v] = b.t
  const p = a.p - b.p
  if (!v) {
    const [n, d, r] = u
    return safe(n * r) ? xMul({ t: a.t, p }, exact([[d, n * r, r]])) : null
  }
  // (u + v)⁻¹ = (u − v) / (u² − v²)
  const below = xAdd(xMul({ t: [u], p: 0 }, { t: [u], p: 0 }), xNeg(xMul({ t: [v], p: 0 }, { t: [v], p: 0 })))
  return below && xDiv(xMul({ t: a.t, p }, { t: [u, [-v[0], v[1], v[2]]], p: 0 }), below)
}
function xSqrt(x) {
  if (!x || x.p || x.t.length > 1) return null
  if (!x.t.length) return ZERO
  const [n, d, r] = x.t[0]
  if (r !== 1 || n < 0) return null
  const root = squarefree(n * d)
  return root && exact([[root[0], d, root[1]]])
}
/** The whole number or fraction [n, d] an exact form is, else null. */
export const asFraction = (x) => (!x || x.p || x.t.length > 1 || (x.t[0] && x.t[0][2] !== 1) ? null : x.t.length ? x.t[0].slice(0, 2) : [0, 1])

/** A fraction with a small denominator this decimal is (almost) exactly, else null. */
export function nearFraction(value, most = 9999) {
  let [n0, d0, n1, d1, x] = [0, 1, 1, 0, Math.abs(value)]
  for (let i = 0; i < 20; i += 1) {
    const whole = Math.floor(x + 1e-13)
    ;[n0, d0, n1, d1] = [n1, d1, whole * n1 + n0, whole * d1 + d0]
    if (d1 > most) return null
    if (Math.abs(Math.abs(value) - n1 / d1) <= 1e-12 * Math.max(1, Math.abs(value))) return rational(value < 0 ? -n1 : n1, d1)
    x = 1 / (x - whole)
  }
  return null
}

/* ---------- values: { re, im, er, ei } (er / ei: the exact forms or null) ---------- */

export function val(re, im = 0, er = null, ei = im === 0 ? ZERO : null) {
  if (er) re = xNum(er)
  if (ei) im = xNum(ei)
  if (!Number.isFinite(re) || !Number.isFinite(im) || Math.abs(re) >= 1e100 || Math.abs(im) >= 1e100) fail()
  return { re, im, er, ei }
}
export const of = (x) => val(xNum(x), 0, x)
export const num = (n) => (Number.isSafeInteger(n) ? of(rational(n)) : val(n))
const near = (n) => val(n, 0, nearFraction(n))
export const neg = (a) => val(-a.re, -a.im, xNeg(a.er), xNeg(a.ei))
export const add = (a, b) => val(a.re + b.re, a.im + b.im, xAdd(a.er, b.er), xAdd(a.ei, b.ei))
export const sub = (a, b) => add(a, neg(b))
export const mul = (a, b) => val(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re, xAdd(xMul(a.er, b.er), xNeg(xMul(a.ei, b.ei))), xAdd(xMul(a.er, b.ei), xMul(a.ei, b.er)))
export function div(a, b) {
  if (!b.re && !b.im) fail()
  if (!b.im) return val(a.re / b.re, a.im / b.re, xDiv(a.er, b.er), xDiv(a.ei, b.er))
  const top = mul(a, val(b.re, -b.im, b.er, xNeg(b.ei)))
  const below = add(mul(val(b.re, 0, b.er), val(b.re, 0, b.er)), mul(val(b.im, 0, b.ei), val(b.im, 0, b.ei)))
  return div(top, below)
}
const real = (a) => (a.im ? fail() : a.re)
const whole = (a, low = -9999999999, high = 9999999999) => {
  const n = real(a)
  if (Math.abs(n - Math.round(n)) > 1e-10 || n < low || n > high) fail()
  return Math.round(n)
}
const polar = (r, angle) => {
  const parts = [Math.cos(angle), Math.sin(angle)].map((part) => (Math.abs(part) < 1e-15 ? 0 : part * r))
  return val(parts[0], parts[1], nearFraction(parts[0]), nearFraction(parts[1]))
}
export const size = (a) => (a.im ? sqrt(add(mul(val(a.re, 0, a.er), val(a.re, 0, a.er)), mul(val(a.im, 0, a.ei), val(a.im, 0, a.ei)))) : a.re < 0 ? neg(a) : a)

export function sqrt(a, complex = false) {
  if (a.im) return power(a, div(num(1), num(2)), true)
  if (a.re < 0) {
    if (!complex) fail()
    const root = sqrt(neg(a))
    return val(0, root.re, ZERO, root.er)
  }
  return val(Math.sqrt(a.re), 0, xSqrt(a.er))
}
export function power(a, b, complex = false) {
  if (!b.im && Number.isInteger(b.re) && Math.abs(b.re) <= 200) {
    if (!a.re && !a.im && b.re <= 0) fail()
    let [result, base, n] = [num(1), a, Math.abs(b.re)]
    while (n) {
      if (n % 2) result = mul(result, base)
      n = Math.floor(n / 2)
      if (n) base = mul(base, base)
    }
    return b.re < 0 ? div(num(1), result) : result
  }
  const part = asFraction(b.er)
  if (!a.im && !b.im && a.re >= 0) return part?.[1] === 2 ? power(sqrt(a), num(part[0])) : clean(a.re ** b.re)
  // odd roots of negative numbers
  if (!a.im && !b.im && part && part[1] % 2) return clean((part[0] % 2 ? -1 : 1) * Math.abs(a.re) ** b.re)
  if (!complex) fail()
  const [r, angle] = [Math.hypot(a.re, a.im), Math.atan2(a.im, a.re)]
  if (!r) return b.re > 0 ? num(0) : fail()
  return polar(r ** b.re * Math.exp(-b.im * angle), b.im * Math.log(r) + b.re * angle)
}
/* A computed decimal: whole numbers lose the last bits of noise. */
const clean = (n) => (Math.abs(n - Math.round(n)) < 1e-13 * Math.max(1, Math.abs(n)) && Math.abs(n) < 1e10 ? num(Math.round(n)) : val(Math.abs(n) < 1e-99 ? 0 : n))
function root(n, a) {
  const k = real(n)
  if (!k) fail()
  if (k === 2) return sqrt(a)
  const by = Math.sign(real(a)) * Math.abs(a.re) ** (1 / k)
  if (a.re < 0 && Math.abs(k % 2) !== 1) fail()
  return clean(by)
}

/* ---------- angles ---------- */

const TURN = { deg: 180, rad: Math.PI, gra: 200 }
/* The angle in exact degrees, when it has them. */
function degreesOf(a, unit) {
  if (unit === 'rad') return a.er?.p ? asFraction({ t: a.er.t, p: 0 })?.map((n, i) => (i ? n : n * 180)) : a.re === 0 ? [0, 1] : null
  const part = asFraction(a.er)
  return part && (unit === 'gra' ? [part[0] * 9, part[1] * 10] : part)
}
const SINES = { 0: ZERO, 15: exact([[-1, 4, 2], [1, 4, 6]]), 30: rational(1, 2), 45: exact([[1, 2, 2]]), 60: exact([[1, 2, 3]]), 75: exact([[1, 4, 2], [1, 4, 6]]), 90: rational(1) }
function sine(a, unit, shift = 0) {
  const part = degreesOf(a, unit)
  const degrees = part && part[0] / part[1] + shift
  if (degrees !== null && Number.isInteger(degrees) && degrees % 15 === 0) {
    const turn = ((degrees % 360) + 360) % 360
    const inHalf = turn % 180
    const x = SINES[inHalf > 90 ? 180 - inHalf : inHalf]
    return of(turn >= 180 ? xNeg(x) : x)
  }
  const angle = (real(a) / TURN[unit]) * Math.PI
  return val(shift ? Math.cos(angle) : Math.sin(angle))
}
const angleFrom = (radians, unit) => {
  const part = nearFraction(radians / Math.PI, 360)
  if (unit !== 'rad') return part ? near(Math.round((radians / Math.PI) * TURN[unit] * 1e10) / 1e10) : val((radians / Math.PI) * TURN[unit])
  return part ? of({ t: part.t, p: part.t.length ? 1 : 0 }) : val(radians)
}
export const argument = (a, unit) => angleFrom(Math.atan2(a.im, a.re), unit)

/* ---------- analysis ---------- */

/** ∫ by double exponential quadrature in four pieces (fine with kinks and infinite slopes at the ends). */
export function integrate(f, a, b) {
  if (a === b) return 0
  let total = 0
  for (let piece = 0; piece < 4; piece += 1) {
    const from = a + ((b - a) * piece) / 4
    const half = (b - a) / 8
    const at = (t) => {
      const s = (Math.PI / 2) * Math.sinh(t)
      const weight = ((Math.PI / 2) * Math.cosh(t)) / Math.cosh(s) ** 2
      const x = from + (2 * half) / (1 + Math.exp(-2 * s)) // = half · (1 + tanh s), exact close to the edge
      return weight < 1e-18 || x === from || x === from + 2 * half ? 0 : weight * f(x)
    }
    let [step, sum, last] = [0.5, 0, Infinity]
    for (let t = -4; t <= 4; t += step) sum += at(t)
    for (let level = 0; level < 6; level += 1) {
      const now = sum * step
      if (Math.abs(now - last) <= 1e-13 * Math.max(1, Math.abs(now))) break
      last = now
      step /= 2
      for (let t = -4 + step; t < 4; t += 2 * step) sum += at(t)
    }
    total += sum * step * half
  }
  return total
}

/** f'(x) by Ridders' extrapolation of central differences. */
export function derive(f, x) {
  let h = Math.max(0.05, Math.abs(x) * 0.02)
  let [best, error, row] = [NaN, Infinity, []]
  for (let i = 0; i < 12; i += 1, h /= 1.6) {
    const next = [(f(x + h) - f(x - h)) / (2 * h)]
    for (let j = 1, scale = 2.56; j <= i; j += 1, scale *= 2.56) {
      next[j] = (next[j - 1] * scale - row[j - 1]) / (scale - 1)
      const off = Math.max(Math.abs(next[j] - next[j - 1]), Math.abs(next[j] - row[j - 1]))
      if (off <= error) [error, best] = [off, next[j]]
    }
    row = next
  }
  return Number.isFinite(best) ? Math.round(best * 1e10) / 1e10 : fail()
}

/** A root of f near `start`: Newton, then a search for a change of sign. */
export function solve(f, start) {
  const value = (x) => {
    try {
      return f(x)
    } catch {
      return NaN
    }
  }
  let x = start
  for (let i = 0; i < 80; i += 1) {
    const y = value(x)
    if (!Number.isFinite(y)) break
    if (Math.abs(y) < 1e-14) return x
    const h = Math.max(1e-6, Math.abs(x) * 1e-6)
    const slope = (value(x + h) - value(x - h)) / (2 * h)
    if (!slope || !Number.isFinite(slope)) break
    const next = x - y / slope
    if (Math.abs(next - x) <= 1e-14 * Math.max(1, Math.abs(next))) return Math.abs(value(next)) < 1e-8 ? next : fail("Can't Solve")
    x = next
  }
  for (const reach of [1, 10, 100, 1000]) {
    let [a, fa] = [start - reach, value(start - reach)]
    for (let i = 1; i <= 200; i += 1) {
      const b = start - reach + (reach * i) / 100
      const fb = value(b)
      if (Number.isFinite(fa) && Number.isFinite(fb) && fa * fb <= 0) {
        let [low, high, flow] = [a, b, fa]
        for (let k = 0; k < 200 && high - low > 1e-15 * Math.max(1, Math.abs(low)); k += 1) {
          const middle = (low + high) / 2
          const fm = value(middle)
          if (flow * fm <= 0) high = middle
          else [low, flow] = [middle, fm]
        }
        if (Math.abs(value(low)) < 1e-6) return low
      }
      ;[a, fa] = [b, fb]
    }
  }
  return fail("Can't Solve")
}

const factorial = (n) => {
  let result = num(1)
  for (let i = 2; i <= n; i += 1) result = mul(result, num(i))
  return result
}
const choose = (n, k, ordered) => {
  if (k > n) fail()
  let result = num(1)
  const count = ordered ? k : Math.min(k, n - k)
  for (let i = 0; i < count; i += 1) result = ordered ? mul(result, num(n - i)) : div(mul(result, num(n - i)), num(i + 1))
  return result
}

/* ---------- constants, prefixes, conversions ---------- */

/** Scientific constants (CODATA 2018) by category: [name, value]. */
export const CONSTANTS = {
  Universal: [['h', 6.62607015e-34], ['ħ', 1.054571817e-34], ['c', 299792458], ['ε₀', 8.8541878128e-12], ['μ₀', 1.25663706212e-6], ['Z₀', 376.730313668], ['G', 6.6743e-11], ['lP', 1.616255e-35], ['tP', 5.391247e-44]],
  Electromagnetic: [['μN', 5.0507837461e-27], ['μB', 9.2740100783e-24], ['e', 1.602176634e-19], ['Φ₀', 2.067833848e-15], ['G₀', 7.748091729e-5], ['KJ', 483597.8484e9], ['RK', 25812.80745]],
  'Atomic & Nuclear': [['mp', 1.67262192369e-27], ['mn', 1.67492749804e-27], ['me', 9.1093837015e-31], ['mμ', 1.883531627e-28], ['a₀', 5.29177210903e-11], ['α', 7.2973525693e-3], ['re', 2.8179403262e-15], ['λC', 2.42631023867e-12], ['γp', 267522187.44], ['λCp', 1.32140985539e-15], ['λCn', 1.31959090581e-15], ['R∞', 10973731.56816], ['μp', 1.41060679736e-26], ['μe', -9.2847647043e-24], ['μn', -9.6623651e-27], ['μμ', -4.4904483e-26], ['mτ', 3.16754e-27]],
  'Physico-Chem': [['mu', 1.6605390666e-27], ['F', 96485.33212], ['NA', 6.02214076e23], ['k', 1.380649e-23], ['Vm', 0.02271095464], ['R', 8.314462618], ['c₁', 3.741771852e-16], ['c₂', 0.01438776877], ['σ', 5.670374419e-8]],
  'Adopted Values': [['gn', 9.80665], ['atm', 101325], ['RK-90', 25812.807], ['KJ-90', 483597.9e9]],
  Other: [['t', 273.15]],
}
const CONSTANT = Object.fromEntries(Object.values(CONSTANTS).flat())
export const PREFIXES = { m: 1e-3, 'μ': 1e-6, n: 1e-9, p: 1e-12, f: 1e-15, k: 1e3, M: 1e6, G: 1e9, T: 1e12, P: 1e15, E: 1e18 }
/** Conversions by category: [from, to, factor]; both ways are offered. */
export const CONVERSIONS = {
  Length: [['in', 'cm', 2.54], ['ft', 'm', 0.3048], ['yd', 'm', 0.9144], ['mile', 'km', 1.609344], ['n mile', 'm', 1852], ['pc', 'km', 3.0856775814913673e13]],
  Area: [['acre', 'm²', 4046.8564224]],
  Volume: [['gal(US)', 'L', 3.785411784], ['gal(UK)', 'L', 4.54609]],
  Mass: [['oz', 'g', 28.349523125], ['lb', 'kg', 0.45359237]],
  Velocity: [['km/h', 'm/s', 1 / 3.6]],
  Pressure: [['atm', 'Pa', 101325], ['mmHg', 'Pa', 133.322387415], ['kgf/cm²', 'Pa', 98066.5], ['lbf/in²', 'kPa', 6.894757293168]],
  Energy: [['kgf•m', 'J', 9.80665], ['J', 'cal', 1 / 4.1858]],
  Power: [['hp', 'kW', 0.745699871582]],
  Temperature: [['°F', '°C', null]],
}
const CONVERT = new Map()
for (const [from, to, factor] of Object.values(CONVERSIONS).flat()) {
  CONVERT.set(`${from}▸${to}`, factor ? (x) => x * factor : (x) => ((x - 32) * 5) / 9)
  CONVERT.set(`${to}▸${from}`, factor ? (x) => x / factor : (x) => (x * 9) / 5 + 32)
}

/* ---------- functions ---------- */

const hyper = (f) => (a) => clean(f(real(a)))
const trig = (f) => (a, env) => f(a, env.angle)
const FUNCTIONS = {
  'sin(': trig((a, u) => sine(a, u)),
  'cos(': trig((a, u) => sine(a, u, 90)),
  'tan(': trig((a, u) => div(sine(a, u), sine(a, u, 90))),
  'sin⁻¹(': (a, env) => (Math.abs(real(a)) > 1 ? fail() : angleFrom(Math.asin(a.re), env.angle)),
  'cos⁻¹(': (a, env) => (Math.abs(real(a)) > 1 ? fail() : angleFrom(Math.acos(a.re), env.angle)),
  'tan⁻¹(': (a, env) => angleFrom(Math.atan(real(a)), env.angle),
  'sinh(': hyper(Math.sinh),
  'cosh(': hyper(Math.cosh),
  'tanh(': hyper(Math.tanh),
  'sinh⁻¹(': hyper(Math.asinh),
  'cosh⁻¹(': hyper(Math.acosh),
  'tanh⁻¹(': hyper(Math.atanh),
  'ln(': (a) => (real(a) > 0 ? clean(Math.log(a.re)) : fail()),
  'log(': (a, env, b) => (b ? logarithm(a, b) : real(a) > 0 ? clean(Math.log10(a.re)) : fail()),
  '√(': (a, env) => sqrt(a, env.complex),
  'Abs(': (a) => size(a),
  'Int(': (a) => num(Math.trunc(real(a))),
  'Intg(': (a) => num(Math.floor(real(a))),
  'Rnd(': (a, env) => (env.round ? near(env.round(real(a))) : a),
  'GCD(': (a, env, b) => num(gcd(whole(a), whole(b ?? fail('Syntax ERROR')))),
  'LCM(': (a, env, b) => {
    const [x, y] = [whole(a, 0), whole(b ?? fail('Syntax ERROR'), 0)]
    return num(x && y ? (x / gcd(x, y)) * y : 0)
  },
  'RanInt#(': (a, env, b) => {
    const [low, high] = [whole(a), whole(b ?? fail('Syntax ERROR'))]
    return low < high ? num(low + Math.floor(env.random() * (high - low + 1))) : fail()
  },
  'Pol(': (a, env, b) => {
    const at = val(real(a), real(b ?? fail('Syntax ERROR')), a.er, b.er)
    return { ...size(at), pair: [['r=', size(at)], ['θ=', argument(at, env.angle)]] }
  },
  'Rec(': (a, env, b) => {
    const [x, y] = [mul(a, sine(b ?? fail('Syntax ERROR'), env.angle, 90)), mul(a, sine(b, env.angle))]
    return { ...x, pair: [['x=', x], ['y=', y]] }
  },
  'Arg(': (a, env) => argument(a, env.angle),
  'Conjg(': (a) => val(a.re, -a.im, a.er, xNeg(a.ei)),
  'ReP(': (a) => val(a.re, 0, a.er),
  'ImP(': (a) => val(a.im, 0, a.ei),
  'f(': (a, env) => applied('f', a, env),
  'g(': (a, env) => applied('g', a, env),
}
export const FUNCTION_TOKENS = new Set(Object.keys(FUNCTIONS))
function logarithm(base, a) {
  const [b, n] = [real(base), real(a)]
  if (b <= 0 || b === 1 || n <= 0) fail()
  const by = Math.log(n) / Math.log(b)
  const round = nearFraction(by, 12)
  return round ? of(round) : clean(by)
}
function applied(name, a, env) {
  const row = env[name]
  if (!row?.length) fail('Not Defined')
  if ((env.depth ?? 0) > 8) fail('Circular ERROR')
  return compile(row)({ ...env, x: a, depth: (env.depth ?? 0) + 1 })
}

/* ---------- reading a row ---------- */

const VARIABLES = new Set(['A', 'B', 'C', 'D', 'E', 'F', 'M', 'x', 'y', 'z'])
const isDigit = (node) => typeof node === 'string' && /^[0-9.]$/.test(node)
const INFIX = new Set(['+', '−', '×', '÷', '÷R', 'P', '𝐂', '∠', ')', ',', '=', '!', '%', '°', 'ʳ', 'ᵍ', '˚'])

/** The row as a function of its surroundings: { angle, vars, ans, pre, x, f, g, complex, random, round }. */
export function compile(row) {
  let at = 0
  const peek = () => row[at]
  const take = () => row[at++]

  const literal = () => {
    let text = ''
    while (isDigit(peek())) text += take()
    if ((text.match(/\./g) ?? []).length > 1 || text === '.') fail('Syntax ERROR')
    const decimals = text.split('.')[1]?.length ?? 0
    const n = Number(text.replace('.', ''))
    return decimals <= 10 && safe(n) ? of(rational(n, 10 ** decimals)) : val(Number(text))
  }
  const slot = (nodes) => {
    if (!nodes?.length) fail('Syntax ERROR')
    return compile(nodes)
  }
  const starts = (node) => node !== undefined && !(typeof node === 'string' && (INFIX.has(node) || node.startsWith('u:') || node.startsWith('c:'))) && node?.t !== 'pow' && node?.t !== 'exp'

  const template = (node) => {
    const s = Object.fromEntries(Object.entries(node).filter(([key]) => key !== 't').map(([key, nodes]) => [key, slot(nodes)]))
    const inX = (env) => (x) => real(s.f({ ...env, x: val(x) }))
    switch (node.t) {
      case 'frac':
        return (env) => div(s.a(env), s.b(env))
      case 'mixed':
        return (env) => {
          const [w, part] = [s.w(env), div(s.a(env), s.b(env))]
          return w.re < 0 ? sub(w, part) : add(w, part)
        }
      case 'sqrt':
        return (env) => sqrt(s.a(env), env.complex)
      case 'root':
        return (env) => root(s.n(env), s.a(env))
      case 'abs':
        return (env) => size(s.a(env))
      case 'log':
        return (env) => logarithm(s.b(env), s.a(env))
      case 'int':
        return (env) => {
          const total = integrate(inX(env), real(s.lo(env)), real(s.hi(env)))
          return val(Math.abs(total) < 1e-13 ? 0 : total, 0, nearFraction(total))
        }
      case 'diff':
        return (env) => near(derive(inX(env), real(s.at(env))))
      case 'sum':
      case 'prod':
        return (env) => {
          const [low, high] = [whole(s.lo(env)), whole(s.hi(env))]
          if (low > high) fail()
          if (high - low > 20000) fail('Time Out')
          let total = num(node.t === 'sum' ? 0 : 1)
          for (let x = low; x <= high; x += 1) total = (node.t === 'sum' ? add : mul)(total, s.f({ ...env, x: num(x) }))
          return total
        }
      default:
        return fail('Syntax ERROR')
    }
  }

  const primary = () => {
    const node = peek()
    if (isDigit(node)) {
      const first = literal()
      if (peek() !== '˚') return () => first
      // 2˚30˚15˚: degrees, minutes, seconds
      const parts = [first]
      take()
      while (parts.length < 3 && isDigit(peek())) {
        parts.push(literal())
        if (peek() !== '˚') fail('Syntax ERROR')
        take()
      }
      const total = parts.reduce((sum, part, i) => add(sum, div(part, num(60 ** i))), num(0))
      return () => total
    }
    take()
    if (node && typeof node === 'object') return template(node)
    if (node === '(') {
      const inside = sum()
      if (peek() === ')') take()
      else if (at < row.length) fail('Syntax ERROR')
      return inside
    }
    if (VARIABLES.has(node)) return (env) => (node === 'x' && env.x) || env.vars?.[node] || num(0)
    if (node === 'π') return () => of({ t: [[1, 1, 1]], p: 1 })
    if (node === 'e') return () => val(Math.E)
    if (node === 'i') return (env) => (env.complex ? val(0, 1, ZERO, rational(1)) : fail())
    if (node === 'Ans') return (env) => env.ans ?? num(0)
    if (node === 'PreAns') return (env) => env.pre ?? num(0)
    if (node === 'Ran#') return (env) => val(Math.floor(env.random() * 1000) / 1000)
    if (node?.startsWith?.('k:')) return () => val(CONSTANT[node.slice(2)] ?? fail('Syntax ERROR'))
    if (FUNCTION_TOKENS.has(node)) {
      const args = [sum()]
      while (peek() === ',') (take(), args.push(sum()))
      if (peek() === ')') take()
      else if (at < row.length) fail('Syntax ERROR')
      if (args.length > 2) fail('Syntax ERROR')
      return (env) => FUNCTIONS[node](args[0](env), env, args[1]?.(env))
    }
    return fail('Syntax ERROR')
  }

  const postfix = () => {
    let value = primary()
    for (;;) {
      const node = peek()
      const inner = value
      if (node?.t === 'pow') {
        const by = slot(node.a)
        value = (env) => power(inner(env), by(env), env.complex)
      } else if (node?.t === 'exp') {
        const by = slot(node.a)
        value = (env) => mul(inner(env), power(num(10), num(whole(by(env), -99, 99))))
      } else if (node === '!') value = (env) => factorial(whole(inner(env), 0, 69))
      else if (node === '%') value = (env) => div(inner(env), num(100))
      else if (node === '°' || node === 'ʳ' || node === 'ᵍ') {
        const from = { '°': 'deg', ʳ: 'rad', ᵍ: 'gra' }[node]
        value = (env) => (from === env.angle ? inner(env) : angleFrom((real(inner(env)) / TURN[from]) * Math.PI, env.angle))
      } else if (typeof node === 'string' && node.startsWith('u:')) value = (env) => mul(inner(env), val(PREFIXES[node.slice(2)] ?? fail('Syntax ERROR')))
      else if (typeof node === 'string' && node.startsWith('c:')) value = (env) => near(Number((CONVERT.get(node.slice(2)) ?? fail('Syntax ERROR'))(real(inner(env))).toPrecision(14)))
      else return value
      take()
    }
  }
  const unary = () => {
    if (peek() === '−' || peek() === '(-)') {
      take()
      const value = unary()
      return (env) => neg(value(env))
    }
    if (peek() === '+') return take(), unary()
    return postfix()
  }
  // 2π, 3sin(30), 2(1+2): the sign left out binds tighter than ÷
  const implied = () => {
    let value = unary()
    while (starts(peek()) && peek() !== '(-)') {
      const [left, right] = [value, postfix()]
      value = (env) => mul(left(env), right(env))
    }
    return value
  }
  const picks = () => {
    let value = implied()
    while (['P', '𝐂', '∠'].includes(peek())) {
      const [sign, left, right] = [take(), value, implied()]
      value =
        sign === '∠'
          ? (env) => {
              if (!env.complex) fail()
              const [r, by] = [left(env), right(env)]
              const [x, y] = [mul(r, sine(by, env.angle, 90)), mul(r, sine(by, env.angle))]
              return val(x.re, y.re, x.er, y.er)
            }
          : (env) => choose(whole(left(env), 0), whole(right(env), 0), sign === 'P')
    }
    return value
  }
  const product = () => {
    let value = picks()
    while (['×', '÷', '÷R'].includes(peek())) {
      const [sign, left, right] = [take(), value, picks()]
      value =
        sign === '×'
          ? (env) => mul(left(env), right(env))
          : sign === '÷'
            ? (env) => div(left(env), right(env))
            : (env) => {
                const [n, by] = [whole(left(env), 0), whole(right(env), 1)]
                return { ...num(Math.floor(n / by)), pair: [['', num(Math.floor(n / by))], ['R=', num(n % by)]] }
              }
    }
    return value
  }
  function sum() {
    let value = product()
    while (peek() === '+' || peek() === '−') {
      const [sign, left, right] = [take(), value, product()]
      value = (env) => (sign === '+' ? add : sub)(left(env), right(env))
    }
    return value
  }

  if (!row.length) fail('Syntax ERROR')
  const result = sum()
  if (at < row.length) fail('Syntax ERROR')
  return result
}

/* ---------- whole numbers in base 2, 8, 10, 16 (32 bits, two's complement) ---------- */

export function evaluateBase(row, base, ans = 0) {
  let at = 0
  const fits = (n) => (n < -2147483648 || n > 2147483647 ? fail() : Math.trunc(n))
  const isDigitHere = (node) => typeof node === 'string' && node.length === 1 && '0123456789ABCDEF'.slice(0, base).includes(node)
  const atom = () => {
    const node = row[at]
    if (node === '−' || node === '(-)') return (at += 1), fits(-atom())
    if (node === '(' || node === 'Not(' || node === 'Neg(') {
      at += 1
      const inside = or()
      if (row[at] === ')') at += 1
      return node === 'Not(' ? ~inside : node === 'Neg(' ? fits(-inside) : inside
    }
    if (node === 'Ans') return (at += 1), ans
    let text = ''
    while (isDigitHere(row[at])) text += row[at++]
    if (!text) fail('Syntax ERROR')
    const n = parseInt(text, base)
    if (n > (base === 10 ? 2147483647 : 4294967295)) fail()
    return n | 0
  }
  const level = (next, table) => () => {
    let value = next()
    while (table[row[at]]) {
      const apply = table[row[at++]]
      value = fits(apply(value, next()))
    }
    return value
  }
  const times = level(atom, { '×': (a, b) => a * b, '÷': (a, b) => (b ? a / b : fail()) })
  const plus = level(times, { '+': (a, b) => a + b, '−': (a, b) => a - b })
  const and = level(plus, { and: (a, b) => a & b })
  const or = level(and, { or: (a, b) => a | b, xor: (a, b) => a ^ b, xnor: (a, b) => ~(a ^ b) })
  const value = or()
  if (at < row.length) fail('Syntax ERROR')
  return value
}

/* ---------- writing values ---------- */

const chars = (text) => [...text]
/** A decimal as the display shows it; `set`: { number: ['norm' | 'fix' | 'sci', n], mark, group }. */
export function decimalRow(n, set = {}) {
  const [kind, count] = set.number ?? ['norm', 1]
  const abs = Math.abs(n)
  let text
  if (kind === 'sci') text = n.toExponential((count || 10) - 1)
  else if (kind === 'fix' && abs < 1e10) text = (Math.sign(n) * (Math.round((abs + Number.EPSILON * abs) * 10 ** count) / 10 ** count)).toFixed(count)
  else if (abs && (abs >= 9999999999.5 || abs < (count === 2 ? 1e-9 : 1e-2))) text = n.toExponential(9)
  else text = String(Number(n.toPrecision(10)))
  if (/e/.test(text) && kind !== 'sci') text = text.replace(/\.?0+e/, 'e')
  const [mantissa, exponent] = text.split('e')
  let [head, tail] = mantissa.replace('-', '').split('.')
  if (set.group) head = head.replace(/\B(?=(\d{3})+$)/g, ' ')
  const row = [...(mantissa.startsWith('-') ? ['−'] : []), ...chars(head), ...(tail ? [set.mark === 'comma' ? ',' : '.', ...chars(tail)] : [])]
  return exponent === undefined ? row : [...row, { t: 'exp', a: chars(String(Number(exponent)).replace('-', '−')) }]
}

/* n·√r·π as nodes (without its sign). */
const product = (n, r, p) => [...(n !== 1 || (r === 1 && !p) ? chars(String(n)) : []), ...(r > 1 ? [{ t: 'sqrt', a: chars(String(r)) }] : []), ...(p ? ['π'] : [])]
const digits = (n) => String(Math.abs(n)).length

/** The exact form as nodes, or null when the display would show a decimal. */
export function exactRow(x, set = {}, mixed = set.fraction === 'mixed') {
  if (!x) return null
  if (!x.t.length) return ['0']
  if (x.t.some(([n, d, r]) => digits(n) + digits(d) > 10 || r > 999 || (x.t.length > 1 && digits(n) + digits(d) > 6))) return null
  const [first, second] = x.t
  const part = ([n, d, r]) => (d === 1 ? product(Math.abs(n), r, x.p) : [{ t: 'frac', a: product(Math.abs(n), r, x.p), b: chars(String(d)) }])
  const sign = (n, lead) => (n < 0 ? ['−'] : lead ? [] : ['+'])
  if (!second) {
    const [n, d, r] = first
    if (d === 1 && r === 1 && !x.p) return null // a whole number is a decimal
    if (mixed && d > 1 && Math.abs(n) > d && r === 1 && !x.p) return [...sign(n, true), { t: 'mixed', w: chars(String(Math.floor(Math.abs(n) / d))), a: chars(String(Math.abs(n) % d)), b: chars(String(d)) }]
    return [...sign(n, true), ...part(first)]
  }
  if (first[1] === second[1] && first[1] > 1) return [{ t: 'frac', a: [...sign(first[0], true), ...product(Math.abs(first[0]), first[2], x.p), ...sign(second[0]), ...product(Math.abs(second[0]), second[2], x.p)], b: chars(String(first[1])) }]
  return [...sign(first[0], true), ...part(first), ...sign(second[0]), ...part(second)]
}

function primeRow(n) {
  const row = []
  for (let p = 2; n > 1; p += p === 2 ? 1 : 2) {
    if (p * p > n) p = n
    let count = 0
    while (n % p === 0) [n, count] = [n / p, count + 1]
    if (count) row.push(...(row.length ? ['×'] : []), ...chars(String(p)), ...(count > 1 ? [{ t: 'pow', a: chars(String(count)) }] : []))
  }
  return row
}

/** Can this value be shown in this format? (what the FORMAT menu offers) */
export function formatsOf(value, complex = false) {
  const part = value.im ? null : asFraction(value.er)
  return [
    'standard',
    'decimal',
    ...(part && part[1] === 1 && part[0] > 1 && part[0] <= 9999999999 ? ['prime'] : []),
    ...(complex ? ['rect', 'polar'] : []),
    ...(part && part[1] > 1 ? ['improper'] : []),
    ...(part && part[1] > 1 && Math.abs(part[0]) > part[1] ? ['mixed'] : []),
    ...(value.im ? [] : ['eng', 'sexa']),
  ]
}

/** A value as nodes, in a format (standard unless asked otherwise) and with the settings. */
export function valueRow(value, format = null, set = {}) {
  const kind = format?.k ?? (set.output === 'decimal' ? 'decimal' : 'standard')
  const number = (n, x) => (kind === 'decimal' ? null : exactRow(x, set, kind === 'mixed' || (kind !== 'improper' && set.fraction === 'mixed'))) ?? decimalRow(n, set)
  if (value.im) {
    if (kind === 'polar' || (kind !== 'rect' && set.complex === 'polar')) {
      const [r, angle] = [size(value), argument(value, set.angle ?? 'deg')]
      return [...number(r.re, r.er), '∠', ...number(angle.re, angle.er)]
    }
    const imaginary = number(Math.abs(value.im), value.im < 0 ? xNeg(value.ei) : value.ei)
    const one = imaginary.length === 1 && imaginary[0] === '1'
    return [...(value.re ? number(value.re, value.er) : []), ...(value.im < 0 ? ['−'] : value.re ? ['+'] : []), ...(one ? [] : imaginary), 'i']
  }
  if (kind === 'prime') return primeRow(Math.round(value.re))
  if (kind === 'eng' && value.re) {
    const power10 = (Math.floor(Math.log10(Math.abs(value.re)) / 3 + 1e-12) + (format.by ?? 0)) * 3
    return [...decimalRow(Number((value.re / 10 ** power10).toPrecision(10)), { ...set, number: ['norm', 2] }), { t: 'exp', a: chars(String(power10).replace('-', '−')) }]
  }
  if (kind === 'sexa') {
    let seconds = Math.round(Math.abs(value.re) * 3600 * 100) / 100
    const hours = Math.floor(seconds / 3600)
    seconds -= hours * 3600
    const minutes = Math.floor(seconds / 60)
    return [...(value.re < 0 ? ['−'] : []), ...chars(`${hours}°${minutes}′${Number((seconds - minutes * 60).toFixed(2))}″`)]
  }
  return number(value.re, value.er)
}

/** A whole number in a base, as the Base-N app writes it. */
export const baseRow = (n, base) => chars(base === 10 ? String(n).replace('-', '−') : (n >>> 0).toString(base).toUpperCase())
