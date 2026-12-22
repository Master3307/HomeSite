import { Suspense, lazy, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { integrationGet, integrationPost, vaultImage } from '../../lib/dashIntegrations.js'
import { toWall } from '../../lib/fdcTime.js'
import { dateOf, dayOf, plusDays } from '../../lib/tasks.js'
import { Icon, OpenLink } from './detailParts.jsx'
import { Empty, LoadError, Loading, useRemote } from './kit.jsx'
import MarkdownLite from './MarkdownLite.jsx'
import { useWidgetIntegrations } from './widgetsIntegrations.jsx'
import '../../styles/notes.css'

const NoteEditor = lazy(() => import('./NoteEditor.jsx'))

/*
 * The daily note of a connected MasterVault: read it, tick its tasks, add a
 * quick thought. The details open any day or note in the editor
 * (NoteEditor.jsx), search the vault and start new notes. Notes are kept in
 * this tab only (`private`), and a day's note is only made when asked for.
 */

const today = () => dayOf(toWall(new Date()))
const nameOf = (path) => path.split('/').pop().replace(/\.md$/i, '')

export function DailyNoteView({ widget }) {
  const { picked, empty } = useWidgetIntegrations(widget, 'notes')
  return empty ?? <Today key={picked[0].id} item={picked[0]} widget={widget} />
}

function Today({ item, widget }) {
  const { t } = useTranslation('dash')
  const date = today()
  const { data: note, error, reload } = useRemote(`note:${item.id}:${date}`, (signal) => integrationGet(item.id, 'daily', { date }, signal), { refresh: 300, private: true })
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(null)
  async function act(action, body) {
    setBusy(true)
    setFailed(null)
    try {
      await integrationPost(item.id, action, body)
      reload()
      return true
    } catch (problem) {
      setFailed(problem.message)
      return false
    } finally {
      setBusy(false)
    }
  }
  const open = () => window.dispatchEvent(new CustomEvent('dash:open-widget', { detail: widget.id }))
  return (
    <div className="dash-daily">
      {widget.options.showNote !== false && (
        <div className="dash-daily__note">
          {!note ? (
            error ? <LoadError error={error} onRetry={reload} /> : <Loading lines={4} />
          ) : note.content.trim() ? (
            <MarkdownLite text={note.content} max={80} note={{ image: (path) => vaultImage(item.id, path), onOpen: open, onTask: (line, done) => !busy && act('task', { path: note.path, line, done, text: note.content.split('\n')[line - 1].replace(/^\s*(?:[-*+]|\d+[.)])\s+\[[ xX]\]\s+/, '').trim() }) }} />
          ) : (
            <p className="dash-muted">{t(note.exists ? 'widgets.dailynote.emptyNote' : 'widgets.dailynote.none')}</p>
          )}
        </div>
      )}
      <form
        className="dash-daily__add"
        onSubmit={async (event) => {
          event.preventDefault()
          if (text.trim() && (await act('append', { date, text: text.trim() }))) setText('')
        }}
      >
        <input value={text} onChange={(event) => setText(event.target.value)} placeholder={t('widgets.dailynote.thought')} aria-label={t('widgets.dailynote.thought')} />
        <button type="submit" className="dash-tool" disabled={busy || !text.trim()} aria-label={t('widgets.dailynote.add')} title={t('widgets.dailynote.add')}>
          <Icon name="add" />
        </button>
        <button type="button" className="dash-tool" onClick={open} aria-label={t('widgets.dailynote.edit')} title={t('widgets.dailynote.edit')}>
          <Icon name="edit_note" />
        </button>
      </form>
      {failed && <LoadError compact error={failed} />}
    </div>
  )
}

/* ---------- details ---------- */

export function DailyNoteDetail({ widget }) {
  const { picked, empty } = useWidgetIntegrations(widget, 'notes')
  return empty ?? <Notes key={picked[0].id} item={picked[0]} />
}

function Notes({ item }) {
  const { t, i18n } = useTranslation('dash')
  const [open, setOpen] = useState(() => ({ date: today() })) // { date } | { path }
  const [mode, setMode] = useState(() => (window.innerWidth < 760 ? 'write' : 'both'))
  const [query, setQuery] = useState('')
  const [asked, setAsked] = useState('')
  const [name, setName] = useState(null) // a new note's name while it's typed
  const [failed, setFailed] = useState(null)
  const [busy, setBusy] = useState(false)
  // Loaded once and not refreshed (no useRemote): the editor would lose its place, and it notices other changes when saving.
  const [{ data, error }, setNote] = useState({})
  const [nonce, setNonce] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setNote({})
    integrationGet(item.id, open.path ? 'note' : 'daily', open, controller.signal).then(
      (note) => setNote({ data: note }),
      (problem) => problem.name !== 'AbortError' && setNote({ error: problem.message }),
    )
    return () => controller.abort()
  }, [item.id, open, nonce])
  const reload = () => setNonce((value) => value + 1)
  const found = useRemote(asked ? `note:${item.id}:search:${asked}` : null, (signal) => integrationGet(item.id, 'search', { q: asked }, signal), { refresh: 600, enabled: Boolean(asked), private: true })
  const go = (next) => {
    setFailed(null)
    setOpen(next)
  }
  async function make(action, body, next) {
    setBusy(true)
    setFailed(null)
    try {
      const made = await integrationPost(item.id, action, body)
      setName(null)
      if (next) go({ path: made.path })
      else reload()
    } catch (problem) {
      setFailed(problem.message)
    } finally {
      setBusy(false)
    }
  }
  const day = open.date && dateOf(open.date)
  const step = (by) => go({ date: dayOf(plusDays(day ?? dateOf(today()), by)) })
  return (
    <div className="dash-notes">
      <aside>
        <form
          role="search"
          className="dash-dt__filter"
          onSubmit={(event) => {
            event.preventDefault()
            setAsked(query.trim().length > 1 ? query.trim() : '')
          }}
        >
          <Icon name="search" />
          <input
            type="search"
            value={query}
            placeholder={t('widgets.dailynote.search')}
            aria-label={t('widgets.dailynote.search')}
            onChange={(event) => {
              setQuery(event.target.value)
              if (!event.target.value) setAsked('')
            }}
          />
        </form>
        {asked ? (
          <ul className="dash-notes__found">
            {!found.data && (found.error ? <LoadError compact error={found.error} /> : <Loading lines={4} />)}
            {found.data?.map((one) => (
              <li key={one.path}>
                <button type="button" aria-current={data?.path === one.path || undefined} onClick={() => go({ path: one.path })}>
                  <strong>{one.title}</strong>
                  <small>{one.snippet || one.folder}</small>
                </button>
              </li>
            ))}
            {found.data && !found.data.length && <li className="dash-muted">{t('widgets.dailynote.noneFound')}</li>}
          </ul>
        ) : (
          <ul className="dash-notes__found">
            {Array.from({ length: 7 }, (_, back) => dayOf(plusDays(dateOf(today()), -back))).map((date, back) => (
              <li key={date}>
                <button type="button" aria-current={open.date === date || undefined} onClick={() => go({ date })}>
                  <strong>{back === 0 ? t('widgets.dailynote.today') : back === 1 ? t('widgets.dailynote.yesterday') : dateOf(date).toLocaleDateString(i18n.language, { weekday: 'long' })}</strong>
                  <small>{dateOf(date).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long' })}</small>
                </button>
              </li>
            ))}
          </ul>
        )}
        {name === null ? (
          <button type="button" className="dash-button dash-button--quiet dash-button--small" onClick={() => setName('')}>
            <Icon name="note_add" />
            {t('widgets.dailynote.newNote')}
          </button>
        ) : (
          <form
            className="dash-notes__new"
            onSubmit={(event) => {
              event.preventDefault()
              if (name.trim()) make('create', { path: name.trim() }, true)
            }}
          >
            <input autoFocus value={name} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => event.key === 'Escape' && (event.preventDefault(), event.stopPropagation(), setName(null))} placeholder={t('widgets.dailynote.newName')} aria-label={t('widgets.dailynote.newName')} />
            <button type="submit" className="dash-button dash-button--small" disabled={busy || !name.trim()}>
              {t('widgets.dailynote.create')}
            </button>
          </form>
        )}
      </aside>
      <div className="dash-notes__main">
        <header>
          <button type="button" className="dash-tool" onClick={() => step(-1)} aria-label={t('widgets.dailynote.before')} title={t('widgets.dailynote.before')}>
            <Icon name="chevron_left" />
          </button>
          <strong>{day ? day.toLocaleDateString(i18n.language, { weekday: window.innerWidth < 760 ? 'short' : 'long', day: 'numeric', month: window.innerWidth < 760 ? 'short' : 'long', year: 'numeric' }) : nameOf(open.path)}</strong>
          <button type="button" className="dash-tool" onClick={() => step(1)} aria-label={t('widgets.dailynote.after')} title={t('widgets.dailynote.after')}>
            <Icon name="chevron_right" />
          </button>
          <OpenLink href={item.url} quiet>
            {item.name}
          </OpenLink>
        </header>
        {failed && <LoadError compact error={failed} />}
        {!data ? (
          error ? <LoadError error={error} onRetry={reload} /> : <Loading lines={8} />
        ) : !data.exists ? (
          <Empty
            icon="edit_note"
            action={
              <button type="button" className="dash-button dash-button--small" disabled={busy} onClick={() => make('createDaily', { date: open.date })}>
                {t('widgets.dailynote.createDay')}
              </button>
            }
          >
            {t('widgets.dailynote.noDay')}
          </Empty>
        ) : (
          <Suspense fallback={<Loading lines={8} />}>
            <NoteEditor key={data.path} id={item.id} note={data} mode={mode} setMode={setMode} onOpen={(path) => (path.includes('/') ? go({ path }) : (setQuery(path), setAsked(path)))} />
          </Suspense>
        )}
      </div>
    </div>
  )
}
