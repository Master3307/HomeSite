/*
 * Small display preferences, kept in this browser and synced with the
 * account (settings_json, server/services/accountPrefs.cjs):
 *
 *   clock     auto | 12 | 24       how times are written
 *   timeZone  auto | IANA zone     which clock times are shown in
 *   accent    #rrggbb | null       tints the site in your colour (kept moody)
 *   motion    full | light | reduce | none: all animations, the same but easier to draw, fewer (small ones stay), none at all; each step has the savings of the one before
 *   blockInsights  true: Cloudflare's page analytics send nothing (index.html, early script)
 *   loudSounds false: loud sounds (the calculator's explosion) stay muted; on by default
 *   notify    { moderation | reports: { site, email } } (server/services/moderation.cjs)
 *   chrome    { themeSwitch, languageSwitch, account: full | avatar }: the site's own buttons (Root.jsx, Login.jsx)
 *   winter    { snow: auto (in winter) | on | off, amount | speed | size | opacity: 1–5, settle, christmas }: snowfall (components/Snowfall.jsx) and Christmas decorations (cult/Christmas.jsx)
 *   search    { safesearch: strict | moderate | off, language, newTab, suggest, infobox, thumbnails, hiddenTabs }: Master Search (pages/MasterSearch.jsx)
 *
 * The theme (dark / light) and language have their own keys (accountSettings).
 */

const KEY = 'homesite:prefs'
export const PREF_KEYS = ['clock', 'timeZone', 'accent', 'motion', 'loudSounds', 'blockInsights', 'notify', 'chrome', 'search', 'winter']
/* Safe search is strict until someone chooses otherwise. */
export const SEARCH_DEFAULTS = { safesearch: 'strict', language: 'auto', newTab: false, suggest: true, infobox: true, thumbnails: true, hiddenTabs: [] }
const WINTER_DEFAULTS = { snow: 'auto', amount: 3, speed: 3, size: 3, opacity: 3, settle: true, christmas: true }
const DEFAULT_PREFS = { clock: 'auto', timeZone: 'auto', accent: null, motion: 'full', loudSounds: true, blockInsights: false, notify: {}, chrome: { themeSwitch: true, languageSwitch: true, account: 'full' }, search: SEARCH_DEFAULTS, winter: WINTER_DEFAULTS }
const MOTIONS = ['full', 'light', 'reduce', 'none']
/* Master Search tabs that can be hidden ("all" always stays). */
const SEARCH_TABS = ['images', 'videos', 'news', 'maps', 'music', 'science', 'it', 'files', 'social']
const cleanSearch = (raw) => {
  const value = raw && typeof raw === 'object' ? raw : {}
  return {
    safesearch: ['strict', 'moderate', 'off'].includes(value.safesearch) ? value.safesearch : 'strict',
    language: /^(auto|all|[a-z]{2}(-[A-Z]{2})?)$/.test(String(value.language ?? '')) ? value.language : 'auto',
    newTab: value.newTab === true,
    suggest: value.suggest !== false,
    infobox: value.infobox !== false,
    thumbnails: value.thumbnails !== false,
    hiddenTabs: [...new Set((Array.isArray(value.hiddenTabs) ? value.hiddenTabs : []).filter((id) => SEARCH_TABS.includes(id)))],
  }
}

const cleanWinter = (raw) => {
  const value = raw && typeof raw === 'object' ? raw : {}
  const step = (number) => (Number.isInteger(number) && number >= 1 && number <= 5 ? number : 3)
  return { snow: ['on', 'off'].includes(value.snow) ? value.snow : 'auto', amount: step(value.amount), speed: step(value.speed), size: step(value.size), opacity: step(value.opacity), settle: value.settle !== false, christmas: value.christmas !== false }
}

/* Old values and broken ones become defaults ("auto" was "like my device"). */
function clean(prefs) {
  const chrome = prefs.chrome && typeof prefs.chrome === 'object' ? prefs.chrome : {}
  return {
    ...prefs,
    motion: MOTIONS.includes(prefs.motion) ? prefs.motion : 'full',
    chrome: { themeSwitch: chrome.themeSwitch !== false, languageSwitch: chrome.languageSwitch !== false, account: chrome.account === 'avatar' ? 'avatar' : 'full' },
    search: cleanSearch(prefs.search),
    winter: cleanWinter(prefs.winter),
  }
}

export function readPrefs() {
  try {
    return clean({ ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(KEY) || '{}') })
  } catch {
    return { ...DEFAULT_PREFS }
  }
}

export function writePrefs(prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs))
  } catch {
    // storage blocked: this visit only
  }
}

/** Intl options for times that follow the preferences (12/24 hours, the chosen zone). */
export function timeOptions(prefs = readPrefs()) {
  const options = {}
  if (prefs.clock === '12') options.hour12 = true
  if (prefs.clock === '24') options.hourCycle = 'h23'
  if (prefs.timeZone && prefs.timeZone !== 'auto') options.timeZone = prefs.timeZone
  return options
}

/** Applies the accent tint and the motion choice to the page. */
export function applyPrefs(prefs) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  // "none" also sets motion-reduce, so every check for fewer animations applies too.
  root.classList.toggle('motion-light', prefs.motion !== 'full')
  root.classList.toggle('motion-reduce', prefs.motion === 'reduce' || prefs.motion === 'none')
  root.classList.toggle('motion-none', prefs.motion === 'none')
  root.classList.remove('motion-full')

  // The colours themselves are in main.css (:root.has-accent), so index.html can set them before the first paint too.
  const accent = /^#[0-9a-f]{6}$/i.test(String(prefs.accent ?? '')) ? prefs.accent : null
  root.classList.toggle('has-accent', Boolean(accent))
  if (accent) root.style.setProperty('--user-tint', accent)
  else root.style.removeProperty('--user-tint')
  document.getElementById('user-accent')?.remove()
}
