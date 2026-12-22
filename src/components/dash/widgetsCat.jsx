import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'

import { updateWidgetOptions } from '../../lib/dashSettings.js'
import ImageViewer from '../ImageViewer.jsx'
import { CopyButton, Icon, Section, Tabs } from './detailParts.jsx'
import { Empty, LoadError, Loading, fetchJson, useRemote } from './kit.jsx'
import '../../styles/cat-widget.css'

/*
 * A random cat: pictures and GIFs from thecatapi.com, with a theme from
 * cataas.com (its pictures have tags), facts from catfact.ninja. The ones
 * already seen stay for going back; favourites are kept in the widget.
 */

const THEMES = ['any', 'kitten', 'cute', 'sleeping', 'funny', 'orange', 'black', 'white', 'fluffy', 'loaf', 'box', 'angry', 'christmas']
const KINDS = ['all', 'photo', 'gif']
const MAX_FAVOURITES = 100
const HOSTS = /^https:\/\/(cdn2\.thecatapi\.com|cataas\.com)\//
const shuffled = (list) => list.map((item) => [Math.random(), item]).sort((a, b) => a[0] - b[0]).map(([, item]) => item)

/* About ten at once, so that the next one is there when it's asked for. */
async function loadCats({ source, theme, kind }, signal) {
  let cats
  if (source === 'cataas' || theme !== 'any') {
    const tags = [kind === 'gif' && 'gif', theme !== 'any' && theme].filter(Boolean).join()
    // without a tag there's no random order: a random page of its about 2000
    const address = `https://cataas.com/api/cats?limit=100${tags ? `&tags=${encodeURIComponent(tags)}` : `&skip=${Math.floor(Math.random() * 1900)}`}`
    cats = shuffled(await fetchJson(address, { signal }))
      .filter((cat) => kind !== 'photo' || cat.mimetype !== 'image/gif')
      .map((cat) => ({ url: `https://cataas.com/cat/${encodeURIComponent(cat.id)}`, tags: (cat.tags ?? []).filter((tag) => tag !== 'cat').slice(0, 8) }))
  } else {
    const types = { gif: '&mime_types=gif', photo: '&mime_types=jpg,png' }[kind] ?? ''
    cats = (await fetchJson(`https://api.thecatapi.com/v1/images/search?limit=10${types}`, { signal })).map((cat) => ({ url: cat.url, tags: [] }))
  }
  return cats.filter((cat) => HOSTS.test(cat.url)).slice(0, 10)
}

/* ---------- the ones seen in this visit: shared by the widget and its details ---------- */

const trails = new Map()
const listeners = new Set()
let version = 0
const subscribe = (listener) => (listeners.add(listener), () => listeners.delete(listener))
function setTrail(key, trail) {
  trails.set(key, trail)
  version += 1
  listeners.forEach((listener) => listener())
}

function useCat(widget) {
  const { options } = widget
  const theme = THEMES.includes(options.theme) ? options.theme : 'any'
  const kind = KINDS.includes(options.kind) ? options.kind : 'all'
  const source = options.source === 'cataas' ? 'cataas' : 'thecatapi'
  const favourites = (Array.isArray(options.favourites) ? options.favourites : []).filter((url) => HOSTS.test(url))
  const onlyFavourites = options.from === 'favourites' && favourites.length > 0
  const key = `${widget.id}:${onlyFavourites ? 'favourites' : `${source}:${theme}:${kind}`}`
  const { data, error, reload } = useRemote(`cats:${key}`, async (signal) => ({ cats: onlyFavourites ? shuffled(favourites).map((url) => ({ url, tags: [] })) : await loadCats({ source, theme, kind }, signal) }), { refresh: Math.max(1, Number(options.refresh) || 60) * 60 })
  useSyncExternalStore(subscribe, () => version)
  const trail = trails.get(key) ?? { list: [], at: 0, from: null }
  useEffect(() => {
    const now = trails.get(key) ?? { list: [], at: 0 }
    // the same answer again, seen by the widget and by its details
    if (!data?.cats.length || now.list.some((cat) => cat.url === data.cats[0].url)) return
    const seen = now.list.slice(0, now.at + 1).slice(-60)
    setTrail(key, { list: [...seen, ...data.cats], at: seen.length })
  }, [key, data])
  const cat = trail.list[trail.at] ?? null
  const coming = trail.list[trail.at + 1]?.url
  useEffect(() => {
    if (coming) new Image().src = coming
  }, [coming])
  const liked = Boolean(cat) && favourites.includes(cat.url)
  const misses = useRef(0)
  const next = () => (trail.at < trail.list.length - 1 ? setTrail(key, { ...trail, at: trail.at + 1 }) : reload())
  const show = (url) => {
    const list = [...trail.list.slice(0, trail.at + 1), { url, tags: [] }, ...trail.list.slice(trail.at + 1)]
    setTrail(key, { list, at: trail.at + 1 })
  }
  return {
    cat,
    error,
    empty: Boolean(data) && !data.cats.length,
    reload,
    favourites,
    liked,
    theme,
    kind,
    show,
    canGoBack: trail.at > 0,
    back: () => trail.at > 0 && setTrail(key, { ...trail, at: trail.at - 1 }),
    next,
    // a picture that's gone is skipped, but not without end when none loads
    onMiss: () => (misses.current += 1) <= 5 && next(),
    onSeen: () => {
      misses.current = 0
    },
    like: () => updateWidgetOptions(widget.id, { favourites: liked ? favourites.filter((url) => url !== cat.url) : [cat.url, ...favourites].slice(0, MAX_FAVOURITES) }),
  }
}

const FACTS = 'https://catfact.ninja/fact?max_length=180'
// Some of its facts are no fun next to a cute picture.
const GRIM = /\b(eat(en|ing)? (cats?|in)|kill|die[sd]?|dying|dead|death|slaughter|burn(ed|t)|hanged|sacrific|euthan|cancer|poison|toxic)/i
async function loadFact(signal) {
  for (let tries = 1; ; tries++) {
    const data = await fetchJson(FACTS, { signal })
    if (tries === 5 || !GRIM.test(data?.fact)) return data
  }
}
function CatFact({ widget, onNew = false }) {
  const { t } = useTranslation('dash')
  const { data, reload } = useRemote(`catfact:${widget.id}`, loadFact, { refresh: Math.max(1, Number(widget.options.refresh) || 60) * 60 })
  if (!data?.fact) return null
  return (
    <p className="dash-cat__fact">
      <span lang="en">{data.fact}</span>
      {onNew && (
        <button type="button" className="dash-button dash-button--quiet dash-button--small" onClick={reload}>
          <Icon name="refresh" />
          {t('widgets.cat.anotherFact')}
        </button>
      )}
    </p>
  )
}

/* The picture; the one before stays until the next has loaded. */
function Picture({ cat, cats, fit, caption }) {
  const { t } = useTranslation('dash')
  const [loaded, setLoaded] = useState('')
  const [ratio, setRatio] = useState(1)
  return (
    <span className={`dash-cat__picture dash-cat__picture--${fit}`} style={{ '--ratio': ratio }}>
      <img
        src={cat.url}
        alt={t('widgets.cat.alt')}
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={(event) => {
          setLoaded(cat.url)
          setRatio(event.target.naturalWidth / event.target.naturalHeight || 1)
          cats.onSeen()
        }}
        onError={cats.onMiss}
      />
      {loaded !== cat.url && <span className="dash-cat__busy" />}
      {caption && <span className="dash-cat__caption">{caption}</span>}
    </span>
  )
}

export function CatView({ widget }) {
  const { t } = useTranslation('dash')
  const cats = useCat(widget)
  const { cat, liked } = cats
  if (!cat) return cats.empty ? <Empty icon="pets">{t('widgets.cat.none')}</Empty> : cats.error ? <LoadError error={cats.error} onRetry={cats.reload} /> : <Loading lines={3} />
  return (
    <div className="dash-cat">
      <div className="dash-cat__stage">
        <button type="button" className="dash-w-cat" onClick={cats.next} title={t('widgets.cat.another')}>
          <Picture cat={cat} cats={cats} fit={widget.options.fit === 'contain' ? 'contain' : 'cover'} caption={widget.options.caption} />
        </button>
        <div className="dash-cat__tools">
          {cats.canGoBack && (
            <button type="button" onClick={cats.back} title={t('widgets.cat.back')} aria-label={t('widgets.cat.back')}>
              <Icon name="chevron_left" />
            </button>
          )}
          <button type="button" className={liked ? 'is-liked' : ''} aria-pressed={liked} onClick={cats.like} title={t(liked ? 'widgets.cat.unlike' : 'widgets.cat.like')} aria-label={t('widgets.cat.like')}>
            <Icon name="favorite" />
          </button>
        </div>
      </div>
      {widget.options.fact === true && <CatFact widget={widget} />}
    </div>
  )
}

export function CatDetail({ widget }) {
  const { t } = useTranslation('dash')
  const cats = useCat(widget)
  const { cat, liked, favourites } = cats
  const [large, setLarge] = useState(false)
  const set = (patch) => updateWidgetOptions(widget.id, patch)
  const keys = { ArrowLeft: cats.back, ArrowRight: cats.next, f: cats.like }
  useEffect(() => {
    if (large) return undefined
    const onKey = (event) => {
      if (event.target.closest?.('input, textarea, select') || event.ctrlKey || event.metaKey || event.altKey || !keys[event.key] || !cat) return
      event.preventDefault()
      keys[event.key]()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })
  return (
    <div className="dash-cat-detail">
      <div className="dash-cat-detail__main">
        <div className="dash-cat-detail__stage">
          {cat ? (
            <button type="button" onClick={() => setLarge(true)} title={t('widgets.cat.large')}>
              <Picture cat={cat} cats={cats} fit="contain" caption={widget.options.caption} />
            </button>
          ) : cats.empty ? (
            <Empty icon="pets">{t('widgets.cat.none')}</Empty>
          ) : cats.error ? (
            <LoadError error={cats.error} onRetry={cats.reload} />
          ) : (
            <Loading lines={3} />
          )}
        </div>
        <div className="dash-cat-detail__bar">
          <button type="button" className="dash-button dash-button--quiet" disabled={!cats.canGoBack} onClick={cats.back} title={t('widgets.cat.back')} aria-label={t('widgets.cat.back')}>
            <Icon name="chevron_left" />
          </button>
          <button type="button" className={`dash-button dash-button--quiet dash-cat-detail__like${liked ? ' is-liked' : ''}`} aria-pressed={liked} disabled={!cat} onClick={cats.like}>
            <Icon name="favorite" />
            {t(liked ? 'widgets.cat.liked' : 'widgets.cat.like')}
          </button>
          <button type="button" className="dash-button" onClick={cats.next}>
            {t('widgets.cat.another')}
            <Icon name="chevron_right" />
          </button>
        </div>
      </div>
      <div className="dash-cat-detail__side">
        <Section title={t('widgets.cat.which')}>
          <Tabs value={cats.kind} onChange={(kind) => set({ kind })} label={t('fields.kind')} items={KINDS.map((kind) => [kind, t(`widgets.cat.kinds.${kind}`)])} />
          <div className="dash-cat-detail__themes" role="group" aria-label={t('fields.theme')}>
            {THEMES.map((theme) => (
              <button key={theme} type="button" className={`dash-chip-button${cats.theme === theme ? ' is-active' : ''}`} aria-pressed={cats.theme === theme} onClick={() => set({ theme, from: 'random' })}>
                {t(`widgets.cat.themes.${theme}`)}
              </button>
            ))}
          </div>
        </Section>
        <label className="dash-cat-detail__caption">
          <span>{t('widgets.cat.caption')}</span>
          <input type="text" maxLength={80} value={widget.options.caption ?? ''} placeholder={t('widgets.cat.captionPlaceholder')} onChange={(event) => set({ caption: event.target.value })} />
        </label>
        <Section title={t('widgets.cat.fact')}>
          <CatFact widget={widget} onNew />
        </Section>
        {favourites.length > 0 && (
          <Section
            title={t('widgets.cat.favourites')}
            end={
              <label className="dash-check">
                <input type="checkbox" checked={widget.options.from === 'favourites'} onChange={(event) => set({ from: event.target.checked ? 'favourites' : 'random' })} />
                <span>{t('widgets.cat.onlyFavourites')}</span>
              </label>
            }
          >
            <ul className="dash-cat-detail__favourites">
              {favourites.map((url) => (
                <li key={url}>
                  <button type="button" className={cat?.url === url ? 'is-active' : ''} onClick={() => cats.show(url)} aria-label={t('widgets.cat.showFavourite')}>
                    <img src={url} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />
                  </button>
                </li>
              ))}
            </ul>
          </Section>
        )}
        {cat && (
          <div className="dash-row">
            <CopyButton text={cat.url}>{t('widgets.cat.copyLink')}</CopyButton>
            {cat.tags.length > 0 && <span className="dash-muted dash-cat-detail__tags">{cat.tags.join(', ')}</span>}
          </div>
        )}
      </div>
      {large && cat && <ImageViewer src={cat.url} alt={t('widgets.cat.alt')} onClose={() => setLarge(false)} />}
    </div>
  )
}
