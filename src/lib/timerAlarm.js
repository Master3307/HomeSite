import { useEffect, useReducer, useSyncExternalStore } from 'react'

import i18n from './i18n.js'
import { PLAN, clock, nextEnd, presetLabel, readState, settle } from './timers.js'

/*
 * The timers of this browser (kept across reloads, not synced): one store per
 * timer widget. They ring here and not in the widget, so also from another
 * page of the dash, another tab or window. The sound plays from the audio
 * clock and a worker keeps the time, neither is slowed down in the background.
 */

/* ---------- being woken up ---------- */

const wakeUps = new Map()
let worker = null
function wake(id, ms, work) {
  if (!worker) {
    if (ms === null) return
    try {
      worker = new Worker(new URL('./timerWorker.js', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }) => wakeUps.get(data)?.()
    } catch {
      // no workers: the page's own timers
      const own = new Map()
      worker = {
        postMessage: ({ id: name, ms: after }) => {
          clearTimeout(own.get(name))
          if (after !== null) own.set(name, setTimeout(() => wakeUps.get(name)?.(), after))
        },
      }
    }
  }
  wakeUps.set(id, work)
  // setTimeout counts to 24 days
  worker.postMessage({ id, ms: ms === null ? null : Math.min(Math.max(0, ms), 2 ** 31 - 1) })
}

/* ---------- sound ---------- */

/* [starts at, frequency, fades within, waveform], played once every 3 seconds */
const TONES = {
  chime: [[0, 880, 0.5, 'sine'], [0.28, 660, 0.5, 'sine'], [0.56, 880, 0.8, 'sine']],
  bell: [[0, 587, 2.6, 'sine'], [0, 1620, 1.2, 'sine'], [0, 3170, 0.5, 'sine']],
  beeps: [0, 0.16, 0.32, 0.48].map((at) => [at, 1976, 0.09, 'square']),
  marimba: [[0, 523, 0.4, 'triangle'], [0.16, 659, 0.4, 'triangle'], [0.32, 784, 0.4, 'triangle'], [0.48, 1047, 0.7, 'triangle'], [0.96, 784, 0.4, 'triangle'], [1.12, 1047, 0.9, 'triangle']],
}
export const SOUNDS = [...Object.keys(TONES), 'off']
const EVERY_S = 3
/* How often it plays; "until stopped" ends after ten minutes, in case nobody is there. */
const TIMES = { once: 1, normal: 4, stop: 200 }

let audio = null
/** Browsers only play sound after a click on the page: called by the one that starts a timer. */
export function unlockSound() {
  try {
    audio ??= new AudioContext()
    if (audio.state !== 'running') audio.resume().catch(() => {})
  } catch {
    // no audio here
  }
}
const buffers = new Map()
async function bufferOf(name) {
  if (buffers.has(name)) return buffers.get(name)
  const offline = new OfflineAudioContext(1, EVERY_S * 44_100, 44_100)
  for (const [at, frequency, fade, type] of TONES[name]) {
    const tone = offline.createOscillator()
    const gain = offline.createGain()
    ;[tone.type, tone.frequency.value] = [type, frequency]
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(type === 'square' ? 0.12 : 0.36, at + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + fade)
    tone.connect(gain).connect(offline.destination)
    tone.start(at)
    tone.stop(at + fade)
  }
  const buffer = await offline.startRendering()
  buffers.set(name, buffer)
  return buffer
}

const ringing = new Map()
function hush(key) {
  const ring = ringing.get(key)
  ringing.delete(key)
  ring?.stop()
}
async function ring(key, { sound, volume, ringFor }) {
  hush(key)
  if (!TONES[sound] || !volume) return
  let source = null
  const entry = { stop: () => source?.stop() }
  ringing.set(key, entry)
  try {
    unlockSound()
    const buffer = await bufferOf(sound)
    // stopped meanwhile, or not allowed to play: a later click must not set it off
    if (ringing.get(key) !== entry || audio?.state !== 'running') return
    source = audio.createBufferSource()
    const gain = audio.createGain()
    gain.gain.value = (volume / 100) ** 1.5 * 1.6
    ;[source.buffer, source.loop] = [buffer, true]
    source.connect(gain).connect(audio.destination)
    source.start()
    source.stop(audio.currentTime + TIMES[ringFor] * EVERY_S)
  } catch {
    // no audio here
  }
}
/** Plays a sound once, to hear what it's like. */
export const tryOut = (alarm) => (unlockSound(), ring('try', { ...alarm, ringFor: 'once' }))

/* ---------- notifications ---------- */

export const notificationState = () => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)
/** Has to come from a click. */
export async function askForNotifications() {
  if (notificationState() === 'default') await Notification.requestPermission().catch(() => {})
  emitAll()
  return notificationState()
}
async function notify(tag, title, body) {
  if (notificationState() !== 'granted' || (!document.hidden && document.hasFocus())) return
  const options = { body, tag, icon: '/android-chrome-192x192.png', requireInteraction: true }
  try {
    const note = new Notification(title, options)
    note.onclick = () => (window.focus(), note.close())
    const close = () => document.hasFocus() && (note.close(), window.removeEventListener('focus', close))
    window.addEventListener('focus', close)
  } catch {
    // Android only shows them through a service worker; this one does nothing else
    const registration = await navigator.serviceWorker?.register('/push-sw.js').then(() => navigator.serviceWorker.ready).catch(() => null)
    await registration?.showNotification(title, { ...options, badge: '/img/notification-badge.png', data: { link: '/dash' } }).catch(() => {})
  }
}

/* ---------- the stores ---------- */

const ALARM = { sound: 'chime', volume: 60, ringFor: 'normal', notify: true, plan: PLAN, tabTitle: true }
/** The widget's options as the alarm needs them. */
export const alarmOf = (options) => {
  const count = (value, low, high, fallback) => (Number(value) >= low ? Math.min(high, Math.round(Number(value))) : fallback)
  return {
    sound: SOUNDS.includes(options.alarm) ? options.alarm : options.sound === false ? 'off' : 'chime',
    volume: Math.max(0, Math.min(100, Number(options.volume ?? 60) || 0)),
    ringFor: TIMES[options.ringFor] ? options.ringFor : 'normal',
    notify: options.notify !== false,
    tabTitle: options.tabTitle !== false,
    plan: { work: count(options.work, 1, 240, 25), rest: count(options.rest, 1, 120, 5), long: count(options.long, 1, 240, 15), rounds: count(options.rounds, 1, 12, 4), auto: options.auto !== false },
  }
}

const PREFIX = 'dash:timer:'
const stores = new Map()
const listeners = new Set()
let version = 0
const emitAll = () => {
  version += 1
  listeners.forEach((listener) => listener())
}
const load = (id) => {
  try {
    return readState(JSON.parse(localStorage.getItem(PREFIX + id)))
  } catch {
    return readState(null)
  }
}
const alarmFor = (store) => ({ ...ALARM, ...store.state.alarm })

/* The dash may be open in several tabs, and one of them is enough to ring. */
function byOneTab(name, work) {
  if (!navigator.locks) return work()
  navigator.locks.request(`dash-timer:${name}`, { ifAvailable: true }, (lock) => (lock ? (work(), new Promise((done) => setTimeout(done, 5000))) : undefined)).catch(() => {})
  return undefined
}

function arm(store) {
  const alarm = alarmFor(store)
  const { state, rang } = settle(store.state, Date.now(), alarm.plan)
  if (state !== store.state) put(store, state)
  for (const event of rang) {
    byOneTab(`${store.id}:${event.key}:${event.at}`, () => {
      const t = (key, values) => i18n.t(`dash:widgets.timer.${key}`, values)
      ring(`${store.id}:${event.key}`, event.key === 'focus' && alarm.ringFor === 'stop' ? { ...alarm, ringFor: 'normal' } : alarm)
      if (!alarm.notify) return
      if (event.key === 'focus') notify(`timer-${store.id}`, t(`phase.${event.phase}`), t(alarm.plan.auto ? 'phaseStarted' : 'phaseReady', { time: presetLabel(event.length) }))
      else notify(`timer-${store.id}-${event.key}`, event.name || t('up'), event.name ? t('up') : presetLabel(event.length))
    })
  }
  const at = nextEnd(store.state, alarm.plan)
  wake(store.id, at === null ? null : at - Date.now(), () => (arm(store), emitAll()))
}
function put(store, state) {
  store.state = state
  try {
    localStorage.setItem(PREFIX + store.id, JSON.stringify(state))
  } catch {
    // storage blocked: this visit only
  }
}
function storeOf(id) {
  if (!stores.has(id)) {
    const store = { id, state: load(id) }
    stores.set(id, store)
    arm(store)
  }
  return stores.get(id)
}
/* Anything done to a timer also stops its sound. */
const quiet = (id) => [...ringing.keys()].filter((key) => key.startsWith(`${id}:`)).forEach(hush)

if (typeof window !== 'undefined') {
  // changed in another tab
  window.addEventListener('storage', (event) => {
    const id = event.key?.startsWith(PREFIX) ? event.key.slice(PREFIX.length) : null
    if (!id || !stores.has(id)) return
    const store = stores.get(id)
    const before = store.state
    store.state = load(id)
    // still ringing for something that was stopped there
    for (const timer of before.timers) if (!store.state.timers.some((entry) => entry.id === timer.id && entry.startedAt !== null)) hush(`${id}:${timer.id}`)
    arm(store)
    emitAll()
  })
  // back from standby: at once, not when the worker notices
  document.addEventListener('visibilitychange', () => document.hidden || stores.forEach(arm))
}

const subscribe = (listener) => (listeners.add(listener), () => listeners.delete(listener))

/** [state, change]; `change(state => next)`, and it also stops the ringing. */
export function useTimers(id, options) {
  const store = storeOf(id)
  useSyncExternalStore(subscribe, () => version)
  const alarm = JSON.stringify(alarmOf(options))
  useEffect(() => {
    if (JSON.stringify(store.state.alarm) === alarm) return
    put(store, { ...store.state, alarm: JSON.parse(alarm) })
    arm(store)
    emitAll()
  }, [store, alarm])
  const change = (work) => {
    quiet(id)
    put(store, work(store.state))
    arm(store)
    emitAll()
  }
  return [store.state, change]
}

/** Keeps the timers of these widgets going although they aren't drawn; the time left on the next one for the tab's title, or ''. */
export function useTimerWatch(ids) {
  const key = ids.join()
  const [, tick] = useReducer((count) => count + 1, 0)
  useSyncExternalStore(subscribe, () => version)
  useEffect(() => {
    const here = key.split(',').filter(Boolean)
    // a widget that was removed doesn't ring any more
    stores.forEach((store) => here.includes(store.id) || (wake(store.id, null), quiet(store.id)))
    here.forEach((id) => arm(storeOf(id)))
  }, [key])
  const ends = ids.map((id) => stores.get(id)).filter((store) => store && alarmFor(store).tabTitle).map((store) => nextEnd(store.state, alarmFor(store).plan)).filter((at) => at !== null)
  const running = ends.length > 0
  useEffect(() => {
    if (!running) return undefined
    const next = () => (tick(), wake('title', 1000, next))
    wake('title', 1000, next)
    return () => wake('title', null)
  }, [running])
  return running ? clock(Math.ceil((Math.min(...ends) - Date.now()) / 1000) * 1000) : ''
}
