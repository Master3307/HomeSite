import { dust, isCalm, land, node, puff } from './catEntrance.js'

/*
 * In winter the lobby cat builds a snow cat next to itself when nobody has
 * touched anything for a while, and shows it when someone is back. It melts a
 * little later, or falls apart when the cat goes somewhere else. Three clicks
 * smash it: a crack, then an ear and an arm, then all of it.
 */

const QUIET_MS = [90_000, 300_000] // how long nobody must be there: somewhere in between, another time each time
const CHECK_MS = 3000
const MELT_AFTER_MS = 30_000
const BUILDING_MS = 7600

/** December to February. */
export const isSnowy = (date = new Date()) => [11, 0, 1].includes(date.getMonth())
export const quietTime = (random = Math.random) => QUIET_MS[0] + random() * (QUIET_MS[1] - QUIET_MS[0])

const SCARVES = ['#d9534f', '#4f8fd1', '#e0a43a', '#5aa66a']
const HEAD = 'M32 45C29 34 30 23 33 13C34 9 38 9 41 12L51 22C57 20 65 20 71 22L80 11C83 8 87 9 88 13C90 23 90 34 88 45C91 60 79 69 60 69C41 69 29 60 32 45Z'
const HEAD_BROKEN = HEAD.replace('C29 34 30 23 33 13C34 9 38 9 41 12L51 22', 'C30.5 39 30 33 30.5 28L35 30L38 24.5L43 26.5L46 20.5L51 22')
const TWIG_LEFT = '<path class="twig" d="M24 84L6 70M13 75.5L5 78M12 74.5L13 65"/>'
const TWIG_RIGHT = '<path class="twig" d="M96 84L114 68M107 74L116 77M108 73L106 63"/>'
const CARROT = '<path class="carrot" d="M57 44.5C60 42 63 43 77 48.5C65 51 58 51 57 44.5Z"/>'
const SCARF = '<path class="scarf" d="M75 73L87 95L76 99L66 77Z"/><path class="scarf" d="M33 62C46 71 75 71 88 61C92 65 91 71 88 74C75 81 46 82 34 75C30 71 30 66 33 62Z"/>'
const DRAWING = `<svg viewBox="0 0 120 126" focusable="false">
  <g data-part="pile"><path class="snow" d="M5 123C8 113 20 115 29 110C44 104 78 104 91 110C101 114 112 114 116 123Z"/></g>
  <g data-part="body">
    <path class="snow" d="M60 60C84 59 100 74 100 93C100 111 85 118 60 118C35 118 20 111 20 93C20 75 36 61 60 60Z"/>
    <path class="shade" d="M22 97C29 108 45 111 62 110C80 110 93 105 98 95C98 110 84 116 60 116C37 116 23 110 22 97Z"/>
    <path class="coal" d="M58 83h4.6v4.4h-4.6zM57.6 96h4.8v4.6h-4.8z"/>
  </g>
  <g data-part="arms">${TWIG_LEFT}${TWIG_RIGHT}</g>
  <g data-part="head">
    <path class="snow" d="${HEAD}"/>
    <path class="shade" d="M33 51C38 62 49 64 61 64C74 64 83 61 87 50C89 61 78 67 60 67C43 67 33 61 33 51Z"/>
  </g>
  <g data-part="face">
    <path class="coal" d="M43.5 40a3.3 3.5 0 1 0 6.6 0a3.3 3.5 0 1 0 -6.6 0M70 40a3.3 3.5 0 1 0 6.6 0a3.3 3.5 0 1 0 -6.6 0"/>
    <path class="smile" d="M51 53C52 57.5 58 57.5 59.5 53C61 57.5 67 57.5 68.5 53"/>
    ${CARROT}
  </g>
  <g data-part="scarf">${SCARF}</g>
  <path class="crack" data-hit="1" d="M25 80L34 84L31 91L41 96"/>
  <path class="crack" data-hit="2" d="M88 24L82 27L85 32L79 34M48 117L53 109L47 105L52 98"/>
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
/* A lump of snow, never the same shape. */
function lump(x, y, radius) {
  const corners = Array.from({ length: 7 }, (_, index) => {
    const angle = (index / 7) * Math.PI * 2
    const far = radius * between(0.72, 1.12)
    return `${(x + Math.cos(angle) * far).toFixed(1)} ${(y + Math.sin(angle) * far).toFixed(1)}`
  })
  return `<path class="snow" stroke-width="${radius > 4 ? 3 : 1.8}" d="M${corners.join('L')}Z"/>`
}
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
function spotFor(stage, size, prefer) {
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
const startle = (cat, height) =>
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
export function buildSnowCat(cat, stage, { tap, onHit, prefer = 1 }) {
  const width = stage.offsetWidth
  const size = width * (stage.closest('.cat-home--cozy') ? 0.5 : 0.6)
  const spot = spotFor(stage, size, prefer)
  if (!spot) return null
  const [x, under] = spot
  const figure = node(stage, 'snow-cat snow-art')
  figure.style.cssText = `width:${size}px;left:${width / 2 + x - size / 2}px;bottom:${-under}px;--scarf:${SCARVES[Math.floor(Math.random() * SCARVES.length)]}`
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
  const add = (part, delay, duration, from) =>
    figure.querySelector(`[data-part="${part}"]`).animate(
      [
        { transform: from, opacity: 0 },
        { opacity: 1, offset: 0.12 },
        { transform: 'scale(1.07, 0.92)', offset: 0.72 },
        { transform: 'scale(0.98, 1.03)', offset: 0.88 },
        { transform: 'none', opacity: 1 },
      ],
      { duration, delay, easing: 'ease-out', fill: 'backwards' },
    )
  add('pile', 200, 1000, 'scale(0.3, 0)')
  pat(100, 1300, 0.08)
  add('body', 1500, 1500, 'scale(0.25)')
  pat(1500, 3000, 0.35)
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
    rest.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;--scarf:${figure.style.getPropertyValue('--scarf')}`
    setTimeout(() => rest.remove(), 2600)
    return rest
  }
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
    } else if (hits === 2) {
      figure.querySelector('[data-part="head"] .snow').setAttribute('d', HEAD_BROKEN)
      figure.querySelector('.twig').remove()
      fling(rest, unit, '<path class="snow" d="M30.5 28L35 30L38 24.5L43 26.5L46 20.5L51 22L41 12C38 9 34 9 33 13C31.5 18 30.7 23 30.5 28Z"/>', [40, 20], [-22, 190], -300)
      fling(rest, unit, TWIG_LEFT, [14, 75], [-16, 110], -100)
      lumps(rest, unit, 12, spotHit, 8, [1.8, 5], 160)
      startle(cat, 0.14)
    } else {
      figure.classList.add('is-smashed')
      const cloudy = node(rest, 'cat-cloud snow-cat__flakes')
      cloudy.style.bottom = '35%'
      for (let i = 0; i < 13; i += 1) {
        // The first few fill the middle.
        const far = i < 4 ? 0.2 : 0.5
        const angle = (i / (i < 4 ? 4 : 9)) * Math.PI * 2
        puff(cloudy, size * (i < 4 ? 0.55 : between(0.3, 0.46)), [Math.cos(angle) * size * far, Math.sin(angle) * size * far * 0.68], 1.3, { duration: between(480, 700) })
      }
      lumps(rest, unit, 14, [60, 88], 26, [5, 12], 190)
      lumps(rest, unit, 10, [60, 42], 18, [4, 10], 220)
      lumps(rest, unit, 18, [60, 66], 30, [1.5, 3.4], 280)
      fling(rest, unit, CARROT, [67, 47], [120, 250], 700)
      fling(rest, unit, SCARF, [61, 70], [-40, 230], -160)
      fling(rest, unit, TWIG_RIGHT, [105, 74], [130, 170], 330)
      startle(cat, 0.3)
      // Furious.
      for (let i = 0; i < 12; i += 1) at(750 + i * 80, () => tap?.(['left', 'up', 'right', 'up'][i % 4]))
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

/** Watches for quiet times. `onBack` is called when someone sees the finished snow cat, `onHit(1 | 2 | 3)` when they hit it. Returns how to stop. */
export function watchForSnow(cat, stage, { tap, prefer, onBack, onHit }) {
  let last = Date.now()
  let quiet = quietTime()
  let mouse = ''
  let snow = null
  let ready = false
  let greeted = false
  let melting = 0
  const host = () => stage.closest('.cat-host')

  const back = () => {
    if (!ready || greeted) return
    greeted = true
    onBack()
    meltLater()
  }
  const meltLater = () => {
    clearTimeout(melting)
    melting = setTimeout(() => {
      snow?.melt()
      snow = null
    }, MELT_AFTER_MS)
  }
  const wasHit = (hits) => {
    if (hits < 3) meltLater()
    onHit(hits)
  }
  const crumble = () => {
    clearTimeout(melting)
    snow?.crumble()
    snow = null
  }
  const onInput = (event) => {
    if (event.type === 'pointermove') {
      // The page moving under a resting mouse also sends this.
      const at = `${event.screenX},${event.screenY}`
      if (at === mouse) return
      const first = !mouse
      mouse = at
      if (first) return
      if (snow && host()?.matches('.is-dragged')) return crumble()
    }
    last = Date.now()
    quiet = quietTime()
    if (document.visibilityState === 'visible') back()
  }
  const check = () => {
    if (snow || document.visibilityState !== 'visible' || Date.now() - last < quiet || !isSnowy() || isCalm()) return
    if (cat.hasAttribute('data-moving') || !cat.querySelector('img') || document.querySelector('dialog[open]')) return
    ready = false
    greeted = false
    const mine = buildSnowCat(cat, stage, { tap, prefer, onHit: wasHit })
    // No room here: another try later.
    if (!mine) return void (last = Date.now())
    snow = mine
    mine.done.then(() => {
      if (snow !== mine) return
      ready = true
      if (Date.now() - last < quiet) back()
    })
  }
  const INPUTS = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']
  INPUTS.forEach((type) => window.addEventListener(type, onInput, { capture: true, passive: true }))
  document.addEventListener('visibilitychange', onInput)
  // It goes home, or away.
  stage.addEventListener('cat-moves', crumble)
  const timer = setInterval(check, CHECK_MS)
  return () => {
    clearInterval(timer)
    crumble()
    INPUTS.forEach((type) => window.removeEventListener(type, onInput, { capture: true }))
    document.removeEventListener('visibilitychange', onInput)
    stage.removeEventListener('cat-moves', crumble)
  }
}
