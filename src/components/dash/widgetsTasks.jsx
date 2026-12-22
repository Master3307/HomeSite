import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { integrationGet, integrationPost, kindsFor, useIntegrations } from '../../lib/dashIntegrations.js'
import { toWall, wallTime } from '../../lib/fdcTime.js'
import { createId, updateWidgetOptions, useDashSettings } from '../../lib/dashSettings.js'
import { PRIOS, TASK_LIMITS, dueText, prioOf, readTask, readTasks, readVaultTask, sortTasks, tickTask, whenOf } from '../../lib/tasks.js'
import { useNow, useRemote } from './kit.jsx'

/*
 * The to-do widget: tasks with a date, importance and subject, typed as one
 * line ("Essay fri !high #English", lib/tasks.js), plus the open tasks of a
 * connected MasterVault. Its details screen is TasksDetail.jsx.
 */

const Symbol = ({ name, className = '' }) => (
  <span className={`material-symbols-outlined ${className}`.trim()} aria-hidden="true">
    {name}
  </span>
)

/* The open tasks of these MasterVault connections, and ticking them. */
function useVaultTasks(ids) {
  const { items: connected } = useIntegrations()
  const vaults = connected.filter((item) => ids.includes(item.id) && kindsFor('notes').includes(item.kind))
  const { data, error, reload } = useRemote(
    vaults.length ? `tasks:${vaults.map((vault) => vault.id).join()}` : null,
    (signal) => Promise.all(vaults.map(async ({ id }) => ({ id, tasks: await integrationGet(id, 'tasks', {}, signal) }))),
    { refresh: 300, enabled: vaults.length > 0, private: true },
  )
  const [ticked, setTicked] = useState({}) // ticked here since the list was loaded
  const [failed, setFailed] = useState(null)
  const attempt = (work) =>
    work.then(
      () => setFailed(null),
      (reason) => {
        setFailed(reason.message)
        throw reason
      },
    )
  return {
    vaults,
    tasks: (data ?? []).flatMap(({ id, tasks }) =>
      tasks.map((task) => {
        const key = `${id}:${task.path}:${task.line}:${task.text}`
        return { ...readVaultTask(task.text), id: key, done: ticked[key] ?? task.done, steps: [], source: { ...task, vault: id, name: vaults.find((vault) => vault.id === id)?.name ?? '' } }
      }),
    ),
    error: failed ?? error?.message ?? null,
    retry: () => (setFailed(null), reload()),
    add: (task, vault) => attempt(integrationPost(vault, 'addTask', { text: task.text, due: task.due, time: task.time, prio: task.prio, subject: task.subject })).then(reload),
    tick: (task, done) => {
      setTicked((current) => ({ ...current, [task.id]: done }))
      const { vault, path, line, text } = task.source
      return attempt(integrationPost(vault, 'task', { path, line, text, done })).catch(() => setTicked((current) => ({ ...current, [task.id]: !done })))
    },
  }
}
const vaultsOf = (widget) => (Array.isArray(widget.options.integrations) ? widget.options.integrations : [])

/* A widget's own tasks and what can be done to them. */
function ownList(widget) {
  const own = readTasks(widget.options.items)
  const save = (items) => updateWidgetOptions(widget.id, { items: items.slice(0, TASK_LIMITS.tasks) })
  const change = (id, patch) => save(own.map((task) => (task.id === id ? { ...task, ...patch } : task)))
  return {
    own,
    save,
    change,
    full: own.length >= TASK_LIMITS.tasks,
    add: (task) => Promise.resolve(save([...own, { id: createId('todo'), done: false, ...task }])),
    tick: (task, done) => change(task.id, tickTask(task, done)),
    remove: (task) => save(own.filter((entry) => entry.id !== task.id)),
  }
}

/** This widget's own tasks and the vault's, with everything that can be done to them. */
export function useTasks(widget) {
  const vault = useVaultTasks(vaultsOf(widget))
  const [removed, setRemoved] = useState(null)
  const list = ownList(widget)
  return {
    ...list,
    tasks: [...list.own, ...vault.tasks],
    vaults: vault.vaults,
    error: vault.error,
    retry: vault.retry,
    add: (task, target = '') => (target ? vault.add(task, target) : list.add(task)),
    tick: (task, done) => (task.source ? vault.tick(task, done) : list.tick(task, done)),
    remove: (task) => {
      setRemoved({ task, at: list.own.findIndex((entry) => entry.id === task.id) })
      list.remove(task)
    },
    removed: removed?.task ?? null,
    restore: () => {
      list.save(list.own.toSpliced(removed.at, 0, removed.task))
      setRemoved(null)
    },
  }
}

/** The tasks of every to-do widget on the dash (for the calendar); new ones go to the first. */
export function useAllTasks(enabled = true) {
  const widgets = useDashSettings().widgets.filter((widget) => enabled && widget.type === 'todo')
  const vault = useVaultTasks([...new Set(widgets.flatMap(vaultsOf))])
  const lists = widgets.map(ownList)
  const listOf = (task) => lists.find((list) => list.own.some((entry) => entry.id === task.id))
  return {
    tasks: [...lists.flatMap((list) => list.own), ...vault.tasks],
    canAdd: lists.length > 0,
    full: lists[0]?.full ?? true,
    add: (task) => lists[0].add(task),
    change: (id, patch) => listOf({ id })?.change(id, patch),
    tick: (task, done) => (task.source ? vault.tick(task, done) : listOf(task)?.tick(task, done)),
    remove: (task) => listOf(task)?.remove(task),
  }
}

/** What typed lines are read with: the visitor's day names and importance words next to the English ones. */
export function useTaskReader(tasks) {
  const { t, i18n } = useTranslation('dash')
  const options = {
    subjects: [...new Set(tasks.map((task) => task.subject).filter(Boolean))],
    locales: [...new Set(['en', i18n.language])],
    prioNames: Object.fromEntries(PRIOS.map((prio) => [prio, t(`widgets.todo.prio.${prio}`)])),
  }
  return (text, ignore) => readTask(text, { ...options, now: toWall(new Date()), ignore })
}

/** Date, importance, subject … of a task, as quiet words under it. */
export function TaskMeta({ task, subject = true, date = true }) {
  const { t, i18n } = useTranslation('dash')
  const now = toWall(new Date())
  const late = !task.done && whenOf(task, now) === 'overdue'
  const steps = task.steps?.length ?? 0
  const parts = [
    task.doing && !task.done && ['doing', 'timelapse', t('widgets.todo.doing')],
    date && (task.due || task.time) && [`due${late ? ' is-late' : ''}`, 'event', [dueText(task, i18n.language, now), task.time && wallTime(new Date(`2024-01-01T${task.time}`), i18n.language)].filter(Boolean).join(' ')],
    task.prio && !task.done && [`prio is-${task.prio}`, 'flag', t(`widgets.todo.prio.${task.prio}`)],
    subject && task.subject && ['subject', 'sell', task.subject],
    steps > 0 && ['steps', 'checklist', `${task.steps.filter((step) => step.done).length}/${steps}`],
    task.repeat && ['repeat', 'repeat', t(`widgets.calendar.repeats.${task.repeat}`)],
    task.source && ['source', 'description', task.source.path.split('/').pop().replace(/\.md$/i, '')],
  ].filter(Boolean)
  if (!parts.length) return null
  return (
    <span className="dash-task__meta">
      {parts.map(([kind, icon, text]) => (
        <span key={kind} className={`dash-task__${kind}`}>
          <Symbol name={icon} />
          {text}
        </span>
      ))}
    </span>
  )
}

/** The field for a new task; below it what was understood (a click keeps that word as text). */
export function AddTask({ list, autoFocus = false, example = false, defaults = null, target = '', onAdded = null }) {
  const { t, i18n } = useTranslation('dash')
  const [draft, setDraft] = useState('')
  const [ignore, setIgnore] = useState([])
  const read = useTaskReader(list.tasks)
  const { marks, ...task } = read(draft, ignore)
  const blocked = !target && list.full
  const placeholder = example
    ? t('widgets.todo.example', { day: new Date(2024, 0, 5).toLocaleDateString(i18n.language, { weekday: 'short' }).replace(/\.$/, ''), high: t('widgets.todo.prio.high').toLowerCase() })
    : t('widgets.todo.placeholder')
  const submit = (event) => {
    event.preventDefault()
    if (!task.text || blocked) return
    list.add({ ...defaults, ...task }, target).then(
      () => (setDraft(''), setIgnore([]), onAdded?.()),
      () => {}, // said under the list; the text stays
    )
  }
  return (
    <form className="dash-task-add" onSubmit={submit}>
      <div className="dash-w-todo__add">
        <input value={draft} autoFocus={autoFocus} onChange={(event) => setDraft(event.target.value)} placeholder={placeholder} aria-label={t('widgets.todo.placeholder')} maxLength={TASK_LIMITS.text + 60} />
        <button type="submit" className="dash-tool" disabled={!task.text || blocked} aria-label={t('widgets.todo.add')} title={blocked ? t('widgets.todo.full', { count: TASK_LIMITS.tasks }) : t('widgets.todo.add')}>
          <Symbol name="add" />
        </button>
      </div>
      {marks.length > 0 && (
        <p className="dash-task-add__read">
          {marks.map(({ key, word }) => (
            <button key={key} type="button" onClick={() => setIgnore([...ignore, word])} title={t('widgets.todo.keepWord', { word })}>
              <TaskMeta task={{ [key]: task[key] }} />
            </button>
          ))}
        </p>
      )}
    </form>
  )
}

/** The round box, in the colour of the importance. */
export const TaskBox = ({ task, onChange, label }) => (
  <input type="checkbox" className={`${task.prio && !task.done ? `is-${task.prio}` : ''}${task.doing && !task.done ? ' is-doing' : ''}`} checked={task.done} onChange={(event) => onChange(event.target.checked)} aria-label={label} />
)

/** 1-4 on a focused task: low, normal, high, urgent. */
export const prioKey = (event) => (/^[1-4]$/.test(event.key) && !event.ctrlKey && !event.altKey && !event.metaKey ? PRIOS[4 - Number(event.key)] : null)

/** Under a list: what went wrong, or the task that was just removed. */
export function TaskNotice({ list }) {
  const { t } = useTranslation('dash')
  if (list.error)
    return (
      <p className="dash-w-todo__foot dash-error" role="alert">
        <span>{list.error}</span>
        <button type="button" className="dash-link-button" onClick={list.retry}>
          {t('widgets.retry')}
        </button>
      </p>
    )
  if (!list.removed) return null
  return (
    <p className="dash-w-todo__foot" role="status">
      <span className="dash-task__gone">{t('widgets.todo.removed', { text: list.removed.text })}</span>
      <button type="button" className="dash-link-button" onClick={list.restore}>
        {t('widgets.todo.undo')}
      </button>
    </p>
  )
}

/* One task on the card: tick, edit in place (double click, the pencil, or F2), 1-4 for the importance, drag or Alt + ↑ / ↓ to reorder, remove. */
function TaskItem({ task, index, count, list, order, dragging, setDragging }) {
  const { t } = useTranslation('dash')
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(task.text)
  const own = !task.source
  const finish = (keep) => {
    const value = text.trim().slice(0, TASK_LIMITS.text)
    if (keep && value && value !== task.text) list.change(task.id, { text: value })
    if (!keep || !value) setText(task.text)
    setEditing(false)
  }
  const edit = () => {
    if (!own) return
    setText(task.text)
    setEditing(true)
  }
  return (
    <li
      className={`${task.done ? 'is-done' : ''}${dragging === task.id ? ' is-dragging' : ''}`}
      draggable={Boolean(order) && !editing}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', task.text)
        setDragging(task.id)
      }}
      onDragEnd={() => setDragging(null)}
      onDragOver={(event) => {
        if (!dragging || dragging === task.id) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
      }}
      onDrop={(event) => {
        event.preventDefault()
        if (dragging) order?.(dragging, index)
        setDragging(null)
      }}
      onKeyDown={(event) => {
        if (editing || !own) return
        const prio = prioKey(event)
        if (prio) list.change(task.id, { prio: prio === 'normal' ? undefined : prio })
        else if (order && event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) order(task.id, index + (event.key === 'ArrowUp' ? -1 : 1))
        else if (event.key === 'F2') edit()
        else return
        event.preventDefault()
      }}
    >
      {order && <Symbol name="drag_indicator" className="dash-w-todo__grip" />}
      {editing ? (
        <input
          className="dash-w-todo__edit"
          autoFocus
          value={text}
          maxLength={TASK_LIMITS.text}
          aria-label={t('widgets.todo.editLabel')}
          onFocus={(event) => event.target.select()}
          onChange={(event) => setText(event.target.value)}
          onBlur={() => finish(true)}
          onKeyDown={(event) => {
            event.stopPropagation()
            if (event.key === 'Enter') finish(true)
            if (event.key === 'Escape') finish(false)
          }}
        />
      ) : (
        <label
          onDoubleClick={(event) => {
            event.preventDefault()
            edit()
          }}
        >
          <TaskBox task={task} onChange={(done) => list.tick(task, done)} />
          <span>
            {task.text}
            <TaskMeta task={task} />
          </span>
        </label>
      )}
      {!editing && own && (
        <span className="dash-w-todo__actions">
          <button type="button" className="dash-tool" onClick={edit} aria-label={t('widgets.todo.edit', { text: task.text })} title={`${t('widgets.todo.editShort')} (F2)`}>
            <Symbol name="edit" />
          </button>
          <button type="button" className="dash-tool dash-tool--danger" onClick={() => list.remove(task)} aria-label={t('widgets.todo.remove', { text: task.text })} title={t('settings.delete')}>
            <Symbol name="close" />
          </button>
        </span>
      )}
      <span className="sr-only">{t('widgets.todo.position', { index: index + 1, count })}</span>
    </li>
  )
}

export function TodoView({ widget }) {
  const { t } = useTranslation('dash')
  useNow(60_000) // "today" and "overdue" move on
  const [dragging, setDragging] = useState(null)
  const list = useTasks(widget)
  const { hideDone = false, strike = true, order = 'due', show = 'all' } = widget.options
  const now = toWall(new Date())
  const wanted = list.tasks.filter((task) => {
    if (task.done) return !hideDone
    if (show === 'all') return true
    const when = whenOf(task, now)
    return when === 'overdue' || when === 'today' || (show === 'week' && (when === 'tomorrow' || when === 'week'))
  })
  // Done ones go last, unless the order is the person's own.
  const shown = order === 'own' ? wanted : [...sortTasks(wanted.filter((task) => !task.done)), ...wanted.filter((task) => task.done)]
  // Moving by hand: with an own order, or while there's nothing to sort by.
  const movable = order === 'own' || !wanted.some((task) => task.due || prioOf(task) !== 'normal' || task.done)
  const move = (id, target) => {
    const from = list.own.findIndex((entry) => entry.id === id)
    const anchor = list.own.findIndex((entry) => entry.id === shown[target]?.id)
    if (from === -1 || anchor === -1 || from === anchor) return
    list.save(list.own.toSpliced(from, 1).toSpliced(anchor, 0, list.own[from]))
  }
  const done = list.tasks.filter((task) => task.done).length
  return (
    <div className="dash-w-todo">
      <AddTask list={list} />
      {shown.length ? (
        <ul className={`dash-w-todo__list${strike ? ' is-strike' : ''}`}>
          {shown.map((task, index) => (
            <TaskItem key={task.id} task={task} index={index} count={shown.length} list={list} order={movable && !task.source ? move : null} dragging={dragging} setDragging={setDragging} />
          ))}
        </ul>
      ) : (
        <p className="dash-w-todo__none">{t(!list.tasks.length ? 'widgets.todo.empty' : list.tasks.length === done ? 'widgets.todo.allDone' : 'widgets.todo.nothingSoon')}</p>
      )}
      <TaskNotice list={list} />
      {done > 0 && !list.removed && !list.error && (
        <p className="dash-w-todo__foot">
          <span>{t('widgets.todo.count', { done, count: list.tasks.length })}</span>
          {list.own.some((task) => task.done) && (
            <button type="button" className="dash-link-button" onClick={() => list.save(list.own.filter((task) => !task.done))}>
              {t('widgets.todo.clear')}
            </button>
          )}
        </p>
      )}
    </div>
  )
}
