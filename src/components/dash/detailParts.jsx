import { Fragment, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { integrationGet } from '../../lib/dashIntegrations.js'
import { CollectedState, useCollected, useWidgetIntegrations } from './widgetsIntegrations.jsx'

/*
 * What every details screen (WidgetDetails.jsx, WeatherPanel.jsx) is built
 * from, so they look alike: a hero with the one thing that matters, facts,
 * titled sections, rows, tabs, and list + reader side by side. Styles are
 * the .dash-dt block in dash.css.
 */

export const Icon = ({ name, className = '' }) => (
  <span className={`material-symbols-outlined ${className}`.trim()} aria-hidden="true">
    {name}
  </span>
)

/** The top of a screen: a picture or icon, the big value, what it means, and something on the right. */
export function Hero({ icon, lead = null, value, unit = '', text, title, side, tone = '' }) {
  return (
    <header className={`dash-dt__hero${tone ? ` is-${tone}` : ''}`}>
      {lead ?? (icon && <Icon name={icon} className="dash-dt__icon" />)}
      <div className="dash-dt__now">
        <strong>
          {value}
          {unit && <small>{unit}</small>}
        </strong>
        {text && <span>{text}</span>}
      </div>
      {(title || side) && (
        <div className="dash-dt__place">
          {title && <strong>{title}</strong>}
          {side && <span>{side}</span>}
        </div>
      )}
    </header>
  )
}

/** Small labelled values: [[icon, label, value]] (empty ones are left out). */
export function Facts({ items }) {
  const shown = items.filter((item) => item && item[2] !== undefined && item[2] !== null && item[2] !== '')
  if (!shown.length) return null
  return (
    <dl className="dash-dt__facts">
      {shown.map(([icon, label, value]) => (
        <div key={label}>
          <dt>
            <Icon name={icon} />
            {label}
          </dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Section({ title, end = null, children, className = '' }) {
  return (
    <section className={`dash-dt__section ${className}`.trim()}>
      {(title || end) && (
        <div className="dash-dt__section-head">
          {title && <h3>{title}</h3>}
          {end}
        </div>
      )}
      {children}
    </section>
  )
}

/** A switch between views: [[id, label]]. */
export function Tabs({ value, onChange, items, label }) {
  return (
    <div className="dash-segment dash-segment--small dash-dt__tabs" role="group" aria-label={label}>
      {items.map(([id, text]) => (
        <button key={id} type="button" className={value === id ? 'is-active' : ''} aria-pressed={value === id} onClick={() => onChange(id)}>
          {text}
        </button>
      ))}
    </div>
  )
}

/* Copies, and says so for a moment. */
export function CopyButton({ text, children }) {
  const { t } = useTranslation('dash')
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return undefined
    const timer = setTimeout(() => setDone(false), 1500)
    return () => clearTimeout(timer)
  }, [done])
  return (
    <button type="button" className="dash-button dash-button--quiet dash-button--small" onClick={() => navigator.clipboard?.writeText(text).then(() => setDone(true), () => {})}>
      <Icon name={done ? 'check' : 'content_copy'} />
      {done ? t('detail.copied') : (children ?? t('detail.copy'))}
    </button>
  )
}

export function Filter({ value, onChange }) {
  const { t } = useTranslation('dash')
  return (
    <label className="dash-dt__filter">
      <Icon name="search" />
      <input type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={t('detail.filter')} aria-label={t('detail.filter')} />
    </label>
  )
}
export const matches = (words, ...texts) => {
  const all = texts.filter(Boolean).join(' ').toLowerCase()
  return words
    .toLowerCase()
    .split(/\s+/)
    .every((word) => all.includes(word))
}

/** A list. Each: { key, lead, title, text, meta, end, href | to | onClick, active, dim }. */
export function Rows({ items, className = '', ordered = false }) {
  const List = ordered ? 'ol' : 'ul'
  return (
    <List className={`dash-dt__rows ${className}`.trim()}>
      {items.map((row) => {
        const content = (
          <>
            {row.lead && <span className="dash-dt__lead">{row.lead}</span>}
            <span className="dash-dt__text">
              <strong>{row.title}</strong>
              {row.text && <span>{row.text}</span>}
              {row.meta && <small>{row.meta}</small>}
            </span>
            {row.end !== undefined && row.end !== null && <span className="dash-dt__end">{row.end}</span>}
          </>
        )
        const props = { className: `dash-dt__row${row.active ? ' is-active' : ''}${row.dim ? ' is-dim' : ''}` }
        return (
          <li key={row.key}>
            {row.onClick ? (
              <button type="button" {...props} aria-current={row.active || undefined} onClick={row.onClick}>
                {content}
              </button>
            ) : row.href ? (
              <a {...props} href={row.href} target="_blank" rel="noopener noreferrer">
                {content}
              </a>
            ) : row.to ? (
              <Link {...props} to={row.to}>
                {content}
              </Link>
            ) : (
              <div {...props}>{content}</div>
            )}
          </li>
        )
      })}
    </List>
  )
}

/** A list with what's picked next to it; on phones one at a time, with a way back. */
export function Split({ list, children, open, onBack }) {
  const { t } = useTranslation('dash')
  return (
    <div className={`dash-dt-split${open ? ' is-open' : ''}`}>
      <div className="dash-dt-split__list">{list}</div>
      <div className="dash-dt-split__pane">
        <button type="button" className="dash-button dash-button--quiet dash-button--small dash-dt-split__back" onClick={onBack}>
          <Icon name="arrow_back" />
          {t('detail.back')}
        </button>
        {children}
      </div>
    </div>
  )
}

export function OpenLink({ href, children, icon = 'open_in_new', quiet = false }) {
  if (!/^https?:\/\//i.test(href ?? '')) return null
  return (
    <a className={`dash-button dash-button--small${quiet ? ' dash-button--quiet' : ''}`} href={href} target="_blank" rel="noopener noreferrer">
      <Icon name={icon} />
      {children}
    </a>
  )
}

/** A 0-100 bar with its label and value. */
export function Bar({ label, value, end, tone = '' }) {
  const percent = Math.max(0, Math.min(100, Number(value) || 0))
  return (
    <div className={`dash-dt__bar${tone ? ` is-${tone}` : ''}`}>
      {(label || end) && (
        <p>
          <span>{label}</span>
          <strong>{end}</strong>
        </p>
      )}
      <span className="dash-dt__track" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)} aria-label={typeof label === 'string' ? label : undefined}>
        <span style={{ width: `${percent}%` }} />
      </span>
    </div>
  )
}

/** Up / slow / down over time, oldest first: [{ tone: 'up' | 'slow' | 'down', title }]. */
export const History = ({ items }) => (
  <span className="dash-dt__history" aria-hidden="true">
    {items.map((item, index) => (
      <i key={index} className={`is-${item.tone}`} title={item.title} />
    ))}
  </span>
)

/* ---------- someone else's HTML, safely ---------- */

const TAGS = { P: 'p', DIV: 'p', I: 'em', EM: 'em', B: 'strong', STRONG: 'strong', CODE: 'code', PRE: 'pre', UL: 'ul', OL: 'ol', LI: 'li', BLOCKQUOTE: 'blockquote', H1: 'h4', H2: 'h4', H3: 'h5', H4: 'h5', H5: 'h5', H6: 'h5', FIGURE: 'figure', FIGCAPTION: 'figcaption' }
const DROPPED = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'SVG', 'NOSCRIPT', 'TEMPLATE', 'HEAD'])
const BLOCKS = 'p,div,ul,ol,pre,blockquote,h1,h2,h3,h4,h5,h6,figure,table'

/**
 * HTML of a feed or a comment as React elements: only known tags, only
 * http(s) links and pictures, no attributes taken over. Nothing is ever put
 * into the page as HTML.
 */
export function SafeHtml({ html, base = '' }) {
  const content = useMemo(() => {
    const doc = new DOMParser().parseFromString(`<body>${html ?? ''}`, 'text/html')
    const address = (value) => {
      try {
        const url = new URL(value, base || undefined)
        return /^https?:$/.test(url.protocol) ? url.href : null
      } catch {
        return null
      }
    }
    let count = 0
    const walk = (node, depth) =>
      [...node.childNodes].map((child, key) => {
        if (child.nodeType === 3) return child.data
        if (child.nodeType !== 1 || DROPPED.has(child.tagName) || depth > 30 || ++count > 3000) return null
        if (child.tagName === 'BR') return <br key={key} />
        if (child.tagName === 'IMG') {
          const src = address(child.getAttribute('src') ?? '')
          // Tracking pixels aren't pictures.
          return src && Number(child.getAttribute('width') ?? 99) > 2 ? <img key={key} src={src} alt={child.getAttribute('alt') ?? ''} loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : null
        }
        const inside = walk(child, depth + 1)
        if (child.tagName === 'A') {
          const href = address(child.getAttribute('href') ?? '')
          return href ? (
            <a key={key} href={href} target="_blank" rel="noopener noreferrer nofollow">
              {inside}
            </a>
          ) : (
            <Fragment key={key}>{inside}</Fragment>
          )
        }
        // A <div> or <p> around other blocks is only a wrapper (a <p> can't hold them).
        const Tag = /^(P|DIV)$/.test(child.tagName) && child.querySelector(BLOCKS) ? Fragment : (TAGS[child.tagName] ?? Fragment)
        return <Tag key={key}>{inside}</Tag>
      })
    return walk(doc.body, 0)
  }, [html, base])
  return <div className="dash-md dash-dt__html">{content}</div>
}

/* ---------- integrations ---------- */

/** One action of all the widget's integrations, merged: `items` carry where they're from. */
export function useAll(widget, use, action, params = {}, refresh = 60) {
  const { picked, empty } = useWidgetIntegrations(widget, use, { multi: true })
  const rest = Object.values(params).join(':')
  const collected = useCollected(picked, { key: (item) => `int:${item.id}:${action}${rest ? `:${rest}` : ''}`, load: (item, signal) => integrationGet(item.id, action, params, signal), refresh })
  const items = collected.ready.flatMap(({ item, data }) => (Array.isArray(data) ? data : (data.items ?? data.monitors ?? [])).map((entry) => ({ ...entry, key: `${item.id}:${entry.id}`, item })))
  return { picked, empty, collected, items, many: picked.length > 1 }
}

/** The loading / failed / empty states around a screen fed by `useAll`. */
export function AllState({ all, children }) {
  if (all.empty) return all.empty
  return (
    <>
      {all.collected.collectors}
      <CollectedState collected={all.collected}>{children}</CollectedState>
    </>
  )
}
