import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { afterTwoFactor, useNeedsCode } from '/src/lib/twoFactorGrace'

import { cleanCode } from '/src/lib/adminCode'
import { CodeField } from '/src/components/admin/BackupCards'
import '/src/styles/settings-workspace.css'

/*
 * Settings values (SMTP password, tokens …) are not logins of this site:
 * password managers neither offer to save them nor fill them in.
 */
const NOT_A_LOGIN = { autoComplete: 'off', 'data-1p-ignore': '', 'data-lpignore': 'true', 'data-bwignore': '', 'data-protonpass-ignore': '', 'data-form-type': 'other' }

/*
 * Every .env setting as a form (config/settings.cjs describes them), in
 * clickable tabs: an overview, one tab per section, custom values and any
 * extra tabs (backup & restore, Bongo Cat assets in /hub).
 *
 * Every setting is one row (its name and what it does, then the field), the
 * rows grouped by the feature they belong to. A row only says something about
 * its state when there's something to do.
 *
 * `api`: { load(), save(code, values, remove), reveal(code, name) } (the hub's
 * /hub/env routes: hub login + 2FA).
 */

const STATE_ICONS = {
  set: 'check_circle',
  'missing-required': 'cancel',
  needed: 'warning',
  'missing-important': 'warning',
  missing: 'radio_button_unchecked',
  removing: 'delete',
  changed: 'edit',
}

const STATE_LABELS = {
  set: 'Set',
  'missing-required': 'Required',
  needed: 'Needed',
  'missing-important': 'Recommended',
  missing: 'Optional',
}

const RESTART_LABELS = {
  bot: { icon: 'smart_toy', label: 'Discord bot', command: 'pnpm bot' },
  accounts: { icon: 'manage_accounts', label: 'Account API', command: 'pnpm accounts' },
  profile: { icon: 'badge', label: 'Profile API', command: 'pnpm discord' },
  site: { icon: 'web', label: 'Website (rebuild)', command: 'pnpm build' },
}

const ON_VALUES = new Set(['1', 'true', 'on', 'yes'])
const attention = (entry) => ['missing-required', 'needed', 'missing-important'].includes(entry.state)

/* Which field a setting gets. */
function kindOf(entry) {
  if (!entry.known || entry.type === 'secret') return 'secret'
  if (entry.type === 'toggle') return 'switch'
  return entry.multiline ? 'long' : 'text'
}

function randomSecret(bytes) {
  const data = new Uint8Array(bytes)
  crypto.getRandomValues(data)
  return btoa(String.fromCharCode(...data)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/* ---------- pieces ---------- */

function Icon({ name, className = '' }) {
  return (
    <span className={`material-symbols-outlined ${className}`} aria-hidden="true">
      {name}
    </span>
  )
}

function Switch({ on, onClick, disabled, id }) {
  return (
    <button type="button" role="switch" aria-checked={on} id={id} disabled={disabled} className={`sw-switch${on ? ' is-on' : ''}`} onClick={onClick} />
  )
}

function Actions({ entry, changed, removing, revealed, canReveal, onDraft, onToggleRemove, onReveal }) {
  return (
    <span className="sw-actions">
      {entry.generate && !removing && (
        <button type="button" className="sw-icon" title="Generate a random value" onClick={() => onDraft(randomSecret(entry.generate === 'key' ? 24 : 48))}>
          <Icon name="auto_fix_high" />
        </button>
      )}
      {entry.type === 'secret' && entry.set && canReveal && (
        <button type="button" className="sw-icon" title="View (needs a 2FA code)" onClick={onReveal}>
          <Icon name={revealed !== undefined ? 'visibility_off' : 'visibility'} />
        </button>
      )}
      {changed && (
        <button type="button" className="sw-icon" title="Undo this change" onClick={() => onDraft(undefined)}>
          <Icon name="undo" />
        </button>
      )}
      {entry.set && !changed && (
        <button
          type="button"
          className={`sw-icon${removing ? ' is-danger' : ''}`}
          title={removing ? 'Keep it' : entry.known ? 'Remove (back to the default)' : 'Delete this entry'}
          onClick={onToggleRemove}
        >
          <Icon name={removing ? 'undo' : entry.known ? 'restart_alt' : 'delete'} />
        </button>
      )}
    </span>
  )
}

function Extras({ entry, changed, onDraft }) {
  const suggest = entry.suggestion && !entry.set && !changed
  if (!suggest && !entry.help?.length) return null
  return (
    <div className="sw-extras">
      {suggest && (
        <button type="button" className="sw-chip sw-chip--suggest" onClick={() => onDraft(entry.suggestion)}>
          <Icon name="lightbulb" />
          Use {entry.suggestion}
        </button>
      )}
      {entry.help?.map((help) => (
        <a key={help.url} className="is-button sw-chip" href={help.url} target="_blank" rel="noopener noreferrer">
          <Icon name={help.video ? 'smart_display' : 'menu_book'} />
          {help.label}
        </a>
      ))}
    </div>
  )
}

/* `commands` in the descriptions. */
const withCode = (text) => String(text ?? '').split('`').map((part, index) => (index % 2 ? <code key={index}>{part}</code> : part))

function StatusPill({ tone, entry, removing, changed }) {
  const text = removing ? (entry.known ? 'Reset on save' : 'Deleted on save') : changed ? 'Unsaved' : entry.reason || STATE_LABELS[entry.state] || ''
  return (
    <span className={`sw-pill sw-pill--${tone}`} title={entry.reason || undefined}>
      <Icon name={STATE_ICONS[tone] ?? 'radio_button_unchecked'} />
      {text}
    </span>
  )
}

function Setting(props) {
  const { entry, draft, removing, revealed, highlight, onDraft } = props
  const changed = draft !== undefined
  const value = changed ? draft : entry.type === 'secret' ? '' : (entry.value ?? '')
  const tone = removing ? 'removing' : changed ? 'changed' : entry.state
  const kind = kindOf(entry)
  const inputId = `sw-input-${entry.key}`
  const restart = entry.applies?.length ? entry.applies.map((target) => RESTART_LABELS[target]?.label ?? target).join(' · ') : ''
  const mono = ['id', 'ids', 'number'].includes(entry.type)
  const on = ON_VALUES.has(String(value || entry.default || '').toLowerCase())

  return (
    <li id={`setting-${entry.key}`} className={`sw-row sw-row--${kind} sw-tone--${tone}${highlight ? ' is-highlight' : ''}`}>
      <div className="sw-row__name">
        <div className="sw-head">
          <label htmlFor={inputId}>{entry.label}</label>
          {entry.label !== entry.key && <code title={restart ? `Applies to: ${restart}` : undefined}>{entry.key}</code>}
          {(removing || changed || attention(entry)) && <StatusPill tone={tone} entry={entry} removing={removing} changed={changed} />}
        </div>
        {entry.description && <p>{withCode(entry.description)}</p>}
        <Extras entry={entry} changed={changed} onDraft={onDraft} />
      </div>
      <div className="sw-row__control">
        {kind === 'switch' ? (
          <Switch id={inputId} on={on} disabled={removing} onClick={() => onDraft(on ? 'off' : 'on')} />
        ) : kind === 'secret' ? (
          <input
            id={inputId}
            type="password"
            {...NOT_A_LOGIN}
            spellCheck={false}
            disabled={removing}
            placeholder={entry.set ? 'Saved · type to replace' : entry.generate ? 'Empty · generate one →' : 'Empty'}
            value={value}
            onChange={(event) => onDraft(event.target.value)}
          />
        ) : kind === 'long' ? (
          <textarea id={inputId} rows={4} disabled={removing} placeholder={entry.example || entry.default || ''} value={value} onChange={(event) => onDraft(event.target.value)} />
        ) : (
          <input
            id={inputId}
            type={entry.type === 'number' ? 'number' : entry.type === 'url' ? 'url' : 'text'}
            inputMode={entry.type === 'id' || entry.type === 'number' ? 'numeric' : undefined}
            autoComplete="off"
            spellCheck={false}
            disabled={removing}
            className={mono ? 'is-mono' : undefined}
            placeholder={entry.example || (entry.default ? `Default: ${entry.default}` : entry.type === 'id' ? '17–20 digit ID' : '')}
            value={value}
            onChange={(event) => onDraft(event.target.value)}
          />
        )}
        <Actions {...props} changed={changed} />
        {revealed !== undefined && <code className="sw-revealed">{revealed}</code>}
      </div>
    </li>
  )
}

/* Rows in panels, one for each group (`groupOf(entry)`: its title), in the order they come. */
function Groups({ entries, rowProps, groupOf = () => '' }) {
  const groups = new Map()
  for (const entry of entries) groups.set(groupOf(entry), [...(groups.get(groupOf(entry)) ?? []), entry])
  return [...groups].map(([title, list]) => (
    <section key={title} className="sw-group">
      {title && groups.size > 1 && <h2>{title}</h2>}
      <ul className="sw-list">
        {list.map((entry) => (
          <Setting key={entry.key} {...rowProps(entry)} />
        ))}
      </ul>
    </section>
  ))
}

/* ---------- workspace ---------- */

/**
 * `tab` / `onTabChange`: keep the open tab outside (the hub puts it in the address), optional.
 * `navTarget`: an element in the page's own navigation (the hub's sidebar) that gets the
 * section list, so there's one navigation; narrow screens keep the chips above the page.
 */
export default function SettingsWorkspace({ api, twoFactor: twoFactorOn, onLocked, extraTabs = [], initialTab = 'overview', tab: tabProp, onTabChange, navTarget = null }) {
  // A code shortly before (this login) is enough for a while: no field then.
  const twoFactor = useNeedsCode(twoFactorOn)
  const [data, setData] = useState(null)
  const [version, setVersion] = useState(0)
  const [ownTab, setOwnTab] = useState(initialTab)
  const wantedTab = tabProp ?? ownTab
  const setTab = onTabChange ?? setOwnTab
  const [highlight, setHighlight] = useState(null)
  const [drafts, setDrafts] = useState({})
  const [removing, setRemoving] = useState(() => new Set())
  const [revealed, setRevealed] = useState({})
  const [query, setQuery] = useState('')
  const [newName, setNewName] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(null)

  useEffect(() => {
    let active = true
    api
      .load()
      .then((next) => active && setData(next))
      .catch((loadError) => {
        if (!active) return
        if (loadError.locked) onLocked?.()
        else setError(loadError.message)
      })
    return () => {
      active = false
    }
  }, [version, api, onLocked])

  const keys = useMemo(() => data?.keys ?? [], [data])
  const needle = query.trim().toLowerCase()
  const pendingValues = Object.fromEntries(Object.entries(drafts).filter(([name, value]) => value !== undefined && !removing.has(name)))
  const changeCount = Object.keys(pendingValues).length + removing.size
  const codeOk = !twoFactor || cleanCode(code).length === 6
  const known = keys.filter((entry) => entry.known)
  const attentionList = known.filter(attention)

  const setDraft = (name, value) => {
    setError(null)
    setDrafts((current) => {
      const next = { ...current }
      if (value === undefined) delete next[name]
      else next[name] = value
      return next
    })
  }

  const toggleRemove = (name) =>
    setRemoving((current) => {
      const next = new Set(current)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })

  const jump = useCallback(
    (key) => {
      const entry = keys.find((item) => item.key === key)
      if (!entry) return
      setQuery('')
      setTab(entry.known ? entry.section : 'custom')
      setHighlight(key)
      requestAnimationFrame(() => document.getElementById(`setting-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
      setTimeout(() => setHighlight(null), 2200)
    },
    [keys, setTab],
  )

  async function guarded(run) {
    setBusy(true)
    setError(null)
    const typed = cleanCode(code)
    try {
      await run()
      afterTwoFactor(null, typed)
    } catch (actionError) {
      afterTwoFactor(actionError, typed)
      if (actionError.locked) onLocked?.()
      setError(actionError.message)
    } finally {
      setBusy(false)
    }
  }

  const save = () =>
    guarded(async () => {
      const result = await api.save(cleanCode(code), pendingValues, [...removing])
      setSaved(result)
      setDrafts({})
      setRemoving(new Set())
      setRevealed({})
      setNewName('')
      setCode('')
      setVersion((value) => value + 1)
    })

  function reveal(name) {
    if (revealed[name] !== undefined) {
      setRevealed(({ [name]: _hidden, ...rest }) => rest)
      return
    }
    if (!codeOk) {
      setError('Enter a fresh 2FA code in the bar at the bottom first.')
      return
    }
    guarded(async () => {
      const result = await api.reveal(cleanCode(code), name)
      setRevealed((current) => ({ ...current, [name]: result.value }))
      setCode('')
    })
  }

  const rowProps = (entry) => ({
    entry,
    draft: drafts[entry.key],
    removing: removing.has(entry.key),
    revealed: revealed[entry.key],
    canReveal: Boolean(data?.canReveal),
    highlight: highlight === entry.key,
    onDraft: (value) => setDraft(entry.key, value === (entry.type === 'secret' ? '' : (entry.value ?? '')) ? undefined : value),
    onToggleRemove: () => toggleRemove(entry.key),
    onReveal: () => reveal(entry.key),
  })

  if (!data) {
    return error ? <p className="bk-error">{error}</p> : <p className="bk-note">Loading settings…</p>
  }

  const custom = keys.filter((entry) => !entry.known)
  const validNewName = /^[A-Z][A-Z0-9_]*$/.test(newName) && !keys.some((entry) => entry.key === newName)
  const sectionCount = (id) => known.filter((entry) => entry.section === id && attention(entry)).length
  const changedIn = (id) => known.filter((entry) => entry.section === id && (drafts[entry.key] !== undefined || removing.has(entry.key))).length
  const setCount = known.filter((entry) => entry.state === 'set').length
  // A section that doesn't exist (old or mistyped link) shows the overview, never an empty page.
  const tab = wantedTab === 'overview' || wantedTab === 'custom' || data.sections.some((entry) => entry.id === wantedTab) || extraTabs.some((entry) => entry.id === wantedTab) ? wantedTab : 'overview'
  const section = data.sections.find((entry) => entry.id === tab)
  const extra = extraTabs.find((entry) => entry.id === tab)
  const results = needle ? keys.filter((entry) => `${entry.key} ${entry.label} ${entry.description}`.toLowerCase().includes(needle)) : []

  const tabs = [
    { id: 'overview', icon: 'space_dashboard', title: 'Overview', badge: attentionList.length },
    ...data.sections.map((entry) => ({ id: entry.id, icon: entry.icon, title: entry.title, badge: sectionCount(entry.id), changed: changedIn(entry.id) })),
    { id: 'custom', icon: 'data_object', title: 'Custom values', badge: 0, changed: custom.filter((entry) => drafts[entry.key] !== undefined || removing.has(entry.key)).length },
    ...extraTabs.map((entry) => ({ id: entry.id, icon: entry.icon, title: entry.title, badge: 0 })),
  ]

  const count = (list, word) => `${list} ${word}${list === 1 ? '' : 's'}`
  const [title, text] = needle
    ? [`${count(results.length, 'result')} for “${query.trim()}”`, 'Across every section.']
    : tab === 'overview'
      ? ['Settings', `${attentionList.length ? `${count(attentionList.length, 'setting')} to look at` : 'All set'}. ${setCount} of ${known.length} have a value, the rest are optional.`]
      : tab === 'custom'
        ? ['Custom values', 'Entries in .env that HomeSite doesn’t know (yet). They are never shown without 2FA.']
        : [(section ?? extra).title, section?.text]
  const featureTitle = (entry) => data.features.find((feature) => feature.id === entry.feature)?.title ?? 'General'

  const search = (
    <label className="sw-search">
      <Icon name="search" />
      <input type="search" placeholder="Search all settings…" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search all settings" />
    </label>
  )
  const tabList = (inSidebar) => (
        <div className={`sw-tabs__list${inSidebar ? ' sw-tabs__list--sidebar' : ''}`} role="tablist" aria-label="Settings sections">
          {tabs.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={!needle && tab === entry.id}
              className={`sw-tab${!needle && tab === entry.id ? ' is-active' : ''}`}
              onClick={() => {
                setQuery('')
                setTab(entry.id)
              }}
            >
              <Icon name={entry.icon} />
              <span>{entry.title}</span>
              {entry.changed > 0 && <span className="sw-dot" title="Unsaved changes" />}
              {entry.badge > 0 && <span className="sw-badge">{entry.badge}</span>}
            </button>
          ))}
        </div>
  )

  return (
    <div className={`sw${navTarget ? ' sw--docked' : ''}`}>
      {navTarget && createPortal(tabList(true), navTarget)}
      {navTarget ? (
        <div className="sw-top">
          <header>
            <h1>{title}</h1>
            {text && <p>{text}</p>}
          </header>
          {search}
          <nav className="sw-tabs sw-tabs--chips" aria-label="Settings sections">
            {tabList(false)}
          </nav>
        </div>
      ) : (
        <nav className="sw-tabs" aria-label="Settings sections">
          {search}
          {tabList(false)}
        </nav>
      )}

      <div className="sw-panel" role="tabpanel">
        {needle ? (
          <section className="sw-page">
            <Groups entries={results} rowProps={rowProps} groupOf={(entry) => data.sections.find((item) => item.id === entry.section)?.title ?? 'Custom values'} />
          </section>
        ) : tab === 'overview' ? (
          <section className="sw-page">
            {attentionList.length > 0 && (
              <section className="sw-group">
                <h2>Needs attention</h2>
                <ul className="sw-list">
                  {attentionList.map((entry) => (
                    <li key={entry.key}>
                      <button type="button" className={`sw-link sw-tone--${entry.state}`} onClick={() => jump(entry.key)}>
                        <span className="sw-link__text">
                          <strong>{entry.label}</strong>
                          <small>{withCode(entry.reason || entry.description)}</small>
                        </span>
                        <StatusPill tone={entry.state} entry={{ state: entry.state }} />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section className="sw-group">
              <h2>Features</h2>
              <ul className="sw-list sw-list--columns">
                {data.features.map((feature) => {
                  const tone = feature.inUse ? (feature.missing.length ? 'warn' : 'on') : 'off'
                  return (
                    <li key={feature.id}>
                      <button type="button" className="sw-link" onClick={() => jump(feature.missing[0] ?? feature.keys[0])}>
                        <span className="sw-link__text">
                          <strong>{feature.title}</strong>
                          <small>{tone === 'warn' ? `Missing ${feature.missing.join(', ')}` : feature.text}</small>
                        </span>
                        <span className={`sw-state sw-state--${tone}`}>{tone === 'on' ? 'On' : tone === 'warn' ? 'Incomplete' : 'Off'}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          </section>
        ) : section ? (
          <section className="sw-page" key={section.id}>
            <Groups entries={known.filter((entry) => entry.section === section.id)} rowProps={rowProps} groupOf={featureTitle} />
          </section>
        ) : tab === 'custom' ? (
          <section className="sw-page">
            <Groups entries={custom} rowProps={rowProps} />
            <section className="sw-group">
              <h2>Add a value</h2>
              <div className="sw-new">
                <input
                  className="is-mono"
                  placeholder="NEW_VALUE_NAME"
                  aria-label="Name"
                  value={newName}
                  onChange={(event) => setNewName(event.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_'))}
                />
                <input
                  type="password"
                  {...NOT_A_LOGIN}
                  placeholder="Value"
                  aria-label="Value"
                  disabled={!validNewName}
                  value={drafts[newName] ?? ''}
                  onChange={(event) => setDraft(newName, event.target.value || undefined)}
                />
              </div>
            </section>
          </section>
        ) : extra ? (
          <section className="sw-page">{extra.render()}</section>
        ) : null}
      </div>

      <div className={`sw-savebar${changeCount || error || saved ? ' is-visible' : ''}`} role="region" aria-label="Save changes">
        {changeCount > 0 ? (
          <>
            <span className="sw-savebar__count">
              <Icon name="edit_note" />
              {Object.keys(pendingValues).length > 0 && `${Object.keys(pendingValues).length} change${Object.keys(pendingValues).length === 1 ? '' : 's'}`}
              {Object.keys(pendingValues).length > 0 && removing.size > 0 && ' · '}
              {removing.size > 0 && `${removing.size} removal${removing.size === 1 ? '' : 's'}`}
            </span>
            {twoFactor && <CodeField value={code} onChange={setCode} />}
            <button
              type="button"
              className="bk-button bk-button--ghost"
              disabled={busy}
              onClick={() => {
                setDrafts({})
                setRemoving(new Set())
              }}
            >
              Discard
            </button>
            <button type="button" className="bk-button" disabled={busy || !codeOk} onClick={save}>
              <Icon name="save" />
              {busy ? 'Saving…' : 'Save'}
            </button>
          </>
        ) : saved ? (
          <>
            <span className="sw-savebar__count is-ok">
              <Icon name="task_alt" />
              Saved {[...saved.changed, ...saved.removed].length} setting(s).
              {saved.restart?.length > 0 && ' To apply them, restart:'}
            </span>
            {saved.restart?.map((target) => (
              <code key={target} className="sw-restart" title={RESTART_LABELS[target]?.label}>
                {RESTART_LABELS[target]?.command ?? target}
              </code>
            ))}
            <button type="button" className="sw-icon" title="Close" onClick={() => setSaved(null)}>
              <Icon name="close" />
            </button>
          </>
        ) : (
          twoFactor && <CodeField value={code} onChange={setCode} label="2FA code (for viewing)" />
        )}
        {error && (
          <p className="bk-error sw-savebar__error" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}
