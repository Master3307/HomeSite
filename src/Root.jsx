import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'
import { useTranslation } from 'react-i18next'
import twemoji from '@twemoji/api'
import './styles/accent.css'
import './styles/controls.css'
import './styles/future.css'
import './styles/future-layout.css'
import './styles/picker.css'
import './styles/segments.css'
import './styles/select.css'
import './styles/theme-transition.css'
import App, { preloadPage } from './App.jsx'
import ScrollManager from './components/ScrollManager.jsx'
import SiteCat from './components/cult/SiteCat.jsx'
import ThemeSwitch from './components/ThemeSwitch.jsx'
import ColorPicker from './components/ColorPicker.jsx'
import { useAccountSettings } from './lib/accountSettings.jsx'
import Login from './components/Login'
import LanguageSwitch from './components/LanguageSwitch.jsx'
import Snowfall from './components/Snowfall.jsx'
import Future from './components/Future.jsx'
import CustomCss from './components/CustomCss.jsx'
import { SearchHighlight } from './components/Search.jsx'
import { installBongoTap } from './lib/bongo'
import { savesData } from './lib/device'
import { areaOf, keepArea } from './lib/pageArea'
import { installPressFeel } from './lib/pressFeel'
import { installSounds } from './lib/sounds'
import { installRangeWheel } from './lib/rangeWheel'

const themeSwitchHiddenPaths = [
  // The hub has its own theme button and navigation.
  '/hub*',

  // Everything below /cult:
  // '/cult/*',

  // Example: exactly one arbitrary path segment:
  // '/users/*/settings',
]

const twemojiOptions = {
  base: '/twemoji/',
  folder: 'svg',
  ext: '.svg',
  className: 'discord-emoji',
}

function normalizePath(path) {
  if (path === '/') return '/'

  return path.replace(/\/+$/, '')
}

function matchesPath(pathname, pattern) {
  const normalizedPath = normalizePath(pathname)
  const normalizedPattern = normalizePath(pattern)

  // Escape regex characters first, then make "*" match any characters.
  const regexPattern = normalizedPattern
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\\\*/g, '.*')

  return new RegExp(`^${regexPattern}$`).test(normalizedPath)
}

export default function Root() {
  const { pathname } = useLocation()
  const { i18n } = useTranslation()
  const rootRef = useRef(null)

  // The site's own buttons can be hidden in /settings (prefs.chrome); the switches are always on /settings itself.
  const { prefs } = useAccountSettings()
  const onSettings = matchesPath(pathname, '/settings*')
  const hideThemeSwitch = themeSwitchHiddenPaths.some((pattern) => matchesPath(pathname, pattern)) || (!onSettings && prefs.chrome?.themeSwitch === false)
  const hideLanguageSwitch = matchesPath(pathname, '/hub*') || (!onSettings && prefs.chrome?.languageSwitch === false)

  // /settings and /privacy look like the part of the site they were opened from.
  useEffect(() => keepArea(areaOf(pathname)), [pathname])

  // Every click / key press is a Bongo Cat tap (left, right, …) for the lobby cat.
  useEffect(() => installBongoTap(), [])
  // Scrolling over any slider moves it step by step.
  useEffect(() => installRangeWheel(), [])
  // Every button gives way a little when pressed.
  useEffect(() => installPressFeel(), [])
  // … and makes a tiny sound.
  useEffect(() => installSounds(), [])

  // Once a page has settled: quietly fetch the code of the pages it links to (small chunks), so taps
  // on phones (no hover first) open them at once too. Not with "data saver" or on slow connections.
  useEffect(() => {
    if (savesData()) return undefined
    const idle = window.requestIdleCallback ?? ((callback) => setTimeout(callback, 1200))
    const cancelIdle = window.cancelIdleCallback ?? clearTimeout
    const handle = idle(
      () => {
        const paths = new Set()
        for (const link of document.querySelectorAll('a[href^="/"]')) {
          const url = new URL(link.href, window.location.href)
          // The big ones (the map, the hub) only on intent, below.
          if (url.pathname !== window.location.pathname && !/^\/(maps|hub)(\/|$)/.test(url.pathname)) paths.add(url.pathname)
          if (paths.size >= 8) break
        }
        paths.forEach(preloadPage)
      },
      { timeout: 4000 },
    )
    return () => cancelIdle(handle)
  }, [pathname])

  // A link to another page is about to be used (pointer over it, focused, touched): fetch that page's code now.
  useEffect(() => {
    const onIntent = (event) => {
      const link = event.target?.closest?.('a[href]')
      if (!link || link.target === '_blank') return
      const url = new URL(link.href, window.location.href)
      if (url.origin === window.location.origin) preloadPage(url.pathname)
    }
    const options = { passive: true, capture: true }
    for (const type of ['pointerover', 'focusin', 'touchstart']) document.addEventListener(type, onIntent, options)
    return () => {
      for (const type of ['pointerover', 'focusin', 'touchstart']) document.removeEventListener(type, onIntent, options)
    }
  }, [])

  useEffect(() => {
    if (!rootRef.current) return

    twemoji.parse(rootRef.current, twemojiOptions)
  }, [pathname, i18n.language])

  return (
    <div ref={rootRef}>
      <CustomCss />
      <Future />
      <Snowfall />
      <SearchHighlight />
      <ScrollManager />
      <App />
      {/* The login / account menu on every page (the hub has its own). */}
      {!matchesPath(pathname, '/hub*') && (
        <div className="login-below-head">
          <Login />
        </div>
      )}
      <SiteCat />
      <ColorPicker />
      {/* Desktop: together at the top left (picker.css); phones: bottom corners. */}
      <div className="site-pickers">
        {!hideThemeSwitch && <ThemeSwitch />}
        {!hideLanguageSwitch && <LanguageSwitch />}
      </div>
    </div>
  )
}
