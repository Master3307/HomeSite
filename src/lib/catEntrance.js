/*
 * How the lobby cat comes in, once per page load (components/cult/LobbyCat.jsx):
 * a random way each time, never the same twice in a row. Also how it goes home
 * and leaves (`travel`), for cult/SiteCat.jsx. The clouds, the vine,
 * the balloon and the box are drawn like the game's art and removed again.
 * Everything moves upwards or in from the left: that never makes the page wider.
 */

const WEIGHTS = { poof: 2, drop: 2, peek: 2, roll: 2, vine: 1, hops: 2, skid: 2, long: 2, coin: 2, levelup: 2, modem: 2, balloon: 2, box: 2, zombie: 2, helicopter: 2, jetpack: 2 }
export const ENTRANCES = Object.keys(WEIGHTS)

/** A random way in, not the `last` one, nor `without` (no zombie skins imported). */
export function pickEntrance(last, random = Math.random, without = null) {
  const pool = ENTRANCES.filter((kind) => kind !== last && kind !== without).flatMap((kind) => Array(WEIGHTS[kind]).fill(kind))
  return pool[Math.floor(random() * pool.length)]
}

const OUT = 'cubic-bezier(0.2, 0.7, 0.3, 1)'
const IN = 'cubic-bezier(0.5, 0, 0.9, 0.5)'
const SWING = 'cubic-bezier(0.45, 0, 0.55, 1)'
const landing = (weight) => [
  { transform: `scale(${1 + 0.18 * weight}, ${1 - 0.3 * weight})`, easing: OUT },
  { transform: `scale(${1 - 0.05 * weight}, ${1 + 0.07 * weight})`, easing: SWING },
  { transform: 'none' },
]
const PURPLE = 'brightness(0.47) sepia(1) saturate(2.3) hue-rotate(228deg)'

export function node(parent, className) {
  const element = document.createElement('span')
  element.className = className
  element.setAttribute('aria-hidden', 'true')
  parent.append(element)
  return element
}

/* When a cloud is at its fullest (ms after its start), and for how long: whatever changes behind it changes then. */
const FULL = 240
const HOLD = 90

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

/*
 * The way a certain purple ape swung onto the desktop, taken from its own
 * frames (a tenth of a second per row and a half): a speck up there, down to
 * the left while it gets closer, then up towards you. Offsets in cat widths:
 * [x, y (up), lean of the vine, size].
 */
const SWING_IN = [
  [-0.06, 0.72, 12, 0.03],
  [-0.13, 0.65, 12, 0.045],
  [-0.2, 0.55, 13, 0.065],
  [-0.3, 0.44, 14, 0.1],
  [-0.42, 0.33, 16, 0.15],
  [-0.53, 0.22, 18, 0.22],
  [-0.6, 0.12, 21, 0.34],
  [-0.58, 0.07, 22, 0.53],
  [-0.46, 0.14, 17, 0.76],
  [-0.32, 0.32, 4, 0.97],
  [-0.22, 0.32, -5, 1],
]

/* A smooth curve through the rows of a path (Catmull-Rom), `t` from 0 to 1. */
export function along(path, t) {
  const at = t * (path.length - 1)
  const row = Math.min(Math.floor(at), path.length - 2)
  const u = at - row
  const [a, b, c, d] = [-1, 0, 1, 2].map((offset) => path[Math.min(Math.max(row + offset, 0), path.length - 1)])
  return b.map((value, i) => value + (u * (c[i] - a[i] + u * (2 * a[i] - 5 * value + 4 * c[i] - d[i] + u * (3 * (value - c[i]) + d[i] - a[i])))) / 2)
}

/* Frames for `samples` steps of a movement: `at(u)` gives the transform (and more) at u from 0 to 1. */
const frames = (samples, at) => Array.from({ length: samples + 1 }, (_, i) => at(i / samples))
/* Turned around its own middle, not around its feet. */
const spin = (stage, turn) => `translateY(${-stage.offsetHeight / 2}px) ${turn} translateY(${stage.offsetHeight / 2}px)`
const mix = (from, to, u) => from + (to - from) * u

/*
 * Hopping from `from` ([x, y] in px) to its place, one hop per entry of `heights`
 * (in cat widths); higher ones take longer. It gives way at every touch.
 */
function hop(cat, stage, [x, y], heights, { scale = 1, fade = false } = {}) {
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
function balloonOver(cat) {
  const balloon = node(cat, 'cat-balloon')
  cat.style.transformOrigin = '50% -110%'
  return balloon
}
const letGo = (balloon, stage, delay) => {
  const width = stage.offsetWidth
  balloon.animate(frames(16, (u) => ({ transform: `translate(${Math.sin(u * 9) * width * 0.12}px, ${-width * 3.2 * u * u}px) rotate(${Math.sin(u * 9) * 8}deg)`, opacity: u < 0.7 ? 1 : (1 - u) / 0.3 })), { duration: 1500, delay, fill: 'forwards' }).onfinish = () => balloon.remove()
}

/* From 0 to 1 between `start` and `end`, softly. */
const smooth = (value, start, end) => {
  const u = Math.min(1, Math.max(0, (value - start) / (end - start)))
  return u * u * (3 - 2 * u)
}

/*
 * On a jetpack for `duration` ms, `at(t)` (0 to 1) = [x, y, lean]. It lights
 * up first, leaves a trail, and runs dry after `fuel` ms.
 */
function strapOn(cat, stage, duration, fuel, at) {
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
function touchDown(cat, stage, duration, dry, at, sizeAt = () => 1) {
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
function helicopter(cat, stage) {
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
const flight = (stage, samples, at) => Array.from({ length: samples + 1 }, (_, i) => at(i / samples)).map(([x, y, lean]) => `translate(${x * stage.offsetWidth}px, ${-y * stage.offsetWidth}px) rotate(${lean}deg)`)
/*
 * How far up (in cat widths) a helicopter is wholly out of the window, over a
 * landing place `y` px from the cat's own: it always comes from out there and
 * leaves to there. Longer ways take longer.
 */
function outOfSight(stage, y = 0, size = 1) {
  const box = stage.getBoundingClientRect()
  const foot = Number.parseFloat(getComputedStyle(stage).getPropertyValue('--lobby-cat-full')) || stage.offsetHeight
  return Math.max(2, box.top / box.width + (foot + y) / stage.offsetWidth) + 0.4 * size
}
const coming = (up) => Math.min(3000, 1100 + 200 * up)
const leaving = (up) => Math.min(2400, 900 + 160 * up)
const APPROACH = (u, up) => {
  const left = 1 - smooth(u, 0, 0.8)
  return [-Math.max(2.6, up * 0.8) * left, up * (1 - smooth(u, 0, 0.72)) ** 1.2 + 0.32 * (1 - smooth(u, 0.72, 1)) * Math.min(1, u * 2), 15 * Math.sin(Math.PI * smooth(u, 0, 0.85)) + Math.sin(u * 26) * 1.6 * (1 - u)]
}
const DEPARTURE = (u, up) => [1.1 * u * u * (u < 0.5 ? 0 : u - 0.5), up * u ** 2.1, 9 * smooth(u, 0.15, 0.6)]

export const WAYS = {
  // Down from above; the tank is empty just before the ground.
  jetpack(cat, stage) {
    const width = stage.offsetWidth
    const dry = 0.9
    return touchDown(cat, stage, 2100, dry, (t) => {
      const down = 1 - smooth(t, 0, 0.72)
      const hover = 0.26 * (t < dry ? 1 : 1 - ((t - dry) / (1 - dry)) ** 2)
      return [-1.5 * width * down, -(3 * down + hover) * width, 20 * Math.sin(Math.PI * (1 - down)) + Math.sin(t * 30) * 4 * (1 - smooth(t, 0.7, dry))]
    })
  },
  // Lands, hops out over the side, and off flies the helicopter.
  helicopter(cat, stage) {
    const up = outOfSight(stage)
    const heli = helicopter(cat, stage)
    const landed = coming(up)
    const hop = landed + 200
    const duration = hop + 520
    const seated = (at) => `${at} translateY(${-heli.seat}px)`
    const way = flight(stage, 40, (u) => APPROACH(u, up))
    const away = flight(stage, 24, (u) => DEPARTURE(u, up))
    const taking = leaving(up)
    const start = hop + 330
    const total = start + taking
    // One animation for all of it: the way in, the stop, the way out.
    for (const part of stage.querySelectorAll('.cat-heli')) {
      part.animate([...way.map((transform, i) => ({ transform, offset: ((i / 40) * landed) / total })), ...away.map((transform, i) => ({ transform, offset: (start + (i / 24) * taking) / total }))], { duration: total, fill: 'forwards' }).onfinish = heli.remove
    }
    dust(stage, landed - 260, -0.35)
    dust(stage, landed, 0.1)
    heli.out(hop + 230, true)
    land(cat, duration)
    const at = (time) => time / duration
    return cat.animate(
      [
        ...way.map((move, i) => ({ transform: seated(move), offset: at((i / 40) * landed) })),
        { transform: `translateY(${-heli.seat}px)`, offset: at(hop), easing: OUT },
        { transform: `translateY(${-stage.offsetWidth * 0.95}px) rotate(-7deg)`, offset: at(hop + 240), easing: IN },
        { transform: 'none' },
      ],
      duration,
    )
  },
  // The ground moves. Something with the cat's ears climbs out, sways about, and was only dressed up.
  zombie(cat, stage, dress) {
    const width = stage.offsetWidth
    const tall = stage.offsetHeight * 1.1
    const change = 3350
    const duration = change + 260
    const grave = node(stage, 'cat-grave')
    grave.animate(
      [
        { transform: 'scale(0.6, 0)', easing: OUT },
        ...[0.5, 0.42, 0.72, 0.64, 1.06, 1].map((size, i) => ({ transform: `translateX(${i % 2 ? 2 : -2}px) scale(${0.7 + size * 0.3}, ${size})`, offset: 0.16 * (i + 1) })),
        { transform: 'none' },
      ],
      620,
    )
    dust(stage, 260)
    dust(stage, 1420)
    cloud(stage, change - FULL)
    setTimeout(() => {
      dress?.(false)
      grave.remove()
    }, change)
    land(cat, change, 0.7)
    // Under the ground it's cut off; the mound covers the edge.
    const at = (under, turn = 0, x = 0) => ({
      transform: `translate(${width * x}px, ${tall * under}px) rotate(${turn}deg)`,
      clipPath: `inset(-90px -60px ${tall * under}px -60px)`,
    })
    return cat.animate(
      [
        { ...at(1.1), offset: 0 },
        { ...at(1.1), offset: 0.15, easing: OUT },
        { ...at(0.62, -3), offset: 0.22, easing: SWING },
        { ...at(0.66, 3), offset: 0.33, easing: OUT },
        { ...at(0.24, 5), offset: 0.4, easing: SWING },
        { ...at(0.28, -5), offset: 0.51, easing: OUT },
        { ...at(-0.24, -4), offset: 0.6, easing: SWING },
        { ...at(-0.21, 11, 0.07), offset: 0.69, easing: SWING },
        { ...at(-0.21, -11, -0.07), offset: 0.79, easing: SWING },
        { ...at(-0.21, 6, 0.04), offset: 0.88 },
        { ...at(-0.21), offset: change / duration, easing: IN },
        { ...at(0) },
      ],
      duration,
    )
  },
  poof(cat, stage) {
    cloud(stage)
    return cat.animate(
      [
        { transform: 'scale(0)', easing: OUT },
        { transform: 'scale(0.4)', offset: 0.25, easing: OUT },
        { transform: 'scale(1.1, 1.16)', offset: 0.55, easing: SWING },
        { transform: 'scale(1.04, 0.93)', offset: 0.75, easing: SWING },
        { transform: 'none' },
      ],
      780,
    )
  },
  drop(cat, stage) {
    const falling = 380
    dust(stage, falling)
    land(cat, falling)
    return cat.animate([{ transform: `translateY(${-stage.offsetWidth * 1.5}px) scale(0.93, 1.1)`, opacity: 0, easing: IN }, { opacity: 1, offset: 0.2 }, { transform: 'scale(0.93, 1.1)' }], falling)
  },
  // First the ears, a look around, a dip, then a hop over the edge. Cut off at
  // the line it sits on until it is above it: its bongos hang in front of that.
  peek(cat, stage) {
    const duration = 1750
    const height = stage.offsetHeight
    const hang = Number.parseFloat(getComputedStyle(stage).getPropertyValue('--lobby-cat-full')) - height || 0
    const at = (part, turn = 0) => `translateY(${height * part}px) rotate(${turn}deg)`
    const cut = 'inset(-300px -80px 0 -80px)'
    stage.animate([{ clipPath: cut }, { clipPath: cut }], duration * 0.82)
    land(cat, duration)
    return cat.animate(
      [
        { transform: at(1.15), easing: OUT },
        { transform: at(0.55), offset: 0.16 },
        { transform: at(0.55, -5), offset: 0.3, easing: SWING },
        { transform: at(0.55, 5), offset: 0.46 },
        { transform: at(0.55, 5), offset: 0.52, easing: SWING },
        { transform: at(0.75), offset: 0.62, easing: OUT },
        { transform: `translateY(${-hang - 10}px)`, offset: 0.82, easing: IN },
        { transform: 'none' },
      ],
      duration,
    )
  },
  // Head over heels, overshooting a little and rocking back.
  roll(cat, stage) {
    const width = stage.offsetWidth
    cat.style.transformOrigin = '50% 55%'
    const at = (x, turn, lift = 0) => `translate(${width * x}px, ${-width * lift}px) rotate(${turn}deg)`
    return cat.animate(
      [
        { transform: at(-2, -540), opacity: 0 },
        { transform: at(-1.7, -450, 0.04), opacity: 1, offset: 0.1 },
        { transform: at(-1, -240, 0.02), opacity: 1, offset: 0.36 },
        { transform: at(-0.21, -70, 0.05), offset: 0.6, easing: OUT },
        { transform: at(0.05, 16, 0.03), offset: 0.76, easing: SWING },
        { transform: at(0, -8, 0.01), offset: 0.89, easing: SWING },
        { transform: 'none' },
      ],
      1150,
    )
  },
  // For everyone who remembers a certain purple ape.
  vine(cat, stage) {
    const width = stage.offsetWidth
    const swinging = 2700
    const falling = 240
    // Held in the raised paw: everything turns and grows around it.
    const paw = stage.closest('.lobby-cat-wrap--flip') ? 0.89 : 0.11
    const body = cat.firstElementChild
    cat.style.transformOrigin = `${paw * 100}% 50%`
    // The vine comes out of a fixed spot up there, where it fades out (.cat-sky): it moves, that doesn't.
    const sky = node(stage, 'cat-sky')
    sky.style.height = `${width * 2.4}px`
    stage.prepend(sky)
    const hanger = node(sky, 'cat-sky__hanger')
    hanger.style.cssText = `width:${width}px;height:${stage.offsetHeight}px;transform-origin:${cat.style.transformOrigin}`
    const vine = node(hanger, 'cat-vine')
    vine.style.left = `${paw * 100}%`
    const at = ([x, y, turn, scale]) => `translate(${width * x}px, ${-width * y}px) rotate(${turn}deg) scale(${scale})`
    // A heavy pendulum: slow up there, fastest at the bottom, hanging for a moment before it lets go.
    const path = Array.from({ length: 61 }, (_, i) => {
      const t = (i / 60) ** 1.15
      return along(SWING_IN, 0.3 * t + 0.7 * t * t * (3 - 2 * t))
    })
    const moves = path.map((point) => ({ transform: at(point) }))
    const swing = cat.animate(moves, { duration: swinging, fill: 'forwards' })
    hanger.animate(moves, { duration: swinging, fill: 'forwards' })
    // Long enough to reach up there from far away, where it is small.
    const long = width * 3
    vine.style.height = `${long}px`
    vine.animate(path.map((point) => ({ height: `${long / point[3]}px` })), swinging)
    vine.animate([{ transform: 'none', easing: IN }, { transform: `translate(${width * 0.3}px, ${-width * 2.6}px)` }], { duration: 480, delay: swinging, fill: 'forwards' }).onfinish = () => sky.remove()
    // It hangs from that paw, and is still purple while it gets its bearings. Then a puff, and it is itself again.
    const purple = swinging + falling + 1500
    // Its body follows the vine a moment later, and swings through at the end.
    const lean = (degrees) => ({ transform: `rotate(${paw < 0.5 ? degrees : -degrees}deg)`, easing: SWING })
    body.animate([lean(10), { ...lean(16), offset: 0.5 }, { ...lean(27), offset: 0.74 }, { ...lean(-3), offset: 0.93 }, lean(4)], swinging)
    body.animate([lean(4), { transform: 'none' }], { duration: falling, delay: swinging })
    body.animate([{ filter: PURPLE }, { filter: PURPLE }], purple)
    land(cat, swinging + falling, 1.3)
    dust(stage, swinging + falling)
    cloud(stage, purple - FULL - HOLD / 2)
    const fall = cat.animate([{ transform: at(SWING_IN.at(-1)), easing: IN }, { transform: 'none' }], { duration: falling, delay: swinging, fill: 'forwards' })
    fall.finished.then(
      () => [swing, fall].forEach((animation) => animation.cancel()),
      () => {},
    )
    return fall
  },
  // Three hops from the left, each lower than the one before.
  hops: (cat, stage) => hop(cat, stage, [-stage.offsetWidth * 2.1, 0], [0.75, 0.5, 0.25], { fade: true }),
  // In much too fast: leans back, brakes, nearly tips over.
  skid(cat, stage) {
    const width = stage.offsetWidth
    const at = (x, turn) => `translateX(${width * x}px) rotate(${turn}deg)`
    dust(stage, 300, -1)
    dust(stage, 430, -0.7)
    return cat.animate(
      [
        { transform: at(-2.4, -6), opacity: 0 },
        { transform: at(-1.9, -8), opacity: 1, offset: 0.08 },
        { transform: at(-0.5, -17), offset: 0.3, easing: OUT },
        { transform: at(0.02, -15), offset: 0.58, easing: SWING },
        { transform: at(0.04, 13), offset: 0.74, easing: SWING },
        { transform: at(0, -5), offset: 0.88, easing: SWING },
        { transform: 'none' },
      ],
      1050,
    )
  },
  // Loooong cat. It stretches up from its place, wobbles, and snaps back.
  long(cat, stage) {
    // From the foot of its bongos, so they don't stretch down over what's below.
    cat.style.transformOrigin = '50% var(--lobby-cat-full)'
    dust(stage, 1180)
    return cat.animate(
      [
        { transform: 'scale(0.7, 0)', easing: OUT },
        { transform: 'scale(0.66, 2.7)', offset: 0.3, easing: SWING },
        { transform: 'scale(0.7, 2.5) skewX(5deg)', offset: 0.42, easing: SWING },
        { transform: 'scale(0.68, 2.6) skewX(-5deg)', offset: 0.55, easing: SWING },
        { transform: 'scale(0.62, 2.85)', offset: 0.68, easing: IN },
        { transform: 'scale(1.3, 0.55)', offset: 0.79, easing: OUT },
        { transform: 'scale(0.93, 1.12)', offset: 0.89, easing: SWING },
        { transform: 'none' },
      ],
      1500,
    )
  },
  // Tossed up like a coin, three turns.
  coin(cat, stage) {
    const flying = 950
    land(cat, flying)
    dust(stage, flying)
    return cat.animate(
      frames(36, (u) => ({ transform: `translateY(${-stage.offsetWidth * 4.4 * u * (1 - u)}px) ${spin(stage, `rotateY(${1080 * u}deg)`)} scale(${Math.min(1, 0.25 + u * 1.6)})`, opacity: Math.min(1, u * 10) })),
      flying,
    )
  },
  // A tiny cat drops in, looks around, and grows in steps like in an old jump and run.
  levelup(cat, stage) {
    const at = (size, turn = 0, y = 0) => `translateY(${-stage.offsetWidth * y}px) scale(${size}) rotate(${turn}deg)`
    const duration = 1900
    land(cat, duration)
    return cat.animate(
      [
        { transform: at(0.3, 0, 1.1), opacity: 0, easing: IN },
        { transform: at(0.3), opacity: 1, offset: 0.17, easing: OUT },
        { transform: at(0.3, 0, 0.14), offset: 0.23, easing: IN },
        { transform: at(0.3), offset: 0.29, easing: SWING },
        { transform: at(0.3, -9), offset: 0.38, easing: SWING },
        { transform: at(0.3, 9), offset: 0.49, easing: SWING },
        ...[0.3, 0.6, 0.3, 0.6, 0.3, 0.6, 1, 0.6, 1].map((size, i) => ({ transform: at(size), offset: 0.57 + i * 0.047, easing: 'step-end' })),
        { transform: 'none' },
      ],
      duration,
    )
  },
  // A picture over a 56k modem: line by line, with a break in the middle.
  modem(cat) {
    const shown = (part) => ({ clipPath: `inset(-30% -30% ${130 - part * 200}% -30%)` })
    const duration = 1900
    land(cat, duration, 0.7)
    return cat.animate(
      [
        { ...shown(0), easing: 'steps(7)' },
        { ...shown(0.42), offset: 0.33, easing: 'step-end' },
        { ...shown(0.42), offset: 0.55, easing: 'steps(3)' },
        { ...shown(0.62), offset: 0.7, easing: 'step-end' },
        { ...shown(0.62), offset: 0.78, easing: 'steps(6)' },
        { ...shown(1) },
      ],
      duration,
    )
  },
  // Down on a balloon, which flies on without it.
  balloon(cat, stage) {
    const duration = 2500
    const balloon = balloonOver(cat)
    letGo(balloon, stage, duration + 80)
    land(cat, duration, 0.7)
    return cat.animate(
      frames(40, (u) => ({ transform: `translateY(${-stage.offsetWidth * 2.3 * (1 - u) ** 1.5}px) rotate(${Math.sin(u * Math.PI * 3) * 9 * (1 - u * u)}deg)`, opacity: Math.min(1, u * 6) })),
      duration,
    )
  },
  // A parcel arrives. Something moves in there.
  box(cat, stage) {
    const width = stage.offsetWidth
    const falling = 330
    const open = 1500
    const gone = 2350
    const box = node(stage, 'cat-box')
    box.animate([{ transform: `translateY(${-width * 1.7}px)`, opacity: 0, easing: IN }, { opacity: 1, offset: 0.2 }, { transform: 'none' }], { duration: falling, fill: 'backwards' })
    box.animate([{ transform: 'scale(1.08, 0.88)', easing: OUT }, { transform: 'none' }], { duration: 260, delay: falling })
    for (const delay of [680, 1120]) box.animate([0, -5, 5, -4, 4, 0].map((turn) => ({ transform: `rotate(${turn}deg) translateY(${turn ? -3 : 0}px)` })), { duration: 300, delay })
    dust(stage, falling)
    setTimeout(() => box.classList.add('is-open'), open)
    cloud(stage, gone - FULL)
    setTimeout(() => box.remove(), gone)
    const at = (y, x = 1, tall = 1) => `translateY(${-width * y}px) scale(${x}, ${tall})`
    const duration = gone + 260
    land(cat, duration, 0.8)
    return cat.animate(
      [
        { transform: at(0, 0.85, 0.6), opacity: 0 },
        { transform: at(0, 0.85, 0.6), opacity: 0, offset: (open - 20) / duration },
        { transform: at(0, 0.85, 0.6), opacity: 1, offset: open / duration, easing: OUT },
        { transform: at(0.62, 0.95, 1.12), offset: (open + 220) / duration, easing: SWING },
        { transform: at(0.46), offset: (open + 420) / duration },
        { transform: at(0.46), offset: gone / duration, easing: IN },
        { transform: 'none' },
      ],
      duration,
    )
  },
}

/*
 * The way home: `from` is how far away it still is ([x, y] in px, `scale`).
 * The cat already stands in its place; it is only shown on its way there.
 */
export const HOMEWARD = {
  // One big leap with a somersault.
  leap(cat, stage, { x, y, scale }) {
    const width = stage.offsetWidth
    const crouch = 200
    const duration = Math.min(1250, 620 + Math.hypot(x, y) * 0.55)
    const high = Math.min(width * 2, width * 0.8 + Math.abs(x) * 0.18)
    const start = `translate(${x}px, ${y}px)`
    const flying = (t) => {
      const u = Math.max(0, (t * (duration + crouch) - crouch) / duration)
      const turn = u * u * (3 - 2 * u) * (x < 0 ? 360 : -360)
      return u ? `translate(${mix(x, 0, u)}px, ${mix(y, 0, u) - 4 * high * u * (1 - u)}px) ${spin(stage, `rotate(${turn}deg)`)} scale(${mix(scale, 1, u)})` : `${start} scale(${scale * (1 + t * 0.9)}, ${scale * (1 - t * 1.8)})`
    }
    land(cat, duration + crouch, 1.2)
    dust(stage, duration + crouch)
    return cat.animate(frames(48, (t) => ({ transform: flying(t) })), duration + crouch)
  },
  // Skipping all the way.
  skip: (cat, stage, { x, y, scale }) => hop(cat, stage, [x, y], Array(Math.min(6, Math.max(2, Math.round(Math.hypot(x, y) / stage.offsetWidth / 1.3)))).fill(0.38), { scale }),
  // Gone here, there again.
  poof(cat, stage, { x, y, scale }) {
    const there = FULL + 420
    cloud(stage, 0, [x, y])
    cloud(stage, there)
    const duration = there + 620
    const away = `translate(${x}px, ${y}px) scale(${scale})`
    return cat.animate(
      [
        { transform: away },
        { transform: away, offset: (FULL + 10) / duration, easing: 'step-end' },
        { transform: 'scale(0)', offset: (FULL + 11) / duration },
        { transform: 'scale(0)', offset: (there + 60) / duration, easing: OUT },
        { transform: 'scale(1.1, 1.16)', offset: (there + 330) / duration, easing: SWING },
        { transform: 'scale(1.04, 0.93)', offset: (there + 470) / duration, easing: SWING },
        { transform: 'none' },
      ],
      duration,
    )
  },
  // By balloon, no hurry.
  balloon(cat, stage, { x, y, scale }) {
    const width = stage.offsetWidth
    const duration = Math.min(3200, 1900 + Math.hypot(x, y))
    const balloon = balloonOver(cat)
    balloon.animate([{ transform: 'scale(0)', easing: OUT }, { transform: 'scale(1.1)', offset: 0.8 }, { transform: 'none' }], 320)
    letGo(balloon, stage, duration + 80)
    land(cat, duration, 0.7)
    return cat.animate(
      frames(48, (t) => {
        const u = t * t * (3 - 2 * t)
        return { transform: `translate(${mix(x, 0, u)}px, ${mix(y, 0, u) - Math.sin(Math.PI * t) * width * 0.6}px) rotate(${Math.sin(t * Math.PI * 4) * 7 * Math.sin(Math.PI * t)}deg) scale(${mix(scale, 1, u)})` }
      }),
      duration,
    )
  },
}

HOMEWARD.jetpack = (cat, stage, { x, y, scale }) => {
  const width = stage.offsetWidth
  const duration = Math.min(2700, 1700 + Math.hypot(x, y) * 0.6)
  const dry = 0.9
  const at = (t) => {
    if (t < 0.17) return [x + Math.sin(t * 260) * 2, y, 0]
    // Up, across, down to a hover; then the tank is empty.
    const height = 0.9 * smooth(t, 0.17, 0.42) * (1 - smooth(t, 0.6, 0.88)) + 0.24 * (t < dry ? smooth(t, 0.17, 0.35) : 1 - ((t - dry) / (1 - dry)) ** 2)
    const across = smooth(t, 0.22, 0.84)
    const lean = Math.sign(-x) * 22 * Math.sin(Math.PI * across) + Math.sin(t * 34) * 3 * (1 - smooth(t, 0.8, dry))
    return [mix(x, 0, across), mix(y, 0, smooth(t, 0.3, 0.86)) - height * width, lean]
  }
  return touchDown(cat, stage, duration, dry, at, (t) => mix(scale, 1, smooth(t, 0.2, 0.84)))
}

// Picked up where it is and flown home; the helicopter turns around (`way`: 1 to the right) for one to the left.
HOMEWARD.helicopter = (cat, stage, { x, y, scale }) => {
  const width = stage.offsetWidth
  const upThere = outOfSight(stage, y, scale)
  const up = outOfSight(stage)
  const heli = helicopter(cat, stage)
  // All of them turn around the foot of the bongos, a bit under the line `y` is about.
  const under = Number.parseFloat(getComputedStyle(stage).getPropertyValue('--lobby-cat-full')) - stage.offsetHeight || 0
  const way = x > 0 ? -1 : 1
  const hopping = 500
  const landed = coming(upThere)
  const start = landed + hopping + 100
  const there = start + Math.min(2400, 1200 + Math.hypot(x, y) * 0.7)
  const out = there + 150
  const total = out + 330 + leaving(up)
  const part = (time, from, to) => Math.min(1, Math.max(0, (time - from) / (to - from)))
  // Where the helicopter is: [x, y, lean, size].
  const flying = (time) => {
    if (time < start) {
      const [left, height, lean] = APPROACH(part(time, 0, landed), upThere)
      return [x + way * left * width, y - height * width, way * lean, scale]
    }
    if (time > out + 330) {
      const [left, height, lean] = DEPARTURE(part(time, out + 330, total), up)
      return [way * left * width, -height * width, way * lean, 1]
    }
    const u = part(time, start, there)
    const across = smooth(u, 0.08, 0.92)
    const height = 0.8 * smooth(u, 0, 0.3) * (1 - smooth(u, 0.65, 1))
    return [mix(x, 0, across), mix(y, 0, smooth(u, 0.1, 0.9)) - height * width, way * 12 * Math.sin(Math.PI * across) + Math.sin(u * 24) * 1.5 * Math.sin(Math.PI * u), mix(scale, 1, across)]
  }
  const move = ([left, top, lean, size]) => `translate(${left}px, ${top + under * (size - 1)}px) rotate(${lean}deg) scale(${size})`
  const steps = Math.round(total / 40)
  for (const piece of stage.querySelectorAll('.cat-heli')) {
    piece.animate(
      frames(steps, (t) => ({ transform: `${move(flying(t * total))} scaleX(${way})` })),
      { duration: total, fill: 'forwards' },
    ).onfinish = heli.remove
  }
  // In front of all of it until it's at the top of its hop, and again when it gets out.
  heli.out(0, true)
  heli.out(landed + hopping / 2, false)
  heli.out(out + hopping / 2, true)
  // Unless it was caught meanwhile.
  const look = (delay, dx) => setTimeout(() => heli.isHere() && face(cat, dx), delay)
  look(landed + hopping / 2, Math.abs(x) > width / 4 ? way : 0)
  look(out + hopping / 2, 0)
  dust(stage, there)
  dust(stage, out + hopping)
  land(cat, out + hopping)
  return cat.animate(
    frames(steps, (t) => {
      const time = t * total
      const inside = part(time, landed, landed + hopping) - part(time, out, out + hopping)
      const hop = inside > 0 && inside < 1 ? 2.4 * inside * (1 - inside) : 0
      const at = time < landed + hopping ? [x, y, 0, scale] : time < out ? flying(time) : [0, 0, 0, 1]
      return { transform: `${move(at)} translateY(${-(inside * heli.seat + hop * width)}px)` }
    }),
    total,
  )
}

/* Leaving for a home that can't be seen from here. The cat stays gone (`fill`) until its animations are cancelled. */
export const LEAVING = {
  poof(cat, stage) {
    cloud(stage)
    return cat.animate([{ transform: 'none' }, { transform: 'none', offset: 0.93, easing: 'step-end' }, { transform: 'scale(0)' }], { duration: FULL + 40, fill: 'forwards' })
  },
  launch(cat, stage) {
    const crouch = 'scale(1.16, 0.66)'
    dust(stage, 520)
    return cat.animate(
      [
        { transform: 'none', easing: OUT },
        { transform: crouch, offset: 0.24 },
        { transform: `${crouch} translateX(-2px)`, offset: 0.32 },
        { transform: `${crouch} translateX(2px)`, offset: 0.4 },
        { transform: `${crouch} translateX(-2px)`, offset: 0.48 },
        { transform: crouch, offset: 0.55, easing: 'cubic-bezier(0.4, 0, 1, 0.8)' },
        { transform: `translateY(${-stage.getBoundingClientRect().bottom - stage.offsetWidth}px) scale(0.8, 1.35)` },
      ],
      { duration: 950, fill: 'forwards' },
    )
  },
  jetpack(cat, stage) {
    const duration = 1700
    const up = stage.getBoundingClientRect().bottom + stage.offsetWidth
    const at = (t) => {
      const u = Math.max(0, (t - 0.24) / 0.76)
      return u ? [Math.sin(u * 8) * stage.offsetWidth * 0.3 * u, -up * u ** 2.2, Math.cos(u * 8) * 16 * Math.min(1, u * 3)] : [Math.sin(t * 260) * 2, 0, 0]
    }
    strapOn(cat, stage, duration, duration, at)
    return cat.animate(
      frames(50, (t) => {
        const [left, top, lean] = at(t)
        return { transform: `translate(${left}px, ${top}px) ${spin(stage, `rotate(${lean}deg)`)}` }
      }),
      { duration, fill: 'forwards' },
    )
  },
  // It's picked up: lands, the cat hops in, and off they go.
  helicopter(cat, stage) {
    const up = outOfSight(stage)
    const heli = helicopter(cat, stage)
    const landed = coming(up)
    const inside = landed + 560
    const start = inside + 200
    const taking = leaving(up)
    const duration = start + taking
    const way = flight(stage, 32, (u) => APPROACH(u, up))
    const away = flight(stage, 24, (u) => DEPARTURE(u, up))
    for (const part of stage.querySelectorAll('.cat-heli')) {
      part.animate([...way.map((transform, i) => ({ transform, offset: ((i / 32) * landed) / duration })), ...away.map((transform, i) => ({ transform, offset: (start + (i / 24) * taking) / duration }))], { duration, fill: 'forwards' })
    }
    // Behind the cat until that is at the top of its hop.
    heli.out(0, true)
    heli.out(landed + 330, false)
    // It watches it come, and looks ahead once it's in (unless it was caught meanwhile).
    setTimeout(() => heli.isHere() && face(cat, 1), landed + 330)
    dust(stage, landed, 0.1)
    const at = (time) => time / duration
    const seat = `translateY(${-heli.seat}px)`
    return cat.animate(
      [
        { transform: 'none' },
        { transform: 'none', offset: at(landed), easing: OUT },
        { transform: 'scale(1.12, 0.8)', offset: at(landed + 110), easing: OUT },
        { transform: `translateY(${-stage.offsetWidth * 0.95}px) rotate(7deg)`, offset: at(landed + 340), easing: IN },
        { transform: seat, offset: at(inside) },
        ...away.map((move, i) => ({ transform: `${move} ${seat}`, offset: at(start + (i / 24) * taking) })),
      ],
      { duration, fill: 'forwards' },
    )
  },
  balloon(cat, stage) {
    const balloon = balloonOver(cat)
    balloon.animate([{ transform: 'scale(0)', easing: OUT }, { transform: 'scale(1.1)', offset: 0.8 }, { transform: 'none' }], 320)
    const up = Math.min(stage.getBoundingClientRect().bottom + stage.offsetWidth, stage.offsetWidth * 4)
    return cat.animate(
      frames(30, (u) => ({ transform: `translateY(${-up * u * u}px) rotate(${Math.sin(u * Math.PI * 3) * 8 * u}deg)`, opacity: u < 0.75 ? 1 : (1 - u) / 0.25 })),
      { duration: 1700, fill: 'forwards' },
    )
  },
}

const any = (ways) => Object.values(ways)[Math.floor(Math.random() * Object.keys(ways).length)]
export const isCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.matches('.motion-reduce, .motion-none')

/* It looks where it's going: `dx` > 0 is to the right; without a way to the side it stands as usual (LobbyCat.css). */
function face(cat, dx) {
  if (dx) cat.dataset.facing = dx > 0 ? 'right' : 'left'
  else delete cat.dataset.facing
}
/* The ways in that come from the left. The vine turns with the cat itself. */
const RIGHTWARDS = ['jetpack', 'helicopter', 'roll', 'hops', 'skid']

/* Without its bongos: it ends at the line it sits on. */
function bare(cat, stage, on) {
  cat.toggleAttribute('data-bare', on)
  if (on) stage.style.setProperty('--lobby-cat-full', `${stage.offsetHeight}px`)
  else stage.style.removeProperty('--lobby-cat-full')
}

/* Its bongos turn up above it and drop in front of it, one after the other; then it tries them (`tap(left | right | up)`). */
function equip(cat, stage, tap) {
  bare(cat, stage, false)
  const drums = [...cat.querySelectorAll('[data-drum]')]
  if (!drums.length) return
  const duration = 620
  const second = 190
  const high = -stage.offsetWidth * 0.72
  for (const drum of drums) {
    const right = drum.dataset.drum === 'right'
    const turn = right ? 14 : -14
    drum.animate(
      [
        { transform: `translateY(${high * 0.85}px) rotate(${turn}deg) scale(0)`, easing: OUT },
        { transform: `translateY(${high}px) rotate(${turn}deg) scale(1.06)`, offset: 0.34, easing: IN },
        { transform: 'scale(0.96, 1.05)', offset: 0.64 },
        { transform: 'scale(1.12, 0.8)', offset: 0.72, easing: OUT },
        { transform: 'translateY(-4px) scale(0.97, 1.04)', offset: 0.86, easing: SWING },
        { transform: 'none' },
      ],
      { duration, delay: right ? second : 0, fill: 'backwards' },
    )
  }
  if (tap) ['left', 'up', 'right', 'up'].forEach((side, i) => setTimeout(tap, duration + second + 40 + i * 110, side))
}

/** Plays the entrance `kind`: the cat comes with empty paws and gets its bongos once it's there. */
export function enter(kind, cat, stage, { dress = null, tap = null, onEntered = null } = {}) {
  cat.toggleAttribute('data-moving', true)
  bare(cat, stage, true)
  face(cat, RIGHTWARDS.includes(kind) ? 1 : 0)
  const way = WAYS[kind](cat, stage, dress)
  way.onfinish = () => {
    cat.style.transformOrigin = ''
    cat.removeAttribute('data-moving')
    face(cat, 0)
    equip(cat, stage, tap)
    onEntered?.(kind)
  }
  // Caught on its way in.
  way.oncancel = () => {
    dress?.(false)
    if (!cat.hasAttribute('data-moving')) face(cat, 0)
  }
}

/** Takes everything back at once: the cat stands still where it is. */
export function stopCat(cat, stage) {
  // Not its breathing: a cancelled CSS animation doesn't come back.
  for (const animation of [...stage.getAnimations(), ...cat.getAnimations({ subtree: true })]) if (!(animation instanceof CSSAnimation)) animation.cancel()
  cat.removeAttribute('data-moving')
  face(cat, 0)
  bare(cat, stage, false)
  for (const extra of stage.querySelectorAll('.cat-cloud, .cat-balloon, .cat-jetpack, .cat-heli, .cat-grave, .cat-box, .cat-sky')) extra.remove()
  cat.style.transformOrigin = ''
}

/**
 * Caught at `x`, `y` (in the window) while it's on the move: all of that stops,
 * and it turns upright in the hand. Returns where it's held (shares of the cat),
 * or null if it wasn't moving.
 */
export function catchCat(cat, stage, x, y) {
  if (!cat?.hasAttribute('data-moving')) return null
  const { transform, transformOrigin } = getComputedStyle(cat)
  const [left, top] = transformOrigin.split(' ').map(Number.parseFloat)
  // Flat, also in the middle of a 3D turn.
  const { m11, m12, m21, m22, m41, m42 } = new DOMMatrix(transform)
  const box = stage.getBoundingClientRect()
  const zoom = box.width / stage.offsetWidth
  const point = new DOMMatrix([m11, m12, m21, m22, m41, m42]).inverse().transformPoint({ x: (x - box.left) / zoom - left, y: (y - box.top) / zoom - top })
  const grip = Number.isFinite(point.x) ? { x: (point.x + left) / stage.offsetWidth, y: (point.y + top) / stage.offsetHeight } : { x: 0.5, y: 0.5 }
  stopCat(cat, stage)
  const origin = `${grip.x * 100}% ${grip.y * 100}%`
  cat.animate([{ transform: `matrix(${[m11, m12, m21, m22]}, 0, 0)`, transformOrigin: origin }, { transform: 'none', transformOrigin: origin }], { duration: 220, easing: OUT })
  stage.dispatchEvent(new Event('cat-moves'))
  return grip
}

/** Home from `from` ({ x, y, scale }), or away without one; resolves when it's there (false: interrupted). */
export function travel(cat, stage, from) {
  stopCat(cat, stage)
  cat.toggleAttribute('data-moving', true)
  const go = any(from ? HOMEWARD : LEAVING)
  // Not when it's just gone and there again, nor nearly straight up or down. The helicopter picks it up first.
  if (from && ![HOMEWARD.poof, HOMEWARD.helicopter].includes(go) && Math.abs(from.x) > stage.offsetWidth / 4) face(cat, -from.x)
  const way = go(cat, stage, from)
  // Its speech bubble goes along (cult/useBubbleFollow.js).
  stage.dispatchEvent(new Event('cat-moves'))
  return way.finished.then(
    () => {
      cat.removeAttribute('data-moving')
      face(cat, 0)
      if (from) cat.style.transformOrigin = ''
      return true
    },
    () => {
      // Interrupted, unless it's already on another way.
      if (!cat.hasAttribute('data-moving')) face(cat, 0)
      return false
    },
  )
}

const KEY = 'homesite:cat-entrance'
let entered = false

/**
 * Brings the cat in: `cat` is the moving part inside the `stage`. Waits until
 * its pictures are there and it is on screen. Returns how to stop waiting;
 * `onEntered(kind)` is called once it has arrived. `tap(side)` moves its paws;
 * `dress(true)` puts a zombie skin on the cat (a promise: when it's loaded) until `dress(false)`; null without such skins.
 */
export function enterCat(cat, stage, { onEntered, tap, dress = null }) {
  if (entered || isCalm()) return undefined
  cat.style.opacity = '0'
  let visible = false
  const start = () => {
    if (entered || !visible || !cat.querySelector('img')) return
    entered = true
    stop()
    let last = null
    try {
      last = localStorage.getItem(KEY)
    } catch {
      // storage blocked: any of them
    }
    const kind = pickEntrance(last, Math.random, dress ? null : 'zombie')
    try {
      localStorage.setItem(KEY, kind)
    } catch {
      // see above
    }
    const play = () => {
      cat.style.opacity = ''
      enter(kind, cat, stage, { dress, tap, onEntered })
      stage.dispatchEvent(new Event('cat-moves'))
    }
    if (kind === 'zombie') dress(true).then(play)
    else play()
  }
  const pictures = new MutationObserver(start)
  pictures.observe(cat, { childList: true, subtree: true })
  const onScreen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    start()
  })
  onScreen.observe(stage)
  const stop = () => {
    pictures.disconnect()
    onScreen.disconnect()
  }
  return () => {
    stop()
    cat.style.opacity = ''
  }
}
