/*
 * How hard the lobby cat is being shaken while it's dragged (SiteCat.jsx):
 * 0 not at all, 1 gently, 2 properly, 3 like a snow globe. Shaking means
 * turning around several times within a moment (a quick straight drag isn't);
 * how far the pointer got in that time says how rough it was.
 */
const WINDOW_MS = 900
const LEG = 18 // px in one direction before a turn counts
const TURNS = 4
const SETTLE_MS = 350 // so a rough shake isn't called a gentle one while it starts
const ROUGH = [2100, 4300] // px per second on a wide window: from here 2, 3

export function createShakeMeter(viewWidth = 1400) {
  const scale = Math.min(1, Math.max(0.45, viewWidth / 1400))
  const axes = [{ dir: 0, far: null }, { dir: 0, far: null }]
  let moves = []
  let turns = []
  let last = null
  let since = 0

  return function add(x, y, now) {
    for (const [index, value] of [x, y].entries()) {
      const axis = axes[index]
      axis.far ??= value
      const way = value - axis.far
      if (axis.dir && way * axis.dir >= 0) axis.far = value
      else if (Math.abs(way) >= LEG) {
        if (axis.dir) turns.push(now)
        axis.dir = Math.sign(way)
        axis.far = value
      }
    }
    if (last) moves.push({ at: now, way: Math.hypot(x - last.x, y - last.y) })
    last = { x, y }
    moves = moves.filter((move) => now - move.at < WINDOW_MS)
    turns = turns.filter((at) => now - at < WINDOW_MS)
    if (turns.length < TURNS) {
      since = 0
      return 0
    }
    since ||= now
    if (now - since < SETTLE_MS) return 0
    const speed = (moves.reduce((sum, move) => sum + move.way, 0) / WINDOW_MS) * 1000
    return 1 + ROUGH.filter((limit) => speed >= limit * scale).length
  }
}
