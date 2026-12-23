import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { colorFormats, hsvToRgb, namedColor, parseColor, rgbToHex, rgbToHsv } from '../lib/dashColor.js'
import { keepColor, recentColors } from '../lib/recentColors.js'
import ColorDrag from './ColorDrag.jsx'

const FORMATS = ['hex', 'rgb', 'hsl']
const FORMAT_KEY = 'homesite:color-format'
const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
const readHsv = (hex) => rgbToHsv(parseColor(hex) ?? { r: 0, g: 0, b: 0 })

function savedFormat() {
  try {
    const saved = localStorage.getItem(FORMAT_KEY)
    return FORMATS.includes(saved) ? saved : 'hex'
  } catch {
    return 'hex'
  }
}

/** The open colour picker of `input` (ColorPicker.jsx). Escape takes the colour before back, everything else keeps the new one. `onClose(true)`: by a press beside it. */
export default function ColorPanel({ input, onClose }) {
  const { t } = useTranslation('common')
  const box = useRef(null)
  const [before] = useState(() => input.value)
  // Not worked out from the field's value: grey and black have no hue of their own, the slider would jump.
  const [hsv, setHsv] = useState(() => readHsv(before))
  const [format, setFormat] = useState(savedFormat)
  const [typed, setTyped] = useState(null)
  const [recent] = useState(() => recentColors().filter((hex) => hex !== before).slice(0, 8))
  const waiting = useRef({ frame: 0, hex: null })

  // A dialog makes all outside it unusable, so the panel goes into it.
  const [place] = useState(() => input.closest('dialog, [popover]') ?? document.body)
  const rgb = hsvToRgb(hsv)
  const hex = rgbToHex(rgb)
  const text = colorFormats({ ...rgb, a: 1 }).find(({ id }) => id === format).text

  /* The field gets it once per picture: some colours redraw the whole site. */
  const send = () => {
    const { current } = waiting
    cancelAnimationFrame(current.frame)
    current.frame = 0
    if (current.hex === null || current.hex === input.value) return
    setValue.call(input, current.hex)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }
  const choose = (next) => {
    setHsv(next)
    waiting.current.hex = rgbToHex(hsvToRgb(next))
    waiting.current.frame ||= requestAnimationFrame(send)
  }
  const chooseText = (value) => {
    const color = parseColor(value, namedColor)
    if (color) choose(rgbToHsv(color))
    return Boolean(color)
  }

  useLayoutEffect(() => {
    const panel = box.current
    const follow = () => {
      if (!input.isConnected) return onClose()
      const field = input.getBoundingClientRect()
      const { offsetWidth: width, offsetHeight: height } = panel
      const [wide, high] = [document.documentElement.clientWidth, window.innerHeight]
      const below = field.bottom + 8
      const top = below + height + 8 <= high || field.top < height + 16 ? below : field.top - 8 - height
      panel.style.left = `${Math.max(8, Math.min(wide - width - 8, field.left - 12))}px`
      panel.style.top = `${Math.max(8, Math.min(high - height - 8, top))}px`
    }
    panel.showPopover()
    follow()
    panel.querySelector('.color-area').focus({ preventScroll: true })
    window.addEventListener('scroll', follow, { capture: true, passive: true })
    window.addEventListener('resize', follow)
    return () => {
      window.removeEventListener('scroll', follow, true)
      window.removeEventListener('resize', follow)
    }
    // Once per field: ColorPicker gives each its own panel.
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () => () => {
      send()
      if (input.value === before) return
      input.dispatchEvent(new Event('change', { bubbles: true }))
      keepColor(input.value)
    },
    [], // eslint-disable-line react-hooks/exhaustive-deps
  )

  const close = () => {
    onClose()
    input.focus({ preventScroll: true })
  }

  return createPortal(
    <div
      ref={box}
      popover="auto"
      className="color-panel"
      role="dialog"
      aria-label={t('color.label')}
      style={{ '--picked': hex, '--hue': `hsl(${hsv.h} 100% 50%)`, '--before': before }}
      onToggle={(event) => event.newState === 'closed' && onClose(true)}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' && event.key !== 'Enter') return
        if (event.key === 'Enter' && event.target.closest('button')) return
        event.preventDefault()
        event.stopPropagation()
        if (event.key === 'Escape') waiting.current.hex = before
        close()
      }}
    >
      <ColorDrag className="color-area" label={t('color.area')} x={hsv.s} y={1 - hsv.v} onMove={(s, y) => choose({ ...hsv, s, v: 1 - y })} />
      <div className="color-panel__row">
        <button type="button" className="color-panel__swatch" title={t('color.before')} aria-label={t('color.before')} onClick={() => choose(readHsv(before))} />
        <ColorDrag className="color-hue" label={t('color.hue')} x={hsv.h / 360} onMove={(x) => choose({ ...hsv, h: x * 360 })} />
        {'EyeDropper' in window && (
          <button
            type="button"
            className="color-panel__drop"
            title={t('color.eyedropper')}
            aria-label={t('color.eyedropper')}
            onClick={() =>
              new window.EyeDropper()
                .open()
                .then((picked) => chooseText(picked.sRGBHex))
                .catch(() => {})
            }
          >
            <span className="material-symbols-outlined" aria-hidden="true">
              colorize
            </span>
          </button>
        )}
      </div>
      <input
        className={`color-panel__text${typed !== null && !parseColor(typed, namedColor) ? ' is-invalid' : ''}`}
        value={typed ?? text}
        title={t('color.value')}
        aria-label={t('color.value')}
        spellCheck="false"
        autoComplete="off"
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          setTyped(event.target.value)
          chooseText(event.target.value)
        }}
        onBlur={() => setTyped(null)}
      />
      <div className="color-segment" role="group" aria-label={t('color.format')}>
        {FORMATS.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === format}
            onClick={() => {
              setFormat(id)
              try {
                localStorage.setItem(FORMAT_KEY, id)
              } catch {
                // this time only
              }
            }}
          >
            {id.toUpperCase()}
          </button>
        ))}
      </div>
      {recent.length > 0 && (
        <div className="color-panel__recent" role="group" aria-label={t('color.recent')}>
          {recent.map((value) => (
            <button key={value} type="button" style={{ '--swatch': value }} title={value} aria-label={value} onClick={() => choose(readHsv(value))} />
          ))}
        </div>
      )}
    </div>,
    place,
  )
}
