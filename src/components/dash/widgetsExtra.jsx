import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Empty, LoadError, Loading, Num, fetchJson, useNow, useRemote } from './kit.jsx'
import MathGraph, { GRAPH_COLORS } from './MathGraph.jsx'
import MathView from './MathView.jsx'
import TeX, { latexOf } from './TeX.jsx'
import SymbolPanel from './SymbolPanel.jsx'
import { INPUT_STYLES, KEYPAD, MATH_SYMBOLS, insertSymbol, nextSlot } from './mathSymbols.js'
import { analyzeAll } from '../../lib/dashMath.js'
import { createId, updateWidgetOptions } from '../../lib/dashSettings.js'
import { faultSpot, useExplosion } from './Explosion.jsx'
import { useMathLanguage } from './useMathLanguage.js'

const ClassWiz = lazy(() => import('./ClassWiz.jsx'))

/*
 * Small tools without integrations: how far the day,
 * week, month and year are, exchange rates (frankfurter.dev, the ECB's
 * rates) and a calculator.
 */

/* ---------- how far along ---------- */

/* `own`: a period of one's own, { ownFrom, ownTo } as YYYY-MM-DD, both days included. */
export function spans(now, weekStart, own = {}) {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const shift = (now.getDay() - weekStart + 7) % 7
  const week = new Date(day.getFullYear(), day.getMonth(), day.getDate() - shift)
  return {
    day: [day, new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)],
    week: [week, new Date(week.getFullYear(), week.getMonth(), week.getDate() + 7)],
    month: [new Date(now.getFullYear(), now.getMonth(), 1), new Date(now.getFullYear(), now.getMonth() + 1, 1)],
    year: [new Date(now.getFullYear(), 0, 1), new Date(now.getFullYear() + 1, 0, 1)],
    ...(own.ownFrom && own.ownTo >= own.ownFrom && { own: [new Date(`${own.ownFrom}T00:00`), new Date(new Date(`${own.ownTo}T00:00`).setHours(24))] }),
  }
}
export const share = (now, [from, to]) => Math.max(0, Math.min(100, ((now - from) / (to - from)) * 100))

/* A step for every hour, day or month, as far as there's room for them. */
function steps(key, [from, to]) {
  const days = Math.round((to - from) / 86_400_000)
  return { day: 24, week: 7, year: 12 }[key] ?? (days <= 62 ? days : 40)
}

function ProgressView({ widget }) {
  const { t } = useTranslation('dash')
  const now = useNow(60_000)
  const { day = true, week = true, month = true, year = true, decimals = 0 } = widget.options
  const all = spans(now, widget.options.weekStart === 'sunday' ? 0 : 1, widget.options)
  const shown = Object.entries({ day, week, month, year, own: Boolean(all.own) }).filter(([, on]) => on)
  if (!shown.length) return <Empty icon="hourglass_top">{t('widgets.progress.none')}</Empty>
  return (
    <ul className="dash-meters">
      {shown.map(([key]) => {
        const value = share(now, all[key])
        const label = (key === 'own' && widget.options.ownLabel) || t(`widgets.progress.${key}`)
        const count = widget.options.look === 'steps' ? steps(key, all[key]) : 0
        return (
          <li key={key} className="dash-meter">
            <span className="dash-meter__label">{label}</span>
            <span className={count ? 'dash-meter__steps' : 'dash-meter__bar'} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)} aria-label={label}>
              {count ? Array.from({ length: count }, (_, step) => <i key={step} style={{ '--on': `${Math.max(0, Math.min(1, (value / 100) * count - step)) * 100}%` }} />) : <span style={{ width: `${value}%` }} />}
            </span>
            <strong>
              <Num>{`${value.toFixed(Math.max(0, Math.min(2, Number(decimals) || 0)))}%`}</Num>
            </strong>
          </li>
        )
      })}
    </ul>
  )
}

/* ---------- exchange rates ---------- */

function ExchangeView({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const base = /^[A-Z]{3}$/.test(widget.options.base ?? '') ? widget.options.base : 'EUR'
  const targets = (widget.options.targets ?? [])
    .map((row) => String(row?.code ?? '').trim().toUpperCase())
    .filter((code) => /^[A-Z]{3}$/.test(code) && code !== base)
    .slice(0, 20)
  const amount = Number(widget.options.amount) > 0 ? Number(widget.options.amount) : 1
  const key = targets.join(',')
  const { data, error, reload } = useRemote(targets.length ? `fx:${base}:${key}` : null, (signal) => fetchJson(`https://api.frankfurter.dev/v1/latest?base=${base}&symbols=${key}`, { signal }), { refresh: 6 * 60 * 60, enabled: targets.length > 0 })
  if (!targets.length) return <Empty icon="currency_exchange" setup>{t('widgets.exchange.empty')}</Empty>
  if (!data) return error ? <LoadError error={error} onRetry={reload} /> : <Loading lines={targets.length} />
  const money = (value, currency) => {
    try {
      return new Intl.NumberFormat(i18n.language, { style: 'currency', currency, maximumFractionDigits: 4 }).format(value)
    } catch {
      return `${value} ${currency}`
    }
  }
  return (
    <div className="dash-w-fx">
      <p className="dash-muted">{t('widgets.exchange.of', { amount: money(amount, base), date: data.date })}</p>
      <ul className="dash-w-markets">
        {targets.map((code) => (
          <li key={code}>
            <span>
              <span className="dash-w-markets__name">
                <strong>{code}</strong>
              </span>
              <span className="dash-w-markets__price">
                <Num>{data.rates?.[code] !== undefined ? money(data.rates[code] * amount, code) : '–'}</Num>
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ---------- calculator: lines, a typeset preview, graphs (lib/dashMath.js, nothing is ever eval'd) ---------- */

const LINE_LIMIT = 60
const newLine = (text = '') => ({ id: createId('l'), text })
const cleanLines = (value) => (Array.isArray(value) ? value.filter((line) => line && typeof line.text === 'string' && typeof line.id === 'string').slice(0, LINE_LIMIT) : [])
// An old calculator (one input, no lines) starts with one empty line.
const startLines = (value) => {
  const lines = cleanLines(value)
  return lines.length ? lines : [newLine()]
}
const STRUCTURE = /[/^\\√∛∜⁄½¼¾⅓]|sqrt|cbrt|root|abs|frac|log|[²³]/

/* The lines are synced with the dash (a little after typing stops), like the note. */
function useLines(widget) {
  const [lines, setLines] = useState(() => startLines(widget.options.lines))
  const timer = useRef(null)
  const pending = useRef(null)
  const saved = useRef(JSON.stringify(cleanLines(widget.options.lines)))
  useEffect(() => {
    const incoming = JSON.stringify(cleanLines(widget.options.lines))
    if (incoming !== saved.current && !timer.current) {
      saved.current = incoming
      setLines(startLines(widget.options.lines))
    }
  }, [widget.options.lines])
  const flush = () => {
    clearTimeout(timer.current)
    timer.current = null
    if (!pending.current) return
    const clean = pending.current.map(({ id, text, off }) => ({ id, text: text.slice(0, 1500), ...(off ? { off: true } : {}) }))
    pending.current = null
    saved.current = JSON.stringify(clean)
    updateWidgetOptions(widget.id, { lines: clean })
  }
  const flushRef = useRef(flush)
  flushRef.current = flush
  useEffect(() => () => flushRef.current(), [])
  const update = (next) => {
    const list = next.slice(0, LINE_LIMIT)
    setLines(list)
    pending.current = list
    clearTimeout(timer.current)
    timer.current = setTimeout(() => flushRef.current(), 600)
  }
  return [lines, update]
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

function CalcResult({ result, extra, copied, onCopy }) {
  const { t } = useTranslation('dash')
  if (!result) return null
  const rows = result.rows
  if (!rows.length) {
    return result.graph ? (
      <span className="dash-w-calc__note">
        <span className="material-symbols-outlined" aria-hidden="true">
          show_chart
        </span>
        {t('widgets.calculator.onGraph')}
      </span>
    ) : null
  }
  const [first, ...more] = rows
  const shown = extra ? more.slice(0, result.rows[0].kind === 'convert' ? 5 : 4) : []
  const button = (row, main) => (
    <button key={row.id} type="button" className={`dash-w-calc__value${main ? ' is-main' : ''}${copied === row.id ? ' is-copied' : ''}`} onClick={() => row.copy && onCopy(row)} disabled={!row.copy} title={row.copy ? t('widgets.calculator.copy', { value: row.copy }) : undefined}>
      {main ? <Num>{row.text}</Num> : row.text}
      {copied === row.id && (
        <span className="material-symbols-outlined" aria-hidden="true">
          check
        </span>
      )}
    </button>
  )
  return (
    <>
      {button(first, true)}
      {shown.length > 0 && <span className="dash-w-calc__more">{shown.map((row) => button(row, false))}</span>}
    </>
  )
}

/* ---------- the calculator as a real one (layout "emulator") ---------- */

/* key: [label, what it types | action, kind] */
const EMULATOR_KEYS = [
  ['sin', 'sin(', 'fn'], ['cos', 'cos(', 'fn'], ['tan', 'tan(', 'fn'], ['ln', 'ln(', 'fn'], ['log', 'log(', 'fn'],
  ['x²', '²', 'fn'], ['xʸ', '^', 'fn'], ['√', '√(', 'fn'], ['π', 'π', 'fn'], ['e', 'e', 'fn'],
  ['(', '(', 'fn'], [')', ')', 'fn'], ['%', '%', 'fn'], ['x⁻¹', '^(−1)', 'fn'], ['angle', ':angle', 'fn'],
  ['7', '7', 'num'], ['8', '8', 'num'], ['9', '9', 'num'], ['⌫', ':back', 'del'], ['AC', ':clear', 'del'],
  ['4', '4', 'num'], ['5', '5', 'num'], ['6', '6', 'num'], ['×', '×', 'op'], ['÷', '÷', 'op'],
  ['1', '1', 'num'], ['2', '2', 'num'], ['3', '3', 'num'], ['+', '+', 'op'], ['−', '−', 'op'],
  ['0', '0', 'num'], ['.', '.', 'num'], ['EXP', '×10^', 'fn'], ['Ans', 'Ans', 'fn'], ['=', ':equals', 'equals'],
]
const KEYBOARD = { '*': '×', '/': '÷', '-': '−', x: '×', X: '×', ',': '.' }

/** The calculator to press keys on: a full scientific one (ClassWiz.jsx), or a simple one in three looks. */
function CalcEmulator(props) {
  const look = props.widget.options.emulatorLook
  if (['modern', 'classic', 'dark'].includes(look)) return <SimpleEmulator {...props} look={look} />
  return (
    <Suspense fallback={<Loading lines={6} />}>
      <ClassWiz id={props.widget.id} onOpen={() => window.dispatchEvent(new CustomEvent('dash:open-widget', { detail: props.widget.id }))} />
    </Suspense>
  )
}

function SimpleEmulator({ widget, angle, digits, look }) {
  const { t, i18n } = useTranslation('dash')
  const storeKey = `dash:calc-emu:${widget.id}`
  const [state, setState] = useState(() => {
    try {
      return { expr: '', shown: '0', ans: 0, done: false, error: false, ...(JSON.parse(localStorage.getItem(storeKey)) ?? {}) }
    } catch {
      return { expr: '', shown: '0', ans: 0, done: false, error: false }
    }
  })
  const save = (next) => {
    setState(next)
    try {
      localStorage.setItem(storeKey, JSON.stringify(next))
    } catch {
      // this visit only
    }
  }
  const [mode, setMode] = useState(angle)
  const [symbols, setSymbols] = useState(false)
  const evaluate = (expr) => {
    const open = (expr.match(/\(/g) ?? []).length - (expr.match(/\)/g) ?? []).length
    const closed = expr + ')'.repeat(Math.max(0, open))
    const source = closed.replace(/Ans/g, `(${state.ans})`).replace(/×10\^/g, '*10^').replace(/\^\(−1\)/g, '^(-1)')
    try {
      const result = analyzeAll(source, { angle: mode, digits, locale: i18n.language })
      const row = result?.rows?.[0]
      const value = Number(row?.copy)
      if (!row || result.illegal || !Number.isFinite(value)) return { expr: closed, shown: 'Error', done: true, error: true, ans: state.ans }
      return { expr: closed, shown: row.text.replace(/^=\s*/, ''), done: true, error: false, ans: value }
    } catch {
      return { expr: closed, shown: 'Error', done: true, error: true, ans: state.ans }
    }
  }
  const press = (input, kind) => {
    if (input === ':angle') return setMode((current) => (current === 'deg' ? 'rad' : 'deg'))
    if (input === ':clear') return save({ ...state, expr: '', shown: '0', done: false, error: false })
    if (input === ':back') return save({ ...state, expr: state.done ? '' : state.expr.replace(/(?:[a-zA-Z]+\d*\(|[√∛]\(|×10\^|\^\(−1\)|Ans| (?:mod|[a-zA-Z]+) ?| .|.)$/u, ''), done: false, error: false })
    if (input === ':equals') return state.expr ? save(evaluate(state.expr)) : undefined
    // After a result: an operator goes on with it (Ans), anything else starts over.
    let expr = state.done ? (kind === 'op' || ['^', '²', '%', '^(−1)'].includes(input) ? 'Ans' : '') : state.expr
    if (expr.length >= 200) return
    expr += input
    save({ ...state, expr, done: false, error: false })
  }
  // From the symbol browser: what comes before the cursor's place (the open bracket is closed by "=").
  const pick = (symbol) => press(symbol.unicode.split('§')[0].trimEnd() || symbol.unicode, symbol.group === 'operators' || ['^(', '²', '³', '!', '°'].includes(symbol.unicode.split('§')[0]) ? 'op' : 'fn')
  const pressRef = useRef(press)
  pressRef.current = press
  const onKeyDown = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.target.closest('.dash-w-calc__symbols')) return
    const key = event.key
    let input = null
    let kind = 'num'
    if (/^[0-9.]$/.test(key)) input = key
    else if (key in KEYBOARD) [input, kind] = [KEYBOARD[key], /[×÷−]/.test(KEYBOARD[key]) ? 'op' : 'num']
    else if (key === '+') [input, kind] = ['+', 'op']
    else if (key === '^') [input, kind] = ['^', 'fn']
    else if (key === '(' || key === ')' || key === '%') [input, kind] = [key, 'fn']
    else if (key === 'Enter' || key === '=') input = ':equals'
    else if (key === 'Backspace') input = ':back'
    else if (key === 'Escape' || key === 'Delete') input = ':clear'
    if (!input) return
    event.preventDefault()
    pressRef.current(input, kind)
  }
  return (
    <div className={`dash-emu dash-emu--${look}`} tabIndex={0} onKeyDown={onKeyDown} aria-label={t('widgets.calculator.emulator')}>
      <div className="dash-emu__screen" aria-live="polite">
        <span className="dash-emu__flags">
          <span>{mode.toUpperCase()}</span>
          {state.done && !state.error && <span>=</span>}
        </span>
        <button type="button" className="dash-emu__symbols" aria-pressed={symbols} onMouseDown={(event) => event.preventDefault()} onClick={() => setSymbols(!symbols)} aria-label={t('widgets.calculator.symbols')} title={t('widgets.calculator.symbols')}>
          <span className="material-symbols-outlined" aria-hidden="true">
            function
          </span>
        </button>
        <span className="dash-emu__expr">{state.expr || ' '}</span>
        <span className={`dash-emu__result${state.error ? ' is-error' : ''}`}>{state.done ? state.shown : state.expr ? ' ' : '0'}</span>
      </div>
      {symbols ? (
        <SymbolPanel style="unicode" onPick={pick} onClose={() => setSymbols(false)} />
      ) : (
      <div className="dash-emu__keys">
        {EMULATOR_KEYS.map(([label, input, kind]) => (
          <button key={label} type="button" className={`dash-emu__key dash-emu__key--${kind}`} onMouseDown={(event) => event.preventDefault()} onClick={() => press(input, kind)} aria-label={label === 'angle' ? t('widgets.calculator.angleSwitch', { mode: mode.toUpperCase() }) : label}>
            {label === 'angle' ? (mode === 'deg' ? 'DEG' : 'RAD') : label}
          </button>
        ))}
      </div>
      )}
    </div>
  )
}

/* A classic number pad for the lines view (keypad "numbers" / "both"). */
const NUMBER_KEYS = ['C', '(', ')', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '.', '⌫', '=']

function CalculatorView({ widget, detail = false }) {
  const { t, i18n } = useTranslation('dash')
  const options = widget.options
  const angle = options.angle === 'deg' ? 'deg' : 'rad'
  const digits = Math.max(3, Math.min(15, Number(options.digits) || 10))
  const style = INPUT_STYLES.includes(options.input) ? options.input : 'plain'
  const layout = ['tabs', 'split', 'calc', 'emulator'].includes(options.layout) ? options.layout : 'auto'
  // Maths keys on or off (older settings: true / false, "numbers", "both") and the basic buttons.
  const mathKeys = ![false, 'off', 'numbers'].includes(options.keypad)
  const basicKeys = options.basicKeys !== false
  // The scientific calculator is a switch away; the opened details have it as a tab of their own.
  const scientific = !detail && options.scientific !== false && layout !== 'emulator'
  const size = ['small', 'medium', 'large', 'huge'].includes(options.size) ? options.size : 'auto'
  const preview = ['always', 'off'].includes(options.preview) ? options.preview : 'auto'
  const [lines, setLines] = useLines(widget)
  const math = useMathLanguage()
  const viewKey = `dash:calc-view:${widget.id}`
  const [tab, setTabState] = useState(() => (scientific && localStorage.getItem(viewKey) === 'scientific' ? 'scientific' : 'calc'))
  const setTab = (next) => {
    setTabState(next)
    try {
      if (next === 'scientific') localStorage.setItem(viewKey, next)
      else localStorage.removeItem(viewKey)
    } catch {
      // this visit only
    }
  }
  const [symbols, setSymbols] = useState(false)
  const [copied, setCopied] = useState(null)
  const [tall, setTall] = useState(false)
  const rootRef = useRef(null)
  const inputs = useRef(new Map())
  const focusNext = useRef(null)
  const lastFocus = useRef({ id: null, start: 0, end: 0 })
  const explode = useExplosion()

  // Tall enough for lines and a graph together?
  useEffect(() => {
    const element = rootRef.current
    if (!element) return undefined
    const body = element.parentElement ?? element
    const observer = new ResizeObserver(() => setTall(body.clientHeight >= 330 || body.clientWidth >= 560))
    observer.observe(body)
    return () => observer.disconnect()
  }, [])

  // Every line, in order: values from earlier lines ("a = 5", ans) carry on.
  // Values, functions (f(x) = …) and solved unknowns carry on from line to line.
  const results = useMemo(() => {
    let env = { vars: {}, functions: {}, soft: [] }
    return lines.map((line) => {
      const result = line.text.trim() ? analyzeAll(line.text, { angle, digits, locale: i18n.language, vars: env.vars, functions: env.functions, soft: env.soft, assign: true, graphAny: true }) : null
      if (result?.env) env = result.env
      return result
    })
  }, [lines, angle, digits, i18n.language, math])

  // Dividing by zero (or any maths that can't be done): the line goes up in smoke, right away.
  const blowUp = (id) => {
    const index = lines.findIndex((line) => line.id === id)
    const input = inputs.current.get(id)
    const error = results[index]?.error
    // Cleared once the video plays (it's centred on what broke, so that has to still be there).
    const clear = () => setLinesRef.current((list) => list.map((line) => (line.id === id ? { ...line, text: '' } : line)))
    if (input) explode(faultSpot(input, error?.kind), { url: error?.url, onStart: clear })
    else clear()
  }
  const setLinesRef = useRef(null)
  setLinesRef.current = (change) => setLines(change(linesRef.current))
  const linesRef = useRef(lines)
  linesRef.current = lines
  const blowUpRef = useRef(blowUp)
  blowUpRef.current = blowUp
  const illegalId = lines.find((line, index) => results[index]?.illegal)?.id ?? null
  useEffect(() => {
    if (illegalId) blowUpRef.current(illegalId)
  }, [illegalId])

  const colorOf = (index) => GRAPH_COLORS[index % GRAPH_COLORS.length]
  const graphLines = []
  const points = []
  results.forEach((result, index) => {
    if (!result?.graph || lines[index].off) return
    result.graph.forEach((part, partIndex) => graphLines.push({ id: `${lines[index].id}:${part.id}`, label: result.graph.length > 1 ? part.label : lines[index].text.trim(), fn: part.fn, color: colorOf(index), dashed: partIndex > 0 }))
    if (options.marks !== false) points.push(...(result.points ?? []))
  })
  const split = layout === 'split' || (layout === 'auto' && tall && graphLines.length > 0)
  // keeps the hooks above in the same order; the emulator is a view of its own
  const showTabs = !split && layout !== 'calc'
  const pressing = scientific && tab === 'scientific'
  const showLines = !pressing && (split || layout === 'calc' || tab === 'calc')
  const showGraph = !pressing && layout !== 'calc' && (split || tab === 'graph')

  useEffect(() => {
    if (!focusNext.current) return
    const { id, at } = focusNext.current
    const input = inputs.current.get(id)
    if (input) {
      input.focus()
      const position = at === 'end' ? input.value.length : at
      input.setSelectionRange(position, position)
    }
    focusNext.current = null
  })

  const setText = (id, text) => setLines(lines.map((line) => (line.id === id ? { ...line, text } : line)))
  const addAfter = (id, text = '') => {
    if (lines.length >= LINE_LIMIT) return
    const line = newLine(text)
    const index = lines.findIndex((entry) => entry.id === id)
    const next = [...lines]
    next.splice(index + 1, 0, line)
    setLines(next)
    focusNext.current = { id: line.id, at: 'end' }
  }
  const remove = (id, focusPrevious = false) => {
    const index = lines.findIndex((entry) => entry.id === id)
    const next = lines.filter((entry) => entry.id !== id)
    setLines(next.length ? next : [newLine()])
    if (focusPrevious && next.length) focusNext.current = { id: next[Math.max(0, index - 1)].id, at: 'end' }
  }
  const copy = async (row) => {
    if (await copyText(row.copy)) {
      setCopied(row.id)
      setTimeout(() => setCopied((current) => (current === row.id ? null : current)), 1400)
    }
  }

  const insert = (symbol) => {
    const id = lastFocus.current.id && lines.some((line) => line.id === lastFocus.current.id) ? lastFocus.current.id : lines.at(-1).id
    const line = lines.find((entry) => entry.id === id)
    const input = inputs.current.get(id)
    const start = input && document.activeElement === input ? input.selectionStart : Math.min(lastFocus.current.start, line.text.length)
    const end = input && document.activeElement === input ? input.selectionEnd : Math.min(lastFocus.current.end, line.text.length)
    const next = insertSymbol(line.text, start, end, symbol, style)
    setText(id, next.text)
    lastFocus.current = { id, start: next.cursor, end: next.cursor }
    focusNext.current = { id, at: next.cursor }
    if (tab === 'graph' && !split) setTab('calc')
  }

  // The number pad: characters go in at the cursor, = goes on to a new line (like Enter).
  const padPress = (key) => {
    if (key === 'C' || key === '⌫') {
      const line = lines.find((entry) => entry.id === lastFocus.current.id) ?? lines.at(-1)
      const known = line.id === lastFocus.current.id
      const start = known ? lastFocus.current.start : line.text.length
      const end = known ? lastFocus.current.end : line.text.length
      const from = key === 'C' ? 0 : start === end ? Math.max(0, start - 1) : start
      setText(line.id, key === 'C' ? '' : line.text.slice(0, from) + line.text.slice(end))
      lastFocus.current = { id: line.id, start: from, end: from }
      focusNext.current = { id: line.id, at: from }
      return
    }
    if (key === '=') {
      const id = lastFocus.current.id && lines.some((line) => line.id === lastFocus.current.id) ? lastFocus.current.id : lines.at(-1).id
      const index = lines.findIndex((line) => line.id === id)
      if (results[index]?.illegal) blowUp(id)
      else addAfter(id)
      return
    }
    const text = { '×': style === 'latex' ? ' \\cdot ' : style === 'unicode' ? ' × ' : ' * ', '÷': style === 'latex' ? ' \\div ' : style === 'unicode' ? ' ÷ ' : ' / ', '−': ' - ', '+': ' + ' }[key] ?? key
    insert({ plain: text, latex: text, unicode: text })
  }

  const onKeyDown = (event, line, index) => {
    const input = event.currentTarget
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault()
      const row = results[index]?.rows[0]
      if (row?.copy) copy({ ...row, id: `${line.id}:${row.id}` })
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (results[index]?.illegal) blowUp(line.id)
      else addAfter(line.id)
    } else if (event.key === 'Backspace' && !input.value && lines.length > 1) {
      event.preventDefault()
      remove(line.id, true)
    } else if (event.key === 'ArrowUp' && index > 0) {
      event.preventDefault()
      focusNext.current = { id: lines[index - 1].id, at: 'end' }
      setLines([...lines])
    } else if (event.key === 'ArrowDown' && index < lines.length - 1) {
      event.preventDefault()
      focusNext.current = { id: lines[index + 1].id, at: 'end' }
      setLines([...lines])
    } else if (event.key === 'Tab' && !event.shiftKey) {
      // Jump into the next empty slot of a fraction / root / power.
      const slot = nextSlot(input.value, input.selectionEnd)
      if (slot !== null) {
        event.preventDefault()
        input.setSelectionRange(slot, slot)
      }
    }
  }
  const remember = (event, id) => {
    lastFocus.current = { id, start: event.currentTarget.selectionStart ?? 0, end: event.currentTarget.selectionEnd ?? 0 }
  }

  const names = [...new Set(results.flatMap((result) => Object.keys(result?.env?.vars ?? {})))]

  if (layout === 'emulator') return <CalcEmulator widget={widget} angle={angle} digits={digits} />
  return (
    <div ref={rootRef} className={`dash-w-calc dash-w-calc--${size}${basicKeys ? ' has-basic' : ''}${tall || detail ? '' : ' is-low'}${split && !pressing ? ' is-split' : ''}`}>
      {(showTabs || scientific) && (
        <div className="dash-w-calc__bar">
          <div className="dash-segment dash-w-calc__tabs" role="tablist" aria-label={t('widgets.calculator.view')}>
            {['calc', ...(showTabs ? ['graph'] : []), ...(scientific ? ['scientific'] : [])].map((name) => (
              <button key={name} type="button" role="tab" aria-selected={tab === name} className={tab === name ? 'is-active' : ''} onClick={() => setTab(name)} aria-label={t(`widgets.calculator.${name}`)} title={t(`widgets.calculator.${name}`)}>
                <span className="material-symbols-outlined" aria-hidden="true">
                  {{ calc: 'calculate', graph: 'show_chart', scientific: 'dialpad' }[name]}
                </span>
                <span className="dash-w-calc__tab-name">{t(`widgets.calculator.${name === 'scientific' ? 'scientificShort' : name}`)}</span>
                {name === 'graph' && graphLines.length > 0 && <span className="dash-w-calc__count">{graphLines.length}</span>}
              </button>
            ))}
          </div>
          {!pressing && (
            <span className="dash-w-calc__angle" title={t('fields.angle')}>
              {angle.toUpperCase()}
            </span>
          )}
        </div>
      )}
      {pressing && <CalcEmulator widget={widget} angle={angle} digits={digits} />}
      <div className="dash-w-calc__work" hidden={pressing}>
      {showLines && (
        <ol className="dash-w-calc__lines">
          {lines.map((line, index) => {
            const result = results[index]
            const graphable = Boolean(result?.graph)
            // LaTeX is drawn as typed (KaTeX), even what can't be worked out; other input from what the calculator read.
            const latex = preview !== 'off' ? latexOf(line.text) : null
            const pretty = preview !== 'off' && line.text.trim() && result?.trees?.length && (preview === 'always' || STRUCTURE.test(line.text) || result.trees.length > 1)
            return (
              <li key={line.id} className={`dash-w-calc__line${result ? '' : line.text.trim() ? ' is-unknown' : ''}`}>
                <button
                  type="button"
                  className={`dash-w-calc__dot${graphable ? ' is-graph' : ''}${line.off ? ' is-off' : ''}`}
                  style={{ '--c': colorOf(index) }}
                  disabled={!graphable}
                  aria-pressed={graphable ? !line.off : undefined}
                  aria-label={graphable ? t('widgets.calculator.toggleLine') : t('widgets.calculator.line', { n: index + 1 })}
                  title={graphable ? t('widgets.calculator.toggleLine') : undefined}
                  onClick={() => setLines(lines.map((entry) => (entry.id === line.id ? { ...entry, off: !entry.off } : entry)))}
                >
                  {graphable ? '' : index + 1}
                </button>
                <div className="dash-w-calc__main">
                  <input
                    ref={(element) => (element ? inputs.current.set(line.id, element) : inputs.current.delete(line.id))}
                    value={line.text}
                    onChange={(event) => {
                      setText(line.id, event.target.value.slice(0, 1500))
                      remember(event, line.id)
                    }}
                    onKeyDown={(event) => onKeyDown(event, line, index)}
                    onPaste={(event) => {
                      // Notes with several lines: the maths spread over lines ($$…$$ blocks kept together, prose left out).
                      const text = event.clipboardData?.getData('text/plain') ?? ''
                      if (!/\n/.test(text.trim())) return
                      event.preventDefault()
                      const joined = text.replace(/\$\$([\s\S]*?)\$\$/g, (block) => block.replace(/\s*\n\s*/g, ' ')).replace(/```[\s\S]*?```/g, (block) => block.replace(/^```.*$/gm, ''))
                      let pieces = joined.split(/\r?\n/).map((piece) => piece.trim()).filter(Boolean)
                      if (pieces.some((piece) => piece.includes('$'))) pieces = pieces.filter((piece) => piece.includes('$'))
                      if (!pieces.length) return
                      const index = lines.findIndex((entry) => entry.id === line.id)
                      const before = line.text ? [{ ...line }] : []
                      const added = pieces.slice(0, LINE_LIMIT - lines.length + (line.text ? 0 : 1)).map((piece) => newLine(piece.slice(0, 1500)))
                      setLines([...lines.slice(0, index), ...before, ...added, ...lines.slice(index + 1)])
                      if (added.length) focusNext.current = { id: added.at(-1).id, at: 'end' }
                    }}
                    onSelect={(event) => remember(event, line.id)}
                    onFocus={(event) => remember(event, line.id)}
                    placeholder={index === 0 ? t(`widgets.calculator.placeholder.${style}`) : ''}
                    aria-label={t('widgets.calculator.line', { n: index + 1 })}
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    enterKeyHint="next"
                  />
                  {latex ? (
                    <TeX latex={latex} display={/\$\$|\\begin\{/.test(line.text)} className="dash-w-calc__pretty" fallback={pretty ? <MathView trees={result.trees} names={names} className="dash-w-calc__pretty" /> : null} />
                  ) : (
                    pretty && <MathView trees={result.trees} names={names} className="dash-w-calc__pretty" />
                  )}
                </div>
                <div className="dash-w-calc__out" aria-live="polite">
                  <CalcResult result={result && { ...result, rows: result.rows.map((row) => ({ ...row, id: `${line.id}:${row.id}` })) }} extra={options.alternatives !== false} copied={copied} onCopy={copy} />
                </div>
                {lines.length > 1 && (
                  <button type="button" className="dash-tool dash-w-calc__remove" onClick={() => remove(line.id)} aria-label={t('widgets.calculator.remove')} title={t('widgets.calculator.remove')}>
                    <span className="material-symbols-outlined" aria-hidden="true">
                      close
                    </span>
                  </button>
                )}
              </li>
            )
          })}
          {lines.length < LINE_LIMIT && (
            <li className="dash-w-calc__add">
              <button type="button" className="dash-button dash-button--quiet dash-button--small" onClick={() => addAfter(lines.at(-1).id)}>
                <span className="material-symbols-outlined" aria-hidden="true">
                  add
                </span>
                {t('widgets.calculator.addLine')}
              </button>
            </li>
          )}
        </ol>
      )}
      {(mathKeys || basicKeys) && showLines && (
        <div className="dash-w-calc__keys">
          {basicKeys && (
            <div className="dash-w-calc__numpad" role="toolbar" aria-label={t('widgets.calculator.numpad')}>
              {NUMBER_KEYS.map((key) => (
                <button key={key} type="button" className={`dash-w-calc__key${/[0-9.]/.test(key) ? ' is-digit' : key === '=' ? ' is-equals' : ' is-op'}`} aria-label={key === 'C' ? t('widgets.calculator.clear') : key === '⌫' ? t('widgets.calculator.backspace') : undefined} onMouseDown={(event) => event.preventDefault()} onClick={() => padPress(key)}>
                  {key}
                </button>
              ))}
            </div>
          )}
          {mathKeys && (
          <div className="dash-w-calc__keypad" role="toolbar" aria-label={t('widgets.calculator.keypad')}>
            {KEYPAD.filter((id) => !basicKeys || !['paren', 'times', 'div', 'eq'].includes(id)).map((id) => {
              const symbol = MATH_SYMBOLS.find((entry) => entry.id === id)
              return (
                <button key={id} type="button" className="dash-w-calc__key" onMouseDown={(event) => event.preventDefault()} onClick={() => insert(symbol)} title={symbol[style].replace('§', '…')}>
                  {symbol.show}
                </button>
              )
            })}
          </div>
          )}
          {detail ? (
            <SymbolPanel style={style} onPick={insert} />
          ) : (
            <button type="button" className={`dash-w-calc__key dash-w-calc__key--more${symbols ? ' is-active' : ''}`} onMouseDown={(event) => event.preventDefault()} onClick={() => setSymbols(!symbols)} aria-expanded={symbols} title={t('widgets.calculator.symbols')}>
              <span className="material-symbols-outlined" aria-hidden="true">
                function
              </span>
              {t('widgets.calculator.symbolsShort')}
            </button>
          )}
          <div className="dash-segment dash-w-calc__style" role="radiogroup" aria-label={t('fields.input')}>
            {INPUT_STYLES.map((name) => (
              <button key={name} type="button" role="radio" aria-checked={style === name} className={style === name ? 'is-active' : ''} onMouseDown={(event) => event.preventDefault()} onClick={() => updateWidgetOptions(widget.id, { input: name })} title={t(`widgets.calculator.styleHint.${name}`)}>
                {t(`fields.choices.${name}`)}
              </button>
            ))}
          </div>
        </div>
      )}
      {symbols && showLines && !detail && (
        <SymbolPanel
          style={style}
          onPick={insert}
          onClose={() => {
            setSymbols(false)
            focusNext.current = lastFocus.current.id ? { id: lastFocus.current.id, at: lastFocus.current.end } : null
            setLines([...lines])
          }}
        />
      )}
      </div>
      {showGraph &&
        (graphLines.length ? (
          <MathGraph lines={graphLines} points={points} className="dash-w-calc__graph" label={graphLines.map((line) => line.label).join(', ')} />
        ) : (
          <Empty icon="show_chart">{t('widgets.calculator.noGraph')}</Empty>
        ))}
    </div>
  )
}

export const EXTRA_VIEWS = { ProgressView, ExchangeView, CalculatorView }
