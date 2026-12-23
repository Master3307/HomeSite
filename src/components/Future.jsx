import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router'

import { useAccountSettings } from '../lib/accountSettings.jsx'
import { edgesOf, findPerches } from '../lib/catPerch.js'
import { isCalm, isLight } from '../lib/catMoves.js'
import { isVisiting, onVisit } from '../lib/future.js'
import { measureSnow } from '../lib/snowPile.js'
import FutureRail from './FutureRail.jsx'

/*
 * What the futuristic look (lib/future.js) needs besides its styles: the dial
 * behind the page, the light at the pointer, and `data-future` on every card.
 * Cards are found by how they look, like the snow does it, so new pages need
 * nothing for it. The dial stands still until the page is scrolled or changes.
 */

/* Rings of the dial, from outside in: radius, how far one turns with the page, and its circles as [stroke width, dashes of 360]. */
const RINGS = [
  { radius: 590, turn: 1, lines: [[1], [9, '.22 2.78'], [20, '.35 29.65']] },
  { radius: 470, turn: -1.7, lines: [[1.5, '64 14 22 20'], [7, '3 87']], body: 5 },
  { radius: 350, turn: 2.6, lines: [[1], [12, '.4 9.6']], body: 3.5 },
  { radius: 215, turn: -4, lines: [[1, '1 3'], [3, '40 80']] },
]
const headingOf = (path) => [...path].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 90, 17) - 45
const ARRIVE_MS = 900

/* Shapes of their own: the cat and its things, the snow, the terminal's text, the map, the desk. */
const OWN_SHAPE = '.snow-pile, .future-sky, .future-hot, .cat-home, .cat-host, .lobby-cat-wrap, .xterm, .leaflet-container, .setup__stage, .discord-real, [data-own-shape]'

/*
 * `data-cut` for everything else with round corners (fields, tags, rows,
 * bubbles, menus), by its height: s | m | l, or `edges` if its corners differ
 * and only their shape changes. Circles stay circles.
 */
function cut(root) {
  const found = []
  for (const element of [root, ...root.querySelectorAll('*')]) {
    if (!(element instanceof HTMLElement) || element.dataset.cut !== undefined || element.localName === 'iframe') continue
    const style = getComputedStyle(element)
    const radius = Number.parseFloat(style.borderTopLeftRadius) || Number.parseFloat(style.borderBottomRightRadius) || 0
    if (radius < 4) continue
    const { offsetWidth: width, offsetHeight: height } = element
    const round = style.borderTopLeftRadius.endsWith('%') || radius >= Math.min(width, height) * 0.45
    if (!width || height < 12 || (element.localName === 'img' && height < 48) || (round && width < height * 1.3) || element.closest(OWN_SHAPE)) continue
    const same = [style.borderTopRightRadius, style.borderBottomLeftRadius, style.borderBottomRightRadius].every((other) => other === style.borderTopLeftRadius)
    found.push([element, !same ? 'edges' : height < 30 ? 's' : height < 90 ? 'm' : 'l'])
  }
  // All read before anything is written.
  for (const [element, size] of found) element.dataset.cut = size
}

export default function Future() {
  const { prefs } = useAccountSettings()
  const visiting = useSyncExternalStore(onVisit, isVisiting)
  if (!prefs.future.on && !visiting) return null
  return (
    <>
      {createPortal(<Sky />, document.body)}
      <FutureRail />
    </>
  )
}

function Sky() {
  const { pathname } = useLocation()
  const { motionLevel } = useAccountSettings()
  const dial = useRef(null)
  const light = useRef(null)
  const arrived = useRef(0)
  const before = useRef(null)

  useLayoutEffect(() => {
    arrived.current = performance.now()
  }, [pathname])

  // The dial: another heading on every page, and it turns as the page scrolls.
  useEffect(() => {
    const rings = [...dial.current.children]
    const heading = headingOf(pathname)
    const turn = (scrolled) => rings.forEach((ring, index) => (ring.style.rotate = `${(heading + scrolled / 24) * RINGS[index].turn}deg`))
    const from = (before.current ?? heading - 30) - heading
    before.current = heading
    turn(window.scrollY)
    if (isCalm()) return undefined
    // From the last heading to this one, added to what scrolling does (a transition would start anew with every pixel).
    rings.forEach((ring, index) => ring.animate({ rotate: [`${from * RINGS[index].turn}deg`, '0deg'] }, { duration: 1400, easing: 'cubic-bezier(.2,.8,.2,1)', composite: 'add' }))
    const onScroll = ({ target }) => {
      const view = target === document ? document.scrollingElement : target
      if (view.clientHeight > window.innerHeight / 2) turn(view.scrollTop)
    }
    document.addEventListener('scroll', onScroll, { capture: true, passive: true })
    return () => document.removeEventListener('scroll', onScroll, { capture: true })
  }, [pathname, motionLevel])

  // Every card gets its mark, in the same moment it appears.
  useLayoutEffect(() => {
    let [last, soon] = [0, 0]
    const mark = () => {
      soon = 0
      last = performance.now()
      // Both edges, so no mere lines, unless it's a link. Outer ones come first. The dash's examples and side panels are no place for the cat, but cards too.
      const found = findPerches()
      const boxes = found.filter(({ element, edge }, index) => element.localName === 'a' || (edge === 'bottom' && found[index - 1]?.element === element)).map(({ element }) => element)
      // `data-panes`: a card whose parts (`data-pane`, `aside`) are cards of their own instead.
      const cards = new Set([...document.querySelectorAll('.dash-widget, #root aside, [data-pane]'), ...boxes])
      let fresh = false
      let nth = 0
      for (const card of cards) {
        if (card.dataset.future !== undefined || card.dataset.panes !== undefined || card.localName === 'iframe' || (card.localName === 'aside' && card.dataset.pane === undefined && !edgesOf(getComputedStyle(card), { width: card.offsetWidth, height: card.offsetHeight }).length)) continue
        // One in another is only cut; a picture as its background stays.
        const inner = card.parentElement.closest('[data-future]')
        fresh = true
        card.dataset.future = inner ? 'inner' : getComputedStyle(card).backgroundImage.includes('url(') ? 'picture' : ''
        if (inner) continue
        const { top, bottom } = card.getBoundingClientRect()
        if (last - arrived.current > ARRIVE_MS || document.documentElement.classList.contains('future-arrives') || isLight() || bottom < 0 || top > window.innerHeight) continue
        card.animate(
          [
            { clipPath: 'inset(calc(50% - 1px) 0)', opacity: 0 },
            { clipPath: 'inset(calc(50% - 1px) 0)', opacity: 1, offset: 0.3, easing: 'cubic-bezier(.2,.8,.2,1)' },
            { clipPath: 'inset(-40px)', opacity: 1 },
          ],
          { duration: 480, delay: 45 * Math.min(nth++, 8), fill: 'backwards' },
        )
      }
      if (fresh) measureSnow()
    }
    mark()
    const observer = new MutationObserver((changes) => {
      if (soon || !changes.some(({ addedNodes }) => [...addedNodes].some((node) => node.nodeType === 1))) return
      if (performance.now() - last > 250) mark()
      else soon = setTimeout(mark, 250)
    })
    observer.observe(document.getElementById('root'), { childList: true, subtree: true })
    return () => {
      observer.disconnect()
      clearTimeout(soon)
      for (const card of document.querySelectorAll('[data-future]')) delete card.dataset.future
      measureSnow()
    }
  }, [])

  // Everything smaller, also in what opens over the page.
  useLayoutEffect(() => {
    cut(document.body)
    const observer = new MutationObserver((changes) => {
      for (const { addedNodes } of changes) for (const node of addedNodes) if (node.nodeType === 1 && node.isConnected && node instanceof HTMLElement) cut(node)
    })
    observer.observe(document.body, { childList: true, subtree: true })
    return () => {
      observer.disconnect()
      for (const element of document.querySelectorAll('[data-cut]')) delete element.dataset.cut
    }
  }, [])

  // The light that goes along with the pointer: in the dots behind the page, and on the card under it.
  useEffect(() => {
    if (isLight() || !window.matchMedia('(hover: hover)').matches) return undefined
    let [frame, event, card] = [0, null, null]
    const place = () => {
      frame = 0
      const { clientX: x, clientY: y, target } = event
      light.current.style.translate = `${x}px ${y}px`
      light.current.firstChild.style.translate = `${-x}px ${-y}px`
      light.current.classList.add('is-on')
      const next = target.closest?.('[data-future=""]') ?? null
      if (next !== card) card?.style.removeProperty('--future-x')
      card = next
      if (!card) return
      const box = card.getBoundingClientRect()
      card.style.setProperty('--future-x', `${x - box.left}px`)
      card.style.setProperty('--future-y', `${y - box.top}px`)
    }
    const onMove = (moved) => {
      event = moved
      frame ||= requestAnimationFrame(place)
    }
    document.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      document.removeEventListener('pointermove', onMove)
      cancelAnimationFrame(frame)
      card?.style.removeProperty('--future-x')
    }
  }, [motionLevel])

  return (
    <div className="future-sky" aria-hidden="true">
      <div ref={light} className="future-light">
        <i />
      </div>
      <div ref={dial} className="future-dial">
        {RINGS.map(({ radius, lines, body }) => {
          const half = radius + 12
          return (
            <svg key={radius} width={half * 2} height={half * 2} viewBox={`${-half} ${-half} ${half * 2} ${half * 2}`}>
              {lines.map(([width, dashes]) => (
                <circle key={width} r={radius} pathLength="360" fill="none" stroke="currentColor" strokeWidth={width} strokeDasharray={dashes} />
              ))}
              {body && <circle className="future-dial__body" cx={-radius} r={body} />}
            </svg>
          )
        })}
      </div>
    </div>
  )
}
