import { colorFormats, parseColor } from './dashColor.js'
import { convertUnit, unitTable } from './dashMath.js'
import { readMoment } from './quick/dates.js'
import { fromRoman, mixed, readFraction, readInteger, toFraction, toRoman, writeInteger } from './quick/numbers.js'
import { decodePlusCode, encodePlusCode, parseLatLon, toDdm, toDms } from './quick/shapes.js'
import { clockOf, formatLocal } from './fdcTime.js'

/*
 * What the converter widget can do besides the calculator's units. These stay
 * out of the calculator on purpose: it finds units by name in any text, and
 * "5 g" or "20 F" must keep meaning grams and Fahrenheit there.
 */

/* [id, size in the first column's base, symbol]; `inverse`: more is less (mpg against l/100 km). */
const MORE = {
  fuel: [['l100', 1, 'l/100 km'], ['kml', 100, 'km/l', 'inverse'], ['mpgus', 235.214583, 'mpg (US)', 'inverse'], ['mpguk', 282.480936, 'mpg (UK)', 'inverse']],
  electric: [['kwh100', 1, 'kWh/100 km'], ['whkm', 0.1, 'Wh/km'], ['kmkwh', 100, 'km/kWh', 'inverse'], ['mikwh', 62.1371192, 'mi/kWh', 'inverse'], ['kwh100mi', 0.621371192, 'kWh/100 mi']],
  flow: [['lmin', 1, 'l/min'], ['lh', 1 / 60, 'l/h'], ['ls', 60, 'l/s'], ['m3h', 1000 / 60, 'm³/h'], ['gpm', 3.785411784, 'gal/min'], ['cfm', 28.316846592, 'ft³/min']],
  share: [['percent', 1, '%'], ['permille', 0.1, '‰'], ['ppm', 1e-4, 'ppm'], ['ppb', 1e-7, 'ppb'], ['part', 100, '× 1']],
  glucose: [['mmol', 1, 'mmol/l'], ['mgdl', 1 / 18.0182, 'mg/dl']],
  acceleration: [['ms2', 1, 'm/s²'], ['gee', 9.80665, 'g₀'], ['kmhs', 1 / 3.6, 'km/h per s'], ['fts2', 0.3048, 'ft/s²'], ['gal', 0.01, 'Gal']],
  charge: [['mah', 1, 'mAh'], ['ah', 1000, 'Ah'], ['c', 1 / 3.6, 'C']],
  resistance: [['mohm', 1e-3, 'mΩ'], ['ohm', 1, 'Ω'], ['kohm', 1e3, 'kΩ'], ['megohm', 1e6, 'MΩ']],
  capacitance: [['pf', 1e-12, 'pF'], ['nf', 1e-9, 'nF'], ['uf', 1e-6, 'µF'], ['mf', 1e-3, 'mF'], ['f', 1, 'F']],
  inductance: [['uh', 1e-6, 'µH'], ['mh', 1e-3, 'mH'], ['h', 1, 'H']],
  magnetic: [['t', 1, 'T'], ['mt', 1e-3, 'mT'], ['ut', 1e-6, 'µT'], ['gauss', 1e-4, 'G']],
  light: [['lx', 1, 'lx'], ['fc', 10.763910417, 'fc']],
  dose: [['msv', 1, 'mSv'], ['usv', 1e-3, 'µSv'], ['sv', 1000, 'Sv'], ['mrem', 0.01, 'mrem'], ['rem', 10, 'rem'], ['banana', 1e-4, '🍌']],
  decay: [['bq', 1, 'Bq'], ['kbq', 1e3, 'kBq'], ['mbq', 1e6, 'MBq'], ['ci', 3.7e10, 'Ci'], ['uci', 3.7e4, 'µCi']],
}

/* Grams per millilitre, loosely filled as in a cup. */
export const INGREDIENTS = { flour: 0.53, wholemeal: 0.51, sugar: 0.845, icing: 0.51, brown: 0.9, butter: 0.959, oil: 0.92, honey: 1.42, milk: 1.03, cream: 1, yoghurt: 1.03, water: 1, rice: 0.78, oats: 0.38, semolina: 0.71, cocoa: 0.42, salt: 1.217, baking: 0.81 }
const SPOONS = { volume: ['ml', 'l', 'cup', 'tbsp', 'tsp', 'fl_oz'], mass: ['g', 'kg', 'oz', 'lb'] }
const spoonKind = (id) => Object.keys(SPOONS).find((kind) => SPOONS[kind].includes(id))

/* Adults' sizes from the length of the foot in cm: a last 1 cm longer, in the usual steps. Brands differ. */
const SHOES = {
  eu: [(cm) => (cm + 1) * 1.5, (size) => size / 1.5 - 1],
  uk: [(cm) => ((cm + 1) / 2.54) * 3 - 25, (size) => ((size + 25) / 3) * 2.54 - 1],
  usm: [(cm) => ((cm + 1) / 2.54) * 3 - 24, (size) => ((size + 24) / 3) * 2.54 - 1],
  usw: [(cm) => ((cm + 1) / 2.54) * 3 - 22.5, (size) => ((size + 22.5) / 3) * 2.54 - 1],
  cm: [(cm) => cm, (size) => size],
}
const SHOE_SYMBOLS = { eu: 'EU', uk: 'UK', usm: 'US', usw: 'US', cm: 'cm' }

const TABLE = unitTable()

/** Every kind, in the groups of its list. */
export const CONVERTER_GROUPS = {
  daily: ['length', 'mass', 'temperature', 'volume', 'area', 'speed', 'time', 'currency', 'cooking', 'shoes', 'fuel', 'electric', 'energy', 'power', 'moment', 'coords'],
  computer: ['data', 'rate', 'numbers', 'color', 'text', 'typography'],
  science: ['pressure', 'density', 'force', 'torque', 'flow', 'acceleration', 'angle', 'frequency', 'share', 'amount', 'glucose', 'voltage', 'current', 'resistance', 'charge', 'capacitance', 'inductance', 'magnetic', 'light', 'dose', 'decay'],
}
export const CONVERTER_KINDS = Object.values(CONVERTER_GROUPS).flat()
/** Kinds read from one text field into several ways of writing it. */
export const READ_KINDS = ['numbers', 'color', 'moment', 'coords']

/* What each kind starts with; the rest start with their first two units. */
const START = { length: ['km', 'mi'], mass: ['kg', 'lb'], temperature: ['degc', 'degf'], time: ['h', 'min'], area: ['m2', 'ft2'], volume: ['l', 'gal'], speed: ['km_per_h', 'mph'], data: ['GB', 'GiB'], rate: ['Mbit_per_s', 'MB_per_s'], energy: ['kwh', 'kj'], power: ['kw', 'ps'], cooking: ['cup', 'g'], shoes: ['eu', 'usm'], fuel: ['l100', 'mpgus'] }
export const startOf = (kind) => START[kind] ?? unitsOf(kind).slice(0, 2).map((unit) => unit.id)

/** The units of a kind: [{ id, symbol }]. */
export function unitsOf(kind) {
  if (kind === 'shoes') return Object.keys(SHOES).map((id) => ({ id, symbol: SHOE_SYMBOLS[id] }))
  if (kind === 'cooking') return Object.entries(SPOONS).flatMap(([from, ids]) => ids.map((id) => TABLE[from].find((unit) => unit.id === id)))
  return MORE[kind]?.map(([id, , symbol]) => ({ id, symbol })) ?? TABLE[kind] ?? []
}

/** `value` of one unit of `kind` in another; NaN when that can't be. */
export function convertKind(value, kind, from, to, { ingredient = 'flour' } = {}) {
  if (kind === 'shoes') return SHOES[from] && SHOES[to] ? SHOES[to][0](SHOES[from][1](value)) : NaN
  if (kind === 'cooking') {
    const [a, b] = [spoonKind(from), spoonKind(to)]
    if (!a || !b) return NaN
    if (a === b) return convertUnit(value, a, from, to)
    const density = INGREDIENTS[ingredient] ?? 1
    return a === 'volume' ? convertUnit(convertUnit(value, a, from, 'ml') * density, b, 'g', to) : convertUnit(convertUnit(value, a, from, 'g') / density, b, 'ml', to)
  }
  if (!MORE[kind]) return convertUnit(value, kind, from, to)
  const [a, b] = [from, to].map((id) => MORE[kind].find((unit) => unit[0] === id))
  if (!a || !b) return NaN
  const base = a[3] ? a[1] / value : value * a[1]
  return b[3] ? b[1] / base : base / b[1]
}

const row = (id, value) => ({ id, value: String(value) })

function readNumbers(text) {
  const clean = text.trim()
  const decimal = clean.replace(',', '.')
  const value = readFraction(clean) ?? (/^[-+]?\d*\.\d+$/.test(decimal) ? Number(decimal) : null)
  if (value !== null && !Number.isInteger(value)) {
    const fraction = toFraction(value)
    const whole = mixed(fraction)
    return [row('decimal', value), row('fraction', `${fraction.n}/${fraction.d}`), ...(whole ? [row('mixed', whole)] : []), row('percent', `${Number((value * 100).toPrecision(12))} %`)]
  }
  const roman = fromRoman(clean)
  const number = readInteger(clean) ?? (roman === null ? null : BigInt(roman)) ?? readInteger(clean, 16)
  if (number === null) return []
  const written = toRoman(number)
  return [...[10, 16, 2, 8, 36].map((base) => row(base, writeInteger(number, base, { group: base === 2 }))), ...(written ? [row('roman', written)] : [])]
}

function readStamp(text, { locale, now, words }) {
  const digits = /^-?\d{9,16}$/.exec(text.trim())
  if (digits) return new Date(Number(text) / (digits[0].length > 14 ? 1000 : 1) * (digits[0].length > 11 ? 1 : 1000))
  const date = readMoment(text, { locale, now, words })?.date ?? new Date(text)
  return Number.isNaN(date.getTime()) ? null : date
}
function readMomentRows(text, options) {
  const date = readStamp(text, options)
  if (!date) return []
  const seconds = Math.floor(date.getTime() / 1000)
  return [
    row('local', formatLocal(date, options.locale, { dateStyle: 'full', timeStyle: 'medium' })),
    row('utc', date.toLocaleString(options.locale, { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'UTC', ...clockOf({ timeStyle: 'medium' }) })),
    row('iso', date.toISOString()),
    row('unix', seconds),
    row('unixMs', date.getTime()),
    row('mail', date.toUTCString()),
    row('discord', `<t:${seconds}:F>`),
    row('discordAgo', `<t:${seconds}:R>`),
  ]
}

function readCoords(text) {
  const place = parseLatLon(text) ?? decodePlusCode(text.trim())
  if (!place) return []
  const { lat, lon } = place
  return [row('decimal', `${Number(lat.toFixed(6))}, ${Number(lon.toFixed(6))}`), row('dms', toDms(lat, lon)), row('ddm', toDdm(lat, lon)), row('plusCode', encodePlusCode(lat, lon))]
}

/** One text of a READ_KINDS kind in every way it can be written: [{ id, value }], [] when it can't be read. */
export function readKind(kind, text, { locale = 'en', now = new Date(), words = {}, namedColor = null } = {}) {
  if (!text.trim() || text.length > 200) return []
  if (kind === 'numbers') return readNumbers(text)
  if (kind === 'moment') return readMomentRows(text, { locale, now, words })
  if (kind === 'coords') return readCoords(text)
  const color = parseColor(text, namedColor ?? (() => null))
  return color ? colorFormats(color).map((format) => row(format.id, format.text)) : []
}
