import { lazy, useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { useAccountSettings } from '../../lib/accountSettings.jsx'
import { birthdayLabel, daysUntil, loadBirthdays } from '../../lib/birthdays.js'
import { sendCatHome } from '../../lib/catPlace.js'
import { integrationImage, useIntegrations } from '../../lib/dashIntegrations.js'
import { buildSearchUrl, isHttpUrl, updateWidgetOptions, useDashSettings, visibleProviders, withScheme } from '../../lib/dashSettings.js'
import { hubGet } from '../../lib/hub.js'
import { keyPath } from '../../lib/members.js'
import { readWhen } from '../../lib/quick/dates.js'
import { isOwner, siteConfig } from '../../lib/siteConfig.js'
import { AllState, Bar, CopyButton, Facts, Filter, Hero, History, Icon, OpenLink, Rows, SafeHtml, Section, Split, Tabs, matches, useAll } from './detailParts.jsx'
import { Empty, Favicon, LinkIcon, LoadError, Loading, Num, Sparkline, clockOptions, compactNumber, fetchJson, hostOf, isTimeZone, loadFeed, timeAgo, useNow, useRemote, weekNumber } from './kit.jsx'
import { AnalogClock, BASIC_VIEWS as B, Time, nextYearly, offsetHours, zoneName } from './widgetsBasic.jsx'
import { share, spans } from './widgetsExtra.jsx'
import { HN_LISTS, ReleaseContent, RepoIcon, SoftImage, giteaHost, iconsFor, loggedInOf, releaseKey, useRepo, validRow } from './widgetsFeeds.jsx'
import { INTEGRATION_VIEWS as I, bytesPerSecond, duration } from './widgetsIntegrations.jsx'
import { AboutChips } from '../cult/AboutMe.jsx'
import TasksDetail from './TasksDetail.jsx'
import { TimerView } from './widgetsTimer.jsx'
import { CatDetail } from './widgetsCat.jsx'
import { FoodDetail } from './widgetsFood.jsx'
import { DailyNoteDetail } from './widgetsNotes.jsx'
import { ConverterView } from './widgetsConvert.jsx'
import { stateOf, usePings, useSiteLinks } from './widgetsLinks.jsx'
import { SERVICE_VIEWS as V, bytes } from './widgetsServices.jsx'
import { SITE_VIEWS as S } from './widgetsSite.jsx'
import { useSlides } from './widgetsSlideshow.jsx'
import { formatLocal, readable } from '../../lib/fdcTime.js'

/*
 * What a widget shows when it's opened (DashBoard.jsx WidgetDetail): a
 * screen of its own for every type, more than fits on the card, all built
 * from detailParts.jsx. Loaded only when the first one opens. Data comes
 * through the same useRemote keys as the card where the request is the same,
 * so it's there at once. Weather, calendar and contacts have their own files.
 */

const LobbyCode = lazy(() => import('../cult/LobbyCode.jsx'))

const over = (widget, options) => ({ ...widget, options: { ...widget.options, ...options } })
const choice = (t, ids) => ids.map((id) => [id, t(`fields.choices.${id}`)])
const longDate = (date, language, options = {}) => new Date(date).toLocaleDateString(language, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', ...options })

/* ---------- time ---------- */

function ClockDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const { prefs } = useAccountSettings()
  const now = useNow(1000)
  const zone = isTimeZone(widget.options.timeZone) && widget.options.timeZone !== 'auto' ? widget.options.timeZone : undefined
  const here = zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  const options = clockOptions(prefs, { hourFormat: widget.options.hourFormat ?? 'site', timeZone: zone, seconds: true })
  // The calendar day there, not here.
  const [year, month, day] = now.toLocaleDateString('en-CA', { timeZone: here }).split('-').map(Number)
  const local = new Date(year, month - 1, day)
  const yearDay = Math.round((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 0)) / 86_400_000)
  const yearDays = Math.round((Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000)
  const offset = new Intl.DateTimeFormat('en-US', { timeZone: here, timeZoneName: 'longOffset' }).formatToParts(now).find((part) => part.type === 'timeZoneName')?.value.replace('GMT', 'UTC')
  return (
    <div className="dash-dt dash-dt-clock">
      <div className="dash-dt-clock__face">
        <AnalogClock date={now} timeZone={zone} seconds numbers />
      </div>
      <div className="dash-dt">
        <div className="dash-dt-clock__time">
          <Time date={now} language={i18n.language} options={options} />
          <p>{longDate(now, i18n.language, { timeZone: here })}</p>
        </div>
        <Facts
          items={[
            ['public', t('detail.clock.zone'), `${zoneName(here)} (${offset === 'UTC' ? 'UTC+00:00' : offset})`],
            ['schedule', 'UTC', now.toLocaleTimeString(i18n.language, { ...clockOptions(prefs, { hourFormat: widget.options.hourFormat ?? 'site' }), timeZone: 'UTC' })],
            ['calendar_view_week', t('detail.clock.week'), weekNumber(local)],
            ['today', t('detail.clock.dayOfYear'), `${yearDay} / ${yearDays}`],
            ['hourglass_bottom', t('detail.clock.yearLeft'), t('detail.days', { count: yearDays - yearDay })],
            ['tag', t('detail.clock.unix'), Math.floor(now / 1000)],
          ]}
        />
        <div className="dash-row">
          <CopyButton text={now.toISOString()}>{t('detail.clock.copyIso')}</CopyButton>
          <CopyButton text={String(Math.floor(now / 1000))}>{t('detail.clock.copyUnix')}</CopyButton>
        </div>
      </div>
    </div>
  )
}

/* Every zone's day as a strip of hours under one slider: when is everybody awake? */
function WorldClockDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const { prefs } = useAccountSettings()
  const now = useNow(60_000)
  const [shift, setShift] = useState(0)
  const hourFormat = widget.options.hourFormat ?? 'site'
  const zones = (widget.options.zones ?? []).filter((row) => isTimeZone(row?.zone))
  if (!zones.length) return <Empty icon="public" setup>{t('widgets.worldclock.empty')}</Empty>
  const at = new Date(now.getTime() + shift * 60_000)
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone
  const all = [{ zone: here, label: t('detail.world.here') }, ...zones.filter((row) => row.zone !== here || row.label)]
  const hourOf = (date, zone) => Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: zone }).format(date))
  return (
    <div className="dash-dt">
      <div className="dash-dt-world__plan">
        <label htmlFor="dash-dt-world">
          <strong>{shift === 0 ? t('detail.world.now') : at.toLocaleString(i18n.language, { weekday: 'long', ...clockOptions(prefs, { hourFormat }) })}</strong>
          <span>{t('detail.world.plan')}</span>
        </label>
        <input id="dash-dt-world" type="range" min={-720} max={1440} step={15} value={shift} onChange={(event) => setShift(Number(event.target.value))} />
        <button type="button" className="dash-button dash-button--quiet dash-button--small" disabled={shift === 0} onClick={() => setShift(0)}>
          {t('detail.world.reset')}
        </button>
      </div>
      <ul className="dash-dt-world">
        {all.map((row, index) => {
          const offset = offsetHours(at, row.zone)
          return (
            <li key={`${row.zone}-${index}`}>
              <span className="dash-dt-world__name">
                <strong>{row.label || zoneName(row.zone)}</strong>
                <small>{[row.label && row.label !== zoneName(row.zone) && zoneName(row.zone), at.toLocaleDateString(i18n.language, { timeZone: row.zone, weekday: 'short', day: 'numeric', month: 'short' }), index > 0 && (offset === 0 ? t('widgets.worldclock.same') : t('widgets.worldclock.offset', { hours: `${offset > 0 ? '+' : ''}${offset}` }))].filter(Boolean).join(' · ')}</small>
              </span>
              <span className="dash-dt-world__hours" aria-hidden="true">
                {Array.from({ length: 24 }, (_, step) => {
                  const hour = hourOf(new Date(at.getTime() + (step - 8) * 3_600_000), row.zone)
                  return (
                    <i key={step} className={`${hour >= 8 && hour < 18 ? 'is-day' : hour >= 6 && hour < 23 ? 'is-edge' : 'is-night'}${step === 8 ? ' is-now' : ''}`}>
                      {hour}
                    </i>
                  )
                })}
              </span>
              <Time date={at} language={i18n.language} options={clockOptions(prefs, { hourFormat, timeZone: row.zone })} className="dash-dt-world__time" />
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function CountdownDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const now = useNow(1000)
  const { label = '', yearly = false } = widget.options
  const typed = widget.options.when ? readWhen(widget.options.when, { locale: i18n.language, now }) : null
  const raw = typed?.date ?? new Date(widget.options.date ?? '')
  if (Number.isNaN(raw.getTime())) return <Empty icon="hourglass_top" setup>{t('widgets.countdown.empty')}</Empty>
  const target = yearly ? nextYearly(raw, now) : raw
  const total = Math.abs(target - now)
  const number = (value, digits = 0) => value.toLocaleString(i18n.language, { maximumFractionDigits: digits })
  // Working days on the way (Monday to Friday, holidays not known).
  const [from, to] = target > now ? [now, target] : [target, now]
  const days = Math.floor((to - from) / 86_400_000)
  let work = Math.floor(days / 7) * 5
  for (let index = 1; index <= days % 7; index++) work += [0, 6].includes((from.getDay() + index) % 7) ? 0 : 1
  return (
    <div className="dash-dt">
      <B.CountdownView widget={over(widget, { seconds: true })} />
      <Facts
        items={[
          ['date_range', t('detail.countdown.weeks'), number(total / 604_800_000, 1)],
          ['work', t('detail.countdown.workdays'), number(work)],
          ['bedtime', t('detail.countdown.nights'), number(Math.ceil(total / 86_400_000))],
          ['schedule', t('detail.countdown.hours'), number(Math.floor(total / 3_600_000))],
          ['timer', t('detail.countdown.minutes'), number(Math.floor(total / 60_000))],
        ]}
      />
      {yearly && (
        <Section title={label ? t('detail.countdown.next', { label }) : t('detail.countdown.nextYears')}>
          <Rows
            items={[1, 2, 3, 4, 5].map((step) => {
              const date = new Date(target)
              date.setFullYear(target.getFullYear() + step)
              return { key: step, title: longDate(date, i18n.language), end: t('widgets.birthdays.inDays', { count: Math.ceil((date - now) / 86_400_000) }) }
            })}
          />
        </Section>
      )}
    </div>
  )
}

function ProgressDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const now = useNow(1000)
  const all = spans(now, widget.options.weekStart === 'sunday' ? 0 : 1, widget.options)
  const left = (ms) => {
    const days = Math.floor(ms / 86_400_000)
    if (ms <= 0) return t('widgets.progress.over')
    return days ? t('detail.left', { time: t('detail.days', { count: days }) }) : t('detail.left', { time: duration(ms / 1000) })
  }
  const months = Array.from({ length: 12 }, (_, month) => ({ month, days: new Date(now.getFullYear(), month + 1, 0).getDate() }))
  return (
    <div className="dash-dt">
      <div className="dash-dt-progress">
        {Object.entries(all).map(([key, [from, to]]) => {
          const value = share(now, [from, to])
          return (
            <div key={key}>
              <Bar label={(key === 'own' && widget.options.ownLabel) || t(`widgets.progress.${key}`)} value={value} end={`${value.toLocaleString(i18n.language, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`} />
              <small>{left(to - now)}</small>
            </div>
          )
        })}
      </div>
      <Section title={String(now.getFullYear())}>
        <div className="dash-dt-year" aria-hidden="true">
          {months.map(({ month, days }) => (
            <div key={month}>
              <span>{new Date(2024, month, 1).toLocaleDateString(i18n.language, { month: 'short' })}</span>
              {Array.from({ length: days }, (_, day) => {
                const date = new Date(now.getFullYear(), month, day + 1)
                return <i key={day} className={date.toDateString() === now.toDateString() ? 'is-today' : date < now ? 'is-past' : ''} title={date.toLocaleDateString(i18n.language, { day: 'numeric', month: 'long' })} />
              })}
            </div>
          ))}
        </div>
      </Section>
    </div>
  )
}

/* ---------- writing ---------- */

function NoteDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const text = widget.options.text ?? ''
  const words = text.trim() ? text.trim().split(/\s+/).length : 0
  const save = () => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
    link.download = `${(widget.title || t('widgets.note.name')).replace(/[\\/:*?"<>|]/g, '-')}.txt`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  return (
    <div className="dash-dt dash-dt--fill">
      <B.NoteView widget={widget} />
      <footer className="dash-dt__foot">
        <span>{t('detail.note.counts', { words: words.toLocaleString(i18n.language), characters: text.length.toLocaleString(i18n.language) })}</span>
        <CopyButton text={text} />
        <button type="button" className="dash-button dash-button--quiet dash-button--small" onClick={save} disabled={!text}>
          <Icon name="download" />
          {t('detail.note.save')}
        </button>
      </footer>
    </div>
  )
}

function SearchDetail({ widget }) {
  const { t } = useTranslation('dash')
  const settings = useDashSettings()
  const [query, setQuery] = useState('')
  const providers = visibleProviders(settings)
  const main = settings.providers.find((entry) => entry.id === widget.options.providerId) ?? providers[0]
  const words = query.trim()
  if (!main) return null
  return (
    <div className="dash-dt">
      <form
        className="dash-w-search"
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          if (words) window.open(buildSearchUrl(main.url, words), '_blank', 'noopener,noreferrer')
        }}
      >
        <Favicon url={main.url.replaceAll('%s', '')} size={18} />
        <input type="search" autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('search.placeholder', { provider: main.name })} aria-label={main.name} enterKeyHint="search" />
      </form>
      <Section title={t('detail.search.everywhere')}>
        <div className="dash-dt-tiles">
          {providers.map((provider) => (
            <a key={provider.id} className="dash-dt__row" href={words ? buildSearchUrl(provider.url, words) : `https://${hostOf(provider.url.replaceAll('%s', ''))}/`} target="_blank" rel="noopener noreferrer">
              <span className="dash-dt__lead">
                <Favicon url={provider.url.replaceAll('%s', '')} size={20} />
              </span>
              <span className="dash-dt__text">
                <strong>{provider.name}</strong>
                <small>{hostOf(provider.url.replaceAll('%s', ''))}</small>
              </span>
            </a>
          ))}
        </div>
      </Section>
    </div>
  )
}

/* ---------- links ---------- */

function BookmarksDetail({ widget }) {
  const { t } = useTranslation('dash')
  const [words, setWords] = useState('')
  const items = (widget.options.items ?? []).filter((item) => isHttpUrl(item?.url))
  const pings = usePings(items.map((item) => item.url), 60, widget.options.showStatus === true)
  if (!items.length) return <Empty icon="bookmarks" setup>{t('widgets.bookmarks.empty')}</Empty>
  const shown = items.filter((item) => matches(words, item.title, item.description, item.url))
  return (
    <div className="dash-dt">
      {items.length > 6 && <Filter value={words} onChange={setWords} />}
      <Rows
        className="dash-dt__rows--grid"
        items={shown.map((item) => {
          const state = widget.options.showStatus ? stateOf(pings[item.url]) : null
          return {
            key: item.id ?? item.url,
            href: item.url,
            lead: <LinkIcon url={item.url} icon={item.icon} source={widget.options.iconSource ?? 'auto'} size={32} label={item.title || hostOf(item.url)} />,
            title: item.title || hostOf(item.url),
            text: item.description,
            meta: hostOf(item.url),
            end: state && (
              <>
                <span className={`dash-dot dash-dot--${state}`} aria-hidden="true" /> {state === 'up' ? `${pings[item.url].ms} ms` : t(`widgets.status.${state}`)}
              </>
            ),
          }
        })}
      />
      {!shown.length && <p className="dash-muted">{t('detail.noMatch')}</p>}
    </div>
  )
}

function StatusDetail({ widget }) {
  const { t } = useTranslation('dash')
  const slowMs = widget.options.slowMs ?? 800
  const items = (widget.options.items ?? []).filter((item) => isHttpUrl(item?.url))
  const pings = usePings(items.map((item) => item.url), 30)
  if (!items.length) return <Empty icon="monitor_heart" setup>{t('widgets.status.empty')}</Empty>
  const down = items.filter((item) => stateOf(pings[item.url]) === 'down').length
  const answers = items.map((item) => pings[item.url]?.ms).filter(Number.isFinite)
  const waiting = items.every((item) => !pings[item.url])
  return (
    <div className="dash-dt">
      <Hero
        icon={waiting ? 'monitor_heart' : down ? 'error' : 'check_circle'}
        tone={waiting ? '' : down ? 'bad' : 'ok'}
        value={waiting ? '…' : `${items.length - down} / ${items.length}`}
        text={waiting ? t('widgets.status.wait') : down ? t('widgets.status.someDown', { count: down }) : t('widgets.status.allUp')}
        title={answers.length ? `${Math.round(answers.reduce((sum, ms) => sum + ms, 0) / answers.length)} ms` : null}
        side={answers.length ? t('detail.status.average') : null}
      />
      <Rows
        items={items.map((item) => {
          const result = pings[item.url]
          const state = stateOf(result)
          const times = (result?.history ?? []).filter((ms) => ms !== null)
          return {
            key: item.id ?? item.url,
            href: item.url,
            lead: <LinkIcon url={item.url} icon={item.icon} size={28} label={item.title} />,
            title: item.title || hostOf(item.url),
            text: times.length > 1 ? t('detail.status.range', { fast: Math.min(...times), slow: Math.max(...times) }) : null,
            meta: hostOf(item.url),
            end: (
              <>
                {result?.history?.length > 1 && <History items={result.history.map((ms) => ({ tone: ms === null ? 'down' : ms > slowMs ? 'slow' : 'up', title: ms === null ? t('widgets.status.down') : `${ms} ms` }))} />}
                <span className="dash-dt__state">
                  <span className={`dash-dot dash-dot--${state === 'up' && result.ms > slowMs ? 'slow' : state}`} aria-hidden="true" /> {state === 'up' ? `${result.ms} ms` : t(`widgets.status.${state}`)}
                </span>
              </>
            ),
          }
        })}
      />
      <p className="dash-dt__source">{t('detail.status.fromHere')}</p>
    </div>
  )
}

function SiteDetail() {
  const { t } = useTranslation('dash')
  const links = useSiteLinks()
  const about = { '/': 'home', '/card': 'card', '/cult': 'cult', '/cult/members': 'members', '/cult/birthdays': 'birthdays', '/cult/notifications': 'notifications', '/settings': 'settings', '/about': 'about', '/maps': 'maps', '/hub': 'hub' }
  return (
    <div className="dash-dt">
      <Rows className="dash-dt__rows--grid" items={links.map(([to, icon, title]) => ({ key: to, to, lead: <Icon name={icon} />, title, text: t(`detail.site.${about[to] ?? 'profile'}`) }))} />
    </div>
  )
}

/* ---------- reading ---------- */

/* Feeds with their full text are kept for this visit only (too big for the browser's storage). */
const fullFeeds = new Map()
function useFullFeed(url) {
  const cached = useRemote(`feed:${url}`, (signal) => loadFeed(url, signal), { refresh: 30 * 60 })
  const [full, setFull] = useState(() => fullFeeds.get(url) ?? null)
  useEffect(() => {
    const known = fullFeeds.get(url)
    if (known && Date.now() - known.at < 10 * 60_000) return undefined
    const controller = new AbortController()
    loadFeed(url, controller.signal, { full: true }).then(
      (feed) => {
        const next = { ...feed, at: Date.now() }
        fullFeeds.set(url, next)
        setFull(next)
      },
      () => {}, // the cached list stays, with its summaries
    )
    return () => controller.abort()
  }, [url])
  return { data: full ?? cached.data, error: cached.error }
}
function FeedLoader({ url, onData }) {
  const { data, error } = useFullFeed(url)
  useEffect(() => onData(url, { data, error }), [url, data, error, onData])
  return null
}

function FeedDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const { account } = useAccountSettings()
  const [results, setResults] = useState({})
  const [source, setSource] = useState('all')
  const [words, setWords] = useState('')
  const [picked, setPicked] = useState(null)
  const record = useCallback((url, result) => setResults((old) => ({ ...old, [url]: result })), [])
  const rows = (widget.options.feeds ?? []).filter((row) => /^https?:\/\//i.test(String(row?.url ?? '').trim()))
  const items = useMemo(() => {
    const seen = new Set()
    return rows
      .flatMap((row) => (results[row.url]?.data?.items ?? []).map((item) => ({ ...item, key: item.link || item.id || item.title, feed: row.url, base: results[row.url].data.url, source: row.title || results[row.url].data.title || hostOf(row.url) })))
      .filter((item) => item.key && !seen.has(item.key) && seen.add(item.key))
      .sort((a, b) => (new Date(b.date).getTime() || 0) - (new Date(a.date).getTime() || 0))
  }, [results, widget.options.feeds]) // eslint-disable-line react-hooks/exhaustive-deps -- rows come from the options
  if (!siteConfig.dashFeeds) return <Empty icon="rss_feed">{t('widgets.feed.off')}</Empty>
  if (!loggedInOf(account)) return <Empty icon="rss_feed">{t('widgets.feed.login')}</Empty>
  if (!rows.length) return <Empty icon="rss_feed" setup>{t('widgets.feed.empty')}</Empty>
  const shown = items.filter((item) => (source === 'all' || item.feed === source) && matches(words, item.title, item.summary, item.source, item.author))
  const current = shown.find((item) => item.key === picked) ?? shown[0]
  const failed = rows.filter((row) => results[row.url]?.error && !results[row.url]?.data)
  const when = (item) => (item.date && !Number.isNaN(new Date(item.date).getTime()) ? timeAgo(item.date, i18n.language) : null)
  return (
    <>
      {rows.map((row) => (
        <FeedLoader key={row.url} url={row.url} onData={record} />
      ))}
      <Split
        open={picked !== null}
        onBack={() => setPicked(null)}
        list={
          <>
            <div className="dash-dt-split__tools">
              <Filter value={words} onChange={setWords} />
              {rows.length > 1 && (
                <select value={source} onChange={(event) => setSource(event.target.value)} aria-label={t('widgets.feed.feeds')}>
                  <option value="all">{t('detail.feed.all')}</option>
                  {rows.map((row) => (
                    <option key={row.url} value={row.url}>
                      {row.title || results[row.url]?.data?.title || hostOf(row.url)}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {shown.length > 0 && <Rows items={shown.map((item) => ({ key: item.key, onClick: () => setPicked(item.key), active: item === current, title: item.title || t('widgets.feed.untitled'), meta: [rows.length > 1 && item.source, item.author, when(item)].filter(Boolean).join(' · ') }))} />}
            {!items.length && !failed.length && <Loading lines={8} />}
            {items.length > 0 && !shown.length && <p className="dash-muted">{t('detail.noMatch')}</p>}
            {failed.length > 0 && <LoadError error={failed.map((row) => hostOf(row.url)).join(', ')} compact={items.length > 0} />}
          </>
        }
      >
        {current && (
          <article key={current.key} className="dash-dt-read">
            <header>
              <p>
                <Favicon url={current.link || current.feed} size={16} /> {[current.source, current.author].filter(Boolean).join(' · ')}
              </p>
              <h3>{current.title || t('widgets.feed.untitled')}</h3>
              {when(current) && <time dateTime={new Date(current.date).toISOString()}>{formatLocal(current.date, i18n.language, { dateStyle: 'long', timeStyle: 'short' })}</time>}
              <div className="dash-row">
                <OpenLink href={current.link}>{t('detail.feed.open')}</OpenLink>
                {current.link && <CopyButton text={current.link}>{t('detail.copyLink')}</CopyButton>}
              </div>
            </header>
            {/* Its picture, unless the text brings pictures itself or it's only an avatar. */}
            {current.image && !/<img/i.test(current.html ?? '') && !/avatar/i.test(current.image) && <SoftImage className="dash-dt-read__image" src={current.image} />}
            {current.html ? <SafeHtml html={current.html} base={current.link || current.base} /> : current.summary ? <p>{current.summary}</p> : <p className="dash-muted">{t('detail.feed.noText')}</p>}
          </article>
        )}
      </Split>
    </>
  )
}

function ReleasesDetail({ widget }) {
  const { t } = useTranslation('dash')
  const { account } = useAccountSettings()
  useIntegrations()
  const rows = (widget.options.repos ?? []).filter(validRow)
  const [picked, setPicked] = useState(null)
  if (!rows.length) return <Empty icon="new_releases" setup>{t('widgets.releases.empty')}</Empty>
  const current = rows.find((row) => releaseKey(row) === picked) ?? rows[0]
  const seen = widget.options.seen ?? {}
  const source = (row) => row.source ?? 'github'
  const content = (
    <div className="dash-dt-rel">
      <ReleaseContent
        key={releaseKey(current)}
        row={current}
        widget={widget}
        loggedIn={loggedInOf(account)}
        seen={seen[releaseKey(current)]}
        onSeen={(version) => updateWidgetOptions(widget.id, (options) => ({ seen: { ...(options.seen ?? {}), [releaseKey(current)]: version } }))}
      />
    </div>
  )
  if (rows.length === 1) return content
  return (
    <Split
      open={picked !== null}
      onBack={() => setPicked(null)}
      list={
        <Rows
          items={rows.map((row) => ({
            key: releaseKey(row),
            onClick: () => setPicked(releaseKey(row)),
            active: row === current,
            lead: <RepoIcon sources={iconsFor(source(row), String(row.repo).trim(), widget.options.icons ?? 'auto', giteaHost(null))} size={28} />,
            title: row.label || String(row.repo).trim(),
            meta: `${t(`widgets.releases.sources.${source(row)}`)}${row.label ? ` · ${String(row.repo).trim()}` : ''}`,
          }))}
        />
      }
    >
      {content}
    </Split>
  )
}

function RepoDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const { data, error, reload, valid, icons } = useRepo(widget, 10)
  if (!valid) return <Empty icon="folder_code" setup>{t('widgets.repo.empty')}</Empty>
  if (!data) return error ? <LoadError error={error} onRetry={reload} /> : <Loading lines={8} />
  const number = (value) => (Number.isFinite(value) ? value.toLocaleString(i18n.language) : null)
  const list = (entries, icon) => <Rows items={entries.map((entry) => ({ key: entry.id, href: entry.url, lead: <Icon name={icon} />, title: entry.title, meta: [entry.author, timeAgo(entry.date, i18n.language)].filter(Boolean).join(' · '), end: icon === 'commit' ? <code>{String(entry.id).slice(0, 7)}</code> : `#${entry.id}` }))} />
  return (
    <div className="dash-dt">
      <header className="dash-dt__title">
        <RepoIcon sources={icons} size={52} />
        <div>
          <h3>{data.name}</h3>
          {data.description && <p>{data.description}</p>}
        </div>
        <OpenLink href={data.url}>{t('detail.open')}</OpenLink>
      </header>
      <Facts
        items={[
          ['star', t('widgets.repo.stars'), number(data.stars)],
          ['fork_right', t('widgets.repo.forks'), number(data.forks)],
          ['adjust', t('widgets.repo.issues'), number(data.issues)],
          ['code', t('detail.repo.language'), data.language],
          ['update', t('detail.repo.pushed'), data.pushed && timeAgo(data.pushed, i18n.language)],
          ['lock', t('detail.repo.visibility'), data.private ? t('widgets.repo.private') : null],
        ]}
      />
      <div className="dash-dt__columns">
        <Section title={t('widgets.repo.commits')}>{list(data.commits, 'commit')}</Section>
        <Section title={t('widgets.repo.pulls')}>{data.pulls.length ? list(data.pulls, 'merge') : <p className="dash-muted">{t('detail.repo.noPulls')}</p>}</Section>
      </div>
    </div>
  )
}

/* A comment with its replies folded away. */
function Comment({ comment, base }) {
  const { t, i18n } = useTranslation('dash')
  const replies = (comment.children ?? []).filter((child) => child.text)
  return (
    <li>
      <p className="dash-dt-hn__by">
        <a href={`https://news.ycombinator.com/user?id=${encodeURIComponent(comment.author ?? '')}`} target="_blank" rel="noopener noreferrer">
          {comment.author}
        </a>{' '}
        <span>{timeAgo(comment.created_at, i18n.language)}</span>
      </p>
      <SafeHtml html={comment.text} base={base} />
      {replies.length > 0 && (
        <details>
          <summary>{t('detail.hn.replies', { count: replies.length })}</summary>
          <ul className="dash-dt-hn__comments">
            {replies.map((child) => (
              <Comment key={child.id} comment={child} base={base} />
            ))}
          </ul>
        </details>
      )}
    </li>
  )
}

const HN = 'https://news.ycombinator.com/item?id='
function Story({ hit }) {
  const { t, i18n } = useTranslation('dash')
  const [more, setMore] = useState(20)
  const { data, error, reload } = useRemote(`hn:item:${hit.objectID}`, (signal) => fetchJson(`https://hn.algolia.com/api/v1/items/${hit.objectID}`, { signal }), { refresh: 10 * 60, private: true })
  const comments = (data?.children ?? []).filter((comment) => comment.text)
  return (
    <article className="dash-dt-read">
      <header>
        <p>
          {hit.url && <Favicon url={hit.url} size={16} />} {hit.url ? hostOf(hit.url) : 'Hacker News'}
        </p>
        <h3>{hit.title}</h3>
        <p>{[t('widgets.hackernews.points', { count: hit.points ?? 0 }), hit.author, timeAgo(hit.created_at, i18n.language)].filter(Boolean).join(' · ')}</p>
        <div className="dash-row">
          <OpenLink href={hit.url}>{t('detail.feed.open')}</OpenLink>
          <OpenLink href={`${HN}${hit.objectID}`} icon="forum" quiet>
            {t('detail.hn.onHn')}
          </OpenLink>
        </div>
      </header>
      {data?.text && <SafeHtml html={data.text} base={HN} />}
      <Section title={t('widgets.hackernews.comments', { count: hit.num_comments ?? 0 })}>
        {!data && (error ? <LoadError error={error} onRetry={reload} /> : <Loading lines={8} />)}
        <ul className="dash-dt-hn__comments">
          {comments.slice(0, more).map((comment) => (
            <Comment key={comment.id} comment={comment} base={HN} />
          ))}
        </ul>
        {comments.length > more && (
          <button type="button" className="dash-button dash-button--quiet dash-button--small" onClick={() => setMore(more + 30)}>
            {t('detail.more')}
          </button>
        )}
      </Section>
    </article>
  )
}

function HackerNewsDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const [list, setList] = useState(HN_LISTS[widget.options.list] ? widget.options.list : 'top')
  const [picked, setPicked] = useState(null)
  const { data, error, reload } = useRemote(`hn:${list}:50`, (signal) => fetchJson(`https://hn.algolia.com/api/v1/${HN_LISTS[list]}&hitsPerPage=50`, { signal }), { refresh: 10 * 60 })
  const hits = data?.hits ?? []
  const current = hits.find((hit) => hit.objectID === picked) ?? hits[0]
  return (
    <Split
      open={picked !== null}
      onBack={() => setPicked(null)}
      list={
        <>
          <div className="dash-dt-split__tools">
            <Tabs value={list} onChange={(id) => { setList(id); setPicked(null) }} label={t('widgets.hackernews.name')} items={[['top', t('fields.choices.top')], ['new', t('fields.choices.new')], ['best', t('fields.choices.best')], ['ask', t('detail.hn.ask')], ['show', t('detail.hn.show')]]} />
          </div>
          {!data && (error ? <LoadError error={error} onRetry={reload} /> : <Loading lines={10} />)}
          <Rows
            ordered
            items={hits.map((hit, index) => ({
              key: hit.objectID,
              onClick: () => setPicked(hit.objectID),
              active: hit === current,
              lead: index + 1,
              title: hit.title,
              meta: [hit.url && hostOf(hit.url), t('widgets.hackernews.points', { count: hit.points ?? 0 }), t('widgets.hackernews.comments', { count: hit.num_comments ?? 0 }), timeAgo(hit.created_at, i18n.language)].filter(Boolean).join(' · '),
            }))}
          />
        </>
      }
    >
      {current && <Story key={current.objectID} hit={current} />}
    </Split>
  )
}

/* ---------- money ---------- */

function MarketsDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const { currency = 'usd' } = widget.options
  const ids = (widget.options.coins ?? []).map((row) => String(row?.coin ?? '').trim().toLowerCase()).filter((id) => /^[a-z0-9-]{1,60}$/.test(id)).slice(0, 25)
  const [picked, setPicked] = useState(null)
  const { data, error, reload } = useRemote(ids.length ? `markets:${currency}:${ids.join(',')}` : null, (signal) => fetchJson(`https://api.coingecko.com/api/v3/coins/markets?${new URLSearchParams({ vs_currency: currency, ids: ids.join(','), sparkline: 'true', price_change_percentage: '24h' })}`, { signal }), { refresh: 5 * 60, enabled: ids.length > 0 })
  if (!ids.length) return <Empty icon="monitoring" setup>{t('widgets.markets.empty')}</Empty>
  if (!data) return error ? <LoadError error={error} onRetry={reload} /> : <Loading lines={8} />
  const coins = [...data].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
  const coin = coins.find((entry) => entry.id === picked) ?? coins[0]
  if (!coin) return <Empty icon="monitoring" setup>{t('widgets.markets.empty')}</Empty>
  const money = (value, compact = false) => (Number.isFinite(value) ? new Intl.NumberFormat(i18n.language, { style: 'currency', currency: currency.toUpperCase(), ...(compact ? { notation: 'compact', maximumFractionDigits: 1 } : { maximumFractionDigits: value < 1 ? 6 : 2 }) }).format(value) : null)
  const percent = (value) => (Number.isFinite(value) ? `${value >= 0 ? '+' : ''}${value.toLocaleString(i18n.language, { maximumFractionDigits: 2 })}%` : '')
  const week = coin.sparkline_in_7d?.price ?? []
  const weekChange = week.length > 1 ? (week.at(-1) / week[0] - 1) * 100 : NaN
  return (
    <div className="dash-dt">
      <Hero lead={<SoftImage src={coin.image} width={56} height={56} />} value={<Num>{money(coin.current_price)}</Num>} text={coin.name} title={<span className={coin.price_change_percentage_24h >= 0 ? 'dash-dt__up' : 'dash-dt__down'}>{percent(coin.price_change_percentage_24h)}</span>} side={t('detail.markets.day')} />
      {week.length > 1 && (
        <Section title={t('detail.markets.week')} end={<strong className={weekChange >= 0 ? 'dash-dt__up' : 'dash-dt__down'}>{percent(weekChange)}</strong>}>
          <div className="dash-dt-chart">
            <Sparkline values={week} width={960} height={150} rising={weekChange >= 0} />
            <span>{money(Math.max(...week))}</span>
            <span>{money(Math.min(...week))}</span>
          </div>
        </Section>
      )}
      <Facts
        items={[
          ['arrow_upward', t('detail.markets.high'), money(coin.high_24h)],
          ['arrow_downward', t('detail.markets.low'), money(coin.low_24h)],
          ['trophy', t('detail.markets.ath'), money(coin.ath)],
          ['pie_chart', t('detail.markets.cap'), money(coin.market_cap, true)],
          ['swap_horiz', t('detail.markets.volume'), money(coin.total_volume, true)],
          ['toll', t('detail.markets.supply'), Number.isFinite(coin.circulating_supply) ? compactNumber(coin.circulating_supply, i18n.language) : null],
        ]}
      />
      {coins.length > 1 && (
        <Rows
          className="dash-dt__rows--grid"
          items={coins.map((entry) => ({ key: entry.id, onClick: () => setPicked(entry.id), active: entry === coin, lead: <SoftImage src={entry.image} width={28} height={28} />, title: entry.name, meta: entry.symbol?.toUpperCase(), end: <><strong>{money(entry.current_price)}</strong><small className={entry.price_change_percentage_24h >= 0 ? 'dash-dt__up' : 'dash-dt__down'}>{percent(entry.price_change_percentage_24h)}</small></> }))}
        />
      )}
      <p className="dash-dt__source">
        <a href={`https://www.coingecko.com/en/coins/${coin.id}`} target="_blank" rel="noopener noreferrer">
          CoinGecko
        </a>
      </p>
    </div>
  )
}

function ExchangeDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const [base, setBase] = useState(/^[A-Z]{3}$/.test(widget.options.base ?? '') ? widget.options.base : 'EUR')
  const [amount, setAmount] = useState(String(Number(widget.options.amount) > 0 ? widget.options.amount : 1))
  const [picked, setPicked] = useState(null)
  const [words, setWords] = useState('')
  const { data, error, reload } = useRemote(`fx:${base}:all`, (signal) => fetchJson(`https://api.frankfurter.dev/v1/latest?base=${base}`, { signal }), { refresh: 6 * 60 * 60 })
  const own = (widget.options.targets ?? []).map((row) => String(row?.code ?? '').trim().toUpperCase())
  const codes = Object.keys(data?.rates ?? {}).sort((a, b) => (own.includes(b) ? 1 : 0) - (own.includes(a) ? 1 : 0) || a.localeCompare(b))
  const target = codes.includes(picked) ? picked : codes[0]
  const from = new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10)
  const past = useRemote(target ? `fx:${base}:${target}:${from}` : null, (signal) => fetchJson(`https://api.frankfurter.dev/v1/${from}..?base=${base}&symbols=${target}`, { signal }), { refresh: 6 * 60 * 60, enabled: Boolean(target) })
  if (!data) return error ? <LoadError error={error} onRetry={reload} /> : <Loading lines={8} />
  const names = new Intl.DisplayNames([i18n.language, 'en'], { type: 'currency' })
  const value = Number(amount.replace(',', '.'))
  const money = (number, code) => (Number.isFinite(number) ? new Intl.NumberFormat(i18n.language, { style: 'currency', currency: code, maximumFractionDigits: 4 }).format(number) : '–')
  const history = Object.values(past.data?.rates ?? {}).map((rates) => rates[target])
  const change = history.length > 1 ? (history.at(-1) / history[0] - 1) * 100 : NaN
  return (
    <div className="dash-dt">
      <div className="dash-dt-fx">
        <input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value.slice(0, 15))} aria-label={t('detail.fx.amount')} />
        <select value={base} onChange={(event) => setBase(event.target.value)} aria-label={t('detail.fx.from')}>
          {[base, ...codes].sort().map((code) => (
            <option key={code} value={code}>
              {code} · {names.of(code)}
            </option>
          ))}
        </select>
        <button type="button" className="dash-tool" onClick={() => { setPicked(base); setBase(target) }} aria-label={t('detail.fx.swap')} title={t('detail.fx.swap')}>
          <Icon name="swap_horiz" />
        </button>
        <output>{money(value * data.rates[target], target)}</output>
      </div>
      {history.length > 1 && (
        <Section title={t('detail.fx.history', { from: base, to: target })} end={<strong className={change >= 0 ? 'dash-dt__up' : 'dash-dt__down'}>{`${change >= 0 ? '+' : ''}${change.toLocaleString(i18n.language, { maximumFractionDigits: 2 })}%`}</strong>}>
          <div className="dash-dt-chart">
            <Sparkline values={history} width={960} height={130} rising={change >= 0} />
            <span>{money(Math.max(...history), target)}</span>
            <span>{money(Math.min(...history), target)}</span>
          </div>
        </Section>
      )}
      <Section title={t('detail.fx.all')} end={<Filter value={words} onChange={setWords} />}>
        <Rows className="dash-dt__rows--grid" items={codes.filter((code) => matches(words, code, names.of(code))).map((code) => ({ key: code, onClick: () => setPicked(code), active: code === target, lead: <b>{code}</b>, title: names.of(code), end: <strong>{money(value * data.rates[code], code)}</strong> }))} />
      </Section>
      <p className="dash-dt__source">{t('detail.fx.source', { date: new Date(`${data.date}T12:00`).toLocaleDateString(i18n.language) })}</p>
    </div>
  )
}

/* ---------- games ---------- */

function MinecraftDetail({ widget }) {
  const { t } = useTranslation('dash')
  const address = String(widget.options.address ?? '').trim()
  const edition = widget.options.edition === 'bedrock' ? 'bedrock' : 'java'
  const valid = /^[A-Za-z0-9.-]{1,253}(:\d{1,5})?$/.test(address)
  const { data, error, reload } = useRemote(valid ? `mc:${edition}:${address}` : null, (signal) => fetchJson(`https://api.mcstatus.io/v2/status/${edition}/${encodeURIComponent(address)}`, { signal }), { refresh: 60, enabled: valid })
  if (!valid) return <Empty icon="dns" setup>{t('widgets.minecraft.empty')}</Empty>
  if (!data) return error ? <LoadError error={error} onRetry={reload} /> : <Loading lines={6} />
  const players = data.players?.list ?? []
  return (
    <div className="dash-dt">
      <Hero
        lead={data.icon?.startsWith('data:image/png;base64,') ? <img className="dash-dt-mc__icon" src={data.icon} alt="" width={64} height={64} /> : null}
        icon="dns"
        tone={data.online ? 'ok' : 'bad'}
        value={data.online ? <Num>{data.players?.online ?? 0}</Num> : t('widgets.minecraft.offline')}
        unit={data.online ? ` / ${data.players?.max ?? 0}` : ''}
        text={data.online ? t('detail.mc.playing') : null}
        title={widget.options.label || address}
        side={data.online ? data.version?.name_clean : null}
      />
      {data.motd?.clean && <p className="dash-dt-mc__motd">{data.motd.clean}</p>}
      <Facts
        items={[
          ['link', t('detail.mc.address'), address],
          ['lan', 'IP', data.ip_address],
          ['numbers', t('detail.mc.port'), data.port],
          ['verified_user', t('detail.mc.mods'), data.mods?.length || null],
          ['extension', t('detail.mc.software'), data.software],
          ['smart_toy', t('detail.mc.edition'), t(`fields.choices.${edition}`)],
        ]}
      />
      <div className="dash-row">
        <CopyButton text={address}>{t('detail.mc.copy')}</CopyButton>
      </div>
      {players.length > 0 && (
        <Section title={t('detail.mc.players')}>
          <Rows className="dash-dt__rows--grid" items={players.map((player) => ({ key: player.uuid ?? player.name_clean, ...(edition === 'java' && player.uuid ? { href: `https://namemc.com/profile/${player.uuid}` } : {}), lead: player.uuid ? <SoftImage src={`https://mc-heads.net/avatar/${player.uuid}/48`} width={32} height={32} /> : <Icon name="person" />, title: player.name_clean }))} />
        </Section>
      )}
    </div>
  )
}

/* ---------- media ---------- */

function MediaDetail({ widget }) {
  const { t } = useTranslation('dash')
  const all = useAll(widget, 'media', 'nowPlaying', {}, 10)
  const now = useNow(1000)
  const [seen, setSeen] = useState({ data: null, at: 0 })
  const stamp = JSON.stringify(all.items.map((entry) => [entry.key, entry.position]))
  // Positions move on from when they arrived.
  if (seen.data !== stamp) setSeen({ data: stamp, at: Date.now() })
  return (
    <AllState all={all}>
      {all.items.length ? (
        <ul className="dash-dt-media">
          {all.items.map((entry) => {
            const position = Number.isFinite(entry.position) ? Math.min(entry.duration ?? Infinity, entry.position + (entry.paused ? 0 : Math.max(0, (now - seen.at) / 1000))) : null
            return (
              <li key={entry.key}>
                <span className="dash-dt-media__cover">{entry.cover ? <SoftImage src={integrationImage(entry.item.id, entry.cover, 480)} width={240} height={240} /> : <Icon name={entry.type === 'video' ? 'movie' : 'music_note'} />}</span>
                <div>
                  <small>{[entry.user, entry.player, all.many && entry.item.name].filter(Boolean).join(' · ')}</small>
                  <h3>{entry.title}</h3>
                  <p>{[entry.artist, entry.album].filter(Boolean).join(' · ')}</p>
                  {position !== null && entry.duration > 0 ? <Bar label={duration(position)} end={duration(entry.duration)} value={(position / entry.duration) * 100} /> : entry.minutesAgo > 0 && <small>{t('widgets.media.minutesAgo', { count: entry.minutesAgo })}</small>}
                  {entry.paused && <small>{t('widgets.media.paused')}</small>}
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <Empty icon="music_off">{t('widgets.media.nothing')}</Empty>
      )}
    </AllState>
  )
}

function LibraryDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const [sort, setSort] = useState(widget.options.sort ?? 'newest')
  const [words, setWords] = useState('')
  const all = useAll(widget, 'library', 'library', { sort, size: 40, media: widget.options.media ?? 'all' }, 10 * 60)
  const counts = useAll(widget, 'library', 'stats', {}, 30 * 60)
  if (all.empty) return all.empty
  const numbers = counts.collected.ready.flatMap(({ item, data }) => Object.entries(data).filter(([key, value]) => Number.isFinite(value) && value > 0 && key !== 'lastScan').map(([key, value]) => [item, key, value]))
  const icons = { songs: 'music_note', artists: 'artist', albums: 'album', movies: 'movie', series: 'live_tv', episodes: 'smart_display', hours: 'schedule', playsToday: 'today', playsWeek: 'date_range' }
  return (
    <div className="dash-dt">
      {counts.collected.collectors}
      <Facts items={numbers.map(([item, key, value]) => [icons[key] ?? 'tag', `${t(`widgets.stats.keys.${key}`, { defaultValue: key })}${all.many ? ` · ${item.name}` : ''}`, compactNumber(value, i18n.language)])} />
      <div className="dash-dt__toolbar">
        <Tabs value={sort} onChange={setSort} label={t('fields.sort')} items={choice(t, ['newest', 'recent', 'frequent', 'random'])} />
        <Filter value={words} onChange={setWords} />
      </div>
      <AllState all={all}>
        <ul className="dash-dt-covers">
          {all.items.filter((entry) => matches(words, entry.title, entry.subtitle)).map((entry) => {
            const content = (
              <>
                <span className={entry.type === 'album' ? '' : 'is-poster'}>{entry.cover ? <SoftImage src={integrationImage(entry.item.id, entry.cover, 320)} width={160} height={160} /> : <Icon name={entry.type === 'album' ? 'album' : 'movie'} />}</span>
                <strong>{entry.title}</strong>
                <small>{[entry.subtitle, entry.year && String(entry.year) !== entry.subtitle ? entry.year : null].filter(Boolean).join(' · ')}</small>
              </>
            )
            return (
              <li key={entry.key}>
                {isHttpUrl(entry.link) ? (
                  <a href={entry.link} target="_blank" rel="noopener noreferrer">
                    {content}
                  </a>
                ) : (
                  content
                )}
              </li>
            )
          })}
        </ul>
      </AllState>
    </div>
  )
}

function MediaCalendarDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const [days, setDays] = useState(30)
  const all = useAll(widget, 'mediacal', 'calendar', { days, past: 1 }, 30 * 60)
  if (all.empty) return all.empty
  const groups = Object.groupBy ? Object.groupBy([...all.items].filter((entry) => entry.date).sort((a, b) => new Date(a.date) - new Date(b.date)), (entry) => new Date(entry.date).toDateString()) : {}
  const today = new Date().toDateString()
  return (
    <div className="dash-dt">
      <div className="dash-dt__toolbar">
        <Tabs value={days} onChange={setDays} label={t('detail.range')} items={[7, 14, 30, 60].map((count) => [count, t('detail.days', { count })])} />
      </div>
      <AllState all={all}>
        {Object.keys(groups).length ? (
          Object.entries(groups).map(([day, entries]) => (
            <Section key={day} title={day === today ? t('widgets.mediacal.today') : longDate(day, i18n.language, { year: undefined })}>
              <Rows className="dash-dt__rows--grid" items={entries.map((entry) => ({ key: entry.key, lead: entry.poster ? <SoftImage className="dash-dt__poster" src={entry.poster} width={46} height={68} /> : <Icon name={entry.kind === 'movie' ? 'movie' : 'live_tv'} />, title: entry.title, text: entry.subtitle, meta: entry.hasFile ? t('widgets.mediacal.have') : t('widgets.mediacal.missing'), end: entry.hasFile ? <Icon name="check_circle" className="dash-dt__up" /> : null }))} />
            </Section>
          ))
        ) : (
          <Empty icon="event_available">{t('widgets.mediacal.nothing', { days })}</Empty>
        )}
      </AllState>
    </div>
  )
}

/* A big picture with the others under it: arrows, swiping by the strip, keys. */
function Gallery({ items, onMore = null }) {
  const { t, i18n } = useTranslation('dash')
  const [index, setIndex] = useState(0)
  const current = items[Math.min(index, items.length - 1)]
  if (!current) return null
  const go = (step) => setIndex((value) => (value + step + items.length) % items.length)
  return (
    <div
      className="dash-dt dash-dt--fill dash-dt-gallery"
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft') go(-1)
        else if (event.key === 'ArrowRight') go(1)
      }}
    >
      <div className="dash-dt-gallery__stage">
        <SoftImage key={current.key} src={current.src} alt={current.caption ?? ''} />
        {items.length > 1 && (
          <>
            <button type="button" className="dash-dt-gallery__step" onClick={() => go(-1)} aria-label={t('widgets.slideshow.previous')}>
              <Icon name="chevron_left" />
            </button>
            <button type="button" className="dash-dt-gallery__step is-next" onClick={() => go(1)} aria-label={t('widgets.slideshow.next')}>
              <Icon name="chevron_right" />
            </button>
          </>
        )}
      </div>
      <footer className="dash-dt__foot">
        <span>{[current.caption, current.date && formatLocal(current.date, i18n.language, { dateStyle: 'long' }), items.length > 1 && `${Math.min(index, items.length - 1) + 1} / ${items.length}`].filter(Boolean).join(' · ')}</span>
        {onMore}
        <OpenLink href={current.link ?? current.src} quiet>
          {t('detail.open')}
        </OpenLink>
      </footer>
      {items.length > 1 && (
        <div className="dash-dt-gallery__strip">
          {items.map((item, position) => (
            <button key={item.key} type="button" className={item === current ? 'is-active' : ''} aria-label={t('widgets.slideshow.goTo', { n: position + 1 })} aria-current={item === current || undefined} onClick={() => setIndex(position)}>
              <SoftImage src={item.thumb ?? item.src} width={72} height={72} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function PhotosDetail({ widget }) {
  const { t } = useTranslation('dash')
  const [sort, setSort] = useState(widget.options.sort ?? 'random')
  const all = useAll(widget, 'photos', 'photos', { sort, size: 30 }, 30 * 60)
  return (
    <AllState all={all}>
      {all.items.length ? <Gallery key={sort} onMore={<Tabs value={sort} onChange={setSort} label={t('fields.sort')} items={choice(t, ['random', 'recent'])} />} items={all.items.map((photo) => ({ key: photo.key, src: integrationImage(photo.item.id, photo.id, 1440), thumb: integrationImage(photo.item.id, photo.id, 160), caption: photo.title, date: photo.date, link: photo.link }))} /> : <Empty icon="photo_library">{t('widgets.photos.none')}</Empty>}
    </AllState>
  )
}

function SlideshowDetail({ widget }) {
  const { t } = useTranslation('dash')
  const { status, element, error, reload, slides } = useSlides(widget)
  if (status === 'empty') return element
  if (status === 'setup') return <Empty icon="photo_album" setup>{t('widgets.slideshow.pickAlbum')}</Empty>
  if (status === 'error') return <LoadError error={error} onRetry={reload} />
  if (status === 'loading') return <Loading lines={6} />
  if (!slides.length) return <Empty icon="photo_library" setup>{t(`widgets.slideshow.empty.${widget.options.source ?? 'uploads'}`)}</Empty>
  return <Gallery items={slides} />
}

function ImageDetail({ widget }) {
  const { t } = useTranslation('dash')
  const src = withScheme(widget.options.url)
  if (!src) return <Empty icon="image" setup>{t('widgets.image.empty')}</Empty>
  return <Gallery items={[{ key: src, src, caption: widget.options.caption || widget.options.alt, link: withScheme(widget.options.link) || src }]} />
}

/* ---------- servers ---------- */

function DnsDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const all = useAll(widget, 'dns', 'summary')
  const number = (value) => (Number.isFinite(Number(value)) ? Number(value).toLocaleString(i18n.language) : null)
  return (
    <AllState all={all}>
      <div className="dash-dt">
        {all.collected.ready.map(({ item, data }) => (
          <Section key={item.id} title={all.many ? item.name : null}>
            <Hero icon="shield" tone={data.enabled === false ? 'bad' : 'ok'} value={<Num>{(Number(data.percent) || 0).toLocaleString(i18n.language, { maximumFractionDigits: 1 })}</Num>} unit="%" text={t('widgets.dns.percent')} title={data.enabled === null ? null : data.enabled ? t('widgets.dns.on') : t('widgets.dns.off')} side={item.name} />
            <Bar label={t('widgets.dns.blocked')} value={data.percent} end={`${number(data.blocked)} / ${number(data.queries)}`} />
            <Facts
              items={[
                ['dns', t('widgets.dns.queries'), number(data.queries)],
                ['block', t('widgets.dns.blocked'), number(data.blocked)],
                ['check_circle', t('detail.dns.allowed'), number(data.queries - data.blocked)],
                ['list', t('widgets.dns.domains'), number(data.domains)],
                ['speed', t('widgets.dns.speed'), Number.isFinite(data.avgMs) ? `${data.avgMs.toLocaleString(i18n.language, { maximumFractionDigits: 1 })} ms` : null],
              ]}
            />
            <div className="dash-row">
              <OpenLink href={item.url} quiet>
                {t('detail.openService', { name: item.name })}
              </OpenLink>
            </div>
          </Section>
        ))}
      </div>
    </AllState>
  )
}

/* The picked devices (none picked: what can be switched) by kind, and a search over the whole house. */
const HOME_LIMIT = 24 // states the server reads at once
function SmartHomeDetail({ widget }) {
  const { t } = useTranslation('dash')
  const [words, setWords] = useState('')
  const all = useAll(widget, 'smarthome', 'entities', {}, 600)
  const house = all.items.filter((entity) => entity.item.id === all.picked[0]?.id)
  const picked = (widget.options.entities ?? []).filter((row) => /^[a-z_]+\.[a-z0-9_]+$/.test(String(row?.id ?? '').trim()))
  const found = words.trim() ? house.filter((entity) => matches(words, entity.name, entity.id, t(`detail.home.${entity.domain}`, { defaultValue: '' }))) : picked.length ? picked : house.filter((entity) => ['light', 'switch', 'fan', 'cover', 'lock', 'climate'].includes(entity.domain))
  const rows = found.slice(0, HOME_LIMIT).map(({ id, label }) => ({ id, label }))
  if (all.empty) return all.empty
  const domains = [...new Set(rows.map((row) => row.id.split('.')[0]))]
  return (
    <div className="dash-dt">
      {all.collected.collectors}
      <Filter value={words} onChange={setWords} />
      {!rows.length && <AllState all={{ collected: { ...all.collected, collectors: null } }}><Empty icon="home_iot_device">{t(words.trim() ? 'detail.noMatch' : 'widgets.smarthome.empty')}</Empty></AllState>}
      {domains.map((domain) => (
        <Section key={domain} title={t(`detail.home.${domain}`, { defaultValue: domain.replaceAll('_', ' ') })}>
          <I.SmartHomeView widget={over(widget, { layout: 'tiles', entities: rows.filter((row) => row.id.startsWith(`${domain}.`)) })} />
        </Section>
      ))}
      {found.length > rows.length && <p className="dash-muted">{t('detail.home.more', { n: rows.length, all: found.length })}</p>}
    </div>
  )
}

function UptimeDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const [show, setShow] = useState('all')
  const all = useAll(widget, 'uptime', 'status')
  const down = all.items.filter((monitor) => monitor.status === 0)
  const shown = (show === 'down' ? down : [...all.items].sort((a, b) => (a.status === 0 ? -1 : 0) - (b.status === 0 ? -1 : 0)))
  const uptimes = all.items.map((monitor) => monitor.uptime).filter(Number.isFinite)
  const percent = (value) => `${(value * 100).toLocaleString(i18n.language, { maximumFractionDigits: 2 })}%`
  const STATE = { 0: 'down', 1: 'up', 2: 'wait', 3: 'maint' }
  return (
    <AllState all={all}>
      <div className="dash-dt">
        <Hero icon={down.length ? 'error' : 'check_circle'} tone={down.length ? 'bad' : 'ok'} value={`${all.items.length - down.length} / ${all.items.length}`} text={down.length ? t('widgets.status.someDown', { count: down.length }) : t('widgets.status.allUp')} title={uptimes.length ? percent(uptimes.reduce((sum, value) => sum + value, 0) / uptimes.length) : null} side={uptimes.length ? t('detail.status.uptime') : null} />
        {down.length > 0 && <Tabs value={show} onChange={setShow} label={t('detail.show')} items={[['all', t('fields.choices.all')], ['down', t('detail.status.onlyDown')]]} />}
        <Rows
          items={shown.map((monitor) => ({
            key: monitor.key,
            lead: <span className={`dash-dot dash-dot--${STATE[monitor.status] ?? 'wait'}`} />,
            title: monitor.name,
            meta: [t(`widgets.status.${STATE[monitor.status] ?? 'wait'}`), monitor.group, all.many && monitor.item.name, Number.isFinite(monitor.ping) && `${monitor.ping} ms`].filter(Boolean).join(' · '),
            end: (
              <>
                {monitor.history?.length > 1 && <History items={monitor.history.map((status) => ({ tone: status === 0 ? 'down' : status === 2 ? 'slow' : 'up' }))} />}
                {Number.isFinite(monitor.uptime) && <strong className="dash-dt__state">{percent(monitor.uptime)}</strong>}
              </>
            ),
          }))}
        />
      </div>
    </AllState>
  )
}

function DownloadsDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const [filter, setFilter] = useState(widget.options.filter ?? 'active')
  const all = useAll(widget, 'downloads', 'queue', { size: 40, filter }, 10)
  if (all.empty) return all.empty
  const sum = (key) => all.collected.ready.reduce((total, { data }) => total + (Number(data[key]) || 0), 0)
  const eta = (entry) => (typeof entry.eta === 'string' ? entry.eta : entry.eta > 0 && entry.eta < 8_640_000 ? duration(entry.eta) : null)
  return (
    <div className="dash-dt">
      <Hero icon="download" value={<Num>{bytesPerSecond(sum('down'), i18n.language)}</Num>} text={t('detail.downloads.items', { count: all.items.length })} title={sum('up') > 0 ? bytesPerSecond(sum('up'), i18n.language) : null} side={sum('up') > 0 ? t('detail.downloads.up') : null} />
      <Tabs value={filter} onChange={setFilter} label={t('detail.show')} items={choice(t, ['active', 'all'])} />
      <AllState all={all}>
        {all.items.length ? (
          <ul className="dash-dt-downloads">
            {all.items.map((entry) => (
              <li key={entry.key}>
                <Bar label={entry.name} value={(entry.progress || 0) * 100} end={`${Math.round((entry.progress || 0) * 100)}%`} tone={entry.progress >= 1 ? 'ok' : ''} />
                <small>{[all.many && entry.item.name, entry.state, entry.down > 0 && bytesPerSecond(entry.down, i18n.language), entry.size > 0 && bytes(entry.size, i18n.language), eta(entry) && t('detail.left', { time: eta(entry) })].filter(Boolean).join(' · ')}</small>
              </li>
            ))}
          </ul>
        ) : (
          <Empty icon="download_done">{t('widgets.downloads.nothing')}</Empty>
        )}
      </AllState>
    </div>
  )
}

function SystemDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const all = useAll(widget, 'system', 'system', {}, 15)
  const tone = (value) => (value >= 90 ? 'bad' : value >= 70 ? 'warn' : '')
  const percent = (value) => `${Math.round(value)}%`
  return (
    <AllState all={all}>
      <div className="dash-dt">
        {all.collected.ready.map(({ item, data }) => (
          <Section key={item.id}>
            <Hero icon="memory" tone={tone(data.cpu) === 'bad' ? 'bad' : ''} value={<Num>{Math.round(data.cpu)}</Num>} unit="%" text={t('widgets.system.cpu')} title={data.host || item.name} side={[data.os, data.uptime && t('widgets.system.up', { time: data.uptime })].filter(Boolean).join(' · ')} />
            <div className="dash-dt-progress">
              <Bar label={t('widgets.system.memory')} value={data.memory} end={percent(data.memory)} tone={tone(data.memory)} />
              {data.swap > 0 && <Bar label={t('widgets.system.swap')} value={data.swap} end={percent(data.swap)} tone={tone(data.swap)} />}
              {data.disks.map((disk) => (
                <Bar key={disk.mount} label={disk.mount} value={disk.percent} end={percent(disk.percent)} tone={tone(disk.percent)} />
              ))}
            </div>
            {data.load && <Facts items={['1 min', '5 min', '15 min'].map((span, index) => ['speed', t('detail.system.load', { span }), Number.isFinite(Number(data.load[index])) ? Number(data.load[index]).toLocaleString(i18n.language, { maximumFractionDigits: 2 }) : null])} />}
          </Section>
        ))}
      </div>
    </AllState>
  )
}

function ContainersDetail({ widget }) {
  const { t } = useTranslation('dash')
  const [show, setShow] = useState('all')
  const [words, setWords] = useState('')
  const all = useAll(widget, 'containers', 'containers', { filter: 'all' })
  const running = all.items.filter((container) => container.state === 'running').length
  const shown = all.items.filter((container) => (show === 'all' || (container.state === 'running') === (show === 'running')) && matches(words, container.name, container.image, container.item.name)).sort((a, b) => (a.state === 'running') - (b.state === 'running') || a.name.localeCompare(b.name))
  return (
    <AllState all={all}>
      <div className="dash-dt">
        <Hero icon="deployed_code" tone={running === all.items.length ? 'ok' : 'bad'} value={`${running} / ${all.items.length}`} text={t('fields.choices.running')} />
        <div className="dash-dt__toolbar">
          <Tabs value={show} onChange={setShow} label={t('detail.show')} items={[['all', t('fields.choices.all')], ['running', t('fields.choices.running')], ['stopped', t('detail.containers.stopped')]]} />
          <Filter value={words} onChange={setWords} />
        </div>
        <Rows items={shown.map((container) => ({ key: container.key, lead: <span className={`dash-dot dash-dot--${container.state === 'running' ? 'up' : ['paused', 'restarting'].includes(container.state) ? 'slow' : 'down'}`} />, title: container.name, text: container.image, meta: all.many ? container.item.name : null, end: container.status }))} />
      </div>
    </AllState>
  )
}

function MessagesDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const [since, setSince] = useState(widget.options.since ?? '24h')
  const [words, setWords] = useState('')
  const all = useAll(widget, 'messages', 'messages', { size: 50, since })
  if (all.empty) return all.empty
  const shown = all.items.filter((message) => matches(words, message.title, message.text, message.source)).sort((a, b) => new Date(b.date ?? 0) - new Date(a.date ?? 0))
  return (
    <div className="dash-dt">
      <div className="dash-dt__toolbar">
        <Tabs value={since} onChange={setSince} label={t('detail.range')} items={choice(t, ['1h', '12h', '24h', '7d'])} />
        <Filter value={words} onChange={setWords} />
      </div>
      <AllState all={all}>
        {shown.length ? <Rows className="dash-dt__rows--full" items={shown.map((message) => ({ key: message.key, lead: <Icon name={message.priority >= 4 ? 'priority_high' : 'notifications'} className={message.priority >= 4 ? 'dash-dt__down' : ''} />, title: message.title || message.source || message.item.name, text: message.text, meta: [message.source, all.many && message.item.name].filter(Boolean).join(' · '), end: message.date && timeAgo(message.date, i18n.language) }))} /> : <Empty icon="forum">{t('widgets.messages.none')}</Empty>}
      </AllState>
    </div>
  )
}

function StatsDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const all = useAll(widget, 'stats', 'stats', {}, 10 * 60)
  return (
    <AllState all={all}>
      <div className="dash-dt">
        {all.collected.ready.map(({ item, data }) => (
          <Section key={item.id} title={item.name} end={<OpenLink href={item.url} quiet>{t('detail.open')}</OpenLink>}>
            <Facts items={Object.entries(data).filter(([, value]) => Number.isFinite(value)).map(([key, value]) => ['tag', t(`widgets.stats.keys.${key}`, { defaultValue: key }), value.toLocaleString(i18n.language)])} />
          </Section>
        ))}
      </div>
    </AllState>
  )
}

function SyncDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const all = useAll(widget, 'sync', 'status')
  return (
    <AllState all={all}>
      <div className="dash-dt">
        {all.collected.ready.map(({ item, data }) => {
          const waiting = data.folders.filter((folder) => folder.percent < 100 && !folder.paused).length
          return (
            <Section key={item.id}>
              <Hero icon="sync" tone={data.folders.some((folder) => folder.state === 'error') ? 'bad' : 'ok'} value={`${data.folders.length - waiting} / ${data.folders.length}`} text={t('detail.sync.folders')} title={item.name} side={t('widgets.sync.devices', { connected: data.devices.connected, total: data.devices.total })} />
              <div className="dash-dt-progress">
                {data.folders.map((folder) => (
                  <div key={folder.id}>
                    <Bar label={folder.label} value={folder.percent} end={t(`widgets.sync.states.${folder.paused ? 'paused' : folder.state}`, { defaultValue: folder.state })} tone={folder.state === 'error' ? 'bad' : folder.percent >= 100 ? 'ok' : ''} />
                    {folder.needBytes > 0 && <small>{t('detail.left', { time: bytes(folder.needBytes, i18n.language) })}</small>}
                  </div>
                ))}
              </div>
            </Section>
          )
        })}
      </div>
    </AllState>
  )
}

function ServerDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const { account } = useAccountSettings()
  const owner = isOwner(account)
  const { data, reload } = useRemote(owner ? 'site:health' : null, () => hubGet('/hub/health'), { refresh: 60, enabled: Boolean(owner), private: true })
  if (!data) return <S.ServerView widget={widget} />
  const services = ['accounts', 'bot', 'profile', 'site'].filter((key) => data[key])
  const ok = (service) => service.ok !== false && service.ready !== false
  const bad = services.filter((key) => !ok(data[key])).length
  const icons = { accounts: 'account_circle', bot: 'smart_toy', profile: 'id_card', site: 'language' }
  return (
    <div className="dash-dt">
      <Hero icon={bad ? 'error' : 'check_circle'} tone={bad ? 'bad' : 'ok'} value={`${services.length - bad} / ${services.length}`} text={bad ? t('widgets.status.someDown', { count: bad }) : t('widgets.status.allUp')} title={data.checkedAt && timeAgo(data.checkedAt, i18n.language)} side={t('detail.server.checked')} />
      <Rows
        items={services.map((key) => {
          const service = data[key]
          const days = Math.floor((service.uptimeMs ?? 0) / 86_400_000)
          return {
            key,
            lead: <Icon name={icons[key]} />,
            title: t(`widgets.server.services.${key}`),
            text: service.error ?? [Number.isFinite(service.uptimeMs) && service.uptimeMs !== null && (days ? t('widgets.server.days', { count: days }) : t('widgets.server.hours', { count: Math.floor(service.uptimeMs / 3_600_000) })), service.memoryMb && `${service.memoryMb} MB`, Number.isFinite(service.ping) && t('detail.server.discord', { ms: service.ping }), service.ms > 0 && t('detail.server.answer', { ms: service.ms }), service.node && `Node ${service.node}`, service.status && `HTTP ${service.status}`].filter(Boolean).join(' · '),
            end: <span className={`dash-chip ${ok(service) ? 'dash-chip--ok' : 'dash-chip--warn'}`}>{ok(service) ? t('widgets.status.up') : t('widgets.status.down')}</span>,
          }
        })}
      />
      <div className="dash-row">
        <button type="button" className="dash-button dash-button--quiet dash-button--small" onClick={reload}>
          <Icon name="refresh" />
          {t('menu.refresh')}
        </button>
      </div>
    </div>
  )
}

/* Your own card with everything on it, and what the server and the site know about you. */
function DiscordDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const { account } = useAccountSettings()
  const { data: me, error, reload } = S.useMyProfile(account)
  const card = <S.DiscordView widget={over(widget, { backdrop: widget.options.backdrop === 'nameplate' ? 'nameplate' : 'banner', username: true, tag: true, serverIcons: true, badges: true, statusLine: true, devices: true, activities: 'all', progress: true })} detail />
  if (!loggedInOf(account)) return card
  const { member, stats } = me?.discord ?? {}
  const text = (key) => t(`detail.discord.${key}`)
  return (
    <div className="dash-dt">
      {card}
      {!me && (error ? <LoadError error={error} onRetry={reload} /> : <Loading lines={5} />)}
      {me && (
        <>
          <div className="dash-row">
            <Link className="dash-button dash-button--small" to={keyPath(me.key)}>
              <Icon name="person" />
              {text('profile')}
            </Link>
            <Link className="dash-button dash-button--quiet dash-button--small" to={`${keyPath(me.key)}?edit=profile`}>
              <Icon name="edit" />
              {text('edit')}
            </Link>
            <OpenLink href={`https://discord.com/users/${me.discordId}`} quiet>
              {text('open')}
            </OpenLink>
            <CopyButton text={me.discordId}>{text('copyId')}</CopyButton>
          </div>
          <Section title={text('activity')}>
            <S.LevelBar level={stats?.level} />
            <S.MyFacts me={me} dates={false} />
          </Section>
          {(me.about?.hobbies?.length > 0 || (me.about?.gender && me.about.gender !== 'unsaid')) && (
            <Section title={text('about')}>
              <AboutChips about={me.about} />
            </Section>
          )}
          <Section title={text('server')}>
            <S.MyFacts
              me={me}
              numbers={false}
              more={[
                ['cake', text('birthday'), me.birthday && birthdayLabel(me.birthday, i18n.language)],
                ['visibility', text('visibility'), text(`visible_${me.visibility}`)],
              ]}
            />
          </Section>
          {member?.roles?.length > 0 && (
            <Section title={text('roles')}>
              <S.RoleChips roles={member.roles} />
            </Section>
          )}
        </>
      )}
    </div>
  )
}

/* The hub's overview (HubDiscordView, HubSiteView), all of it. */
function HubDiscordDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const { data } = S.useHubOverview()
  const stats = data?.discord?.stats
  if (!stats) return <S.HubDiscordView widget={widget} />
  const number = (value) => value.toLocaleString(i18n.language)
  const ranking = (items) => {
    const most = Math.max(...items.map((item) => item.total))
    return (
      <div className="dash-dt-progress">
        {items.map((item) => (
          <Bar key={item.name} label={item.name} value={(item.total / most) * 100} end={number(item.total)} />
        ))}
      </div>
    )
  }
  const guilds = data.discord.guilds ?? []
  return (
    <div className="dash-dt">
      <Hero icon="groups" value={number(stats.status.online + stats.status.idle + stats.status.dnd)} text={t('widgets.hubdiscord.online')} title={number(stats.users)} side={t('widgets.hubdiscord.people')} />
      <Facts
        items={[
          ['schedule', t('widgets.hubdiscord.idle'), number(stats.status.idle)],
          ['block', t('widgets.hubdiscord.dnd'), number(stats.status.dnd)],
          ['volume_up', t('widgets.hubdiscord.voice'), number(stats.inVoice)],
          ['smart_toy', t('widgets.hubdiscord.bots'), number(stats.bots)],
        ]}
      />
      {stats.playing.length > 0 && <Section title={t('widgets.hubdiscord.playing')}>{ranking(stats.playing)}</Section>}
      {stats.listening.length > 0 && <Section title={t('widgets.hubdiscord.listening')}>{ranking(stats.listening)}</Section>}
      {stats.voice.length > 0 && (
        <Section title={t('widgets.hubdiscord.voice')}>
          <Rows items={stats.voice.map((channel) => ({ key: channel.id, lead: <Icon name="volume_up" />, title: channel.name, text: channel.members.map((member) => member.displayName).join(', '), end: channel.members.length }))} />
        </Section>
      )}
      {guilds.length > 0 && (
        <Section title={t('widgets.hubdiscord.servers')}>
          <Rows items={guilds.map((guild) => ({ key: guild.id, lead: guild.icon ? <img className="dash-dt__face" src={guild.icon} width={36} height={36} alt="" /> : <Icon name="groups" />, title: guild.name, text: t('widgets.hubdiscord.of', { online: number(guild.online), total: number(guild.memberCount) }) }))} />
        </Section>
      )}
      <OpenHub />
    </div>
  )
}

function HubSiteDetail({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const { data } = S.useHubOverview()
  if (!data?.accounts) return <S.HubSiteView widget={widget} />
  const { users, newThisWeek, activeThisWeek, activeSessions } = data.accounts
  const number = (value) => value.toLocaleString(i18n.language)
  return (
    <div className="dash-dt">
      <Hero icon="group" value={number(users)} text={t('widgets.hubsite.accounts')} title={`+${number(newThisWeek)}`} side={t('widgets.hubsite.new')} />
      <Facts
        items={[
          ['monitoring', t('widgets.hubsite.active'), number(activeThisWeek)],
          ['devices', t('widgets.hubsite.sessions'), number(activeSessions)],
        ]}
      />
      {data.recentActivity?.length > 0 && (
        <Section title={t('widgets.hubsite.recent')}>
          <Rows items={data.recentActivity.map((entry) => ({ key: entry.seq, lead: <Icon name={entry.level === 'risky' ? 'warning' : 'history'} />, title: entry.actor?.name ?? t('widgets.hubsite.someone'), text: readable(entry.summary), end: timeAgo(entry.at, i18n.language) }))} />
        </Section>
      )}
      <OpenHub />
    </div>
  )
}

function OpenHub() {
  const { t } = useTranslation('dash')
  return (
    <div className="dash-row">
      <Link className="dash-button dash-button--quiet dash-button--small" to="/hub">
        <Icon name="hub" />
        {t('widgets.server.unlock')}
      </Link>
    </div>
  )
}

/* ---------- people ---------- */

function BirthdaysDetail() {
  const { t, i18n } = useTranslation('dash')
  const { account } = useAccountSettings()
  const [words, setWords] = useState('')
  const loggedIn = loggedInOf(account)
  const { data, error, reload } = useRemote(loggedIn ? `site:birthdays:${account.id ?? ''}` : null, () => loadBirthdays(), { refresh: 60 * 60, enabled: loggedIn, private: true })
  if (!loggedIn) return <Empty icon="cake">{t('widgets.birthdays.login')}</Empty>
  if (!data) return error ? <LoadError error={error} onRetry={reload} /> : <Loading lines={8} />
  const people = (data.people ?? []).map((person) => ({ ...person, days: daysUntil(person) })).sort((a, b) => a.days - b.days)
  if (!people.length) return <Empty icon="cake">{t('widgets.birthdays.none')}</Empty>
  const when = (days) => (days === 0 ? t('widgets.birthdays.today') : days === 1 ? t('widgets.birthdays.tomorrow') : t('widgets.birthdays.inDays', { count: days }))
  const face = (person, size) => (person.avatarUrl ? <SoftImage className="dash-dt__face" src={person.avatarUrl.replace(/([?&]size=)\d+/, `$1${size > 60 ? 256 : 128}`)} width={size} height={size} /> : <Icon name="person" />)
  const first = people.filter((person) => person.days === people[0].days)
  const shown = people.filter((person) => matches(words, person.name, birthdayLabel(person, i18n.language)))
  // By month, from the next one on; this month's passed ones come last, next year.
  const months = new Map()
  for (const person of shown) {
    const date = new Date()
    date.setDate(date.getDate() + person.days)
    const key = `${date.getFullYear()}-${date.getMonth()}`
    months.set(key, [...(months.get(key) ?? []), person])
  }
  return (
    <div className="dash-dt">
      <Hero
        lead={<span className="dash-dt__faces">{first.slice(0, 3).map((person) => <span key={person.key}>{face(person, 88)}</span>)}</span>}
        value={first.map((person) => person.name).join(' & ')}
        text={longDate(new Date(Date.now() + people[0].days * 86_400_000), i18n.language, { year: undefined })}
        title={when(people[0].days)}
        side={t('detail.birthdays.next')}
      />
      {people.length > 8 && <Filter value={words} onChange={setWords} />}
      {[...months].map(([key, list]) => {
        const [year, month] = key.split('-').map(Number)
        return (
          <Section key={key} title={new Date(year, month, 1).toLocaleDateString(i18n.language, { month: 'long', ...(year !== new Date().getFullYear() ? { year: 'numeric' } : {}) })}>
            <Rows className="dash-dt__rows--grid" items={list.map((person) => ({ key: person.key, ...(person.account ? { to: keyPath(person.key) } : {}), lead: face(person, 44), title: person.name, meta: birthdayLabel(person, i18n.language), end: when(person.days) }))} />
          </Section>
        )
      })}
      {!shown.length && <p className="dash-muted">{t('detail.noMatch')}</p>}
    </div>
  )
}

function NotificationsDetail({ widget }) {
  const { t } = useTranslation('dash')
  const [show, setShow] = useState('all')
  return (
    <div className="dash-dt">
      <Tabs value={show} onChange={setShow} label={t('detail.show')} items={[['all', t('fields.choices.all')], ['unread', t('detail.unread')]]} />
      <S.NotificationsView widget={over(widget, { unreadOnly: show === 'unread' })} max={100} />
    </div>
  )
}

function LobbyCatDetail({ widget }) {
  const { t } = useTranslation('dash')
  return (
    <div className="dash-dt">
      <S.LobbyCatWidgetView widget={widget} preview />
      <p className="dash-muted">{t('widgets.lobbycat.text')}</p>
      <div className="dash-row">
        <button type="button" className="dash-button dash-button--small" onClick={sendCatHome}>
          <Icon name="home" />
          {t('detail.cat.home')}
        </button>
      </div>
    </div>
  )
}

/* ---------- your own ---------- */

function FrameDetail({ widget, View, url }) {
  const { t } = useTranslation('dash')
  return (
    <div className="dash-dt dash-dt--fill">
      <View widget={widget} />
      {url && (
        <footer className="dash-dt__foot">
          <span>{hostOf(url)}</span>
          <OpenLink href={url} quiet>
            {t('detail.open')}
          </OpenLink>
        </footer>
      )}
    </div>
  )
}

/* The values, and the whole answer to find more paths in. */
function ApiDetail({ widget }) {
  const { t } = useTranslation('dash')
  const { url: rawUrl, integration, path = '' } = widget.options
  const url = integration ? '' : withScheme(rawUrl)
  // The card's own request and answer; this only reads it.
  const { data } = useRemote(integration || url ? `api:${widget.id}:${integration ? `${integration}:${path}` : url}` : null, () => new Promise(() => {}), { refresh: 3600, enabled: Boolean(integration || url), private: Boolean(integration || widget.options.headerValue) })
  const text = data ? JSON.stringify(data, null, 2) : ''
  return (
    <div className="dash-dt">
      <B.ApiView widget={widget} />
      {text && (
        <Section title={t('detail.api.raw')} end={<CopyButton text={text} />}>
          <pre className="dash-dt__code">{text.slice(0, 50_000)}</pre>
        </Section>
      )}
    </div>
  )
}

const MusicDetail = lazy(() => import('./music/MusicDetail.jsx'))
const CalculatorDetail = lazy(() => import('./CalculatorDetail.jsx'))

const DETAILS = {
  music: MusicDetail,
  calculator: CalculatorDetail,
  converter: ({ widget }) => <ConverterView widget={widget} detail />,
  clock: ClockDetail,
  worldclock: WorldClockDetail,
  countdown: CountdownDetail,
  progress: ProgressDetail,
  note: NoteDetail,
  timer: ({ widget }) => <TimerView widget={widget} detail />,
  todo: TasksDetail,
  food: FoodDetail,
  dailynote: DailyNoteDetail,
  search: SearchDetail,
  bookmarks: BookmarksDetail,
  status: StatusDetail,
  site: SiteDetail,
  feed: FeedDetail,
  releases: ReleasesDetail,
  repo: RepoDetail,
  hackernews: HackerNewsDetail,
  markets: MarketsDetail,
  exchange: ExchangeDetail,
  minecraft: MinecraftDetail,
  media: MediaDetail,
  library: LibraryDetail,
  mediacal: MediaCalendarDetail,
  photos: PhotosDetail,
  slideshow: SlideshowDetail,
  image: ImageDetail,
  cat: CatDetail,
  dns: DnsDetail,
  smarthome: SmartHomeDetail,
  uptime: UptimeDetail,
  downloads: DownloadsDetail,
  system: SystemDetail,
  containers: ContainersDetail,
  messages: MessagesDetail,
  stats: StatsDetail,
  sync: SyncDetail,
  server: ServerDetail,
  discord: DiscordDetail,
  hubdiscord: HubDiscordDetail,
  hubsite: HubSiteDetail,
  birthdays: BirthdaysDetail,
  lobbycode: LobbyCode,
  notifications: NotificationsDetail,
  lobbycat: LobbyCatDetail,
  files: ({ widget }) => <V.FilesView widget={over(widget, { count: 200 })} />,
  iframe: ({ widget }) => <FrameDetail widget={widget} View={B.IframeView} url={withScheme(widget.options.url)} />,
  html: ({ widget }) => <FrameDetail widget={widget} View={B.HtmlView} />,
  api: ApiDetail,
}

export default function WidgetDetails({ widget, View }) {
  const Detail = DETAILS[widget.type]
  return Detail ? <Detail widget={widget} /> : <View widget={widget} editing={false} detail />
}
