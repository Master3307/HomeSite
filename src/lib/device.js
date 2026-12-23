/*
 * How much this device can take (Settings → Look → Animations & performance).
 * Kept in this browser only, never synced: a phone and a desktop differ.
 *
 *   homesite:device  { motion: auto | full | light | reduce | none, level: full | light, at, slow }
 *
 * `motion` is what was chosen; with "auto" `level` counts, measured by itself:
 * a short sum and the graphics card when a browser is new (or after a month),
 * and how smoothly the page really runs. index.html reads it before the first paint.
 */

const KEY = 'homesite:device'
export const MOTIONS = ['auto', 'full', 'light', 'reduce', 'none']
const MONTH = 30 * 86_400_000
/* The sum takes about 7 ms on a fast desktop; from four times that on it's a weak one. */
const SLOW_SUM_MS = 28

/** What's stored, made whole. `old`: the setting from when it was synced ("full" was the default, so nobody chose it). */
export function cleanDevice(raw, old) {
  const value = raw && typeof raw === 'object' ? raw : { motion: ['light', 'reduce', 'none'].includes(old) ? old : 'auto' }
  return { motion: MOTIONS.includes(value.motion) ? value.motion : 'auto', level: value.level === 'light' ? 'light' : 'full', at: Number(value.at) || 0, slow: Number(value.slow) || 0 }
}

/** What to do about it: the choice, or what was measured. */
export const levelOf = ({ motion, level }) => (motion === 'auto' ? level : motion)

/** Whether a device should take it easy: `sum` = ms the test took, `software` = no graphics card draws the page. */
export const isWeak = ({ sum, software, memory = 8, cores = 8 }) => software || sum > SLOW_SUM_MS || memory <= 2 || cores <= 2

/** Pictures (gaps between them in ms) that stutter: one in five came more than two late. A window in the background isn't drawn at all and says nothing. */
export const stutters = (gaps) => gaps.length >= 30 && gaps.every((gap) => gap < 1000) && gaps.filter((gap) => gap > 50).length > gaps.length / 5

export function readDevice() {
  try {
    const old = JSON.parse(localStorage.getItem('homesite:prefs') || '{}').motion
    return cleanDevice(JSON.parse(localStorage.getItem(KEY) || 'null'), old)
  } catch {
    return cleanDevice(null)
  }
}

export const DEVICE_EVENT = 'homesite:device'
export function writeDevice(patch) {
  const next = { ...readDevice(), ...patch }
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // storage blocked: this visit only
  }
  window.dispatchEvent(new CustomEvent(DEVICE_EVENT, { detail: next }))
}

/* The same small sum everywhere; the best of three, since something else may run at the same time. */
function sumTime() {
  let best = Infinity
  for (let round = 0; round < 3; round += 1) {
    const start = performance.now()
    let value = 1
    for (let i = 0; i < 500_000; i += 1) value = (value * 16807 + i) % 2147483647
    if (value < 0) return best
    best = Math.min(best, performance.now() - start)
  }
  return best
}

/* Whether the processor has to draw the page. */
function drawsInSoftware() {
  const gl = document.createElement('canvas').getContext('webgl')
  // Switched off (some browsers do, for privacy): says nothing.
  if (!gl) return false
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return /swiftshader|llvmpipe|software|basic render/i.test(name)
}

/* The gaps between pictures over `time` ms. */
const watch = (time) =>
  new Promise((done) => {
    const gaps = []
    const start = performance.now()
    let last = start
    const step = (now) => {
      gaps.push(now - last)
      last = now
      if (now - start < time) requestAnimationFrame(step)
      else done(gaps.slice(1))
    }
    requestAnimationFrame(step)
  })

const resting = () => new Promise((done) => (window.requestIdleCallback ?? ((run) => setTimeout(run, 1000)))(done, { timeout: 5000 }))

/** Measures this device, once the page has settled. Stutters on two visits in a row also make it take it easy. */
export async function checkDevice() {
  await new Promise((done) => setTimeout(done, 4000))
  await resting()
  let device = readDevice()
  if (device.motion !== 'auto' || document.visibilityState !== 'visible') return
  if (Date.now() - device.at > MONTH) {
    const weak = isWeak({ sum: sumTime(), software: drawsInSoftware(), memory: navigator.deviceMemory, cores: navigator.hardwareConcurrency })
    writeDevice({ level: weak ? 'light' : 'full', at: Date.now(), slow: 0 })
    device = readDevice()
  }
  if (device.level === 'light') return
  const slow = stutters(await watch(3000)) ? device.slow + 1 : 0
  if (document.visibilityState !== 'visible' || readDevice().motion !== 'auto' || slow === device.slow) return
  writeDevice(slow >= 2 ? { level: 'light', slow: 0 } : { slow })
}

/** Little or expensive data: only what's asked for is loaded. */
export function savesData() {
  const connection = navigator.connection
  return Boolean(connection?.saveData) || /^(slow-2g|2g|3g)$/.test(connection?.effectiveType ?? '') || (connection?.downlink ?? 10) < 1.5
}
