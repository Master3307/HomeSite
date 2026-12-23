import { frames, isCalm, isLight, mix, overWindow, sharpness, smooth } from './catMoves.js'
import { drift, shapeOf } from './letterPhysics.js'

/*
 * A snowball on the language switch (components/LanguageSwitch.jsx): the page
 * is in another language at once, and small letters from all over the world
 * puff out of the switch, float about and bump into each other (letterPhysics.js). After a while
 * the switch sucks them in again and every word builds itself back, letter by
 * letter, from the switch outwards.
 */

const between = (from, to) => from + Math.random() * (to - from)
const oneOf = (list) => list[Math.floor(Math.random() * list.length)]
const FLYING = [...'ÄÖÜßÉÈÇÑŠŽČĐŁØÅÆĞŐЖЇЄФЩЯЮΩΣΔλπ¿¡文字語あのアん한글ياعשאनकกพ']
/* About as wide as the letters they stand in for, so the lines hardly move. */
const NOISE = [...'äöüßéèçñšžčđłøåæğžиїєяюωσδλπη']

const STAY = 5000
/* The words' way back: how much later the farthest one starts, and how long each takes (ms). */
const [WAVE, BUILDING] = [1100, 1300]
/* How much of the time one letter is something else before it's right. */
const TURN = 0.3
/** `to` at `u` (0 to 1) of growing out of `from` (null: a new text), from its first letter to its last. */
export function mixText(from, to, u, noise) {
  const [before, after] = [[...(from ?? '')], [...to]]
  const count = Math.max(before.length, after.length)
  let text = ''
  for (let i = 0; i < count; i += 1) {
    const start = (i / count) * (1 - TURN)
    if (u >= start + TURN || u >= 1) text += after[i] ?? ''
    else if (u < start && from !== null) text += before[i] ?? ''
    else text += /\p{L}/u.test(after[i] ?? before[i]) ? noise() : (after[i] ?? '')
  }
  return text
}

/* ---------- the words ---------- */

// Icons are words too (their font draws them); what's typed in and drawn stays as it is.
const LEAVE = 'script, style, textarea, input, svg, canvas, code, pre, .material-symbols-outlined, .roll, .katex, .cat-host, [contenteditable="true"]'
// Twemoji (Root.jsx) replaces these texts by what they say at that moment, so they mustn't say anything else.
const EMOJI = /[\p{Extended_Pictographic}\p{Regional_Indicator}]/u
const words = new Map()
let observer = null
let source = null

/* What React has changed since the last look: new texts start, running ones get their new end. */
function take(records) {
  const found = new Map()
  for (const record of records) {
    if (record.type === 'characterData') {
      if (!found.has(record.target)) found.set(record.target, record.oldValue)
    } else
      for (const added of record.addedNodes) {
        const walker = document.createTreeWalker(added, NodeFilter.SHOW_TEXT)
        for (let text = added.nodeType === Node.TEXT_NODE ? added : walker.nextNode(); text; text = walker.nextNode()) if (!found.has(text)) found.set(text, null)
      }
  }
  const range = document.createRange()
  const fresh = []
  for (const [text, from] of found) {
    const known = words.get(text)
    if (known && !source) known.to = text.data
    if (!source || !text.isConnected || text.data === from || !/\p{L}/u.test(text.data) || EMOJI.test(text.data) || text.parentElement.closest(LEAVE)) continue
    range.selectNodeContents(text)
    const box = range.getBoundingClientRect()
    if (!box.width || box.bottom < 0 || box.top > window.innerHeight) {
      words.delete(text)
      continue
    }
    const far = Math.hypot(box.left - source.x, box.top - source.y) / Math.hypot(window.innerWidth, window.innerHeight)
    fresh.push([text, { from, to: text.data, start: performance.now() + far * WAVE, lasting: BUILDING }])
  }
  // Measured first, written then: one layout for all of them.
  for (const [text, word] of fresh) words.set(text, word)
  write()
}
function write() {
  const now = performance.now()
  for (const [text, word] of words) {
    const u = (now - word.start) / word.lasting
    text.data = mixText(word.from, word.to, u, () => oneOf(NOISE))
    if (u >= 1 || !text.isConnected) words.delete(text)
  }
  // Our own changes aren't news.
  observer.takeRecords()
}
let ticking = false
function tick() {
  if (!words.size && !source) {
    ticking = false
    observer.disconnect()
    observer = null
    return
  }
  const news = observer.takeRecords()
  if (news.length) take(news)
  else write()
  // Letters that change with every frame are only a blur.
  setTimeout(tick, 45)
}

/** Everything that's still building is there at once. */
function finish() {
  source = null
  for (const [text, word] of words) text.data = word.to
  words.clear()
}

/** Runs `change` (it switches the language) and lets every word in view get there letter by letter, from [x, y] outwards. */
async function rewrite([x, y], change) {
  const mine = { x, y }
  source = mine
  if (!observer) {
    observer = new MutationObserver(take)
    observer.observe(document.getElementById('root'), { subtree: true, childList: true, characterData: true, characterDataOldValue: true })
  }
  if (!ticking) {
    ticking = true
    tick()
  }
  try {
    await change()
    // React needs a moment for all of it.
    await new Promise((done) => setTimeout(done, 200))
  } finally {
    if (source === mine) source = null
  }
}

/* ---------- the letters in the air ---------- */

let letters = []
let canvas = null
const middleOf = (element) => {
  const box = element.getBoundingClientRect()
  return [box.left + box.width / 2, box.top + box.height / 2]
}

/* Drawn `size` px big with `at` ([x, y] in em) in the middle of a square canvas. `look`: the canvas's computed style. */
function drawn(letter, size, [atX, atY], look, willReadFrequently = false) {
  const picture = document.createElement('canvas')
  picture.width = picture.height = Math.ceil(size * 2)
  const brush = picture.getContext('2d', { willReadFrequently })
  brush.font = `700 ${size}px ${look.fontFamily}`
  brush.textAlign = 'center'
  brush.textBaseline = 'middle'
  brush.fillStyle = look.color
  brush.fillText(letter, picture.width / 2 - atX * size, picture.width / 2 - atY * size)
  return picture
}
const shapes = new Map()
/* The letter's real outline, the same for every size. */
function shapeFor(letter, look) {
  if (!shapes.has(letter)) {
    const em = 18
    const picture = drawn(letter, em, [0, 0], look, true)
    const { data } = picture.getContext('2d').getImageData(0, 0, picture.width, picture.width)
    shapes.set(letter, shapeOf(data.filter((_, i) => i % 4 === 3), picture.width, em))
  }
  return shapes.get(letter)
}

const pictures = new Map()
/* Each letter is drawn once per size and colour. */
function pictureFor(letter, size, shape, look) {
  const key = `${letter} ${size} ${look.color} ${look.fontFamily}`
  if (!pictures.has(key)) pictures.set(key, drawn(letter, size, shape.offset, look))
  return pictures.get(key)
}

function draw(before) {
  const now = performance.now()
  const sharp = sharpness()
  const [width, height] = [window.innerWidth, window.innerHeight]
  if (canvas.width !== Math.round(width * sharp) || canvas.height !== Math.round(height * sharp)) [canvas.width, canvas.height] = [Math.round(width * sharp), Math.round(height * sharp)]
  // After a break (another tab) it goes on where it was.
  drift(letters.filter((letter) => !letter.home), Math.min(0.04, (now - before) / 1000), width, height)
  for (const letter of letters) if (letter.melt && !letter.home) letter.size = letter.full * (1 - smooth(now, letter.melt.start, letter.melt.start + letter.melt.lasting))
  letters = letters.filter((letter) => (letter.home ? now < letter.home.start + letter.home.lasting : letter.size > letter.full * 0.12))
  if (!letters.length) {
    canvas.remove()
    canvas = null
    pictures.clear()
    return
  }
  const brush = canvas.getContext('2d')
  brush.setTransform(1, 0, 0, 1, 0, 0)
  brush.clearRect(0, 0, canvas.width, canvas.height)
  for (const letter of letters) {
    let { x, y, turn } = letter
    let size = smooth(letter.age, -0.05, 0.25)
    if (letter.home) {
      // Slowly at first, on a curve, smaller and smaller.
      const u = Math.max(0, (now - letter.home.start) / letter.home.lasting) ** 2.4
      const [dx, dy] = [letter.home.x - x, letter.home.y - y]
      const bend = Math.sin(Math.PI * u) * letter.home.aside
      ;[x, y, turn, size] = [x + dx * u - dy * bend, y + dy * u + dx * bend, turn + 5 * u * Math.sign(letter.home.aside), size * mix(1, 0.2, smooth(u, 0.35, 1))]
    }
    const across = (letter.picture.width * size * letter.size) / letter.full / letter.sharp
    brush.setTransform(sharp, 0, 0, sharp, x * sharp, y * sharp)
    brush.rotate(turn)
    brush.drawImage(letter.picture, -across / 2, -across / 2, across, across)
  }
  requestAnimationFrame(() => canvas && draw(now))
}

/* A puff like the snow's (snowSplash.js), only weightless: mostly towards the middle of the window, since the switch sits in a corner. */
function puff([x, y]) {
  if (!canvas) {
    canvas = overWindow('canvas', 'letter-storm')
    const now = performance.now()
    requestAnimationFrame(() => draw(now))
  }
  const sharp = sharpness()
  const inwards = Math.atan2(window.innerHeight / 2 - y, window.innerWidth / 2 - x)
  // So many at a time, and so many at once.
  const [count, many] = isLight() ? [9, 22] : window.innerWidth < 600 ? [14, 32] : [22, 60]
  const look = getComputedStyle(canvas)
  for (let i = 0; i < count; i += 1) {
    const text = oneOf(FLYING)
    const shape = shapeFor(text, look)
    if (!shape) continue
    const size = oneOf([13, 15, 17, 19, 21, 23])
    const angle = inwards + between(-1.5, 1.5)
    const speed = between(200, 1900)
    letters.push({
      shape,
      size,
      full: size,
      x: x + between(-12, 12),
      y: y + between(-6, 6),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      turn: between(-0.5, 0.5),
      spin: between(-4, 4),
      cruise: between(28, 75),
      age: 0,
      free: false,
      sharp,
      picture: pictureFor(text, size * sharp, shape, look),
    })
  }
  // They come without end. When it gets crowded some melt, any of them and not all at once, so it never looks like new ones for old ones.
  const staying = letters.filter((letter) => !letter.home && !letter.melt)
  for (let extra = staying.length - many; extra > 0; extra -= 1) {
    const [letter] = staying.splice(Math.floor(Math.random() * staying.length), 1)
    letter.melt = { start: performance.now() + between(200, 1500), lasting: between(700, 1600) }
  }
}

/* Back into the switch, the nearest first; nothing is in each other's way now. It swallows them. */
function suckIn(button) {
  const [x, y] = middleOf(button)
  const reach = Math.hypot(window.innerWidth, window.innerHeight)
  const now = performance.now()
  let last = 0
  for (const letter of letters) {
    if (letter.home) continue
    const far = Math.hypot(letter.x - x, letter.y - y) / reach
    const [delay, lasting] = [far * 900 + between(0, 260), 620 + far * 500]
    letter.home = { x, y, start: now + delay, lasting, aside: between(0.12, 0.3) * oneOf([-1, 1]) }
    last = Math.max(last, delay + lasting)
  }
  if (!last) return
  // Fuller and fuller, trembling, and a gulp at the end.
  button.animate(
    [
      ...frames(16, (t) => ({ scale: String(1 + 0.09 * t * t), rotate: `${Math.sin(t * 40) * 1.6 * t}deg`, offset: t * 0.72 })),
      { scale: '0.93 1.06', rotate: '0deg', offset: 0.8 },
      { scale: '1.04 0.96', offset: 0.89 },
      { scale: '1', rotate: '0deg' },
    ],
    { duration: last / 0.76, easing: 'linear' },
  )
}

/* ---------- both together ---------- */

let hits = 0
let back
/* Another language redraws the whole page: with quick hits not for each of them (ms). */
const APART = 600
let borrowedAt = -APART
let next = null
function borrowSoon(borrow) {
  next ??= (async () => {
    await new Promise((done) => setTimeout(done, Math.max(0, borrowedAt + APART - performance.now())))
    borrowedAt = performance.now()
    next = null
    await borrow()
  })()
  return next
}
/** `borrow()` switches to another language, `giveBack()` to the visitor's own (lib/i18n.js). Every hit is the next language (a quick row of them shares some); the last one counts for how long. */
export async function letterStorm(button, { borrow, giveBack }) {
  clearTimeout(back)
  hits += 1
  const mine = hits
  const calm = isCalm()
  finish()
  if (!calm) puff(middleOf(button))
  await borrowSoon(borrow)
  if (mine !== hits) return
  back = setTimeout(() => {
    if (calm) return giveBack()
    suckIn(button)
    return rewrite(middleOf(button), giveBack)
  }, STAY)
}
