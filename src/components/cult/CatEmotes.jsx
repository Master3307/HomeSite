import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { textureUrl } from '/src/lib/bongo'
import { aimSnowball, fireworks } from '/src/lib/catEffects'
import { isCalm } from '/src/lib/catMoves'
import { withoutDoubles } from '/src/lib/catEmoji'
import { effect, emote, emoteImage, loadArt } from '/src/lib/catProps'
import { customEmojiUrl, loadCatEmojis, parseCustomEmoji } from '/src/lib/emoji'
import '/src/styles/cat-emotes.css'

/*
 * The game's emojis and consumables, and the Discord server's own emojis, for the visitor: a button on the cat (or
 * its menu, CatMenu.jsx) opens a slim bar beside it (the pinned ones, the consumables, and all of them
 * with a search, where they are pinned and unpinned; a right click does it anywhere in the bar). The cat shows what's picked; a rocket starts from it, and a
 * snowball stays picked and is thrown at every click until it's picked again.
 */

const KEY = 'homesite:cat-pins'
/* Two rows (cat-emotes.css). */
const MOST = 14
const STARTERS = ['Paw Wave Emoji', 'Face Laugh Emoji', 'Face Love Emoji', 'Face Surprise Emoji', 'Face Upset Emoji', 'Face Angry Emoji', 'Paw Thumbs Up Emoji']
/* The kinds in this order (the first word of the item's name), anything else after them. */
const KINDS = ['Face', 'Cats', 'Paw', 'Heart', 'Mark', 'Symbol']

const readPins = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY))
    return Array.isArray(saved) ? saved.filter((entry) => typeof entry === 'string').slice(0, MOST) : STARTERS
  } catch {
    return STARTERS
  }
}
/* An emoji of the Discord server as an entry of the bar; it's pinned by its markup, the game's by their name. */
const customItem = ({ id, name, animated }) => ({ id: `<${animated ? 'a' : ''}:${name}:${id}>`, slot: 'custom', name, url: customEmojiUrl({ id, animated }) })
const pinOf = (item) => (item.slot === 'custom' ? item.id : item.name)
const labelOf = (name) => name.replace(/ (Emoji|Consumable)$/, '').replace(/^(Face|Cats|Paw|Mark|Symbol|Food|Nature|Object|Flag|Animal) /, '')
const rankOf = ({ name }) => (KINDS.indexOf(name.split(' ')[0]) + KINDS.length + 1) % (KINDS.length + 1)

/* A ring until it's there (after a moment, so cached ones never flash it). */
function Picture({ src }) {
  const [ready, setReady] = useState(false)
  return (
    <>
      {!ready && <span className="page-loading__spinner" aria-hidden="true" />}
      <img src={src} alt="" draggable={false} loading="lazy" style={ready ? undefined : { opacity: 0 }} ref={(image) => image?.complete && setReady(true)} onLoad={() => setReady(true)} onError={() => setReady(true)} />
    </>
  )
}

const REACTIONS = ['Face Surprise Emoji', 'Face Cold Emoji', 'Face Mad Emoji']

export default function CatEmotes({ catalog, parts, bubble, pose, name }) {
  const { t } = useTranslation('lobby-cat')
  const [open, setOpen] = useState(false)
  const [all, setAll] = useState(false)
  const [query, setQuery] = useState('')
  const [pins, setPins] = useState(readPins)
  const [pinning, setPinning] = useState(false)
  // null: still on their way.
  const [custom, setCustom] = useState(null)
  const [place, setPlace] = useState(null)
  // The snowball stays picked until it's picked again.
  const [locked, setLocked] = useState(false)
  const buttonRef = useRef(null)
  const barRef = useRef(null)

  const { emotes, consumables } = useMemo(
    () => ({
      emotes: catalog.items.filter((item) => item.slot === 'emote').sort((a, b) => rankOf(a) - rankOf(b)),
      consumables: catalog.items.filter((item) => item.slot === 'consumable'),
    }),
    [catalog],
  )
  const quick = pins
    .map((entry) => {
      const own = parseCustomEmoji(entry)
      return own ? customItem(own) : emotes.find((item) => item.name === entry)
    })
    .filter(Boolean)
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const found = [...emotes, ...(custom ?? [])].filter((item) => words.every((word) => [item.name, ...(item.aliases ?? [])].some((text) => text.toLowerCase().includes(word))))

  // The first place where all of it fits and the speech bubble stays free: beside the cat, under the bubble, below or above the cat.
  useLayoutEffect(() => {
    if (!open) return
    const cat = barRef.current.parentElement.getBoundingClientRect()
    const { offsetWidth: width, offsetHeight: height } = barRef.current
    // Below the page's title.
    const [top, right, bottom] = [64, document.documentElement.clientWidth - 8, window.innerHeight - 8]
    // What it lives in is wider than the cat.
    const den = barRef.current.closest('.cat-home--cozy')?.getBoundingClientRect() ?? cat
    const beside = { right: Math.max(cat.right + 24, den.right + 8), left: Math.min(cat.left - 24, den.left - 8) - width }
    const middle = Math.max(8, Math.min(cat.left + cat.width / 2 - width / 2, right - width))
    // The bubble's lower edge is at 38 % of the cat's height (LobbyCat.css), and it grows upwards.
    const under = cat.bottom - cat.height * 0.38 + 10
    const below = cat.bottom + cat.width * 0.42 + 12
    const free = ['right', 'left'].filter((way) => way !== bubble)
    const spots = [
      ...free.map((way) => [beside[way], bubble === 'above' ? cat.top + 8 : Math.max(top, Math.min(cat.top + 8, bottom - height))]),
      ...(beside[bubble] === undefined ? [] : [[beside[bubble], under]]),
      [middle, below],
      [middle, cat.top - height - 120],
    ]
    const [x, y] = spots.find(([left, from]) => left >= 8 && left + width <= right && from >= top && from + height <= bottom) ?? [middle, Math.max(top, Math.min(below, bottom - height))]
    setPlace({ left: x - cat.left, top: y - cat.top })
  }, [open, all, bubble, pinning, quick.length])

  useEffect(() => {
    if (!open) return undefined
    const away = (event) => !event.target.closest?.('.cat-emotes, .cat-button--emotes, .cat-aim') && setOpen(false)
    const onKey = (event) => {
      if (event.key !== 'Escape' || document.querySelector('.cat-aim')) return
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', away, true)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => {
    if (!all) return undefined
    let here = true
    loadCatEmojis().then((list) => here && setCustom(withoutDoubles(list, emotes.map((item) => item.name)).map(customItem)))
    return () => {
      here = false
    }
  }, [all, emotes])

  if (!emotes.length) return null

  function toggle() {
    // Another tab may have changed them.
    setPins(readPins())
    setAll(false)
    setPinning(false)
    setQuery('')
    setPlace(null)
    setOpen(!open)
  }
  function pin(item) {
    const name = pinOf(item)
    const next = pins.includes(name) ? pins.filter((entry) => entry !== name) : [...quick.map(pinOf), name]
    if (next.length > MOST) return
    setPins(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      // storage blocked: this visit only
    }
  }
  async function use(item) {
    const { cat, stage } = parts()
    if (!stage) return
    if (item.slot === 'custom') return emoteImage(stage, item.url).catch(() => {})
    // One for each click; several at once are the cat's own feelings.
    if (item.slot === 'emote') return emote(stage, item.name, { count: 1 })
    const [needs, start] = /rocket/i.test(item.name) ? ['Trail', () => fireworks(cat, stage, { count: 1, tap: pose })] : /snowball/i.test(item.name) ? ['SnowballSplat', () => (loadArt(...REACTIONS), aimSnowball(cat, stage, setLocked))] : []
    // Not animated (reduced motion, or its pictures aren't imported): just shown.
    if (!needs || isCalm() || !(await effect(needs)).length) return emote(stage, item.name, { count: 1 })
    start()
  }
  const entry = (item) => {
    const consumable = item.slot === 'consumable'
    const pinned = !consumable && pins.includes(pinOf(item))
    const label = labelOf(item.name)
    const pressed = consumable ? (/snowball/i.test(item.name) ? locked : undefined) : pinning ? pinned : undefined
    return (
      <button
        key={item.id}
        type="button"
        className={`cat-emotes__item${pinning && pinned ? ' is-pinned' : ''}`}
        title={pinning && !consumable ? t(pinned ? 'ui.unpinEmote' : 'ui.pinEmote', { emoji: label }) : label}
        aria-label={label}
        aria-pressed={pressed}
        disabled={pinning && !pinned && (consumable || quick.length >= MOST)}
        onClick={() => (pinning ? pin(item) : use(item))}
        onContextMenu={(event) => {
          event.preventDefault()
          event.stopPropagation()
          if (!consumable) pin(item)
        }}
      >
        <Picture src={item.url ?? textureUrl(catalog, (consumable && item.layers.icon) || item.layers.sprite)} />
      </button>
    )
  }

  return (
    <>
      <button ref={buttonRef} type="button" className="cat-button cat-button--emotes" onClick={toggle} aria-expanded={open} title={t('ui.emotes', { name })} aria-label={t('ui.emotes', { name })}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M8.2 14.2a4.4 4.4 0 0 0 7.6 0M9 9.6v.2M15 9.6v.2" />
        </svg>
      </button>
      {open && (
        <div ref={barRef} className="cat-emotes" role="group" aria-label={t('ui.emotes', { name })} style={place ?? { visibility: 'hidden' }}>
          <div className="cat-emotes__quick">
            {quick.length > 0 && <div className="cat-emotes__pins">{quick.map(entry)}</div>}
            {quick.length > 0 && consumables.length > 0 && <span className="cat-emotes__line" />}
            {consumables.map(entry)}
            <button type="button" className="cat-emotes__item cat-emotes__more" onClick={() => (setAll(!all), setPinning(false))} aria-expanded={all} title={t('ui.allEmotes')} aria-label={t('ui.allEmotes')}>
              <span className="material-symbols-outlined" aria-hidden="true">
                expand_more
              </span>
            </button>
          </div>
          {all && (
            <>
              <div className="cat-emotes__tools">
                <input className="cat-emotes__search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('ui.searchEmotes')} aria-label={t('ui.searchEmotes')} />
                <button type="button" className="cat-emotes__item" onClick={() => setPinning(!pinning)} aria-pressed={pinning} title={t('ui.pinEmotes')} aria-label={t('ui.pinEmotes')}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M9 4h6l-.8 6.2 3.3 3.3v1.5h-11v-1.5l3.3-3.3zM12 15v5.5" />
                  </svg>
                </button>
              </div>
              {pinning && <p className="cat-emotes__hint">{t(quick.length >= MOST ? 'ui.pinsFull' : 'ui.pinHint')}</p>}
              <div className="cat-emotes__all">{found.map(entry)}{!custom && <span className="cat-emotes__loading page-loading__spinner" role="status" aria-label={t('common:loading')} />}{!found.length && custom && <p>{t('ui.noEmotes')}</p>}</div>
            </>
          )}
        </div>
      )}
    </>
  )
}
