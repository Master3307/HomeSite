import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import * as music from '../../../lib/music.js'
import { openMusicSettings } from '../widgetsMusic.jsx'
import MusicLibrary from './MusicLibrary.jsx'
import MusicPlaylists from './MusicPlaylists.jsx'
import MusicQueue from './MusicQueue.jsx'
import { Controls, Cover, Elsewhere, LikeButton, SeekBar, SourceBadge, Volume } from './parts.jsx'

/* The music widget opened: the player on one side, queue, library and playlists on the other. */
const TABS = ['queue', 'library', 'playlists']

export default function MusicDetail() {
  const { t } = useTranslation('dash')
  const state = music.useMusic()
  const track = music.currentTrack()
  const [picked, setPicked] = useState(null)
  useEffect(() => {
    music.startMusic()
    music.loadLibrary().catch(() => {})
  }, [])
  // Nothing in the queue: the library is where to start.
  const tab = picked ?? (state.queue.length ? 'queue' : 'library')
  if (state.library.status === 'error' && /401|log in/i.test(state.library.error ?? '')) return <p className="dash-hint">{t('music.login')}</p>
  return (
    <div className="music-detail">
      <div className="music-detail__player">
        <Cover track={track} size={280} className="music-detail__cover" />
        <div className="music-detail__text">
          <strong>{track?.title ?? t('music.nothing')}</strong>
          <span>{track ? [track.artist, track.album].filter(Boolean).join(' · ') : t('music.chooseText')}</span>
          {track && <SourceBadge track={track} />}
          <LikeButton track={track} />
        </div>
        <SeekBar />
        <Controls />
        <Volume />
        <Elsewhere />
      </div>
      <div className="music-detail__lists">
        <div className="music-detail__head">
          <div className="dash-segment" role="tablist" aria-label={t('settings.tabs.music')}>
            {TABS.map((id) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'is-active' : ''} onClick={() => setPicked(id)}>
                {t(`music.sections.${id}`)}
              </button>
            ))}
          </div>
          <button type="button" className="dash-button dash-button--quiet dash-button--small" onClick={openMusicSettings}>
            <span className="material-symbols-outlined" aria-hidden="true">
              tune
            </span>
            {t('music.manage')}
          </button>
        </div>
        {tab === 'queue' && <MusicQueue />}
        {tab === 'library' && <MusicLibrary />}
        {tab === 'playlists' && <MusicPlaylists />}
      </div>
    </div>
  )
}
