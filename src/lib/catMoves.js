/*
 * What the lobby cat's animations are made of (catEntrance.js, catTrips.js,
 * catAway.js, snowCat.js): easings, clouds and dust, landings, hops, flights.
 */

export const OUT = 'cubic-bezier(0.2, 0.7, 0.3, 1)'
export const IN = 'cubic-bezier(0.5, 0, 0.9, 0.5)'
export const SWING = 'cubic-bezier(0.45, 0, 0.55, 1)'
const landing = (weight) => [
  { transform: `scale(${1 + 0.18 * weight}, ${1 - 0.3 * weight})`, easing: OUT },
  { transform: `scale(${1 - 0.05 * weight}, ${1 + 0.07 * weight})`, easing: SWING },
  { transform: 'none' },
]

export function node(parent, className) {
  const element = document.createElement('span')
  element.className = className
  element.setAttribute('aria-hidden', 'true')
  parent.append(element)
  return element
}

/* When a cloud is at its fullest (ms after its start), and for how long: whatever changes behind it changes then. */
export const FULL = 240
export const HOLD = 90

/* Round puffs that grow together to a cloud over all of the cat, then drift apart. */
export function cloud(stage, delay = 0, [x, y] = [0, 0], width = stage.offsetWidth) {
  const box = node(stage, 'cat-cloud')
  box.style.top = 'calc(var(--lobby-cat-full, 100%) / 2)'
  box.style.margin = `${y}px 0 0 ${x}px`
  for (let i = 0; i < 14; i += 1) {
    // The first few fill the middle.
    const inner = i < 4
    const angle = inner ? i * 1.6 + 0.4 : ((i - 4) / 10) * Math.PI * 2
    const size = width * (inner ? 0.46 : 0.24 + Math.random() * 0.14)
    const far = width * (inner ? 0.2 : 0.46)
    puff(box, size, [Math.cos(angle) * far, Math.sin(angle) * far * 0.7], inner ? 1.4 : 1.2, { duration: 680 + Math.random() * 260, delay })
  }
  setTimeout(() => box.remove(), delay + 1000)
}

/* Dust kicked up left and right where it lands. */
export function dust(stage, delay, x = 0) {
  const width = stage.offsetWidth
  const box = node(stage, 'cat-cloud cat-cloud--ground')
  box.style.marginLeft = `${x * width}px`
  for (const side of [-1, 1]) {
    for (const [size, far, y] of [[0.17, 0.46, -0.05], [0.12, 0.58, -0.03], [0.08, 0.52, -0.15]]) {
      puff(box, width * size, [side * far * width, y * width], 1.3, { duration: 480 + Math.random() * 120, delay })
    }
  }
  setTimeout(() => box.remove(), delay + 700)
}

export function puff(box, size, [x, y], spread, timing) {
  const element = node(box, 'cat-cloud__puff')
  element.style.cssText = `width:${size}px;height:${size}px;margin:${-size / 2}px`
  const at = (part, scale) => `translate(${x * part}px, ${y * part}px) scale(${scale})`
  element.animate(
    [
      { transform: at(0.35, 0.2), opacity: 1, easing: OUT },
      { transform: at(1, 1), opacity: 1, offset: FULL / timing.duration },
      { transform: at(1.02, 1), opacity: 1, offset: (FULL + HOLD) / timing.duration, easing: SWING },
      { transform: `${at(spread, 0)} translateY(${-size * 0.4}px)`, opacity: 1 },
    ],
    // Not visible before its time (.cat-cloud__puff), nor after.
    timing,
  )
}

/* A soft landing: only the cat inside gives way, whatever its shell is doing. */
export const land = (cat, delay, weight = 1) => cat.firstElementChild.animate(landing(weight), { duration: 420 * weight, delay })

/* A smooth curve through the rows of a path (Catmull-Rom), `t` from 0 to 1. */
export function along(path, t) {
  const at = t * (path.length - 1)
  const row = Math.min(Math.floor(at), path.length - 2)
  const u = at - row
  const [a, b, c, d] = [-1, 0, 1, 2].map((offset) => path[Math.min(Math.max(row + offset, 0), path.length - 1)])
  return b.map((value, i) => value + (u * (c[i] - a[i] + u * (2 * a[i] - 5 * value + 4 * c[i] - d[i] + u * (3 * (value - c[i]) + d[i] - a[i])))) / 2)
}

/* Frames for `samples` steps of a movement: `at(u)` gives the transform (and more) at u from 0 to 1. */
export const frames = (samples, at) => Array.from({ length: samples + 1 }, (_, i) => at(i / samples))
/* Turned around its own middle, not around its feet. */
export const spin = (stage, turn) => `translateY(${-stage.offsetHeight / 2}px) ${turn} translateY(${stage.offsetHeight / 2}px)`
export const mix = (from, to, u) => from + (to - from) * u

/*
 * Hopping from `from` ([x, y] in px) to its place, one hop per entry of `heights`
 * (in cat widths); higher ones take longer. It gives way at every touch.
 */
export function hop(cat, stage, [x, y], heights, { scale = 1, fade = false } = {}) {
  const width = stage.offsetWidth
  const times = heights.map((height) => 230 + 260 * height)
  const total = times.reduce((sum, time) => sum + time, 0)
  const list = []
  let start = 0
  heights.forEach((height, i) => {
    for (let step = i ? 1 : 0; step <= 10; step += 1) {
      const u = step / 10
      const way = (i + u) / heights.length
      list.push({
        transform: `translate(${mix(x, 0, way)}px, ${mix(y, 0, way) - 4 * height * width * u * (1 - u)}px) rotate(${(x < 0 ? 1 : -1) * (u - 0.5) * 16}deg) scale(${mix(scale, 1, way)})`,
        offset: Math.min(1, (start + times[i] * u) / total),
        ...(fade && { opacity: Math.min(1, way * 8) }),
      })
    }
    start += times[i]
    land(cat, start, i === heights.length - 1 ? 1 : 0.55)
  })
  dust(stage, total)
  return cat.animate(list, total)
}

/* A balloon on a string over its head, moving with the cat until it's let go. */
export function balloonOver(cat) {
  const balloon = node(cat, 'cat-balloon')
  cat.style.transformOrigin = '50% -110%'
  return balloon
}
export const letGo = (balloon, stage, delay) => {
  const width = stage.offsetWidth
  balloon.animate(frames(16, (u) => ({ transform: `translate(${Math.sin(u * 9) * width * 0.12}px, ${-width * 3.2 * u * u}px) rotate(${Math.sin(u * 9) * 8}deg)`, opacity: u < 0.7 ? 1 : (1 - u) / 0.3 })), { duration: 1500, delay, fill: 'forwards' }).onfinish = () => balloon.remove()
}

/* From 0 to 1 between `start` and `end`, softly. */
export const smooth = (value, start, end) => {
  const u = Math.min(1, Math.max(0, (value - start) / (end - start)))
  return u * u * (3 - 2 * u)
}

/*
 * On a jetpack for `duration` ms, `at(t)` (0 to 1) = [x, y, lean]. It lights
 * up first, leaves a trail, and runs dry after `fuel` ms.
 */
export function strapOn(cat, stage, duration, fuel, at) {
  const width = stage.offsetWidth
  const pack = node(cat, 'cat-jetpack')
  pack.animate([{ transform: 'scale(0)', easing: OUT }, { transform: 'scale(1.12)', offset: 0.75 }, { transform: 'none' }], 260)
  const lit = 200
  for (const side of ['left', 'right']) {
    const flame = node(pack, `cat-jetpack__flame cat-jetpack__flame--${side}`)
    flame.animate([0.75, 1.15, 0.85, 1.3, 0.75].map((size) => ({ transform: `scale(${1.1 - size * 0.12}, ${size})`, opacity: 1 })), { duration: 150, delay: lit, iterations: (fuel - lit) / 150 })
  }
  const trail = node(stage, 'cat-cloud')
  // Behind the cat, which flies back down through it.
  trail.style.zIndex = '0'
  stage.prepend(trail)
  trail.style.top = 'var(--lobby-cat-full)'
  for (let time = lit, i = 0; time < fuel; time += 80, i += 1) {
    const [x, y] = at(time / duration)
    const size = width * (0.1 + 0.05 * (i % 3))
    const smoke = node(trail, 'cat-cloud__puff')
    smoke.style.cssText = `width:${size}px;height:${size}px;margin:${y - size / 2}px 0 0 ${x + (i % 2 ? 0.5 : -0.5) * width - size / 2}px`
    smoke.animate([{ transform: 'scale(0.3)', opacity: 1, easing: OUT }, { transform: `translateY(${width * 0.16}px)`, opacity: 1, offset: 0.35, easing: SWING }, { transform: `translateY(${width * 0.2}px) scale(0)`, opacity: 1 }], { duration: 620, delay: time })
  }
  setTimeout(() => trail.remove(), fuel + 700)
  return pack
}

/* A flight that ends here: the tank is empty at `dry` (0 to 1), and the pack comes off after the landing. */
export function touchDown(cat, stage, duration, dry, at, sizeAt = () => 1) {
  const pack = strapOn(cat, stage, duration, duration * dry, at)
  pack.animate([{ transform: 'none', easing: IN }, { transform: 'scale(0)' }], { duration: 200, delay: duration + 320, fill: 'forwards' }).onfinish = () => pack.remove()
  land(cat, duration)
  dust(stage, duration)
  return cat.animate(
    frames(60, (t) => {
      const [left, top, lean] = at(t)
      return { transform: `translate(${left}px, ${top}px) ${spin(stage, `rotate(${lean}deg)`)} scale(${sizeAt(t)})` }
    }),
    duration,
  )
}

/*
 * A helicopter around the cat: what's behind it (glass, mast, rotor) and the
 * hull in front. `seat`: how far up the cat sits in it.
 */
export function helicopter(cat, stage) {
  const seat = stage.offsetWidth * 0.21
  const back = node(stage, 'cat-heli cat-heli--back')
  const front = node(stage, 'cat-heli cat-heli--front')
  stage.prepend(back)
  // All of them turn around the ground under the cat.
  cat.style.transformOrigin = '50% var(--lobby-cat-full)'
  node(back, 'cat-heli__rotor').animate([{ transform: 'none' }, { transform: 'scaleX(0.12)' }, { transform: 'none' }], { duration: 170, iterations: 90 })
  return {
    seat,
    /* The cat in front of all of it, or sitting inside. */
    out: (delay, outside) => setTimeout(() => front.classList.toggle('is-behind', outside), delay),
    isHere: () => front.isConnected,
    remove: () => [back, front].forEach((part) => part.remove()),
  }
}
/* `samples` steps of a flight given as `at(u)` = [x, y (up), lean] in cat widths. */
export const flight = (stage, samples, at) => Array.from({ length: samples + 1 }, (_, i) => at(i / samples)).map(([x, y, lean]) => `translate(${x * stage.offsetWidth}px, ${-y * stage.offsetWidth}px) rotate(${lean}deg)`)
/*
 * How far up (in cat widths) a helicopter is wholly out of the window, over a
 * landing place `y` px from the cat's own: it always comes from out there and
 * leaves to there. Longer ways take longer.
 */
export function outOfSight(stage, y = 0, size = 1) {
  const box = stage.getBoundingClientRect()
  const foot = Number.parseFloat(getComputedStyle(stage).getPropertyValue('--lobby-cat-full')) || stage.offsetHeight
  return Math.max(2, box.top / box.width + (foot + y) / stage.offsetWidth) + 0.4 * size
}
export const coming = (up) => Math.min(3000, 1100 + 200 * up)
export const leaving = (up) => Math.min(2400, 900 + 160 * up)
export const APPROACH = (u, up) => {
  const left = 1 - smooth(u, 0, 0.8)
  return [-Math.max(2.6, up * 0.8) * left, up * (1 - smooth(u, 0, 0.72)) ** 1.2 + 0.32 * (1 - smooth(u, 0.72, 1)) * Math.min(1, u * 2), 15 * Math.sin(Math.PI * smooth(u, 0, 0.85)) + Math.sin(u * 26) * 1.6 * (1 - u)]
}
export const DEPARTURE = (u, up) => [1.1 * u * u * (u < 0.5 ? 0 : u - 0.5), up * u ** 2.1, 9 * smooth(u, 0.15, 0.6)]

export const isCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.matches('.motion-reduce, .motion-none')

/** The visitor wants it easy to draw (Settings → Look, lib/prefs.js): fewer pieces, no extra sharpness. */
export const isLight = () => document.documentElement.classList.contains('motion-light')
/** Pixels of a canvas per pixel of the page. */
export const sharpness = (most = 2) => (isLight() ? 1 : Math.min(most, window.devicePixelRatio || 1))

/* It looks where it's going: `dx` > 0 is to the right; without a way to the side it stands as usual (LobbyCat.css). */
export function face(cat, dx) {
  if (dx) cat.dataset.facing = dx > 0 ? 'right' : 'left'
  else delete cat.dataset.facing
}

/** Doesn't scroll along with the page (the header, the cat unless it sits on something). */
export function isPinned(element) {
  while (element.offsetParent) element = element.offsetParent
  return element !== document.body && getComputedStyle(element).position === 'fixed'
}

/* Takes `picture` off the cat, right where it is: from now on it stays there, wherever the cat goes. */
function setLoose(picture) {
  const box = picture.getBoundingClientRect()
  const pinned = isPinned(picture)
  const spot = overWindow('div', 'cat-loose', pinned ? 'loose-window' : 'loose-page')
  spot.style.cssText = `left:${box.left}px;top:${box.top + (pinned ? 0 : window.scrollY)}px;scale:${box.width / picture.offsetWidth || 1}`
  Object.assign(picture.style, { position: 'static', margin: 0 })
  spot.append(picture)
  return spot
}

/** Everything that floats up from the cat (hearts, feelings, its snoring): `picture` rises `rise` px and fades away, then it's gone. Under reduced motion it only fades. Until its turn it waits on the cat (and is gone when that's cleared away), then it's on its own; one that doesn't rise stays with the cat. */
export function floatUp(picture, { rise = 76, drift = 0, duration = 1000, delay = 0 } = {}) {
  const timing = { duration, fill: 'both' }
  picture.style.opacity = 0
  setTimeout(() => {
    if (!picture.isConnected) return
    const spot = rise ? setLoose(picture) : picture
    const done = () => spot.remove()
    if (!isCalm()) picture.animate({ transform: ['translateY(4px)', `translate(${drift}px, ${4 - rise}px)`] }, timing)
    picture.animate([{ opacity: 0, easing: 'ease-out' }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.65, easing: 'ease-in-out' }, { opacity: 0 }], timing).finished.then(done, done)
  }, delay)
}

/* ---------- over the whole window ---------- */

/* The speech bubble as a path in the window (`down`: on the page, scrolled that far): its box and the part of its tail that sticks out (LobbyCat.css `.cat-speech`). */
function bubblePath(down) {
  const bubble = document.querySelector('.cat-speech')
  if (!bubble) return ''
  const { left, right, width, ...box } = bubble.getBoundingClientRect().toJSON()
  const [top, bottom] = [box.top + down, box.bottom + down]
  const size = width / bubble.offsetWidth
  const n = (...values) => values.map((value) => (value * size).toFixed(1)).join(' ')
  const corner = 14 * size
  const [toRight, above] = [bubble.matches('.cat-speech--right'), bubble.matches('.cat-speech--above')]
  const [r, l] = [above || toRight ? corner : 4 * size, toRight ? 4 * size : corner]
  const outline = `M${left + corner} ${top}H${right - corner}A${corner} ${corner} 0 0 1 ${right} ${top + corner}V${bottom - r}A${r} ${r} 0 0 1 ${right - r} ${bottom}H${left + l}A${l} ${l} 0 0 1 ${left} ${bottom - l}V${top + corner}A${corner} ${corner} 0 0 1 ${left + corner} ${top}Z`
  if (above) return `${outline}M${(left + right) / 2 + ((parseFloat(bubble.style.getPropertyValue('--cat-aside')) || 0) - 10) * size} ${bottom}h${n(20)}c${n(-5.5, 1.5, -7.5, 6, -8.8, 10.8)}c${n(-0.4, 1.4, -2, 1.4, -2.4, 0)}c${n(-1.3, -4.8, -3.3, -9.3, -8.8, -10.8)}Z`
  const way = toRight ? -1 : 1
  return `${outline}M${toRight ? left : right} ${bottom - 18 * size}c${n(0.5 * way, 7, 4.5 * way, 12.5, 12 * way, 16.2)}c${n(1.2 * way, 0.6, way, 1.8, -0.4 * way, 1.8)}H${toRight ? left : right}Z`
}

const over = {}
/** An element for an effect over the whole window (rockets, snowballs). They share one layer, which leaves out the cat's speech bubble: that stays in front. `where` 'page': over the page instead, so it scrolls along with it (moved by script it would trail behind). 'loose-…': only as high as the cat, below dialogs. */
export function overWindow(tag, className, where = 'window') {
  if (!over[where]) {
    const layer = Object.assign(document.createElement('div'), { className: `cat-over cat-over--${where}` })
    // Emojis and pictures are drawn by us here, not by twemoji.
    layer.dataset.notwemoji = ''
    document.body.append(layer)
    over[where] = layer
    const scrolls = getComputedStyle(layer).position === 'absolute'
    const follow = () => {
      if (!layer.childElementCount) {
        layer.remove()
        over[where] = null
        return
      }
      const bubble = bubblePath(scrolls ? window.scrollY : 0)
      layer.style.clipPath = bubble && `path(evenodd, "M0 0H${layer.offsetWidth}V${layer.offsetHeight}H0Z${bubble}")`
      requestAnimationFrame(follow)
    }
    requestAnimationFrame(follow)
  }
  const element = Object.assign(document.createElement(tag), { className })
  over[where].append(element)
  return element
}
