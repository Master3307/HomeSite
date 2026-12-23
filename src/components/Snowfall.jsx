import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { isWinter } from '../../shared/seasons.mjs'
import { ACCOUNT_API_URL } from '../lib/account.js'
import { useAccountSettings } from '../lib/accountSettings.jsx'
import { isCalm } from '../lib/catMoves.js'
import { leaveSnow, pileUp, reaches, surfaces } from '../lib/snowPile.js'

/*
 * Quiet snow behind the content of every page (Settings → Winter; by itself
 * from December to February). Far flakes are smaller, slower and fainter;
 * every third is the game's snowflake emoji, if its art is imported.
 *
 * Every flake is a small element with one movement, worked out in advance: the
 * browser moves it without the page's own code, so it falls evenly even while
 * a page is being put together, and nothing big is drawn again. Some of those
 * that come past a place where snow settles stay there and add a little to it.
 */

const STEPS = [0.4, 0.7, 1, 1.6, 2.4] // settings 1–5
const PER_MEGAPIXEL = 26
/* Pictures a second: a flake moves less than a pixel in each, more would only cost. All flakes move in the same ones. */
const PICTURES = 30
const PICTURES_LIGHT = 15
const LANDS = 1 / 3 // of the flakes that come past such a place
const MELT_MS = 900
const TURNS = 16 // pieces of a fall: two full swings to the side
// An address of its own: the cat's emojis load the same file as a plain picture, whose cached copy can't be used as a mask.
const CRYSTAL = `url("${ACCOUNT_API_URL}/bongo/t/NatureSnowflakeEmoji.png?flake")`

function makeFlakes({ amount, speed, size, opacity }, light, height) {
  const count = Math.round(((window.innerWidth * height) / 1e6) * PER_MEGAPIXEL * STEPS[amount - 1] * (light ? 0.5 : 1))
  const second = light ? PICTURES_LIGHT : PICTURES
  return Array.from({ length: count }, (_, index) => {
    const depth = Math.random() ** 1.6
    const crystal = index % 3 === 0
    const wide = (crystal ? 7 + 7 * depth : 1.6 + 2.6 * depth) * STEPS[size - 1] ** 0.7
    const fall = height / ((9 + 15 * depth) * STEPS[speed - 1])
    const pictures = Math.max(1, Math.round((fall * second) / TURNS)) // in each piece, so that all flakes move at once
    const sway = 8 + 14 * depth
    return {
      crystal,
      wide,
      sway,
      grid: 1000 / second,
      style: { left: `${Math.random() * 100}%`, width: wide, height: wide, opacity: Math.min(1, (0.12 + 0.26 * depth) * STEPS[opacity - 1]) },
      path: Array.from({ length: TURNS + 1 }, (_, turn) => {
        const swing = Math.sin((turn / TURNS) * 4 * Math.PI)
        return { transform: `translate(${(sway * swing).toFixed(2)}px, ${((height + 48) * turn) / TURNS}px) rotate(${(40 * swing).toFixed(1)}deg)`, easing: `steps(${pictures})` }
      }),
      timing: {
        duration: (TURNS * pictures * 1000) / second,
        delay: (-Math.floor(Math.random() * TURNS * pictures) * 1000) / second,
        iterations: Infinity,
      },
    }
  })
}

/* Lets some flakes land: once a second it's worked out which ones get to a place for snow until the next time. Returns how to stop it. */
function landSome(elements, falling, flakes, height) {
  const timers = new Set()
  const later = (run, ms) => {
    const timer = setTimeout(() => {
      timers.delete(timer)
      run()
    }, ms)
    timers.add(timer)
  }
  const lying = new Map() // element → how far the page was scrolled
  const begin = falling.map((animation) => animation.startTime)

  const land = (index, x, { floor, held }, scroll, at) => {
    const [element, animation, { wide, timing, grid }] = [elements[index], falling[index], flakes[index]]
    // Scrolled meanwhile: it isn't there any more.
    if (window.scrollY !== scroll && !held) return lying.delete(element)
    animation.pause()
    // Exactly there, however late the timer was.
    animation.currentTime = at
    lying.set(element, held ? null : scroll)
    leaveSnow(x + window.scrollX, floor + scroll, wide / 2, held)
    const melting = element.animate({ opacity: 0 }, { duration: MELT_MS, easing: 'ease-in', fill: 'forwards' })
    later(() => {
      melting.cancel()
      lying.delete(element)
      element.style.marginTop = ''
      // In its own column again: in a new one, they'd all gather in time where nothing can land.
      // From the top (of its second round: before its time 0 it isn't shown), in the same pictures as all the others.
      const top = document.timeline.currentTime - timing.delay - timing.duration
      animation.startTime = begin[index] + Math.floor((top - begin[index]) / grid) * grid
    }, MELT_MS)
  }

  const plan = () => {
    later(plan, 1000)
    if (document.visibilityState !== 'visible') return
    const places = surfaces()
    if (!places.length) return
    elements.forEach((element, index) => {
      const { wide, sway, timing } = flakes[index]
      const now = falling[index].currentTime - timing.delay
      if (lying.has(element) || begin[index] === null) return
      const middle = (Number.parseFloat(element.style.left) / 100) * document.documentElement.clientWidth + wide / 2
      for (const place of places) {
        // Twice: where it is on its way to the side depends on when it's there.
        let [x, wait] = [middle, 0]
        for (let round = 0; round < 2; round += 1) {
          wait = reaches(place.floor - (place.depth(x) ?? 0) - wide * 0.8 + 24, height + 48, timing.duration, now)
          x = middle + sway * Math.sin(((now + wait) / timing.duration) * 4 * Math.PI)
        }
        if (wait >= 1000 || place.floor > window.innerHeight + 1 || x < place.left || x > place.right || place.depth(x) === null) continue
        if (Math.random() < LANDS) {
          lying.set(element, null)
          const scroll = window.scrollY
          later(() => land(index, x, place, scroll, now + wait + timing.delay), wait)
        }
        break
      }
    })
  }
  const onScroll = () => {
    for (const [element, scroll] of lying) if (scroll !== null) element.style.marginTop = `${scroll - window.scrollY}px`
  }
  window.addEventListener('scroll', onScroll, { passive: true })
  // Their start is known once they've been drawn.
  Promise.all(falling.map((animation) => animation.ready)).then(() => falling.forEach((animation, index) => (begin[index] = animation.startTime)), () => {})
  later(plan, 1000)
  return () => {
    timers.forEach(clearTimeout)
    window.removeEventListener('scroll', onScroll)
  }
}

/* As high as the screen, so that a window made bigger (or a phone's hiding address bar) needs no new snow; a turned phone does. */
const heightNow = () => Math.max(window.innerHeight, window.screen.height)

function Flakes({ look, light }) {
  const layer = useRef(null)
  const [height, setHeight] = useState(heightNow)
  useEffect(() => {
    const onResize = () => setHeight(heightNow())
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  const { amount, speed, size, opacity } = look
  const flakes = useMemo(() => makeFlakes({ amount, speed, size, opacity }, light, height), [amount, speed, size, opacity, light, height])
  useLayoutEffect(() => {
    const elements = [...layer.current.children]
    const falling = elements.map((element, index) => element.animate(flakes[index].path, flakes[index].timing))
    const stop = landSome(elements, falling, flakes, height)
    return () => {
      stop()
      falling.forEach((animation) => animation.cancel())
    }
  }, [flakes, height])
  return (
    <div ref={layer} className="snowfall" style={{ '--crystal': CRYSTAL }} aria-hidden="true">
      {flakes.map(({ crystal, style }, index) => (
        <i key={index} className={crystal ? 'snowfall__crystal' : undefined} style={style} />
      ))}
    </div>
  )
}

export default function Snowfall() {
  const { prefs, motionLevel } = useAccountSettings()
  const { snow: when, amount, speed, size, settle } = prefs.winter
  const falls = when === 'on' || (when === 'auto' && isWinter())
  useEffect(() => {
    if (!falls || !settle || isCalm()) return undefined
    // More, quicker and bigger flakes bring more snow; how well they can be seen doesn't matter.
    return pileUp(Math.sqrt(STEPS[amount - 1] * STEPS[speed - 1] * STEPS[size - 1]))
  }, [falls, settle, amount, speed, size, motionLevel])
  if (!falls || ['reduce', 'none'].includes(motionLevel)) return null
  return createPortal(<Flakes look={prefs.winter} light={motionLevel !== 'full'} />, document.body)
}
