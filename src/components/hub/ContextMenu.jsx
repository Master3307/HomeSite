import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { Icon } from './common'

/*
 * A small right-click menu (the console's tabs and terminals). Rendered in
 * place with position: fixed, so it keeps the hub's colours; it stays inside
 * the window, opens upwards near the bottom, and closes on a click outside,
 * Escape, scrolling, resizing or leaving the window. Arrow keys move through
 * the entries, Enter picks one.
 *
 * items: { label, icon, hint?, onSelect, disabled?, danger? } or '-' (a line); falsy entries are skipped.
 * With `items` an entry opens its own list in the same box (→ and ← work too).
 * With `checked` (`radio` for one of several) it's a switch: onSelect(on), and the menu stays open.
 * tone: 'dark' over the terminal (its colours instead of the page's).
 */
export default function ContextMenu({ x, y, items, label, onClose, tone }) {
  const ref = useRef(null)
  const left = useRef(null) // the entry a list was just closed from: focus goes back to it
  const [place, setPlace] = useState(null)
  const [path, setPath] = useState([]) // the entries opened, outermost first
  const [changed, setChanged] = useState({}) // switches used since it opened: `items` is a snapshot
  const level = path.map((entry) => entry.label).join('/')
  const shown = (path.at(-1)?.items ?? items).filter(Boolean)
  const isOn = (item, list = level) => changed[list]?.[item.label] ?? item.checked
  // An entry that opens choices shows the one picked.
  const hintOf = (item) => item.items?.find((entry) => entry?.radio && isOn(entry, [level, item.label].filter(Boolean).join('/')))?.label ?? item.hint

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const box = element.getBoundingClientRect()
    const from = Math.max(8, Math.min(x, window.innerWidth - box.width - 8))
    const top = y + box.height > window.innerHeight - 8 ? Math.max(8, y - box.height) : y
    setPlace({ left: from, top })
    const entries = element.querySelectorAll('.hub-menu__item:not(:disabled)')
    ;([...entries].find((entry) => entry.dataset.label === left.current) ?? entries[path.length ? 1 : 0] ?? entries[0])?.focus({ preventScroll: true })
    left.current = null
  }, [x, y, path])

  useEffect(() => {
    const away = (event) => {
      if (!ref.current?.contains(event.target)) onClose()
    }
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onClose()
      }
    }
    const onScroll = (event) => {
      if (!ref.current?.contains(event.target)) onClose()
    }
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', onKey, true)
    document.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onClose)
    window.addEventListener('blur', onClose)
    return () => {
      document.removeEventListener('pointerdown', away, true)
      document.removeEventListener('keydown', onKey, true)
      document.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onClose)
      window.removeEventListener('blur', onClose)
    }
  }, [onClose])

  const back = () => {
    left.current = path.at(-1).label
    setPath(path.slice(0, -1))
  }
  const choose = (item) => {
    if (item.items) return setPath([...path, item])
    if (item.checked === undefined) {
      onClose()
      return item.onSelect()
    }
    const on = item.radio ? true : !isOn(item)
    const others = item.radio ? Object.fromEntries(shown.filter((entry) => entry.radio).map((entry) => [entry.label, false])) : {}
    setChanged({ ...changed, [level]: { ...changed[level], ...others, [item.label]: on } })
    item.onSelect(on)
  }

  const onKeyDown = (event) => {
    const entries = [...ref.current.querySelectorAll('.hub-menu__item:not(:disabled)')]
    const index = entries.indexOf(document.activeElement)
    if (event.key === 'ArrowLeft' && path.length) {
      event.preventDefault()
      return back()
    }
    if (event.key === 'ArrowRight' && document.activeElement?.ariaHasPopup) {
      event.preventDefault()
      return document.activeElement.click()
    }
    const go = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: entries.length - 1 }[event.key]
    if (go === undefined || !entries.length) return
    event.preventDefault()
    entries[(go + entries.length) % entries.length].focus({ preventScroll: true })
  }

  return (
    <div
      ref={ref}
      className={`hub-menu${tone ? ` hub-menu--${tone}` : ''}`}
      role="menu"
      aria-label={label}
      style={place ? { left: place.left, top: place.top } : { left: x, top: y, visibility: 'hidden' }}
      onKeyDown={onKeyDown}
      onContextMenu={(event) => event.preventDefault()}
    >
      {path.length > 0 && (
        <>
          <button type="button" role="menuitem" className="hub-menu__item hub-menu__back" onClick={back}>
            <Icon name="chevron_left" />
            <span>{path.at(-1).label}</span>
          </button>
          <div className="hub-menu__line" role="separator" />
        </>
      )}
      {shown.map((item, index) =>
        item === '-' ? (
          <div key={`line-${index}`} className="hub-menu__line" role="separator" />
        ) : (
          <button
            key={`${level}/${item.label}`}
            type="button"
            role={item.checked === undefined ? 'menuitem' : item.radio ? 'menuitemradio' : 'menuitemcheckbox'}
            aria-checked={item.checked === undefined ? undefined : isOn(item)}
            aria-haspopup={item.items ? 'menu' : undefined}
            data-label={item.label}
            className={`hub-menu__item${item.danger ? ' is-danger' : ''}`}
            disabled={item.disabled}
            onClick={() => choose(item)}
          >
            <Icon name={item.checked === undefined ? item.icon : item.radio ? (isOn(item) ? 'radio_button_checked' : 'radio_button_unchecked') : isOn(item) ? 'check_box' : 'check_box_outline_blank'} />
            <span>{item.label}</span>
            {hintOf(item) && <kbd className={item.items ? 'is-value' : undefined}>{hintOf(item)}</kbd>}
            {item.items && <Icon name="chevron_right" />}
          </button>
        ),
      )}
    </div>
  )
}
