/*
 * The maths behind the timer widget, without a clock or a page: what runs, how
 * far it is, what ended. A run is { startedAt: ms | null, elapsed: ms }.
 * Sound, notifications and saving are in timerAlarm.js.
 */

const pad = (value) => String(value).padStart(2, '0')
/** 3 723 000 -> "1:02:03" */
export const clock = (ms) => {
  const total = Math.max(0, Math.round(ms / 1000))
  const [h, m, s] = [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60]
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}
/** With hundredths; cut, never rounded up. */
export const stopwatchText = (ms) => {
  const total = Math.max(0, Math.floor(ms / 10))
  return `${clock(Math.floor(total / 100) * 1000)}.${pad(total % 100)}`
}
/** Typed digits ("130") -> ms, the way a clock app reads them: the last two are seconds, then minutes, then hours. */
export const digitsToMs = (digits) => {
  const padded = digits.padStart(6, '0').slice(-6)
  return (Number(padded.slice(0, 2)) * 3600 + Number(padded.slice(2, 4)) * 60 + Number(padded.slice(4, 6))) * 1000
}
export const msToDigits = (ms) => {
  const total = Math.round(ms / 1000)
  return `${pad(Math.floor(total / 3600))}${pad(Math.floor((total % 3600) / 60))}${pad(total % 60)}`.replace(/^0+/, '')
}
export const presetLabel = (ms) => {
  const total = Math.round(ms / 1000)
  const [h, m, s] = [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60]
  return [h ? `${h}h` : '', m ? `${m}m` : '', s ? `${s}s` : ''].filter(Boolean).join(' ') || '0s'
}
/** "5m", "1h30", "90s", "25", "1:30:00", with a name "Tea|4m" -> { name, ms } (null if it can't be read). */
export function readPreset(text) {
  const parts = String(text ?? '').split('|')
  const clean = parts.pop().trim().toLowerCase()
  const name = parts.join('|').trim()
  if (/^\d+$/.test(clean)) return Number(clean) ? { name, ms: Number(clean) * 60_000 } : null
  const colon = /^(\d+):(\d{1,2})(?::(\d{1,2}))?$/.exec(clean)
  let ms = 0
  if (colon) ms = colon[3] !== undefined ? (Number(colon[1]) * 3600 + Number(colon[2]) * 60 + Number(colon[3])) * 1000 : (Number(colon[1]) * 60 + Number(colon[2])) * 1000
  else for (const [, value, unit] of clean.matchAll(/(\d+(?:\.\d+)?)\s*(h|m|s)?/g)) ms += Number(value) * (unit === 'h' ? 3_600_000 : unit === 's' ? 1000 : 60_000)
  return ms > 0 ? { name, ms } : null
}

/* ---------- runs ---------- */

export const STOPPED = { startedAt: null, elapsed: 0 }
export const spent = (run, now) => run.elapsed + (run.startedAt === null ? 0 : now - run.startedAt)
export const pause = (run, now) => ({ ...run, startedAt: null, elapsed: spent(run, now) })
export const resume = (run, now) => ({ ...run, startedAt: now })

/** Focus: work and breaks in turn; minutes, `rounds` until the long break, `auto` goes on by itself. */
export const PLAN = { work: 25, rest: 5, long: 15, rounds: 4, auto: true }
export const phaseLength = (focus, plan) => plan[focus.phase] * 60_000
export function nextPhase(focus, plan) {
  if (focus.phase === 'work') return { ...focus, ...STOPPED, phase: focus.round >= plan.rounds ? 'long' : 'rest' }
  return { ...focus, ...STOPPED, phase: 'work', round: focus.phase === 'long' ? 1 : focus.round + 1 }
}

const empty = () => ({ mode: null, timers: [], watch: { ...STOPPED, laps: [] }, focus: { ...STOPPED, phase: 'work', round: 1, day: '', count: 0 }, alarm: null })

/** What was saved, as a full state; also from when there was one timer or stopwatch per widget. */
export function readState(saved) {
  const base = empty()
  if (!saved || typeof saved !== 'object') return base
  if (Array.isArray(saved.timers)) return { ...base, ...saved, watch: { ...base.watch, ...saved.watch }, focus: { ...base.focus, ...saved.focus } }
  const run = { startedAt: saved.startedAt ?? null, elapsed: saved.elapsed ?? 0 }
  const mode = saved.mode ?? null
  if (run.startedAt === null && !run.elapsed) return { ...base, mode }
  if (mode === 'stopwatch' || !saved.length) return { ...base, mode, watch: { ...run, laps: saved.laps ?? [] } }
  return { ...base, mode, timers: [{ id: 'first', name: '', length: saved.length, repeat: false, rang: false, ...run }] }
}

const dayOf = (now) => new Date(now).toDateString()
/** How many focus rounds were finished today. */
export const roundsToday = (focus, now) => (focus.day === dayOf(now) ? focus.count : 0)

/* Longer ago than this (the browser was closed): shown as over, but nothing rings or goes on by itself. */
const LATE_MS = 10 * 60_000

/** Everything that ended by `now`: { state, rang: [{ key, at, late, name, length, phase }] }; `state` is the same object when nothing did. */
export function settle(state, now, plan = PLAN) {
  const rang = []
  const timers = state.timers.map((timer) => {
    const over = timer.startedAt === null ? -1 : spent(timer, now) - timer.length
    if (over < 0 || timer.rang) return timer
    const at = now - over
    if (!timer.repeat) {
      if (over < LATE_MS) rang.push({ key: timer.id, at, name: timer.name, length: timer.length })
      return { ...timer, rang: true }
    }
    const last = at + Math.floor(over / timer.length) * timer.length
    if (now - last < LATE_MS) rang.push({ key: timer.id, at: last, name: timer.name, length: timer.length })
    return { ...timer, startedAt: last, elapsed: 0 }
  })
  let { focus } = state
  // a phase shorter than the delay may have passed too
  while (focus.startedAt !== null && spent(focus, now) >= phaseLength(focus, plan)) {
    const at = now - (spent(focus, now) - phaseLength(focus, plan))
    const next = nextPhase(focus, plan)
    if (focus.phase === 'work') [next.day, next.count] = [dayOf(at), roundsToday(focus, at) + 1]
    if (now - at < LATE_MS) rang.push({ key: 'focus', at, phase: next.phase, length: phaseLength(next, plan) })
    if (plan.auto && now - at < LATE_MS) next.startedAt = at
    focus = next
  }
  if (focus === state.focus && timers.every((timer, i) => timer === state.timers[i])) return { state, rang }
  return { state: { ...state, timers, focus }, rang }
}

/** When something ends next (ms), null when nothing runs. */
export function nextEnd(state, plan = PLAN) {
  const ends = state.timers.filter((timer) => timer.startedAt !== null && !timer.rang).map((timer) => timer.startedAt + timer.length - timer.elapsed)
  if (state.focus.startedAt !== null) ends.push(state.focus.startedAt + phaseLength(state.focus, plan) - state.focus.elapsed)
  return ends.length ? Math.min(...ends) : null
}

/** Laps: { index, at, split, best: 'fast' | 'slow' | null }. */
export function lapsOf(laps) {
  const splits = laps.map((at, index) => at - (laps[index - 1] ?? 0))
  const [fast, slow] = [Math.min(...splits), Math.max(...splits)]
  return laps.map((at, index) => ({ index, at, split: splits[index], best: laps.length < 2 || fast === slow ? null : splits[index] === fast ? 'fast' : splits[index] === slow ? 'slow' : null }))
}
