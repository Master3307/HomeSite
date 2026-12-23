import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'

import OriginShell from './OriginShell.jsx'
import { siteConfig } from '../lib/siteConfig.js'

/*
 * The frame of the pages about the site itself (/privacy, /terms, /credits):
 * a headline, "in short", blocks, and links to the others. They wear the look
 * of where they were opened from (components/OriginShell.jsx).
 */

const PAGES = [
  ['/privacy', 'Privacy'],
  ['/terms', 'Terms of use'],
  ['/credits', 'Credits'],
  ['/license', 'License'],
]

export function Block({ icon, title, id, children }) {
  return (
    <section className="privacy-block" id={id}>
      <h2>
        <span className="material-symbols-outlined" aria-hidden="true">
          {icon}
        </span>
        {title}
      </h2>
      {children}
    </section>
  )
}

/** Who to write to: the address, or `children` as the link's text. */
export function Contact({ children }) {
  const email = siteConfig.privacyEmail
  return email ? <a href={`mailto:${email}`}>{children ?? email}</a> : (children ?? 'the server owner')
}

/** `path`: its own address; `name`: its key in the title locale. */
export default function LegalPage({ path, name, icon, heading, lead, short, updated, children }) {
  const { t } = useTranslation('title')
  const title = PAGES.find(([to]) => to === path)[1]
  return (
    <OriginShell title={title} heading={t(name, { defaultValue: `${title} of HomeSite` })} backLabel="Back">
      <article className="privacy">
        <header className="privacy-hero">
          <span className="material-symbols-outlined" aria-hidden="true">
            {icon}
          </span>
          <div>
            <h1>{heading}</h1>
            <p>{lead}</p>
          </div>
        </header>
        {short && (
          <div className="privacy-tldr">
            <p>
              <strong>In short:</strong> {short}
            </p>
          </div>
        )}
        {children}
        <footer className="privacy-updated">
          <p>
            {updated && <>Last changed on {updated}. </>}Questions? Write to <Contact />.
          </p>
          <nav aria-label="About this site">
            {PAGES.filter(([to]) => to !== path).map(([to, label]) => (
              <Link key={to} to={to}>
                {label}
              </Link>
            ))}
          </nav>
        </footer>
      </article>
    </OriginShell>
  )
}
