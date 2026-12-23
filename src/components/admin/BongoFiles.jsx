import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import ImageViewer from '/src/components/ImageViewer'
import { FontSample, FontTile } from './BongoFont'
import { loadAssetFiles, textureUrl } from '/src/lib/bongo'

/* Every imported file as it is, with what uses it (hub → Bongo Cat → Files). */

const KINDS = [
  ['all', 'All'],
  ['skin', 'Skins'],
  ['hat', 'Accessories'],
  ['bongos', 'Bongos'],
  ['emote', 'Emojis'],
  ['theme', 'UI themes'],
  ['icon', 'Icons and effects'],
  ['font', 'Fonts'],
]
const PAGE = 120
const size = (bytes) => (bytes < 1024 ? `${bytes} B` : bytes < 1024 ** 2 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`)

/* file -> { kind, users: Set of names } */
function usesOf(catalog) {
  const uses = new Map()
  const add = (file, kind, name) => {
    if (!file) return
    if (!uses.has(file)) uses.set(file, { kind, users: new Set() })
    if (name) uses.get(file).users.add(name)
  }
  for (const item of [catalog.defaultSkin, ...catalog.items]) for (const file of Object.values(item.layers)) add(file, item.slot === 'consumable' ? 'emote' : item.slot, item.name)
  for (const theme of catalog.themes) for (const file of [theme.icon, ...Object.values(theme.parts).map((part) => part.file)]) add(file, 'theme', theme.name)
  for (const font of catalog.fonts) add(font.file, 'font')
  return uses
}

export default function BongoFiles({ catalog, headers }) {
  const [files, setFiles] = useState(null)
  const [error, setError] = useState(null)
  const [kind, setKind] = useState('all')
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(PAGE)
  const [open, setOpen] = useState(null)
  const close = useCallback(() => setOpen(null), [])

  useEffect(() => {
    let alive = true
    loadAssetFiles(headers)
      .then((answer) => {
        if (!alive) return
        const uses = usesOf(catalog)
        // The sheets the theme pieces are cut from have the game's own names.
        const kindOf = (name) => uses.get(name)?.kind ?? (name.startsWith('sactx-') ? 'theme' : 'icon')
        setFiles(answer.files.map((file) => ({ ...file, kind: kindOf(file.name), users: [...(uses.get(file.name)?.users ?? [])] })).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })))
      })
      .catch((reason) => alive && setError(reason.message))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per catalog
  }, [catalog])

  const found = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return (files ?? []).filter((file) => (kind === 'all' || file.kind === kind) && words.every((word) => file.name.toLowerCase().includes(word) || file.users.some((user) => user.toLowerCase().includes(word))))
  }, [files, kind, query])

  // More of them when the end of the list comes near.
  const endRef = useRef(null)
  const more = found.length > shown
  useEffect(() => {
    if (!more) return undefined
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setShown((current) => current + PAGE), { rootMargin: '600px' })
    observer.observe(endRef.current)
    return () => observer.disconnect()
  }, [more, shown])

  const filter = (change) => {
    change()
    setShown(PAGE)
  }
  return (
    <section className="bk-card">
      <div className="ba-tools">
        <label className="hub-search">
          <span className="material-symbols-outlined" aria-hidden="true">
            search
          </span>
          <input type="search" value={query} placeholder="File or cosmetic" aria-label="Search the files" onChange={(event) => filter(() => setQuery(event.target.value))} />
        </label>
        <div className="hub-segment ba-kinds" role="radiogroup" aria-label="Kind of file">
          {KINDS.map(([id, label]) => (
            <button key={id} type="button" role="radio" aria-checked={kind === id} className={kind === id ? 'is-active' : ''} onClick={() => filter(() => setKind(id))}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {error && (
        <p className="bk-error" role="alert">
          {error}
        </p>
      )}
      {files && (
        <p className="bk-note">
          {found.length.toLocaleString()} of {files.length.toLocaleString()} files, {size(found.reduce((sum, file) => sum + file.bytes, 0))}
        </p>
      )}
      <ul className="ba-tiles ba-tiles--files">
        {found.slice(0, shown).map((file) => {
          const url = textureUrl(catalog, file.name)
          const about = [file.name, file.users.join(', ')].filter(Boolean).join('\n')
          const inside = (
            <>
              {file.kind === 'font' ? <FontTile url={url} name={file.name} /> : <span className="ba-art"><img src={url} alt="" loading="lazy" draggable={false} /></span>}
              <span className="ba-name">{file.name}</span>
              <small>{size(file.bytes)}</small>
            </>
          )
          return (
            <li key={file.name}>
              <button type="button" className="ba-file" title={about} onClick={() => setOpen(file)}>
                {inside}
              </button>
            </li>
          )
        })}
      </ul>
      {files && !found.length && <p className="bk-note">No file like that.</p>}
      {more && <div ref={endRef} />}
      {open && (
        <ImageViewer
          src={textureUrl(catalog, open.name)}
          fileName={open.name}
          alt={open.name}
          caption={[open.name, size(open.bytes), open.users.length > 0 && `used by ${open.users.slice(0, 4).join(', ')}${open.users.length > 4 ? ` and ${open.users.length - 4} more` : ''}`].filter(Boolean).join(' · ')}
          onClose={close}
        >
          {open.kind === 'font' ? <FontSample url={textureUrl(catalog, open.name)} name={open.name} /> : null}
        </ImageViewer>
      )}
    </section>
  )
}
