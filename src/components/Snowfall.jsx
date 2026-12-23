import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { isWinter } from '../../shared/seasons.mjs'
import { ACCOUNT_API_URL } from '../lib/account.js'
import { useAccountSettings } from '../lib/accountSettings.jsx'
import { isCalm } from '../lib/catMoves.js'
import { pileUp } from '../lib/snowPile.js'

/*
 * Quiet snow behind the content of every page (Settings → Winter; by itself
 * from December to February). Far flakes are smaller, slower and fainter;
 * every third is the game's snowflake emoji, if its art is imported.
 *
 * Every flake is a small element with one movement, worked out in advance: the
 * browser moves it without the page's own code, so it falls evenly even while
 * a page is being put together, and nothing big is drawn again.
 */

const STEPS = [0.4, 0.7, 1, 1.6, 2.4] // settings 1–5
const PER_MEGAPIXEL = 26
/* Pictures a second: a flake moves less than a pixel in each, more would only cost. All flakes move in the same ones. */
const PICTURES = 30
const PICTURES_LIGHT = 15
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
    const falling = [...layer.current.children].map((element, index) => element.animate(flakes[index].path, flakes[index].timing))
    return () => falling.forEach((animation) => animation.cancel())
  }, [flakes])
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
  const { snow: when, amount, speed, settle } = prefs.winter
  const falls = when === 'on' || (when === 'auto' && isWinter())
  useEffect(() => {
    if (!falls || !settle || isCalm()) return undefined
    return pileUp(Math.sqrt(STEPS[amount - 1] * STEPS[speed - 1]))
  }, [falls, settle, amount, speed, motionLevel])
  if (!falls || ['reduce', 'none'].includes(motionLevel)) return null
  return createPortal(<Flakes look={prefs.winter} light={motionLevel !== 'full'} />, document.body)
}
