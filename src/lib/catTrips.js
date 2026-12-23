import { APPROACH, DEPARTURE, FULL, IN, OUT, SWING, balloonOver, coming, dust, face, flight, frames, helicopter, hop, land, leaving, letGo, mix, node, outOfSight, smooth, spin, strapOn, touchDown } from './catMoves.js'
import { emote, poof } from './catProps.js'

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
    poof(stage, 0, [x, y])
    poof(stage, there)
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

/* Sits in it: moves with the cat, in front of it, and turned the way it goes. */
function vehicle(cat, className, x) {
  const thing = node(cat, `${className} cat-extra`)
  thing.style.setProperty('--way', x > 0 ? -1 : 1)
  return thing
}

// In a paper plane: a throw, a loop, a glide.
HOMEWARD.plane = (cat, stage, { x, y, scale }) => {
  const width = stage.offsetWidth
  const way = x > 0 ? -1 : 1
  const folding = 420
  const duration = folding + Math.min(3000, 1900 + Math.hypot(x, y) * 0.6)
  const plane = vehicle(cat, 'cat-plane', x)
  plane.animate([{ transform: 'scale(0) rotate(-40deg)', easing: OUT }, { transform: 'scale(1.1)', offset: 0.7 }, { transform: 'none' }], { duration: folding * 0.8, fill: 'backwards' })
  const loop = width * 0.62
  const at = (t) => {
    const u = Math.max(0, (t * duration - folding) / (duration - folding))
    const across = smooth(u, 0, 1) * 0.35 + u * 0.65
    // The loop: once around, from its lowest point.
    const round = smooth(u, 0.3, 0.6) * Math.PI * 2
    const height = 0.75 * smooth(u, 0.02, 0.3) * (1 - smooth(u, 0.62, 1))
    const lean = -18 * Math.sin(Math.PI * smooth(u, 0, 0.3)) + 13 * Math.sin(Math.PI * smooth(u, 0.6, 1))
    return [mix(x, 0, across) + way * Math.sin(round) * loop, mix(y, 0, across) - height * width - (1 - Math.cos(round)) * loop, way * (lean - (round * 180) / Math.PI), mix(scale, 1, smooth(u, 0, 0.5))]
  }
  setTimeout(() => plane.remove(), duration - 30)
  land(cat, duration, 0.8)
  dust(stage, duration - 40)
  return cat.animate(
    frames(80, (t) => {
      const [left, top, lean, size] = at(t)
      return { transform: `translate(${left}px, ${top}px) ${spin(stage, `rotate(${lean}deg)`)} scale(${size})` }
    }),
    duration,
  )
}

// On a skateboard: pushes off, rolls, a big jump with a flip of the board, and home. The board rolls on.
HOMEWARD.skateboard = (cat, stage, { x, y, scale }) => {
  const width = stage.offsetWidth
  const way = x > 0 ? -1 : 1
  const board = vehicle(cat, 'cat-board', x)
  const deck = width * 0.13
  const duration = Math.min(2900, 1500 + Math.hypot(x, y) * 0.8)
  const [jump, down] = [0.42, 0.78]
  const high = width * 0.68 + Math.max(0, y) * 0.15
  const at = (t) => {
    // All of the way up or down is done in the jump.
    const u = Math.min(1, Math.max(0, (t - jump) / (down - jump)))
    const across = t * t * (3 - 2 * t)
    const lean = t < jump ? -4 * Math.sin(t * 40) * (1 - t) : u < 1 ? -way * 16 * Math.cos(Math.PI * u) : 0
    return { left: mix(x, 0, across), top: mix(y, 0, u) - 4 * high * u * (1 - u) - deck * (1 - smooth(t, 0.9, 1)), lean, size: mix(scale, 1, smooth(t, 0, down)), u }
  }
  board.animate(
    frames(50, (t) => {
      const { u } = at(t)
      const air = Math.sin(Math.PI * u)
      return { transform: `translateY(${air * width * 0.12}px) rotate3d(1, 0, 0, ${360 * smooth(u, 0.12, 0.85)}deg)`, offset: t }
    }),
    { duration, fill: 'forwards' },
  )
  setTimeout(() => {
    if (!board.isConnected) return
    board.remove()
    const rolling = node(stage, 'cat-board cat-extra')
    rolling.style.setProperty('--way', way)
    rolling.animate([{ transform: 'none', opacity: 1, easing: OUT }, { transform: `translateX(${way * width * 1.3}px)`, opacity: 0 }], { duration: 900, fill: 'forwards' }).onfinish = () => rolling.remove()
  }, duration * 0.92)
  dust(stage, duration * down)
  land(cat, duration, 0.7)
  return cat.animate(
    frames(60, (t) => {
      const { left, top, lean, size } = at(t)
      return { transform: `translate(${left}px, ${top}px) rotate(${lean}deg) scale(${size})` }
    }),
    duration,
  )
}

// Digs itself in here and comes out there.
HOMEWARD.tunnel = (cat, stage, { x, y, scale }) => {
  const width = stage.offsetWidth
  const tall = stage.offsetHeight * 1.15
  const gone = 1250
  const there = gone + Math.min(1100, 500 + Math.hypot(x, y) * 0.3)
  const duration = there + 1250
  const heap = (left, top, size, from, to) => {
    const mound = node(stage, 'cat-grave cat-extra')
    const at = (tallness, shake = 0) => ({ transform: `translate(${left + shake}px, ${top}px) scale(${size * (0.75 + tallness * 0.25)}, ${size * tallness})` })
    mound.animate([{ ...at(0), easing: OUT }, { ...at(0.55, -2), offset: 0.12 }, { ...at(0.5, 2), offset: 0.2 }, { ...at(0.85, -2), offset: 0.32 }, { ...at(0.8, 2), offset: 0.42 }, { ...at(1), offset: 0.55 }, { ...at(1), offset: 0.82, easing: IN }, at(0)], { duration: to - from, delay: from, fill: 'both' }).onfinish = () => mound.remove()
  }
  heap(x, y, scale, 0, gone + 350)
  heap(0, 0, 1, there - 350, duration)
  // Dirt flies up behind it.
  const dig = (left, top, from, times) => {
    for (let i = 0; i < times; i += 1) {
      const crumb = node(stage, 'cat-crumb cat-extra')
      const size = width * mix(0.03, 0.075, Math.random())
      crumb.style.cssText = `width:${size}px;height:${size}px`
      const [across, up] = [(Math.random() - 0.5) * 1.5, 0.7 + Math.random() * 0.8]
      crumb.animate(frames(14, (u) => ({ transform: `translate(${left + across * u * width}px, ${top + (3 * u * u - up * 2 * u) * width}px)`, opacity: Math.min(1, u * 14, (1 - u) * 5) })), { duration: 760, delay: from + i * 90, fill: 'both' }).onfinish = () => crumb.remove()
    }
  }
  dig(x, y, 120, 11)
  dig(0, 0, there - 200, 9)
  const at = (left, top, size, under, turn = 0) => ({ transform: `translate(${left}px, ${top + tall * under * size}px) rotate(${turn}deg) scale(${size})`, clipPath: `inset(-120px -80px ${tall * under}px -80px)` })
  const time = (ms) => ms / duration
  land(cat, duration, 0.8)
  return cat.animate(
    [
      { ...at(x, y, scale, 0), easing: SWING },
      { ...at(x, y, scale, 0.12, -6), offset: time(220), easing: SWING },
      { ...at(x, y, scale, 0.32, 6), offset: time(450), easing: SWING },
      { ...at(x, y, scale, 0.5, -6), offset: time(680), easing: SWING },
      { ...at(x, y, scale, 0.72, 5), offset: time(900), easing: IN },
      { ...at(x, y, scale, 1.1), offset: time(gone), easing: 'step-end' },
      { ...at(0, 0, 1, 1.1), offset: time(there), easing: OUT },
      { ...at(0, 0, 1, 0.55, -4), offset: time(there + 200), easing: SWING },
      { ...at(0, 0, 1, 0.6, 5), offset: time(there + 420), easing: SWING },
      { ...at(0, 0, 1, 0.58, -4), offset: time(there + 640), easing: OUT },
      { transform: `translateY(${-width * 0.32}px)`, clipPath: 'inset(-120px -80px 0px -80px)', offset: time(there + 960), easing: IN },
      { transform: 'none', clipPath: 'inset(-120px -80px -120px -80px)' },
    ],
    duration,
  )
}

/* Leaving for a home that can't be seen from here. The cat stays gone (`fill`) until its animations are cancelled. */
export const LEAVING = {
  poof(cat, stage) {
    poof(stage)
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

// Packs a little suitcase, waves, and hops off to the nearer side of the window.
LEAVING.suitcase = (cat, stage) => {
  const width = stage.offsetWidth
  const box = stage.getBoundingClientRect()
  const room = document.documentElement.clientWidth
  const way = box.left + box.width / 2 > room / 2 ? 1 : -1
  const far = (way > 0 ? room - box.left : box.right) + width * 0.5
  const packed = 1500
  const hops = Math.max(3, Math.round(far / (width * 1.15)))
  const each = Math.max(230, Math.min(330, 2600 / hops))
  const duration = packed + hops * each
  const suitcase = node(cat, 'cat-suitcase cat-extra')
  suitcase.style.left = `${50 + way * 52}%`
  suitcase.animate([{ transform: `translateY(${-width * 0.7}px) rotate(-14deg)`, opacity: 0, easing: IN }, { opacity: 1, offset: 0.3 }, { transform: 'scale(1.14, 0.8)', offset: 0.62, easing: OUT }, { transform: 'none' }], { duration: 520, fill: 'backwards' })
  land(cat, 330, 0.4)
  emote(stage, 'Paw Wave Emoji', { delay: 600 })
  setTimeout(() => suitcase.isConnected && face(cat, way), packed - 60)
  for (let i = 1; i <= hops; i += 1) land(cat, packed + i * each - 20, 0.45)
  return cat.animate(
    [
      { transform: 'none' },
      ...frames(hops * 8, (u) => {
        const step = (u * hops) % 1
        return { transform: `translate(${way * far * u}px, ${-4 * 0.2 * width * step * (1 - step)}px) rotate(${way * (step - 0.5) * 7 * (u && u < 1 ? 1 : 0)}deg)`, offset: (packed + u * hops * each) / duration }
      }),
    ],
    { duration, fill: 'forwards' },
  )
}

// They came for the cat. It doesn't seem to mind.
LEAVING.ufo = (cat, stage) => {
  const width = stage.offsetWidth
  const up = outOfSight(stage)
  const hover = 1.35
  const [there, beamed, shut] = [1500, 3300, 3650]
  const duration = shut + 750
  const ufo = node(stage, 'cat-ufo cat-extra')
  const beam = node(ufo, 'cat-ufo__beam')
  node(ufo, 'cat-ufo__ship')
  const part = (time, from, to) => smooth(time, from, to)
  const at = (time) => {
    const coming = part(time, 0, there)
    const going = Math.max(0, (time - shut) / (duration - shut)) ** 2.4
    const bob = Math.sin(time / 190) * 0.03 * coming * (1 - going)
    return [-(1 - coming) * 2.6 + Math.sin(coming * Math.PI * 2) * 0.35 + going * 2.2, hover + (up - hover + 0.6) * (1 - coming) + (up + 0.8 - hover) * going + bob, 14 * Math.sin(Math.PI * coming) - 16 * Math.min(1, going * 3)]
  }
  ufo.animate(
    frames(90, (t) => {
      const [x, y, lean] = at(t * duration)
      return { transform: `translate(${x * width}px, ${-y * width}px) rotate(${lean}deg)` }
    }),
    { duration, fill: 'forwards' },
  )
  beam.animate([{ transform: 'scale(0.4, 0)', opacity: 0 }, { transform: 'none', opacity: 1, offset: 0.12 }, { opacity: 0.75, offset: 0.4 }, { opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 0.85, offset: 0.88 }, { transform: 'scale(0.3, 0)', opacity: 0 }], { duration: shut - there, delay: there, fill: 'both' })
  emote(stage, 'Mark Question Emoji', { delay: 500 })
  return cat.animate(
    frames(90, (t) => {
      const time = t * duration
      const lift = part(time, there + 250, beamed)
      const [x, y] = at(time)
      const inside = time > beamed
      return { transform: `translate(${inside ? x * width : Math.sin(time / 120) * 2 * lift}px, ${-(inside ? y : (hover + 0.1) * lift) * width}px) rotate(${Math.sin(time / 230) * 14 * lift}deg) scale(${mix(1, 0.12, part(time, beamed - 900, beamed))})`, opacity: time > beamed - 60 ? 0 : 1 }
    }),
    { duration, fill: 'forwards' },
  )
}
