import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'

/* The way through the site in the futuristic look (styles/future-layout.css); the hub and the map have their own. */
const PLACES = [
  { to: '/', icon: 'home', label: 'dash:quick.home' },
  { to: '/card', icon: 'waving_hand', label: 'dash:quick.card' },
  { to: '/cult', icon: 'pets', label: 'dash:quick.cult' },
  { to: '/dash', icon: 'space_dashboard', label: 'greeting:places.dash.title' },
  { to: '/search', icon: 'search', label: 'settings:tabs.search' },
  { to: '/maps', icon: 'map', label: 'dash:quick.maps' },
  { to: '/settings', icon: 'settings', label: 'dash:quick.settings' },
]

export default function FutureRail() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  if (/^\/(hub|maps)(\/|$)/.test(pathname)) return null
  const at = PLACES.findIndex(({ to }) => pathname === to || (to !== '/' && pathname.startsWith(`${to}/`)))
  return (
    <>
      <div className="future-edge" aria-hidden="true" />
      <nav className="future-rail" aria-label="HomeSite" style={at < 0 ? undefined : { '--at': at }}>
        {PLACES.map(({ to, icon, label }, index) => (
          <Link key={to} to={to} aria-current={index === at ? 'page' : undefined}>
            <span className="material-symbols-outlined" aria-hidden="true">
              {icon}
            </span>
            <span>{t(label)}</span>
          </Link>
        ))}
      </nav>
    </>
  )
}
