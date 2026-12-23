import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

import { isWinter } from '../../shared/seasons.mjs'
import { ACCOUNT_API_URL } from '../lib/account.js'
import { useAccountSettings } from '../lib/accountSettings.jsx'
import { isCalm, isLight, sharpness } from '../lib/catMoves.js'
import { pileUp } from '../lib/snowPile.js'

/*
 * Quiet snow behind the content of every page (Settings → Winter; by itself
 * from December to February). Far flakes are smaller, slower and fainter;
 * every third is the game's snowflake emoji, if its art is imported.
 */

const STEPS = [0.4, 0.7, 1, 1.6, 2.4] // settings 1–5
const PER_MEGAPIXEL = 26

const SPRITE = 48
/** The game's snowflake without its brown outline, all white; null if it can't be had. */
let crystal
function loadCrystal() {
  // An address of its own: the cat's emojis load the same file as a plain picture, whose cached copy may not be read.
  crystal ??= fetch(`${ACCOUNT_API_URL}/bongo/t/NatureSnowflakeEmoji.png?flake`, { credentials: 'include' })
    .then((response) => (response.ok ? response.blob() : Promise.reject(new Error('not imported'))))
    .then(createImageBitmap)
    .then((picture) => {
      const whole = Object.assign(document.createElement('canvas'), { width: picture.width, height: picture.height })
      const context = whole.getContext('2d')
      context.drawImage(picture, 0, 0)
      const pixels = context.getImageData(0, 0, whole.width, whole.height)
      for (let i = 0; i < pixels.data.length; i += 4) {
        if (pixels.data[i] < 150) pixels.data[i + 3] = 0
        pixels.data.fill(255, i, i + 3)
      }
      context.putImageData(pixels, 0, 0)
      return whole
    })
    .catch(() => null)
  return crystal
}

/** Where it is after `time` seconds in a window of `width` × `height`: always falling, in at the top again once it's out. */
function flakeAt({ x, y, depth, sway }, time, width, height, speed = 1) {
  const room = height + 20
  return [
    (x * width + Math.sin(time * (0.15 + sway * 0.2) + sway * 40) * (8 + 14 * depth) + width) % width,
    ((y * room + time * (9 + 15 * depth) * speed) % room) - 10,
  ]
}

function snow(canvas, { amount, speed, size, opacity }) {
  const context = canvas.getContext('2d')
  const flakes = []
  let [frame, timer] = [0, 0]
  let colour = '#fff'
  let drawn = 0
  let shape = null
  const tinted = Object.assign(document.createElement('canvas'), { width: SPRITE, height: SPRITE })
  const tint = () => {
    colour = getComputedStyle(canvas).color
    if (!shape) return
    const sprite = tinted.getContext('2d')
    sprite.globalCompositeOperation = 'copy'
    sprite.imageSmoothingQuality = 'high'
    sprite.drawImage(shape, 0, 0, SPRITE, SPRITE)
    sprite.globalCompositeOperation = 'source-in'
    sprite.fillStyle = colour
    sprite.fillRect(0, 0, SPRITE, SPRITE)
  }
  loadCrystal().then((picture) => (shape = picture))
  const fit = () => {
    const sharp = sharpness()
    const { innerWidth, innerHeight } = window
    canvas.width = innerWidth * sharp
    canvas.height = innerHeight * sharp
    const count = Math.round(((innerWidth * innerHeight) / 1e6) * PER_MEGAPIXEL * STEPS[amount - 1] * (isLight() ? 0.5 : 1))
    while (flakes.length < count) flakes.push({ x: Math.random(), y: Math.random(), depth: Math.random() ** 1.6, sway: Math.random() })
    flakes.length = count
  }
  // It falls less than a pixel in that time. Every picture means drawing the whole window again, which a device without a graphics card feels.
  const next = () => (timer = setTimeout(() => (frame = requestAnimationFrame(draw)), 1000 / (isLight() ? 15 : 30) - 9))
  const draw = (now) => {
    next()
    // The theme switch fades: its colour is looked up now and then, not for every picture.
    if (drawn++ % 10 === 0) tint()
    const sharp = sharpness()
    const width = canvas.width / sharp
    const height = canvas.height / sharp
    context.setTransform(sharp, 0, 0, sharp, 0, 0)
    context.clearRect(0, 0, width, height)
    context.fillStyle = colour
    const scale = STEPS[size - 1] ** 0.7
    for (const [index, flake] of flakes.entries()) {
      const [x, y] = flakeAt(flake, now / 1000, width, height, STEPS[speed - 1])
      context.globalAlpha = Math.min(1, (0.12 + 0.26 * flake.depth) * STEPS[opacity - 1])
      if (shape && index % 3 === 0) {
        const wide = (7 + 7 * flake.depth) * scale
        const turn = (now / 1000) * (flake.sway - 0.5) * 0.4
        const [cos, sin] = [Math.cos(turn) * sharp, Math.sin(turn) * sharp]
        context.setTransform(cos, sin, -sin, cos, x * sharp, y * sharp)
        context.drawImage(tinted, -wide / 2, -wide / 2, wide, wide)
        context.setTransform(sharp, 0, 0, sharp, 0, 0)
        continue
      }
      context.beginPath()
      context.arc(x, y, (0.8 + 1.3 * flake.depth) * scale, 0, 7)
      context.fill()
    }
  }
  fit()
  frame = requestAnimationFrame(draw)
  window.addEventListener('resize', fit)
  return () => {
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    window.removeEventListener('resize', fit)
  }
}

export default function Snowfall() {
  const { prefs, motionLevel } = useAccountSettings()
  const { snow: when, amount, speed, size, opacity, settle } = prefs.winter
  const canvas = useRef(null)
  const falls = when === 'on' || (when === 'auto' && isWinter())
  useEffect(() => {
    if (!falls || isCalm()) return undefined
    return snow(canvas.current, { amount, speed, size, opacity })
  }, [falls, amount, speed, size, opacity, motionLevel])
  useEffect(() => {
    if (!falls || !settle || isCalm()) return undefined
    return pileUp(Math.sqrt(STEPS[amount - 1] * STEPS[speed - 1]))
  }, [falls, settle, amount, speed, motionLevel])
  return falls && createPortal(<canvas ref={canvas} className="snowfall" aria-hidden="true" />, document.body)
}
