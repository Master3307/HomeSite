import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { createId, updateWidgetOptions } from '../../lib/dashSettings.js'
import { fromWall, toWall, wallTime } from '../../lib/fdcTime.js'
import { alarmOf, askForNotifications, notificationState, SOUNDS, tryOut, unlockSound, useTimers } from '../../lib/timerAlarm.js'
import { STOPPED, clock, digitsToMs, lapsOf, msToDigits, nextPhase, pause, phaseLength, presetLabel, readPreset, resume, roundsToday, spent, stopwatchText } from '../../lib/timers.js'
import { CopyButton, Facts, Icon, Section } from './detailParts.jsx'
import { Num, TimeField, useNow } from './kit.jsx'
import '../../styles/timer.css'

/*
 * Timers (several at once, set like in a clock app), a stopwatch with laps and
 * focus rounds with breaks. `detail`: the same with room for names, repeating,
 * the laps as a table and what happens at the end. The time itself is kept in
 * lib/timerAlarm.js, which also rings.
 */

const DEFAULT_PRESETS = ['1m', '5m', '10m', '15m', '25m', '1h']
const MAX_TIMERS = 20

const Button = ({ icon, children, label, quiet = false, ...rest }) => (
  <button type="button" className={`dash-button dash-button--small${quiet ? ' dash-button--quiet' : ''}`} title={label} aria-label={children ? undefined : label} {...rest}>
    {icon && <Icon name={icon} />}
    {children}
  </button>
)

/* A countdown ring around the time. */
function Ring({ progress, done = false, tone = '', children }) {
  const r = 46
  const length = 2 * Math.PI * r
  return (
    <div className={`dash-timer-ring${done ? ' is-done' : ''}${tone ? ` is-${tone}` : ''}`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle r={r} cx="50" cy="50" className="dash-timer-ring__track" />
        <circle r={r} cx="50" cy="50" className="dash-timer-ring__fill" strokeDasharray={length} strokeDashoffset={length * (1 - Math.max(0, Math.min(1, progress)))} />
      </svg>
      <div className="dash-timer-ring__inner">{children}</div>
    </div>
  )
}

/* ---------- timers ---------- */

function useClockTime() {
  const { i18n } = useTranslation('dash')
  return (ms) => wallTime(toWall(new Date(ms)), i18n.language)
}

/** Setting one: the digits fill from the right as you type, presets start at once. */
function SetTimer({ widget, onStart, onCancel, detail }) {
  const { t } = useTranslation('dash')
  const { minutes = 25 } = widget.options
  const presets = Array.isArray(widget.options.presets) && widget.options.presets.length ? widget.options.presets : DEFAULT_PRESETS
  const [digits, setDigits] = useState(() => msToDigits(Math.max(1, Math.min(24 * 60, Number(minutes) || 25)) * 60_000))
  const [fresh, setFresh] = useState(true)
  const [name, setName] = useState('')
  const [repeat, setRepeat] = useState(false)
  const [until, setUntil] = useState('')
  // the first digit replaces the length that's suggested
  const typed = (digit) => {
    setDigits((current) => ((fresh ? '' : current) + digit).replace(/^0+/, '').slice(-6))
    setFresh(false)
  }
  const erase = () => {
    setDigits((current) => current.slice(0, -1))
    setFresh(false)
  }
  const value = digits.padStart(6, '0')
  const ms = digitsToMs(digits)
  const start = (length, called = name) => onStart({ length, name: called.trim(), repeat })
  const startUntil = () => {
    const [h, m] = until.split(':').map(Number)
    const wall = toWall(new Date())
    const target = new Date(wall)
    target.setHours(h, m, 0, 0)
    if (target <= wall) target.setDate(target.getDate() + 1)
    onStart({ length: Math.max(1000, fromWall(target) - Date.now()), name: name.trim(), repeat: false })
  }
  const known = presets.some((preset) => readPreset(preset)?.ms === ms && readPreset(preset).name === name.trim())
  return (
    <div
      className="dash-timer-set"
      tabIndex={0}
      role="group"
      aria-label={t('widgets.timer.setLabel')}
      onKeyDown={(event) => {
        if (event.target.closest('input') || event.ctrlKey || event.metaKey || event.altKey) return
        if (/^[0-9]$/.test(event.key)) typed(event.key)
        else if (event.key === 'Backspace') erase()
        else if (event.key === 'Enter' && ms && !event.target.closest('button')) start(ms)
        else return
        event.preventDefault()
      }}
    >
      <p className={`dash-timer-set__display${digits ? ' has-value' : ''}`} aria-live="polite">
        {[
          [value.slice(0, 2), 'h'],
          [value.slice(2, 4), 'm'],
          [value.slice(4, 6), 's'],
        ].map(([part, unit], index) => (
          <span key={unit} className={digits.length > (2 - index) * 2 ? 'is-set' : ''}>
            {part}
            <small>{unit}</small>
          </span>
        ))}
      </p>
      <div className="dash-timer-set__keys">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0'].map((key) => (
          <button key={key} type="button" onClick={() => typed(key)}>
            {key}
          </button>
        ))}
        <button type="button" onClick={erase} aria-label={t('widgets.timer.backspace')}>
          <Icon name="backspace" />
        </button>
      </div>
      {detail && (
        <div className="dash-timer-set__more">
          <label>
            <span>{t('widgets.timer.nameLabel')}</span>
            <input type="text" value={name} maxLength={60} placeholder={t('widgets.timer.namePlaceholder')} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && ms && start(ms)} />
          </label>
          <label className="dash-check">
            <input type="checkbox" checked={repeat} onChange={(event) => setRepeat(event.target.checked)} />
            <span>{t('widgets.timer.repeat')}</span>
          </label>
        </div>
      )}
      <div className="dash-timer-set__presets">
        {presets.map((preset) => {
          const read = readPreset(preset)
          if (!read) return null
          const label = [read.name, presetLabel(read.ms)].filter(Boolean).join(' · ')
          return (
            <span key={preset} className="dash-timer-preset">
              <button type="button" className="dash-chip-button" onClick={() => start(read.ms, read.name || name)} title={t('widgets.timer.startPreset', { time: label })}>
                {label}
              </button>
              <button type="button" className="dash-timer-preset__remove" onClick={() => updateWidgetOptions(widget.id, { presets: presets.filter((entry) => entry !== preset) })} aria-label={t('widgets.timer.removePreset', { time: label })} title={t('widgets.timer.removePreset', { time: label })}>
                <Icon name="close" />
              </button>
            </span>
          )
        })}
        {ms > 0 && !known && presets.length < 12 && (
          <button type="button" className="dash-chip-button dash-chip-button--add" onClick={() => updateWidgetOptions(widget.id, { presets: [...presets, `${name.trim() ? `${name.trim().replaceAll('|', ' ')}|` : ''}${presetLabel(ms).replace(/ /g, '')}`] })} title={t('widgets.timer.savePreset')}>
            <Icon name="add" />
            {[name.trim(), presetLabel(ms)].filter(Boolean).join(' · ')}
          </button>
        )}
      </div>
      <div className="dash-row dash-timer-run__buttons">
        {onCancel && (
          <button type="button" className="dash-button dash-button--quiet" onClick={onCancel}>
            {t('widgets.timer.cancel')}
          </button>
        )}
        <button type="button" className="dash-button dash-timer-set__go" disabled={!ms} onClick={() => start(ms)}>
          <Icon name="play_arrow" />
          {t('widgets.timer.start')}
        </button>
      </div>
      {detail && (
        <div className="dash-row dash-timer-set__until">
          <label>
            <span>{t('widgets.timer.untilLabel')}</span>
            <TimeField value={until} onChange={setUntil} />
          </label>
          <Button quiet icon="play_arrow" disabled={!until} onClick={startUntil}>
            {t('widgets.timer.start')}
          </Button>
        </div>
      )}
    </div>
  )
}

/** One running timer: big in its ring, or a row of a list. */
function RunningTimer({ timer, change, row = false, onAdd }) {
  const { t } = useTranslation('dash')
  const at = useClockTime()
  const running = timer.startedAt !== null
  const left = timer.length - spent(timer, Date.now())
  const done = timer.rang || left <= 0
  const edit = (work) => change((state) => ({ ...state, timers: state.timers.flatMap((entry) => (entry.id === timer.id ? [work(entry)].filter(Boolean) : [entry])) }))
  const time = (
    <>
      {done && '−'}
      <Num>{clock(done ? -left : Math.ceil(left / 1000) * 1000)}</Num>
    </>
  )
  const what = done ? t('widgets.timer.up') : timer.repeat ? t('widgets.timer.repeats', { time: presetLabel(timer.length) }) : running && row ? t('widgets.timer.endsAt', { time: at(Date.now() + left) }) : presetLabel(timer.length)
  const buttons = (
    <div className="dash-row dash-timer-run__buttons">
      {done ? (
        <>
          <Button icon="stop" onClick={() => edit(() => null)}>
            {t('widgets.timer.stop')}
          </Button>
          <Button quiet label={t('widgets.timer.addMinute')} onClick={() => edit((entry) => ({ ...entry, length: 60_000, elapsed: 0, startedAt: Date.now(), rang: false }))}>
            +1:00
          </Button>
        </>
      ) : (
        <>
          <Button icon={running ? 'pause' : 'play_arrow'} label={row ? t(`widgets.timer.${running ? 'pause' : 'resume'}`) : undefined} onClick={() => (unlockSound(), edit((entry) => (running ? pause(entry, Date.now()) : resume(entry, Date.now()))))}>
            {row ? null : t(`widgets.timer.${running ? 'pause' : 'resume'}`)}
          </Button>
          <Button quiet label={t('widgets.timer.addMinute')} onClick={() => edit((entry) => ({ ...entry, length: entry.length + 60_000 }))}>
            +1:00
          </Button>
        </>
      )}
      {!done && <Button quiet icon={row ? 'close' : 'restart_alt'} label={t(row ? 'widgets.timer.remove' : 'widgets.timer.reset')} onClick={() => edit(() => null)} />}
      {onAdd && <Button quiet icon="add" label={t('widgets.timer.add')} onClick={onAdd} />}
    </div>
  )
  if (row) {
    return (
      <li className={`dash-timer-row${done ? ' is-done' : ''}${running ? '' : ' is-paused'}`}>
        <div className="dash-timer-row__text">
          <strong>{time}</strong>
          <span>{[timer.name, what].filter(Boolean).join(' · ')}</span>
        </div>
        {buttons}
        <span className="dash-timer-row__bar" style={{ '--at': `${done ? 100 : (1 - left / timer.length) * 100}%` }} />
      </li>
    )
  }
  return (
    <div className={`dash-timer-run${done ? ' is-done' : ''}`}>
      <Ring progress={done ? 1 : 1 - left / timer.length} done={done}>
        <p className="dash-timer-run__time">{time}</p>
        <small>{timer.name || what}</small>
      </Ring>
      {buttons}
    </div>
  )
}

function Timers({ widget, state, change, detail }) {
  const { t } = useTranslation('dash')
  const [adding, setAdding] = useState(false)
  const { timers } = state
  useNow(timers.some((timer) => timer.startedAt !== null) ? 200 : 60_000)
  const start = ({ length, name, repeat }) => {
    unlockSound()
    // asked for when it's needed, and by the click it needs
    if (widget.options.notify !== false && notificationState() === 'default') askForNotifications()
    change((current) => ({ ...current, timers: [...current.timers, { id: createId('timer'), name, length, repeat, rang: false, ...STOPPED, startedAt: Date.now() }].slice(-MAX_TIMERS) }))
    setAdding(false)
  }
  const list = (
    <ul className="dash-timer-list">
      {timers.map((timer) => (
        <RunningTimer key={timer.id} timer={timer} change={change} row />
      ))}
    </ul>
  )
  if (detail) {
    return (
      <div className="dash-timer-cols">
        <SetTimer widget={widget} onStart={start} detail />
        <div>
          <Section title={t('widgets.timer.running')}>{timers.length === 1 ? <RunningTimer timer={timers[0]} change={change} /> : timers.length ? list : <p className="dash-muted">{t('widgets.timer.nothing')}</p>}</Section>
          <AlarmSettings widget={widget} />
        </div>
      </div>
    )
  }
  if (!timers.length || adding) return <SetTimer widget={widget} onStart={start} onCancel={timers.length ? () => setAdding(false) : null} />
  if (timers.length === 1) return <RunningTimer timer={timers[0]} change={change} onAdd={() => setAdding(true)} />
  return (
    <>
      {list}
      <Button quiet icon="add" onClick={() => setAdding(true)}>
        {t('widgets.timer.add')}
      </Button>
    </>
  )
}

/** Sound, volume and notifications: the widget's settings, here because this is where they're heard. */
function AlarmSettings({ widget }) {
  const { t } = useTranslation('dash')
  const alarm = alarmOf(widget.options)
  const permission = notificationState()
  const set = (patch) => {
    updateWidgetOptions(widget.id, patch)
    if (!('notify' in patch)) tryOut({ ...alarm, sound: patch.alarm ?? alarm.sound, volume: patch.volume ?? alarm.volume })
  }
  const [volume, setVolume] = useState(alarm.volume)
  useEffect(() => setVolume(alarm.volume), [alarm.volume])
  const save = () => volume !== alarm.volume && set({ volume })
  return (
    <Section title={t('widgets.timer.alarm')} className="dash-timer-alarm">
      <div className="dash-timer-alarm__sound">
        <label>
          <span>{t('fields.alarm')}</span>
          <select value={alarm.sound} onChange={(event) => set({ alarm: event.target.value })}>
            {SOUNDS.map((sound) => (
              <option key={sound} value={sound}>
                {t(`fields.choices.${sound}`)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>{t('fields.ringFor')}</span>
          <select value={alarm.ringFor} disabled={alarm.sound === 'off'} onChange={(event) => updateWidgetOptions(widget.id, { ringFor: event.target.value })}>
            {['once', 'normal', 'stop'].map((choice) => (
              <option key={choice} value={choice}>
                {t(`fields.choices.${choice}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="dash-timer-alarm__volume">
          <span>{t('fields.volume')}</span>
          <input type="range" className="dash-range" min="0" max="100" step="5" value={volume} disabled={alarm.sound === 'off'} style={{ '--at': `${volume}%` }} onChange={(event) => setVolume(Number(event.target.value))} onPointerUp={save} onKeyUp={save} onBlur={save} />
        </label>
      </div>
      <label className="dash-check">
        <input
          type="checkbox"
          checked={alarm.notify && permission === 'granted'}
          disabled={permission === 'denied' || permission === 'unsupported'}
          onChange={async (event) => {
            const wanted = event.target.checked
            set({ notify: wanted })
            if (wanted) askForNotifications()
          }}
        />
        <span>
          {t('fields.notify')}
          <small>{t(`widgets.timer.${permission === 'denied' ? 'blocked' : permission === 'unsupported' ? 'unsupported' : 'allowed'}`)}</small>
        </span>
      </label>
      <p className="dash-muted">{t('widgets.timer.needsOpen')}</p>
    </Section>
  )
}

/* ---------- stopwatch ---------- */

function Stopwatch({ state, change, detail }) {
  const { t } = useTranslation('dash')
  const { watch } = state
  const running = watch.startedAt !== null
  useNow(running ? 50 : 60_000)
  const elapsed = spent(watch, Date.now())
  const set = (work) => change((current) => ({ ...current, watch: work(current.watch) }))
  const toggle = () => set((run) => (run.startedAt === null ? resume(run, Date.now()) : pause(run, Date.now())))
  const lap = () => set((run) => ({ ...run, laps: [...run.laps, spent(run, Date.now())].slice(-999) }))
  const laps = lapsOf(watch.laps)
  // the keys work anywhere in the details
  const keys = useRef(null)
  useEffect(() => {
    keys.current = (event) => {
      if (event.target.closest?.('button, input, select, textarea') || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.key === ' ') toggle()
      else if (event.key.toLowerCase() === 'l' && running) lap()
      else return
      event.preventDefault()
    }
  })
  useEffect(() => {
    if (!detail) return undefined
    const listen = (event) => keys.current(event)
    document.addEventListener('keydown', listen)
    return () => document.removeEventListener('keydown', listen)
  }, [detail])
  const list = laps.length > 0 && (
    <ol className="dash-stopwatch__laps" reversed>
      {laps.toReversed().map((entry) => (
        <li key={entry.index} className={entry.best ? `is-${entry.best}` : ''}>
          <span>{t('widgets.timer.lapN', { n: entry.index + 1 })}</span>
          <span>{stopwatchText(entry.split)}</span>
          <span>{stopwatchText(entry.at)}</span>
        </li>
      ))}
    </ol>
  )
  const watchFace = (
    <div className="dash-stopwatch">
      <p className="dash-stopwatch__time">{stopwatchText(elapsed)}</p>
      <div className="dash-row dash-timer-run__buttons">
        <Button icon={running ? 'pause' : 'play_arrow'} onClick={toggle}>
          {t(`widgets.timer.${running ? 'pause' : elapsed ? 'resume' : 'start'}`)}
        </Button>
        {running ? (
          <Button quiet icon="flag" onClick={lap}>
            {t('widgets.timer.lap')}
          </Button>
        ) : (
          <Button quiet icon="restart_alt" disabled={!elapsed} onClick={() => set(() => ({ ...STOPPED, laps: [] }))}>
            {t('widgets.timer.reset')}
          </Button>
        )}
      </div>
      {!detail && list}
    </div>
  )
  if (!detail) return watchFace
  const best = (kind) => laps.find((entry) => entry.best === kind)
  return (
    <div className="dash-timer-cols">
      {watchFace}
      <Section
        title={t('widgets.timer.laps')}
        end={laps.length > 0 && <CopyButton text={[[t('widgets.timer.laps'), t('widgets.timer.lapTime'), t('widgets.timer.total')], ...laps.map((entry) => [entry.index + 1, stopwatchText(entry.split), stopwatchText(entry.at)])].map((row) => row.join('\t')).join('\n')}>{t('widgets.timer.copyLaps')}</CopyButton>}
      >
        {laps.length ? (
          <>
            {laps.length > 1 && (
              <Facts
                items={[
                  ['timer', t('widgets.timer.average'), stopwatchText(laps.at(-1).at / laps.length)],
                  best('fast') && ['bolt', t('widgets.timer.fastest'), stopwatchText(best('fast').split)],
                  best('slow') && ['hourglass_top', t('widgets.timer.slowest'), stopwatchText(best('slow').split)],
                ]}
              />
            )}
            {list}
          </>
        ) : (
          <p className="dash-muted">{t('widgets.timer.noLaps')}</p>
        )}
      </Section>
    </div>
  )
}

/* ---------- focus ---------- */

function Focus({ widget, state, change, detail }) {
  const { t } = useTranslation('dash')
  const { focus } = state
  const { plan } = alarmOf(widget.options)
  const running = focus.startedAt !== null
  useNow(running ? 200 : 60_000)
  const length = phaseLength(focus, plan)
  const passed = spent(focus, Date.now())
  const today = roundsToday(focus, Date.now())
  const set = (work) => change((current) => ({ ...current, focus: work(current.focus) }))
  const toggle = () => {
    unlockSound()
    if (!running && widget.options.notify !== false && notificationState() === 'default') askForNotifications()
    set((run) => (run.startedAt === null ? resume(run, Date.now()) : pause(run, Date.now())))
  }
  const face = (
    <div className="dash-timer-run">
      <Ring progress={passed / length} tone={focus.phase === 'work' ? '' : 'rest'}>
        <p className="dash-timer-run__time">
          <Num>{clock(Math.ceil(Math.max(0, length - passed) / 1000) * 1000)}</Num>
        </p>
        <small>{t(`widgets.timer.phase.${focus.phase}`)}</small>
      </Ring>
      <span className="dash-timer-rounds" role="img" aria-label={t('widgets.timer.round', { n: focus.round, total: plan.rounds })} title={t('widgets.timer.round', { n: focus.round, total: plan.rounds })}>
        {Array.from({ length: plan.rounds }, (_, i) => (
          <i key={i} className={i < focus.round - 1 || (i === focus.round - 1 && focus.phase !== 'work') ? 'is-done' : i === focus.round - 1 ? 'is-now' : ''} />
        ))}
      </span>
      <div className="dash-row dash-timer-run__buttons">
        <Button icon={running ? 'pause' : 'play_arrow'} onClick={toggle}>
          {t(`widgets.timer.${running ? 'pause' : passed ? 'resume' : 'start'}`)}
        </Button>
        <Button quiet icon="skip_next" label={t('widgets.timer.skip')} onClick={() => set((run) => ({ ...nextPhase(run, plan), startedAt: running ? Date.now() : null }))} />
        <Button quiet icon="restart_alt" label={t('widgets.timer.reset')} disabled={!passed && focus.phase === 'work' && focus.round === 1} onClick={() => set((run) => ({ ...run, ...STOPPED, phase: 'work', round: 1 }))} />
      </div>
      {today > 0 && <p className="dash-muted dash-timer-today">{t('widgets.timer.today', { count: today })}</p>}
    </div>
  )
  if (!detail) return face
  return (
    <div className="dash-timer-cols">
      {face}
      <div>
        <Section title={t('fields.choices.focus')} className="dash-timer-alarm">
          <div className="dash-timer-plan">
            {[['work', 240], ['rest', 120], ['long', 240], ['rounds', 12]].map(([key, max]) => (
              <label key={key}>
                <span>{t(`fields.${key}`)}</span>
                <input type="number" min="1" max={max} defaultValue={plan[key]} onChange={(event) => Number(event.target.value) >= 1 && updateWidgetOptions(widget.id, { [key]: Math.min(max, Math.round(Number(event.target.value))) })} />
              </label>
            ))}
          </div>
          <label className="dash-check">
            <input type="checkbox" checked={plan.auto} onChange={(event) => updateWidgetOptions(widget.id, { auto: event.target.checked })} />
            <span>{t('fields.auto')}</span>
          </label>
        </Section>
        <AlarmSettings widget={widget} />
      </div>
    </div>
  )
}

export function TimerView({ widget, detail = false }) {
  const { t } = useTranslation('dash')
  const [state, change] = useTimers(widget.id, widget.options)
  const mode = state.mode ?? widget.options.mode ?? 'timer'
  const runs = { timer: state.timers.length > 0, stopwatch: state.watch.startedAt !== null, focus: state.focus.startedAt !== null }
  const Mode = { timer: Timers, stopwatch: Stopwatch, focus: Focus }[mode]
  return (
    <div className={`dash-w-timer${detail ? ' is-detail' : ''}${runs[mode] ? ' is-running' : ''}`}>
      <div className="dash-segment dash-segment--small dash-w-timer__modes" role="tablist" aria-label={t('widgets.timer.name')}>
        {['timer', 'stopwatch', 'focus'].map((id) => (
          <button key={id} type="button" role="tab" aria-selected={mode === id} className={`${mode === id ? 'is-active' : ''}${runs[id] && mode !== id ? ' has-run' : ''}`} onClick={() => change((current) => ({ ...current, mode: id }))}>
            {t(`fields.choices.${id}`)}
          </button>
        ))}
      </div>
      <Mode widget={widget} state={state} change={change} detail={detail} />
    </div>
  )
}
