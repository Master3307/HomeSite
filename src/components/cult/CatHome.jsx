import { lazy, Suspense, useEffect, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import { CAT_WIDTH, catAtHome, offerHome, sendCatHome, useCatPlace, widthInHome } from '/src/lib/catPlace'
import '/src/styles/LobbyCat.css'

const CatHomeScene = lazy(() => import('./CatHomeScene.jsx'))

/*
 * The lobby cat's place on a page: SiteCat.jsx puts the site's one cat into
 * it. While the cat is somewhere else, a button here calls it back.
 *
 *   options  the cat itself (lib/catPlace.js catOptionsOf), when this home is where it's set
 *   always   the cat starts here even when it has a spot elsewhere (/cult)
 *   home     what it lives in, or null: { look: cushion | basket | box, color, pattern, bowl } (CatHomeScene.jsx)
 *   room     the space the home has to fit into ({ width, height }), if it's limited
 */
export default function CatHome({ options = null, always = false, home = null, room = null }) {
  const { t } = useTranslation('lobby-cat')
  const ref = useRef(null)
  const state = useCatPlace()
  const { name } = state.own
  const key = JSON.stringify({ options, look: home, room })
  useLayoutEffect(() => offerHome({ element: ref.current, always, ...JSON.parse(key) }), [key, always])

  // "Visit its home" (CatMenu.jsx); a reload later on doesn't scroll again.
  const visited = useLocation().state?.catHome
  useEffect(() => {
    if (!visited || Date.now() - visited > 10_000) return undefined
    // Lists above it may still be growing.
    const timer = setTimeout(() => ref.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 350)
    return () => clearTimeout(timer)
  }, [visited])

  const away = state.home?.element === ref.current && catAtHome(state) === false
  return (
    <CatHomeFrame home={home} name={name} width={widthInHome(state.own.width ?? CAT_WIDTH, room)}>
      <div ref={ref} className="cat-home__spot" />
      {away && (
        <button type="button" className="cat-home__call" onClick={sendCatHome}>
          <span className="material-symbols-outlined" aria-hidden="true">
            pets
          </span>
          <span>{t('ui.callHome', { name: name || t('ui.name') })}</span>
        </button>
      )}
    </CatHomeFrame>
  )
}

/** The home itself, around whatever sits in it. */
export function CatHomeFrame({ home, name = '', width = 132, children }) {
  return (
    <div
      className={`cat-home${home ? ' cat-home--cozy' : ''}`}
      style={{ '--home-scale': width / 132, ...(home?.color ? { '--home-fabric': home.color } : {}) }}
    >
      {home && (
        <Suspense fallback={null}>
          <CatHomeScene {...home} name={name} />
        </Suspense>
      )}
      {children}
    </div>
  )
}
