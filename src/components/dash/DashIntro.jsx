import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AddWidget } from './DashBoard.jsx'
import { useWidgetTitle, WIDGETS } from './widgets.jsx'

/*
 * /dash for visitors who aren't logged in: the plain search bar above (with
 * every tool), and here what the dash becomes with an account: a few real
 * widgets with sample content, a short tour and the way in. It can be hidden;
 * that choice stays in this browser (localStorage).
 */

const HIDDEN_KEY = 'homesite:dash:introHidden'
const readHidden = () => {
  try {
    return localStorage.getItem(HIDDEN_KEY) === '1'
  } catch {
    return false
  }
}
const writeHidden = (hidden) => {
  try {
    if (hidden) localStorage.setItem(HIDDEN_KEY, '1')
    else localStorage.removeItem(HIDDEN_KEY)
  } catch {
    // this visit only
  }
}

const FEATURES = ['widgets', 'search', 'sync', 'integrations', 'look', 'private']

/* A real widget to look at, not to use: nothing in it can be changed. */
function SampleWidget({ type, options }) {
  const widget = { id: `intro-${type}`, type, options }
  const title = useWidgetTitle(widget)
  const { View } = WIDGETS[type]
  return (
    <div className={`dash-widget dash-widget--${type}`}>
      {title && <p className="dash-widget__title">{title}</p>}
      <div className="dash-widget__body">
        <View widget={widget} />
      </div>
    </div>
  )
}

export const openLogin = () => window.dispatchEvent(new CustomEvent('homesite:open-login'))

export default function DashIntro() {
  const { t } = useTranslation('dash')
  const [hidden, setHidden] = useState(readHidden)
  const [gallery, setGallery] = useState(false)
  if (hidden)
    return (
      <p className="dash-intro-back">
        <button
          type="button"
          className="dash-link-button"
          onClick={() => {
            writeHidden(false)
            setHidden(false)
          }}
        >
          {t('intro.showAgain')}
        </button>
      </p>
    )
  return (
    <section className="dash-intro" aria-labelledby="dash-intro-title">
      <div className="dash-intro__top">
        <div className="dash-intro__text">
          <h2 id="dash-intro-title">{t('intro.title')}</h2>
          <p className="dash-intro__lead">{t('intro.lead')}</p>
          <div className="dash-intro__actions">
            <button type="button" className="dash-button" onClick={openLogin}>
              {t('intro.login')}
            </button>
            <button type="button" className="dash-button dash-button--quiet" onClick={() => setGallery(true)}>
              {t('intro.gallery')}
            </button>
          </div>
          <p className="dash-intro__note">{t('intro.note')}</p>
        </div>

        <div className="dash-intro__board" aria-hidden="true" inert>
          <SampleWidget type="calendar" options={{ events: false }} />
          <SampleWidget type="worldclock" options={{ zones: [{ zone: 'Europe/London' }, { zone: 'America/New_York' }, { zone: 'Asia/Tokyo' }] }} />
          <SampleWidget type="todo" options={{ items: ['one', 'two', 'three'].map((id) => ({ id, text: t(`intro.todo.${id}`), done: id === 'one' })) }} />
        </div>
      </div>

      <ul className="dash-intro__features">
        {FEATURES.map((id) => (
          <li key={id}>
            <strong>{t(`intro.features.${id}.title`)}</strong>
            <p>{t(`intro.features.${id}.text`)}</p>
          </li>
        ))}
      </ul>

      <button
        type="button"
        className="dash-link-button"
        onClick={() => {
          writeHidden(true)
          setHidden(true)
        }}
      >
        {t('intro.hide')}
      </button>

      {gallery && <AddWidget browse onClose={() => setGallery(false)} onPick={() => {}} />}
    </section>
  )
}
