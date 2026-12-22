import assert from 'node:assert/strict'
import test from 'node:test'

import { PLAN, STOPPED, clock, digitsToMs, lapsOf, nextEnd, pause, readPreset, readState, resume, roundsToday, settle, spent, stopwatchText } from '../src/lib/timers.js'

const MIN = 60_000
const NOW = new Date(2026, 5, 1, 12).getTime()
const timer = (patch) => ({ id: 'a', name: '', length: 5 * MIN, repeat: false, rang: false, ...STOPPED, startedAt: NOW, ...patch })
const withTimer = (patch) => ({ ...readState(null), timers: [timer(patch)] })

test('reading and writing times', () => {
  assert.equal(clock(3_723_000), '1:02:03')
  assert.equal(stopwatchText(59_999), '00:59.99')
  assert.equal(digitsToMs('130'), 90_000)
  assert.deepEqual(readPreset('1h30'), { name: '', ms: 90 * MIN })
  assert.deepEqual(readPreset('Tea|4m'), { name: 'Tea', ms: 4 * MIN })
  assert.equal(readPreset('1:30:00').ms, 90 * MIN)
  assert.equal(readPreset('nothing'), null)
  assert.equal(readPreset('0'), null)
})

test('a paused run keeps its time', () => {
  const run = resume(pause({ startedAt: NOW, elapsed: 0 }, NOW + 1000), NOW + 9000)
  assert.equal(spent(run, NOW + 10_000), 2000)
})

test('a timer rings once, at its end', () => {
  const state = withTimer()
  assert.equal(settle(state, NOW + 5 * MIN - 1).state, state)
  const over = settle(state, NOW + 5 * MIN + 20)
  assert.deepEqual(over.rang.map((event) => event.at), [NOW + 5 * MIN])
  assert.equal(settle(over.state, NOW + 6 * MIN).rang.length, 0)
  assert.equal(nextEnd(over.state), null)
  // the browser was closed for hours: over, but silent
  const late = settle(state, NOW + 300 * MIN)
  assert.equal(late.rang.length, 0)
  assert.equal(late.state.timers[0].rang, true)
})

test('a repeating timer keeps its beat', () => {
  const { state, rang } = settle(withTimer({ repeat: true }), NOW + 11 * MIN)
  assert.deepEqual(rang.map((event) => event.at), [NOW + 10 * MIN])
  assert.equal(nextEnd(state), NOW + 15 * MIN)
})

test('focus: work and breaks in turn, a long break after the last round', () => {
  const plan = { ...PLAN, rounds: 2 }
  let state = readState(null)
  state = { ...state, focus: { ...state.focus, startedAt: NOW } }
  const phases = []
  for (let i = 0; i < 5; i += 1) {
    const step = settle(state, nextEnd(state, plan) + 5, plan)
    state = step.state
    phases.push(`${state.focus.phase}${state.focus.round}`)
  }
  assert.deepEqual(phases, ['rest1', 'work2', 'long2', 'work1', 'rest1'])
  assert.equal(roundsToday(state.focus, NOW + 60 * MIN), 3)
  // not by itself: the break waits
  const waiting = settle({ ...readState(null), focus: { ...readState(null).focus, startedAt: NOW } }, NOW + 25 * MIN, { ...PLAN, auto: false })
  assert.deepEqual([waiting.state.focus.phase, waiting.state.focus.startedAt, waiting.rang.length], ['rest', null, 1])
  // closed overnight: it doesn't run through the night
  const night = settle({ ...readState(null), focus: { ...readState(null).focus, startedAt: NOW } }, NOW + 600 * MIN)
  assert.deepEqual([night.state.focus.phase, night.state.focus.startedAt, night.rang.length], ['rest', null, 0])
})

test('what was saved before there were several timers', () => {
  assert.equal(readState({ startedAt: NOW, elapsed: 0, length: MIN, laps: [] }).timers[0].length, MIN)
  assert.deepEqual(readState({ mode: 'stopwatch', startedAt: null, elapsed: 900, length: null, laps: [400] }).watch, { startedAt: null, elapsed: 900, laps: [400] })
  assert.equal(readState({ mode: 'timer', startedAt: null, elapsed: 0 }).timers.length, 0)
  assert.equal(readState('x').timers.length, 0)
})

test('laps', () => {
  assert.deepEqual(lapsOf([1000, 1500, 3500]).map((lap) => [lap.split, lap.best]), [[1000, null], [500, 'fast'], [2000, 'slow']])
  assert.equal(lapsOf([1000])[0].best, null)
})
