import { isLight } from './catMoves.js'
import { findPerches, perchBox, perchKey, perchOf } from './catPerch.js'

/*
 * Snow that settles (components/Snowfall.jsx): very slowly, on top of the
 * cards and along the window's bottom. It starts as
 * a few round clumps on the flat part (never as an even layer: that looks like
 * an outline), which get wider, higher and grow together. It only takes the
 * room there is, sinks away from text, buttons and pictures in soft slopes, and
 * goes along with its card. Hollows melt into it and fill up again. Flakes that land (`surfaces`) and what's left of
 * snowballs add a little (`leaveSnow`).
 * It snows on the whole site at once: also what's out of view and pages nobody
 * has opened yet are as deep in it, until the site is loaded again. The window's
 * bottom is the same on every page.
 *
 * Slow devices: the page is only measured when something on it changed, never in
 * every frame. A new page's snow is drawn before that page is first painted
 * (a MutationObserver runs right after React's changes).
 */

const CELL = 4 // px a column is wide
const SLOPE = 0.45 // how steep it can get
const GAP = 3 // px it stays away from what's above it
/* How deep it gets in the end (px), and how long two thirds of that take (s). */
const KINDS = { card: { deep: 11, time: 540 }, window: { deep: 32, time: 660 }, line: { deep: 8, time: 600 } }
const SOLID = '#root :is(button, canvas, video, iframe, input, textarea, select, [role="button"])'
const HELD = 'a, button, input, select, [role="button"]'
const SVG = 'http://www.w3.org/2000/svg'

/** No column higher than its neighbours allow: next to little room it gets lower step by step. */
export function soften(room, step = CELL * SLOPE) {
  const soft = [...room]
  for (let i = 1; i < soft.length; i++) soft[i] = Math.min(soft[i], soft[i - 1] + step)
  for (let i = soft.length - 2; i >= 0; i--) soft[i] = Math.min(soft[i], soft[i + 1] + step)
  return soft
}

/** The same slopes as snow lies: steep at their foot, round where they reach the full `deep`. */
export const rounded = (height, deep) => deep * Math.sin((Math.PI / 2) * Math.min(1, height / deep))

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

/** How much of its full depth it reaches in the end where the ground is `bump` good at it: never one flat slab. */
export const crest = (bump) => 0.86 + 0.14 * Math.max(-1, Math.min(1, bump))

/* Hollows of different widths (px), each deeper and shallower again in its own time (s). */
const HOLLOWS = [[190, 260, 0.42], [83, 170, 0.33], [37, 110, 0.25]]
/** How much has melted `x` px along a drift (its `wave`) after `age` seconds, 0 to 1 (bare). The hollows open and close where they are, they never wander. */
export function thaw(x, age, wave) {
  const swell = HOLLOWS.reduce((sum, [wide, slow, share], k) => sum + share * Math.sin(x / wide + wave[k]) * (0.65 + 0.5 * Math.sin(age / slow + wave[(k + 1) % 3] * 3)), 0)
  return Math.max(0, Math.min(1, 0.38 + 1.15 * swell))
}

/** One column `time` seconds later: it slowly fills up or melts towards `most`, and gives way quickly (`now`) when there's less room. */
export const settle = (height, most, time, pace = 1, now = false) => height + (most - height) * (1 - Math.exp(-time / (now ? 0.4 : 20 / pace)))

/** `height` with a bit of snow the size of `radius` on it, `away` px from its middle: less and less the deeper it is (up to `deep`), since there are many. */
export const pressed = (height, deep, radius, away) => height + 0.08 * radius * Math.exp(-((away / (radius * 2.2 + 4)) ** 2)) * Math.max(0, 1 - height / deep)

/* One drift's own shape: its waves, how much deeper than usual it gets (some up to twice), how high it lies and what snowballs left there. */
const newPile = () => ({ wave: Array.from({ length: 3 }, () => Math.random() * 7), looser: 1 + Math.random() ** 2, heights: [], thrown: [] })
/* What lies where, until the site is loaded again: the address of a page → its piles by perchKey. */
const pages = new Map()
const bottom = newPile()
let age = 0 // seconds it has been snowing

/** In how many ms something is `y` px down that falls `way` px in `time` ms again and again, `now` ms after it began. */
export const reaches = (y, way, time, now) => (((y / way) * time - now) % time + time) % time

let leave = () => {}
let look = () => []
/** Where a flake can land now, in the window: { left, right, floor, held, depth(x): how high snow lies there, null where none may }. */
export const surfaces = () => look()
let follow = () => {}
/** Something moves cards about for `ms`: their snow goes along, frame by frame. `tilted`: an element that is turned meanwhile, still as it was. */
export const followCards = (ms, tilted) => follow(ms, tilted)
let again = () => {}
/** Cards look different now (their corners): measured once more. */
export const measureSnow = () => again()
/** A piece of a snowball melts at `x`, `y` on the page (`held`: on the window's bottom). Some of it stays there, if snow settles at all. */
export const leaveSnow = (x, y, radius, held) => leave(x, y, radius, held)

const onPage = ({ left, right, top, bottom }) => ({ left: left + window.scrollX, right: right + window.scrollX, top: top + window.scrollY, bottom: bottom + window.scrollY })

/* What snow must not cover, on the page: buttons, videos, and each line of text by itself. Text in one of the `cards` is below their snow, and what stays in the window (`pinned`: the header) only passes over it. `inside`: cards whose text counts, too. */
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

/** How far a corner ({ size, cut: straight instead of round }) has moved the edge down at `x` from the side. */
export const corner = (x, { size, cut }) => (x >= size ? 0 : cut ? size - x : size - Math.sqrt(size * size - (size - x) ** 2))
const STRAIGHT = { translate: '', rotate: '', scale: '', transformOrigin: '' }
const SQUARE = { size: 0, cut: false }
const cornerOf = (style, side) => ({ size: Math.min(Number.parseFloat(style[`borderTop${side}Radius`]) || 0, 40), cut: /^bevel|superellipse\(0\)/.test(style[`cornerTop${side}Shape`] ?? '') })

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
  let [things, pinned] = [[], []]
  let [last, scanned, cost, until] = [performance.now(), 0, 0, 0]
  let [timer, soon, resting, frame] = [0, 0, 0, 0]
  const tilts = new Map() // what a hit has knocked askew → its middle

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
    const snow = { kind, element, edge, svg, line, pile, deep: KINDS[kind].deep * (element ? pile.looser : 1), falls: true, room: [], clear: [], bumps: [], drawn: -Infinity, share: -1, aged: 0, place: '' }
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
  const measure = (snow, box, above, corners = [SQUARE, SQUARE]) => {
    const { deep, pile } = snow
    const count = Math.max(2, Math.ceil(box.width / CELL) + 1)
    const [a, b, c] = pile.wave
    // Too steep for snow near a round corner's side; further in it thins out. On a cut one it lies thinly halfway down.
    const [from, to] = snow.kind === 'window' ? [0, 0] : corners.map(({ size, cut }) => size * (cut ? 0.4 : 0.55) + 3)
    // Both ends start wherever they like, not at the same distance.
    const loose = snow.kind === 'window' ? [0, 0] : [(a % 1) * 34, (b % 1) * 34]
    const room = roomOver(above, box.left, box.floor, count, deep)
    const open = room.map((free, i) => (i * CELL < from - 3 + loose[0] || (count - 1 - i) * CELL < to - 3 + loose[1] ? 0 : free))
    const free = soften(open).map((slope, i) => Math.min(open[i], rounded(slope, deep)))
    // More or less room than before: drawn again, however little it has grown.
    if (String(free) !== String(snow.room)) snow.share = -1
    snow.room = free
    snow.bumps = snow.room.map((_, i) => {
      const inside = Math.min(i * CELL - from, (count - 1 - i) * CELL - to) / 26
      return 0.5 * Math.sin(i / 19 + a) + 0.32 * Math.sin(i / 8.3 + b) + 0.18 * Math.sin(i / 4.1 + c) - (snow.kind === 'window' ? 0 : 6 * Math.max(0, 1 - Math.max(0, inside)) ** 3)
    })
    snow.corners = corners
    snow.width = box.width
    if (pile.heights.length !== count) for (const list of ['heights', 'thrown']) pile[list] = snow.room.map((_, i) => pile[list][i] ?? 0)
  }

  const draw = ({ pile: { heights }, width, corners: [left, right], kind, line }) => {
    const wide = width / (heights.length - 1)
    const floor = (i) => Math.max(corner(i * wide, left), corner((heights.length - 1 - i) * wide, right))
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
          // Back along the edge itself, or a cut corner's slope would be bridged by a straight line.
          const under = columns.toReversed().map((i) => `L${at(i * wide, floor(i) + over)}`)
          return `M${at(first * wide - (first ? wide : 0), floor(first ? first - 1 : first) + over)}${curve.join('')}L${at(...points.at(-1))}${under.join('')}Z`
        })
        .join(''),
    )
  }

  /* What a hit has tilted, turned around its middle ({ element, x, y, style }); done as soon as it's straight again. */
  const turnOf = (origin) => {
    const turns = []
    for (const [element, middle] of tilts) {
      const { transform, translate, rotate, scale } = getComputedStyle(element)
      const moved = transform !== 'none' && !new DOMMatrix(transform).isIdentity
      if (moved || [translate, rotate, scale].some((value) => value !== 'none')) turns.push({ element, ...middle, style: { transform: moved ? transform : '', translate, rotate, scale } })
      else if (performance.now() > until || !element.isConnected) tilts.delete(element)
      else tilts.set(element, middleOf(element, origin))
    }
    return turns
  }
  const middleOf = (element, origin) => {
    const { left, top, width, height } = element.getBoundingClientRect()
    return { x: left + width / 2 - origin.left, y: top + height / 2 - origin.top }
  }

  /* Where its card is now. Without one (or hidden) it's gone. */
  const place = () => {
    const origin = page.getBoundingClientRect()
    const turns = turnOf(origin)
    for (const [element, snow] of drifts) {
      if (!element) continue
      const turn = snow.place && turns.find((one) => one.element.contains(element))
      if (turn) {
        const [x, y] = snow.rest
        snow.place = `${turn.style.transform} translate(${x}px, ${y}px)`
        Object.assign(snow.svg.style, turn.style, { transform: snow.place, transformOrigin: `${turn.x}px ${turn.y}px` })
        snow.turned = true
        continue
      }
      const box = element.isConnected ? perchBox(snow) : { width: 0 }
      if (!box.width) {
        drop(element)
        continue
      }
      if (snow.turned) {
        Object.assign(snow.svg.style, STRAIGHT)
        snow.turned = false
      }
      snow.rest = [box.left - origin.left, box.top - origin.top]
      const place = `translate(${snow.rest.map((value) => `${value.toFixed(1)}px`).join(', ')})`
      if (place !== snow.place) snow.svg.style.transform = snow.place = place
    }
  }

  /* As high as it is by now. It grows far too slowly to draw it every time; giving way (`sinks`) is quick. */
  const grow = (now) => {
    for (const [element, snow] of drifts) {
      const { kind, pile, deep } = snow
      const share = 1 - Math.exp(-age / KINDS[kind].time)
      if (share - snow.share < (isLight() ? 0.01 : 0.004) && age - snow.aged < (isLight() ? 10 : 3) && !snow.sinks) continue
      const passed = (now - snow.drawn) / 1000
      snow.drawn = now
      snow.share = share
      snow.aged = age
      snow.sinks = false
      // What snowballs left melts, too.
      const lasts = Number.isFinite(passed) ? Math.exp(-passed / 300) : 1
      pile.heights = pile.heights.map((height, i) => {
        // Little room makes all of it lower, hollows included. Cut off at the top it would be flat there.
        const reach = Math.min(deep, (element ? snow.room : snow.clear)[i])
        const fallen = snow.falls ? reach * Math.min(crest(snow.bumps[i]), clump(share, snow.bumps[i])) * (1 - thaw(i * CELL, age, pile.wave)) : 0
        pile.thrown[i] *= lasts
        // On the window's bottom it stays, whatever is scrolled past behind or in front of it. Only what stays in the window too (`clear`) is kept free.
        const free = element ? snow.room[i] : Math.max(snow.room[i], Math.min(height, snow.clear[i]))
        const less = height > free + 0.3
        snow.sinks ||= less
        return settle(height, Math.min(deep, fallen + pile.thrown[i], free), passed, pace, less)
      })
      draw(snow)
    }
  }

  const bottomRoom = () => {
    const snow = drifts.get(null) ?? drift('window', null)
    const box = { left: 0, width: document.documentElement.clientWidth, floor: window.innerHeight + window.scrollY }
    // Buttons and links that stay in the window, like a sidebar's.
    const held = pinned.flatMap((element) => (element.matches('.cat-host') ? [] : [element, ...element.querySelectorAll(HELD)].filter((one) => one.matches(HELD)))).map((element) => onPage(element.getBoundingClientRect())).filter(({ left, right }) => right > left)
    // What is scrolled by leaves no gap; text that can't be scrolled up from there stays readable.
    const scrolls = document.documentElement.scrollHeight > window.innerHeight + snow.deep
    measure(snow, box, scrolls ? held : [...things, ...held])
    snow.clear = soften(roomOver(held, 0, box.floor, snow.room.length, snow.deep)).map((slope) => rounded(slope, snow.deep))
    if (snow.pile.heights.some((height, i) => height > snow.clear[i] + 0.3)) {
      snow.sinks = true
      move()
    }
  }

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
    pinned = []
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
      const style = getComputedStyle(element)
      const others = boxes.filter((other) => other.element !== element).map((other) => other.box)
      measure(drifts.get(element) ?? drift('card', element), { left: box.left, width: box.right - box.left, floor: box.top }, [...things, ...others], [cornerOf(style, 'Left'), cornerOf(style, 'Right')])
    }
    for (const { element, edge, falls } of lines) {
      const snow = drifts.get(element) ?? drift('line', element, edge)
      snow.falls = falls
      const { left, width, top } = perchBox(snow)
      measure(snow, { left: left + window.scrollX, width, floor: top + window.scrollY }, things)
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
  again = scanSoon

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
  follow = (ms, tilted) => {
    if (tilted && !tilts.has(tilted)) {
      place()
      tilts.set(tilted, middleOf(tilted, page.getBoundingClientRect()))
    }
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
  let [looked, nested] = [-Infinity, []]
  look = () =>
    [...drifts.values()]
      .filter((snow) => snow.falls && (!snow.element || snow.element.isConnected))
      .map((snow) => {
        const { left, right, top } = snow.element ? perchBox(snow) : { left: 0, right: document.documentElement.clientWidth, top: window.innerHeight }
        const depth = (x) => {
          const column = Math.round((x - left) / CELL)
          return snow.room[column] > 1 ? snow.pile.heights[column] : null
        }
        return { left, right, floor: top, held: !snow.element, depth }
      })

  const onScroll = () => {
    clearTimeout(resting)
    resting = setTimeout(bottomRoom, 160)
  }
  // Something may be dragged about (the dash's widgets).
  const onPress = ({ target }) => target.closest?.('.is-editing') && follow(60_000)
  const onRelease = () => {
    if (until > performance.now()) until = performance.now() + 600
  }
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
    leave = follow = again = () => {}
    look = () => []
    page.remove()
    ground.remove()
  }
}
