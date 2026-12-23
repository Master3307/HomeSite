/*
 * Which part of the site someone is in (cult | dash | site), kept for the
 * tab. The pages every part shares (/settings, /privacy, /terms, /credits,
 * /license) don't count: they wear the look of the part they were opened from
 * (components/OriginShell.jsx).
 */

const KEY = 'homesite:area'
const AREAS = ['cult', 'dash', 'site']
const SHARED = /^\/(settings|privacy|terms|credits|license)(\/|$)/

/** The part a path belongs to, null for the shared pages. */
export function areaOf(path) {
  if (!path || SHARED.test(path)) return null
  return /^\/cult(\/|$)/.test(path) ? 'cult' : /^\/dash(\/|$)/.test(path) ? 'dash' : 'site'
}

/** The tabs of the hub (/hub/<tab>) are one page. */
export const pageOf = (path) => (/^\/hub(\/|$)/.test(path) ? '/hub' : path.replace(/\/+$/, '') || '/')

export function keepArea(area) {
  if (!AREAS.includes(area)) return
  try {
    sessionStorage.setItem(KEY, area)
  } catch {
    // storage blocked: this page only
  }
}

/** `asked` (?from= or the link's state), else the part this tab was in last, else the page a new tab was opened from. */
export function currentArea(asked = null) {
  if (AREAS.includes(asked)) return asked
  let area = null
  try {
    area = sessionStorage.getItem(KEY)
  } catch {
    area = null
  }
  if (AREAS.includes(area)) return area
  try {
    const referrer = document.referrer ? new URL(document.referrer) : null
    return (referrer?.origin === window.location.origin && areaOf(referrer.pathname)) || 'site'
  } catch {
    return 'site'
  }
}
