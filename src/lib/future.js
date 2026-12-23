/*
 * The futuristic look (styles/future.css, components/Future.jsx): class
 * `is-future` on <html>. `aptt` in the terminal on /card installs it for this
 * visit and unlocks its setting (prefs.future: { unlocked, on, seen },
 * Settings → Look), which keeps it.
 */

import { isLight } from './catMoves.js'
import { followCards } from './snowPile.js'
import { blast, loadBlast } from './sounds.js'

let visiting = false
const listeners = new Set()

export const isVisiting = () => visiting
export function onVisit(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** On until the page is loaded again, or off. */
export function visitFuture(on) {
  visiting = on
  document.documentElement.classList.toggle('is-future', on)
  for (const listener of listeners) listener()
}

/*
 * The shock wave: how far it has come (0 to 1) at `share` of its time, and
 * the other way round. It bursts out and runs out of force.
 */
const WAVE_MS = 1600
const SPEND = 2 // how quickly it runs out of force
const reach = (share) => 1 - (1 - share) ** SPEND
export const waveHits = (far) => WAVE_MS * (1 - (1 - Math.min(far, 1)) ** (1 / SPEND))
const EASING = `linear(${Array.from({ length: 31 }, (_, step) => reach(step / 30).toFixed(4)).join(', ')})`

/*
 * What makes it a pressure wave and not a drawn ring: it bends the page where
 * it passes (a filter on <html>, which the transition keeps filming) and
 * smears old and new in a ring of blur over both. A picture of the ring says
 * how it bends: red and green = pushed where to. Its front is sharp, then
 * comes the pull back.
 */
const PUSH = 130
let ring
function drawRing() {
  if (ring) return ring
  const size = 512
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size })
  const context = canvas.getContext('2d')
  const image = context.createImageData(size, size)
  for (let at = 0; at < size * size; at++) {
    const [x, y] = [((at % size) + 0.5) / (size / 2) - 1, (Math.floor(at / size) + 0.5) / (size / 2) - 1]
    const far = Math.hypot(x, y)
    const behind = (1 - far) / 0.7 // 0 at its very front, 1 where it's over
    if (behind <= 0 || behind >= 1) continue
    const rise = Math.min(behind / 0.25, 1)
    const push = rise * rise * (3 - 2 * rise) * (1 - behind) ** 2 * (1 - 2.1 * behind) * 1.9
    image.data.set([128 - (127 * push * x) / far, 128 - (127 * push * y) / far, 0, 255], at * 4)
  }
  context.putImageData(image, 0, 0)
  return (ring = canvas.toDataURL())
}

/* The lens over the window; `move(radius, strength)` puts it somewhere. */
async function makeLens(x, y) {
  const href = drawRing()
  const holder = document.createElement('div')
  holder.className = 'future-lens'
  holder.innerHTML = `<svg width="0" height="0" aria-hidden="true"><filter id="future-shock" filterUnits="userSpaceOnUse" width="${window.innerWidth}" height="${window.innerHeight}" color-interpolation-filters="sRGB">
    <feFlood flood-color="rgb(128 128 0)" result="still" />
    <feImage href="${href}" preserveAspectRatio="none" result="ring" />
    <feMerge result="map"><feMergeNode in="still" /><feMergeNode in="ring" /></feMerge>
    <feDisplacementMap in="SourceGraphic" in2="map" scale="0" xChannelSelector="R" yChannelSelector="G" result="bent" />
    <feMerge><feMergeNode in="SourceGraphic" /><feMergeNode in="bent" /></feMerge>
  </filter></svg>`
  document.body.append(holder)
  await Object.assign(new Image(), { src: href }).decode()
  const [filter, picture, bend] = ['filter', 'feImage', 'feDisplacementMap'].map((name) => holder.querySelector(name))
  const place = (element, values) => Object.entries(values).forEach(([name, value]) => element.setAttribute(name, value))
  return {
    move(radius, strength) {
      // <html> counts from the top of the page, not of the window.
      const [left, top, half] = [window.scrollX, window.scrollY, Math.max(radius, 1)]
      place(filter, { x: left, y: top })
      place(picture, { x: left + x - half, y: top + y - half, width: half * 2, height: half * 2 })
      // Never more than its ring can take, or the page folds over itself.
      place(bend, { scale: 2 * Math.min(PUSH, radius * 0.17) * strength })
      document.documentElement.style.filter = 'url(#future-shock)'
    },
    remove() {
      document.documentElement.style.filter = ''
      holder.remove()
    },
  }
}

/* It goes with `animation`, picture by picture. Where bending is too slow, the wave goes on without it. */
function drive(lens, animation, move) {
  let [frames, since] = [0, 0]
  const step = (now) => {
    const { progress } = animation.effect.getComputedTiming()
    // The first pictures wait for the page's new look, they don't count.
    if (++frames === 4) since = now
    if (progress === null || progress === 1 || (frames === 12 && now - since > 8 * 60)) return lens.remove()
    move(progress)
    return requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}

/*
 * What it leaves where it went off: a white-hot ring that doesn't get far,
 * thins, breaks into arcs and burns out, and a few sparks.
 */
const HOT_MS = 950
function drawHotRing(x, y) {
  document.querySelector('.future-hot')?.remove() // two of them would stop the transition
  const holder = document.createElement('div')
  holder.className = 'future-hot'
  holder.style.cssText = `left: ${x}px; top: ${y}px`
  const sparks = Array.from({ length: 14 }, () => ({ angle: Math.random() * 2 * Math.PI, from: 60 + Math.random() * 40, to: 130 + Math.random() * 90, size: 1.5 + Math.random() * 2 }))
  holder.innerHTML = `<svg viewBox="-250 -250 500 500" aria-hidden="true"><circle class="future-hot__glow" pathLength="360" /><circle pathLength="360" />${sparks.map(({ size }) => `<rect x="${-size / 2}" y="${-size / 2}" width="${size}" height="${size}" />`).join('')}</svg>`
  document.body.append(holder)
  const colours = ['#fff', '#fff', '#fff3d0', '#ffc24a', '#ff5a2c', '#c81e10']
  const gaps = ['120 0 120 0 120 0', '120 0 120 0 120 0', '96 24 104 16 88 32', '70 50 92 28 60 60', '40 80 64 56 24 96', '6 114 12 108 4 116']
  const options = { duration: HOT_MS, easing: 'linear', fill: 'both' }
  const turn = Math.random() * 360
  for (const circle of holder.querySelectorAll('circle')) {
    const wide = circle.matches('.future-hot__glow') ? 4 : 1
    circle.animate({ r: ['26px', '88px', '112px', '126px', '134px', '138px'], strokeWidth: [16, 11, 6, 3, 2, 1].map((width) => `${width * wide}px`), stroke: colours, strokeDasharray: gaps, rotate: [`${turn}deg`, `${turn + 40}deg`], opacity: [1, 1, 1, 1, 0.9, 0] }, options)
  }
  holder.querySelectorAll('rect').forEach((spark, index) => {
    const { angle, from, to } = sparks[index]
    const at = (far) => `translate(${Math.cos(angle) * far}px, ${Math.sin(angle) * far}px)`
    spark.animate({ transform: [at(from), at(to)], fill: ['#fff', '#ffc24a', '#c81e10'], opacity: [1, 1, 0] }, { ...options, easing: 'cubic-bezier(.1,.7,.4,1)' })
  })
  setTimeout(() => holder.remove(), WAVE_MS + 300)
}

/* How the page shakes: [ms, right, down], each jolt on a spike of the blast (lib/sounds.js), so that it's felt when it's heard. */
const JOLTS = [[0, 0, 0], [25, -9, 6], [109, 8, -6], [189, -6, -4], [289, 5, 4], [384, -4, 3], [523, 3, -2], [693, -2, -2], [880, 0, 0]]
const SHAKE_MS = JOLTS.at(-1)[0]

const SOFT = 130 // the front's width, as in future.css (--future-front)

/* What it touches is thrown a little outwards, lights up and falls back into place. */
function hitCards(x, y, far) {
  for (const card of document.querySelectorAll('#root :is([data-future]:not([data-future="inner"]), h1, h2, h3)')) {
    const { left, right, top, bottom } = card.getBoundingClientRect()
    if (bottom < 0 || top > window.innerHeight || !right) continue
    const [dx, dy] = [(left + right) / 2 - x, (top + bottom) / 2 - y]
    const away = Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom)) / far
    const push = (26 * (1 - away)) / (Math.hypot(dx, dy) || 1)
    const flash = isLight() ? {} : { filter: ['brightness(2)', 'brightness(1.15)', 'none'] }
    card.animate(
      { translate: [`${dx * push}px ${dy * push}px`, `${dx * push * -0.16}px ${dy * push * -0.16}px`, '0px 0px'], scale: [0.95, 1.012, 1], ...flash },
      { duration: 620, delay: waveHits(away), easing: 'cubic-bezier(.2,.7,.3,1)' },
    )
  }
  followCards(WAVE_MS + 700)
}

/**
 * The look comes (`on`) in a shock wave from `element`, changing what it
 * touches, or is pulled back into it. `change` does the switching, at once.
 */
export async function arrive(element, calm, on = true, change = () => visitFuture(on)) {
  const root = document.documentElement
  if (calm) return change()
  if (on) loadBlast()
  const { left, top, width, height } = element.getBoundingClientRect()
  const [x, y] = [left + width / 2, top + height / 2]
  const far = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
  const boom = () => {
    drawHotRing(x, y)
    hitCards(x, y, far)
  }
  if (!document.startViewTransition) {
    change()
    if (on) {
      boom()
      blast()
    }
    return undefined
  }
  if (!on) document.querySelector('.future-hot')?.remove()
  const state = on ? 'future-arrives' : 'future-leaves'
  const lens = await makeLens(x, y)
  root.classList.add(state)
  root.style.setProperty('--future-x', `${x}px`)
  root.style.setProperty('--future-y', `${y}px`)
  // The flakes hold still: the page outside is a picture, falling on inside they'd be cut in two at the front.
  const falling = [...document.querySelectorAll('.snowfall i')].flatMap((flake) => flake.getAnimations()).filter(({ playState }) => playState === 'running')
  for (const animation of falling) animation.pause()
  const transition = document.startViewTransition(() => {
    change()
    if (on) boom()
  })
  const moving = []
  const animate = (part, frames, options) => {
    const animation = root.animate(frames, { fill: 'both', ...options, pseudoElement: `::view-transition-${part}` })
    moving.push(animation)
    return animation
  }
  const edge = far * 1.05 + SOFT // all of it ends outside the window
  transition.ready
    .then(() => {
      const reveal = ['0px', `${edge}px`]
      const blur = [0, edge * 1.16].map((half) => ({ width: `${half * 2}px`, height: `${half * 2}px`, transform: `translate(${x - half}px, ${y - half}px)` }))
      if (!on) {
        const pull = { duration: 1150, easing: 'cubic-bezier(.5,0,.8,.6)' }
        animate('group(future-lens)', blur.toReversed(), pull)
        // The page that comes back is outside: that's where it bends.
        return drive(lens, animate('old(root)', { '--future-front': reveal.toReversed() }, pull), (gone) => lens.move((edge * (1 - gone)) / 0.6, 0.6 * Math.min(gone * 4, 1)))
      }
      blast()
      const burst = { duration: WAVE_MS, easing: EASING }
      animate('group(future-lens)', blur, burst)
      animate('group(future-lens)', { opacity: [1, 1, 0] }, { duration: WAVE_MS })
      drive(lens, animate('new(root)', { '--future-front': reveal }, burst), (come) => lens.move(edge * come * 1.04, 1 - come ** 3))
      // The page shakes, a little larger so that its edges stay outside.
      const shake = JOLTS.map(([at, right, down]) => ({ offset: at / SHAKE_MS, easing: 'ease-in', transform: `translate(${right}px, ${down}px) scale(${right ? 1.012 : 1})` }))
      return animate('image-pair(root)', shake, { duration: SHAKE_MS, fill: 'none' })
    })
    .catch(() => {})
  return transition.finished.finally(() => {
    root.classList.remove(state)
    lens.remove()
    // They keep their end, which would hide the page in the next wave.
    for (const animation of moving) animation.cancel()
    for (const animation of falling) animation.play()
  })
}

/** A heavy switch: it's slow to go over and slams into its end, then it holds still for a moment. */
export async function slam(control) {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  await wait(340)
  navigator.vibrate?.(35)
  control.closest('label').animate({ translate: ['0 0', '0 4px', '0 -1px', '0 0'] }, { duration: 240, easing: 'ease-out' })
  control.animate({ scale: ['1', '1.12 .84', '1'] }, { duration: 240, easing: 'ease-out' })
  await wait(80)
}
