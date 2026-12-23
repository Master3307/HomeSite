import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import { catchCat, stopCat, travel } from '../../lib/catEntrance.js'
import { isCalm } from '../../lib/catMoves.js'
import { findPerches, perchBox, perchKey, perchOf } from '../../lib/catPerch.js'
import { createShakeMeter } from '../../lib/catShake.js'
import { CAT_WIDTH, catAtHome, catState, catWhere, fromPlace, moveCat, nearHome, onCatLeaving, sendCatHome, setCatAvailable, setCatPage, snapToCard, toPlace, useCatPlace, widthInHome } from '../../lib/catPlace.js'
import { loadLobbyStyle } from '../../lib/bongo.js'
import { catNotice } from '../../lib/lobbyCat.js'
import CatLoading from './CatLoading.jsx'
import { useCallCat } from './useCallCat.js'

/*
 * The one lobby cat of the whole site (mounted once in Root.jsx). It is drawn
 * into an element of its own that moves between a page's CatHome and its spot
 * in the window, so its bubble, question and counts survive both. Called while
 * it's on the page already, it goes over there. Drag it
 * anywhere; arrow keys move it, Home sends it home. Its code only loads on
 * pages where it shows.
 */

const LobbyCatView = lazy(() => import('./LobbyCat.jsx').then((module) => ({ default: module.LobbyCatView })))
const TapCounter = lazy(() => import('./TapCounter.jsx'))
const CatMenu = lazy(() => import('./CatMenu.jsx'))
const DashMenu = lazy(() => import('../dash/menus.jsx').then((module) => ({ default: module.DashMenu })))

const DRAG_FROM = 6
const SHAKE_REMARK_MS = 2800 // between two complaints about the same shaking
const KEY_STEP = 0.03
/* Room for the counters under the cat (.cat-counters). */
const COUNTERS_PX = 26
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

const viewOf = () => ({ width: document.documentElement.clientWidth, height: window.innerHeight })
/* The whole cat with its bongos, which hang below the line it sits on, and its counters. */
function sizeOf(host) {
  const wrap = host.querySelector('.lobby-cat-wrap')
  const under = host.classList.contains('cat-host--counters') ? COUNTERS_PX : 0
  return wrap ? { width: wrap.offsetWidth, height: (parseFloat(wrap.style.getPropertyValue('--lobby-cat-full')) || wrap.offsetHeight) + under } : { width: 132, height: 96 }
}
function put(host, { left, top }) {
  host.style.transform = `translate(${left}px, ${top}px)`
  host.style.setProperty('--cat-x', `${left}px`)
}
/* Another size, applied at once and seen as growing or shrinking around `grip`. */
function resize(host, change, grip) {
  const wrap = host.querySelector('.lobby-cat-wrap')
  const before = wrap.offsetWidth
  flushSync(change)
  const from = before / wrap.offsetWidth
  if (from === 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  wrap.animate([{ transform: `scale(${from})` }, { transform: 'none' }], { duration: 180, easing: 'ease-out' })
  wrap.style.transformOrigin = `${grip.x * 100}% ${grip.y * 100}%`
}
const partsOf = (host) => [host.querySelector('.cat-entrance'), host.querySelector('.cat-hitbox')]
function attach(host, parent, away) {
  host.className = `cat-host${away ? ' cat-host--away' : ''}`
  if (!away) {
    host.style.transform = ''
    host.style.removeProperty('--cat-x')
  }
  if (host.parentNode === parent) return
  // moveBefore keeps animations and the focus where browsers have it.
  if (parent.moveBefore && host.isConnected) parent.moveBefore(host, null)
  else parent.append(host)
}

/* On its card in the page's own coordinates, so it scrolls along. */
function putOnCard(host, card, x) {
  const box = perchBox(card)
  const page = document.body.getBoundingClientRect()
  const wrap = host.querySelector('.lobby-cat-wrap')
  const [width, height] = wrap ? [wrap.offsetWidth, wrap.offsetHeight] : [132, 62]
  const left = Math.min(page.width - width, Math.max(0, box.left - page.left + box.width * x - width / 2))
  put(host, { left: Math.round(left), top: Math.round(box.top - page.top - height) })
}

/* Where the cat would sit at this page's home: on its bottom edge (on the cushion, if it has one), in the middle. */
function homeSpot(home, width, line) {
  if (!home?.element.isConnected) return null
  const parent = home.element.parentElement
  const box = parent.getBoundingClientRect()
  const lift = parseFloat(getComputedStyle(parent).paddingBottom) || 0
  return { left: (box.left + box.right - width) / 2, top: box.bottom - lift - line }
}

/* The side with room for the speech bubble. */
function bubbleFor(place, width, view) {
  const { left, top } = fromPlace(place, { width, height: 96 }, view)
  const right = view.width - left - width
  if (Math.max(left, right) < 202 && top > 150) return 'above'
  return right > left ? 'right' : 'left'
}

/* The rooms of its home, and what happens in them: for a remark now and then (lobbyCatBrain/modules.js "site"). */
const PAGES = [
  [/^\/(home|heim)?$/, 'home'],
  [/^\/about/, 'about'],
  [/^\/dash/, 'dash'],
  [/^\/maps/, 'maps'],
  [/^\/card/, 'card'],
  [/^\/search/, 'search'],
  [/^\/activity/, 'activity'],
  [/^\/hub/, 'hub'],
  [/^\/cult\/?$/, 'cult'],
  [/^\/cult\/members/, 'members'],
  [/^\/cult\/birthdays/, 'birthdays'],
  [/^\/cult\/stats/, 'stats'],
  [/^\/cult\/notifications/, 'notifications'],
  [/^\/cult\/moderation/, 'moderation'],
  [/^(\/cult)?\/privacy/, 'privacy'],
  [/^(\/cult)?\/settings/, 'settings'],
  [/^\/cult\/(user|profile|@)/, 'profile'],
]
const TYPING_KEYS = 80
const TYPING_MS = 20_000
/* This many pages within WANDER_MS: it can hardly keep up. */
const WANDER_PAGES = 6
const WANDER_MS = 45_000

function useSiteNotices(pathname) {
  const trail = useRef([])
  useEffect(() => {
    const now = Date.now()
    trail.current = [...trail.current.filter((time) => now - time < WANDER_MS), now]
    const wandering = trail.current.length >= WANDER_PAGES
    if (wandering) trail.current = []
    const what = wandering ? 'wander' : PAGES.find(([pattern]) => pattern.test(pathname))?.[1]
    // The cat (and its voice) may still be loading right after a page change.
    const timer = what && setTimeout(() => catNotice('site', { what, room: !wandering }), 4000)
    return () => clearTimeout(timer)
  }, [pathname])
  useEffect(() => {
    let keys = []
    const onKey = (event) => {
      if (event.repeat) return
      keys = [...keys.filter((time) => event.timeStamp - time < TYPING_MS), event.timeStamp]
      if (keys.length < TYPING_KEYS) return
      keys = []
      catNotice('site', { what: 'typing' })
    }
    const onCopy = () => catNotice('site', { what: 'copy' })
    const theme = new MutationObserver(() => catNotice('site', { what: 'theme' }))
    theme.observe(document.documentElement, { attributeFilter: ['data-theme'] })
    window.addEventListener('keydown', onKey, true)
    document.addEventListener('copy', onCopy)
    return () => {
      theme.disconnect()
      window.removeEventListener('keydown', onKey, true)
      document.removeEventListener('copy', onCopy)
    }
  }, [])
}

function Cat({ state, atHome }) {
  const { t } = useTranslation('lobby-cat')
  const { pathname } = useLocation()
  const [host] = useState(() => document.createElement('div'))
  const [view, setView] = useState(viewOf)
  const dragging = useRef(false)
  // Shaken while it's held: where that is, for its speech bubble's side.
  const [shakenAt, setShakenAt] = useState(null)
  const shaken = useRef(false)
  // While it's held: over its home (its size there), or out (its own size); null: not held.
  const [heldHome, setHeldHome] = useState(null)
  const latest = useRef(state)
  const { roam, counters: wanted = 'off', countersHover = true, ...options } = state.own
  // /cult counts its taps itself, right next to it.
  const counters = atHome && state.home.always ? 'off' : wanted
  const name = options.name || t('ui.name')
  const sendLabel = t('ui.sendHome', { name })
  useSiteNotices(pathname)

  // Called to a page that isn't its own: a word once it's there. On a dash without its widget it would like to move in.
  const visiting = Boolean(state.visit)
  useEffect(() => {
    if (!visiting) return undefined
    const timer = setInterval(() => {
      const [cat] = partsOf(host)
      if (!cat?.querySelector('img') || cat.hasAttribute('data-moving') || cat.style.opacity === '0') return
      clearInterval(timer)
      catNotice('called', { addWidget: catState().dash?.add })
    }, 400)
    return () => clearInterval(timer)
  }, [host, visiting])

  // Going home on its own: the way there, and the spot it had before.
  const onItsWay = useRef(null)
  // Puts everything back that was set up for the way.
  const endTrip = useRef(null)
  // Off to a home on another page (true), or already gone there ('gone').
  const leaving = useRef(false)
  // Where it's going: 'home', or the place it was called to.
  const heading = useRef(null)
  const spotBefore = useRef(state.place)
  const callsBefore = useRef(state.calls)
  const homeBefore = useRef(atHome)
  const droppedAtHome = useRef(false)
  // Dragged, sent or called home, given a name: it has something to say about that.
  const known = useRef({ place: state.place, name: options.name })
  useEffect(() => {
    const before = known.current
    known.current = { place: state.place, name: options.name }
    if ((before.name ?? '') !== (options.name ?? '')) catNotice('renamed', { own: Boolean(options.name) })
    // After a good shake it's dizzy, not house-hunting.
    else if (before.place !== state.place && !shaken.current) {
      const say = () => catNotice('moved', { where: catWhere() })
      if (onItsWay.current) onItsWay.current.then((there) => there && say())
      else say()
    }
    shaken.current = false
  }, [state.place, options.name])

  // The speech bubble stays on its side of the cat until that's home.
  const [heldSide, setHeldSide] = useState(null)
  const bubble = heldSide ?? (options.bubble === 'off' || (atHome && !shakenAt) ? options.bubble : bubbleFor(shakenAt ?? state.place, options.width ?? CAT_WIDTH, view))
  const sideBefore = useRef(bubble)

  useLayoutEffect(() => {
    latest.current = state
    if (dragging.current) return
    const called = atHome && spotBefore.current && !state.place && !droppedAtHome.current
    const summoned = !atHome && state.calls !== callsBefore.current
    const wasHome = homeBefore.current
    spotBefore.current = state.place
    callsBefore.current = state.calls
    homeBefore.current = atHome
    droppedAtHome.current = false
    const [cat, stage] = partsOf(host)
    if (onItsWay.current && heading.current === (atHome ? 'home' : state.place)) return
    const gone = leaving.current === 'gone'
    // Where it's seen right now, also in the middle of another way.
    const seenAt = cat && (cat.hasAttribute('data-moving') ? cat : host.querySelector('.lobby-cat-wrap')).getBoundingClientRect()
    if (onItsWay.current || gone) {
      leaving.current = false
      stopCat(cat, stage)
      endTrip.current?.()
    }
    const canTravel = !gone && cat && !isCalm() && cat.style.opacity !== '0'
    if (canTravel && (summoned || (called && host.classList.contains('cat-host--away')))) {
      // Stays in the window's own layer until it's there: its home may be cut off at the edges of a widget.
      const wrap = host.querySelector('.lobby-cat-wrap')
      if (summoned) {
        attach(host, document.body, true)
        host.classList.toggle('cat-host--counters', counters !== 'off')
      }
      const [width, height] = [wrap.offsetWidth, wrap.offsetHeight]
      const own = state.own.width ?? CAT_WIDTH
      // The size it had, compared to the one it gets.
      const scale = (wasHome && state.home ? widthInHome(own, state.home.room) : own) / width
      // Its home keeps its width until the cat is in it (as while dragging).
      const place = atHome ? latest.current.home.element : null
      if (place) place.style.minWidth = `${width}px`
      const spot = place ? homeSpot(state.home, width, height) : fromPlace(state.place, sizeOf(host), viewOf())
      setHeldSide(sideBefore.current)
      const seen = spot && spot.top > -height && spot.top < window.innerHeight - 20
      // Flying home it's part of the page, so it scrolls along with that; leaving, it stays where it's seen.
      host.classList.toggle('cat-host--card', Boolean(place && seen))
      host.classList.add('is-travelling')
      if (!seen) {
        // Leaves in the size it had here, not in the one for its home.
        put(host, { left: seenAt.left, top: seenAt.top })
        wrap.style.transformOrigin = '0 0'
        wrap.style.transform = `scale(${scale})`
      } else if (!place) put(host, spot)
      const from = seen && { x: (seenAt.left + seenAt.right) / 2 - spot.left - width / 2, y: seenAt.bottom - spot.top - height, scale }
      wrap.dataset.travel = from ? `${Math.min(1, scale)} 1` : `1 ${scale}`
      const way = travel(cat, stage, from)
      onItsWay.current = way
      heading.current = atHome ? 'home' : state.place
      // Its home may move meanwhile (widgets making room, another page): the flight goes along.
      const follow = () => {
        if (onItsWay.current !== way) return
        const now = homeSpot(latest.current.home, wrap.offsetWidth, wrap.offsetHeight)
        const page = document.body.getBoundingClientRect()
        if (now) put(host, { left: now.left - page.left, top: now.top - page.top })
        requestAnimationFrame(follow)
      }
      if (from && place) follow()
      const end = () => {
        if (endTrip.current !== end) return
        endTrip.current = null
        onItsWay.current = null
        if (place) place.style.minWidth = ''
        delete wrap.dataset.travel
        setHeldSide(null)
        wrap.style.transform = ''
        wrap.style.transformOrigin = ''
        host.classList.remove('is-travelling')
      }
      endTrip.current = end
      way.then((there) => {
        // Caught, or called somewhere else on its way.
        if (endTrip.current !== end) return
        end()
        // The window may have another size by now.
        if (!place) return there && put(host, fromPlace(latest.current.place ?? state.place, sizeOf(host), viewOf()))
        const home = latest.current.home?.element
        if (!there || !home) return
        attach(host, home, false)
        host.classList.toggle('cat-host--counters', counters !== 'off')
        if (!from) stopCat(cat, stage)
      })
      return
    }
    sideBefore.current = bubble
    attach(host, atHome ? state.home.element : document.body, !atHome)
    host.classList.toggle('cat-host--counters', counters !== 'off')
    if (atHome) return
    const card = state.place?.card?.path === pathname && perchOf(state.place.card.key)
    host.classList.toggle('cat-host--card', Boolean(card))
    if (card) putOnCard(host, card, state.place.card.x)
    else put(host, fromPlace(state.place, sizeOf(host), view))
  }, [host, state, atHome, view, pathname, counters, bubble])
  useEffect(() => () => host.remove(), [host])
  // Sent home from a page without one.
  useEffect(
    () =>
      onCatLeaving((done) => {
        const [cat, stage] = partsOf(host)
        if (!cat || isCalm()) return done()
        leaving.current = true
        host.classList.add('is-travelling')
        travel(cat, stage).then((there) => {
          host.classList.remove('is-travelling')
          leaving.current = there && 'gone'
          if (there) done()
        })
      }),
    [host, state],
  )

  // Another window size, or the cat just loaded: the same relative spot again.
  useEffect(() => {
    // Only what changes something: transitions end all over the page, at every hover.
    const update = () =>
      setView((before) => {
        const now = viewOf()
        return before.width === now.width && before.height === now.height && !host.classList.contains('cat-host--card') ? before : now
      })
    const observer = new ResizeObserver(update)
    observer.observe(host)
    // The page grew or its widgets moved: a card the cat sits on may be elsewhere now.
    observer.observe(document.body)
    document.addEventListener('transitionend', update)
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      document.removeEventListener('transitionend', update)
      window.removeEventListener('resize', update)
    }
  }, [host])

  useEffect(() => {
    if (!visiting && (roam === 'off' || (roam === 'dash' && !pathname.startsWith('/dash')))) return undefined
    let stop = null
    const onDown = (event) => {
      if (event.button !== 0 || !event.isPrimary || !event.target.closest('.cat-hitbox')) return
      const start = { x: event.clientX, y: event.clientY }
      // Where the pointer holds it, as shares of the cat: it stays there while the cat changes its size.
      let grip = null
      let at = null
      let cards = []
      let home = null
      let goHome = false
      let heldAs = null
      const shake = createShakeMeter(document.documentElement.clientWidth)
      let roughest = 0
      let said = { level: 0, at: 0 }
      const pickUp = () => {
        const { width } = host.querySelector('.lobby-cat-wrap').getBoundingClientRect()
        dragging.current = true
        cards = findPerches()
        // Its home keeps its width while the cat is out.
        home = latest.current.home
        if (home) home.element.style.minWidth = `${width}px`
        attach(host, document.body, true)
        // Measured with its counters, as where it's put down: else it would jump then.
        host.classList.toggle('cat-host--counters', (latest.current.own.counters ?? 'off') !== 'off')
        host.classList.add('is-dragged')
        // Also over iframes, which would swallow the pointer.
        host.setPointerCapture?.(event.pointerId)
      }
      const onMove = (move) => {
        if (move.pointerId !== event.pointerId) return
        const dx = move.clientX - start.x
        const dy = move.clientY - start.y
        if (!grip) {
          if (Math.hypot(dx, dy) < DRAG_FROM) return
          const box = host.querySelector('.lobby-cat-wrap').getBoundingClientRect()
          grip = { x: (start.x - box.left) / box.width, y: (start.y - box.top) / box.height }
          pickUp()
        }
        const measure = () => {
          const size = sizeOf(host)
          const line = host.querySelector('.lobby-cat-wrap').offsetHeight
          const free = fromPlace(toPlace({ left: move.clientX - grip.x * size.width, top: move.clientY - grip.y * line }, size, viewOf()), size, viewOf())
          return { size, line, free, spotAtHome: homeSpot(home, size.width, line) }
        }
        let { size, line, free, spotAtHome } = measure()
        const near = nearHome(free, spotAtHome)
        if (near !== goHome || heldAs === null) {
          goHome = near
          heldAs = near
          resize(host, () => setHeldHome(near), grip)
          ;({ size, line, free, spotAtHome } = measure())
        }
        const snap = !goHome && snapToCard({ ...free, right: free.left + size.width, bottom: free.top + line }, cards.map(perchBox))
        const spot = goHome ? spotAtHome : snap || free
        const key = snap && perchKey(cards[snap.index])
        at = { ...toPlace(spot, size, viewOf()), card: snap ? { path: window.location.pathname, key, x: snap.x } : null }
        host.classList.toggle('is-snapped', Boolean(snap) || goHome)
        put(host, spot)

        const level = shake(move.clientX, move.clientY, move.timeStamp)
        if (level && (level > said.level || move.timeStamp - said.at > SHAKE_REMARK_MS)) {
          said = { level, at: move.timeStamp }
          roughest = Math.max(roughest, level)
          setShakenAt(at)
          catNotice('shaken', { level })
        }
      }
      const onUp = (up) => {
        if (up.pointerId !== event.pointerId) return
        stop()
        if (!at) return
        if (roughest) {
          shaken.current = true
          catNotice('shaken', { level: roughest, over: true })
        }
        // Letting go is not a pet.
        const swallow = (click) => click.stopPropagation()
        window.addEventListener('click', swallow, { capture: true, once: true })
        setTimeout(() => window.removeEventListener('click', swallow, true), 60)
        if (goHome) {
          droppedAtHome.current = true
          sendCatHome()
        } else moveCat(at)
      }
      stop = () => {
        dragging.current = false
        setShakenAt(null)
        setHeldHome(null)
        if (home) home.element.style.minWidth = ''
        host.classList.remove('is-dragged', 'is-snapped')
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        window.removeEventListener('pointercancel', onUp)
      }
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
      window.addEventListener('pointercancel', onUp)
      // Caught on its way somewhere: held at once, where it was touched.
      grip = catchCat(...partsOf(host), start.x, start.y)
      if (!grip) return
      endTrip.current?.()
      pickUp()
      onMove(event)
    }
    const onKey = (event) => {
      if (!event.target.closest('.cat-hitbox')) return
      const arrow = ARROWS[event.key]
      if (event.key === 'Home' && latest.current.place) sendCatHome()
      else if (arrow) {
        const box = host.querySelector('.lobby-cat-wrap').getBoundingClientRect()
        const place = toPlace(box, sizeOf(host), viewOf())
        moveCat({ x: Math.min(1, Math.max(0, place.x + arrow[0] * KEY_STEP)), y: Math.min(1, Math.max(0, place.y + arrow[1] * KEY_STEP)) })
      } else return
      event.preventDefault()
    }
    host.addEventListener('pointerdown', onDown)
    host.addEventListener('keydown', onKey)
    return () => {
      stop?.()
      host.removeEventListener('pointerdown', onDown)
      host.removeEventListener('keydown', onKey)
    }
  }, [host, roam, pathname, visiting])

  return createPortal(
    // Away from its pages the cat's styles come with its code, so there is nothing to place a ring with yet.
    <Suspense fallback={atHome ? <CatLoading width={options.width} /> : null}>
      <CatMenu name={name} atHome={atHome} dragging={dragging}>
        <LobbyCatView {...options} width={(heldHome ?? atHome) && state.home ? widthInHome(options.width ?? CAT_WIDTH, state.home.room) : options.width} name={name} bubble={bubble}>
          {counters !== 'off' && (
            <Suspense fallback={null}>
              <TapCounter variant={counters} className={`cat-counters${countersHover ? ' cat-counters--hover' : ''}`} />
            </Suspense>
          )}
          {!atHome && (
            <button type="button" className="cat-button cat-button--home" onClick={sendCatHome} title={sendLabel} aria-label={sendLabel}>
              <span className="material-symbols-outlined" aria-hidden="true">
                home
              </span>
            </button>
          )}
        </LobbyCatView>
      </CatMenu>
    </Suspense>,
    host,
  )
}

/* These keep the browser's own menu (it's needed there), and so does everything on a second right click (lib/nativeMenu.js). Dialogs would cover the cat. */
const OWN_MENU = 'a, video, audio, iframe, input, textarea, select, [contenteditable="true"], [role="dialog"], dialog, .cat-host'
/* Selected text under the pointer: to copy it. */
function onSelection({ clientX: x, clientY: y }) {
  const selection = window.getSelection()
  return !selection.isCollapsed && [...selection.getRangeAt(0).getClientRects()].some((box) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom)
}

/* A right click anywhere calls the cat; the menus that are there already have the entry, too (dash/menus.jsx, pages/Maps.jsx). */
function CatCaller() {
  const [menu, setMenu] = useState(null)
  const entry = useCallCat()
  const latest = useRef(entry)
  useEffect(() => {
    latest.current = entry
  })
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((callback) => setTimeout(callback, 1500))
    idle(() => loadLobbyStyle().then((style) => setCatAvailable(Boolean(style?.available)), () => {}))
    const onMenu = (event) => {
      if (event.defaultPrevented || event.shiftKey || event.target.closest?.(OWN_MENU) || onSelection(event)) return
      const at = { x: event.clientX, y: event.clientY }
      const entry = latest.current(at)
      if (!entry) return
      event.preventDefault()
      setMenu({ ...at, label: entry.label, items: [] })
    }
    document.addEventListener('contextmenu', onMenu)
    return () => document.removeEventListener('contextmenu', onMenu)
  }, [])
  return menu && createPortal(<Suspense fallback={null}><DashMenu menu={menu} onClose={() => setMenu(null)} /></Suspense>, document.body)
}

export default function SiteCat() {
  const { pathname } = useLocation()
  useLayoutEffect(() => void setCatPage(pathname), [pathname])
  const state = useCatPlace()
  const atHome = catAtHome(state)
  const away = atHome === null || (!atHome && !state.visit && state.own.roam === 'dash' && !pathname.startsWith('/dash'))
  return (
    <>
      <CatCaller />
      {!away && <Cat state={state} atHome={atHome} />}
    </>
  )
}
