/*
 * How the lobby cat comes in, once per page load (components/cult/LobbyCat.jsx):
 * a random way each time, never the same twice in a row. Also how it goes home
 * and leaves (`travel`), for cult/SiteCat.jsx. The clouds, the vine,
 * the balloon and the box are drawn like the game's art and removed again.
 * Everything moves upwards or in from the left: that never makes the page wider.
 */

import { APPROACH, DEPARTURE, FULL, HOLD, IN, OUT, SWING, along, balloonOver, cloud, coming, dust, face, flight, frames, helicopter, hop, isCalm, land, leaving, letGo, node, outOfSight, smooth, spin, touchDown } from './catMoves.js'
import { art, hasArt, loadArt, loadPoof, poof } from './catProps.js'
import { HOMEWARD, LEAVING } from './catTrips.js'
import { isSnowy } from './snowCat.js'
import { seasonFor } from '../../shared/seasons.mjs'

const WEIGHTS = { poof: 2, drop: 2, peek: 2, roll: 2, vine: 1, hops: 2, skid: 2, long: 2, coin: 2, levelup: 2, modem: 2, balloon: 2, box: 2, zombie: 2, helicopter: 2, jetpack: 2, climb: 2, sled: 3, pumpkin: 5 }
export const ENTRANCES = Object.keys(WEIGHTS)

/** A random way in, not the `last` one, nor any `without` (see `notNow`). */
export function pickEntrance(last, random = Math.random, without = []) {
  const pool = ENTRANCES.filter((kind) => kind !== last && !without.includes(kind)).flatMap((kind) => Array(WEIGHTS[kind]).fill(kind))
  return pool[Math.floor(random() * pool.length)]
}
/** What it can't do today: a sled needs winter, a pumpkin Halloween. */
export const notNow = (date = new Date()) => [!isSnowy(date) && 'sled', seasonFor(date) !== 'halloween' && 'pumpkin'].filter(Boolean)

const PURPLE = 'brightness(0.47) sepia(1) saturate(2.3) hue-rotate(228deg)'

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
    poof(stage, change - FULL)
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
    poof(stage)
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
    const box = node(stage, 'cat-box')
    // A present, this time of the year.
    if (new Date().getMonth() === 11) art(box, 'Object Bow Emoji', stage.offsetWidth * 0.42, 'cat-box__bow')
    return outOf(box, cat, stage)
  },
  // The same with a pumpkin, on Halloween.
  pumpkin: (cat, stage) => outOf(art(stage, 'Object Jack O Lantern Emoji', stage.offsetWidth * 0.94, 'cat-pumpkin cat-extra'), cat, stage),
  // Two paws on the edge, a slip, once more, and up.
  climb(cat, stage) {
    const width = stage.offsetWidth
    const height = stage.offsetHeight
    const duration = 2900
    const hang = Number.parseFloat(getComputedStyle(stage).getPropertyValue('--lobby-cat-full')) - height || 0
    const paws = [-1, 1].map((side) => {
      const paw = node(stage, 'cat-paw cat-extra')
      paw.style.left = `${width * (0.5 + side * 0.3)}px`
      return paw
    })
    const off = { transform: `translateY(${width * 0.2}px)`, opacity: 0 }
    const on = { transform: 'none', opacity: 1 }
    // [time, state] per paw; the right one loses its hold at 0.4.
    const holds = [[[0, off], [0.05, on], [0.84, on], [0.88, off], [1, off]], [[0, off], [0.1, off], [0.15, on], [0.38, on], [0.43, off], [0.52, off], [0.57, on], [0.84, on], [0.88, off], [1, off]]]
    paws.forEach((paw, i) => {
      paw.animate(holds[i].map(([offset, state]) => ({ ...state, offset, easing: OUT })), { duration, fill: 'both' }).onfinish = () => paw.remove()
    })
    // Cut off at the line it climbs over (as in `peek`): only the cat, the paws lie on it.
    const at = (part, turn = 0, x = 0) => ({ transform: `translate(${width * x}px, ${height * part}px) rotate(${turn}deg)`, clipPath: `inset(-300px -80px ${Math.max(0, height * part)}px -80px)` })
    land(cat, duration)
    dust(stage, duration - 20)
    return cat.animate(
      [
        { ...at(1.2), offset: 0 },
        { ...at(1.2), offset: 0.16, easing: OUT },
        { ...at(0.5, 2), offset: 0.3, easing: SWING },
        { ...at(0.46, -2), offset: 0.38, easing: IN },
        { ...at(0.86, -9, -0.05), offset: 0.45, easing: SWING },
        { ...at(0.82, 7, -0.04), offset: 0.51, easing: SWING },
        { ...at(0.84, -3, -0.02), offset: 0.57, easing: SWING },
        { ...at(0.7), offset: 0.66, easing: OUT },
        { ...at(0.4, 3), offset: 0.74, easing: SWING },
        { ...at(0.44, -2), offset: 0.79, easing: OUT },
        { transform: `translateY(${-hang - 14}px)`, clipPath: 'inset(-300px -80px 0 -80px)', offset: 0.91, easing: IN },
        { transform: 'none', clipPath: 'inset(-300px -80px -300px -80px)' },
      ],
      duration,
    )
  },
  // Down a hill that isn't there, over a bump, and a stop in a spray of snow. The sled goes on without it.
  sled(cat, stage) {
    const width = stage.offsetWidth
    const duration = 1700
    const seat = width * 0.13
    const sled = node(stage, 'cat-sled cat-extra')
    stage.prepend(sled)
    // [x, y (up), lean]
    const way = [[-3.2, 1.25, 20], [-2.5, 0.92, 22], [-1.8, 0.52, 23], [-1.25, 0.2, 14], [-0.95, 0.24, -14], [-0.6, 0.42, -4], [-0.3, 0.16, 11], [-0.1, 0, 0], [0, 0, 0]]
    const at = (t) => along(way, t < 0.8 ? t * 1.06 : 0.848 + 0.152 * (1 - (1 - (t - 0.8) / 0.2) ** 2))
    const move = ([x, y, lean]) => `translate(${x * width}px, ${-y * width}px) rotate(${lean}deg)`
    sled.animate([...frames(40, (t) => ({ transform: move(at(t)), opacity: Math.min(1, t * 8), offset: t * 0.62 })), { transform: `translate(${width * 0.5}px, 0)`, opacity: 1, offset: 0.8 }, { transform: `translate(${width * 1.5}px, 0)`, opacity: 0 }], { duration: duration / 0.62, fill: 'both' }).onfinish = () => sled.remove()
    for (const [delay, x] of [[duration * 0.76, -0.25], [duration * 0.86, -0.05], [duration * 0.96, 0.1]]) dust(stage, delay, x)
    land(cat, duration + 300, 0.8)
    return cat.animate(
      [
        ...frames(40, (t) => ({ transform: `${move(at(t))} translateY(${-seat}px)`, opacity: Math.min(1, t * 8), offset: (t * duration) / (duration + 300) })),
        { transform: `translateY(${-width * 0.42}px) rotate(-6deg)`, offset: (duration + 150) / (duration + 300), easing: IN },
        { transform: 'none' },
      ],
      duration + 300,
    )
  },
}

/* A box (or pumpkin) drops in, something moves in there, the cat pops up, and the box is gone. */
function outOf(box, cat, stage) {
  const width = stage.offsetWidth
  const falling = 330
  const open = 1500
  const gone = 2350
  box.animate([{ transform: `translateY(${-width * 1.7}px)`, opacity: 0, easing: IN }, { opacity: 1, offset: 0.2 }, { transform: 'none' }], { duration: falling, fill: 'backwards' })
  box.animate([{ transform: 'scale(1.08, 0.88)', easing: OUT }, { transform: 'none' }], { duration: 260, delay: falling })
  for (const delay of [680, 1120]) box.animate([0, -5, 5, -4, 4, 0].map((turn) => ({ transform: `rotate(${turn}deg) translateY(${turn ? -3 : 0}px)` })), { duration: 300, delay })
  dust(stage, falling)
  setTimeout(() => box.classList.add('is-open'), open)
  poof(stage, gone - FULL)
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
}

/* Jumping it keeps its bongos; to ride, fly or dig it needs its paws, and gets them back when it's there. */
const WITH_BONGOS = [HOMEWARD.leap, HOMEWARD.skip, HOMEWARD.poof, LEAVING.poof, LEAVING.launch]
const any = (ways) => Object.values(ways)[Math.floor(Math.random() * Object.keys(ways).length)]
/* The ways in that come from the left. The vine turns with the cat itself. */
const RIGHTWARDS = ['sled', 'jetpack', 'helicopter', 'roll', 'hops', 'skid']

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
  for (const extra of stage.querySelectorAll('.cat-cloud, .cat-balloon, .cat-jetpack, .cat-heli, .cat-grave, .cat-box, .cat-sky, .cat-extra')) extra.remove()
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
  if (from && ![HOMEWARD.poof, HOMEWARD.helicopter, HOMEWARD.tunnel].includes(go) && Math.abs(from.x) > stage.offsetWidth / 4) face(cat, -from.x)
  const riding = !WITH_BONGOS.includes(go)
  if (riding) bare(cat, stage, true)
  const way = go(cat, stage, from)
  // Its speech bubble goes along (cult/useBubbleFollow.js).
  stage.dispatchEvent(new Event('cat-moves'))
  return way.finished.then(
    () => {
      cat.removeAttribute('data-moving')
      face(cat, 0)
      if (from) {
        cat.style.transformOrigin = ''
        if (riding) equip(cat, stage)
      }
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
let entered = -1

/**
 * Brings the cat in: `cat` is the moving part inside the `stage`. Waits until
 * its pictures are there and it is on screen. Returns how to stop waiting;
 * `onEntered(kind)` is called once it has arrived. `tap(side)` moves its paws;
 * once per page load, and again each time it's called (`turn`);
 * `dress(true)` puts a zombie skin on the cat (a promise: when it's loaded) until `dress(false)`; null without such skins.
 */
export function enterCat(cat, stage, { onEntered, tap, dress = null, turn = 0 }) {
  if (entered >= turn || isCalm()) return undefined
  cat.style.opacity = '0'
  let visible = false
  const start = () => {
    if (entered >= turn || !visible || !cat.querySelector('img')) return
    entered = turn
    stop()
    let last = null
    try {
      last = localStorage.getItem(KEY)
    } catch {
      // storage blocked: any of them
    }
    const without = [...notNow(), !dress && 'zombie', !hasArt('Object Jack O Lantern Emoji') && 'pumpkin']
    const kind = pickEntrance(last, Math.random, without)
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
    else if (['poof', 'pumpkin', 'box'].includes(kind)) Promise.all([loadArt('Object Jack O Lantern Emoji', 'Object Bow Emoji'), loadPoof()]).then(play)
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
