import { OUT, frames, isCalm, isPinned, mix, node, overWindow } from './catMoves.js'
import { effect, emote, loadArt, play } from './catProps.js'
import { catNotice } from './lobbyCat.js'
import { startle } from './snowCat.js'
import { snowOn, splash, takeHit, targetAt } from './snowSplash.js'
import { isWinter } from '../../shared/seasons.mjs'

/*
 * The big ones, over the whole window: New Year's fireworks and snowballs, with
 * the game's own frames (shared/bongo-assets.mjs `EFFECTS`). Nothing here can be
 * clicked or gets in the way of a click.
 */

const between = (from, to) => from + Math.random() * (to - from)

/* ---------- fireworks ---------- */

/** New Year's Eve from the evening on, and the first hours after midnight. */
export const isFireworksNight = (date = new Date()) => (date.getMonth() === 11 && date.getDate() === 31 && date.getHours() >= 18) || (date.getMonth() === 0 && date.getDate() === 1 && date.getHours() < 3)

/* Up out of the cat, slowly at first, then in a wide curve to a random spot in the upper half of the window; there it bursts. */
async function launch(layer, cat, rocket, burst) {
  const box = cat.getBoundingClientRect()
  const width = cat.offsetWidth
  const [right, bottom] = [document.documentElement.clientWidth, window.innerHeight]
  const from = [Math.min(right, Math.max(0, box.left + box.width / 2)), Math.min(bottom + 40, Math.max(0, box.top + box.height * 0.3))]
  const to = [between(0.08, 0.92) * right, between(0.1, 0.45) * bottom]
  const far = Math.hypot(to[0] - from[0], to[1] - from[1])
  // Its nose points up when it leaves, a bit to the side it goes to.
  const up = [from[0] + (to[0] - from[0]) * between(0, 0.15), from[1] - Math.max(90, far * between(0.35, 0.5))]
  // How it arrives: still climbing or already level.
  const over = [to[0] - (to[0] - from[0]) * between(0.35, 0.55), to[1] + far * between(-0.05, 0.2)]
  const long = width * 1.6
  const flying = node(layer, 'cat-rocket')
  // The browser keeps its nose along the path. Sized by `transform`: `scale` would shrink the path as well.
  flying.style.cssText = `width:${long}px;height:${long / 6}px;offset-path:path("M${from} C${up} ${over} ${to}");background-image:url("${rocket.src}")`
  await flying
    .animate({ offsetDistance: ['0%', '100%'], transform: ['scale(0.6)', 'scale(1)', 'scale(1)'] }, { duration: (430 + far * 0.38) * between(0.92, 1.1), easing: 'cubic-bezier(0.5, 0.05, 0.8, 0.75)', fill: 'forwards' })
    .finished.catch(() => {})
  flying.remove()
  const spot = node(layer, 'cat-burst')
  // The burst's middle is above the middle of its picture.
  const size = width * between(3, 4.4)
  spot.style.cssText = `left:${to[0]}px;top:${to[1] + size * 0.2}px;filter:hue-rotate(${Math.round(Math.random() * 360)}deg)`
  await play(spot, burst, size, 1000 / between(30, 36))
  spot.remove()
}

/** `count` rockets from the cat, one after the other. `tap(side)` moves its paws. */
export async function fireworks(cat, stage, { count = 6, tap = null } = {}) {
  if (isCalm()) return
  const [[rocket], burst] = await Promise.all([effect('Trail'), effect('Fireworks')])
  if (!rocket || !burst.length || !stage.isConnected) return
  // Started again while some are in the air: the same night sky.
  let layer = document.querySelector('.cat-sky-show:not(.is-over)')
  if (!layer) {
    layer = overWindow('div', 'cat-sky-show')
    layer.animate([{ backgroundColor: 'transparent' }, {}], { duration: 700 })
  }
  layer.shows = (layer.shows ?? 0) + 1
  const flights = []
  for (let i = 0; i < count && stage.isConnected; i += 1) {
    tap?.(i % 2 ? 'right' : 'left')
    setTimeout(() => tap?.('up'), 130)
    if (!cat.hasAttribute('data-moving')) startle(cat, 0.04)
    flights.push(launch(layer, cat, rocket, burst))
    await new Promise((done) => setTimeout(done, between(180, 900)))
  }
  await Promise.all(flights)
  layer.shows -= 1
  if (layer.shows) return
  layer.classList.add('is-over')
  await layer.animate([{}, { backgroundColor: 'transparent' }], { duration: 600, fill: 'forwards' }).finished.catch(() => {})
  layer.remove()
}

/* ---------- snowballs ---------- */

/** `count` places all over the window, as shares of it: random, but each in a strip of its own, so they don't end up in one corner. */
export function scatter(count, random = Math.random) {
  const strips = Array.from({ length: count }, (_, i) => i)
  for (let i = count - 1; i > 0; i -= 1) {
    const other = Math.floor(random() * (i + 1))
    ;[strips[i], strips[other]] = [strips[other], strips[i]]
  }
  return strips.map((strip) => [0.05 + ((strip + random()) / count) * 0.9, 0.08 + random() * 0.82])
}
/* The cat throws `count` of them, wherever. */
function volley(cat, stage, count, delay = 0) {
  let wait = delay
  for (const [x, y] of scatter(count)) {
    setTimeout(() => stage.isConnected && throwSnowball(cat, stage, [x * window.innerWidth, y * window.innerHeight]), wait)
    wait += between(170, 420)
  }
}

/* How often someone hit the cat itself, for its patience. */
let hitsOnCat = { count: 0, at: 0 }
/* What the visitor's snowball hit: the cat minds, or has a word to say about it. */
function answer(cat, stage, { kind }) {
  if (kind !== 'cat') return void (kind !== 'snowcat' && catNotice('snowball-hit', { kind }))
  const now = Date.now()
  const times = now - hitsOnCat.at < 30_000 ? hitsOnCat.count + 1 : 1
  hitsOnCat = { count: times % 3, at: now }
  startle(cat, 0.12 + times * 0.06)
  emote(stage, ['Face Surprise Emoji', 'Face Cold Emoji', 'Face Mad Emoji'][times - 1])
  catNotice('snowball-hit', { kind, times })
  const buried = snowOn(cat, times)
  // Enough is enough: it throws back.
  if (times === 3) volley(cat, stage, 7, buried + 600)
}

/** The cat throws one at `x`, `y` in the window, spinning on a high curve like in the game. It bursts there, slides down a bit and melts. `aimed`: by the visitor, who may hit something. */
export async function throwSnowball(cat, stage, [x, y], { aimed = false } = {}) {
  const [[snowball], splats] = await Promise.all([effect('Snowball'), effect('SnowballSplat')])
  if (isCalm() || !snowball || !splats.length || !stage.isConnected) return
  const box = cat.getBoundingClientRect()
  const from = [box.left + box.width / 2 - x, box.top - y]
  const layer = overWindow('div', 'cat-snowball')
  layer.style.cssText = `left:${x}px;top:${y}px`
  // At least a small lob, also onto its own head.
  const far = Math.hypot(...from) || 1
  const high = (130 + 170 * Math.min(1, far / 700)) * between(0.8, 1.25)
  const aside = between(-120, 120)
  const over = [from[0] / 2 - (from[1] / far) * aside, from[1] / 2 + (from[0] / far) * aside - high]
  const turn = between(540, 900) * (Math.random() < 0.5 ? -1 : 1)
  const place = (element, picture, size) => {
    element.style.cssText = `width:${size}px;height:${size}px;margin:${-size / 2}px;background-image:url("${picture.src}")`
    return element
  }
  // The ball itself is a good quarter of its picture; it gets bigger on its way to you.
  const ball = place(node(layer, 'cat-snowball__picture'), snowball, box.width * 0.85)
  startle(cat, 0.12)
  await ball
    .animate(
      frames(30, (u) => {
        const [left, top] = [0, 1].map((i) => (1 - u) ** 2 * from[i] + 2 * (1 - u) * u * over[i])
        return { transform: `translate(${left}px, ${top}px) rotate(${turn * u}deg) scale(${mix(0.65, 1.2, u)})` }
      }),
      { duration: between(400, 520), fill: 'forwards' },
    )
    .finished.catch(() => {})
  ball.remove()
  splash([x, y], box.width / 120)
  const target = targetAt([x, y], cat)
  if (target) {
    takeHit(target, [x, y], aimed)
    if (aimed) answer(cat, stage, target)
  }
  // The splat sticks to the page, unless what was hit doesn't scroll along.
  const stuck = target && isPinned(target.element) ? layer : overWindow('div', 'cat-snowball', 'page')
  if (stuck !== layer) {
    layer.remove()
    stuck.style.cssText = `left:${x}px;top:${y + window.scrollY}px`
  }
  const splat = place(node(stuck, 'cat-snowball__picture'), splats[Math.floor(Math.random() * splats.length)], Math.min(140, Math.max(76, box.width * between(0.52, 0.7))))
  const angle = `rotate(${Math.round(Math.random() * 360)}deg)`
  await splat
    .animate(
      [
        { transform: `${angle} scale(0.35)`, opacity: 1, easing: OUT },
        { transform: `${angle} scale(1.08)`, opacity: 1, offset: 0.04 },
        { transform: angle, opacity: 1, offset: 0.08 },
        { transform: `translateY(12px) ${angle}`, opacity: 1, offset: 0.6 },
        { transform: `translateY(20px) ${angle}`, opacity: 0 },
      ],
      { duration: 2000, fill: 'forwards' },
    )
    .finished.catch(() => {})
  stuck.remove()
}

let unlock = null
/** Locks the snowball: every press throws exactly one there, until it's picked again (or anything else in the emoji bar), Escape or a right click. `onChange` hears whether it's locked. */
export async function aimSnowball(cat, stage, onChange) {
  if (unlock) return unlock()
  const [[ring], [paw]] = await Promise.all([effect('TargetNoPaw'), effect('PawTarget')])
  if (unlock) return
  const layer = node(document.body, 'cat-aim')
  const target = node(layer, 'cat-aim__target')
  // The crosshair turns around the paw, which stays still.
  if (paw) target.append(...[ring, paw].filter(Boolean).map((picture) => Object.assign(picture.cloneNode(), { alt: '', className: picture === ring ? 'cat-aim__ring' : '' })))
  else layer.style.cursor = 'crosshair'
  // Until the pointer moves: over the cat.
  const box = stage.getBoundingClientRect()
  const follow = (x, y) => Object.assign(target.style, { left: `${x}px`, top: `${y}px` })
  follow(box.left + box.width / 2, box.top - 40)
  const onKey = (event) => {
    if (event.key !== 'Escape') return
    event.stopPropagation()
    stop()
  }
  const stop = () => {
    unlock = null
    layer.remove()
    document.removeEventListener('keydown', onKey, true)
    onChange(false)
  }
  unlock = stop
  onChange(true)
  // The layer covers the emoji bar too.
  const buttonAt = ({ clientX, clientY }) => document.elementsFromPoint(clientX, clientY).map((element) => element.closest('.cat-emotes button, .cat-button--emotes')).find(Boolean)
  document.addEventListener('keydown', onKey, true)
  layer.addEventListener('pointermove', (event) => {
    follow(event.clientX, event.clientY)
    layer.classList.toggle('is-over-bar', Boolean(buttonAt(event)))
  })
  layer.addEventListener('contextmenu', (event) => {
    event.preventDefault()
    stop()
  })
  // On the press, so quick clicking and a moving hand don't lose any.
  layer.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || buttonAt(event)) return
    if (stage.isConnected) throwSnowball(cat, stage, [event.clientX, event.clientY], { aimed: true })
    else stop()
  })
  // The bar's buttons on the click: nothing below gets it then.
  layer.addEventListener('click', (event) => {
    const button = buttonAt(event)
    // The second half of a double click on the snowball isn't meant to unlock it.
    if (!button || event.detail > 1) return
    stop()
    if (!button.matches('[aria-pressed="true"]')) button.click()
  })
}

/* ---------- now and then, just because ---------- */

const DUE_KEY = 'homesite:cat-mischief'
const MINUTE = 60_000

/** What it's up to on this day: rockets on New Year's Eve, snowballs in winter. */
export const mischiefOf = (date = new Date()) => (isFireworksNight(date) ? 'rockets' : isWinter(date) ? 'snowballs' : null)
/** How long until the next time (ms). */
export const mischiefGap = (kind, random = Math.random) => (kind === 'rockets' ? 3 + random() * 5 : 10 + random() * 20) * MINUTE

/** Every few seconds while someone is there: does something if it's time. `notice` tells the cat's brain about a prank. */
export function mischief(cat, stage, { pose, notice }) {
  const kind = mischiefOf()
  if (!kind || isCalm()) return
  let due = 0
  try {
    due = Number(localStorage.getItem(DUE_KEY))
  } catch {
    return // storage blocked: it couldn't tell when the last time was
  }
  const now = Date.now()
  const gap = mischiefGap(kind)
  // Not in the first moments of a page, also when the last time was days ago.
  if (due && now < due && due - now < 31 * MINUTE) return
  localStorage.setItem(DUE_KEY, String(now + (!due || performance.now() < 30_000 ? gap / 3 : gap)))
  if (!due || performance.now() < 30_000) return
  if (kind === 'rockets') return void fireworks(cat, stage, { count: 1 + Math.floor(Math.random() * 4), tap: pose })
  prank(cat, stage)
  notice('prank')
}

/** Snowballs at the screen: one to three, now and then a whole volley. */
export async function prank(cat, stage, { count = Math.random() < 0.25 ? 6 : 1 + Math.floor(Math.random() * 3) } = {}) {
  await loadArt('Face Cheeky Emoji', 'Face Giggle Emoji')
  volley(cat, stage, count)
  emote(stage, count > 1 ? 'Face Cheeky Emoji' : 'Face Giggle Emoji', { delay: 900 + count * 300 })
}
