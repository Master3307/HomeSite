import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { useAccountSettings } from '../../lib/accountSettings.jsx'
import { birthdayLabel, daysUntil, loadBirthdays } from '../../lib/birthdays.js'
import { formatLocal, readable } from '../../lib/fdcTime.js'
import { hubGet } from '../../lib/hub.js'
import { fetchLobby, getUpdatedDate } from '../../lib/lobby.js'
import { catNotice } from '../../lib/lobbyCat.js'
import { apiUrl, keyPath, loadProfile as loadMemberProfile } from '../../lib/members.js'
import { NOTIFICATIONS_EVENT, loadNotifications, markRead, removeNotifications } from '../../lib/moderation.js'
import { discordInviteUrl, isOwner, siteConfig } from '../../lib/siteConfig.js'
import { Empty, LoadError, Loading, Num, timeAgo, useRemote } from './kit.jsx'
import CatHome, { CatHomeFrame } from '../cult/CatHome.jsx'
import { LobbyCatStill } from '../cult/LobbyCat.jsx'
import { AboutChips } from '../cult/AboutMe.jsx'
import { Bar, Facts } from './detailParts.jsx'
import { SoftImage } from './widgetsFeeds.jsx'
import { CAT_WIDTH, catOptionsOf } from '../../lib/catPlace.js'
import { isColor } from '../../lib/dashSettings.js'

/*
 * This site on the board: your own live Discord card, upcoming birthdays and the lobby code of the cult, your notifications, and (the owner,
 * with the hub unlocked) the health of the site's services.
 */

const DiscordCard = lazy(() => import('../DiscordCard.jsx'))
const TapCounter = lazy(() => import('../cult/TapCounter.jsx'))

/* ---------- the lobby cat (only ever one, see SiteCat.jsx) ---------- */

/**
 * The cat with the widget's options, plus its counters if wanted. Placed by
 * the board (on a widget's edge or a search box) or Dash.jsx (the main
 * search bar), always as an overlay, never inside a card (cards clip).
 * `room`: its cell, which its home has to fit into.
 */
export function DashLobbyCat({ options, name = '', className = '', room = null }) {
  const { counters = 'off', countersAt = 'under', align = 'center' } = options
  const home = catHomeOf(options)
  return (
    <Suspense fallback={null}>
      <div className={`dash-lobbycat dash-lobbycat--${align} ${className}`.trim()}>
        {counters !== 'off' && countersAt === 'beside' && <TapCounter variant={counters} className="dash-lobbycat__counters" />}
        <CatHome options={catOptionsOf(name, options)} home={home} room={home && room} />
      </div>
    </Suspense>
  )
}

/* What the cat lives in, from the widget's options (null: nothing, or it sits on a search bar). */
export function catHomeOf({ placement = 'widget', home = 'cushion', homeColor = '', homePattern = 'plain', homeBowl = true }) {
  if (placement !== 'widget' || home === 'nohome') return null
  return { look: ['basket', 'box'].includes(home) ? home : 'cushion', color: isColor(homeColor) ? homeColor : '', pattern: homePattern, bowl: homeBowl }
}

/* The editor's preview: a still cat (there's only one real one), in its home, on the edge it sits on. */
function LobbyCatPreview({ options, name }) {
  const { t } = useTranslation('dash')
  const { size = 100, align = 'center', flip = false, bubble = 'left', counters = 'off', countersAt = 'under', placement = 'widget' } = options
  // Bigger ones wouldn't fit into the preview.
  const width = Math.round((CAT_WIDTH * Math.max(40, Math.min(130, Number(size) || 100))) / 100)
  return (
    <div className="dash-lobbycat-preview">
      <div className={`dash-lobbycat-preview__cat dash-lobbycat-preview__cat--${align}`}>
        <CatHomeFrame home={catHomeOf(options)} name={name} width={width}>
          <div className="cat-host">
            <LobbyCatStill width={width} flip={flip}>
              {bubble !== 'off' && (
                <div className={`cat-speech${bubble === 'left' ? '' : ` cat-speech--${bubble}`}`}>
                  <p className="cat-speech__text">{t('widgets.lobbycat.meow')}</p>
                </div>
              )}
              {counters !== 'off' && countersAt === 'under' && (
                <Suspense fallback={null}>
                  <TapCounter variant={counters} className="cat-counters" />
                </Suspense>
              )}
            </LobbyCatStill>
          </div>
        </CatHomeFrame>
      </div>
      <div className="dash-lobbycat-preview__edge">
        {placement !== 'widget' && (
          <span className="material-symbols-outlined" aria-hidden="true">
            search
          </span>
        )}
      </div>
      {counters !== 'off' && countersAt === 'beside' && (
        <Suspense fallback={null}>
          <TapCounter variant={counters} className="dash-lobbycat__counters" />
        </Suspense>
      )}
    </div>
  )
}

/* In its grid cell the widget only shows while editing (the cat itself is an overlay). */
function LobbyCatWidgetView({ widget, editing, preview }) {
  const { t } = useTranslation('dash')
  if (preview) return <LobbyCatPreview options={widget.options} name={widget.title} />
  if (!editing) return null
  // Its home stands in the cell and says enough.
  if (catHomeOf(widget.options)) return null
  const where = widget.options.placement ?? 'widget'
  return (
    <div className="dash-lobbycat-cell">
      <span className="material-symbols-outlined" aria-hidden="true">
        pets
      </span>
      <small>{t(`widgets.lobbycat.where_${where}`)}</small>
    </div>
  )
}

const loggedInOf = (account) => Boolean(account && !account.local && !account.isAdminSession)

/** Your own member profile (level, roles, hobbies, dates), next to the live card. */
function useMyProfile(account, enabled = true) {
  const id = loggedInOf(account) ? account.discordUserId : null
  return useRemote(`site:me:${id}`, () => loadMemberProfile(id), { refresh: 60, enabled: Boolean(id) && enabled, private: true })
}

/** Points on the way to the next level, as a bar. */
function LevelBar({ level }) {
  const { t, i18n } = useTranslation('dash')
  if (!level) return null
  const { isMaxLevel, pointsIntoLevel = 0, pointsNeeded = 1 } = level.progress ?? {}
  const number = (value) => value.toLocaleString(i18n.language)
  return (
    <Bar
      label={`${t('widgets.discord.level', { level: level.level })} · ${level.rank}`}
      value={isMaxLevel ? 100 : (100 * pointsIntoLevel) / Math.max(1, pointsNeeded)}
      end={isMaxLevel ? number(level.points) : `${number(pointsIntoLevel)} / ${number(pointsNeeded)}`}
    />
  )
}

/** What the server and the site count about you, and since when you're there. */
function MyFacts({ me, numbers = true, dates = true, more = [] }) {
  const { t, i18n } = useTranslation('dash')
  const { member, user, stats } = me.discord ?? {}
  const text = (key) => t(`detail.discord.${key}`)
  const number = (value) => Number(value ?? 0).toLocaleString(i18n.language)
  const date = (iso) => iso && formatLocal(iso, i18n.language, { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <Facts
      items={[
        ...(numbers
          ? [
              ['star', text('points'), stats?.level && number(stats.level.points)],
              ['volunteer_activism', text('petsGiven'), stats?.pets && number(stats.pets.given)],
              ['favorite', text('petsReceived'), stats?.pets && number(stats.pets.received)],
              ['bolt', text('bestCombo'), stats?.pets && number(stats.pets.bestCombo)],
              ['touch_app', text('taps'), number(me.site.taps)],
              ['pets', text('lobbyPets'), number(me.site.lobbyPets)],
            ]
          : []),
        ...(dates
          ? [
              ['group', text('joined'), date(member?.joined_at)],
              ['diamond', text('boosting'), date(member?.premium_since)],
              ['event', text('discordSince'), date(user?.created_at)],
              ['home', text('siteSince'), date(me.site.memberSince)],
            ]
          : []),
        ...more,
      ]}
    />
  )
}

const RoleChips = ({ roles }) =>
  roles?.length > 0 && (
    <ul className="dash-w-discord__chips">
      {roles.map((role) => (
        <li key={role.id} style={role.color ? { '--role': role.color } : undefined}>
          <i aria-hidden="true" />
          {role.name}
        </li>
      ))}
    </ul>
  )

/*
 * Your own Discord card, what's on it is up to the widget. The site owner's
 * comes from the profile API (as on the home page); everyone else's status
 * comes from the bot, which only sees people on the server: not joined, the
 * card shows the name and picture and asks to join. `detail`: opened big
 * (DiscordDetail in WidgetDetails.jsx), which has the rest below it.
 */
function DiscordView({ widget, detail = false }) {
  const { t } = useTranslation('dash')
  const { account, isAccountLoading } = useAccountSettings()
  // The defaults are the widget's fields (widgets.jsx).
  const options = { picture: 'discordpic', decoration: true, pictureSound: true, nameFrom: 'servername', nameColor: 'role', username: true, tag: true, serverIcons: true, badges: true, backdrop: 'off', statusLine: true, devices: true, activities: 'one', prefer: 'music', progress: true, ...widget.options }
  const { picture, backdrop, level, numbers, memberSince, hobbies, roles } = options
  const discordId = loggedInOf(account) ? account.discordUserId : null
  const [joined, setJoined] = useState(true)
  const { data: me } = useMyProfile(account, picture === 'bongoavatar' || backdrop === 'banner' || level || numbers || memberSince || hobbies || roles)
  const load = useMemo(
    () =>
      discordId && discordId !== siteConfig.ownerDiscordId
        ? async () => {
            const profile = await loadMemberProfile(discordId)
            setJoined(Boolean(profile?.discord?.member))
            if (!profile?.discord) throw new Error(t('widgets.discord.unavailable'))
            return profile.discord
          }
        : null,
    [discordId, t],
  )
  if (isAccountLoading) return <Loading lines={3} />
  if (!discordId) return <Empty icon="login">{t('widgets.discord.login')}</Empty>
  const bannerUrl = backdrop === 'banner' && me ? ((me.banner && apiUrl(me.banner.url)) ?? me.discord?.user?.banner) : null
  const own = !detail && me
  return (
    <div className={`dash-w-discord${detail ? ' dash-w-discord--open' : ''}${bannerUrl || level || numbers || memberSince || hobbies || roles || options.activities === 'all' ? ' dash-w-discord--more' : ''}`}>
      <div className="dash-w-discord__card">
        {bannerUrl && <img className="dash-w-discord__banner" src={bannerUrl} alt="" style={me.banner ? { objectPosition: `50% ${me.banner.y}%` } : undefined} />}
        <Suspense fallback={<Loading lines={3} />}>
          <DiscordCard
            load={load}
            interval={load ? 20_000 : undefined}
            show={{ ...options, plate: backdrop === 'nameplate' }}
            picture={picture === 'bongoavatar' && me?.bongo?.imageUrl ? apiUrl(me.bongo.imageUrl) : ''}
          >
            {own && level && <LevelBar level={me.discord?.stats?.level} />}
            {own && (numbers || memberSince) && <MyFacts me={me} numbers={numbers} dates={memberSince} />}
            {own && hobbies && <AboutChips about={me.about} />}
            {own && roles && <RoleChips roles={me.discord?.member?.roles} />}
          </DiscordCard>
        </Suspense>
      </div>
      {!joined && (
        <p className="dash-w-discord__join">
          <span className="material-symbols-outlined" aria-hidden="true">
            info
          </span>
          <span>{t('widgets.discord.join')}</span>
          {discordInviteUrl && (
            <a className="dash-button dash-button--small" href={discordInviteUrl} target="_blank" rel="noopener noreferrer">
              {t('widgets.discord.joinButton')}
            </a>
          )}
        </p>
      )}
    </div>
  )
}

/* The Bongo Cat lobby code; opened big it's /cult's own panel, where a new code is submitted, too. */
function LobbyCodeView() {
  const { t, i18n } = useTranslation(['dash', 'lobby-code'])
  const load = async (signal) => {
    const { data, status } = await fetchLobby(signal)
    if (!data || typeof data !== 'object') throw new Error(t(status ? 'lobby-code:errors.requestFailed' : 'lobby-code:errors.loadFailed', { status }))
    return data
  }
  const { data, error, reload } = useRemote('site:lobby-code', load, { refresh: 60 })
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return undefined
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])
  if (!data) return error ? <LoadError error={error} onRetry={reload} /> : <Loading lines={2} />
  const code = typeof data.code === 'string' ? data.code : ''
  if (!code) return <Empty icon="key">{t('lobby-code:noActiveLobbyPlaceholder')}</Empty>
  const updated = getUpdatedDate(data)
  const by = data.updatedBy?.displayName || data.updatedBy?.username
  const copy = () =>
    navigator.clipboard?.writeText(code).then(
      () => {
        setCopied(true)
        catNotice('lobby-copied')
      },
      () => {},
    )
  return (
    <div className="dash-w-lobby">
      <button type="button" className="dash-w-lobby__code" onClick={copy} title={t('lobby-code:copyButton.copyAriaLabel')} aria-label={`${t('lobby-code:copyButton.copyAriaLabel')}: ${code}`}>
        <span>{code}</span>
        <span className="material-symbols-outlined" aria-hidden="true">
          {copied ? 'check' : 'content_copy'}
        </span>
      </button>
      <small role="status">{copied ? t('lobby-code:copyButton.copied') : [by, updated && timeAgo(updated, i18n.language)].filter(Boolean).join(' · ')}</small>
    </div>
  )
}

function BirthdaysView({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const { account } = useAccountSettings()
  const loggedIn = loggedInOf(account)
  const { data, error, reload } = useRemote(loggedIn ? `site:birthdays:${account.id ?? ''}` : null, () => loadBirthdays(), { refresh: 60 * 60, enabled: loggedIn, private: true })
  if (!loggedIn) return <Empty icon="cake">{t('widgets.birthdays.login')}</Empty>
  if (!data) return error ? <LoadError error={error} onRetry={reload} /> : <Loading lines={3} />
  const count = Math.max(1, Math.min(20, Number(widget.options.count) || 5))
  const upcoming = (data.people ?? [])
    .map((person) => ({ ...person, days: daysUntil(person) }))
    .sort((a, b) => a.days - b.days)
    .slice(0, count)
  if (!upcoming.length) return <Empty icon="cake">{t('widgets.birthdays.none')}</Empty>
  return (
    <ul className="dash-w-bday">
      {upcoming.map((person) => {
        const content = (
          <>
            {person.avatarUrl ? <SoftImage className="dash-w-bday__face" src={person.avatarUrl} width={32} height={32} /> : <span className="material-symbols-outlined dash-w-bday__face" aria-hidden="true">person</span>}
            <span className="dash-w-bday__text">
              <strong>{person.name}</strong>
              <small>{birthdayLabel(person, i18n.language)}</small>
            </span>
            <span className={`dash-w-bday__when${person.days === 0 ? ' is-today' : ''}`}>{person.days === 0 ? t('widgets.birthdays.today') : person.days === 1 ? t('widgets.birthdays.tomorrow') : t('widgets.birthdays.inDays', { count: person.days })}</span>
          </>
        )
        return <li key={person.key}>{person.account ? <Link to={keyPath(person.key)}>{content}</Link> : <div>{content}</div>}</li>
      })}
    </ul>
  )
}

function NotificationsView({ widget, max = 0 }) {
  const { t, i18n } = useTranslation('dash')
  const { account } = useAccountSettings()
  const loggedIn = loggedInOf(account)
  const { data, error, reload } = useRemote(loggedIn ? `site:notifications:${account.id ?? ''}` : null, () => loadNotifications(), { refresh: 2 * 60, enabled: loggedIn, private: true })
  const [changes, setChanges] = useState({ read: new Set(), gone: new Set(), all: false })
  const [busy, setBusy] = useState(false)
  if (!loggedIn) return <Empty icon="notifications">{t('widgets.notifications.login')}</Empty>
  if (!data) return error ? <LoadError error={error} onRetry={reload} /> : <Loading lines={3} />
  const count = max || Math.max(1, Math.min(20, Number(widget.options.count) || 5))
  // What was just marked or removed shows at once; the next load confirms it.
  const all = (data.items ?? []).filter((item) => !changes.gone.has(item.id)).map((item) => (changes.all || changes.read.has(item.id) ? { ...item, readAt: item.readAt ?? 'now' } : item))
  const unread = all.filter((item) => !item.readAt).length
  const items = all.filter((item) => !widget.options.unreadOnly || !item.readAt).slice(0, count)
  async function act(run, change) {
    setBusy(true)
    setChanges(change)
    try {
      const result = await run()
      if (typeof result?.unread === 'number') window.dispatchEvent(new CustomEvent(NOTIFICATIONS_EVENT, { detail: { unread: result.unread } }))
    } finally {
      setBusy(false)
      reload()
    }
  }
  return (
    <div className="dash-w-notes">
      <p className="dash-w-notes__head">
        <Link to="/cult/notifications">{unread ? t('widgets.notifications.unread', { count: unread }) : t('widgets.notifications.allRead')}</Link>
        {unread > 0 && (
          <button type="button" className="dash-link-button" disabled={busy} onClick={() => act(() => markRead(), (current) => ({ ...current, all: true }))}>
            {t('widgets.notifications.readAll')}
          </button>
        )}
      </p>
      {items.length ? (
        <ul>
          {items.map((item) => (
            <li key={item.id} className={item.readAt ? undefined : 'is-unread'}>
              <Link to={item.link && item.link.startsWith('/') ? item.link : '/cult/notifications'} onClick={() => !item.readAt && markRead([item.id]).catch(() => {})}>
                <strong>{item.title}</strong>
                {item.body && <span>{item.body}</span>}
                <small>{timeAgo(item.createdAt, i18n.language)}</small>
              </Link>
              <span className="dash-w-notes__tools">
                {!item.readAt && (
                  <button type="button" className="dash-tool" disabled={busy} onClick={() => act(() => markRead([item.id]), (current) => ({ ...current, read: new Set([...current.read, item.id]) }))} aria-label={t('widgets.notifications.markRead')} title={t('widgets.notifications.markRead')}>
                    <span className="material-symbols-outlined">done</span>
                  </button>
                )}
                <button type="button" className="dash-tool dash-tool--danger" disabled={busy} onClick={() => act(() => removeNotifications([item.id]), (current) => ({ ...current, gone: new Set([...current.gone, item.id]) }))} aria-label={t('widgets.notifications.remove')} title={t('widgets.notifications.remove')}>
                  <span className="material-symbols-outlined">close</span>
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="dash-muted">{t('widgets.notifications.none')}</p>
      )}
    </div>
  )
}

const SERVICE_ICON = { accounts: 'account_circle', bot: 'smart_toy', profile: 'id_card', site: 'language' }

/* Not the owner, the hub locked, or still loading. */
function HubState({ icon, owner, error, reload }) {
  const { t } = useTranslation('dash')
  if (!owner) return <Empty icon={icon}>{t('widgets.server.owner')}</Empty>
  if (!error) return <Loading lines={4} />
  return (
    <Empty
      icon="lock"
      action={
        <Link className="dash-button dash-button--quiet dash-button--small" to="/hub">
          {t('widgets.server.unlock')}
        </Link>
      }
    >
      {t('widgets.server.locked')}
      <button type="button" className="dash-link-button" onClick={reload}>
        {t('widgets.retry')}
      </button>
    </Empty>
  )
}

/* The hub's overview: one request for every widget made from it. */
function useHubOverview() {
  const { account } = useAccountSettings()
  const owner = isOwner(account)
  return { owner, ...useRemote(owner ? 'site:hub' : null, () => hubGet('/hub/overview'), { refresh: 120, enabled: owner, private: true }) }
}

const Cells = ({ items }) => {
  const { i18n } = useTranslation('dash')
  return (
    <ul className="dash-w-dns__cells">
      {items.map(([label, value]) => (
        <li key={label}>
          <strong>
            <Num>{(value ?? 0).toLocaleString(i18n.language)}</Num>
          </strong>
          <small>{label}</small>
        </li>
      ))}
    </ul>
  )
}

function HubDiscordView({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const { owner, data, error, reload } = useHubOverview()
  if (!data) return <HubState icon="groups" owner={owner} error={error} reload={reload} />
  const stats = data.discord?.stats
  if (!stats) return <LoadError error={data.discord?.error} onRetry={reload} />
  const show = widget.options.show ?? 'playing'
  const items =
    show === 'voice'
      ? stats.voice.map((channel) => ({ name: channel.name, total: channel.members.length }))
      : show === 'servers'
        ? (data.discord.guilds ?? []).map((guild) => ({ name: guild.name, total: guild.online }))
        : (stats[show] ?? [])
  const most = Math.max(1, ...items.map((item) => item.total))
  return (
    <div className="dash-w-hub">
      <Cells
        items={[
          [t('widgets.hubdiscord.online'), stats.status.online + stats.status.idle + stats.status.dnd],
          [t('widgets.hubdiscord.voice'), stats.inVoice],
          [t('widgets.hubdiscord.playing'), stats.playingTotal],
          [t('widgets.hubdiscord.listening'), stats.listeningTotal],
        ]}
      />
      {items.length > 0 && (
        <ul className="dash-meters">
          {items.slice(0, 8).map((item) => (
            <li key={item.name} className="dash-meter">
              <span className="dash-meter__label" title={item.name}>
                {item.name}
              </span>
              <span className="dash-meter__bar" aria-hidden="true">
                <span style={{ width: `${(item.total / most) * 100}%` }} />
              </span>
              <strong>{item.total.toLocaleString(i18n.language)}</strong>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function HubSiteView({ widget }) {
  const { t, i18n } = useTranslation('dash')
  const { owner, data, error, reload } = useHubOverview()
  if (!data?.accounts) return <HubState icon="monitoring" owner={owner} error={error} reload={reload} />
  return (
    <div className="dash-w-hub">
      <Cells
        items={[
          [t('widgets.hubsite.accounts'), data.accounts.users],
          [t('widgets.hubsite.new'), data.accounts.newThisWeek],
          [t('widgets.hubsite.active'), data.accounts.activeThisWeek],
        ]}
      />
      {widget.options.activity !== false && data.recentActivity?.length > 0 && (
        <ul className="dash-w-hub__recent">
          {data.recentActivity.map((entry) => (
            <li key={entry.seq}>
              <p>
                <strong>{entry.actor?.name ?? t('widgets.hubsite.someone')}</strong> {readable(entry.summary)}
              </p>
              <time dateTime={entry.at}>{timeAgo(entry.at, i18n.language)}</time>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function ServerView() {
  const { t } = useTranslation('dash')
  const { account } = useAccountSettings()
  const owner = isOwner(account)
  const { data, error, reload } = useRemote(owner ? 'site:health' : null, () => hubGet('/hub/health'), { refresh: 60, enabled: Boolean(owner), private: true })
  if (!data) return <HubState icon="dns" owner={owner} error={error} reload={reload} />
  const services = ['accounts', 'bot', 'profile', 'site'].filter((key) => data[key])
  const uptime = (ms) => {
    if (!Number.isFinite(ms)) return ''
    const hours = Math.floor(ms / 3_600_000)
    return hours >= 48 ? t('widgets.server.days', { count: Math.floor(hours / 24) }) : t('widgets.server.hours', { count: hours })
  }
  return (
    <ul className="dash-w-server">
      {services.map((key) => {
        const service = data[key]
        const ok = service.ok !== false && service.ready !== false
        return (
          <li key={key}>
            <span className="material-symbols-outlined" aria-hidden="true">
              {SERVICE_ICON[key]}
            </span>
            <span className="dash-w-server__name">
              <strong>{t(`widgets.server.services.${key}`)}</strong>
              <small>{[service.uptimeMs && uptime(service.uptimeMs), service.memoryMb && `${service.memoryMb} MB`, Number.isFinite(service.ping) && `${service.ping} ms`].filter(Boolean).join(' · ') || service.error || ''}</small>
            </span>
            <span className={`dash-chip ${ok ? 'dash-chip--ok' : 'dash-chip--warn'}`}>
              <span className={`dash-dot dash-dot--${ok ? 'up' : 'down'}`} aria-hidden="true" />
              {ok ? t('widgets.status.up') : t('widgets.status.down')}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

export const SITE_VIEWS = { DiscordView, useMyProfile, LevelBar, MyFacts, RoleChips, BirthdaysView, LobbyCodeView, NotificationsView, ServerView, HubDiscordView, HubSiteView, useHubOverview, LobbyCatWidgetView }
