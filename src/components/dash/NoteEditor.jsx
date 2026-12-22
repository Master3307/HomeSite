import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { integrationGet, integrationPost, uploadToIntegration, vaultImage } from '../../lib/dashIntegrations.js'
import { countWords, embeds, link, nextLine, pastedName, prefix, wrap } from '../../lib/noteText.js'
import { Icon, Tabs } from './detailParts.jsx'
import MarkdownLite from './MarkdownLite.jsx'

/*
 * One note of a connected MasterVault: written as Markdown with a toolbar,
 * shortcuts and lists that carry on, read next to it or instead of it. Files
 * are dropped, pasted or picked and go into the vault's attachments. It saves
 * by itself; when the note changed somewhere else meanwhile, nothing is
 * overwritten until you've decided.
 */

const SAVE_AFTER = 1200
const drafts = new Map() // `${integration}:${path}` -> what wasn't saved when the editor closed (this page only)

export default function NoteEditor({ id, note, mode, setMode, onOpen, onSaved }) {
  const { t } = useTranslation('dash')
  const key = `${id}:${note.path}`
  const [draft] = useState(() => drafts.get(key))
  const [text, setText] = useState(draft?.text ?? note.content)
  const [status, setStatus] = useState(draft ? 'waiting' : 'saved') // saved | waiting | saving | failed | conflict
  const [problem, setProblem] = useState(null)
  const [uploads, setUploads] = useState(0)
  const [over, setOver] = useState(false)
  const field = useRef(null)
  const picker = useRef(null)
  // What the vault has, as far as this editor knows; and what's in the field now.
  const saved = useRef(draft?.saved ?? { content: note.content, version: note.version, lines: note.lines })
  const now = useRef(text)
  const saving = useRef(false)
  const blocked = useRef(false)

  async function save() {
    if (saving.current || blocked.current || now.current === saved.current.content) return
    saving.current = true
    const content = now.current
    setStatus('saving')
    try {
      const { version, lines } = await integrationPost(id, 'save', { path: note.path, content, version: saved.current.version, lines: saved.current.lines })
      saved.current = { content, version, lines }
      saving.current = false
      setProblem(null)
      if (now.current === content) {
        drafts.delete(key)
        setStatus('saved')
        onSaved?.()
      } else {
        keep()
        save()
      }
    } catch (error) {
      saving.current = false
      blocked.current = error.status === 409
      setStatus(blocked.current ? 'conflict' : 'failed')
      setProblem(error.message)
    }
  }
  const keep = () => drafts.set(key, { text: now.current, saved: saved.current })
  const latest = useRef(save)
  useEffect(() => {
    latest.current = save
  })

  useEffect(() => {
    if (text === saved.current.content) return undefined
    const timer = setTimeout(() => latest.current(), SAVE_AFTER)
    return () => clearTimeout(timer)
  }, [text])
  // Closing the details or leaving the tab saves at once.
  useEffect(() => {
    const flush = () => document.visibilityState === 'hidden' && latest.current()
    const warn = (event) => now.current !== saved.current.content && event.preventDefault()
    document.addEventListener('visibilitychange', flush)
    window.addEventListener('beforeunload', warn)
    return () => {
      document.removeEventListener('visibilitychange', flush)
      window.removeEventListener('beforeunload', warn)
      latest.current()
    }
  }, [])

  function write(next) {
    now.current = next
    setText(next)
    if (next === saved.current.content) {
      drafts.delete(key)
      if (!blocked.current) setStatus('saved')
      return
    }
    keep()
    if (!blocked.current) setStatus('waiting')
  }

  /* Changes the field through the browser, so that Ctrl+Z takes it back. */
  function change(edit) {
    const area = field.current
    if (!edit || !area) return
    area.focus()
    area.setSelectionRange(edit.from, edit.to)
    const done = edit.text ? document.execCommand('insertText', false, edit.text) : document.execCommand('delete')
    if (!done) {
      area.setRangeText(edit.text, edit.from, edit.to, 'end')
      write(area.value)
    }
    area.setSelectionRange(...edit.select)
  }
  const at = (work, ...rest) => () => change(work(field.current.value, field.current.selectionStart, field.current.selectionEnd, ...rest))
  const actions = {
    bold: at(wrap, '**'),
    italic: at(wrap, '*'),
    code: at(wrap, '`'),
    heading: at(prefix, 'heading'),
    list: at(prefix, 'list'),
    task: at(prefix, 'task'),
    quote: at(prefix, 'quote'),
    link: at(link),
  }

  async function attach(files) {
    const all = [...files]
    if (!all.length) return
    setUploads((count) => count + all.length)
    setProblem(null)
    const paths = []
    for (const file of all) {
      try {
        const name = pastedName(file.name)
        const { path } = await uploadToIntegration(id, '', name === file.name ? file : new File([file], name, { type: file.type }))
        paths.push(path)
      } catch (error) {
        setProblem(`${file.name}: ${error.message}`)
      }
      setUploads((count) => count - 1)
    }
    if (!paths.length) return
    if (field.current) change(embeds(field.current.value, field.current.selectionEnd, paths))
    else write(now.current + embeds(now.current, now.current.length, paths).text)
  }

  function onKeyDown(event) {
    if (event.nativeEvent.isComposing) return
    const command = (event.ctrlKey || event.metaKey) && !event.altKey && { b: 'bold', i: 'italic', k: 'link', s: 'save' }[event.key.toLowerCase()]
    if (command) {
      event.preventDefault()
      return command === 'save' ? save() : actions[command]()
    }
    const area = event.currentTarget
    if (event.key === 'Enter' && !event.shiftKey && !event.ctrlKey && !event.metaKey && area.selectionStart === area.selectionEnd) {
      const edit = nextLine(area.value, area.selectionStart)
      if (edit) {
        event.preventDefault()
        change(edit)
      }
    }
  }
  function onPaste(event) {
    const { files } = event.clipboardData
    const pasted = event.clipboardData.getData('text/plain').trim()
    const area = event.currentTarget
    // Copied from an office program, text comes with a picture of itself: the text is meant.
    if (files.length && !pasted) {
      event.preventDefault()
      attach(files)
    } else if (/^https?:\/\/\S+$/i.test(pasted) && area.selectionStart !== area.selectionEnd) {
      event.preventDefault()
      change(link(area.value, area.selectionStart, area.selectionEnd, pasted))
    }
  }

  /* Changed somewhere else: theirs, or mine over it (the vault keeps the other one in its history). */
  async function settle(mine) {
    try {
      const other = await integrationGet(id, 'note', { path: note.path })
      saved.current = { content: other.content, version: other.version, lines: other.lines }
      blocked.current = false
      setProblem(null)
      if (mine) save()
      else write(other.content)
    } catch (error) {
      setProblem(error.message)
    }
  }
  const tick = (line, done) => {
    const lines = now.current.split('\n')
    lines[line - 1] = lines[line - 1].replace(/^(\s*(?:[-*+]|\d+[.)])\s+\[)[ xX](\])/, `$1${done ? 'x' : ' '}$2`)
    write(lines.join('\n'))
  }

  const tools = [
    ['heading', 'title'],
    ['bold', 'format_bold', 'Ctrl+B'],
    ['italic', 'format_italic', 'Ctrl+I'],
    ['list', 'format_list_bulleted'],
    ['task', 'checklist'],
    ['quote', 'format_quote'],
    ['code', 'code'],
    ['link', 'link', 'Ctrl+K'],
  ]
  return (
    <div
      className={`dash-note-editor is-${mode}${over ? ' is-over' : ''}`}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        setOver(true)
      }}
      onDragLeave={(event) => !event.currentTarget.contains(event.relatedTarget) && setOver(false)}
      onDrop={(event) => {
        setOver(false)
        if (!event.dataTransfer.files.length) return
        event.preventDefault()
        attach(event.dataTransfer.files)
      }}
    >
      <div className="dash-note-editor__bar">
        <div className="dash-note-editor__tools" role="toolbar" aria-label={t('widgets.dailynote.format')}>
          {mode !== 'read' && (
            <>
              {tools.map(([name, icon, shortcut]) => (
                <button key={name} type="button" className="dash-tool" onMouseDown={(event) => event.preventDefault()} onClick={actions[name]} title={[t(`widgets.dailynote.tools.${name}`), shortcut].filter(Boolean).join(' · ')} aria-label={t(`widgets.dailynote.tools.${name}`)}>
                  <Icon name={icon} />
                </button>
              ))}
              <button type="button" className="dash-tool" onClick={() => picker.current.click()} title={t('widgets.dailynote.tools.attach')} aria-label={t('widgets.dailynote.tools.attach')}>
                <Icon name="attach_file" />
              </button>
              <input ref={picker} type="file" multiple hidden onChange={(event) => (attach(event.target.files), (event.target.value = ''))} />
            </>
          )}
        </div>
        <Tabs value={mode} onChange={setMode} label={t('widgets.dailynote.view')} items={['write', 'both', 'read'].map((one) => [one, t(`widgets.dailynote.modes.${one}`)])} />
      </div>
      {status === 'conflict' && (
        <div className="dash-note-editor__conflict" role="alert">
          <p>{t('widgets.dailynote.conflict')}</p>
          <div className="dash-row">
            <button type="button" className="dash-button dash-button--quiet dash-button--small" onClick={() => settle(false)}>
              {t('widgets.dailynote.theirs')}
            </button>
            <button type="button" className="dash-button dash-button--small" onClick={() => settle(true)}>
              {t('widgets.dailynote.mine')}
            </button>
          </div>
        </div>
      )}
      <div className="dash-note-editor__panes">
        {mode !== 'read' && <textarea ref={field} value={text} spellCheck onChange={(event) => write(event.target.value)} onKeyDown={onKeyDown} onPaste={onPaste} placeholder={t('widgets.dailynote.placeholder')} aria-label={note.path} />}
        {mode !== 'write' && (
          <div className="dash-note-editor__read">
            <MarkdownLite text={text} max={2000} note={{ image: (path) => vaultImage(id, path), onOpen, onTask: tick }} />
          </div>
        )}
      </div>
      <p className="dash-note-editor__foot">
        <span className={['failed', 'conflict'].includes(status) ? 'dash-error' : ''} role="status">
          {uploads > 0 ? t('widgets.dailynote.uploading', { count: uploads }) : (status !== 'conflict' && problem) || t(`widgets.dailynote.status.${status}`)}
        </span>
        {status === 'failed' && (
          <button type="button" className="dash-link-button" onClick={save}>
            {t('widgets.retry')}
          </button>
        )}
        <span>{t('widgets.dailynote.words', { count: countWords(text) })}</span>
      </p>
    </div>
  )
}
