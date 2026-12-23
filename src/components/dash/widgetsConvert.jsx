import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useAccountSettings } from '../../lib/accountSettings.jsx'
import { convertKind, CONVERTER_GROUPS, CONVERTER_KINDS, INGREDIENTS, READ_KINDS, readKind, startOf, unitsOf } from '../../lib/converters.js'
import { namedColor } from '../../lib/dashColor.js'
import { formatNumber } from '../../lib/dashMath.js'
import { updateWidgetOptions } from '../../lib/dashSettings.js'
import { currencyName, fetchRates, localCurrency, money } from '../../lib/quick/currency.js'
import { CopyButton, Filter, matches } from './detailParts.jsx'
import { LoadError, Loading, Num, useRemote } from './kit.jsx'
import { formatLocal } from '../../lib/fdcTime.js'

/*
 * The converter: units, currencies (lib/quick/currency.js, as in the search
 * bar) and everything else of lib/converters.js. What was picked stays with
 * the widget. Opened, it can be filtered.
 */

export { CONVERTER_KINDS }
const COMMON = ['EUR', 'USD', 'GBP', 'CHF', 'JPY', 'UAH', 'PLN', 'CZK', 'SEK', 'NOK', 'DKK', 'CAD', 'AUD', 'CNY', 'BTC', 'ETH']

const toNumber = (text) => {
  const clean = String(text).trim().replace(/\s/g, '')
  // 1.234,5 and 1,234.5: the last separator is the decimal one.
  const normal = clean.lastIndexOf(',') > clean.lastIndexOf('.') ? clean.replace(/\./g, '').replace(',', '.') : clean.replace(/,/g, '')
  return normal === '' ? NaN : Number(normal)
}

function Pair({ entries, from, to, amount, setAmount, pick, result, format, copyOf, detail }) {
  const { t } = useTranslation('dash')
  const [words, setWords] = useState('')
  const value = toNumber(amount)
  const label = (entry) => (entry.name && entry.name !== entry.symbol ? `${entry.name} (${entry.symbol})` : entry.symbol)
  const select = (id, onPick, text) => (
    <select value={id} onChange={(event) => onPick(event.target.value)} aria-label={text}>
      {entries.map((entry) => (
        <option key={entry.id} value={entry.id}>
          {label(entry)}
        </option>
      ))}
    </select>
  )
  const shown = result(value, to)
  const others = entries.filter((entry) => entry.id !== from && (!words || matches(words, entry.name, entry.symbol)))
  return (
    <>
      <div className="dash-w-conv__pair">
        <input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value.slice(0, 24))} aria-label={t('detail.fx.amount')} />
        {select(from, (id) => pick(id === to ? { from: id, to: from } : { from: id }), t('detail.fx.from'))}
        <button type="button" className="dash-tool" onClick={() => pick({ from: to, to: from })} aria-label={t('detail.fx.swap')} title={t('detail.fx.swap')}>
          <span className="material-symbols-outlined" aria-hidden="true">
            swap_vert
          </span>
        </button>
        <output>
          <Num>{Number.isFinite(shown) ? format(shown, to, 6) : '–'}</Num>
        </output>
        {select(to, (id) => pick(id === from ? { from: to, to: id } : { to: id }), t('widgets.converter.to'))}
      </div>
      {detail && (
        <div className="dash-w-conv__tools">
          <Filter value={words} onChange={setWords} />
          {Number.isFinite(shown) && <CopyButton text={copyOf(shown)} />}
        </div>
      )}
      <ul className="dash-w-conv__all">
        {others.map((entry) => {
          const other = result(value, entry.id)
          return (
            <li key={entry.id}>
              <button type="button" className={entry.id === to ? 'is-active' : ''} aria-pressed={entry.id === to} onClick={() => pick({ to: entry.id })}>
                <span>{entry.name || entry.symbol}</span>
                <strong>{Number.isFinite(other) ? format(other, entry.id) : '–'}</strong>
              </button>
            </li>
          )
        })}
      </ul>
    </>
  )
}

/* Whole and half sizes; the length of the foot to the millimetre. */
const shoeSize = (value, id) => (id === 'cm' ? Math.round(value * 10) / 10 : Math.round(value * 2) / 2)

function Units({ kind, options, save, ...rest }) {
  const { t, i18n } = useTranslation('dash')
  const { t: calc } = useTranslation('calc')
  const units = unitsOf(kind)
  const has = (id) => units.some((unit) => unit.id === id)
  const start = startOf(kind)
  const from = has(options.from) ? options.from : start[0]
  const to = has(options.to) && options.to !== from ? options.to : start.find((id) => id !== from)
  const ingredient = options.ingredient in INGREDIENTS ? options.ingredient : 'flour'
  const dimension = (id) => (kind === 'cooking' ? (['g', 'kg', 'oz', 'lb'].includes(id) ? 'mass' : 'volume') : kind)
  const entries = units.map((unit) => ({ ...unit, name: t(`widgets.converter.units.${kind}.${unit.id}`, { defaultValue: '' }) || calc(`units.${dimension(unit.id)}.${unit.id}`, { defaultValue: '' }).split(',')[0].trim() }))
  const format = (value, id, digits = rest.detail ? 10 : 6) => {
    const { symbol } = units.find((unit) => unit.id === id)
    if (kind === 'shoes') return `${symbol === 'cm' ? '' : `${symbol} `}${formatNumber(shoeSize(value, id), { locale: i18n.language })}${symbol === 'cm' ? ' cm' : ''}`
    return `${formatNumber(value, { locale: i18n.language, digits: kind === 'cooking' ? 4 : digits })} ${symbol}`
  }
  return (
    <>
      {kind === 'cooking' && (
        <select value={ingredient} onChange={(event) => save({ ingredient: event.target.value })} aria-label={t('widgets.converter.ingredient')}>
          {Object.keys(INGREDIENTS).map((id) => (
            <option key={id} value={id}>
              {t(`widgets.converter.ingredients.${id}`)}
            </option>
          ))}
        </select>
      )}
      <Pair {...rest} entries={entries} from={from} to={to} pick={(next) => save({ from, to, ...next })} result={(value, id) => convertKind(value, kind, from, id, { ingredient })} format={format} copyOf={(value) => formatNumber(kind === 'shoes' ? shoeSize(value, to) : value, { plain: true })} />
      {(kind === 'shoes' || kind === 'cooking') && <p className="dash-hint">{t(`widgets.converter.notes.${kind}`)}</p>}
    </>
  )
}

function Currency({ options, save, ...rest }) {
  const { t, i18n } = useTranslation('dash')
  const home = localCurrency(i18n.language)
  const code = (value) => /^[A-Z0-9]{2,10}$/.test(value ?? '')
  const from = code(options.from) ? options.from : home
  const to = code(options.to) && options.to !== from ? options.to : from === 'USD' ? 'EUR' : 'USD'
  const { data, error, reload } = useRemote(`rates:${from}`, (signal) => fetchRates(from, { signal }), { refresh: 15 * 60 })
  if (!data) return error ? <LoadError error={error} onRetry={reload} /> : <Loading lines={4} />
  const known = Object.keys(data.rates).filter((entry) => currencyName(entry, i18n.language) !== entry || COMMON.includes(entry))
  const rank = (entry) => (COMMON.includes(entry) ? COMMON.indexOf(entry) : 100)
  const entries = [...new Set([from, to, ...known])].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)).map((id) => ({ id, symbol: id, name: { BTC: 'Bitcoin', ETH: 'Ether' }[id] ?? currencyName(id, i18n.language) }))
  return (
    <>
      <Pair {...rest} entries={entries} from={from} to={to} pick={(next) => save({ from, to, ...next })} result={(value, id) => value * (id === from ? 1 : data.rates[id])} format={(value, id) => money(value, id, i18n.language)} copyOf={(value) => formatNumber(value, { plain: true })} />
      {rest.detail && <p className="dash-dt__source">{t('widgets.converter.source', { source: data.source, date: formatLocal(data.at, i18n.language) })}</p>}
    </>
  )
}

/* One value in many ways of writing it, each with a copy button. */
function Written({ rows, label }) {
  return (
    <ul className="dash-w-conv__codes">
      {rows.map((row) => (
        <li key={row.id}>
          <span>{label(row.id)}</span>
          <code title={row.value}>{row.value}</code>
          <CopyButton text={row.value} />
        </li>
      ))}
    </ul>
  )
}

/* What is shown until something is typed. */
const EXAMPLES = { numbers: '255', color: '#7c5cff', moment: 'now', coords: '52.5163, 13.3777' }

function Read({ kind }) {
  const { t, i18n } = useTranslation('dash')
  const { t: tools } = useTranslation('tools')
  const [text, setText] = useState('')
  const rows = readKind(kind, text.trim() ? text : EXAMPLES[kind], { locale: i18n.language, namedColor })
  const label = (id) => {
    if (kind === 'color') return id === 'int' ? tools('numbers.decimal') : id.toUpperCase()
    if (kind === 'coords') return tools(`coords.${id}`)
    if (kind === 'numbers') return tools([`numbers.names.${id}`, `numbers.${id}`])
    return t(`widgets.converter.moment.${id}`)
  }
  return (
    <>
      <div className="dash-w-conv__read">
        {kind === 'color' && <input type="color" value={rows[0]?.value.slice(0, 7) ?? '#000000'} onChange={(event) => setText(event.target.value)} aria-label={t('widgets.converter.pickColor')} />}
        <input value={text} onChange={(event) => setText(event.target.value.slice(0, 200))} placeholder={t(`widgets.converter.examples.${kind}`)} aria-label={t(`widgets.converter.kinds.${kind}`)} spellCheck={false} autoComplete="off" />
      </div>
      {rows.length ? <Written rows={rows} label={label} /> : <p className="dash-hint">{t('widgets.converter.unread')}</p>}
    </>
  )
}

let codecs = null
function TextKind({ detail }) {
  const { t } = useTranslation('dash')
  const { t: tools } = useTranslation('tools')
  const [text, setText] = useState('')
  const [decode, setDecode] = useState(false)
  const [list, setList] = useState(codecs)
  useEffect(() => {
    if (!codecs) import('../../lib/quick/codecs.js').then((module) => setList((codecs = module.CODECS)))
  }, [])
  const rows = Object.entries(list ?? {}).flatMap(([id, codec]) => {
    const run = decode ? codec.decode : codec.encode
    if (!run || !text.trim()) return []
    try {
      const value = run(decode ? text.trim() : text)
      return value && value !== text ? [{ id, value: String(value) }] : []
    } catch {
      return [] // not written in this one
    }
  })
  return (
    <>
      <div className="dash-segment dash-segment--small dash-w-conv__way" role="group" aria-label={t('widgets.converter.way')}>
        {[false, true].map((way) => (
          <button key={String(way)} type="button" className={decode === way ? 'is-active' : ''} aria-pressed={decode === way} onClick={() => setDecode(way)}>
            {t(`widgets.converter.${way ? 'decode' : 'encode'}`)}
          </button>
        ))}
      </div>
      <textarea className="dash-w-conv__text" value={text} onChange={(event) => setText(event.target.value.slice(0, 20_000))} rows={detail ? 4 : 2} placeholder={t(`widgets.converter.${decode ? 'textDecode' : 'textEncode'}`)} aria-label={t('widgets.converter.kinds.text')} spellCheck={false} />
      <Written rows={rows} label={(id) => tools(`codecs.${id}`)} />
    </>
  )
}

export function ConverterView({ widget, detail = false }) {
  const { t } = useTranslation('dash')
  const { t: calc } = useTranslation('calc')
  useAccountSettings() // number format follows the language
  const options = widget.options
  const kind = CONVERTER_KINDS.includes(options.kind) ? options.kind : 'length'
  const [amount, setAmount] = useState(kind === 'shoes' ? '42' : '1')
  const save = (patch) => updateWidgetOptions(widget.id, patch)
  const pickKind = (next) => {
    // Nobody wears size 1, and 42 km isn't what was asked.
    if ((next === 'shoes') !== (kind === 'shoes')) setAmount(next === 'shoes' ? '42' : '1')
    save({ kind: next, from: '', to: '' })
  }
  const shared = { options, save, amount, setAmount, detail }
  return (
    <div className={`dash-w-conv${detail ? ' dash-w-conv--detail' : ''}`}>
      <select className="dash-w-conv__kind" value={kind} onChange={(event) => pickKind(event.target.value)} aria-label={t('widgets.converter.kind')}>
        {Object.entries(CONVERTER_GROUPS).map(([group, kinds]) => (
          <optgroup key={group} label={t(`widgets.converter.groups.${group}`)}>
            {kinds.map((id) => (
              <option key={id} value={id}>
                {t(`widgets.converter.kinds.${id}`, { defaultValue: '' }) || calc(`dimensions.${id}`)}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      {kind === 'text' ? <TextKind detail={detail} /> : READ_KINDS.includes(kind) ? <Read key={kind} kind={kind} /> : kind === 'currency' ? <Currency {...shared} /> : <Units key={kind} kind={kind} {...shared} />}
    </div>
  )
}
