import { useEffect, useRef, useState } from 'react'

import OutfitPicker from '/src/components/bongo/OutfitPicker'
import { useAccountSettings } from '/src/lib/accountSettings'
import { cancelImport, changeWardrobe, compareAssets, inspectFolder, installAssets, loadAssetStatus, loadCatalog, loadLobbyStyle, removeAssets } from '/src/lib/bongo'
import { formatLocal } from '/src/lib/fdcTime'
import { useUrlParam } from '/src/lib/urlState'
import { PastChanges, PlannedChanges, count } from './BongoChanges'
import BongoFiles from './BongoFiles'
import '/src/styles/backup.css'
import '/src/styles/bongo-assets.css'

/*
 * Settings → Bongo Cat assets: what is installed, importing the game's
 * files (AssetRipper) after a look at what would change, what earlier
 * imports changed, trying on every cosmetic, and the files themselves.
 * Part of the hub's settings.
 * `getHeaders()`: extra auth headers, optional (the hub login is the cookie).
 */

const ASSETRIPPER = 'https://github.com/AssetRipper/AssetRipper/releases'
const FACTS = [
  ['skin', 'pets', 'Skins'],
  ['hat', 'styler', 'Accessories'],
  ['bongos', 'album', 'Bongos'],
  ['emote', 'mood', 'Emojis'],
  ['themes', 'palette', 'UI themes'],
  ['fonts', 'text_fields', 'Fonts'],
]
const VIEWS = [
  ['', 'Assets'],
  ['cosmetics', 'Cosmetics'],
  ['files', 'Files'],
]

function Guide({ open }) {
  return (
    <details className="ba-group ba-guide" open={open}>
      <summary>How to get the files out of the game</summary>
      <ol className="bk-steps">
        <li>
          Download <a href={ASSETRIPPER} target="_blank" rel="noreferrer">AssetRipper</a> for your system and start it. It opens a page in your browser.
        </li>
        <li>
          <strong>File → Open Folder</strong>: the game's folder, e.g. <code>Steam/steamapps/common/BongoCat</code> (Steam: right-click Bongo Cat → Manage → Browse local files).
        </li>
        <li>
          <strong>Export → Export All Files</strong> into an empty folder, as a “Unity project”.
        </li>
        <li>Pick that folder here. Only the pictures and fonts the site needs are sent, after a game update only what changed.</li>
      </ol>
    </details>
  )
}

function Progress({ progress }) {
  const known = progress.total > 0
  return (
    <div className="bk-progress" role="status">
      <span>
        <strong>{progress.step}…</strong> {known && `${progress.done.toLocaleString()} / ${progress.total.toLocaleString()}`}
      </span>
      <div className={`bk-progress__bar${known ? '' : ' bk-progress__bar--busy'}`}>
        <span style={known ? { width: `${(100 * progress.done) / progress.total}%` } : undefined} />
      </div>
    </div>
  )
}

/* Picking a folder, what it would change, installing it. */
function Import({ catalog, status, headers, onDone }) {
  const [compared, setCompared] = useState(null)
  const [progress, setProgress] = useState(null)
  const [report, setReport] = useState(null)
  const [error, setError] = useState(null)
  const abortRef = useRef(null)
  const inputRef = useRef(null)
  const comparedRef = useRef(null)

  const keep = (next) => {
    comparedRef.current = next
    setCompared(next)
  }
  const drop = () => {
    if (comparedRef.current) cancelImport(comparedRef.current, headers)
    keep(null)
  }
  useEffect(
    () => () => {
      abortRef.current?.abort()
      if (comparedRef.current) cancelImport(comparedRef.current, headers)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- when leaving
    [],
  )

  async function run(step, work) {
    const controller = new AbortController()
    abortRef.current = controller
    setError(null)
    setProgress({ step, done: 0, total: 0 })
    try {
      await work({ headers, onProgress: setProgress, signal: controller.signal })
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason.message)
    } finally {
      setProgress(null)
      abortRef.current = null
    }
  }

  function pick(event) {
    const folder = inspectFolder(event.target.files ?? [])
    event.target.value = ''
    setReport(null)
    drop()
    if (folder.problem) return setError(folder.problem)
    return run('Reading the folder', async (options) => {
      const next = await compareAssets(folder, catalog, options)
      if (options.signal.aborted) cancelImport(next, headers)
      else keep(next)
    })
  }

  const install = () =>
    run('Starting', async (options) => {
      const ready = comparedRef.current
      // Whatever happens, the server forgets this comparison.
      keep(null)
      setReport(await installAssets(ready, options))
      await onDone()
    })

  const changes = compared?.changes
  const cosmetics = changes ? changes.items.added.length + changes.items.updated.length + changes.themes.added.length + changes.themes.updated.length : 0
  const same = changes && !cosmetics && !compared.plan.upload.length
  return (
    <section className="bk-card">
      <header>
        <div>
          <h2>{status.imported ? 'Update' : 'Import'}</h2>
          <p>Pick a folder exported from the game. You see what changes before anything is installed.</p>
        </div>
      </header>
      <Guide key={String(status.imported)} open={!status.imported} />
      <input ref={inputRef} type="file" webkitdirectory="" directory="" multiple hidden onChange={pick} />
      {!compared && (
        <div className="bk-actions">
          <button type="button" className="bk-button" disabled={Boolean(progress)} onClick={() => inputRef.current?.click()}>
            <span className="material-symbols-outlined" aria-hidden="true">
              folder_open
            </span>
            Pick the export folder
          </button>
          {progress && (
            <button type="button" className="bk-button bk-button--ghost" onClick={() => abortRef.current?.abort()}>
              Cancel
            </button>
          )}
        </div>
      )}
      {progress && <Progress progress={progress} />}
      {changes && !progress && (
        <div className="ba-changes">
          <p className="bk-note">
            {same
              ? 'This folder is the same as what is installed.'
              : `${count(changes.items.added.length, 'new cosmetic')}, ${changes.items.updated.length.toLocaleString()} changed, ${count(changes.themes.added.length, 'new UI theme')}, ${count(compared.plan.upload.length, 'file')} to send.`}
            {changes.kept.length > 0 && ` ${count(changes.kept.length, 'cosmetic')} no longer in the game ${changes.kept.length === 1 ? 'stays' : 'stay'} available.`}
          </p>
          {/* The first import: all of it is new. */}
          {catalog && <PlannedChanges catalog={catalog} changes={changes} fileOf={compared.fileOf} />}
          <div className="bk-actions">
            <button type="button" className={`bk-button${same ? ' bk-button--ghost' : ''}`} onClick={install}>
              <span className="material-symbols-outlined" aria-hidden="true">
                upload
              </span>
              {same ? 'Install anyway' : 'Install'}
            </button>
            <button type="button" className="bk-button bk-button--ghost" onClick={drop}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {report && (
        <p className="bk-success" role="status">
          Done: {count(report.added, 'new cosmetic')}, {report.updated} changed, {count(report.changedFiles, 'file')} written.
          {report.skipped ? ` ${count(report.skipped, 'cosmetic')} left out because pictures are missing (${report.skippedItems.join(', ')}).` : ''}
        </p>
      )}
      {error && (
        <p className="bk-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}

function HistoryEntry({ catalog, entry }) {
  const [open, setOpen] = useState(false)
  return (
    <li>
      <details className="ba-import" onToggle={(event) => event.target === event.currentTarget && setOpen(event.currentTarget.open)}>
        <summary>
          <strong>{formatLocal(entry.at)}</strong>
          <small>{entry.label}</small>
          <span>{[entry.added && `${entry.added} new`, entry.updated && `${entry.updated} changed`, entry.changedFiles && count(entry.changedFiles, 'file')].filter(Boolean).join(', ')}</span>
        </summary>
        {open && <PastChanges catalog={catalog} entry={entry} />}
      </details>
    </li>
  )
}

function History({ catalog, history }) {
  const real = history.filter((entry) => entry.added || entry.updated || entry.changedFiles)
  if (!real.length) return null
  const without = history.length - real.length
  return (
    <section className="bk-card">
      <h2>What changed</h2>
      <ul className="ba-history">
        {real.map((entry) => (
          <HistoryEntry key={entry.at} catalog={catalog} entry={entry} />
        ))}
      </ul>
      {without > 0 && <p className="bk-note">{count(without, 'other import')} changed nothing.</p>}
    </section>
  )
}

/* Every skin, accessory and bongos, to try on and put on a cat. */
function Cosmetics({ catalog }) {
  const { prefs, setPrefs } = useAccountSettings()
  const [outfit, setOutfit] = useState(null)
  const [note, setNote] = useState(null)
  useEffect(() => {
    let alive = true
    loadLobbyStyle()
      .catch(() => null)
      .then((style) => alive && setOutfit(prefs.catOutfit ?? style?.outfit ?? { skin: null, hat: null, bongos: null }))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only what it starts with
  }, [])
  if (!outfit) return null

  const wearAtCult = () =>
    changeWardrobe({ action: 'wear', outfit })
      .then(({ current }) => {
        window.dispatchEvent(new CustomEvent('homesite:lobby-style', { detail: current }))
        setNote({ text: 'The lobby cat wears it.' })
      })
      .catch((reason) => setNote({ error: true, text: reason.message }))
  return (
    <section className="bk-card">
      <div className="bongo-ui bw ba-wardrobe">
        <OutfitPicker
          catalog={catalog}
          value={outfit}
          onChange={(next) => {
            setOutfit(next)
            setNote(null)
          }}
        >
          <button type="button" className="bongo-button bw-wear" onClick={wearAtCult}>
            Wear it on /cult
          </button>
          <button
            type="button"
            className="bongo-button bongo-button--quiet bw-wear"
            onClick={() => {
              setPrefs({ catOutfit: outfit })
              setNote({ text: 'Your own cat wears it everywhere else.' })
            }}
          >
            Only on my own cat
          </button>
          {note && (
            <p className={note.error ? 'bk-error' : 'bw-desc'} role="status">
              {note.text}
            </p>
          )}
        </OutfitPicker>
      </div>
    </section>
  )
}

export default function BongoAssetsCard({ getHeaders = () => ({}) }) {
  const [status, setStatus] = useState(null)
  const [catalog, setCatalog] = useState(null)
  const [error, setError] = useState(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [param, setView] = useUrlParam('view')

  const refresh = async (fresh = true) => {
    const [next, items] = await Promise.all([loadAssetStatus(getHeaders()), loadCatalog({ fresh })])
    setStatus(next)
    setCatalog(items)
  }
  useEffect(() => {
    refresh(false).catch((reason) => setError(reason.message))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function remove() {
    setError(null)
    try {
      await removeAssets(getHeaders())
      setConfirmRemove(false)
      setView(null)
      await refresh()
    } catch (reason) {
      setError(reason.message)
    }
  }

  const view = catalog && VIEWS.some(([id]) => id === param) ? param : ''
  return (
    <div className="as-backup">
      {catalog && (
        <div className="hub-segment hub-segment--large" role="tablist" aria-label="Bongo Cat">
          {VIEWS.map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={view === id} className={view === id ? 'is-active' : ''} onClick={() => setView(id || null)}>
              {label}
            </button>
          ))}
        </div>
      )}
      {error && (
        <p className="bk-error" role="alert">
          {error}
        </p>
      )}
      {view === 'cosmetics' && <Cosmetics catalog={catalog} />}
      {view === 'files' && <BongoFiles catalog={catalog} headers={getHeaders()} />}
      {view === '' && status && (
        <>
          <section className="bk-card">
            <header>
              <div>
                <p>The lobby cat, the cat designer and FDC designs are drawn with the game's own pictures, from your copy of Bongo Cat. Without them the cat stays hidden and FDC options need an image.</p>
              </div>
            </header>
            {status.imported ? (
              <>
                <ul className="bk-groups">
                  {FACTS.filter(([key]) => status.counts?.[key]).map(([key, icon, label]) => (
                    <li key={key}>
                      <span className="material-symbols-outlined" aria-hidden="true">
                        {icon}
                      </span>
                      <strong>{label}</strong>
                      <span />
                      <span className="bk-groups__size">{status.counts[key].toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
                <p className="bk-note bk-note--sum">
                  <strong>{count(status.textures, 'file')}</strong>
                  <span>Last updated {formatLocal(status.updatedAt)}</span>
                </p>
              </>
            ) : (
              <p className="bk-warning bk-warning--plain">Nothing imported yet.</p>
            )}
          </section>
          <Import catalog={catalog} status={status} headers={getHeaders()} onDone={refresh} />
          {catalog && <History catalog={catalog} history={status.history ?? []} />}
          {status.imported && (
            <div className="bk-actions ba-remove">
              {confirmRemove ? (
                <>
                  <p className="bk-warning bk-warning--plain">Remove everything imported? The lobby cat is gone until you import again. FDC pictures already made stay.</p>
                  <button type="button" className="bk-button bk-button--danger" onClick={remove}>
                    Remove
                  </button>
                  <button type="button" className="bk-button bk-button--ghost" onClick={() => setConfirmRemove(false)}>
                    Keep
                  </button>
                </>
              ) : (
                <button type="button" className="bk-link" onClick={() => setConfirmRemove(true)}>
                  Remove the assets
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
