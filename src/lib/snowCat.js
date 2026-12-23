import { dust, floatUp, land, node, puff } from './catMoves.js'
import { art, emote, loadArt, poof } from './catProps.js'

/*
 * In winter the lobby cat builds a snow cat next to itself while nobody is
 * there (lib/catAway.js), and shows it when someone is back. It melts a little
 * later, or falls apart when the cat goes somewhere else. Three clicks
 * smash it: a crack, then an ear and an arm, then all of it. That one it pays
 * back with a snowball.
 */

const BUILDING_MS = 7600

/** December to February. */
export const isSnowy = (date = new Date()) => [11, 0, 1].includes(date.getMonth())

/*
 * Drawn like the game's own snow cat emoji, but in pieces: one outline around
 * all of it (`edge`, under every fill), nothing between the parts.
 */
const BODY = 'M30 58C23 71 20 82 20.5 91C22 107 35 116 55 116.5H68C88 116 102 104 102 87C102 79 98 70 92 58Z'
const HEAD_FROM = 'M28.2 32C27 39 27 46 30 57C45 66 75 66 91 57C92 46 92 39 91.3 32C91 27 94.5 22 94.7 17C95 12 94.5 10 92 10C86 10.5 81 12 76 14.3C66 12.8 54 12.8 45.3 14.3'
const HEAD = `${HEAD_FROM}C40 12 34 9.5 28 9C25.5 9 25.5 12 25.5 16C26 22 28.5 27 28.2 32Z`
const BREAK = 'L41 18L38 15.5L35 21L31 20.5L31.5 26L28.2 32'
const HEAD_BROKEN = `${HEAD_FROM}${BREAK}Z`
const EAR = 'M28.2 32L31.5 26L31 20.5L35 21L38 15.5L41 18L45.3 14.3C40 12 34 9.5 28 9C25.5 9 25.5 12 25.5 16C26 22 28.5 27 28.2 32Z'
const SCARF_ROUND = 'M22 56C22 54 24 53 27 54C45 61.5 72 60 92 51.5C95 50 97.5 50.5 97.5 53C97.5 58 98 63 98.7 67C99 70 97 72 94 74C75 86.5 45 88 24 75C21.5 73 21.5 71 21.7 68C22.3 64 22 60 22 56Z'
const SCARF_END = 'M69 80L92 74C93 82 95 89 96.3 95C96.5 98.5 95 100.5 92 102.5L84.5 107C81 108 78.5 107.5 77.8 104.5C76 96 74 90 69 80Z'
const TWIG_LEFT = '<path class="twig" d="M24 87L11 74.5L5 64M11.5 76.5L3.5 77.5"/>'
const TWIG_RIGHT = '<path class="twig" d="M101 77L111 66.5L110 53.5M111 66.5L117.5 63"/>'
const BUTTON = '<ellipse class="coal" cx="59" cy="90.5" rx="5" ry="4"/>'
const SCARF = `<path class="scarf" d="${SCARF_END}"/><path class="scarf-shade" d="M69 80L92 74L93.2 81.5C87 84 80 87 74 90Z"/><path class="scarf" d="${SCARF_ROUND}"/><path class="fold" d="M28.8 66C31 67.2 33.5 68.3 35.6 69.3M77 70C83 68.5 88 66.5 92 63.5"/>`
const DRAWING = `<svg viewBox="0 0 120 126" focusable="false">
  <g data-part="pile"><path class="edge" d="M10 118C13 109 23 112 31 108C45 103 77 103 90 108C99 112 108 110 111 118Z"/><path class="snow" d="M10 118C13 109 23 112 31 108C45 103 77 103 90 108C99 112 108 110 111 118Z"/></g>
  <g data-part="arms">${TWIG_RIGHT}</g>
  <path data-part="body" class="edge" d="${BODY}"/>
  <path data-part="head" class="edge skull" d="${HEAD}"/>
  <path data-part="scarf" class="edge" d="${SCARF_ROUND}"/>
  <g data-part="body">
    <path class="snow" d="${BODY}"/>
    <path class="shade" d="M24 74C21 82 20 88 20.5 93C22 108 35 116 55 116.5H68C82 116 92 110 98 100C86 110 70 112.5 58 112C42 111 32 102 31.5 92C31 86 32 82 33 79Z"/>
    ${BUTTON}<ellipse class="coal" cx="60.5" cy="105" rx="5" ry="4.1"/>
  </g>
  <g data-part="arms">${TWIG_LEFT}</g>
  <g data-part="head">
    <path class="snow skull" d="${HEAD}"/>
    <path class="ice ear" d="M29 16.5C29 14.8 35 14 40.3 18.5L34 27C32 28.5 30.5 24 29 16.5Z"/>
    <path class="ice" d="M79.7 18.5C84 14.8 90 14 90.2 16C90.2 21 89 26.5 87.5 27C86 27 82 21.5 79.7 18.5Z"/>
  </g>
  <g data-part="face">
    <ellipse class="coal" cx="36.4" cy="44" rx="4.6" ry="5.8"/><ellipse class="coal" cx="81.2" cy="43.2" rx="4.6" ry="5.8"/>
    <path class="smile" d="M50.4 48.8C52.5 52.4 58 52.4 60 47.6C62 52 68 51.8 70 46.8"/>
  </g>
  <g data-part="scarf">${SCARF}</g>
  <path class="crack" data-hit="1" d="M22 96L31 93L33 100L43 98L46 104"/>
  <path class="crack" data-hit="2" d="M92 30L85 28L82 33L75 29M99 92L91 91"/>
</svg>`

/* A piece of the drawing flies off its middle [x, y] (in the drawing's units, `speed` per second), falls onto the ground and is gone. */
const GRAVITY = 620
function fling(rest, unit, piece, [x, y], [across, up], turn) {
  const falling = (up + Math.sqrt(up * up + 2 * GRAVITY * Math.max(0, 120 - y))) / GRAVITY
  const duration = falling * 1000 + 700
  const frames = Array.from({ length: 15 }, (_, index) => {
    const time = (index / 14) * falling
    return {
      transform: `translate(${across * time * unit}px, ${(GRAVITY * time * time * 0.5 - up * time) * unit}px) rotate(${(turn * index) / 14}deg)`,
      offset: (time * 1000) / duration,
    }
  })
  const picture = node(rest, 'snow-cat__piece')
  picture.innerHTML = `<svg viewBox="0 0 120 126">${piece}</svg>`
  picture.style.transformOrigin = `${(x / 120) * 100}% ${(y / 126) * 100}%`
  const last = frames.at(-1)
  picture.animate([...frames, { ...last, offset: 1 - 250 / duration }, { transform: `${last.transform} scale(0)`, offset: 1 }], { duration, fill: 'forwards' })
}
const between = (from, to) => from + Math.random() * (to - from)
/** A lump of snow as a path, never the same shape. */
export function lumpShape(x, y, radius) {
  const corners = Array.from({ length: 7 }, (_, index) => {
    const angle = (index / 7) * Math.PI * 2
    const far = radius * between(0.72, 1.12)
    return `${(x + Math.cos(angle) * far).toFixed(1)} ${(y + Math.sin(angle) * far).toFixed(1)}`
  })
  return `M${corners.join('L')}Z`
}
const lump = (x, y, radius) => `<path class="snow piece" stroke-width="${radius > 4 ? 8 : 5}" d="${lumpShape(x, y, radius)}"/>`
function lumps(rest, unit, count, [x, y], spread, [small, big], speed) {
  for (let i = 0; i < count; i += 1) {
    const at = [x + between(-spread, spread), y + between(-spread, spread)]
    fling(rest, unit, lump(...at, between(small, big)), at, [between(-speed, speed), between(0.3, 1.2) * speed], between(-400, 400))
  }
}

/* What cuts things off around the cat: the window, and boxes that hide what sticks out. */
function roomAround(stage) {
  const room = { left: 0, right: document.documentElement.clientWidth, top: 0, bottom: window.innerHeight }
  for (let element = stage.parentElement; element && element !== document.body; element = element.parentElement) {
    if (getComputedStyle(element).overflowX === 'visible') continue
    const box = element.getBoundingClientRect()
    room.left = Math.max(room.left, box.left)
    room.right = Math.min(room.right, box.right)
    room.top = Math.max(room.top, box.top)
    room.bottom = Math.min(room.bottom, box.bottom)
  }
  return room
}

/* Where it can stand: [its middle from the cat's middle, how far below the cat's line], or null. In a home it stands on the floor in front of the bed. */
export function spotFor(stage, size, prefer) {
  const home = stage.closest('.cat-home--cozy')
  const cat = stage.getBoundingClientRect()
  const under = home ? home.getBoundingClientRect().bottom - cat.bottom - 2 : 0
  const room = roomAround(stage)
  const middle = (cat.left + cat.right) / 2
  if (cat.bottom + under > room.bottom + 4 || cat.bottom + under - size * 1.05 < room.top) return null
  const far = cat.width * (home ? 0.72 : 0.86)
  const side = [prefer, -prefer].find((way) => middle + way * far - size / 2 >= room.left && middle + way * far + size / 2 <= room.right)
  return side ? [side * far, under] : null
}

/* The cat jumps with fright, `height` in shares of its width. */
export const startle = (cat, height) =>
  cat.firstElementChild.animate(
    [
      { transform: 'none', easing: 'ease-out' },
      { transform: 'scale(1.08, 0.86)', offset: 0.14, easing: 'ease-out' },
      { transform: `translateY(${-height * cat.offsetWidth}px) scale(0.95, 1.07)`, offset: 0.44, easing: 'ease-in' },
      { transform: 'scale(1.07, 0.9)', offset: 0.78, easing: 'ease-out' },
      { transform: 'none' },
    ],
    { duration: 380 + height * 500 },
  )

/** Builds it next to the cat. Returns { done (a promise), melt, crumble }, or null when there's no room. `tap(left | right | up)` moves the cat's paws, `onHit(1 | 2 | 3)` is called when someone hits it. */
export function buildSnowCat(cat, stage, { tap, onHit, onRevenge, prefer = 1 }) {
  const width = stage.offsetWidth
  const size = width * (stage.closest('.cat-home--cozy') ? 0.5 : 0.6)
  const spot = spotFor(stage, size, prefer)
  if (!spot) return null
  const [x, under] = spot
  const figure = node(stage, 'snow-cat snow-art')
  figure.style.cssText = `width:${size}px;left:${width / 2 + x - size / 2}px;bottom:${-under}px`
  figure.innerHTML = DRAWING
  const unit = size / 120
  const timers = []
  const at = (delay, action) => timers.push(setTimeout(action, delay))
  let gone = false
  const remove = () => {
    if (gone) return
    gone = true
    timers.forEach(clearTimeout)
    tap?.('up')
    figure.remove()
  }

  // Patting snow into shape: both paws in turn, snow flying up at `height` (shares of its size).
  const pat = (from, to, height) => {
    for (let time = from, i = 0; time < to; time += 170, i += 1) {
      at(time, () => tap?.(['left', 'up', 'right', 'up'][i % 4]))
      if (i % 3 === 0) {
        at(time, () => {
          const box = node(figure, 'cat-cloud snow-cat__flakes')
          box.style.bottom = `${height * 100}%`
          for (const side of [-1, 1]) puff(box, size * (0.1 + Math.random() * 0.08), [side * size * (0.3 + Math.random() * 0.25), -size * Math.random() * 0.25], 1.25, { duration: 520 })
          setTimeout(() => box.remove(), 700)
        })
      }
    }
    at(to, () => tap?.('up'))
  }
  // A piece turns up: pushed into shape, or put on top from above.
  const add = (part, delay, duration, from) => {
    for (const piece of figure.querySelectorAll(`[data-part="${part}"]`)) {
      piece.animate(
        [
          { transform: from, opacity: 0 },
          { opacity: 1, offset: 0.12 },
          { transform: 'scale(1.07, 0.92)', offset: 0.72 },
          { transform: 'scale(0.98, 1.03)', offset: 0.88 },
          { transform: 'none', opacity: 1 },
        ],
        { duration, delay, easing: 'ease-out', fill: 'backwards' },
      )
    }
  }
  add('pile', 200, 1000, 'scale(0.3, 0)')
  pat(100, 1300, 0.08)
  add('body', 1500, 1500, 'scale(0.25)')
  pat(1500, 3000, 0.35)
  at(2200, () => figure.classList.add('has-body'))
  add('head', 3400, 1200, 'scale(0.25)')
  pat(3400, 4600, 0.7)
  add('arms', 5000, 380, 'scale(0.2)')
  add('face', 5500, 380, 'translateY(-6px) scale(0.6)')
  add('scarf', 6100, 520, 'translateY(-26px) scale(1.2)')
  for (const delay of [5000, 5500, 6100]) at(delay, () => land(cat, 0, 0.5))
  // Proud of it.
  at(6900, () => land(cat, 0, 0.9))

  // Pieces fly over everything, from where it stands.
  const loose = () => {
    const box = figure.getBoundingClientRect()
    const rest = node(document.body, 'snow-cat__rest snow-art')
    rest.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`
    setTimeout(() => rest.remove(), 2600)
    return rest
  }
  loadArt('Face Surprise Emoji', 'Face Fear Emoji', 'Face Scream Emoji', 'Face Mad Emoji', 'Heart Broken Emoji')
  let hits = 0
  const hit = (event) => {
    // Not the cat's: no petting, no dragging.
    event.stopPropagation()
    if (event.type !== 'pointerdown' || event.button || hits === 3 || !figure.matches('.is-ready')) return
    hits += 1
    figure.dataset.hits = hits
    const box = figure.getBoundingClientRect()
    const spotHit = [Math.min(100, Math.max(20, (event.clientX - box.left) / unit)), Math.min(110, Math.max(15, (event.clientY - box.top) / unit))]
    const rest = loose()
    if (hits < 3) {
      const lean = hits * 5
      figure.animate([{ transform: 'none' }, { transform: `rotate(${lean}deg)` }, { transform: `rotate(${-lean * 0.6}deg)` }, { transform: `rotate(${lean * 0.3}deg)` }, { transform: 'none' }], { duration: 420, easing: 'ease-out' })
    }
    if (hits === 1) {
      lumps(rest, unit, 6, spotHit, 4, [1.5, 3.2], 110)
      startle(cat, 0.05)
      emote(stage, 'Face Surprise Emoji')
    } else if (hits === 2) {
      for (const skull of figure.querySelectorAll('.skull')) skull.setAttribute('d', HEAD_BROKEN)
      figure.querySelectorAll('.twig')[1].remove()
      fling(rest, unit, `<path class="snow piece" d="${EAR}"/>`, [34, 20], [-22, 190], -300)
      fling(rest, unit, TWIG_LEFT, [14, 75], [-16, 110], -100)
      lumps(rest, unit, 12, spotHit, 8, [1.8, 5], 160)
      startle(cat, 0.14)
      emote(stage, 'Face Fear Emoji')
    } else {
      figure.classList.add('is-smashed')
      poof(rest, 0, [0, size * 0.1], size * 1.15)
      lumps(rest, unit, 14, [60, 88], 26, [5, 12], 190)
      lumps(rest, unit, 10, [60, 42], 18, [4, 10], 220)
      lumps(rest, unit, 18, [60, 66], 30, [1.5, 3.4], 280)
      fling(rest, unit, BUTTON, [59, 90], [130, 270], 700)
      fling(rest, unit, `<path class="edge" d="${SCARF_ROUND}"/><path class="edge" d="${SCARF_END}"/>${SCARF}`, [61, 70], [-40, 230], -160)
      fling(rest, unit, TWIG_RIGHT, [105, 74], [130, 170], 330)
      startle(cat, 0.3)
      emote(stage, 'Face Scream Emoji')
      emote(stage, 'Face Mad Emoji', { delay: 1120 })
      const heart = art(rest, 'Heart Broken Emoji', size * 0.46, 'snow-cat__heart')
      if (heart) floatUp(heart, { rise: size * 0.85, duration: 1500, delay: 650 })
      // Furious.
      for (let i = 0; i < 12; i += 1) at(750 + i * 80, () => tap?.(['left', 'up', 'right', 'up'][i % 4]))
      at(1900, () => onRevenge?.([event.clientX, event.clientY]))
      // Only the pile is left, for a moment.
      at(2600, () => (figure.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, fill: 'forwards' }).onfinish = remove))
    }
    onHit?.(hits)
  }
  figure.addEventListener('pointerdown', hit)
  figure.addEventListener('click', hit)
  at(BUILDING_MS, () => figure.classList.add('is-ready'))

  return {
    done: new Promise((resolve) => at(BUILDING_MS, resolve)),
    melt() {
      if (gone || hits === 3) return
      figure.classList.remove('is-ready')
      figure.animate(
        [
          { transform: 'none', opacity: 1, easing: 'ease-in' },
          { transform: 'scale(1.08, 0.72)', opacity: 1, offset: 0.45 },
          { transform: 'scale(1.3, 0.14)', opacity: 0.9, offset: 0.88 },
          { transform: 'scale(1.36, 0.06)', opacity: 0 },
        ],
        { duration: 5200, fill: 'forwards' },
      ).onfinish = remove
    },
    crumble() {
      if (gone) return
      const rest = loose()
      if (hits < 3) lumps(rest, unit, 12, [60, 80], 26, [4, 10], 90)
      dust(rest, 0)
      remove()
    },
  }
}
