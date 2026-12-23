import LegalPage, { Block } from '/src/components/LegalPage.jsx'
import BrandIcon from '/src/components/BrandIcon.jsx'
import { siteConfig } from '/src/lib/siteConfig'
import text from '../../CREDITS.md?raw'

/*
 * /credits: whose work is in this site. It shows CREDITS.md, so whatever of
 * someone else's comes in is added there (and to NOTICE, for what is shipped
 * with the site): a "## " heading per block, a table row per entry, notes below.
 */

const ICONS = { People: 'groups', 'Bongo Cat': 'pets', Sounds: 'music_note', 'Icons, emoji and fonts': 'palette', 'Data and services': 'public', Software: 'code', 'AI agents': 'smart_toy' }
/* The logos of the agents, by name. */
const LOGOS = { Claude: 'claude', Perplexity: 'perplexity' }

const BLOCKS = text
  .split(/^## /m)
  .slice(1)
  .map((block) => {
    const [title, ...lines] = block.trim().split('\n')
    return {
      title,
      // The first two rows are the table's head.
      entries: lines.filter((line) => line.startsWith('|')).slice(2).map((line) => line.split('|').slice(1, 4).map((cell) => cell.trim())),
      notes: lines.filter((line) => line && !line.startsWith('|')),
    }
  })

/* A text with its [links](address). */
function Linked({ children }) {
  return children.split(/(\[[^\]]+\]\([^)]+\))/).map((part, index) => {
    const [, label, href] = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part) ?? []
    return href ? (
      <a key={index} href={href} target="_blank" rel="noopener noreferrer">
        {LOGOS[label] && <BrandIcon name={LOGOS[label]} size={22} />}
        {label}
      </a>
    ) : (
      part
    )
  })
}

export default function Credits() {
  return (
    <LegalPage
      path="/credits"
      name="credits"
      icon="favorite"
      heading="Made with the work of many"
      lead="This site stands on things other people drew, recorded, wrote and measured, most of them for free. Thank you."
    >
      {BLOCKS.map(({ title, entries, notes }) => (
        <Block key={title} icon={ICONS[title]} title={title}>
          <ul className="credits-list">
            {entries.map(([who, what, license]) => (
              <li key={who}>
                <strong>
                  <Linked>{who}</Linked>
                </strong>
                <span>
                  <Linked>{what}</Linked>
                </span>
                {license && <small>{license}</small>}
              </li>
            ))}
          </ul>
          {notes.map((note) => (
            <p key={note} className="privacy-note">
              <Linked>{note}</Linked>
            </p>
          ))}
          {title === 'People' && siteConfig.translateUrl && (
            <p className="privacy-note">
              <a href={siteConfig.translateUrl} target="_blank" rel="noopener noreferrer">
                Help translate
              </a>
            </p>
          )}
        </Block>
      ))}
    </LegalPage>
  )
}
