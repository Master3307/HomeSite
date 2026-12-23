import { isLight } from './catMoves.js'
import { findPerches, perchBox, perchKey, perchOf } from './catPerch.js'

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
 *
 * Slow devices: the page is only measured when something on it changed, never in
 * every frame. A new page's snow is drawn before that page is first painted
 * (a MutationObserver runs right after React's changes), and it fades along
 * with it (main.css, `.snow` in the page transition).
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
let follow = () => {}
/** Something moves cards about for `ms`: their snow goes along, frame by frame. */
export const followCards = (ms) => follow(ms)
/** A piece of a snowball melts at `x`, `y` on the page (`held`: on the window's bottom). Some of it stays there, if snow settles at all. */
export const leaveSnow = (x, y, radius, held) => leave(x, y, radius, held)

const onPage = ({ left, right, top, bottom }) => ({ left: left + window.scrollX, right: right + window.scrollX, top: top + window.scrollY, bottom: bottom + window.scrollY })

/* What snow must not cover, on the page: buttons, pictures, and each line of text by itself. Text in one of the `cards` is below their snow, and what stays in the window (`pinned`: the header) only passes over it. `inside`: cards whose text counts, too. */
function thingsOnPage(cards, pinned, inside) {
  const passes = (element) => pinned.some((one) => one.contains(element))
  const things = [...document.querySelectorAll(SOLID)].filter((element) => !passes(element)).map((element) => element.getBoundingClientRect()).filter((box) => box.width)
  const skip = new Set([...pinned, ...cards])
  const range = document.createRange()
  for (const root of [document.getElementById('root'), ...inside]) {
    const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, (node) => {
      if (node.nodeType === 1) return skip.has(node) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP
      return node.data.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP
    })
    while (texts.nextNode()) {
      range.selectNodeContents(texts.currentNode)
      things.push(...range.getClientRects())
    }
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
  let piles = null // this page's, in `pages`
  let path = null
  let things = []
  let [last, scanned, cost, until] = [performance.now(), 0, 0, 0]
  let [timer, soon, resting, frame] = [0, 0, 0, 0]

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
    const snow = { kind, element, edge, svg, line, pile, deep: KINDS[kind].deep * (element ? pile.looser : 1), falls: true, room: [], bumps: [], drawn: -Infinity, share: -1, place: '' }
    drifts.set(element, snow)
    if (element) sizes.observe(element)
    return snow
  }
  const drop = (element) => {
    sizes.unobserve(element)
    drifts.get(element).svg.remove()
    drifts.delete(element)
  }

  /* How deep it can get everywhere, and where it stays first. */
  const measure = (snow, box, above, round) => {
    const { deep, pile } = snow
    const count = Math.max(2, Math.ceil(box.width / CELL) + 1)
    const [a, b, c] = pile.wave
    // Too steep for snow near a round corner's side; further in it thins out.
    const ends = snow.kind === 'window' ? 0 : round * 0.55 + 3
    const room = roomOver(above, box.left, box.floor, count, deep)
    const free = soften(room.map((free, i) => (Math.min(i, count - 1 - i) * CELL < ends - 3 ? 0 : free)))
    // More or less room than before: drawn again, however little it has grown.
    if (String(free) !== String(snow.room)) snow.share = -1
    snow.room = free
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

  /* Where its card is now. Without one (or hidden) it's gone. */
  const place = () => {
    const origin = page.getBoundingClientRect()
    for (const [element, snow] of drifts) {
      if (!element) continue
      const box = element.isConnected ? perchBox(snow) : { width: 0 }
      if (!box.width) {
        drop(element)
        continue
      }
      const place = `translate(${(box.left - origin.left).toFixed(1)}px, ${(box.top - origin.top).toFixed(1)}px)`
      if (place !== snow.place) snow.svg.style.transform = snow.place = place
    }
  }

  /* As high as it is by now. It grows far too slowly to draw it every time; giving way (`sinks`) is quick. */
  const grow = (now) => {
    for (const [element, snow] of drifts) {
      const { kind, pile, deep } = snow
      const share = 1 - Math.exp(-age / KINDS[kind].time)
      if (share - snow.share < (isLight() ? 0.01 : 0.004) && !snow.sinks) continue
      const passed = (now - snow.drawn) / 1000
      snow.drawn = now
      snow.share = share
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

  const bottomRoom = () => measure(drifts.get(null) ?? drift('window', null), { left: 0, width: document.documentElement.clientWidth, floor: window.innerHeight + window.scrollY }, things, 0)

  const scan = () => {
    clearTimeout(soon)
    soon = 0
    const start = performance.now()
    if (window.location.pathname !== path) {
      path = window.location.pathname
      if (!pages.has(path)) pages.set(path, new Map())
      piles = pages.get(path)
    }
    const cards = new Map()
    const pinned = []
    for (const { element, edge } of findPerches(undefined, [], pinned)) cards.set(element, [...(cards.get(element) ?? []), edge])
    const boxes = [...cards].filter(([, edges]) => edges.length === 2).map(([element]) => ({ element, box: onPage(element.getBoundingClientRect()) }))
    // Lines have one edge only. Those inside a card just have what snowballs left there.
    const lines = [...cards].filter(([, edges]) => edges.length === 1).map(([element, [edge]]) => ({ element, edge, falls: true }))
    for (const key of piles.keys()) {
      const perch = perchOf(key)
      if (perch && !cards.has(perch.element)) lines.push({ ...perch, falls: false })
    }
    things = thingsOnPage(boxes.map(({ element }) => element), pinned, lines.filter(({ falls }) => !falls).map(({ element }) => element.parentElement))
    const seen = new Set([...cards.keys(), ...lines.map(({ element }) => element), null])
    for (const element of [...drifts.keys()]) if (!seen.has(element)) drop(element)
    for (const { element, box } of boxes) {
      const round = Math.min(Number.parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0, 40)
      const others = boxes.filter((other) => other.element !== element).map((other) => other.box)
      measure(drifts.get(element) ?? drift('card', element), { left: box.left, width: box.right - box.left, floor: box.top }, [...things, ...others], round)
    }
    for (const { element, edge, falls } of lines) {
      const snow = drifts.get(element) ?? drift('line', element, edge)
      snow.falls = falls
      const { left, width, top } = perchBox(snow)
      measure(snow, { left: left + window.scrollX, width, floor: top + window.scrollY }, things, 0)
    }
    bottomRoom()
    place()
    scanned = performance.now()
    cost = scanned - start
    // There may be less room now.
    for (const snow of drifts.values()) snow.sinks ||= snow.pile.heights.some((height, i) => height > snow.room[i] + 0.3)
    grow(scanned)
    move()
  }
  const scanSoon = () => (soon ||= setTimeout(scan, isLight() ? 600 : 250))

  /* Frame by frame only while cards move or snow gives way. */
  const move = () => {
    if (frame) return
    const step = (now) => {
      frame = 0
      if (now < until) place()
      grow(now)
      move()
    }
    if (performance.now() < until || [...drifts.values()].some((snow) => snow.sinks)) frame = requestAnimationFrame(step)
  }
  follow = (ms) => {
    until = Math.max(until, performance.now() + ms)
    move()
  }

  const sizes = new ResizeObserver((entries) => {
    place()
    if (entries.some(({ target }) => target === document.body || Math.abs((drifts.get(target)?.width ?? 0) - target.offsetWidth) > 1)) scanSoon()
  })
  /* What changes in a card (clocks, numbers) or stays in the window leaves the snow as it is. */
  const matters = ({ target, addedNodes, removedNodes }) => {
    if (![...addedNodes, ...removedNodes].some((node) => node.nodeType === 1)) return false
    if (target.closest('.cat-host, .cat-home, .head')) return false
    for (let element = target; element; element = element.parentElement) if (drifts.get(element)?.kind === 'card') return false
    return true
  }
  const changes = new MutationObserver((list) => {
    if (!list.some(matters)) return
    const now = performance.now()
    // Before it's painted for the first time: another page, and what's added to it, as long as looking stays a small part of the time.
    if ([...drifts.keys()].some((element) => element && !element.isConnected) || window.location.pathname !== path) {
      if (window.location.pathname !== path) page.style.viewTransitionName = `snow-${(turn += 1)}`
      scan()
    } else if (now - scanned > cost * 15 || ![...drifts.values()].some(({ kind }) => kind === 'card')) scan()
    else scanSoon()
  })

  const tick = () => {
    timer = setTimeout(tick, 1000)
    const now = performance.now()
    // A tab in the background doesn't get snowed in.
    if (document.visibilityState === 'visible') age += Math.min(2, (now - last) / 1000) * pace
    last = now
    place()
    grow(now)
    move()
  }

  leave = (x, y, radius, held) => {
    const under = (perch) => {
      const box = perchBox(perch)
      return Math.abs(box.top + window.scrollY - y) < 5 && x > box.left && x < box.right
    }
    // Held by something else that stays in the window, like the header.
    if (held && Math.abs(window.scrollY + window.innerHeight - y) > 5) return
    let snow = held ? drifts.get(null) : [...drifts.values()].find((one) => one.element && under(one))
    if (!snow && !held) {
      // A burst leaves many at once.
      if (performance.now() - looked > 2000) {
        looked = performance.now()
        nested = findPerches().filter(({ element }) => !drifts.has(element))
      }
      const line = nested.find((perch) => !drifts.has(perch.element) && under(perch))
      if (!line) return
      snow = drift('line', line.element, line.edge)
      snow.falls = false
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
    draw(snow)
  }
  let [looked, nested, turn] = [-Infinity, [], 0]

  const onScroll = () => {
    clearTimeout(resting)
    resting = setTimeout(bottomRoom, 160)
  }
  // Something may be dragged about (the dash's widgets).
  const onPress = ({ target }) => target.closest?.('.is-editing') && follow(60_000)
  const onRelease = () => {
    if (until > performance.now()) until = performance.now() + 600
  }
  page.style.viewTransitionName = 'snow-0'
  changes.observe(document.getElementById('root'), { childList: true, subtree: true })
  sizes.observe(document.body)
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', scanSoon)
  window.addEventListener('pointerdown', onPress, { passive: true, capture: true })
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, onRelease, { passive: true, capture: true })
  scan()
  tick()
  return () => {
    for (const id of [timer, soon, resting]) clearTimeout(id)
    cancelAnimationFrame(frame)
    changes.disconnect()
    sizes.disconnect()
    window.removeEventListener('scroll', onScroll)
    window.removeEventListener('resize', scanSoon)
    window.removeEventListener('pointerdown', onPress, true)
    for (const type of ['pointerup', 'pointercancel']) window.removeEventListener(type, onRelease, true)
    leave = follow = () => {}
    page.remove()
    ground.remove()
  }
}
