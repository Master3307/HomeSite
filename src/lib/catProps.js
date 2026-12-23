import { cloud, floatUp, frames, isCalm, node } from './catMoves.js'

/*
 * Pictures from the game (the imported Bongo Cat assets) for the lobby cat's
 * animations: its emojis, and hats that make good props (a ball of yarn). An
 * item that isn't imported simply doesn't show up.
 */

let catalog = null
let items = new Map()
let urlOf = null
/** The imported catalog, and how a picture's address is made (cult/LobbyCat.jsx). */
export function setGameArt(value, textureUrl) {
  if (value === catalog) return
  catalog = value
  urlOf = (file) => textureUrl(value, file)
  items = new Map((value?.items ?? []).map((item) => [item.name, item]))
  loadPoof()
}
const fileOf = (name) => items.get(name)?.layers?.sprite
/** The address of one layer of an item, or null. */
export const layerUrl = (name, layer = 'sprite') => (items.get(name)?.layers?.[layer] ? urlOf(items.get(name).layers[layer]) : null)
export const hasArt = (...names) => names.every(fileOf)

/** Resolves when these pictures can be drawn at once (or after 3 s). */
export function loadArt(...names) {
  const pictures = names.filter(fileOf).map((name) => Object.assign(new Image(), { src: urlOf(fileOf(name)) }).decode().catch(() => {}))
  return Promise.race([Promise.all(pictures), new Promise((done) => setTimeout(done, 3000))])
}

const effects = new Map()
/** The pictures of one of the game's effects ('Fireworks', 'SnowballSplat', 'Trail'), in order and ready to draw; empty if they aren't imported. */
export function effect(name) {
  const key = `${name} ${catalog?.version}`
  if (!effects.has(key)) {
    const files = (catalog?.extras ?? []).filter((file) => new RegExp(`^${name}_?\\d*\\.png$`).test(file)).sort()
    const pictures = files.map((file) => Object.assign(new Image(), { src: urlOf(file) }))
    effects.set(key, Promise.all(pictures.map((picture) => picture.decode())).then(() => pictures, () => []))
  }
  return effects.get(key)
}

/** Plays pictures, each for `lasting` ms, on a square canvas around the middle of `parent`. `cell`: they're all on one sheet, `cell` px wide and high. */
export async function play(parent, [first, ...others], size, lasting, { cell = 0, count = others.length + 1 } = {}) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = Math.min(cell || first.naturalWidth, 256)
  canvas.style.cssText = `position:absolute;left:0;top:0;width:${size}px;height:${size}px;margin:${-size / 2}px`
  parent.append(canvas)
  const brush = canvas.getContext('2d')
  const across = cell && Math.floor(first.naturalWidth / cell)
  const start = performance.now()
  for (let i = 0, drawn = -1; i < count; i = Math.floor((performance.now() - start) / lasting)) {
    if (i === drawn) {
      await new Promise(requestAnimationFrame)
      continue
    }
    drawn = i
    brush.clearRect(0, 0, canvas.width, canvas.width)
    if (cell) brush.drawImage(first, (i % across) * cell, Math.floor(i / across) * cell, cell, cell, 0, 0, canvas.width, canvas.width)
    else brush.drawImage(i ? others[i - 1] : first, 0, 0, canvas.width, canvas.width)
  }
  canvas.remove()
}

let puffs = null
/** Resolves when `poof` has the game's pictures. */
export const loadPoof = () => effect('Explosion').then((pictures) => void (puffs = pictures.length ? pictures : null))
/** The game's own puff (a cat comes or goes) at the time and place of `cloud` in catMoves.js, which is the stand-in without its sheet. */
export function poof(stage, delay = 0, [x, y] = [0, 0], width = stage.offsetWidth) {
  if (!puffs) return cloud(stage, delay, [x, y], width)
  const box = node(stage, 'cat-cloud')
  box.style.top = 'calc(var(--lobby-cat-full, 100%) / 2)'
  box.style.margin = `${y}px 0 0 ${x}px`
  // Fullest in its fourth of seven pictures, when what's behind it changes (FULL).
  setTimeout(() => play(box, puffs, width * 2, 68, { cell: 512, count: 7 }).then(() => box.remove()), delay)
}

/** The item `name`, cut to its drawing, `width` px wide; null if it isn't imported. */
export function art(parent, name, width, className = '') {
  const file = fileOf(name)
  if (!file) return null
  // Emojis fill their 128 px; everything else sits somewhere on the cat's 256.
  const canvas = items.get(name).slot === 'emote' ? 128 : 256
  const [x, y, w, h] = catalog.bounds?.[file] ?? [0, 0, canvas, canvas]
  const zoom = width / w
  const element = node(parent, `cat-art ${className}`)
  element.style.cssText = `width:${width}px;height:${h * zoom}px;background:url("${urlOf(file)}") ${-x * zoom}px ${-y * zoom}px / ${canvas * zoom}px no-repeat`
  return element
}

const between = (from, to) => from + Math.random() * (to - from)
/* Hearts and feelings are one and the same: this big, from here and there above the cat, never twice from the same spot. */
const FEELING = 40
let place = 0.5
function fromCat(stage, picture, delay) {
  place = (place + between(0.3, 0.7)) % 1
  picture.style.left = `${stage.offsetWidth * (0.2 + place * 0.6) - FEELING / 2}px`
  picture.style.marginTop = `${-FEELING / 2}px`
  floatUp(picture, { delay })
}

function image(stage, src, className) {
  const picture = Object.assign(document.createElement('img'), { src, alt: '', draggable: false, className, width: FEELING })
  stage.append(picture)
  return picture
}

/** The heart it gives for petting. */
export function heart(stage) {
  // After the squish.
  fromCat(stage, image(stage, '/img/bongo-cat/sparkly.svg', 'cat-emote'), 240)
}
/** One picture that isn't the game's (an emoji of the Discord server), once it's loaded. */
export async function emoteImage(stage, src) {
  await Object.assign(new Image(), { src }).decode()
  if (stage.isConnected) fromCat(stage, image(stage, src, 'cat-emote cat-extra'), 0)
}

/** A feeling: the emoji `name` comes up like those hearts, mostly three times, one after the other. */
export function emote(stage, name, { delay = 0, count = Math.random() < 0.6 ? 3 : Math.random() < 0.5 ? 2 : 4 } = {}) {
  let at = delay
  for (let i = 0; i < count; i += 1) {
    const picture = art(stage, name, FEELING, 'cat-emote cat-extra')
    if (!picture) return
    fromCat(stage, picture, at)
    at += between(170, 460)
  }
}

const PRESENTS = ['Food Birthday Cake Emoji', 'Heart Gifted', 'Nature Star Emoji', 'Object Bow Emoji', 'Symbol Sparkle Emoji', 'Symbol Musical Note Yellow Emoji', 'Food Donut Emoji', 'Heart Sparkling Emoji']
/** A birthday: cake, presents and stars fly up from behind the cat. */
export async function party(stage) {
  if (isCalm()) return
  await loadArt(...PRESENTS)
  const width = stage.offsetWidth
  const scene = node(stage, 'cat-scene cat-scene--behind cat-extra')
  const longest = 2600
  for (let i = 0; i < 16; i += 1) {
    const picture = art(scene, PRESENTS[i % PRESENTS.length], width * (0.19 + Math.random() * 0.1))
    if (!picture) continue
    picture.style.left = `${-picture.offsetWidth / 2}px`
    const across = ((i % 8) / 7 - 0.5) * 2.6 + (Math.random() - 0.5) * 0.3
    const up = 1.7 + Math.random() * 0.9
    picture.animate(
      frames(24, (u) => ({ transform: `translate(${across * u * width}px, ${(3.4 * u * u - up * 1.7 * u) * width}px) scale(${Math.min(1, u * 6)})`, opacity: u < 0.8 ? 1 : (1 - u) * 5 })),
      { duration: longest - 400 + Math.random() * 300, delay: (i % 2) * 260 + Math.random() * 120, fill: 'both' },
    )
  }
  setTimeout(() => scene.remove(), longest + 500)
}
