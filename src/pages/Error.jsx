import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import About from '../components/AboutCard.jsx'
import ErrorCard from '../components/ErrorCard.jsx'
import Search from '../components/Search.jsx'
import { PageTitle } from '../components/SiteLogo.jsx'
import { getErrorMessage } from '../lib/error.js'

/* Laid out like home: the search, what happened, the about line at the bottom of the screen. */
export default function Error({ forcedCode }) {
  const { search } = useLocation()
  const code = String(forcedCode ?? new URLSearchParams(search).get('code') ?? 'template').trim()
  const errorInfo = getErrorMessage(code)
  const { t } = useTranslation(['error', 'title'])

  return (
    <>
      <title>{`${t(errorInfo.titleKey)} – MrKoby07`}</title>
      <header className="head">
        <PageTitle text={t('error', { ns: 'title' })} />
      </header>

      <div className="home-page">
        <div className="home-page__main">
          <Search />
          <ErrorCard errorInfo={errorInfo} />
        </div>
        <About />
      </div>
    </>
  )
}
