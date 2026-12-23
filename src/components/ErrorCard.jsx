import { Link, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'

import { playAudio } from '../lib/play-audio.js'
import CatHome from './cult/CatHome.jsx'

import '../styles/error.css'

/* The error itself, in the home page's style: what happened, the confused face (it talks), the ways out, and the cat on the line below. */
export default function ErrorCard({ errorInfo }) {
  const navigate = useNavigate()
  const { t } = useTranslation('error')
  const canGoBack = (window.history.state?.idx ?? 0) > 0

  return (
    <section className="home-hello error-hero" aria-labelledby="error-title">
      <div className="error-hero__top">
        <div className="error-hero__text">
          <h2 id="error-title">{t(errorInfo.titleKey)}</h2>
          <p className="home-hello__lead">{t(errorInfo.messageKey)}</p>
        </div>
        <button
          type="button"
          className="error-hero__face"
          onClick={() => playAudio('/audio/confuse.mp3', { volume: 0.05, fadeOut: true, fadeDuration: 0.6 })}
          aria-label={t('imageAlt')}
        >
          <img
            src="/img/uhh-md.webp"
            srcSet="/img/uhh-sm.webp 320w, /img/uhh-md.webp 640w, /img/uhh-lg.webp 1024w"
            sizes="132px"
            alt=""
          />
        </button>
      </div>

      <div className="error-hero__foot">
        <div className="error-hero__actions">
          <Link to="/" className="me-button">
            <span className="material-symbols-outlined" aria-hidden="true">home</span>
            {t('home')}
          </Link>
          {canGoBack && (
            <button type="button" className="me-button me-button--quiet" onClick={() => navigate(-1)}>
              <span className="material-symbols-outlined" aria-hidden="true">arrow_back</span>
              {t('back')}
            </button>
          )}
          <button type="button" className="me-button me-button--quiet" onClick={() => window.location.reload()}>
            <span className="material-symbols-outlined" aria-hidden="true">refresh</span>
            {t('reload')}
          </button>
        </div>
        <CatHome />
      </div>
      {errorInfo.code && <p className="error-hero__code">{t('code', { code: errorInfo.code })}</p>}
    </section>
  )
}
