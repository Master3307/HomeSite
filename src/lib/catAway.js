import { OUT, along, floatUp, frames, isCalm, land, mix, node, smooth } from './catMoves.js'
import { art, emote, hasArt, loadArt } from './catProps.js'
import { fireworks, mischief, throwSnowball } from './catEffects.js'
import { buildSnowCat, spotFor, startle } from './snowCat.js'
import { isWinter } from '../../shared/seasons.mjs'

/*
 * What the lobby cat does while nobody is there: after a while it falls asleep
 * (zZz), and now and then it gets up to do something (`ACTIVITIES`). When
 * someone is back it wakes up; the snow cat (lib/snowCat.js) waits to be shown.
 */

const SLEEP_AFTER_MS = 120_000
const QUIET_MS = [90_000, 300_000] // between two activities: somewhere in between, another time each time
const CHECK_MS = 3000
const MELT_AFTER_MS = 30_000
export const quietTime = (random = Math.random) => QUIET_MS[0] + random() * (QUIET_MS[1] - QUIET_MS[0])

const FOOD = ['Food Onigiri Emoji', 'Animal Shrimp Emoji', 'Food Meat Emoji', 'Food Donut Emoji', 'Food Pizza Emoji', 'Food Strawberry Emoji', 'Food Dango Emoji']
const pick = (list) => list[Math.floor(Math.random() * list.length)]

/** Asleep with its head on its bongos. `pose(name)` moves its paws. Returns how to wake it. */
export function fallAsleep(cat, stage, { pose, side = 1 }) {
  const width = stage.offsetWidth
  const breaths = node(stage, 'cat-breaths')
  breaths.style.left = `${width * (0.5 + side * 0.36)}px`
  stage.classList.add('is-asleep')
  pose('down')
  let count = 0
  let timer = 0
  const breathe = () => {
    count += 1
    const dreams = count % 5 === 0 && !stage.parentElement.querySelector('.cat-speech')
    // As the game shows it: small, each one a little different, and a shorter way than the hearts it gives for petting. Only rarer.
    const size = dreams ? 0.42 : 0.14 + Math.random() * 0.13
    const picture = art(breaths, dreams ? 'Symbol Thought Bubble Emoji' : 'Symbol Sleep Emoji', width * size, 'cat-breaths__one')
    if (picture) {
      if (dreams) art(picture, pick(FOOD), width * 0.19, 'cat-breaths__dream')
      picture.style.left = `${(Math.random() - 0.5) * (dreams ? 0 : 0.24) * width}px`
      floatUp(picture, { rise: dreams ? 0 : width * (0.19 + Math.random() * 0.08), drift: side * 0.05 * width, duration: dreams ? 3200 : 2100 })
    }
    timer = setTimeout(breathe, 3000 + Math.random() * 1500)
  }
  loadArt('Symbol Sleep Emoji', 'Symbol Thought Bubble Emoji', ...FOOD)
  timer = setTimeout(breathe, 900)
  return () => {
    clearTimeout(timer)
    breaths.remove()
    stage.classList.remove('is-asleep')
    pose('up')
  }
}

/*
 * Things to do. Each gets { cat, stage, width, scene (its origin: the middle of
 * the cat, on the ground; y up), side, x (where something can stand beside it,
 * px), pose, tap(side of the paw), at(ms, action) } and returns how long it
 * takes. Everything in the scene goes when it's over or interrupted.
 */
const put = (element, x, y = 0) => {
  element.style.left = `${x - element.offsetWidth / 2}px`
  element.style.bottom = `${y}px`
  return element
}
const paw = (side) => (side > 0 ? 'right' : 'left')

export const ACTIVITIES = {
  // It won't sit still. Then it sits down on the cat's head, and nobody dares to move.
  butterfly: {
    needs: ['Tiny Yellow Butterfly', 'Heart Base Emoji'],
    play({ cat, stage, width, scene, side, tap, at }) {
      const tall = stage.offsetHeight / width
      const head = [-0.06, tall - 0.02]
      const near = [[side * 1.5, 1.35], [side * 1.0, 0.75], [side * 0.62, tall + 0.4], [side * 0.15, tall + 0.2], [-side * 0.45, tall + 0.45], [-side * 0.72, 0.55], [-side * 0.3, tall + 0.3], head]
      const far = [head, [side * 0.3, tall + 0.35], [side * 0.55, tall + 0.2], [side * 1.0, tall + 0.7], [side * 1.6, tall + 1.0]]
      const flying = 5200
      const sitting = 2600
      const going = 1900
      const total = flying + sitting + going
      const butterfly = node(scene, 'cat-butterfly')
      const wings = art(butterfly, 'Tiny Yellow Butterfly', width * 0.24)
      put(butterfly, 0)
      const place = (time) => {
        if (time < flying) return along(near, 1 - (1 - time / flying) ** 1.25)
        return time < flying + sitting ? head : along(far, (time - flying - sitting) / going)
      }
      butterfly.animate(
        frames(120, (u) => {
          const time = u * total
          const [x, y] = place(time)
          const wobble = time > flying && time < flying + sitting ? 0 : Math.sin(time / 90) * 0.035
          return { transform: `translate(${x * width}px, ${-(y + wobble) * width}px) rotate(${Math.sin(time / 260) * 10}deg)`, opacity: Math.min(1, time / 400, (total - time) / 400) }
        }),
        { duration: total, fill: 'both' },
      )
      const flap = (delay, duration, times) => wings.animate([{ transform: 'none' }, { transform: 'scaleX(0.25)' }, { transform: 'none' }], { duration, delay, iterations: times })
      flap(0, 190, flying / 190)
      flap(flying + 300, 900, 2)
      flap(flying + sitting, 170, going / 170)
      // Two tries, both too late.
      for (const [time, from] of [[1500, side], [3400, -side]]) {
        at(time, () => tap(paw(from)))
        at(time + 40, () => startle(cat, 0.1))
      }
      at(flying, () => land(cat, 0, 0.35))
      emote(stage, 'Heart Base Emoji', { delay: flying + sitting + 500 })
      return total
    },
  },

  // There was a cup. The cat knows nothing about it.
  cup: {
    needs: ['Food Coffee Emoji', 'Face Smirk Emoji'],
    // Not in its bed: there's no edge to push it over.
    canPlay: (stage) => !stage.closest('.cat-home--cozy'),
    play({ cat, stage, width, scene, side, x, tap, at }) {
      const cup = put(art(scene, 'Food Coffee Emoji', width * 0.38), x)
      const pushes = [1500, 2700, 3700]
      const step = width * 0.13
      cup.animate([{ transform: 'scale(0)', easing: OUT }, { transform: 'scale(1.12, 0.92)', offset: 0.6 }, { transform: 'none' }], { duration: 360, fill: 'backwards' })
      pushes.forEach((time, i) => {
        at(time, () => tap(paw(side)))
        const from = `translateX(${side * step * i}px)`
        const to = `translateX(${side * step * (i + 1)}px)`
        if (i < 2) cup.animate([{ transform: from, easing: OUT }, { transform: `${to} rotate(${side * 9}deg)`, offset: 0.4 }, { transform: `${to} rotate(${-side * 5}deg)`, offset: 0.7 }, { transform: to }], { duration: 420, delay: time + 60, fill: 'forwards' })
        else {
          // Over the edge, in front of whatever is below.
          const falling = 900
          cup.animate(
            frames(24, (u) => ({ transform: `translate(${side * (step * 2 + width * 0.55 * u)}px, ${width * (3.4 * u * u - 0.45 * u)}px) rotate(${side * 230 * u}deg)`, opacity: u < 0.75 ? 1 : (1 - u) * 4 })),
            { duration: falling, delay: time + 60, fill: 'forwards' },
          )
          for (let drop = 0; drop < 7; drop += 1) {
            const size = width * mix(0.03, 0.065, Math.random())
            const coffee = node(scene, 'cat-drop')
            coffee.style.cssText = `width:${size}px;height:${size}px;left:${x + side * step * 2}px;bottom:${width * 0.22}px`
            const speed = [side * mix(0.2, 1.1, Math.random()), mix(0.5, 1.3, Math.random())]
            coffee.animate(frames(14, (u) => ({ transform: `translate(${speed[0] * u * width}px, ${(3 * u * u - speed[1] * u) * width}px)`, opacity: u < 0.75 ? 1 : (1 - u) * 4 })), { duration: 850, delay: time + 170, fill: 'both' })
          }
        }
      })
      at(700, () => land(cat, 0, 0.3))
      emote(stage, 'Face Smirk Emoji', { delay: 5000 })
      return 7200
    },
  },

  // Bats it away; it comes rolling back. Until it doesn't.
  yarn: {
    needs: ['Yarn Ball', 'Face Happy Emoji'],
    play({ cat, stage, width, scene, side, x, tap, at }) {
      const size = width * 0.4
      const ball = put(art(scene, 'Yarn Ball', size), 0)
      const near = x - side * width * 0.08
      const out = near + side * width * 0.75
      // [when, where]; rolling fast off the paw and slower and slower.
      const stops = [[0, near + side * width * 1.1], [1300, near], [1900, out], [3000, near], [3600, out], [4700, near], [5600, near + side * width * 1.9]]
      const total = stops.at(-1)[0]
      ball.animate(
        frames(110, (u) => {
          const time = u * total
          const i = Math.min(stops.length - 2, stops.findLastIndex(([start]) => time >= start))
          const [[start, from], [end, to]] = [stops[i], stops[i + 1]]
          const part = (time - start) / (end - start)
          const hit = i % 2 === 1
          const rolled = mix(from, to, hit ? 1 - (1 - part) ** 2 : smooth(part, 0, 1))
          return { transform: `translate(${rolled}px, ${hit ? -Math.abs(Math.sin(part * Math.PI * 2)) * width * 0.1 * (1 - part) : 0}px) rotate(${((rolled / (size * 0.42)) * 180) / Math.PI}deg)`, opacity: Math.min(1, time / 250, (total - time) / 300) }
        }),
        { duration: total, fill: 'both' },
      )
      for (const time of [1300, 3000, 4700]) {
        at(time - 40, () => tap(paw(side)))
        at(time - 20, () => startle(cat, 0.05))
      }
      emote(stage, 'Face Happy Emoji', { delay: 5300 })
      return 7100
    },
  },
}

/* Shivering until someone pets it (or it gets over it). */
function shiver(cat, stage) {
  const shaking = cat.firstElementChild.animate([0, 1, -1, 1, -1, 1, -1, 0, 0, 0, 0].map((x) => ({ transform: `translateX(${x * 1.4}px) scaleX(${x ? 0.985 : 1})` })), { duration: 720, iterations: Infinity })
  const cold = () => emote(stage, 'Face Cold Emoji')
  cold()
  const timer = setInterval(cold, 6000)
  return () => {
    clearInterval(timer)
    shaking.cancel()
    stage.querySelectorAll('.cat-emote').forEach((element) => element.remove())
  }
}

/** Plays one of the ACTIVITIES. Returns { done, stop }, or null when there's no room or picture for it. */
export function playActivity(kind, cat, stage, { pose, side: prefer = 1 }) {
  const { needs, canPlay, play } = ACTIVITIES[kind]
  const width = stage.offsetWidth
  const spot = hasArt(...needs) && canPlay?.(stage) !== false ? spotFor(stage, width * 0.4, prefer) : null
  if (!spot) return null
  const [x, under] = spot
  const scene = node(stage, 'cat-scene')
  scene.style.bottom = `${-under}px`
  const timers = []
  const at = (delay, action) => timers.push(setTimeout(action, delay))
  const tap = (paw) => {
    pose(paw)
    at(150, () => pose('up'))
  }
  const stop = () => {
    timers.forEach(clearTimeout)
    scene.remove()
    pose('up')
  }
  const total = play({ cat, stage, width, scene, side: Math.sign(x), x, tap, at })
  return { done: new Promise((resolve) => at(total, resolve)).then(stop), stop }
}

/**
 * Watches for quiet times. `notice(type, detail)` tells the cat's brain:
 * `woken`, `snowcat` (someone sees it), `snowcat-hit`, `snowcat-lost`, `cold`, `warm`.
 * Returns { stop, isAway }.
 */
export function watchAway(cat, stage, { pose, side = 1, notice }) {
  let last = Date.now()
  let next = quietTime() // how long it must have been quiet for the next activity
  let mouse = ''
  let asleep = null // { wake, since }
  let doing = null // { stop } of an activity
  let snow = null // { figure, ready, greeted }
  let cold = null // { stop, until }
  let melting = 0
  let lastKind = null
  let busy = false
  let typedAt = 0
  let year = new Date().getFullYear()

  const wake = () => {
    asleep?.wake()
    asleep = null
  }
  const sleep = () => {
    if (!asleep) asleep = { wake: fallAsleep(cat, stage, { pose, side }), since: Date.now() }
  }
  const warm = () => {
    cold?.stop()
    cold = null
  }
  const crumble = () => {
    clearTimeout(melting)
    snow?.figure.crumble()
    snow = null
  }
  const meltLater = () => {
    clearTimeout(melting)
    melting = setTimeout(() => {
      snow?.figure.melt()
      snow = null
    }, MELT_AFTER_MS)
  }
  const showSnow = () => {
    if (!snow?.ready || snow.greeted) return
    snow.greeted = true
    notice('snowcat')
    meltLater()
  }
  // It goes home or away, or is picked up: nothing of all this comes along.
  const drop = () => {
    wake()
    doing?.stop()
    doing = null
    warm()
    crumble()
  }

  const onInput = (event) => {
    if (event.type === 'pointermove') {
      // The page moving under a resting mouse also sends this.
      const at = `${event.screenX},${event.screenY}`
      if (at === mouse) return
      const first = !mouse
      mouse = at
      if (first) return
      if ((snow || doing || asleep || cold) && stage.closest('.cat-host')?.matches('.is-dragged')) {
        const friend = snow?.ready
        drop()
        if (friend) notice('snowcat-lost')
      }
    }
    if (event.type === 'keydown') typedAt = Date.now()
    last = Date.now()
    next = quietTime()
    if (document.visibilityState !== 'visible') return
    if (asleep) {
      const slept = Date.now() - asleep.since
      wake()
      if (!isCalm()) {
        startle(cat, 0.12)
        emote(stage, 'Mark Exclamation Emoji', { count: 1 })
      }
      if (!snow) notice('woken', { slept })
    }
    if (cold && !cold.seen) {
      cold.seen = true
      cold.until = Date.now() + 40_000
      notice('cold')
    }
    showSnow()
  }

  const begin = async () => {
    const calm = isCalm()
    const kinds = calm ? [] : [...Object.keys(ACTIVITIES), ...(isWinter() ? ['snowcat', 'snowcat', 'shiver'] : [])].filter((kind) => kind !== lastKind)
    next += quietTime()
    if (!kinds.length) return
    const kind = pick(kinds)
    busy = true
    await loadArt(...(ACTIVITIES[kind]?.needs ?? ['Face Cold Emoji']))
    busy = false
    if (Date.now() - last < 2000 || cat.hasAttribute('data-moving')) return
    wake()
    if (kind === 'shiver') cold = { stop: shiver(cat, stage), until: Date.now() + 60_000 }
    else if (kind === 'snowcat') {
      const mine = { figure: buildSnowCat(cat, stage, { tap: pose, prefer: side, onHit: (hits) => {
        if (hits < 3) meltLater()
        notice('snowcat-hit', { hits })
      }, onRevenge: (at) => throwSnowball(cat, stage, at) }) }
      if (!mine.figure) return
      snow = mine
      mine.figure.done.then(() => {
        if (snow !== mine) return
        mine.ready = true
        if (Date.now() - last < CHECK_MS * 3) showSnow()
      })
    } else {
      const mine = playActivity(kind, cat, stage, { pose, side })
      if (!mine) return
      doing = mine
      mine.done.then(() => {
        if (doing === mine) doing = null
      })
    }
    lastKind = kind
  }

  const check = () => {
    if (cold && Date.now() > cold.until) warm()
    if (busy || doing || cold || (snow && !snow.ready) || document.visibilityState !== 'visible') return
    if (cat.hasAttribute('data-moving') || !cat.querySelector('img') || document.querySelector('dialog[open]')) return
    const quiet = Date.now() - last
    // Midnight, on whatever page.
    if (new Date().getFullYear() > year) {
      year = new Date().getFullYear()
      wake()
      notice('midnight')
      return void fireworks(cat, stage, { count: 26, tap: pose })
    }
    // Pranks are for someone who's there, and not in the middle of writing.
    if (quiet < 60_000 && !asleep && !snow && Date.now() - typedAt > 15_000) mischief(cat, stage, { pose, notice })
    if (quiet > next && !snow) begin()
    // Not in the middle of a sentence (a question may stay open for days).
    else if (quiet > SLEEP_AFTER_MS && (asleep || !stage.parentElement.querySelector('.cat-speech:not(.cat-speech--ask)'))) sleep()
  }
  const onPet = () => {
    if (!cold) return
    warm()
    notice('warm')
  }

  const INPUTS = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']
  INPUTS.forEach((type) => window.addEventListener(type, onInput, { capture: true, passive: true }))
  document.addEventListener('visibilitychange', onInput)
  stage.addEventListener('cat-moves', drop)
  stage.addEventListener('click', onPet)
  const timer = setInterval(check, CHECK_MS)
  return {
    isAway: () => Boolean(asleep || doing || cold),
    stop() {
      clearInterval(timer)
      drop()
      INPUTS.forEach((type) => window.removeEventListener(type, onInput, { capture: true }))
      document.removeEventListener('visibilitychange', onInput)
      stage.removeEventListener('cat-moves', drop)
      stage.removeEventListener('click', onPet)
    },
  }
}
