import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { createId, isHttpUrl } from '../../lib/dashSettings.js'
import { PRIOS, REPEATS, TASK_LIMITS, dateOf, dayOf, dueText, groupTasks, plusDays, prioOf, whenOf } from '../../lib/tasks.js'
import { Bar, Facts, Filter, Icon, OpenLink, Section, Tabs, matches } from './detailParts.jsx'
import { toWall } from '../../lib/fdcTime.js'
import { TimeField, rowWeek, useCalendarLook, useNow } from './kit.jsx'
import { AddTask, TaskBox, TaskMeta, TaskNotice, prioKey, useTasks } from './widgetsTasks.jsx'

/*
 * The to-do widget opened big: every task by date, subject or importance, in
 * a month, or the finished ones; the picked task's date, importance, steps,
 * notes and repeat are next to the list (on phones: instead of it).
 */

function TaskList({ tasks, list, by, picked, onPick }) {
  const { t } = useTranslation('dash')
  return (
    <ul className="dash-tasks__list dash-w-todo__list is-strike">
      {tasks.map((task) => (
        <li
          key={task.id}
          className={`${task.done ? 'is-done' : ''}${picked === task.id ? ' is-active' : ''}`}
          onKeyDown={(event) => {
            const prio = !task.source && prioKey(event)
            if (!prio) return
            event.preventDefault()
            list.change(task.id, { prio: prio === 'normal' ? undefined : prio })
          }}
        >
          <TaskBox task={task} onChange={(done) => list.tick(task, done)} label={task.text} />
          <button type="button" onClick={() => onPick(task.id)} aria-current={picked === task.id || undefined}>
            <span>{task.text}</span>
            <TaskMeta task={task} subject={by !== 'subject'} date={by !== 'when' || Boolean(task.time) || !['today', 'tomorrow'].includes(whenOf(task))} />
          </button>
          {!task.source && (
            <button type="button" className="dash-tool dash-tool--danger dash-tasks__remove" onClick={() => list.remove(task)} aria-label={t('widgets.todo.remove', { text: task.text })} title={t('settings.delete')}>
              <Icon name="close" />
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}

function Month({ tasks, onPick, day, onDay }) {
  const { t, i18n } = useTranslation('dash')
  const locale = i18n.language
  const [anchor, setAnchor] = useState(() => new Date(toWall(new Date()).getFullYear(), toWall(new Date()).getMonth(), 1))
  const { weekStart: start, weekNumbers, weekend } = useCalendarLook()
  const from = plusDays(anchor, -((anchor.getDay() - start + 7) % 7))
  const weeks = Math.ceil(((anchor.getDay() - start + 7) % 7 + new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate()) / 7)
  const step = (months) => setAnchor(new Date(anchor.getFullYear(), anchor.getMonth() + months, 1))
  const title = anchor.toLocaleDateString(locale, { month: 'long', year: 'numeric' })
  const today = dayOf(toWall(new Date()))
  return (
    <>
      <div className="dash-tasks__month-head">
        <h3>{title}</h3>
        <button type="button" className="dash-tool" onClick={() => step(-1)} aria-label={t('widgets.calendar.previous')}>
          <Icon name="chevron_left" />
        </button>
        <button type="button" className="dash-tool" onClick={() => step(1)} aria-label={t('widgets.calendar.next')}>
          <Icon name="chevron_right" />
        </button>
      </div>
      <div className={`dash-tasks__month${weekNumbers ? ' has-weeks' : ''}`} role="grid" aria-label={title}>
        {weekNumbers && <span className="dash-cal-month__wn" aria-hidden="true" />}
        {Array.from({ length: 7 }, (_, index) => (
          <span key={index} role="columnheader" className={weekend(plusDays(from, index)).trim()}>
            {plusDays(from, index).toLocaleDateString(locale, { weekday: 'short' })}
          </span>
        ))}
        {Array.from({ length: weeks * 7 }, (_, index) => {
          const date = plusDays(from, index)
          const key = dayOf(date)
          const due = tasks.filter((task) => task.due === key)
          return [
            weekNumbers && index % 7 === 0 && (
              <span key={`w${index}`} className="dash-cal-month__wn" aria-hidden="true">
                {rowWeek(date)}
              </span>
            ),
            <div key={key} role="gridcell" className={`${weekend(date).trim()}${date.getMonth() === anchor.getMonth() ? '' : 'is-outside'}${key === today ? ' is-today' : ''}${key === day ? ' is-picked' : ''}`}>
              <button type="button" onClick={() => onDay(key === day ? null : key)} aria-pressed={key === day} aria-label={date.toLocaleDateString(locale, { day: 'numeric', month: 'long' })}>
                {date.getDate()}
              </button>
              {due.slice(0, 3).map((task) => (
                <button key={task.id} type="button" className={`dash-tasks__pill${task.prio ? ` is-${task.prio}` : ''}${task.done ? ' is-done' : ''}`} onClick={() => onPick(task.id)} title={task.text}>
                  {task.text}
                </button>
              ))}
              {due.length > 3 && <small>+{due.length - 3}</small>}
            </div>,
          ]
        })}
      </div>
    </>
  )
}

export function TaskEditor({ task, list, onClose, subjects }) {
  const { t } = useTranslation('dash')
  const [step, setStep] = useState('')
  const set = (patch) => list.change(task.id, patch)
  const today = toWall(new Date())
  const steps = task.steps ?? []
  if (task.source)
    return (
      <div className="dash-tasks__editor">
        <h3>{task.text}</h3>
        <TaskMeta task={task} />
        <p className="dash-hint">{t('widgets.todo.inVault', { name: task.source.name, path: task.source.path })}</p>
      </div>
    )
  return (
    <div className="dash-tasks__editor">
      <textarea className="dash-tasks__title" rows={1} value={task.text} maxLength={TASK_LIMITS.text} aria-label={t('widgets.todo.editLabel')} onChange={(event) => set({ text: event.target.value.replace(/\n/g, ' ') })} onKeyDown={(event) => event.key === 'Enter' && (event.preventDefault(), event.target.blur())} />
      <Tabs
        label={t('widgets.todo.status')}
        value={task.done ? 'done' : task.doing ? 'doing' : 'open'}
        onChange={(status) => (status === 'done' ? list.tick(task, true) : set({ done: false, doneAt: undefined, doing: status === 'doing' || undefined }))}
        items={[
          ['open', t('widgets.todo.open')],
          ['doing', t('widgets.todo.doing')],
          ['done', t('widgets.todo.done')],
        ]}
      />
      <div className="dash-field" role="group" aria-label={t('widgets.todo.importance')}>
        <span className="dash-field__label">{t('widgets.todo.importance')}</span>
        <Tabs label={t('widgets.todo.importance')} value={prioOf(task)} onChange={(prio) => set({ prio: prio === 'normal' ? undefined : prio })} items={PRIOS.toReversed().map((prio) => [prio, t(`widgets.todo.prio.${prio}`)])} />
      </div>
      <div className="dash-tasks__pair">
        <label className="dash-field">
          <span className="dash-field__label">{t('widgets.todo.due')}</span>
          <input type="date" value={task.due ?? ''} onChange={(event) => set({ due: dateOf(event.target.value) ? event.target.value : undefined, day: undefined, ...(event.target.value ? {} : { time: undefined, repeat: undefined }) })} />
        </label>
        <label className="dash-field">
          <span className="dash-field__label">{t('widgets.todo.time')}</span>
          <TimeField value={task.time ?? ''} disabled={!task.due} onChange={(time) => set({ time: time || undefined })} />
        </label>
      </div>
      <div className="dash-chips">
        {[0, 1, 7].map((days) => {
          const due = dayOf(plusDays(today, days))
          return (
            <button key={days} type="button" className={task.due === due ? 'is-active' : ''} aria-pressed={task.due === due} onClick={() => set({ due, day: undefined })}>
              {days === 7 ? t('widgets.todo.inAWeek') : t(days ? 'widgets.todo.when.tomorrow' : 'widgets.todo.when.today')}
            </button>
          )
        })}
        {task.due && (
          <button type="button" onClick={() => set({ due: undefined, time: undefined, repeat: undefined, day: undefined })}>
            {t('widgets.todo.when.none')}
          </button>
        )}
      </div>
      <div className="dash-tasks__pair">
        <label className="dash-field">
          <span className="dash-field__label">{t('widgets.calendar.repeat')}</span>
          <select value={task.repeat ?? 'none'} onChange={(event) => set(event.target.value === 'none' ? { repeat: undefined, day: undefined } : { repeat: event.target.value, due: task.due ?? dayOf(today) })}>
            {['none', ...REPEATS].map((repeat) => (
              <option key={repeat} value={repeat}>
                {t(`widgets.calendar.repeats.${repeat}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="dash-field">
          <span className="dash-field__label">{t('widgets.todo.subject')}</span>
          <input value={task.subject ?? ''} list="dash-task-subjects" maxLength={TASK_LIMITS.subject} onChange={(event) => set({ subject: event.target.value || undefined })} />
          <datalist id="dash-task-subjects">
            {subjects.map((subject) => (
              <option key={subject} value={subject} />
            ))}
          </datalist>
        </label>
      </div>
      <div className="dash-field">
        <span className="dash-field__label">{t('widgets.todo.steps')}</span>
        {steps.length > 0 && (
          <ul className="dash-w-todo__list is-strike dash-tasks__steps">
            {steps.map((entry) => (
              <li key={entry.id} className={entry.done ? 'is-done' : ''}>
                <label>
                  <input type="checkbox" checked={Boolean(entry.done)} onChange={(event) => set({ steps: steps.map((other) => (other.id === entry.id ? { ...other, done: event.target.checked } : other)) })} />
                  <span>{entry.text}</span>
                </label>
                <button type="button" className="dash-tool dash-tool--danger" onClick={() => set({ steps: steps.filter((other) => other.id !== entry.id) })} aria-label={t('widgets.todo.remove', { text: entry.text })} title={t('settings.delete')}>
                  <Icon name="close" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {steps.length < TASK_LIMITS.steps && (
          <form
            className="dash-w-todo__add"
            onSubmit={(event) => {
              event.preventDefault()
              if (!step.trim()) return
              set({ steps: [...steps, { id: createId('step'), text: step.trim(), done: false }] })
              setStep('')
            }}
          >
            <input value={step} maxLength={TASK_LIMITS.text} onChange={(event) => setStep(event.target.value)} placeholder={t('widgets.todo.addStep')} aria-label={t('widgets.todo.addStep')} />
            <button type="submit" className="dash-tool" disabled={!step.trim()} aria-label={t('widgets.todo.add')} title={t('widgets.todo.add')}>
              <Icon name="add" />
            </button>
          </form>
        )}
      </div>
      <label className="dash-field">
        <span className="dash-field__label">{t('widgets.calendar.notes')}</span>
        <textarea rows={3} value={task.note ?? ''} maxLength={TASK_LIMITS.note} onChange={(event) => set({ note: event.target.value || undefined })} />
      </label>
      <label className="dash-field">
        <span className="dash-field__label">{t('widgets.calendar.link')}</span>
        <input type="url" value={task.link ?? ''} maxLength={500} placeholder="https://" onChange={(event) => set({ link: event.target.value || undefined })} />
      </label>
      <div className="dash-row">
        {isHttpUrl(task.link) && <OpenLink href={task.link}>{t('detail.open')}</OpenLink>}
        <button type="button" className="dash-button dash-button--quiet dash-button--small" onClick={() => (list.remove(task), onClose())}>
          <Icon name="delete" />
          {t('settings.delete')}
        </button>
      </div>
    </div>
  )
}

/* Nothing picked: how it's going. */
function Overview({ tasks }) {
  const { t, i18n } = useTranslation('dash')
  const now = toWall(new Date())
  const open = tasks.filter((task) => !task.done)
  const done = tasks.length - open.length
  const count = (...when) => open.filter((task) => when.includes(whenOf(task, now))).length || null
  const recent = tasks.filter((task) => task.doneAt && task.doneAt > dayOf(plusDays(now, -7))).length || null
  const next = open.filter((task) => task.due && whenOf(task, now) !== 'overdue').sort((a, b) => a.due.localeCompare(b.due))[0]
  return (
    <div className="dash-tasks__overview">
      {tasks.length > 0 && <Bar label={t('widgets.todo.count', { done, count: tasks.length })} value={(done / tasks.length) * 100} end={`${Math.round((done / tasks.length) * 100)}%`} />}
      <Facts
        items={[
          ['priority_high', t('widgets.todo.when.overdue'), count('overdue')],
          ['today', t('widgets.todo.when.today'), count('today')],
          ['date_range', t('widgets.todo.when.week'), count('tomorrow', 'week')],
          ['task_alt', t('widgets.todo.doneWeek'), recent],
          ['event', t('widgets.todo.next'), next ? `${next.text} (${dueText(next, i18n.language, now)})` : null],
        ]}
      />
      <p className="dash-hint">{t('widgets.todo.help')}</p>
    </div>
  )
}

export default function TasksDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  useNow(60_000)
  const list = useTasks(widget)
  const [view, setView] = useState('when')
  const [words, setWords] = useState('')
  const [picked, setPicked] = useState(null)
  const [day, setDay] = useState(null)
  const [target, setTarget] = useState('')
  const task = list.tasks.find((entry) => entry.id === picked) ?? null
  const found = list.tasks.filter((entry) => matches(words, entry.text, entry.subject, entry.note))
  const open = found.filter((entry) => !entry.done)
  const done = found.filter((entry) => entry.done).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''))
  const subjects = [...new Set(list.tasks.map((entry) => entry.subject).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  const groupName = (id) => (view === 'subject' ? id || t('widgets.todo.noSubject') : t(`widgets.todo.${view === 'prio' ? 'prio' : 'when'}.${id}`))
  const rows = { list, by: view, picked, onPick: (id) => setPicked(id === picked ? null : id) }
  const writable = list.vaults.filter((vault) => vault.config?.tasksFile)
  return (
    <div className={`dash-tasks${task ? ' is-open' : ''}`}>
      <div className="dash-tasks__main">
        <div className="dash-tasks__top">
          <AddTask list={list} example defaults={view === 'calendar' && day ? { due: day } : null} target={target} />
          {writable.length > 0 && (
            <select value={target} onChange={(event) => setTarget(event.target.value)} aria-label={t('widgets.todo.addTo')}>
              <option value="">{t('widgets.todo.here')}</option>
              {writable.map((vault) => (
                <option key={vault.id} value={vault.id}>
                  {vault.name}
                </option>
              ))}
            </select>
          )}
          <Tabs
            label={t('detail.show')}
            value={view}
            onChange={setView}
            items={[
              ['when', t('widgets.todo.views.when')],
              ['subject', t('widgets.todo.views.subject')],
              ['prio', t('widgets.todo.views.prio')],
              ['calendar', t('widgets.todo.views.calendar')],
              ['done', t('widgets.todo.views.done')],
            ]}
          />
          {list.tasks.length > 8 && <Filter value={words} onChange={setWords} />}
        </div>
        <TaskNotice list={list} />
        {view === 'calendar' ? (
          <>
            <Month tasks={found} onPick={rows.onPick} day={day} onDay={setDay} />
            {day && (
              <Section title={dateOf(day).toLocaleDateString(i18n.language, { weekday: 'long', day: 'numeric', month: 'long' })}>
                {found.some((entry) => entry.due === day) ? <TaskList {...rows} tasks={found.filter((entry) => entry.due === day)} /> : <p className="dash-hint">{t('widgets.todo.dayFree')}</p>}
              </Section>
            )}
          </>
        ) : view === 'done' ? (
          done.length ? (
            <Section
              title={t('widgets.todo.doneCount', { count: done.length })}
              end={
                <button type="button" className="dash-link-button" onClick={() => list.save(list.own.filter((entry) => !entry.done))}>
                  {t('widgets.todo.clear')}
                </button>
              }
            >
              <TaskList {...rows} tasks={done} />
            </Section>
          ) : (
            <p className="dash-tasks__none">{t('widgets.todo.noneDone')}</p>
          )
        ) : open.length ? (
          groupTasks(open, view).map((group) => (
            <Section key={group.id} className={group.id === 'overdue' ? 'is-late' : ''} title={groupName(group.id)} end={<span className="dash-muted">{group.tasks.length}</span>}>
              <TaskList {...rows} tasks={group.tasks} />
            </Section>
          ))
        ) : (
          <p className="dash-tasks__none">{t(words.trim() ? 'detail.noMatch' : list.tasks.length ? 'widgets.todo.allDone' : 'widgets.todo.empty')}</p>
        )}
      </div>
      <div className="dash-tasks__side">
        {task ? (
          <>
            <button type="button" className="dash-button dash-button--quiet dash-button--small dash-tasks__back" onClick={() => setPicked(null)}>
              <Icon name="arrow_back" />
              {t('detail.back')}
            </button>
            <TaskEditor key={task.id} task={task} list={list} subjects={subjects} onClose={() => setPicked(null)} />
          </>
        ) : (
          <Overview tasks={list.tasks} />
        )}
      </div>
    </div>
  )
}
