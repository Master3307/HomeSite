import { PART_OFFSETS } from '../../shared/bongo-design.mjs'
import { findPerches } from './catPerch.js'
import { isLight, isPinned, overWindow, sharpness } from './catMoves.js'
import { layerUrl } from './catProps.js'
import { lumpShape, startle } from './snowCat.js'
import { followCards, leaveSnow } from './snowPile.js'

/*
 * What a snowball does where it hits (lib/catEffects.js): snow flies off like
 * when the snow cat is smashed. Most of it lands on cards, buttons and pictures
 * or bounces off them and melts there; the rest falls in front of them to the
 * window's bottom. The window's edges stop all of it.
 */

const between = (from, to) => from + Math.random() * (to - from)
const GRAVITY = 1000
const SMALL = '#root :is(button, img, input, textarea, video, [role="button"])'

/* Everything snow can land on, as { left, right, top, bottom } in the window; `pinned`: how far the page was scrolled, for what doesn't scroll along. */
function solidsInView() {
  const elements = new Set([...findPerches().map(({ element }) => element), ...document.querySelectorAll(SMALL)])
  const [right, bottom] = [document.documentElement.clientWidth, window.innerHeight]
  return [...elements].flatMap((element) => {
    if (element.closest('.cat-host')) return []
    const box = element.getBoundingClientRect()
    const near = box.width >= 24 && box.bottom > 0 && box.top < bottom && box.right > 0 && box.left < right
    return near && element.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) !== false ? [{ left: box.left, right: box.right, top: box.top, bottom: box.bottom, pinned: isPinned(element) ? window.scrollY : null }] : []
  })
}

/**
 * Moves one piece ({ x, y, vx, vy, solid, still }) on by `time` seconds, on the
 * page. None gets out of the window (`edge`); a solid one doesn't get into the
 * `boxes` it wasn't in already, either. What touched the window's bottom or
 * something that doesn't scroll is `held` by the window: it goes along when the
 * page is scrolled `edge.by` px, to `edge.scroll`. The bottom coming up at
 * `edge.push` px a second throws it up, each piece as high as its `spring`.
 */
export function fly(piece, time, boxes, edge) {
  if (piece.held) piece.y += edge.by ?? 0
  const kick = Math.min(900, (edge.push ?? 0) * 0.5) * (piece.spring ?? 1)
  if (piece.still) {
    if (piece.on) return
    piece.y = edge.bottom
    if (kick < 60) return
    piece.still = false
  }
  let [x, y] = [piece.x, piece.y]
  piece.vy += GRAVITY * time
  piece.x += piece.vx * time
  piece.y += piece.vy * time
  if (piece.x < edge.left || piece.x > edge.right) {
    piece.x = Math.min(edge.right, Math.max(edge.left, piece.x))
    piece.vx *= -0.35
  }
  if (piece.y < edge.top) {
    piece.y = edge.top
    piece.vy = 0
  } else if (piece.y >= edge.bottom) {
    y = piece.y = edge.bottom
    piece.still = kick < 60 && piece.vy < 260
    piece.on = null
    piece.held = true
    // From here on it belongs to the window's bottom: no card that is scrolled past picks it up.
    piece.solid = false
    if (kick < 60) {
      piece.vy *= -0.24
      piece.vx *= 0.45
    } else {
      piece.vy = -kick
      piece.vx = between(-90, 90)
    }
  }
  if (!piece.solid || piece.still) return
  for (const box of boxes) {
    const { left, right, pinned } = box
    const down = pinned == null ? 0 : edge.scroll - pinned
    const [top, bottom] = [box.top + down, box.bottom + down]
    const across = piece.x > left && piece.x < right
    const level = piece.y > top && piece.y < bottom
    if (!across || !level) continue
    if (y <= top) {
      piece.y = top
      // Snow hardly bounces: after a small hop it stays.
      piece.still = piece.vy < 260
      piece.on = box
      piece.held = pinned != null
      piece.vy *= -0.24
      piece.vx *= 0.45
    } else if (y >= bottom) {
      piece.y = bottom
      piece.vy *= -0.2
    } else if (x <= left || x >= right) {
      piece.x = x <= left ? left : right
      piece.vx *= -0.35
    }
    if (piece.still) return
  }
}

/* All the snow in the air is drawn on one canvas, in the page's own coordinates, so it scrolls along: as high as the window and a bit more (`SPARE` px above and below, for a quick scroll). What the window holds (`fly`) has a second one that stays where it is. Moved by script, either would trail behind. */
const SPARE = 160
let snow = null
let ground = { at: 0, boxes: [] }
function boxesNow() {
  // Looking at the whole page takes a moment: not for every ball of a quick row.
  if (performance.now() - ground.at > 1500) {
    const down = window.scrollY
    ground = { at: performance.now(), boxes: solidsInView().map((box) => ({ ...box, top: box.top + down, bottom: box.bottom + down })) }
  }
  return ground.boxes
}

/* A few lumps as pictures, drawn once for each size of the cat: pictures are much quicker to draw than outlines. */
let lumps = { key: '', big: [], small: [] }
function lumpsFor(unit, sharp) {
  const key = `${unit.toFixed(2)} ${sharp}`
  if (lumps.key === key) return lumps
  const lump = (from, to) => {
    const radius = between(from, to) * unit
    const line = (radius > 4 * unit ? 3.2 : 2.1) * unit
    const picture = document.createElement('canvas')
    const side = Math.ceil((radius * 1.4 + line) * 2)
    picture.width = picture.height = Math.ceil(side * sharp)
    const brush = picture.getContext('2d')
    brush.scale(picture.width / side, picture.width / side)
    brush.translate(side / 2, side / 2)
    const shape = new Path2D(lumpShape(0, 0, radius))
    Object.assign(brush, { lineWidth: line, lineJoin: 'round', strokeStyle: '#5f4949', fillStyle: '#fff' })
    brush.stroke(shape)
    brush.fill(shape)
    return { radius, picture, side }
  }
  lumps = { key, big: Array.from({ length: 10 }, () => lump(3.6, 6.8)), small: Array.from({ length: 12 }, () => lump(1.3, 3.2)) }
  return lumps
}
const oneOf = (list) => list[Math.floor(Math.random() * list.length)]

/** Snow flies off at `x`, `y` in the window; `unit` is the size of the snow cat's drawing unit (the cat's width / 120). */
export function splash([x, y], unit) {
  const boxes = boxesNow()
  const { big, small } = lumpsFor(unit, sharpness())
  const pieces = Array.from({ length: isLight() ? 14 : 26 }, (_, i) => {
    const angle = between(0, Math.PI * 2)
    const speed = between(80, 360)
    const { radius, picture, side } = oneOf(i < 9 ? big : small)
    return {
      x: x + Math.cos(angle) * radius,
      y: y + window.scrollY + Math.sin(angle) * radius,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 150,
      radius,
      picture,
      side,
      turn: between(0, 6),
      spin: between(-7, 7),
      solid: Math.random() < 0.65,
      still: false,
      spring: between(0.15, 1),
      // How long it lies there: mostly chance, the biggest up to 0.6 s longer.
      left: between(1, 3) + (0.6 * radius) / (6.8 * unit),
      boxes,
    }
  })
  if (snow) return void snow.push(...pieces)
  snow = pieces
  const sheets = [['page', SPARE], ['window', 0]].map(([where, spare]) => {
    const canvas = overWindow('canvas', 'cat-splash', where)
    return { canvas, brush: canvas.getContext('2d'), spare }
  })
  const sharp = sharpness()
  let last = performance.now()
  let [scrolled, peak] = [window.scrollY, 0]
  const draw = (now) => {
    // A tab in the background comes back with a big jump.
    const time = Math.min(0.033, (now - last) / 1000)
    const scroll = window.scrollY
    const by = scroll - scrolled
    // How fast the window's bottom comes up. A scroll starts and ends slowly: its fastest moment counts, once that's over.
    const speed = -by / Math.max(0.008, (now - last) / 1000)
    const faster = speed > peak
    peak = faster ? speed : peak * (1 - 6 * time)
    scrolled = scroll
    last = now
    const [width, height] = [document.documentElement.clientWidth, window.innerHeight]
    for (const { canvas, brush, spare } of sheets) {
      const [from, tall] = [scroll - spare, height + spare * 2]
      const [wide, high] = [Math.round(width * sharp), Math.round(tall * sharp)]
      // Setting a size clears it, too.
      if (canvas.width !== wide || canvas.height !== high) {
        Object.assign(canvas, { width: wide, height: high })
        Object.assign(canvas.style, { width: `${width}px`, height: `${tall}px` })
      }
      if (spare) canvas.style.transform = `translateY(${from}px)`
      brush.setTransform(sharp, 0, 0, sharp, 0, -from * sharp)
      brush.clearRect(0, from, width, tall)
    }
    for (const piece of snow) {
      const edge = piece.radius + 1
      fly(piece, time, piece.boxes, { left: edge, right: width - edge, top: scroll + edge, bottom: scroll + height - 1, scroll, by, push: faster ? 0 : peak })
      if (piece.still) {
        // Some of it stays when it melts, where snow settles (snowPile.js).
        if (piece.left > 0.6 && piece.left - time <= 0.6) leaveSnow(piece.x, piece.y, piece.radius, piece.held)
        piece.left -= time
      }
      else piece.turn += piece.spin * time
      // Melting: it sinks into itself.
      const melted = Math.max(0, Math.min(1, piece.left / 0.6))
      const { brush } = sheets[piece.held ? 1 : 0]
      brush.save()
      brush.translate(piece.x, piece.y - (piece.still ? piece.radius * 0.7 * melted : 0))
      brush.scale(1 + (1 - melted) * 0.4, melted)
      brush.rotate(piece.turn)
      brush.drawImage(piece.picture, -piece.side / 2, -piece.side / 2, piece.side, piece.side)
      brush.restore()
    }
    snow = snow.filter((piece) => piece.left > 0)
    if (snow.length) return void requestAnimationFrame(draw)
    snow = null
    for (const { canvas } of sheets) canvas.remove()
  }
  requestAnimationFrame(draw)
}

/* ---------- snow on the cat ---------- */

/* A picture on the cat's own drawing, `at` its place on the 256 px canvas all its parts share: it moves with the cat. */
function onCat(cat, name, layer, at, mirrored) {
  const drawing = cat.querySelector('.bongo-cat')
  const body = drawing?.querySelector('img')
  const src = layerUrl(name, layer)
  if (!body || !src) return null
  const picture = Object.assign(new Image(), { src, alt: '', draggable: false, className: 'cat-snowed cat-extra' })
  const side = Number.parseFloat(body.style.width)
  picture.style.cssText = `width:${side}px;height:${side}px;left:${Number.parseFloat(body.style.left) + (at[0] * side) / 256}px;top:${Number.parseFloat(body.style.top) + (at[1] * side) / 256}px;scale:${mirrored ? '-1 1' : 1}`
  drawing.append(picture)
  return picture
}

/** The visitor hit the cat for the `times`th time: snow sticks to it, and the third one buries it until it shakes that off. Returns how long it's buried (ms). */
export function snowOn(cat, times) {
  const [x, y] = PART_OFFSETS.hat
  if (times < 3) {
    const patch = times === 1 ? onCat(cat, 'Snowball Hit', 'sprite', [x, y]) : onCat(cat, 'Snowball Hit', 'sprite', [x + 12, y + 16], true)
    // Slowly melts and slides off.
    const melting = patch?.animate([{ opacity: 1, translate: '0 0' }, { opacity: 1, translate: '0 2px', offset: 0.85 }, { opacity: 0, translate: '0 9px' }], { duration: 10_000 })
    if (melting) melting.onfinish = () => patch.remove()
    return 0
  }
  const hills = ['left', 'right'].map((layer) => onCat(cat, 'Paw Print Snow', layer, [0, 34])).filter(Boolean)
  if (!hills.length) return 0
  const buried = 1700
  for (const hill of hills) hill.animate([{ translate: '0 -70px', opacity: 0 }, { translate: '0 0', opacity: 1, offset: 0.7, easing: 'ease-out' }, { translate: '0 0', scale: '1.05 0.9', offset: 0.82 }, { translate: '0 0', scale: '1 1' }], { duration: 320, easing: 'ease-in' })
  setTimeout(() => {
    if (!cat.isConnected || !hills[0].isConnected) return
    cat.querySelectorAll('.cat-snowed').forEach((snow) => snow.remove())
    const box = cat.getBoundingClientRect()
    splash([box.left + box.width / 2, box.top + box.height * 0.5], box.width / 120)
    startle(cat, 0.22)
  }, buried)
  return buried
}

/* ---------- what was hit ---------- */

const BUTTONS = 'button, summary, input, select, textarea, a, [role="button"], [role="switch"], [role="tab"], [role="radio"], [role="option"], [role="slider"]'
const CARDS = '.discord-widget, .cult-steam-widget'
/* First match wins. `mine`: the visitor's own picture, or the site owner's on the start page. */
const TARGETS = [
  ['snowcat', '.snow-cat'],
  ['mine', '.accountAvatar, .pfp-wrap'],
  ['mascot', '.discordpic, .dw-icon'],
  ['theme', '.theme-toggle'],
  ['language', '.language-picker > details'],
  ['face', 'img[class*="avatar" i], [class*="avatar" i] img, .dw-faces img, .dw-faces__fallback, img[src*="/avatars/"]'],
  ['logo', '.site-logo'],
  // The clock, counters, prices (RollingText.jsx).
  ['number', '.roll'],
  ['button', BUTTONS],
  ['server', '.discord-widget'],
  ['game', '.cult-steam-widget'],
]

/** { kind, element } of what is at `x`, `y` in the window; the cat itself first. Null for nothing special. */
export function targetAt([x, y], cat) {
  const box = cat.getBoundingClientRect()
  // Its bongos hang below the line it sits on.
  if (x > box.left && x < box.right && y > box.top - 4 && y < box.bottom + box.height * 0.5) return { kind: 'cat', element: cat }
  const here = document.elementsFromPoint(x, y)
  for (const [kind, selector] of TARGETS) {
    // A link in a line of text can't be moved.
    const element = here.map((entry) => entry.closest(selector)).find((found) => found && (kind !== 'button' || getComputedStyle(found).display !== 'inline'))
    if (element) return { kind, element }
  }
  return null
}

const WOBBLE = [{ rotate: '0deg' }, { rotate: '-9deg', scale: '0.92' }, { rotate: '7deg', scale: '1.05' }, { rotate: '-4deg' }, { rotate: '2deg' }, { rotate: '0deg' }]
/* Rolling digits near the hit are knocked askew, show wrong ones for a moment and roll back. The real digit (React's, it may change meanwhile) slides along with the wrong ones above it, so it's always right in the end. */
function messUp([x, y]) {
  // All around it: a clock is several of them.
  for (const digit of document.querySelectorAll('.roll__digit')) {
    const box = digit.getBoundingClientRect()
    const near = 1 - Math.hypot(box.left + box.width / 2 - x, box.top + box.height / 2 - y) / Math.max(box.height * 2.6, 70)
    if (near <= 0) continue
    // Hit again: from the start.
    digit.querySelector('.roll__wrong')?.remove()
    for (const running of digit.getAnimations({ subtree: true })) if (running.id === 'mess') running.cancel()
    const lines = 3 + Math.round(near * 5)
    const wrong = Object.assign(document.createElement('span'), { className: 'roll__wrong', textContent: Array.from({ length: lines }, () => Math.floor(Math.random() * 10)).join('\n') })
    const real = digit.firstElementChild
    digit.append(wrong)
    const timing = { id: 'mess', duration: between(1900, 2500) + near * 500 }
    const away = `translateY(${lines}lh)`
    const slide = [{ transform: 'translateY(0)', easing: 'cubic-bezier(0.1, 0.7, 0.3, 1)' }, { transform: away, offset: 0.3 }, { transform: away, offset: 0.62, easing: 'cubic-bezier(0.5, 0, 0.2, 1)' }, { transform: 'translateY(0)' }]
    real.animate(slide, { ...timing, composite: 'add' })
    wrong.animate(slide, timing).onfinish = () => wrong.remove()
    const askew = { rotate: `${between(8, 20) * near * (box.left + box.width / 2 < x ? -1 : 1)}deg`, translate: `0 ${between(-0.1, 0.16) * near}em` }
    digit.animate([{ rotate: '0deg', translate: '0 0', easing: 'cubic-bezier(0.2, 1.6, 0.4, 1)' }, { ...askew, offset: 0.12 }, { ...askew, offset: 0.66, easing: 'cubic-bezier(0.3, 1.5, 0.5, 1)' }, { rotate: '0deg', translate: '0 0' }], timing)
  }
}

/* A button or card gives way where it was hit and swings back; the smaller, the further. Added to its own transform, so quick hits add up. */
function knock(element, [x, y]) {
  followCards(1500)
  const box = element.getBoundingClientRect()
  const [across, down] = [(x - box.left) / box.width - 0.5, (y - box.top) / box.height - 0.5]
  const most = Math.min(44, Math.max(18, 5200 / box.width))
  const dent = Math.min(0.2, 14 / Math.max(box.width, box.height))
  // Right in the middle there's nothing to tilt, so it's also turned a little: its end moves 5 to 8 px.
  const roll = Math.min(13, (between(10, 16) / box.width) * 57) * (across < 0 ? 1 : -1)
  const tilt = (share) => ({ transform: `perspective(700px) rotateX(${-down * most * share}deg) rotateY(${across * most * share}deg) rotate(${roll * share}deg) scale(${1 - dent * share})` })
  element.animate([{ ...tilt(0), easing: 'ease-out' }, { ...tilt(1), offset: 0.14 }, { ...tilt(-0.5), offset: 0.4 }, { ...tilt(0.22), offset: 0.68 }, tilt(0)], { duration: 850, easing: 'ease-in-out', composite: 'add' })
}

/* On the Discord server's card the numbers and the people online near the hit get it, too. */
function shake(card, [x, y]) {
  messUp([x, y])
  for (const face of card.querySelectorAll('.dw-faces li')) {
    const { left, top, width, height } = face.getBoundingClientRect()
    const [dx, dy] = [left + width / 2 - x, top + height / 2 - y]
    const far = Math.hypot(dx, dy) || 1
    const near = 1 - far / 170
    if (near <= 0) continue
    const push = `${(dx / far) * 16 * near}px ${(dy / far) * 26 * near}px`
    face.animate([{ translate: '0 0', easing: 'cubic-bezier(0.1, 0.8, 0.3, 1)' }, { translate: push, offset: 0.25, easing: 'cubic-bezier(0.4, 0, 0.3, 1.6)' }, { translate: '0 0' }], { duration: 750, delay: far * 0.6 })
  }
}

/** How the thing that was hit takes it. Only an `aimed` one switches the light or the language: the cat's own land anywhere. */
export function takeHit({ kind, element }, [x, y], aimed) {
  const card = element.closest(CARDS)
  if (card) knock(card, [x, y])
  if (card?.matches('.discord-widget')) shake(card, [x, y])
  if (kind === 'snowcat') {
    element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: x, clientY: y, button: 0 }))
  } else if (kind === 'mine' || kind === 'face') {
    // Like a coin.
    element.animate({ rotate: ['y 0deg', `y ${kind === 'mine' ? 1080 : 720}deg`] }, { duration: kind === 'mine' ? 1500 : 1100, easing: 'cubic-bezier(0.1, 0.6, 0.3, 1)' })
  } else if (kind === 'number') {
    if (!card) messUp([x, y])
    const button = element.closest(BUTTONS)
    if (button) knock(button, [x, y])
  } else if (kind === 'button') {
    knock(element, [x, y])
    // The arrow of "Join the server" flies off and comes back in.
    element.querySelector(':scope.dw-join > .material-symbols-outlined')?.animate([{ translate: '0 0', opacity: 1, easing: 'ease-in' }, { translate: '3em 0', opacity: 0, offset: 0.35 }, { translate: '-0.8em 0', opacity: 0, offset: 0.5, easing: 'ease-out' }, { translate: '0 0', opacity: 1 }], { duration: 900 })
  } else if (!['cat', 'server', 'game'].includes(kind)) {
    element.animate(WOBBLE, { duration: 620, easing: 'ease-out' })
    // Right on the light switch.
    if (kind === 'theme' && aimed) element.click()
    // LanguageSwitch.jsx: another language for a moment, letters everywhere (letterStorm.js).
    if (kind === 'language' && aimed) element.dispatchEvent(new Event('snowball'))
  }
}
