/*
 * Weightless letters that bump into each other exactly where they're drawn
 * (lib/letterStorm.js). A shape comes from a letter's picture: points along
 * its outline, and for every spot around it how far the ink is (`depth`), so
 * a point of one letter knows whether it's in the other and which way is out.
 * Lengths of a shape are in em; a letter is { shape, size, x, y, vx, vy, turn,
 * spin, cruise, age, free }, with `x`, `y` its centre of mass.
 */

/** `alpha`: the picture's opacity, `side` × `side` (0 to 255), with the letter `em` px big. */
export function shapeOf(alpha, side, em) {
  const inked = (x, y) => x >= 0 && y >= 0 && x < side && y < side && alpha[y * side + x] > 110
  const ink = []
  const edge = []
  for (let y = 0; y < side; y += 1)
    for (let x = 0; x < side; x += 1) {
      if (!inked(x, y)) continue
      ink.push([x, y])
      if (!inked(x - 1, y) || !inked(x + 1, y) || !inked(x, y - 1) || !inked(x, y + 1)) edge.push([x, y])
    }
  if (!ink.length) return null
  const middle = [0, 1].map((i) => ink.reduce((sum, spot) => sum + spot[i], 0) / ink.length)
  const inertia = ink.reduce((sum, [x, y]) => sum + (x - middle[0]) ** 2 + (y - middle[1]) ** 2, 0) / ink.length / em ** 2
  const away = new Float32Array(side * side)
  for (let y = 0; y < side; y += 1)
    for (let x = 0; x < side; x += 1) {
      let near = Infinity
      for (const [ex, ey] of edge) near = Math.min(near, (ex - x) ** 2 + (ey - y) ** 2)
      away[y * side + x] = ((inked(x, y) ? -1 : 1) * Math.sqrt(near) - 0.5) / em
    }
  const points = edge.filter((_, i) => i % 2 === 0).map(([x, y]) => [(x - middle[0]) / em, (y - middle[1]) / em])
  return {
    points,
    inertia,
    mass: ink.length / em ** 2,
    /* Where the centre of mass is, seen from the picture's middle. */
    offset: [(middle[0] - side / 2) / em, (middle[1] - side / 2) / em],
    reach: Math.max(...points.map(([x, y]) => Math.hypot(x, y))),
    /** How far the ink is from [x, y]; below 0: in it. */
    depth(x, y) {
      const [px, py] = [x * em + middle[0], y * em + middle[1]]
      const [left, top] = [Math.floor(px), Math.floor(py)]
      if (left < 0 || top < 0 || left >= side - 1 || top >= side - 1) return 1
      const [u, v] = [px - left, py - top]
      const at = top * side + left
      return (away[at] * (1 - u) + away[at + 1] * u) * (1 - v) + (away[at + side] * (1 - u) + away[at + side + 1] * u) * v
    },
  }
}

const massOf = ({ shape, size }) => shape.mass * size * size

/* The deepest outline point of `a` in the ink of `b`: { x, y, nx, ny (out of b), depth } in the window. */
function contact(a, b) {
  const [cosA, sinA, cosB, sinB] = [Math.cos(a.turn), Math.sin(a.turn), Math.cos(b.turn), Math.sin(b.turn)]
  let found = null
  for (const [px, py] of a.shape.points) {
    const x = a.x + (px * cosA - py * sinA) * a.size
    const y = a.y + (px * sinA + py * cosA) * a.size
    const [dx, dy] = [(x - b.x) / b.size, (y - b.y) / b.size]
    if (Math.abs(dx) > b.shape.reach || Math.abs(dy) > b.shape.reach) continue
    const [lx, ly] = [dx * cosB + dy * sinB, dy * cosB - dx * sinB]
    const depth = -b.shape.depth(lx, ly) * b.size
    if (depth > (found?.depth ?? 0)) found = { x, y, lx, ly, depth }
  }
  if (!found) return null
  const { lx, ly } = found
  const step = 0.04
  const gx = b.shape.depth(lx + step, ly) - b.shape.depth(lx - step, ly)
  const gy = b.shape.depth(lx, ly + step) - b.shape.depth(lx, ly - step)
  const length = Math.hypot(gx, gy)
  // Right in the middle of a stroke: away from each other.
  if (length < 1e-6) {
    const far = Math.hypot(a.x - b.x, a.y - b.y) || 1
    return { ...found, nx: (a.x - b.x) / far, ny: (a.y - b.y) / far }
  }
  return { ...found, nx: (gx * cosB - gy * sinB) / length, ny: (gx * sinB + gy * cosB) / length }
}

const BOUNCE = 0.92
/* `a` is hit at x, y along the normal nx, ny by `b` (null: the window's edge). */
function hit(a, b, { x, y, nx, ny, depth }) {
  const bodies = [[a, 1], ...(b ? [[b, -1]] : [])].map(([letter, way]) => {
    const mass = massOf(letter)
    const [rx, ry] = [x - letter.x, y - letter.y]
    return { letter, way, mass, rx, ry, lever: rx * ny - ry * nx, inertia: mass * letter.shape.inertia * letter.size ** 2 }
  })
  const yielding = bodies.reduce((sum, { mass }) => sum + 1 / mass, 0)
  let speed = 0
  let resisting = 0
  for (const { letter, way, mass, rx, ry, lever, inertia } of bodies) {
    speed += way * ((letter.vx - letter.spin * ry) * nx + (letter.vy + letter.spin * rx) * ny)
    resisting += 1 / mass + lever ** 2 / inertia
  }
  for (const { letter, way, mass, lever, inertia } of bodies) {
    const push = (way * depth * 0.7) / mass / yielding
    letter.x += nx * push
    letter.y += ny * push
    if (speed >= 0) continue
    const kick = (-(1 + BOUNCE) * speed * way) / resisting
    letter.vx += (nx * kick) / mass
    letter.vy += (ny * kick) / mass
    letter.spin += (lever * kick) / inertia
  }
}

function atEdges(letter, width, height) {
  const reach = letter.shape.reach * letter.size
  if (letter.x > reach && letter.y > reach && letter.x < width - reach && letter.y < height - reach) return
  const [cos, sin] = [Math.cos(letter.turn), Math.sin(letter.turn)]
  const deepest = [null, null, null, null]
  for (const [px, py] of letter.shape.points) {
    const x = letter.x + (px * cos - py * sin) * letter.size
    const y = letter.y + (px * sin + py * cos) * letter.size
    for (const [i, depth] of [-x, x - width, -y, y - height].entries()) if (depth > (deepest[i]?.depth ?? 0)) deepest[i] = { x, y, depth, nx: [1, -1, 0, 0][i], ny: [0, 0, 1, -1][i] }
  }
  for (const spot of deepest) if (spot) hit(letter, null, spot)
}

/** Moves the letters on by `dt` s. A quick one slows down to its `cruise` speed and then keeps going. */
export function drift(letters, dt, width, height) {
  // Those just thrown don't bump yet, so they need no small steps.
  const quickest = letters.reduce((most, { vx, vy, free }) => (free ? Math.max(most, Math.hypot(vx, vy)) : most), 0)
  // Strokes are thin: not further than about one of them at a time.
  const steps = Math.min(6, Math.max(1, Math.ceil((quickest * dt) / 2)))
  const part = dt / steps
  const widest = letters.reduce((most, { shape, size }) => Math.max(most, shape.reach * size), 0)
  for (let step = 0; step < steps; step += 1) {
    for (const letter of letters) {
      const speed = Math.hypot(letter.vx, letter.vy)
      if (speed > letter.cruise) {
        const slower = Math.max(letter.cruise / speed, Math.exp(-1.5 * part))
        letter.vx *= slower
        letter.vy *= slower
      }
      if (Math.abs(letter.spin) > 0.7) letter.spin *= Math.exp(-0.9 * part)
      letter.age += part
      letter.x += letter.vx * part
      letter.y += letter.vy * part
      letter.turn += letter.spin * part
      atEdges(letter, width, height)
    }
    const stuck = new Set()
    // From left to right: what's too far to the right of one ends its search.
    const row = [...letters].sort((a, b) => a.x - b.x)
    for (let i = 0; i < row.length; i += 1)
      for (let j = i + 1; j < row.length; j += 1) {
        const [a, b] = [row[i], row[j]]
        if (b.x - a.x > widest * 2) break
        const near = a.shape.reach * a.size + b.shape.reach * b.size
        if ( Math.abs(a.y - b.y) > near || Math.hypot(a.x - b.x, a.y - b.y) > near) continue
        // Thrown from one spot they start in each other: they bump only once they've been clear of all others.
        if (!a.free || !b.free) {
          stuck.add(a).add(b)
          continue
        }
        const [into, from] = [contact(a, b), contact(b, a)]
        if (!into && !from) continue
        if ((into?.depth ?? 0) >= (from?.depth ?? 0)) hit(a, b, into)
        else hit(b, a, from)
      }
    for (const letter of letters) letter.free ||= letter.age > 1.5 || (letter.age > 0.1 && !stuck.has(letter))
  }
}
