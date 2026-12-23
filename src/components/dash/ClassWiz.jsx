import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'

import { createCalculator } from '../../lib/classwiz/machine.js'
import { HEIGHT, WIDTH } from '../../lib/classwiz/screen.js'
import ClassWizBody, { MODELS, glassOf } from './ClassWizBody.jsx'
import { isCalm } from '../../lib/catMoves.js'
import '../../styles/classwiz.css'

/*
 * A scientific calculator like the real thing: a choice of bodies with every
 * key (ClassWizBody.jsx), a display of 192 × 63 dots and a history. What it
 * can do is in lib/classwiz/.
 */

/* One calculator per widget, shared by the board and the opened details. */
const calculators = new Map()
function calculatorOf(id) {
  if (!calculators.has(id)) {
    const storeKey = `dash:classwiz:${id}`
    let saved = null
    try {
      saved = JSON.parse(localStorage.getItem(storeKey))
    } catch {
      // starts fresh
    }
    const calculator = createCalculator(saved)
    if (!MODELS[saved?.model]) calculator.setModel('de')
    const listeners = new Set()
    let version = 0
    calculators.set(id, {
      calculator,
      subscribe: (listener) => (listeners.add(listener), () => listeners.delete(listener)),
      version: () => version,
      change: (work) => {
        work(calculator)
        version += 1
        listeners.forEach((listener) => listener())
        try {
          localStorage.setItem(storeKey, JSON.stringify(calculator.save()))
        } catch {
          // this visit only
        }
      },
    })
  }
  return calculators.get(id)
}

/* Printed as they are; every other key has a name in the locale. */
const SPOKEN = new Set([...'0123456789()', 'sin', 'cos', 'tan', 'log', 'ln', 'log10'])

const KEYBOARD = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '^': 'pow', '(': '(', ')': ')', '.': '.', ',': '.', ';': ',', '=': 'exe', Enter: 'exe', Backspace: 'del', Delete: 'ac', Escape: 'back', ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', PageUp: 'pageup', PageDown: 'pagedown', Home: 'home', x: 'x', y: 'y', z: 'z', p: 'π', e: 'e', i: 'i', r: 'sqrt', s: 'sin', c: 'cos', t: 'tan', l: 'log10', n: 'ln', a: 'ans', q: 'shift', v: 'variable', f: 'function', k: 'catalog', o: 'tools', m: 'format', g: 'settings' }
const LETTER = Object.fromEntries(Object.entries(KEYBOARD).filter(([letter]) => /^[a-z]$/.test(letter)).map(([letter, key]) => [key, letter.toUpperCase()]))

/* The display: every dot a little square. Whole screen pixels per dot where that nearly fills the room, softened edges otherwise. */
function Display({ calculator, version, focused, className, style }) {
  const roomRef = useRef(null)
  const canvasRef = useRef(null)
  const [size, setSize] = useState({ k: 0, css: 0 })
  const [blink, setBlink] = useState(true)

  useEffect(() => {
    const room = roomRef.current
    const measure = ([{ contentRect }]) => {
      const ratio = window.devicePixelRatio || 1
      const fit = (contentRect.width * ratio) / WIDTH
      const k = Math.floor(fit) / fit > 0.9 ? Math.floor(fit) : fit
      setSize({ k, css: (WIDTH * k) / ratio })
    }
    const observer = new ResizeObserver(measure)
    observer.observe(room)
    return () => observer.disconnect()
  }, [])

  // The cursor blinks only while the calculator is in use.
  useEffect(() => {
    setBlink(true)
    if (!focused || isCalm()) return undefined
    const timer = setInterval(() => setBlink((on) => !on), 530)
    return () => clearInterval(timer)
  }, [focused, version])

  useEffect(() => {
    const { k } = size
    if (!k) return
    const canvas = canvasRef.current
    const [w, h] = [Math.round(WIDTH * k), Math.round(HEIGHT * k)]
    if (canvas.width !== w) [canvas.width, canvas.height] = [w, h]
    const context = canvas.getContext('2d')
    const gap = Number.isInteger(k) ? (k > 5 ? Math.round(k / 8) : k > 2 ? 1 : 0) : k > 2 ? k / 9 : 0
    context.clearRect(0, 0, w, h)
    const dots = calculator.frame(blink)
    const draw = (style, shift, wanted, edge = gap) => {
      context.fillStyle = style
      for (let i = 0; i < dots.length; i += 1) if (dots[i] === wanted) context.fillRect((i % WIDTH) * k + shift, Math.floor(i / WIDTH) * k + shift, k - edge, k - edge)
    }
    // dots that are off still show a little on a real display, those that are on throw a soft shadow
    if (gap && calculator.on) draw('rgb(10 40 30 / 0.022)', 0, 0)
    if (k > 2) draw('rgb(10 40 30 / 0.14)', k * 0.45, 1)
    const ghost = calculator.ghost
    if (ghost) {
      context.fillStyle = 'rgb(10 40 30 / 0.09)'
      for (let i = 0; i < WIDTH * 10; i += 1) if (ghost[i]) context.fillRect((i % WIDTH) * k, Math.floor(i / WIDTH) * k, k, k)
    }
    const { ink: color } = MODELS[calculator.model]
    const ink = [0.45, 0.65, 0.88, 0.95, 1][calculator.contrast - 1]
    // neighbouring dots nearly touch: the gap between them stays grey
    if (gap) draw(`rgb(${color} / ${ink * 0.55})`, 0, 1, 0)
    draw(`rgb(${color} / ${ink})`, 0, 1)
  }, [size, blink, version, calculator])

  return (
    <div className={className} ref={roomRef} style={style}>
      <canvas ref={canvasRef} style={{ width: size.css, height: (size.css * HEIGHT) / WIDTH }} aria-hidden="true" />
    </div>
  )
}

/* A strip of dots (lib/classwiz/screen.js) as one shape in the text's colour. */
function Strip({ strip: { p, w, h } }) {
  const d = useMemo(() => {
    let path = ''
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const from = x
        while (x < w && p[y * WIDTH + x]) x += 1
        if (x > from) path += `M${from} ${y}h${x - from}v1h${from - x}z`
      }
    }
    return path
  }, [p, w, h])
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w * 2} height={h * 2} shapeRendering="crispEdges" aria-hidden="true">
      <path d={d} fill="currentColor" />
    </svg>
  )
}

function History({ store, version, onPick }) {
  const { t } = useTranslation('dash')
  const entries = useMemo(() => store.calculator.history, [store, version])
  return (
    <div className="cw-history">
      {entries.length ? (
        <ol>
          {entries.map((entry) => (
            <li key={entry.at}>
              <button type="button" aria-label={entry.text} title={t('widgets.calculator.historyUse')} onClick={() => (store.change((calculator) => calculator.recall(entry.at)), onPick?.())}>
                <Strip strip={entry.row} />
                <Strip strip={entry.answer} />
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p>{t('widgets.calculator.historyEmpty')}</p>
      )}
    </div>
  )
}

/** `onOpen`: opens the details, for a widget too small for all the keys. */
export default function ClassWiz({ id, onOpen = null }) {
  const { t } = useTranslation('dash')
  const store = calculatorOf(id)
  const version = useSyncExternalStore(store.subscribe, store.version)
  const [focused, setFocused] = useState(false)
  const [down, setDown] = useState(null)
  const [past, setPast] = useState(false)
  // body: all of it; wide: with a big display and the history next to it; small: only the display
  const [fit, setFit] = useState('body')
  const rootRef = useRef(null)
  const { calculator } = store
  const { model } = calculator

  useEffect(() => {
    const root = rootRef.current
    const observer = new ResizeObserver(() => setFit(root.clientHeight < 440 || root.clientWidth < 200 ? 'small' : root.clientWidth > root.clientHeight * 0.48 + 420 ? 'wide' : 'body'))
    observer.observe(root)
    return () => observer.disconnect()
  }, [])

  const press = (key) => store.change((machine) => machine.press(key))
  const onKeyDown = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.target.closest('button, select')) return
    if (past && event.key === 'Escape') {
      event.stopPropagation()
      event.preventDefault()
      return setPast(false)
    }
    const hex = calculator.base === 16 && /^[a-f]$/i.test(event.key) ? event.key.toUpperCase() : null
    const key = hex ?? (/^[0-9]$/.test(event.key) ? event.key : KEYBOARD[event.key])
    if (!key) return
    event.preventDefault()
    event.stopPropagation()
    press(!calculator.on ? 'on' : key)
    setDown(key)
  }
  const hold = (event) => {
    event.preventDefault()
    rootRef.current.focus({ preventScroll: true })
  }
  const Key = useCallback(
    ({ id: key, kind, children }) => {
      const name = SPOKEN.has(key) ? key : t(`widgets.calculator.keys.${key === '.' ? 'dot' : key === 'ans' && model === 'de' ? 'pi' : key}`)
      return (
        <g className={`cw-key cw-key--${kind}`} role="button" aria-label={name} data-key={key} onMouseDown={hold} onClick={() => press(key)}>
          <title>{`${name}${LETTER[key] ? ` (${LETTER[key]})` : ''}`}</title>
          {children}
        </g>
      )
    },
    // the drawing only changes with the model
    [store, model, t],
  )
  const body = useMemo(() => <ClassWizBody model={model} Key={Key} />, [model, Key])
  // a key typed on the keyboard goes down on the drawing too
  useEffect(() => {
    const key = down && rootRef.current.querySelector(`[data-key="${CSS.escape(down)}"]`)
    key?.classList.add('is-down')
    return () => key?.classList.remove('is-down')
  }, [down])

  const count = calculator.history.length
  const display = (className, style) => <Display className={className} style={style} calculator={calculator} version={version} focused={focused} />
  return (
    <div ref={rootRef} className={`cw cw--${model} is-${fit}`} role="group" tabIndex={0} aria-label={t('widgets.calculator.scientific')} onKeyDown={onKeyDown} onKeyUp={() => setDown(null)} onFocus={() => setFocused(true)} onBlur={() => (setFocused(false), setDown(null))}>
      <p className="cw-spoken" aria-live="polite">
        {calculator.text}
      </p>
      <div className="cw-side">
        <div className="cw-bar">
          <select value={model} aria-label={t('widgets.calculator.model')} title={t('widgets.calculator.modelNote')} onChange={(event) => store.change((machine) => machine.setModel(event.target.value))}>
            {Object.entries(MODELS).map(([key, { name }]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
          {fit === 'wide' ? (
            count > 0 && (
              <button type="button" onClick={() => store.change((machine) => machine.forget())}>
                {t('widgets.calculator.historyClear')}
              </button>
            )
          ) : (
            <button type="button" aria-expanded={past} className={past ? 'is-active' : ''} onClick={() => setPast(!past)}>
              <span className="material-symbols-outlined" aria-hidden="true">
                history
              </span>
              {t('widgets.calculator.history')}
              {count > 0 && <span className="cw-count">{count}</span>}
            </button>
          )}
        </div>
        {fit !== 'body' && display('cw-big')}
        {fit === 'small' && onOpen && (
          <button type="button" className="dash-button dash-button--quiet dash-button--small" onClick={onOpen}>
            <span className="material-symbols-outlined" aria-hidden="true">
              dialpad
            </span>
            {t('widgets.calculator.allKeys')}
          </button>
        )}
        {(fit === 'wide' || past) && <History store={store} version={version} onPick={() => setPast(false)} />}
      </div>
      {fit !== 'small' && (
        <div className="cw-body">
          {body}
          {display('cw-glass', glassOf(model))}
        </div>
      )}
    </div>
  )
}
