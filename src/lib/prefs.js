/*
 * Small display preferences, kept in this browser and synced with the
 * account (settings_json, server/services/accountPrefs.cjs):
 *
 *   clock     auto | 12 | 24       how times are written
 *   timeZone  auto | IANA zone     which clock times are shown in
 *   accent, cultAccent  #rrggbb | null  tint HomeSite / the cult in your colour (kept moody); null: their own look
 *   blockInsights  true: Cloudflare's page analytics send nothing (index.html, early script)
 *   loudSounds false: loud sounds (the calculator's explosion) stay muted; on by default
 *   sounds    { ui, cat: boolean, volume: 1–5 }: the quiet sounds of buttons and pages, and the lobby cat's (lib/sounds.js)
 *   notify    { moderation | reports: { site, email } } (server/services/moderation.cjs)
 *   chrome    { themeSwitch, languageSwitch, account: full | avatar }: the site's own buttons (Root.jsx, Login.jsx)
 *   winter    { snow: auto (in winter) | on | off, amount | speed | size | opacity: 1–5, settle, christmas }: snowfall (components/Snowfall.jsx) and Christmas decorations (cult/Christmas.jsx)
 *   catOutfit { skin, hat, bongos } (item ids or null) | null: what the lobby cat wears away from /cult; null: the same as there (cult/OwnOutfit.jsx)
 *   future    { unlocked, on, seen }: the futuristic look (lib/future.js); its setting only shows once unlocked, `seen`: they have found it
 *   search    { safesearch: strict | moderate | off, language, newTab, suggest, infobox, thumbnails, hiddenTabs }: Master Search (pages/MasterSearch.jsx)
 *
 * The theme (dark / light) and language have their own keys (accountSettings).
 *
 * `motion` (auto | full | light | reduce | none: what this device measured, all animations, the same but easier to draw,
 * fewer (small ones stay), none at all; each step has the savings of the one before) belongs to the device and isn't synced: lib/device.js.
 */

import { levelOf, readDevice } from './device.js'
import { isVisiting } from './future.js'

const KEY = 'homesite:prefs'
export const PREF_KEYS = ['clock', 'timeZone', 'accent', 'cultAccent', 'loudSounds', 'sounds', 'blockInsights', 'notify', 'chrome', 'search', 'winter', 'catOutfit', 'future']
/* Safe search is strict until someone chooses otherwise. */
export const SEARCH_DEFAULTS = { safesearch: 'strict', language: 'auto', newTab: false, suggest: true, infobox: true, thumbnails: true, hiddenTabs: [] }
const WINTER_DEFAULTS = { snow: 'auto', amount: 3, speed: 3, size: 3, opacity: 3, settle: true, christmas: true }
const DEFAULT_PREFS = { clock: 'auto', timeZone: 'auto', accent: null, loudSounds: true, sounds: { ui: true, cat: true, volume: 3 }, blockInsights: false, notify: {}, chrome: { themeSwitch: true, languageSwitch: true, account: 'full' }, search: SEARCH_DEFAULTS, winter: WINTER_DEFAULTS, catOutfit: null, future: { unlocked: false, on: false, seen: false } }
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

const cleanSounds = (raw) => {
  const value = raw && typeof raw === 'object' ? raw : {}
  return { ui: value.ui !== false, cat: value.cat !== false, volume: Number.isInteger(value.volume) && value.volume >= 1 && value.volume <= 5 ? value.volume : 3 }
}

const cleanOutfit = (raw) => {
  if (!raw || typeof raw !== 'object') return null
  const id = (value) => (/^\d{1,9}$/.test(String(value ?? '')) ? String(value) : null)
  return { skin: id(raw.skin), hat: id(raw.hat), bongos: id(raw.bongos) }
}

const cleanFuture = (raw) => ({ unlocked: raw?.unlocked === true, on: raw?.unlocked === true && raw.on === true, seen: raw?.seen === true })

/* Old values and broken ones become defaults. */
function clean(prefs) {
  const chrome = prefs.chrome && typeof prefs.chrome === 'object' ? prefs.chrome : {}
  return {
    ...prefs,
    // Before the cult had a colour of its own, the one colour counted for both.
    cultAccent: prefs.cultAccent === undefined ? prefs.accent : prefs.cultAccent,
    chrome: { themeSwitch: chrome.themeSwitch !== false, languageSwitch: chrome.languageSwitch !== false, account: chrome.account === 'avatar' ? 'avatar' : 'full' },
    search: cleanSearch(prefs.search),
    winter: cleanWinter(prefs.winter),
    sounds: cleanSounds(prefs.sounds),
    catOutfit: cleanOutfit(prefs.catOutfit),
    future: cleanFuture(prefs.future),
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

/** Applies the accent tint and this device's animations to the page. */
export function applyPrefs(prefs) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const motion = levelOf(readDevice())
  // "none" also sets motion-reduce, so every check for fewer animations applies too.
  root.classList.toggle('motion-light', motion !== 'full')
  root.classList.toggle('motion-reduce', motion === 'reduce' || motion === 'none')
  root.classList.toggle('motion-none', motion === 'none')
  root.classList.remove('motion-full')
  root.classList.toggle('is-future', prefs.future.on || isVisiting())

  // The colours themselves are in accent.css, so index.html can set them before the first paint too.
  for (const [key, name, variable] of [
    ['accent', 'has-accent', '--user-tint'],
    ['cultAccent', 'has-cult-accent', '--cult-tint'],
  ]) {
    const accent = /^#[0-9a-f]{6}$/i.test(String(prefs[key] ?? '')) ? prefs[key] : null
    root.classList.toggle(name, Boolean(accent))
    if (accent) root.style.setProperty(variable, accent)
    else root.style.removeProperty(variable)
  }
  document.getElementById('user-accent')?.remove()
}
