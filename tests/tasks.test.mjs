import { test } from 'node:test'
import assert from 'node:assert/strict'

import { fromWall, toWall } from '../src/lib/fdcTime.js'
import { dueText, groupTasks, readClock, readTask, readTasks, readVaultTask, sortTasks, taskEvents, tickTask, whenOf } from '../src/lib/tasks.js'

const now = new Date(2026, 11, 22, 17, 30) // a Tuesday
const read = (text, options = {}) => {
  const { marks, ...task } = readTask(text, { now, ...options })
  return task
}

test('quick add reads date, time, importance and subject', () => {
  assert.deepEqual(read('English essay fri 18:00 !high', { subjects: ['English'] }), { subject: 'English', time: '18:00', prio: 'high', due: '2026-12-25', text: 'essay' })
  assert.deepEqual(read('Müll rausbringen übermorgen', { locales: ['en', 'de'] }), { due: '2026-12-24', text: 'Müll rausbringen' })
  assert.deepEqual(read('Aufsatz fr !hoch', { locales: ['en', 'de'], prioNames: { high: 'Hoch' } }), { prio: 'high', due: '2026-12-25', text: 'Aufsatz' })
  assert.deepEqual(read('Presents 24.12.'), { due: '2026-12-24', text: 'Presents' })
  assert.deepEqual(read('Taxes 01.03'), { due: '2027-03-01', text: 'Taxes' })
  assert.deepEqual(read('Leap 29.02.'), { due: '2028-02-29', text: 'Leap' })
  assert.deepEqual(read('Call mum 6pm #Family'), { time: '18:00', subject: 'Family', due: '2026-12-22', text: 'Call mum' })
  assert.equal(read('Call 9:00').due, '2026-12-23', 'already past today')
  assert.equal(read('Meet tuesday').due, '2026-12-29', 'a weekday is never today')
})

test('quick add leaves ordinary words alone', () => {
  for (const text of ['do the dishes', 'buy 1.5 l milk', 'fix #42', 'wow!', 'read 31.02.', 'tomorrow', 'sat', 'version 25:99']) assert.deepEqual(read(text, { locales: ['en', 'de'] }), { text })
  assert.deepEqual(read('look at the sun', { ignore: ['sun'] }), { text: 'look at the sun' })
})

test('order and groups', () => {
  const tasks = [{ id: 1 }, { id: 2, prio: 'low', due: '2026-12-22' }, { id: 3, prio: 'urgent' }, { id: 4, due: '2026-12-22' }, { id: 5, due: '2026-12-20', subject: 'B' }, { id: 6, subject: 'A' }]
  assert.deepEqual(sortTasks(tasks).map((task) => task.id), [5, 4, 2, 3, 1, 6])
  assert.deepEqual(groupTasks(tasks, 'when', now).map((group) => [group.id, group.tasks.length]), [['overdue', 1], ['today', 2], ['none', 3]])
  assert.deepEqual(groupTasks(tasks, 'subject', now).map((group) => group.id), ['A', 'B', ''])
  assert.deepEqual(groupTasks(tasks, 'prio', now).map((group) => group.id), ['urgent', 'normal', 'low'])
  assert.equal(whenOf({ due: '2026-12-22', time: '09:00' }, now), 'overdue')
  assert.equal(whenOf({ due: '2026-12-28' }, now), 'week')
  assert.equal(whenOf({ due: '2026-12-29' }, now), 'later')
})

test('tasks as calendar entries', () => {
  const events = taskEvents([{ id: 'a', text: 'All day', due: '2026-12-31' }, { id: 'b', text: 'Timed', due: '2026-12-24', time: '18:00' }, { id: 'c', text: 'No date' }])
  assert.deepEqual(events.map(({ id, allDay, start, end }) => [id, allDay, allDay ? start : new Date(start).getHours(), allDay ? end : new Date(end) - new Date(start)]), [['task:a', true, '2026-12-31', '2027-01-01'], ['task:b', false, 18, 1_800_000]])
})

test('due dates in words', () => {
  assert.deepEqual(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-25', '2027-01-04'].map((due) => dueText({ due }, 'en', now)), ['yesterday', 'today', 'tomorrow', 'Friday', 'Jan 4, 2027'])
})

test('ticking: repeating tasks move on, others are done', () => {
  assert.deepEqual(tickTask({ due: '2026-12-22' }, true, now), { done: true, doing: undefined, doneAt: '2026-12-22' })
  const next = (task) => tickTask(task, true, now)
  assert.equal(next({ due: '2026-12-22', repeat: 'daily' }).due, '2026-12-23')
  assert.equal(next({ due: '2026-12-24', repeat: 'weekly' }).due, '2026-12-31', 'done early')
  assert.equal(next({ due: '2026-11-03', repeat: 'weekly' }).due, '2026-12-29', 'long overdue')
  assert.equal(next({ due: '2016-02-29', repeat: 'yearly', day: 29 }).due, '2027-02-28')
  const january = new Date(2027, 0, 31)
  const short = tickTask({ due: '2027-01-31', repeat: 'monthly' }, true, january)
  assert.deepEqual([short.due, short.day], ['2027-02-28', 31])
  assert.equal(tickTask({ ...short, repeat: 'monthly' }, true, new Date(2027, 1, 28)).due, '2027-03-31')
})

test('saved tasks: broken values are dropped, the text stays', () => {
  const [task] = readTasks([{ id: 'a', text: 'x', due: '2026-02-31', time: '10:00', prio: 'huge', repeat: 'hourly', steps: 'no' }, null, { text: 5 }])
  assert.deepEqual(JSON.parse(JSON.stringify(task)), { id: 'a', text: 'x', done: false, steps: [] })
  assert.deepEqual(readTasks(undefined), [])
})

test('vault task lines', () => {
  const clean = (line) => JSON.parse(JSON.stringify(readVaultTask(line)))
  assert.deepEqual(clean('[22.12.2026](Daily/22.12.2026.md) - [English](School/E.md): Essay [due:: 2026-12-25] [prio:: high] [subject:: English]'), { text: 'Essay', due: '2026-12-25', prio: 'high', subject: 'English' })
  assert.deepEqual(clean('**Read** [[Notes/Some note|the note]] `now`'), { text: 'Read the note now' })
})

test('typed times of day', () => {
  for (const [text, time] of [['18:00', '18:00'], ['1830', '18:30'], ['930', '09:30'], ['18.30', '18:30'], ['6pm', '18:00'], ['6:30 PM', '18:30'], ['9', '09:00'], ['12am', '00:00'], ['25:00', null], ['soon', null], ['', null]]) assert.equal(readClock(text), time, text)
})

test('calendar dates in another time zone and back', () => {
  const moment = new Date('2026-12-31T23:30:00Z')
  const tokyo = toWall(moment, 'Asia/Tokyo')
  assert.deepEqual([tokyo.getFullYear(), tokyo.getMonth(), tokyo.getDate(), tokyo.getHours(), tokyo.getMinutes()], [2027, 0, 1, 8, 30])
  assert.equal(fromWall(tokyo, 'Asia/Tokyo').getTime(), moment.getTime())
  assert.equal(toWall(moment, undefined), moment)
})
