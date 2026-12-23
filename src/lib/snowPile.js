import { findPerches, perchBox, perchKey } from './catPerch.js'

/*
 * Snow that settles (components/Snowfall.jsx): very slowly, on top of the
 * cards and along the window's bottom. It starts as
 * a few round clumps on the flat part (never as an even layer: that looks like
 * an outline), which get wider, higher and grow together. It only takes the
 * room there is, sinks away from text, buttons and pictures in soft slopes, and
 * goes along with its card. What's left of snowballs adds a little (`leaveSnow`).
 * It snows on the whole site at once: also what's out of view and pages nobody
 * has opened yet are as deep in it, until the site is loaded again. The window's
 * bottom is the same on every page.
 */

const CELL = 4 // px a column is wide
const SLOPE = 0.7 // how steep it can get
const GAP = 3 // px it stays away from what's above it
/* How deep it gets in the end (px), and how long two thirds of that take (s). */
const KINDS = { card: { deep: 11, time: 540 }, window: { deep: 32, time: 660 }, line: { deep: 8, time: 600 } }
const SOLID = '#root :is(button, img, svg, canvas, video, iframe, input, textarea, select, [role="button"])'
const SVG = 'http://www.w3.org/2000/svg'

/** No column higher than its neighbours allow: next to little room it gets lower step by step. */
export function soften(room, step = CELL * SLOPE) {
  const soft = [...room]
  for (let i = 1; i < soft.length; i++) soft[i] = Math.min(soft[i], soft[i - 1] + step)
  for (let i = soft.length - 2; i >= 0; i--) soft[i] = Math.min(soft[i], soft[i + 1] + step)
  return soft
}

/** The room above `floor` for each of `count` columns from `left` on: up to `deep`, less under one of the `things` ({ left, right, top, bottom }). */
export function roomOver(things, left, floor, count, deep) {
  const room = Array(count).fill(deep)
  for (const thing of things) {
    if (thing.top >= floor || thing.bottom + GAP <= floor - deep) continue
    const free = Math.max(0, floor - thing.bottom - GAP)
    const last = Math.min(count - 1, Math.ceil((thing.right + GAP - left) / CELL))
    for (let i = Math.max(0, Math.floor((thing.left - GAP - left) / CELL)); i <= last; i++) room[i] = Math.min(room[i], free)
  }
  return room
}

/** How high it lies after `share` (0 to 1) of its time where the ground is `bump` (-1 to 1) good at catching it: 0 to 1, with steep round edges like a drop. */
export const clump = (share, bump) => Math.sqrt(Math.max(0, share * (1.15 + 0.2 * bump) - 0.34 * (1 - share) * (0.75 - bump))) * Math.min(1, 0.35 + share)

/** One column `time` seconds later: it slowly fills up towards `most`, and gives way quickly when there's less room. */
export const settle = (height, most, time, pace = 1) => height + (most - height) * (1 - Math.exp(-time / (height > most ? 0.4 : 20 / pace)))

/** `height` with a bit of snow the size of `radius` on it, `away` px from its middle: less and less the deeper it is (up to `deep`), since there are many. */
export const pressed = (height, deep, radius, away) => height + 0.08 * radius * Math.exp(-((away / (radius * 2.2 + 4)) ** 2)) * Math.max(0, 1 - height / deep)

/* One drift's own shape: its waves, how much deeper than usual it gets (some up to twice), how high it lies and what snowballs left there. */
const newPile = () => ({ wave: Array.from({ length: 3 }, () => Math.random() * 7), looser: 1 + Math.random() ** 2, heights: [], thrown: [] })
/* What lies where, until the site is loaded again: the address of a page → its piles by perchKey. */
const pages = new Map()
const bottom = newPile()
let age = 0 // seconds it has been snowing

let leave = () => {}
/** A piece of a snowball melts at `x`, `y` on the page (`held`: on the window's bottom). Some of it stays there, if snow settles at all. */
export const leaveSnow = (x, y, radius, held) => leave(x, y, radius, held)

const onPage = ({ left, right, top, bottom }) => ({ left: left + window.scrollX, right: right + window.scrollX, top: top + window.scrollY, bottom: bottom + window.scrollY })

/* What snow must not cover, on the whole page: each line of text by itself, buttons, pictures. */
function thingsOnPage() {
  const things = [...document.querySelectorAll(SOLID)].map((element) => element.getBoundingClientRect()).filter((box) => box.width)
  const texts = document.createTreeWalker(document.getElementById('root'), NodeFilter.SHOW_TEXT, (node) => (node.data.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP))
  const range = document.createRange()
  while (texts.nextNode()) {
    range.selectNodeContents(texts.currentNode)
    things.push(...range.getClientRects())
  }
  return things.map(onPage)
}

/* How far a round corner has moved the edge at `x` from the side. */
const corner = (x, round) => (x >= round ? 0 : round - Math.sqrt(round * round - (round - x) ** 2))

function layer(where) {
  const element = Object.assign(document.createElement('div'), { className: `snow-pile snow-pile--${where}` })
  element.ariaHidden = 'true'
  document.body.append(element)
  return element
}

/** Starts it, `pace` times as quick as usual; returns how to stop it (and take all the snow away). */
export function pileUp(pace = 1) {
  const page = layer('page')
  const ground = layer('window')
  const drifts = new Map() // card (null: the window) → its snow
  let [frame, last, scanned, scrolled, moved, lines] = [0, 0, 0, 0, 0, []]
  let piles = null // this page's, in `pages`
  let path = null

  const drift = (kind, element, edge = 'top') => {
    const svg = document.createElementNS(SVG, 'svg')
    const line = svg.appendChild(document.createElementNS(SVG, 'path'))
    ;(element ? page : ground).append(svg)
    let pile = bottom
    if (element) {
      const key = perchKey({ element, edge })
      if (!piles.has(key)) piles.set(key, newPile())
      pile = piles.get(key)
    }
    // Never drawn: at once as deep as the rest is by now.
    const snow = { kind, element, edge, svg, line, pile, deep: KINDS[kind].deep * (element ? pile.looser : 1), falls: true, room: [], bumps: [], drawn: -Infinity, place: '' }
    drifts.set(element, snow)
    return snow
  }
  const drop = (element) => {
    drifts.get(element).svg.remove()
    drifts.delete(element)
  }

  /* How deep it can get everywhere, and where it stays first. */
  const measure = (snow, box, things, round) => {
    const { deep, pile } = snow
    const count = Math.max(2, Math.ceil(box.width / CELL) + 1)
    const [a, b, c] = pile.wave
    // Too steep for snow near a round corner's side; further in it thins out.
    const ends = snow.kind === 'window' ? 0 : round * 0.55 + 3
    const room = roomOver(things, box.left, box.floor, count, deep)
    snow.room = soften(room.map((free, i) => (Math.min(i, count - 1 - i) * CELL < ends - 3 ? 0 : free)))
    snow.bumps = snow.room.map((_, i) => {
      const inside = (Math.min(i, count - 1 - i) * CELL - ends) / 26
      return 0.5 * Math.sin(i / 19 + a) + 0.32 * Math.sin(i / 8.3 + b) + 0.18 * Math.sin(i / 4.1 + c) - (snow.kind === 'window' ? 0 : 6 * Math.max(0, 1 - Math.max(0, inside)) ** 3)
    })
    snow.round = round
    snow.width = box.width
    if (pile.heights.length !== count) for (const list of ['heights', 'thrown']) pile[list] = snow.room.map((_, i) => pile[list][i] ?? 0)
  }

  const draw = ({ pile: { heights }, width, round, kind, line }) => {
    const wide = width / (heights.length - 1)
    const floor = (i) => corner(Math.min(i, heights.length - 1 - i) * wide, round)
    // On a card's edge it hangs over a little.
    const over = kind === 'window' ? 0 : 1
    const clumps = []
    heights.forEach((height, i) => {
      if (height < 0.7) return
      if (!(heights[i - 1] >= 0.7)) clumps.push([])
      clumps.at(-1).push(i)
    })
    const at = (x, y) => `${x.toFixed(1)} ${y.toFixed(2)}`
    line.setAttribute(
      'd',
      clumps
        .map((columns) => {
          const [first, last] = [columns[0], columns.at(-1)]
          const points = [...columns.map((i) => [i * wide, floor(i) - heights[i]]), [last * wide + (last < heights.length - 1 ? wide : 0), floor(last) + over]]
          const curve = points.slice(1).map(([x, y], i) => `Q${at(...points[i])} ${at((points[i][0] + x) / 2, (points[i][1] + y) / 2)}`)
          return `M${at(first * wide - (first ? wide : 0), floor(first) + over)}${curve.join('')}L${at(...points.at(-1))}Z`
        })
        .join(''),
    )
  }

  const scan = () => {
    const things = thingsOnPage()
    const cards = new Map()
    for (const { element, edge } of findPerches()) cards.set(element, [...(cards.get(element) ?? []), edge])
    const boxes = [...cards].filter(([, edges]) => edges.length === 2).map(([element]) => ({ element, box: onPage(element.getBoundingClientRect()) }))
    const seen = new Set()
    for (const { element, box } of boxes) {
      const others = boxes.filter((other) => other.element !== element)
      // Not on a card inside another one: it's sheltered there.
      if (others.some((other) => other.element.contains(element))) continue
      seen.add(element)
      const round = Math.min(Number.parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0, 40)
      measure(drifts.get(element) ?? drift('card', element), { left: box.left, width: box.right - box.left, floor: box.top }, [...things, ...others.map((other) => other.box)], round)
    }
    // Lines have one edge only. Those inside a card just get what snowballs leave there.
    lines = [...cards].filter(([, edges]) => edges.length === 1).map(([element, [edge]]) => ({ element, edge, falls: !boxes.some((box) => box.element.contains(element)) }))
    for (const { element, edge, falls } of lines) {
      if (!falls && !drifts.has(element) && !piles.has(perchKey({ element, edge }))) continue
      seen.add(element)
      const snow = drifts.get(element) ?? drift('line', element, edge)
      snow.falls = falls
      const { left, width, top } = perchBox(snow)
      measure(snow, { left: left + window.scrollX, width, floor: top + window.scrollY }, things, 0)
    }
    for (const element of [...drifts.keys()]) if (element && !seen.has(element)) drop(element)
    measure(drifts.get(null) ?? drift('window', null), { left: 0, width: document.documentElement.clientWidth, floor: window.innerHeight + window.scrollY }, things, 0)
  }

  const step = (now) => {
    frame = requestAnimationFrame(step)
    if (window.location.pathname !== path) {
      path = window.location.pathname
      if (!pages.has(path)) pages.set(path, new Map())
      piles = pages.get(path)
      for (const element of [...drifts.keys()]) if (element) drop(element)
      moved = now
      scanned = 0
    }
    // A new page is still being put together for a while.
    if (now - scanned > (now - moved < 4000 ? 500 : 3000) || (scrolled && now - scrolled > 160)) {
      scanned = now
      scrolled = 0
      scan()
    }
    // A tab in the background doesn't get snowed in.
    age += (Math.min(100, now - last) / 1000) * pace
    last = now
    const origin = page.getBoundingClientRect()
    for (const [element, snow] of drifts) {
      const { kind, svg, pile, deep } = snow
      if (element) {
        const box = element.isConnected ? perchBox(snow) : { width: 0 }
        if (!box.width) {
          drop(element)
          continue
        }
        const place = `translate(${(box.left - origin.left).toFixed(1)}px, ${(box.top - origin.top).toFixed(1)}px)`
        if (place !== snow.place) svg.style.transform = snow.place = place
        if (Math.abs(box.width - snow.width) > 1) scanned = 0
        // Out of sight it catches up once it comes near.
        if (box.top < -200 || box.top > window.innerHeight + 200) continue
      }
      // It grows far too slowly to draw it every time; giving way is quick.
      const passed = (now - snow.drawn) / 1000
      if (passed < 0.5 && !snow.sinks) continue
      snow.drawn = now
      const share = 1 - Math.exp(-age / KINDS[kind].time)
      snow.sinks = false
      pile.heights = pile.heights.map((height, i) => {
        const fallen = snow.falls ? deep * clump(share, snow.bumps[i]) : 0
        const most = Math.min(deep, fallen + pile.thrown[i], snow.room[i])
        // On the window's bottom it stays, whatever is scrolled past behind or in front of it.
        if (!element && height > most) return height
        snow.sinks ||= height > most + 0.3
        return settle(height, most, passed, pace)
      })
      draw(snow)
    }
  }
  leave = (x, y, radius, held) => {
    const under = (place) => {
      const box = perchBox(place)
      return Math.abs(box.top + window.scrollY - y) < 5 && x > box.left && x < box.right
    }
    // Held by something else that stays in the window, like the header.
    if (held && Math.abs(window.scrollY + window.innerHeight - y) > 5) return
    let snow = held ? drifts.get(null) : [...drifts.values()].find((one) => one.element && under(one))
    if (!snow && !held) {
      const line = lines.find(under)
      if (!line) return
      snow = drift('line', line.element, line.edge)
      scan()
    }
    if (!snow) return
    const { deep, pile, room } = snow
    const from = snow.element ? perchBox(snow).left : 0
    pile.heights = pile.heights.map((height, i) => {
      const more = Math.min(pressed(height, deep, radius, from + i * CELL - x), Math.max(height, room[i])) - height
      pile.thrown[i] += more
      return height + more
    })
  }
  const onScroll = () => (scrolled = performance.now())
  window.addEventListener('scroll', onScroll, { passive: true })
  frame = requestAnimationFrame(step)
  return () => {
    cancelAnimationFrame(frame)
    window.removeEventListener('scroll', onScroll)
    leave = () => {}
    page.remove()
    ground.remove()
  }
}
