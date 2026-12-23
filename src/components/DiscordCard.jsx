import { memo, useCallback, useEffect, useRef, useState } from 'react'
import ProfilePicture from './ProfilePicture.jsx'
import OverflowPan from './OverflowPan.jsx'
import ImageViewer from './ImageViewer.jsx'
import { useTranslation } from 'react-i18next'
import { siteConfig } from '../lib/siteConfig'
import { discordBadges, nameplateOf } from '../lib/discordBadges.js'
import { isCalm } from '../lib/catMoves.js'
import { formatLocal } from '../lib/fdcTime.js'

const DISCORD_USER_ID = siteConfig.ownerDiscordId
const SPOTIFY_PROGRESS_DRIFT_MS = 10_000
const PROFILE_POLL_INTERVAL_MS = 6_500

const AlbumArt = memo(function AlbumArt({
  src,
  alt,
  className = 'discord-presence__image',
}) {
  const { t } = useTranslation('common')
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState('')
  const close = useCallback(() => setOpen(false), [])

  // A cover its own server doesn't have: the card's look without one, not a broken picture.
  if (!src || failed === src) return null

  return (
    <>
      <button type="button" className="discord-presence__cover" onClick={() => setOpen(true)} title={t('image.open')} aria-label={`${t('image.open')}: ${alt}`}>
        <img
          className={className}
          src={src}
          alt=""
          width={64}
          height={64}
          loading="eager"
          decoding="async"
          draggable={false}
          onError={() => setFailed(src)}
        />
      </button>
      {open && <ImageViewer src={src} alt={alt} caption={alt} fileName={`${alt}.jpg`} onClose={close} />}
    </>
  )
})

function isSpotifyActivity(activity) {
  return activity?.type === 2 || activity?.name === 'Spotify'
}

function isGameActivity(activity) {
  return activity?.type === 0
}

function getTimestampMs(value) {
  if (!value) return null

  const timestamp = new Date(value).getTime()

  return Number.isFinite(timestamp) ? timestamp : null
}

function getSpotifyPosition(activity, now = Date.now()) {
  const start = getTimestampMs(activity?.timestamps?.start)
  const end = getTimestampMs(activity?.timestamps?.end)

  if (!start || !end || end <= start) return null

  return Math.max(0, Math.min(now - start, end - start))
}

function getSpotifyTrackIdentity(activity) {
  if (!isSpotifyActivity(activity)) return null

  return {
    syncId: activity?.sync_id ?? '',
    title: activity?.details ?? '',
    artists: activity?.state ?? '',
    album: activity?.assets?.large_text ?? '',
    image: activity?.image_url ?? activity?.assets?.large_image ?? '',
  }
}

function isSameSpotifyTrack(currentActivity, nextActivity) {
  if (!isSpotifyActivity(currentActivity) || !isSpotifyActivity(nextActivity)) {
    return false
  }

  const currentTrackId = currentActivity?.sync_id
  const nextTrackId = nextActivity?.sync_id

  if (currentTrackId && nextTrackId) {
    return currentTrackId === nextTrackId
  }

  const currentTrack = getSpotifyTrackIdentity(currentActivity)
  const nextTrack = getSpotifyTrackIdentity(nextActivity)

  return (
    currentTrack?.title === nextTrack?.title &&
    currentTrack?.artists === nextTrack?.artists &&
    currentTrack?.album === nextTrack?.album
  )
}

function shouldAcceptSpotifyTimestamps(
  currentActivity,
  nextActivity,
  thresholdMs = SPOTIFY_PROGRESS_DRIFT_MS,
) {
  if (!isSameSpotifyTrack(currentActivity, nextActivity)) {
    return true
  }

  const currentPosition = getSpotifyPosition(currentActivity)
  const nextPosition = getSpotifyPosition(nextActivity)

  if (currentPosition === null || nextPosition === null) {
    return true
  }

  return Math.abs(nextPosition - currentPosition) > thresholdMs
}

function isValidHttpUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return false

  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

function getArtists(artistLine) {
  if (typeof artistLine !== 'string') return []

  return artistLine
    .split(',')
    .map(artist => artist.trim())
    .filter(Boolean)
}

function getFirstArtist(activity) {
  return getArtists(activity?.state)[0] ?? ''
}

function getLastFmTrackUrl(activity) {
  const title = activity?.details?.trim()
  const firstArtist = getFirstArtist(activity)

  if (!title) return null

  if (firstArtist) {
    return `https://www.last.fm/music/${encodeURIComponent(
      firstArtist,
    )}/_/${encodeURIComponent(title)}`
  }

  return `https://www.last.fm/search?q=${encodeURIComponent(title)}`
}

function getLastFmArtistUrl(artist) {
  const trimmedArtist = artist?.trim()

  if (!trimmedArtist) return null

  return `https://www.last.fm/music/${encodeURIComponent(trimmedArtist)}`
}

function getLastFmAlbumUrl(activity) {
  const album = activity?.assets?.large_text?.trim()
  const firstArtist = getFirstArtist(activity)

  if (!album) return null

  if (firstArtist) {
    return `https://www.last.fm/music/${encodeURIComponent(
      firstArtist,
    )}/${encodeURIComponent(album)}`
  }

  return `https://www.last.fm/search?q=${encodeURIComponent(album)}`
}

function getSpotifyActivityUrl(activity) {
  const mediaLinks = [
    activity?.url,
    activity?.link,
    activity?.external_url,
    activity?.track_url,
    activity?.spotify_url,
    activity?.metadata?.url,
    activity?.metadata?.link,
    activity?.metadata?.external_url,
    activity?.metadata?.track_url,
    activity?.metadata?.spotify_url,
  ]

  const mediaLink = mediaLinks.find(isValidHttpUrl)

  if (mediaLink) return mediaLink

  if (activity?.sync_id) {
    return `https://open.spotify.com/track/${encodeURIComponent(
      activity.sync_id,
    )}`
  }

  return getLastFmTrackUrl(activity)
}

function getActivitySignature(activity) {
  return {
    type: activity?.type ?? null,
    type_label: activity?.type_label ?? '',
    application_id: activity?.application_id ?? '',
    emoji: activity?.emoji?.id ?? activity?.emoji?.url ?? activity?.emoji?.name ?? '',
    sync_id: activity?.sync_id ?? '',
    name: activity?.name ?? '',
    details: activity?.details ?? '',
    state: activity?.state ?? '',
    image_url: activity?.image_url ?? '',
    url: activity?.url ?? '',
    link: activity?.link ?? '',
    external_url: activity?.external_url ?? '',
    track_url: activity?.track_url ?? '',
    spotify_url: activity?.spotify_url ?? '',
    metadata: {
      url: activity?.metadata?.url ?? '',
      link: activity?.metadata?.link ?? '',
      external_url: activity?.metadata?.external_url ?? '',
      track_url: activity?.metadata?.track_url ?? '',
      spotify_url: activity?.metadata?.spotify_url ?? '',
    },
    assets: {
      large_image: activity?.assets?.large_image ?? '',
      small_image: activity?.assets?.small_image ?? '',
      large_text: activity?.assets?.large_text ?? '',
      small_text: activity?.assets?.small_text ?? '',
    },
    timestamps: {
      start: activity?.timestamps?.start ?? '',
      end: activity?.timestamps?.end ?? '',
    },
  }
}

/* The color of their name on the server: of the highest role that has one. */
function roleColor(profile) {
  return profile?.member?.roles?.find((role) => role.color && role.color !== '#000000')?.color
}

function getProfileSignature(data) {
  return JSON.stringify({
    id: data?.id ?? '',
    username: data?.username ?? '',
    global_name: data?.global_name ?? '',
    avatar: data?.avatar ?? '',
    avatar_decoration: data?.avatar_decoration ?? '',
    guild_badge: data?.guild_badge ?? '',
    nickname: data?.member?.nickname ?? '',
    display_name: data?.member?.display_name ?? '',
    status: data?.presence?.status ?? '',
    client_status: data?.presence?.client_status ?? {},
    tag: data?.primary_guild?.tag ?? '',
    flags: data?.public_flags ?? 0,
    nameplate: data?.collectibles?.nameplate?.asset ?? '',
    premium_since: data?.member?.premium_since ?? '',
    role: roleColor(data) ?? '',
    owner: data?.owner ?? false,
    activities: (data?.presence?.activities ?? []).map(getActivitySignature),
  })
}

function normalizeLiveDiscordProfile(data) {
  const user = data?.user ?? {}
  const member = data?.member ?? {}
  const guild = data?.guild ?? {}

  return {
    id: user.id ?? '',
    username: user.username ?? '',
    global_name: user.global_name ?? null,
    discriminator: user.discriminator ?? null,
    avatar: user.avatar ?? '',
    banner: user.banner ?? null,
    avatar_decoration: user.avatar_decoration ?? null,
    guild_badge: user.guild_badge ?? null,
    badges: Array.isArray(user.badges) ? user.badges : [],
    public_flags: user.public_flags ?? 0,
    primary_guild: user.primary_guild ?? null,
    collectibles: user.collectibles ?? null,
    created_at: user.created_at ?? null,
    owner: Boolean(data?.badges?.owner),

    guild: {
      id: guild.id ?? null,
      name: guild.name ?? null,
      icon: guild.icon ?? null,
      member_count: guild.member_count ?? null,
    },

    member: {
      id: member.id ?? user.id ?? null,
      nickname: member.nickname ?? null,
      display_name: member.display_name ?? null,
      avatar: member.avatar ?? null,
      banner: member.banner ?? null,
      joined_at: member.joined_at ?? null,
      premium_since: member.premium_since ?? null,
      communication_disabled_until:
        member.communication_disabled_until ?? null,
      roles: Array.isArray(member.roles) ? member.roles : [],
      role_ids: Array.isArray(member.role_ids) ? member.role_ids : [],
      highest_role: member.highest_role ?? null,
      permissions: member.permissions ?? '0',
      permissions_in_guild: Array.isArray(member.permissions_in_guild)
        ? member.permissions_in_guild
        : [],
    },

    presence: data?.presence ?? {
      status: 'offline',
      client_status: {},
      activities: [],
    },

    fetched_at: data?.fetched_at ?? null,
  }
}

function mergeProfileUpdate(currentProfile, incomingProfile) {
  const currentActivities = currentProfile?.presence?.activities ?? []
  const incomingActivities = incomingProfile?.presence?.activities ?? []

  const mergedActivities = incomingActivities.map(incomingActivity => {
    if (!isSpotifyActivity(incomingActivity)) {
      return incomingActivity
    }

    const currentSpotifyActivity = currentActivities.find(isSpotifyActivity)

    if (!currentSpotifyActivity) {
      return incomingActivity
    }

    const isSameTrack = isSameSpotifyTrack(
      currentSpotifyActivity,
      incomingActivity,
    )

    const shouldUpdateTimestamps = shouldAcceptSpotifyTimestamps(
      currentSpotifyActivity,
      incomingActivity,
    )

    if (isSameTrack && !shouldUpdateTimestamps) {
      return {
        ...incomingActivity,
        timestamps: currentSpotifyActivity.timestamps,
      }
    }

    return incomingActivity
  })

  return {
    ...incomingProfile,
    presence: {
      ...incomingProfile.presence,
      activities: mergedActivities,
    },
  }
}

const STATUS_LABELS = {
  online: 'Online',
  idle: 'Idle',
  dnd: 'Do Not Disturb',
  offline: 'Offline',
}

function formatMs(ms) {
  if (!ms || ms < 0) return '0:00'

  const seconds = Math.floor(ms / 1000)
  const minutes = Math.floor(seconds / 60)

  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`
}

function formatDuration(ms) {
  const safeMs = Math.max(0, Number(ms || 0))
  const totalMinutes = Math.floor(safeMs / 60000)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60

  if (hours <= 0) {
    return `${minutes} min`
  }

  if (minutes === 0) {
    return `${hours} h`
  }

  return `${hours} h ${String(minutes).padStart(2, '0')} min`
}

function getBestActivityImage(activity) {
  return (
    activity?.image_url ||
    activity?.assets?.large_image ||
    activity?.assets?.small_image ||
    null
  )
}

function StatusDot({ status }) {
  return (
    <span
      className={`discord-card__status discord-card__status--${status ?? 'offline'}`}
      aria-label={STATUS_LABELS[status] ?? 'Offline'}
    />
  )
}

function SpotifyLink({
  href,
  className,
  title,
  ariaLabel,
  children,
}) {
  if (!href) {
    return children
  }

  return (
    <a
      className={className}
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      title={title}
      aria-label={ariaLabel}
    >
      {children}
    </a>
  )
}

function ArtistLinks({ artistLine, t }) {
  const artists = getArtists(artistLine)

  if (!artists.length) {
    return (
      <OverflowPan
        className="discord-presence__line-wrap discord-presence__subtitle-wrap"
        innerClassName="discord-presence__line-inner discord-presence__subtitle"
        title={artistLine}
        contentKey={`spotify-artists:${artistLine}`}
        content={artistLine}
      />
    )
  }

  return (
    <OverflowPan
      className="discord-presence__line-wrap discord-presence__subtitle-wrap discord-presence__artists-wrap"
      innerClassName="discord-presence__line-inner discord-presence__subtitle discord-presence__artists"
      title={artistLine}
      contentKey={`spotify-artists:${artistLine}`}
      content={artists.map((artist, index) => (
        <span
          className="discord-presence__artist-item"
          key={`${artist}-${index}`}
        >
          {index > 0 ? (
            <span
              className="discord-presence__artist-separator"
              aria-hidden="true"
            >
              ,{' '}
            </span>
          ) : null}

          <SpotifyLink
            href={getLastFmArtistUrl(artist)}
            className="discord-presence__music-link discord-presence__artist-link"
            title={t('discord.openArtist', `Open ${artist} on Last.fm`)}
            ariaLabel={t('discord.openArtist', `Open ${artist} on Last.fm`)}
          >
            {artist}
          </SpotifyLink>
        </span>
      ))}
    />
  )
}

function PresenceCard({ activity, t, progressBar = true }) {
  const resolvedImage = getBestActivityImage(activity)
  const isSpotify = isSpotifyActivity(activity)
  const isGame = isGameActivity(activity)

  const [now, setNow] = useState(() => Date.now())
  const [displayedArt, setDisplayedArt] = useState(resolvedImage ?? '')

  const start = getTimestampMs(activity?.timestamps?.start)
  const end = getTimestampMs(activity?.timestamps?.end)
  const duration = start && end && end > start ? end - start : null

  useEffect(() => {
    if (resolvedImage) {
      setDisplayedArt(resolvedImage)
    }
  }, [resolvedImage])

  useEffect(() => {
    const needsClock = (isSpotify && start && end) || (isGame && start)

    if (!needsClock) return undefined

    const timer = window.setInterval(() => {
      setNow(Date.now())
    }, 1000)

    return () => {
      window.clearInterval(timer)
    }
  }, [isSpotify, isGame, start, end])

  const elapsed = start && duration
    ? Math.min(Math.max(0, now - start), duration)
    : 0

  const progress = duration
    ? Math.min(Math.max(elapsed / duration, 0), 1)
    : 0

  if (isSpotify) {
    const songTitle = activity?.details || 'Unknown song'
    const artistLine = activity?.state || 'Unknown artist'
    const albumLabel = activity?.assets?.large_text || ''
    // A single: its album has the song's name, once is enough.
    const isSingle = albumLabel === songTitle
    const trackUrl = getSpotifyActivityUrl(activity)
    const albumUrl = getLastFmAlbumUrl(activity)

    return (
      <div className="discord-presence-card discord-presence-card--music">
        <AlbumArt
          src={displayedArt}
          alt={albumLabel || songTitle || 'Album art'}
          className="discord-presence__image discord-presence__image--music"
        />

        <div className="discord-presence__content">
          <span className="discord-presence__eyebrow">
            <span className="material-symbols-outlined" aria-hidden="true">music_note</span>
            {t('discord.listening', 'Listening to Spotify')}
          </span>

          <SpotifyLink
            href={trackUrl}
            className="discord-presence__music-link discord-presence__track-link"
            title={t(
              'discord.openTrack',
              'Open this track on Spotify or Last.fm',
            )}
            ariaLabel={t(
              'discord.openTrack',
              `Open ${songTitle} by ${getFirstArtist(activity) || artistLine}`,
            )}
          >
            <OverflowPan
              className="discord-presence__line-wrap discord-presence__title-wrap"
              innerClassName="discord-presence__line-inner discord-presence__title"
              title={songTitle}
              contentKey={`spotify-title:${songTitle}`}
              content={songTitle}
            />
          </SpotifyLink>

          <ArtistLinks
            artistLine={artistLine}
            t={t}
          />

          {albumLabel && !isSingle ? (
            <SpotifyLink
              href={albumUrl}
              className="discord-presence__music-link discord-presence__album-link"
              title={t(
                'discord.openAlbum',
                `Open ${albumLabel} on Last.fm`,
              )}
              ariaLabel={t(
                'discord.openAlbum',
                `Open ${albumLabel} on Last.fm`,
              )}
            >
              <OverflowPan
                className="discord-presence__line-wrap discord-presence__album-wrap"
                innerClassName="discord-presence__line-inner discord-presence__album"
                title={albumLabel}
                contentKey={`spotify-album:${albumLabel}`}
                content={albumLabel}
              />
            </SpotifyLink>
          ) : null}

          {duration && progressBar ? (
            <div className="discord-presence__progress-wrap">
              <div
                className="discord-presence__progress"
                role="progressbar"
                aria-valuenow={Math.round(progress * 100)}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="discord-presence__progress-bar"
                  style={{ width: `${progress * 100}%` }}
                />
              </div>

              <div className="discord-presence__times">
                <span>{formatMs(elapsed)}</span>
                <span>{formatMs(duration)}</span>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    )
  }

  if (isGame) {
    const gameTitle = activity?.name || 'Unknown game'
    const gameDetails = activity?.details || activity?.state || ''
    const elapsedGameTime = start
      ? Math.max(0, now - start)
      : null

    const gameSubtitleText = gameDetails || 'In game'

    return (
      <div className="discord-presence-card discord-presence-card--game">
        <AlbumArt
          src={displayedArt}
          alt={`${gameTitle} cover`}
          className="discord-presence__image discord-presence__image--game"
        />

        <div className="discord-presence__content">
          <span className="discord-presence__eyebrow">
            <span className="material-symbols-outlined" aria-hidden="true">sports_esports</span>
            {t('discord.playing', 'Playing')}
          </span>

          <OverflowPan
            className="discord-presence__line-wrap discord-presence__title-wrap"
            innerClassName="discord-presence__line-inner discord-presence__title"
            title={gameTitle}
            contentKey={`game-title:${gameTitle}`}
            content={gameTitle}
          />

          <OverflowPan
            className="discord-presence__line-wrap discord-presence__subtitle-wrap"
            innerClassName="discord-presence__line-inner discord-presence__subtitle"
            title={gameSubtitleText}
            contentKey={`game-details:${gameSubtitleText}`}
            content={gameSubtitleText}
          />

          {elapsedGameTime !== null ? (
            <div className="discord-presence__meta-row">
              <span className="discord-presence__meta-pill">
                <span className="material-symbols-outlined" aria-hidden="true">schedule</span>
                {t('discord.playingFor', 'Playing for')}{' '}
                {formatDuration(elapsedGameTime)}
              </span>
            </div>
          ) : null}
        </div>
      </div>
    )
  }

  const genericTitle = activity?.name || 'Unknown activity'
  const genericDetails = activity?.details || ''
  const genericState = activity?.state || ''

  return (
    <div className="discord-presence-card discord-presence-card--generic">
      <AlbumArt
        src={displayedArt}
        alt={activity?.name || 'Activity image'}
        className="discord-presence__image"
      />

      <div className="discord-presence__content">
        <span className="discord-presence__eyebrow">
          <span className="material-symbols-outlined" aria-hidden="true">bolt</span>
          {activity?.type_label || 'Activity'}
        </span>

        <OverflowPan
          className="discord-presence__line-wrap discord-presence__title-wrap"
          innerClassName="discord-presence__line-inner discord-presence__title"
          title={genericTitle}
          contentKey={`generic-title:${genericTitle}`}
          content={genericTitle}
        />

        {genericDetails ? (
          <OverflowPan
            className="discord-presence__line-wrap discord-presence__subtitle-wrap"
            innerClassName="discord-presence__line-inner discord-presence__subtitle"
            title={genericDetails}
            contentKey={`generic-details:${genericDetails}`}
            content={genericDetails}
          />
        ) : null}

        {genericState ? (
          <OverflowPan
            className="discord-presence__line-wrap discord-presence__subtitle-wrap"
            innerClassName="discord-presence__line-inner discord-presence__subtitle"
            title={genericState}
            contentKey={`generic-state:${genericState}`}
            content={genericState}
          />
        ) : null}
      </div>
    </div>
  )
}

export function Activity({ activities, t }) {
  if (!activities?.length) return null

  const spotify = activities.find(isSpotifyActivity)

  const selected = spotify ||
    activities.find(isGameActivity) ||
    activities[0]

  return (
    // A new activity starts fresh (no cover of the song before it).
    <PresenceCard
      key={`${selected?.type}:${selected?.name}:${selected?.application_id ?? ''}`}
      activity={selected}
      t={t}
    />
  )
}

const CUSTOM_STATUS = 4
const DEVICES = {
  desktop: 'M4 2a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h6v1H8a1.5 1.5 0 0 0 0 3h8a1.5 1.5 0 0 0 0-3h-2v-1h6a3 3 0 0 0 3-3V5a3 3 0 0 0-3-3H4Zm0 3h16v10H4V5Z',
  mobile: 'M7.5 1A2.5 2.5 0 0 0 5 3.5v17A2.5 2.5 0 0 0 7.5 23h9a2.5 2.5 0 0 0 2.5-2.5v-17A2.5 2.5 0 0 0 16.5 1h-9ZM8 4h8v12H8V4Zm4 13.75a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z',
  web: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-1 17.93A8 8 0 0 1 4.21 10.2L9 15v1a2 2 0 0 0 2 2v1.93Zm6.9-2.54A2 2 0 0 0 16 16h-1v-3a1 1 0 0 0-1-1H8v-2h2a1 1 0 0 0 1-1V7h2a2 2 0 0 0 2-2v-.41a8 8 0 0 1 2.9 12.8Z',
}
/* Discord's own colors: every device has its status. */
const STATUS_COLORS = { online: '#23a55a', idle: '#f0b232', dnd: '#f23f43' }

function emojiUrl(emoji) {
  if (emoji?.url) return emoji.url
  return emoji?.id ? `https://cdn.discordapp.com/emojis/${emoji.id}.${emoji.animated ? 'gif' : 'webp'}?size=32` : null
}

/* Next to a name in Discord's member list: the server's owner and its boosters (Discord's own drawings). */
const OWNER_ICON =
  'M5 18a1 1 0 0 0-1 1 3 3 0 0 0 3 3h10a3 3 0 0 0 3-3 1 1 0 0 0-1-1H5ZM3.04 7.76a1 1 0 0 0-1.52 1.15l2.25 6.42a1 1 0 0 0 .94.67h14.55a1 1 0 0 0 .95-.71l1.94-6.45a1 1 0 0 0-1.55-1.1l-4.11 3-3.55-5.33.82-.82a.83.83 0 0 0 0-1.18l-1.17-1.17a.83.83 0 0 0-1.18 0l-1.17 1.17a.83.83 0 0 0 0 1.18l.82.82-3.61 5.42-4.41-3.07Z'
const BOOST_ICON =
  'M11.02 1.36c.56-.48 1.4-.48 1.96 0l6.48 5.45c.34.29.54.71.54 1.16v8.23c-.05.38-.24.74-.54 1l-6.48 5.44c-.53.45-1.3.48-1.86.09l-.1-.09-6.48-5.45c-.3-.25-.49-.6-.53-1L4 16.04V7.97c0-.45.2-.87.54-1.16l6.48-5.45ZM6.36 7.89a1 1 0 0 0-.36.76v6.7c0 .29.13.57.36.76l5 4.2a1 1 0 0 0 1.28 0l5-4.2a1 1 0 0 0 .36-.77V8.65a1 1 0 0 0-.36-.76l-5-4.2a1 1 0 0 0-1.28 0l-5 4.2ZM11.36 6.3a1 1 0 0 1 1.28 0l3 2.52a1 1 0 0 1 .36.76v4.84a1 1 0 0 1-.36.76l-3 2.53a1 1 0 0 1-1.28 0l-3-2.53a1 1 0 0 1-.36-.76V9.58a1 1 0 0 1 .36-.76l3-2.53Z'

const day = (iso) => formatLocal(iso, '', { day: 'numeric', month: 'long', year: 'numeric' })

function ServerIcon({ path, color, label }) {
  return (
    <svg className="discord-card__icon" viewBox="0 0 24 24" fill={color} role="img" aria-label={label}>
      <title>{label}</title>
      <path d={path} fillRule="evenodd" />
    </svg>
  )
}

function ProfileBadges({ profile, t }) {
  const badges = discordBadges({ flags: profile?.public_flags, boostingSince: profile?.member?.premium_since })
  if (!badges.length) return null
  return (
    <span className="discord-card__badges">
      {badges.map((badge) => {
        const name = badge.name ?? t('discord.boosting', { date: day(badge.boost) })
        return <img key={badge.id} src={badge.url} alt={name} title={name} width={20} height={20} />
      })}
    </span>
  )
}

/* Discord's nameplate behind the name: still, and moving while the pointer is on the card, as on Discord. */
function Nameplate({ plate }) {
  const ref = useRef(null)
  useEffect(() => {
    const video = ref.current
    const card = video.closest('.discord-card')
    const play = () => !isCalm() && video.play().catch(() => {})
    const stop = () => video.load()
    card.addEventListener('pointerenter', play)
    card.addEventListener('pointerleave', stop)
    return () => {
      card.removeEventListener('pointerenter', play)
      card.removeEventListener('pointerleave', stop)
    }
  }, [])
  return <video ref={ref} className="discord-card__plate" src={plate.moving} poster={plate.still} preload="none" muted loop playsInline aria-hidden="true" tabIndex={-1} />
}

/* Where they're online, each in the color of its status. */
function Devices({ on, t }) {
  return Object.keys(DEVICES)
    .filter((device) => STATUS_COLORS[on?.[device]])
    .map((device) => <ServerIcon key={device} path={DEVICES[device]} color={STATUS_COLORS[on[device]]} label={t(`discord.on.${device}`)} />)
}

/* What they wrote as their status. */
function StatusLine({ presence }) {
  const custom = presence?.activities?.find((activity) => activity.type === CUSTOM_STATUS)
  const picture = emojiUrl(custom?.emoji)
  const text = [picture ? '' : custom?.emoji?.name, custom?.state].filter(Boolean).join(' ')
  if (!picture && !text) return null
  return (
    <span className="discord-card__custom" title={text || undefined}>
      {picture && <img src={picture} alt={custom.emoji.name ?? ''} width={18} height={18} />}
      {text && <span>{text}</span>}
    </span>
  )
}

/* The dash's choice of activities: one (music or the game first), or all. The custom status has its own line. */
function ownActivities(activities, { activities: which, prefer }) {
  const shown = (activities ?? []).filter((activity) => activity.type !== CUSTOM_STATUS)
  if (which === 'off') return []
  if (which === 'all') return shown
  const first = prefer === 'games' ? isGameActivity : isSpotifyActivity
  const second = prefer === 'games' ? isSpotifyActivity : isGameActivity
  return [shown.find(first) ?? shown.find(second) ?? shown[0]].filter(Boolean)
}

/*
 * `load`: where the profile comes from (default: the owner's card from the
 * profile API; the dash's "you" view loads the member's own through the
 * account API). `interval`: how often it refreshes. `show`: what the dash's
 * widget has chosen to see (its fields in dash/widgets.jsx); without it the
 * card is the home page's. `picture`: another one than Discord's. `children` come below
 * everything.
 */
export default function DiscordProfileCard({ load: loadProfile = null, interval = PROFILE_POLL_INTERVAL_MS, show = null, picture = '', children = null }) {
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [avatarSrc, setAvatarSrc] = useState('')
  const [avatarState, setAvatarState] = useState('unknown')

  const { t } = useTranslation('discord')

  const DISCORD_API_URL =
    import.meta.env.VITE_DISCORD_API_URL || siteConfig.profileApiOrigin || '/api'

  const lastProfileSignatureRef = useRef('')
  const profileRef = useRef(null)

  useEffect(() => {
    let cancelled = false

    async function load(isInitial = false) {
      try {
        if (isInitial && !profileRef.current) {
          setLoading(true)
        } else {
          setRefreshing(true)
        }

        let rawProfile
        if (loadProfile) rawProfile = await loadProfile()
        else {
          const response = await fetch(`${DISCORD_API_URL}/${DISCORD_USER_ID}`)
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          rawProfile = await response.json()
        }

        if (cancelled) return

        const incomingProfile = normalizeLiveDiscordProfile(rawProfile)

        const mergedProfile = mergeProfileUpdate(
          profileRef.current,
          incomingProfile,
        )

        const nextSignature = getProfileSignature(mergedProfile)

        if (nextSignature !== lastProfileSignatureRef.current) {
          lastProfileSignatureRef.current = nextSignature
          profileRef.current = mergedProfile

          setProfile(mergedProfile)
          setAvatarSrc(mergedProfile.avatar ?? '')
        }

        setError('')
      } catch (err) {
        if (cancelled) return

        setError(
          err instanceof Error
            ? err.message
            : t('discord.failed'),
        )
      } finally {
        if (!cancelled) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    }

    load(true)

    // Only while the tab is visible.
    const timer = window.setInterval(() => {
      if (!document.hidden) load(false)
    }, interval)

    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [DISCORD_API_URL, t, loadProfile, interval])

  // Loading: the card's own shape (picture, name, @name) as soft placeholders, so nothing jumps when it fills in.
  if (loading && !profile && !avatarSrc) {
    return (
      <article className="discord-card discord-card--loading" aria-busy="true">
        {/* Same children in the same order as the loaded card (React keeps the elements, nothing is replaced). */}
        <div className="discord-card__media" aria-hidden="true">
          <div className="pfp-wrap">
            <span className="pfp skeleton skeleton--round" />
          </div>
        </div>
        <div className="discord-card__body" aria-hidden="true">
          <div className="discord-card__topline">
            <div className="discord-card__name-row">
              {/* Inside the real heading and line: same line heights as the loaded card. */}
              <h3 className="discord-card__name">
                <span className="skeleton skeleton--text" style={{ width: '7em' }} />
              </h3>
            </div>
          </div>
          <p className="discord-card__username">
            <span className="skeleton skeleton--text" style={{ width: '7em' }} />
          </p>
          <span className="sr-only">{t('common:loading', { defaultValue: 'Loading…' })}</span>
        </div>
        <br />
      </article>
    )
  }

  const shouldShowError =
    !!error &&
    !profile &&
    !avatarSrc &&
    // Without a profile the owner's name and picture stand in, only on the owner's card.
    (avatarState === 'failed' || Boolean(loadProfile))

  if (shouldShowError) {
    return (
      <div className="discord-card discord-card--error">
        {t('discord.unavailable')}
        <br />
        {error}
        <br />
        <br />
      </div>
    )
  }

  const plate = show?.plate ? nameplateOf(profile?.collectibles) : null
  const nameColor = show?.nameColor === 'role' ? roleColor(profile) : null
  const displayName =
    (show?.nameFrom === 'discordname' ? null : profile?.member?.display_name) ??
    profile?.global_name ??
    profile?.username ??
    'MrKoby07'

  const username = profile?.username ?? 'master3307'
  const status = profile?.presence?.status ?? 'offline'

  return (
    <article
      className={`discord-card${refreshing ? ' discord-card--refreshing' : ''}${show?.picture === 'none' ? ' discord-card--faceless' : ''}${plate ? ' discord-card--plate' : ''}`}
    >
      {plate && <Nameplate key={plate.still} plate={plate} />}
      {show?.picture !== 'none' && <div className="discord-card__media">
        <ProfilePicture
          avatarSrc={picture || avatarSrc}
          decorationSrc={show?.decoration === false ? null : profile?.avatar_decoration}
          presence={profile?.presence}
          alt={`${displayName} avatar`}
          enableAudio={show?.pictureSound !== false}
          onLoad={() => setAvatarState('loaded')}
          onError={() => setAvatarState('failed')}
        />

        <StatusDot status={status} />
      </div>}

      <div className="discord-card__body">
        <div className="discord-card__topline">
          <div className="discord-card__name-row">
            <h3 className="discord-card__name" style={nameColor ? { '--role': nameColor } : undefined}>{displayName}</h3>

            {show?.tag !== false && (profile?.primary_guild?.tag || profile?.guild_badge) ? (
              <span className="discord-card__name-pill">
                {profile?.guild_badge ? (
                  <img
                    className="discord-card__guild-badge"
                    src={profile.guild_badge}
                    alt=""
                    width={18}
                    height={18}
                    loading="lazy"
                    decoding="async"
                  />
                ) : null}

                {profile?.primary_guild?.tag ? (
                  <span className="discord-card__tag">
                    {profile.primary_guild.tag}
                  </span>
                ) : null}
              </span>
            ) : null}
            {show?.devices && <Devices on={profile?.presence?.client_status} t={t} />}
            {show?.serverIcons && (!loadProfile || profile?.owner) && <ServerIcon path={OWNER_ICON} color="#eaaf5d" label={t('discord.owner')} />}
            {show?.serverIcons && profile?.member?.premium_since && <ServerIcon path={BOOST_ICON} color="#ff73fa" label={t('discord.boosting', { date: day(profile.member.premium_since) })} />}
          </div>
        </div>

        <p className="discord-card__username">
          {show?.username !== false && <i>
            <a
              className="username"
              href={`https://discord.com/users/${profile?.id || DISCORD_USER_ID}`}
              target="_blank"
              rel="noreferrer noopener"
            >
              @{username}
            </a>
          </i>}
          {show?.badges && <ProfileBadges profile={profile} t={t} />}
          {show?.statusLine && <StatusLine presence={profile?.presence} />}
        </p>

        {show ? (
          ownActivities(profile?.presence?.activities, show).map((activity, index) => (
            <PresenceCard key={`${activity.type}:${activity.name}:${activity.application_id ?? ''}:${index}`} activity={activity} progressBar={show.progress} t={t} />
          ))
        ) : (
          <Activity
            activities={profile?.presence?.activities}
            t={t}
          />
        )}

        {!!error && !!profile ? (
          <p className="discord-card__hint">
            {t('discord.unavailable')}
          </p>
        ) : null}
        {children}
      </div>

      <br />
    </article>
  )
}
