import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { analyze } from '../../lib/dashMath.js'
import { Loading } from './kit.jsx'
import { SYMBOL_TABS, findSymbols } from './mathSymbols.js'
import { useMathLanguage } from './useMathLanguage.js'

/* The full catalog (symbolCatalog.js): loaded the first time a symbol browser opens. */
let catalogModule = null
export const loadCatalog = () => import('./symbolCatalog.js').then((module) => (catalogModule = module))

const RECENT_KEY = 'homesite:calc-symbols'
const readRecent = () => {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY))
    return Array.isArray(list) ? list.filter((id) => typeof id === 'string').slice(0, 24) : []
  } catch {
    return []
  }
}

/* Results drawn at once; more as the list is scrolled. */
const STEP = 400

/* Does the calculator read it (between, before or after numbers, or as a name), or is it only for writing? */
function calculates(symbol, style) {
  if (!symbol.names || symbol.group === 'units') return true
  const text = symbol[style]
  const tries = text.includes('§') ? [text.replace('§', '2').replaceAll('{}', '{2}')] : [`2${text}3`, `4${text}`, `${text}4`, `${text} = 5`]
  return tries.some((attempt) => {
    try {
      return Boolean(analyze(attempt, { assign: true }))
    } catch {
      return false
    }
  })
}

/*
 * The symbol browser: a search, or a tab (the last used ones, or groups with
 * their common symbols, the rare ones after a click), and what's pointed at: its name, what it types, whether it calculates.
 * `onClose` left out: it is always there (the calculator opened big), and
 * doesn't take the cursor.
 */
export default function SymbolPanel({ style, onPick, onClose }) {
  const { t } = useTranslation('dash')
  const { wordsOf, unitWordsOf } = useMathLanguage()
  const [query, setQuery] = useState('')
  const [catalog, setCatalog] = useState(catalogModule)
  const [recent, setRecent] = useState(readRecent)
  const [tab, setTab] = useState(() => (readRecent().length >= 8 ? 'recent' : 'basics'))
  const [opened, setOpened] = useState([])
  const [hint, setHint] = useState(null)
  const [limit, setLimit] = useState(STEP)
  const searchRef = useRef(null)
  const listRef = useRef(null)
  useEffect(() => {
    if (!catalog) loadCatalog().then(setCatalog)
  }, [catalog])
  const closable = Boolean(onClose)
  useEffect(() => {
    if (closable) searchRef.current?.focus({ preventScroll: true })
  }, [closable])
  const all = useMemo(() => {
    const basics = findSymbols(query, wordsOf).map((symbol) => ({ ...symbol, title: wordsOf(symbol.id).split(',').slice(0, 3).join(',') }))
    // The building blocks win: the catalog's copies of them aren't shown twice.
    const taken = new Set(basics.map((symbol) => symbol[style]))
    const rest = catalog ? catalog.searchCatalog(query, [...catalog.unitSymbols(unitWordsOf), ...catalog.SYMBOL_CATALOG]) : []
    return [...basics, ...rest.filter((symbol) => !taken.has(symbol[style])).map((symbol) => ({ ...symbol, title: symbol.names.split(',').slice(0, 2).join(',') }))]
  }, [query, style, catalog, wordsOf, unitWordsOf])
  const searching = Boolean(query.trim())
  const flat = searching ? all : tab === 'recent' ? recent.map((id) => all.find((symbol) => symbol.id === id)).filter(Boolean) : null
  // [heading, symbols]: a tab's groups; units by what they measure.
  const sections = useMemo(() => {
    const map = new Map()
    for (const group of SYMBOL_TABS[tab] ?? [])
      for (const symbol of all) {
        if (symbol.group !== group) continue
        const key = symbol.dimension ? `dimensions.${symbol.dimension}` : `widgets.calculator.groups.${group}`
        if (!map.has(key)) map.set(key, [])
        map.get(key).push(symbol)
      }
    return [...map]
  }, [all, tab])
  const tabs = [...(recent.length ? ['recent'] : []), ...Object.keys(SYMBOL_TABS)]
  const show = (change) => {
    change()
    setLimit(STEP)
    if (listRef.current) listRef.current.scrollTop = 0
  }
  const pick = (symbol) => {
    const next = [symbol.id, ...recent.filter((id) => id !== symbol.id)].slice(0, 24)
    // While the last used ones are shown they stay where they are.
    if (searching || tab !== 'recent') setRecent(next)
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next))
    } catch {
      // storage blocked: this visit only
    }
    onPick(symbol)
  }
  const key = (symbol) => (
    <button key={symbol.id} type="button" className={`dash-w-calc__key${symbol.show.length > 4 ? ' is-long' : ''}${symbol.show.length > 9 ? ' is-longer' : ''}`} onMouseDown={(event) => event.preventDefault()} onClick={() => pick(symbol)} onPointerEnter={() => setHint(symbol)} onFocus={() => setHint(symbol)} aria-label={symbol.title}>
      {symbol.show}
    </button>
  )
  return (
    <div className="dash-w-calc__symbols" role="dialog" aria-label={t('widgets.calculator.symbols')}>
      <div className="dash-w-calc__symbols-head">
        <span className="material-symbols-outlined" aria-hidden="true">
          search
        </span>
        <input
          ref={searchRef}
          value={query}
          onChange={(event) => show(() => setQuery(event.target.value))}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && (onClose || query)) {
              event.preventDefault()
              event.stopPropagation()
              if (query) show(() => setQuery(''))
              else onClose()
            } else if (event.key === 'Enter' && searching && flat[0]) {
              event.preventDefault()
              pick(flat[0])
            }
          }}
          placeholder={t('widgets.calculator.symbolSearch')}
          aria-label={t('widgets.calculator.symbolSearch')}
          spellCheck={false}
        />
        {onClose && (
          <button type="button" className="dash-tool" onClick={onClose} aria-label={t('settings.close')}>
            <span className="material-symbols-outlined" aria-hidden="true">
              close
            </span>
          </button>
        )}
      </div>
      {!searching && (
        <div className="dash-w-calc__groups" role="group" aria-label={t('widgets.calculator.symbolGroups')}>
          {tabs.map((id) => (
            <button key={id} type="button" className={tab === id ? 'is-active' : ''} aria-pressed={tab === id} onMouseDown={(event) => event.preventDefault()} onClick={() => show(() => setTab(id))}>
              {t(`widgets.calculator.symbolTabs.${id}`)}
            </button>
          ))}
        </div>
      )}
      {!catalog && !flat?.length && !sections.length ? (
        <Loading lines={2} />
      ) : flat && !flat.length ? (
        <p className="dash-muted">{t('widgets.calculator.noSymbols')}</p>
      ) : (
        <div
          ref={listRef}
          className="dash-w-calc__symbol-list"
          onScroll={({ currentTarget: list }) => {
            if (limit < flat?.length && list.scrollTop + list.clientHeight > list.scrollHeight - 300) setLimit(limit + STEP)
          }}
        >
          {flat ? (
            <div className="dash-w-calc__symbol-grid">{flat.slice(0, limit).map(key)}</div>
          ) : (
            sections.map(([heading, symbols]) => {
              const common = symbols.filter((symbol) => symbol.common ?? true)
              const open = opened.includes(heading)
              return (
                <section key={heading} className="dash-w-calc__symbol-section">
                  <h4>{t(heading, heading.startsWith('dimensions.') ? { ns: 'calc' } : {})}</h4>
                  <div className="dash-w-calc__symbol-grid">
                    {(open ? [...common, ...symbols.filter((symbol) => symbol.common === false)] : common).map(key)}
                    {symbols.length > common.length && (
                      <button type="button" className="dash-w-calc__symbol-more" aria-expanded={open} onMouseDown={(event) => event.preventDefault()} onClick={() => setOpened(open ? opened.filter((id) => id !== heading) : [...opened, heading])}>
                        {open ? t('widgets.calculator.symbolFewer') : t('widgets.calculator.symbolMore', { n: symbols.length - common.length })}
                      </button>
                    )}
                  </div>
                </section>
              )
            })
          )}
        </div>
      )}
      <p className="dash-w-calc__symbol-hint" aria-hidden="true">
        {hint ? (
          <>
            {hint.title} <code>{String(hint[style]).replaceAll('§', '…')}</code> · {t(calculates(hint, style) ? 'widgets.calculator.symbolCounts' : 'widgets.calculator.symbolWrites')}
          </>
        ) : (
          t('widgets.calculator.symbolHint')
        )}
      </p>
    </div>
  )
}
