/*
 * The to-do widget's tasks, without any UI: reading "Essay fri !high #English",
 * order, groups, repeats, and MasterVault's task lines
 * (`- [ ] Essay [due:: 2026-12-04] [prio:: high] [subject:: English]`), so
 * both lists speak the same language. Tested in tests/tasks.test.mjs.
 *
 * A task: { id, text, done, doneAt?, doing?, due? 'YYYY-MM-DD', time? 'HH:MM',
 *           prio? 'urgent' | 'high' | 'low', subject?, repeat?, day?, note?, link?, steps? }
 */

export const PRIOS = ['urgent', 'high', 'normal', 'low']
export const REPEATS = ['daily', 'weekly', 'monthly', 'yearly']
export const TASK_LIMITS = { tasks: 200, text: 200, note: 2000, steps: 30, subject: 40 }

const pad = (value) => String(value).padStart(2, '0')
export const dayOf = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
export const plusDays = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
/** 'YYYY-MM-DD' as a local date, or null when there is no such day. */
export function dateOf(day) {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day ?? '')
  if (!parts) return null
  const date = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]))
  return dayOf(date) === day ? date : null
}
const daysBetween = (from, to) => Math.round((Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) - Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) / 86_400_000)
const isTime = (time) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time ?? '')

/** Saved tasks (user data, also from imports and older versions) with only what is valid. */
export function readTasks(items) {
  if (!Array.isArray(items)) return []
  return items
    .filter((item) => item && typeof item.text === 'string' && item.id)
    .map((item) => ({
      ...item,
      done: Boolean(item.done),
      due: dateOf(item.due) ? item.due : undefined,
      time: dateOf(item.due) && isTime(item.time) ? item.time : undefined,
      prio: PRIOS.includes(item.prio) && item.prio !== 'normal' ? item.prio : undefined,
      repeat: REPEATS.includes(item.repeat) ? item.repeat : undefined,
      subject: typeof item.subject === 'string' && item.subject.trim() ? item.subject.trim() : undefined,
      steps: Array.isArray(item.steps) ? item.steps.filter((step) => step && typeof step.text === 'string') : [],
    }))
}

/* ---------- reading what was typed ---------- */

const dayWords = new Map()
/* today, tomorrow and the weekdays as the browser itself writes them in a language. */
function wordsOf(locale) {
  if (!dayWords.has(locale)) {
    const long = new Map()
    const short = new Map()
    const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
    for (const days of [0, 1, 2]) {
      const word = relative.format(days, 'day').toLowerCase()
      if (!/[\s\d]/.test(word)) long.set(word, { days })
    }
    for (let weekday = 0; weekday < 7; weekday += 1) {
      const date = new Date(2024, 0, 7 + weekday)
      long.set(date.toLocaleDateString(locale, { weekday: 'long' }).toLowerCase(), { weekday })
      short.set(date.toLocaleDateString(locale, { weekday: 'short' }).toLowerCase().replace(/\.$/, ''), { weekday })
    }
    dayWords.set(locale, { long, short })
  }
  return dayWords.get(locale)
}
/* A weekday is always the next one, never today. */
const dayFrom = (hit, now) => dayOf(plusDays(now, hit.days ?? ((hit.weekday - now.getDay() + 6) % 7) + 1))

function readDate(word, now, locales) {
  if (dateOf(word)) return word
  // 24.12. / 24.12 / 24.12.2026; "1.5" stays a number.
  const parts = /^(\d{1,2})\.(\d{1,2})(\.?)(\d{4})?$/.exec(word)
  if (parts && (parts[3] || (parts[1].length === 2 && parts[2].length === 2))) {
    const [, day, month, , year] = parts
    if (year) return dateOf(`${year}-${pad(month)}-${pad(day)}`) ? `${year}-${pad(month)}-${pad(day)}` : null
    for (let ahead = 0; ahead <= 8; ahead += 1) {
      const next = `${now.getFullYear() + ahead}-${pad(month)}-${pad(day)}`
      if (dateOf(next) && next >= dayOf(now)) return next
    }
    return null
  }
  for (const locale of locales) {
    const hit = wordsOf(locale).long.get(word)
    if (hit) return dayFrom(hit, now)
  }
  return null
}

function readTime(word) {
  const parts = /^(\d{1,2})(?::(\d{2}))?(am|pm)?$/.exec(word)
  if (!parts || (!parts[2] && !parts[3])) return null
  let hours = Number(parts[1])
  if (parts[3]) {
    if (hours < 1 || hours > 12) return null
    hours = (hours % 12) + (parts[3] === 'pm' ? 12 : 0)
  }
  const time = `${pad(hours)}:${parts[2] ?? '00'}`
  return isTime(time) ? time : null
}

/** A typed time of day: "18:00", "1830", "18.30", "6pm", "6:30 PM", "9" → "HH:MM", else null. */
export function readClock(text) {
  const word = text.toLowerCase().replace(/[\s]/g, '').replace(/[.h]/, ':').replace(/^(\d{1,2})(\d{2})(?=\D|$)/, '$1:$2')
  return readTime(/^\d{1,2}:?$/.test(word) ? `${word.replace(':', '')}:00` : word)
}

/**
 * "English essay fri 18:00 !high" → text, due, time, prio, subject, and
 * `marks` [{ key, word }]: which word became what. `ignore` are words the
 * person wants kept as text. The first word may be a subject in use; `#name`
 * works anywhere and makes a new one. Short weekdays only count at the end
 * ("do the dishes" is no Thursday).
 */
export function readTask(input, { subjects = [], now = new Date(), locales = ['en'], prioNames = {}, ignore = [] } = {}) {
  const words = String(input).trim().split(/\s+/).filter(Boolean)
  const found = {}
  const marks = []
  const take = (key, value, word) => {
    if (found[key] !== undefined || value === null || value === undefined || ignore.includes(word)) return false
    found[key] = value
    marks.push({ key, word })
    return true
  }
  const known = (name) => subjects.find((subject) => subject.toLowerCase() === name.toLowerCase())
  const prioOf = (name) => PRIOS.find((prio) => prio === name || prioNames[prio]?.toLowerCase() === name)
  let rest = words.filter((word, index) => {
    const plain = word.toLowerCase().replace(/,$/, '')
    if (plain.length > 1 && plain[0] === '!') return !take('prio', prioOf(plain.slice(1)), word)
    if (/^#(?!\d+$)[\p{L}\p{N}][\p{L}\p{N}_-]*$/u.test(word)) return !take('subject', known(word.slice(1)) ?? word.slice(1, 1 + TASK_LIMITS.subject), word)
    if (index === 0 && words.length > 1 && known(plain.replace(/:$/, ''))) return !take('subject', known(plain.replace(/:$/, '')), word)
    return !(take('time', readTime(plain), word) || take('due', readDate(plain, now, locales), word))
  })
  const last = rest.at(-1)
  if (rest.length > 1 && !found.due) {
    const name = last.toLowerCase().replace(/\.$/, '')
    const hit = locales.map((locale) => wordsOf(locale).short.get(name)).find(Boolean)
    if (hit && take('due', dayFrom(hit, now), last)) rest = rest.slice(0, -1)
  }
  // Only marks and no words: it's the text after all.
  if (!rest.length) return { text: words.join(' ').slice(0, TASK_LIMITS.text), marks: [] }
  if (found.time && !found.due) found.due = dayOf(plusDays(now, found.time > `${pad(now.getHours())}:${pad(now.getMinutes())}` ? 0 : 1))
  if (found.prio === 'normal') delete found.prio
  return { ...found, text: rest.join(' ').slice(0, TASK_LIMITS.text), marks }
}

/* ---------- order and groups ---------- */

export const prioOf = (task) => task.prio ?? 'normal'
/** Due first (undated last), then importance; what's equal keeps its own order. */
export const sortTasks = (tasks) =>
  [...tasks].sort(
    (a, b) =>
      (a.due ?? '9999').localeCompare(b.due ?? '9999') || (a.time ?? '99').localeCompare(b.time ?? '99') || PRIOS.indexOf(prioOf(a)) - PRIOS.indexOf(prioOf(b)),
  )

export function whenOf(task, now = new Date()) {
  const due = dateOf(task.due)
  if (!due) return 'none'
  const days = daysBetween(now, due)
  if (days < 0 || (days === 0 && task.time && task.time < `${pad(now.getHours())}:${pad(now.getMinutes())}`)) return 'overdue'
  return days === 0 ? 'today' : days === 1 ? 'tomorrow' : days < 7 ? 'week' : 'later'
}

/** [{ id, tasks }] in the order they are shown; `by`: when | subject | prio. Empty groups are left out. */
export function groupTasks(tasks, by, now = new Date()) {
  const keyOf = by === 'subject' ? (task) => task.subject ?? '' : by === 'prio' ? prioOf : (task) => whenOf(task, now)
  const groups = new Map()
  for (const task of sortTasks(tasks)) {
    const key = keyOf(task)
    groups.set(key, [...(groups.get(key) ?? []), task])
  }
  const order = by === 'prio' ? PRIOS : by === 'when' ? ['overdue', 'today', 'tomorrow', 'week', 'later', 'none'] : [...groups.keys()].sort((a, b) => (a === '') - (b === '') || a.localeCompare(b))
  return order.filter((id) => groups.has(id)).map((id) => ({ id, tasks: groups.get(id) }))
}

/** "yesterday", "tomorrow", "Friday", "Jan 4", in the given language. */
export function dueText(task, locale, now = new Date()) {
  const due = dateOf(task.due)
  if (!due) return ''
  const days = daysBetween(now, due)
  if (days < 2 && days > -7) return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(days, 'day')
  if (days > 0 && days < 7) return due.toLocaleDateString(locale, { weekday: 'long' })
  return due.toLocaleDateString(locale, { day: 'numeric', month: 'short', ...(due.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) })
}

/** Tasks with a date as calendar entries (the shape lib/dashCalendar.js events have, plus `task`). */
export const taskEvents = (tasks) =>
  tasks
    .filter((task) => task.due)
    .map((task) => {
      const start = task.time ? new Date(`${task.due}T${task.time}`) : null
      return {
        id: `task:${task.id}`,
        task,
        title: task.text,
        allDay: !start,
        start: start ?? task.due,
        end: start ? new Date(start.getTime() + 30 * 60_000) : dayOf(plusDays(dateOf(task.due), 1)),
      }
    })

/* ---------- ticking ---------- */

/* The next time after today; `day` keeps "the 31st" through shorter months. */
function nextDue(task, now) {
  const start = dateOf(task.due) ?? now
  const day = task.day ?? start.getDate()
  const at = (count) => {
    if (task.repeat === 'daily') return plusDays(start, count)
    if (task.repeat === 'weekly') return plusDays(start, count * 7)
    const month = start.getMonth() + (task.repeat === 'yearly' ? count * 12 : count)
    const length = new Date(start.getFullYear(), month + 1, 0).getDate()
    return new Date(start.getFullYear(), month, Math.min(day, length))
  }
  // Long overdue: straight to the first one still ahead.
  const gap = Math.max(0, daysBetween(start, now))
  let count = Math.max(1, Math.floor(gap / { daily: 1, weekly: 7, monthly: 31, yearly: 366 }[task.repeat]))
  while (dayOf(at(count)) <= dayOf(now)) count += 1
  return { due: dayOf(at(count)), day }
}

/** What changes when a task is ticked or unticked. A repeating one moves on to its next time. */
export function tickTask(task, done, now = new Date()) {
  if (!done) return { done: false, doneAt: undefined }
  if (task.repeat) return { ...nextDue(task, now), done: false, doing: undefined, doneAt: dayOf(now), steps: task.steps?.map((step) => ({ ...step, done: false })) }
  return { done: true, doing: undefined, doneAt: dayOf(now) }
}

/* ---------- MasterVault ---------- */

const FIELD = /[[(](due|prio|subject)::\s*([^\])]*)[\])]/gi

/** The text of a vault task line → a task (its links, bold marks and written-on date taken out). */
export function readVaultTask(line) {
  const fields = {}
  const text = String(line)
    .replace(FIELD, (_, key, value) => {
      fields[key.toLowerCase()] = value.trim()
      return ''
    })
    .replace(/!?\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|`/g, '')
    .replace(/^\d{2}\.\d{2}\.\d{4}\s*[-–]\s*/, '')
    .replace(/\s+/g, ' ')
    .trim()
  const [due, time] = (fields.due ?? '').split(/[T ]/)
  const prio = fields.prio?.toLowerCase()
  const subject = fields.subject || undefined
  return {
    text: subject && text.toLowerCase().startsWith(`${subject.toLowerCase()}: `) ? text.slice(subject.length + 2) : text,
    due: dateOf(due) ? due : undefined,
    time: dateOf(due) && isTime(time) ? time : undefined,
    prio: PRIOS.includes(prio) && prio !== 'normal' ? prio : undefined,
    subject,
  }
}
