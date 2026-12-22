import { useLayoutEffect, useRef } from 'react'

import { rollDuration, rollStep } from '../lib/rolling.js'

/*
 * Text whose digits roll like an odometer when they change (clocks, prices,
 * the lobby cat's counters). A digit is always the plain current one; when it
 * changes, the old one slides out while the new one slides in (`data-old`,
 * drawn by main.css). Everything else stays still, and screen readers get the
 * plain text.
 */

/* Numbers that change in the background, or right as the page comes back, jump straight to their value. */
let pageShownAt = 0
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') pageShownAt = performance.now()
  })
}

export const motionOff = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('motion-reduce')

/* `changed`: when the whole text last changed, so all digits of one change roll together (8489 → 8490 never shows 8480). */
function RollDigit({ digit, step, changed }) {
  const ref = useRef(null)
  const last = useRef({ digit, roll: null })
  useLayoutEffect(() => {
    const before = last.current
    if (before.digit === digit) return
    const now = performance.now()
    before.roll?.cancel()
    last.current = { digit, roll: null }
    const duration = document.hidden || now - pageShownAt < 400 || motionOff() ? 0 : rollDuration(now - changed.current)
    if (duration < 50) return
    const element = ref.current
    element.dataset.old = before.digit
    element.dataset.step = step
    const roll = element.animate([{ transform: `translateY(${step * 100}%)` }, { transform: 'none' }], { duration, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })
    roll.onfinish = () => delete element.dataset.old
    last.current.roll = roll
  }, [digit, step, changed])
  return (
    <span className="roll__digit">
      <span ref={ref}>{digit}</span>
    </span>
  )
}

export default function RollingText({ text, className = '' }) {
  const value = String(text ?? '')
  const before = useRef(value)
  const changed = useRef(0)
  const step = rollStep(before.current, value)
  // After the digits' own effects, which still need the time of the change before.
  useLayoutEffect(() => {
    if (before.current === value) return
    before.current = value
    changed.current = performance.now()
  }, [value])
  const characters = [...value]
  return (
    <span className={`roll ${className}`.trim()} aria-label={value} role="text">
      <span aria-hidden="true">
        {characters.map((character, index) => {
          // Keyed from the right, so the ones stay the ones when a digit is added in front.
          const key = characters.length - index
          return /[0-9]/.test(character) ? <RollDigit key={`d${key}`} digit={character} step={step} changed={changed} /> : <span key={`s${key}`}>{character}</span>
        })}
      </span>
    </span>
  )
}
