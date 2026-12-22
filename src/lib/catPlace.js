import { useSyncExternalStore } from 'react'

/*
 * Where the lobby cat is. There is one cat for the whole site
 * (components/cult/SiteCat.jsx); pages only offer it a home
 * (components/cult/CatHome.jsx: /cult and the dash's lobby cat widget).
 *
 * Dragged away, it stays at that spot on every page until it's sent home.
 * Let go on an edge (lib/catPerch.js) it sits there (`place.card`, only on that
 * page); everywhere else the same drop counts as a spot in the window.
 * On /cult it always starts at its usual place; dragged there, the new spot
 * counts for the other pages too.
 *
 * `own` is the cat itself (its name, size, how it talks …), the same on every
 * page: set in CatSettings.jsx, or by the dash widget, which syncs it.
 */

const KEY = 'homesite:catPlace'
const OWN_KEY = 'homesite:cat'
export const CAT_WIDTH = 132
const share = (value) => Math.min(1, Math.max(0, Number(value) || 0))

/** A position in px as shares of the free room, so it means the same on every screen. */
export function toPlace({ left, top }, size, view) {
  return { x: share(left / Math.max(1, view.width - size.width)), y: share(top / Math.max(1, view.height - size.height)) }
}
/** Back to px, always inside the window. */
export function fromPlace(place, size, view) {
  return { left: Math.round(share(place.x) * Math.max(0, view.width - size.width)), top: Math.round(share(place.y) * Math.max(0, view.height - size.height)) }
}

// Small on purpose: a full dash has a top edge nearly everywhere.
export const SNAP_PX = 6
/**
 * Light snapping while dragging: `box` { left, right, bottom } is the cat with
 * its line, `cards` [{ left, right, top }]. The nearest top edge under the
 * cat's middle (so at most half of it hangs over a corner, and it's never
 * pulled sideways), and the card's own middle when close to it; or null.
 */
export function snapToCard(box, cards) {
  const middle = (box.left + box.right) / 2
  const room = box.bottom - box.top
  let best = null
  cards.forEach((card, index) => {
    const off = Math.abs(card.top - box.bottom)
    if (off > SNAP_PX || middle < card.left - SNAP_PX || middle > card.right + SNAP_PX || card.top < room) return
    if (!best || off < best.off) best = { index, off }
  })
  if (!best) return null
  const card = cards[best.index]
  const center = (card.left + card.right) / 2
  const at = Math.abs(center - middle) <= SNAP_PX ? center : Math.min(card.right, Math.max(card.left, middle))
  return { index: best.index, x: (at - card.left) / (card.right - card.left), left: at - (box.right - box.left) / 2, top: card.top - room }
}

const HOME_PX = 14
/** Close enough to its home (`home`: where the cat would sit there) to jump in. */
export const nearHome = (box, home) => Boolean(home) && Math.hypot(box.left - home.left, box.top - home.top) <= HOME_PX

const cardOf = (card) => (card && typeof card.path === 'string' && typeof card.key === 'string' && Number.isFinite(card.x) ? { path: card.path, key: card.key, x: share(card.x) } : null)

function stored(key) {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}
function read() {
  const place = stored(KEY)
  return place && Number.isFinite(place.x) && Number.isFinite(place.y) ? { x: share(place.x), y: share(place.y), card: cardOf(place.card) } : null
}
const readOwn = () => stored(OWN_KEY) ?? {}

/** The cat's own options from what its settings (the widget's fields) hold; `name` is the widget's title. */
export function catOptionsOf(name, { size = 100, bubble = 'left', talk = true, idle = true, tap = true, flip = false, roam = 'everywhere', counters = 'off', countersAt = 'under', countersHover = true } = {}) {
  const percent = Math.max(40, Math.min(250, Number(size) || 100))
  return { name: String(name ?? '').trim(), size: percent, width: Math.round((CAT_WIDTH * percent) / 100), bubble, talk, idle, tap, flip, roam, counters: countersAt === 'beside' ? 'off' : counters, countersHover }
}

/* A home at the cat's normal size (CatHomeScene.jsx). */
const HOME = { width: 268, height: 166 }
/** The cat's width in a home that has to fit into `room` ({ width, height }): never bigger than its own. */
export const widthInHome = (width, room) => (room ? Math.max(24, Math.floor(Math.min(width, (room.width / HOME.width) * CAT_WIDTH, (room.height / HOME.height) * CAT_WIDTH))) : width)

/* `movedHere`: dragged since this home appeared (a /cult home otherwise calls the cat back). */
let state = { place: typeof localStorage === 'undefined' ? null : read(), own: typeof localStorage === 'undefined' ? {} : readOwn(), home: null, movedHere: false }
const listeners = new Set()
function set(change) {
  state = { ...state, ...change }
  listeners.forEach((listener) => listener())
}
if (typeof window !== 'undefined') window.addEventListener('storage', (event) => (event.key === KEY && set({ place: read() })) || (event.key === OWN_KEY && set({ own: readOwn() })))

function store(key, value) {
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value))
    else localStorage.removeItem(key)
  } catch {
    // storage blocked: only for this visit
  }
}
function save(place) {
  store(KEY, place)
  set({ place, movedHere: true })
}

export const useCatPlace = () => useSyncExternalStore((listener) => (listeners.add(listener), () => listeners.delete(listener)), () => state)

/** At home (true), at its own spot (false), or nowhere on this page (null). */
export function catAtHome({ place, home, movedHere, own }) {
  // /cult isn't the dash: a cat that may only roam there stays in its place here.
  if (home && (!place || own.roam === 'off' || (home.always && (!movedHere || own.roam === 'dash')))) return true
  return place ? false : null
}

export const moveCat = (place) => save(place)
export function sendCatHome() {
  const leave = !state.home && state.place && farewell
  farewell = null
  if (leave) leave(() => save(null))
  else save(null)
}
/** Before it goes to a home that isn't on this page (`leave(done)`): SiteCat.jsx plays its goodbye. Returns how to take that back. */
let farewell = null
export function onCatLeaving(leave) {
  farewell = leave
  return () => {
    if (farewell === leave) farewell = null
  }
}

/** Where the cat is, in its own words: lobby (/cult's place) | home | card | search | free. */
export function catWhere(now = state) {
  if (catAtHome(now)) return now.home.always ? 'lobby' : 'home'
  const card = now.place?.card
  if (!card || card.path !== window.location.pathname) return 'free'
  return card.key.startsWith('search') ? 'search' : 'card'
}
/** What it lives in on this page ({ look, bowl … }), if anything. */
export const catHomeLook = () => state.home?.look ?? null

/** Changes the cat itself, on every page (catOptionsOf). */
export function setCat(own) {
  store(OWN_KEY, own)
  set({ own })
}

/** A page's home for the cat; returns how to take it away again. */
export function offerHome(home) {
  if (home.options) setCat(home.options)
  set({ home, movedHere: state.home?.element === home.element && state.movedHere })
  return () => state.home === home && set({ home: null })
}
