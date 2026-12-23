import { useEffect, useState } from 'react'

import { textureUrl } from '/src/lib/bongo'

/*
 * What an import changes (before it's installed) or changed (its history):
 * cosmetics, UI themes and files as pictures, changed ones with their old
 * picture next to the new one when both are there.
 */

const SLOTS = { skin: 'Skin', hat: 'Accessory', bongos: 'Bongos', emote: 'Emoji', consumable: 'Consumable' }
const FIRST = 48
const isFont = (name) => /\.(ttf|otf)$/i.test(name)
const pictureOf = (files) => files?.icon ?? files?.sprite ?? files?.left ?? Object.values(files ?? {})[0]
export const count = (number, one, many = `${one}s`) => `${number.toLocaleString()} ${number === 1 ? one : many}`

/* `src`: an address, or a file picked on this computer. */
function Art({ src }) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    if (!src || typeof src === 'string') return undefined
    const own = URL.createObjectURL(src)
    setUrl(own)
    return () => URL.revokeObjectURL(own)
  }, [src])
  const shown = typeof src === 'string' ? src : url
  return <span className="ba-art">{shown && <img src={shown} alt="" loading="lazy" draggable={false} />}</span>
}

function Tiles({ title, tiles, open = true }) {
  const [all, setAll] = useState(false)
  const [shown, setShown] = useState(open)
  if (!tiles.length) return null
  return (
    <details className="ba-group" open={open} onToggle={(event) => setShown(event.currentTarget.open)}>
      <summary>
        {title} <small>{tiles.length.toLocaleString()}</small>
      </summary>
      {shown && (
        <ul className="ba-tiles">
          {(all ? tiles : tiles.slice(0, FIRST)).map(({ key, name, meta, before, after, font }) => (
            <li key={key} className={before ? 'is-pair' : undefined} title={name}>
              <span className="ba-pair">
                {before && (
                  <>
                    <Art src={before} />
                    <span className="material-symbols-outlined" aria-label="now">
                      arrow_forward
                    </span>
                  </>
                )}
                {font ? <span className="ba-art ba-art--font">Aa</span> : <Art src={after} />}
              </span>
              <span className="ba-name">{name}</span>
              {meta && <small>{meta}</small>}
            </li>
          ))}
        </ul>
      )}
      {shown && !all && tiles.length > FIRST && (
        <button type="button" className="bk-link" onClick={() => setAll(true)}>
          Show all {tiles.length.toLocaleString()}
        </button>
      )}
    </details>
  )
}

/** Before installing: `changes` and `fileOf` from compareAssets (lib/bongo.js). */
export function PlannedChanges({ catalog, changes, fileOf }) {
  const old = (file) => (file && !isFont(file) ? textureUrl(catalog, file) : null)
  const item = (entry) => {
    const [now, was] = [pictureOf(entry.files), pictureOf(entry.old?.layers)]
    return { key: entry.id, name: entry.name, meta: entry.old && entry.old.name !== entry.name ? `was ${entry.old.name}` : SLOTS[entry.slot], before: old(was), after: fileOf(now) }
  }
  const theme = (entry) => ({ key: entry.id, name: entry.name, before: old(entry.old?.icon), after: entry.icon ? fileOf(entry.icon) : null })
  const file = (before) => (name) => ({ key: name, name, before: before ? old(name) : null, after: fileOf(name), font: isFont(name) })
  return (
    <>
      <Tiles title="New cosmetics" tiles={changes.items.added.map(item)} />
      <Tiles title="Changed cosmetics" tiles={changes.items.updated.map(item)} />
      <Tiles title="New UI themes" tiles={changes.themes.added.map(theme)} />
      <Tiles title="Changed UI themes" tiles={changes.themes.updated.map(theme)} />
      <Tiles title="New files" tiles={changes.files.added.map(file(false))} open={false} />
      <Tiles title="Changed files" tiles={changes.files.changed.map(file(true))} open={false} />
    </>
  )
}

/** One import of the history. Imports from before the lists were kept only know their new cosmetics (`addedAt`). */
export function PastChanges({ catalog, entry }) {
  const { changes } = entry
  const item = (id) => {
    const found = catalog.byId.get(id)
    return found && { key: id, name: found.name, meta: SLOTS[found.slot], after: textureUrl(catalog, pictureOf(found.layers)) }
  }
  const theme = (id) => {
    const found = catalog.themes.find((candidate) => candidate.id === id)
    return found && { key: id, name: found.name, after: found.icon ? textureUrl(catalog, found.icon) : null }
  }
  const file = (name) => ({ key: name, name, after: textureUrl(catalog, name), font: isFont(name) })
  const added = changes?.items.added ?? catalog.items.filter((candidate) => candidate.addedAt === entry.at).map((candidate) => candidate.id)
  const list = (ids, tile) => (ids ?? []).map(tile).filter(Boolean)
  return (
    <>
      <Tiles title="New cosmetics" tiles={list(added, item)} />
      <Tiles title="Changed cosmetics" tiles={list(changes?.items.updated, item)} />
      <Tiles title="New UI themes" tiles={list(changes?.themes.added, theme)} />
      <Tiles title="Changed UI themes" tiles={list(changes?.themes.updated, theme)} />
      <Tiles title="New files" tiles={list(changes?.files.added, file)} open={false} />
      <Tiles title="Changed files" tiles={list(changes?.files.changed, file)} open={false} />
      {changes?.files.removed.length > 0 && <p className="bk-note">No longer needed: {changes.files.removed.join(', ')}</p>}
      {changes?.files.more > 0 && <p className="bk-note">{count(changes.files.more, 'more file')} not listed.</p>}
      {!changes && <p className="bk-note">This import is from before changed cosmetics and files were written down.</p>}
    </>
  )
}
