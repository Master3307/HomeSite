/*
 * Every button on the site gives way a little while it's pressed and snaps
 * back when it's let go (installed once in Root.jsx). It animates `scale`,
 * not `transform`, so it adds to whatever a button's own styles do; styles
 * don't need a shrinking `:active` of their own.
 */

import { isCalm } from './catMoves.js'

export const BUTTONS = 'button, summary, [role="button"], input:is([type="submit"], [type="button"], [type="reset"]), a[class*="button"], a.site-logo'
const DOWN_MS = 90
const BACK_MS = 260
/* A finger may be about to scroll: a moment to find out. */
const TOUCH_WAIT_MS = 60

/** How small a button of this size gets: a few pixels for all of them, so that big ones don't lurch and small ones still show it. */
export const pressedScale = (width, height) => 1 - Math.min(0.07, 7 / Math.max(width, height, 1))

export function installPressFeel() {
  const onDown = (event) => {
    if (event.button !== 0 || !event.isPrimary) return
    const button = event.target.closest?.(BUTTONS)
    // The cat has its own way of being touched.
    if (!(button instanceof HTMLElement) || button.matches(':disabled, [aria-disabled="true"], .cat-hitbox') || isCalm()) return
    const scale = pressedScale(button.offsetWidth, button.offsetHeight)
    const press = button.animate({ scale: ['1', `${scale}`] }, { duration: DOWN_MS, delay: event.pointerType === 'touch' ? TOUCH_WAIT_MS : 0, easing: 'ease-out', fill: 'forwards' })
    const letGo = (up) => {
      if (up.pointerId !== event.pointerId) return
      window.removeEventListener('pointerup', letGo, true)
      window.removeEventListener('pointercancel', letGo, true)
      // Scrolling after all, before it moved.
      if (up.type === 'pointercancel' && press.currentTime < TOUCH_WAIT_MS) return press.cancel()
      // A quick tap still goes all the way down first.
      press.finished.then(
        () => {
          button.animate({ scale: [`${scale}`, '1'] }, { duration: BACK_MS, easing: 'cubic-bezier(0.3, 1.9, 0.5, 1)' })
          press.cancel()
        },
        () => {},
      )
    }
    window.addEventListener('pointerup', letGo, true)
    window.addEventListener('pointercancel', letGo, true)
  }
  document.addEventListener('pointerdown', onDown, { capture: true, passive: true })
  return () => document.removeEventListener('pointerdown', onDown, { capture: true })
}
