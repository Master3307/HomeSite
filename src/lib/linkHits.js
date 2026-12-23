/*
 * What a snowball does to the links under "Find me" on /card (snowSplash.js):
 * each one takes it like the place it leads to. Hits add up, however many
 * there are: what stays for a while (`keep`) stays longer and grows, a logo
 * goes on from where it is (`act`), turns are added to each other, and only
 * so many loose bits fly at once. Everything is drawn in the link's list
 * item, so it moves along, and removed again.
 */

const between = (low, high) => low + Math.random() * (high - low)
const SPRING = 'cubic-bezier(0.2, 1.6, 0.4, 1)'
const MOST_BITS = 150

/* Something drawn at a place in the row. */
function draw(row, x, y, css, text = '') {
  const element = Object.assign(document.createElement('span'), { className: 'snow-burst', textContent: text })
  element.style.cssText = `left:${x}px;top:${y}px;${css}`
  row.parentElement.append(element)
  return element
}

/* A loose bit: gone when its animation is over, or when there are too many. */
const bits = new Set()
function fling(row, x, y, css, frames, timing, text) {
  const bit = draw(row, x, y, css, text)
  bits.add(bit)
  if (bits.size > MOST_BITS) {
    const [oldest] = bits
    oldest.remove()
    bits.delete(oldest)
  }
  bit.animate(frames, { fill: 'both', ...timing }).onfinish = () => {
    bit.remove()
    bits.delete(bit)
  }
}

/* Something that stays `after` ms and then leaves; hit again before that, it's the same one and stays longer. */
const kept = new Map()
const stays = (key) => {
  const leaving = kept.get(key)?.leaving
  return Boolean(leaving) && leaving.currentTime < leaving.effect.getTiming().delay
}
const stay = ({ leaving }, after) => leaving.effect.updateTiming({ delay: leaving.currentTime + after })
function keep(key, after, make, leave, timing) {
  if (stays(key)) {
    stay(kept.get(key), after)
    return kept.get(key).element
  }
  const element = make()
  const leaving = element.animate(leave, { fill: 'forwards', delay: after, ...timing })
  leaving.onfinish = () => {
    element.remove()
    if (kept.get(key)?.leaving === leaving) kept.delete(key)
  }
  kept.set(key, { element, leaving })
  return element
}

/* The logo's own part. Hit again: within `hold` (shares of it) that starts over, `loops` go on longer, anything else goes on from how it looks now. */
const acts = new WeakMap()
function act(part, frames, duration, { hold, loops } = {}) {
  const before = acts.get(part)
  if (before?.playState === 'running') {
    if (loops) return before.effect.updateTiming({ iterations: Math.floor(before.currentTime / duration) + loops })
    if (hold && before.currentTime <= hold[1] * duration) {
      before.currentTime = Math.min(before.currentTime, hold[0] * duration)
      return
    }
  }
  acts.set(part, part.animate(frames, { duration, iterations: loops ?? 1 }))
}

/* The logo's middle and where the text ends, seen from the list item; from the layout, since on the screen the row may be shaking. */
function places(row) {
  const label = row.querySelector('strong')
  const wide = label.parentElement.offsetWidth ? label.offsetWidth : 0
  const x = row.offsetLeft + Number.parseFloat(getComputedStyle(row).paddingLeft) + 11
  return { x, y: row.offsetTop + row.offsetHeight / 2, end: wide ? label.offsetLeft + wide + 14 : row.offsetLeft + row.offsetWidth + 10, width: row.parentElement.offsetWidth }
}

/*
 * Steam's logo is a locomotive's crank: the big ring is its axle, which stays
 * where it is, the arm turns around it, and at the arm's end hangs the rod,
 * whose other end the piston, out of sight, pushes to and fro. So here it
 * runs, in the logo's own units, starting and ending as the logo itself.
 */
const AXLE = [15.939, 8.91]
const PIN = [8.37, 16.5]
const ARM = Math.hypot(PIN[0] - AXLE[0], PIN[1] - AXLE[1])
const START = Math.atan2(PIN[1] - AXLE[1], PIN[0] - AXLE[0])
const ROD = 26
const ROD_LEAN = Math.atan2(0.382, 0.924)
/* The way the piston goes: straight at the axle. */
const PISTON = Math.atan2(PIN[1] - ROD * Math.sin(ROD_LEAN) - AXLE[1], PIN[0] - ROD * Math.cos(ROD_LEAN) - AXLE[0])
const PARTS = `<defs><clipPath id="steam-disc"><circle cx="11.979" cy="12" r="12"/></clipPath><mask id="steam-crank" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><circle cx="11.979" cy="12" r="12" fill="#fff"/><g data-arm><path d="M8.554 13.111l2.861-4.141 4.419 4.465-4.076 2.911z"/><circle cx="8.37" cy="16.5" r="3.39"/></g><circle cx="15.939" cy="8.91" r="4.524"/><g data-rod><path d="M-45-20.615-1.916-2.805-3.329.67-45-16.555z"/><path fill="#fff" d="M-.83 1.71l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.5 1.009 2.455-.397.957-1.497 1.41-2.454 1.012z"/></g><circle cx="15.939" cy="8.91" r="2.64" fill="none" stroke="#fff" stroke-width="0.75"/></mask></defs><rect width="24" height="24" fill="currentColor" clip-path="url(#steam-disc)" mask="url(#steam-crank)"/>`
let engine = null
function drive(logo) {
  if (engine) {
    engine.speed = Math.min(30, engine.speed + 7)
    return
  }
  const parts = document.createElementNS('http://www.w3.org/2000/svg', 'g')
  parts.innerHTML = PARTS
  const [arm, rod] = ['arm', 'rod'].map((name) => parts.querySelector(`[data-${name}]`))
  const pose = (turned) => {
    const at = START + turned
    const pin = [AXLE[0] + ARM * Math.cos(at), AXLE[1] + ARM * Math.sin(at)]
    // The rod's other end is where its length reaches the piston's way.
    const lean = PISTON + Math.PI - Math.asin((ARM / ROD) * Math.sin(at - PISTON))
    arm.setAttribute('transform', `rotate(${(turned * 180) / Math.PI} ${AXLE})`)
    rod.setAttribute('transform', `translate(${pin}) rotate(${((lean - ROD_LEAN) * 180) / Math.PI})`)
  }
  pose(0)
  logo.append(parts)
  const [drawing] = logo.children
  drawing.style.visibility = 'hidden'
  engine = { speed: 11 }
  let [turned, last, stop] = [0, performance.now(), 0]
  const step = (now) => {
    const time = Math.min(0.05, (now - last) / 1000)
    last = now
    engine.speed *= Math.exp(-0.75 * time)
    // Slow enough: it runs out exactly where it began.
    if (engine.speed > 5) stop = 0
    else stop ||= Math.ceil((turned + 1.6) / (2 * Math.PI)) * 2 * Math.PI
    if (stop) engine.speed = Math.min(Math.max(engine.speed, 3), (stop - turned) * 2.6)
    turned += engine.speed * time
    if (!logo.isConnected || (stop && stop - turned < 0.01)) {
      parts.remove()
      drawing.style.visibility = ''
      engine = null
      return
    }
    pose(turned)
    requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}

const GREENS = ['#0e4429', '#006d32', '#26a641', '#39d353']
const HITS = {
  // The cat ducks until it's over; meanwhile the contribution graph fills up, more with every hit.
  github(row, logo, { y, end, width }) {
    const ducked = { transform: 'translateY(20px)', clipPath: 'inset(0 0 20px 0)' }
    const peeking = { transform: 'translateY(10px)', clipPath: 'inset(0 0 10px 0)' }
    act(logo, [{}, { ...ducked, offset: 0.1 }, { ...ducked, offset: 0.45 }, { ...peeking, offset: 0.55 }, { ...peeking, offset: 0.72, easing: SPRING }, {}], 2100, { hold: [0.1, 0.45] })
    let have = 0
    while (stays(`cell-${have}`)) have += 1
    const most = Math.max(9, Math.floor((width - end - 6) / 9)) * 3
    const total = have ? Math.min(have + 9, most) : 27
    for (let i = 0; i < total; i += 1) {
      const [column, line] = [Math.floor(i / 3), i % 3]
      const wait = Math.max(0, column - have / 3) * 55 + line * 20
      const make = () => {
        const cell = draw(row, end + column * 9, y - 11 + line * 9, 'width:7px;height:7px;border-radius:2px')
        cell.animate({ scale: ['0', '1'] }, { duration: 240, delay: wait, easing: SPRING, fill: 'backwards' })
        cell.level = Math.floor(between(0, 3))
        return cell
      }
      const cell = keep(`cell-${i}`, 1300 + column * 45, make, { transform: ['none', `translate(${between(-6, 6)}px, ${between(24, 60)}px) rotate(${between(-120, 120)}deg)`], opacity: [1, 0] }, { duration: 520, easing: 'ease-in' })
      if (i < have && Math.random() < 0.4) cell.level = Math.min(3, cell.level + 1)
      cell.style.background = GREENS[cell.level]
    }
  },
  // It has to buffer first, then the video runs through. Hit again, it buffers again.
  youtube(row, logo, { x, y, end }) {
    act(logo, [{}, { opacity: 0.25, transform: 'none', offset: 0.08 }, { opacity: 0.25, transform: 'none', offset: 0.36, easing: SPRING }, { opacity: 1, transform: 'scale(1.35)', offset: 0.46 }, {}], 2300, { hold: [0.08, 0.36] })
    const spinner = () => {
      const ring = draw(row, x - 9, y - 9, 'width:18px;height:18px;border:2.5px solid rgb(255 255 255 / 0.25);border-top-color:#fff;border-radius:50%')
      ring.animate({ rotate: ['0deg', '360deg'] }, { duration: 420, iterations: Infinity })
      ring.animate({ opacity: [0, 1] }, 150)
      return ring
    }
    keep('spinner', 700, spinner, { opacity: [1, 0] }, { duration: 140 })
    const line = (background) => () => {
      const bar = draw(row, x - 11, y + 16, `height:3px;width:${end - 14 - x + 11}px;border-radius:2px;transform-origin:0 50%;background:${background}`)
      bar.animate({ opacity: [0, 1] }, 150)
      return bar
    }
    keep('track', 2150, line('rgb(255 255 255 / 0.25)'), { opacity: [1, 0] }, { duration: 300 })
    const bar = keep('bar', 2150, line('#f03'), { opacity: [1, 0] }, { duration: 300 })
    bar.style.scale ||= '0 1'
    bar.animate([{ easing: 'ease-out' }, { scale: '0.12 1', offset: 0.1 }, { scale: '0.12 1', offset: 0.38, easing: 'cubic-bezier(0.4, 0, 0.3, 1)' }, { scale: '1 1' }], { duration: 2050, fill: 'forwards' })
  },
  // Someone pings everyone, again and again.
  discord(row, logo, { x, y }) {
    act(logo, [0, -16, 14, -12, 10, -6, 0].map((deg) => ({ transform: `rotate(${deg}deg)` })), 420, { loops: 4 })
    const make = () => {
      const badge = draw(row, x + 11, y - 11, 'min-width:16px;height:16px;padding:0 4px;border-radius:8px;translate:-50% -50%;background:#f23f43;color:#fff;font:700 11px/16px Nunito,sans-serif;text-align:center')
      badge.animate({ transform: ['scale(0)', 'scale(1)'] }, { duration: 260, easing: SPRING })
      badge.count = 0
      return badge
    }
    const badge = keep('badge', 2000, make, { transform: ['scale(1)', 'scale(0)'] }, { duration: 220, easing: 'ease-in' })
    const ping = () => {
      badge.count = Math.min(100, badge.count * 2 + 1)
      badge.textContent = badge.count > 99 ? '99+' : badge.count
      badge.animate({ scale: ['1.3', '1'] }, 160)
    }
    ping()
    for (let i = 1; i < 6; i += 1) setTimeout(ping, i * 190)
  },
  // The logo's crank drives its rod; the more hits, the faster, and off goes the steam.
  steam(row, logo, { x, y }) {
    drive(logo)
    for (let i = 0; i < 12; i += 1) {
      const size = between(9, 20)
      fling(row, x + between(-5, 5), y - 8, `width:${size}px;height:${size}px;border-radius:50%;background:radial-gradient(#fff9, #fff0 70%)`, [{ transform: 'translate(-50%, -50%) scale(0.4)', opacity: 0 }, { opacity: 0.85, offset: 0.2 }, { transform: `translate(calc(-50% + ${between(-22, 26)}px), calc(-50% - ${between(40, 78)}px)) scale(2.4)`, opacity: 0 }], { duration: between(900, 1300), delay: i * 130, easing: 'ease-out' })
    }
  },
  // Mined: it comes off in blocks and is put back once nobody hits it any more.
  modrinth(row, logo, { x, y }) {
    act(logo, [{}, { transform: 'scale(0.8)', offset: 0.05 }, { transform: 'scale(0.95)', offset: 0.1 }, { transform: 'scale(0.6)', offset: 0.15 }, { transform: 'scale(0)', offset: 0.2 }, { transform: 'scale(0)', offset: 0.62, easing: SPRING }, { transform: 'none', offset: 0.8 }, {}], 2200, { hold: [0.2, 0.62] })
    for (let i = 0; i < 16; i += 1) {
      const size = Math.round(between(4, 8))
      const [dx, up, fall] = [between(-46, 60), between(14, 40), between(34, 60)]
      fling(row, x + between(-8, 8), y + between(-8, 8), `width:${size}px;height:${size}px;background:${['#00af5c', '#1bd96a', '#5d8a3a', '#79553a'][i % 4]}`, [{ transform: 'none', easing: 'cubic-bezier(0.1, 0.7, 0.5, 1)' }, { transform: `translate(${dx * 0.55}px, ${-up}px)`, offset: 0.3, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' }, { transform: `translate(${dx}px, ${fall}px)`, offset: 0.62, easing: 'ease-out' }, { transform: `translate(${dx * 1.1}px, ${fall - 9}px)`, offset: 0.72, easing: 'ease-in' }, { transform: `translate(${dx * 1.2}px, ${fall}px)`, opacity: 1, offset: 0.82 }, { transform: `translate(${dx * 1.2}px, ${fall}px)`, opacity: 0 }], { duration: 1700, delay: 240 + (i % 4) * 25 })
    }
  },
  // One mod after the other on top, more with every hit, until the load order gives in.
  nexusmods(row, logo, { x, y }) {
    const flat = { transform: 'scale(1.18, 0.78)' }
    act(logo, [{}, { ...flat, offset: 0.4 }, { ...flat, offset: 0.68, easing: SPRING }, {}], 2300, { hold: [0.4, 0.68] })
    let have = 0
    while (stays(`mod-${have}`)) have += 1
    if (have >= 15) {
      for (let i = 0; i < have; i += 1) stay(kept.get(`mod-${i}`), (have - i) * 22)
      return
    }
    const add = have ? 3 : 7
    for (let i = 0; i < have + add; i += 1) {
      const place = `translate(${i * 1.7 + between(-2, 2)}px, ${-(i + 1) * 11}px) scale(0.72)`
      const make = () => {
        const mod = draw(row, x - 11, y - 11, `width:22px;height:22px;color:var(--brand);transform:${place}`)
        mod.append(logo.cloneNode(true))
        mod.animate([{ translate: '0 -46px', opacity: 0, easing: 'ease-in' }, { translate: '0 0', opacity: 1 }], { duration: 230, delay: (i - have) * 130, fill: 'backwards' })
        return mod
      }
      const far = 40 + i * between(8, 15)
      keep(`mod-${i}`, add * 130 + 900 - i * 28, make, [{ easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' }, { transform: `translate(${far}px, ${between(20, 54)}px) scale(0.72) rotate(${120 + i * 30}deg)`, opacity: 1, offset: 0.8 }, { transform: `translate(${far + 10}px, ${between(30, 60)}px) scale(0.72) rotate(${150 + i * 34}deg)`, opacity: 0 }], { duration: 800 })
    }
  },
  // It can't help dancing.
  spotify(row, logo, { x, y, end }) {
    act(logo, [{ transform: 'none', easing: 'ease-out' }, { transform: 'translateY(-7px) scale(0.94, 1.1) rotate(-9deg)', easing: 'ease-in' }, { transform: 'scale(1.16, 0.86)', easing: 'ease-out' }, { transform: 'translateY(-7px) scale(0.94, 1.1) rotate(9deg)', easing: 'ease-in' }, { transform: 'none' }], 760, { loops: 3 })
    for (let i = 0; i < 7; i += 1) {
      const make = () => {
        const bar = draw(row, end + i * 6, y - 10, 'width:4px;height:20px;border-radius:2px;background:#1db954;transform-origin:50% 100%')
        bar.animate({ scale: Array.from({ length: 6 }, () => `1 ${between(0.2, 1)}`) }, { duration: 1150, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' })
        bar.animate({ transform: ['scaleY(0)', 'scaleY(1)'] }, 200)
        return bar
      }
      keep(`beat-${i}`, 2000 + i * 30, make, { transform: ['scaleY(1)', 'scaleY(0)'] }, { duration: 250, easing: 'ease-in' })
    }
    for (let i = 0; i < 6; i += 1) {
      const sway = between(8, 18) * (i % 2 ? 1 : -1)
      fling(row, x, y - 8, 'color:#1ed760;font-size:17px;font-weight:700', [{ transform: 'translate(-50%, -50%) scale(0.2)', opacity: 0 }, { transform: `translate(calc(-50% + ${sway}px), -34px) rotate(${sway}deg)`, opacity: 1, offset: 0.35 }, { transform: `translate(calc(-50% - ${sway}px), -56px) rotate(${-sway}deg)`, opacity: 1, offset: 0.7 }, { transform: `translate(calc(-50% + ${sway}px), -82px)`, opacity: 0 }], { duration: 1500, delay: i * 250 }, ['♪', '♫', '♩'][i % 3])
    }
  },
  // The stream drops frames, chat loves it.
  twitch(row, logo, { y, end }) {
    const glitch = Array.from({ length: 9 }, (_, step) => {
      const by = step % 8 === 0 ? 0 : between(-7, 7)
      const cut = between(0, 60)
      return { transform: `translateX(${by}px) skewX(${by * 2}deg)`, filter: by ? `drop-shadow(${by}px 0 #00f0ff) drop-shadow(${-by}px 0 #ff2bd6)` : 'none', clipPath: by ? `inset(${cut}% -20px ${between(0, 60 - cut)}% -20px)` : 'inset(-20px)', easing: 'steps(1)' }
    })
    row.querySelectorAll('svg, strong').forEach((part) => act(part, glitch, 640, { loops: 1 }))
    for (let i = 0; i < 14; i += 1) {
      const [sway, size] = [between(-20, 20), between(11, 20)]
      fling(row, end + 14 + between(-16, 16), y + 8, `color:${['#9146ff', '#bf94ff', '#ff6bcb'][i % 3]};font-size:${size}px`, [{ transform: 'translate(-50%, -50%) scale(0)', easing: 'ease-out' }, { transform: `translate(calc(-50% + ${sway}px), -34px) scale(1)`, opacity: 1, offset: 0.35 }, { transform: `translate(calc(-50% - ${sway}px), -72px)`, opacity: 0.9, offset: 0.7 }, { transform: `translate(calc(-50% + ${sway}px), -104px)`, opacity: 0 }], { duration: between(1300, 1900), delay: 420 + i * 70 }, '♥')
    }
  },
  // Wound back in one go, then it ticks on.
  wakatime(row, logo, { y, end }) {
    const ticks = Array.from({ length: 6 }, (_, step) => ({ transform: `rotate(${-900 + (step + 1) * 30}deg)`, offset: 0.48 + step * 0.09, easing: 'cubic-bezier(0.2, 2.2, 0.4, 1)' }))
    logo.animate([{ transform: 'rotate(0deg)', easing: 'cubic-bezier(0.3, 0, 0.2, 1)' }, { transform: 'rotate(-900deg)', offset: 0.4 }, ...ticks, { transform: 'rotate(-720deg)' }], { duration: 2500, composite: 'add' })
    for (let i = 0; i < 3; i += 1) fling(row, end + between(0, 26), y, 'color:var(--text-primary);font:700 14px Nunito,sans-serif', [{ transform: 'translate(0, -20%) scale(0.5)', opacity: 0, easing: SPRING }, { transform: 'translate(0, -50%) scale(1)', opacity: 1, offset: 0.25 }, { transform: 'translate(0, -190%)', opacity: 0 }], { duration: 900, delay: 1150 + i * 420 }, '+1h')
  },
}

export function hitLink(row) {
  const logo = row.querySelector('svg')
  if (logo) HITS[row.dataset.link]?.(row, logo, places(row))
}
