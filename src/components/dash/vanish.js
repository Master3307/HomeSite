import { stopCat } from '../../lib/catEntrance.js'
import { cloud, isCalm } from '../../lib/catMoves.js'
import { LEAVING } from '../../lib/catTrips.js'

/*
 * How a removed widget goes, a random way each time. `was` is its place on the
 * board (its own transform): everything happens on top of that.
 */
const IN = 'cubic-bezier(0.5, 0, 0.9, 0.5)'
const OUT = 'cubic-bezier(0.2, 0.7, 0.3, 1)'

const WAYS = {
  // Swells, and is a puff of cloud.
  pop(widget, was) {
    const layer = document.createElement('span')
    layer.setAttribute('aria-hidden', 'true')
    layer.style.cssText = `position:absolute;left:0;top:0;width:${widget.offsetWidth}px;height:${widget.offsetHeight}px;transform:${was};pointer-events:none;z-index:5;--lobby-cat-full:${widget.offsetHeight}px`
    widget.parentElement.append(layer)
    cloud(layer, 60, [0, 0], Math.min(widget.offsetWidth, widget.offsetHeight * 1.6, 340))
    setTimeout(() => layer.remove(), 1100)
    return [[{ transform: was, easing: OUT }, { transform: `${was} scale(1.05)`, offset: 0.55, easing: IN }, { transform: `${was} scale(0.3)`, opacity: 0 }], 340]
  },
  // Loses its hold on one corner, swings, and drops.
  fall: (widget, was) => [
    [
      { transform: was, transformOrigin: '0 0', easing: IN },
      { transform: `${was} rotate(9deg)`, transformOrigin: '0 0', offset: 0.34, easing: OUT },
      { transform: `${was} rotate(5deg)`, transformOrigin: '0 0', opacity: 1, offset: 0.5, easing: IN },
      { transform: `${was} translateY(260px) rotate(16deg)`, transformOrigin: '0 0', opacity: 0 },
    ],
    620,
  ],
  // Switched off like an old television: a line, a dot, gone.
  off: (widget, was) => [
    [
      { transform: was, filter: 'none', easing: IN },
      { transform: `${was} scale(1.02, 0.012)`, filter: 'brightness(2.6)', offset: 0.5, easing: OUT },
      { transform: `${was} scale(0.01, 0.012)`, filter: 'brightness(3)' },
    ],
    420,
  ],
  // Crumpled up and thrown away.
  crumple: (widget, was) => [
    [
      { transform: was, borderRadius: '14px', easing: OUT },
      { transform: `${was} scale(0.72, 0.8) rotate(-4deg)`, offset: 0.25, easing: OUT },
      { transform: `${was} scale(0.42, 0.36) rotate(5deg)`, borderRadius: '45%', offset: 0.5, easing: OUT },
      { transform: `${was} translateY(-46px) scale(0.24, 0.24) rotate(-70deg)`, borderRadius: '50%', opacity: 1, offset: 0.72, easing: IN },
      { transform: `${was} translateY(120px) scale(0.12) rotate(-250deg)`, borderRadius: '50%', opacity: 0 },
    ],
    680,
  ],
}

/**
 * Plays it on the `widget` element (`kind`: a certain way); resolves when it can really be taken out.
 * `home`: the lobby cat's home, which the board draws on top of its cell (that is only there while editing).
 */
export async function vanish(widget, kind = null, home = null) {
  const parts = [widget, home].filter(Boolean)
  if (!parts.length || isCalm()) return
  for (const part of parts) part.inert = true
  // The lobby cat at home there leaves first, then its home goes in a cloud.
  const cat = home?.querySelector('.cat-host .cat-entrance')
  if (cat) {
    const stage = home.querySelector('.cat-hitbox')
    // Its launch and balloon would be cut off at the widget's edges.
    await LEAVING.poof(cat, stage).finished.catch(() => {})
    if (!home.isConnected) return stopCat(cat, stage)
  }
  const ways = Object.keys(WAYS)
  const way = WAYS[kind ?? (home ? 'pop' : ways[Math.floor(Math.random() * ways.length)])]
  // Undone right away, the widget must look as before: the animation goes with the element.
  await Promise.all(
    parts.map((part) => {
      const [keyframes, duration] = way(part, getComputedStyle(part).transform.replace('none', ''))
      return part.animate(keyframes, { duration, fill: 'forwards' }).finished.catch(() => {})
    }),
  )
}
