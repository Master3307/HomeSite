/*
 * Release notes, changelogs and the like as readable text: headings, lists,
 * quotes, code, **bold**, *italic*, `code`, [links](https://…) and bare
 * links. Built from React elements only — nothing from the text is ever
 * put into the page as HTML, and only http(s) links become links.
 *
 * With `note` (a note of a connected vault) also its pictures, [[links]],
 * tickable tasks and indented lists: { image(path) → address, onOpen(path), onTask(line, done) }.
 */

import { frontmatterLines } from '../../lib/noteText.js'

const SAFE_URL = /^https?:\/\/[^\s<>"]+$/i

const EMBED = /!\[\[([^\]|\n]+)(?:\|([^\]\n]*))?\]\]|!\[([^\]\n]*)\]\(<?([^)>\n]+)>?\)|\[\[([^\]|\n]+)(?:\|([^\]\n]*))?\]\]/g
const PICTURE = /\.(png|jpe?g|gif|webp|avif)$/i
const fileName = (path) => path.split('/').pop().replace(/\.md$/i, '')

/* A note's own pictures and links; the rest is formatted as everywhere. */
function rich(text, keyBase, linkProps, note) {
  if (!note) return inline(text, keyBase, linkProps)
  const out = []
  let last = 0
  for (const match of text.matchAll(EMBED)) {
    if (match.index > last) out.push(...inline(text.slice(last, match.index), `${keyBase}-${last}`, linkProps))
    last = match.index + match[0].length
    const key = `${keyBase}-e${match.index}`
    const path = (match[1] ?? match[4] ?? match[5]).trim()
    const width = /^\d{2,4}$/.test(match[2] ?? '') ? Number(match[2]) : undefined
    // pictures from elsewhere aren't loaded: their server would learn that the note was opened
    if (/^https?:/i.test(path)) out.push(<a key={key} href={path} {...linkProps}>{match[3] || path}</a>)
    else if (!match[5] && PICTURE.test(path)) out.push(<img key={key} src={note.image(path)} alt={match[3] || fileName(path)} width={width} loading="lazy" />)
    else {
      const target = path.replace(/#.*$/, '')
      const label = match[6] || match[2] || fileName(target) || path
      const isNote = target && (!/\.\w{2,5}$/.test(target) || /\.md$/i.test(target))
      out.push(isNote && note.onOpen ? <button key={key} type="button" className="dash-link-button" onClick={() => note.onOpen(target)}>{label}</button> : <span key={key} className="dash-md__file">{label}</span>)
    }
  }
  if (last < text.length) out.push(...inline(text.slice(last), `${keyBase}-${last}`, linkProps))
  return out
}

function inline(text, keyBase, linkProps) {
  const out = []
  // Order matters: code first (nothing inside it is formatted), then links, bold, italic, bare URLs.
  const pattern = /(`[^`\n]+`)|(\[([^\]\n]{1,200})\]\((https?:\/\/[^\s)]+)\))|(\*\*([^*\n]+)\*\*|__([^_\n]+)__)|(\*([^*\n]+)\*|_([^_\n]+)_)|(https?:\/\/[^\s<>()"]+[^\s<>()".,;:!?])/g
  let last = 0
  let match
  let index = 0
  while ((match = pattern.exec(text))) {
    if (match.index > last) out.push(text.slice(last, match.index))
    const key = `${keyBase}-${index++}`
    if (match[1]) out.push(<code key={key}>{match[1].slice(1, -1)}</code>)
    else if (match[2]) {
      const href = match[4]
      out.push(
        SAFE_URL.test(href) ? (
          <a key={key} href={href} {...linkProps}>
            {match[3]}
          </a>
        ) : (
          match[3]
        ),
      )
    } else if (match[5]) out.push(<strong key={key}>{match[6] ?? match[7]}</strong>)
    else if (match[8]) out.push(<em key={key}>{match[9] ?? match[10]}</em>)
    else if (match[11])
      out.push(
        <a key={key} href={match[11]} {...linkProps}>
          {match[11].replace(/^https?:\/\/(www\.)?/, '').slice(0, 60)}
        </a>,
      )
    last = match.index + match[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

/** `text`: the source; `max`: blocks shown at most; `newTab`: links open in a new tab. */
export default function MarkdownLite({ text, max = 200, newTab = true, className = '', note = null }) {
  const linkProps = newTab ? { target: '_blank', rel: 'noopener noreferrer' } : { rel: 'noopener noreferrer' }
  // HTML some projects put into their notes: tags dropped, entities read.
  const plain = String(text ?? '').replace(/\r\n?/g, '\n')
  // A note keeps every line where it is: tasks are ticked by their line.
  const source = note ? plain : plain
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?(?:p|div|details|summary|h\d|ul|ol|li|table|tr|td|th|img|a|span|sub|sup|picture|source|video)\b[^>]*>/gi, '\n')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
  const lines = source.split('\n')
  const blocks = []
  let index = note ? frontmatterLines(plain) : 0
  while (index < lines.length && blocks.length < max) {
    const line = lines[index]
    if (!line.trim()) {
      index++
      continue
    }
    const key = `b${blocks.length}`
    if (/^```/.test(line)) {
      const code = []
      index++
      while (index < lines.length && !/^```/.test(lines[index])) code.push(lines[index++])
      index++
      blocks.push(
        <pre key={key}>
          <code>{code.join('\n')}</code>
        </pre>,
      )
      continue
    }
    const heading = /^(#{1,6})\s+(.+?)\s*#*$/.exec(line)
    if (heading) {
      const Tag = heading[1].length <= 2 ? 'h4' : 'h5'
      blocks.push(<Tag key={key}>{rich(heading[2], key, linkProps, note)}</Tag>)
      index++
      continue
    }
    if (/^\s*[-*+]\s+|^\s*\d+[.)]\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line)
      const items = []
      while (index < lines.length && /^\s*(?:[-*+]|\d+[.)])\s+/.test(lines[index])) {
        if (note) {
          const [, indent, rest] = /^(\s*)(?:[-*+]|\d+[.)])\s+(.*)$/.exec(lines[index])
          const task = /^\[([ xX])\]\s+(.*)$/.exec(rest)
          items.push({ line: index + 1, depth: Math.min(6, Math.floor(indent.replace(/\t/g, '  ').length / 2)), text: task ? task[2] : rest, done: task ? task[1] !== ' ' : null })
          index++
          continue
        }
        items.push(lines[index].replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '').replace(/^\[([ xX])\]\s+/, (_, done) => (done.trim() ? '✓ ' : '☐ ')))
        index++
      }
      const List = ordered ? 'ol' : 'ul'
      blocks.push(
        <List key={key}>
          {items.map((item, position) => note ? (
            <li key={position} className={item.done === null ? undefined : `dash-md__task${item.done ? ' is-done' : ''}`} style={item.depth ? { marginLeft: `${item.depth * 1.3}em` } : undefined}>
              {item.done !== null && <input type="checkbox" checked={item.done} disabled={!note.onTask} onChange={(event) => note.onTask(item.line, event.target.checked)} aria-label={item.text} />}
              <span>{rich(item.text, `${key}-${position}`, linkProps, note)}</span>
            </li>
          ) : (
            <li key={position}>{inline(item, `${key}-${position}`, linkProps)}</li>
          ))}
        </List>,
      )
      continue
    }
    if (/^\s*>/.test(line)) {
      const quote = []
      while (index < lines.length && /^\s*>/.test(lines[index])) quote.push(lines[index++].replace(/^\s*>\s?/, ''))
      blocks.push(<blockquote key={key}>{rich(quote.join(' '), key, linkProps, note)}</blockquote>)
      continue
    }
    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      blocks.push(<hr key={key} />)
      index++
      continue
    }
    const paragraph = []
    while (index < lines.length && lines[index].trim() && !/^(?:```|#{1,6}\s|\s*[-*+]\s+|\s*\d+[.)]\s+|\s*>)/.test(lines[index])) paragraph.push(lines[index++].trim())
    blocks.push(<p key={key}>{note ? paragraph.flatMap((part, row) => [row > 0 && <br key={`br${row}`} />, ...rich(part, `${key}-${row}`, linkProps, note)]) : inline(paragraph.join(' '), key, linkProps)}</p>)
  }
  return <div className={`dash-md ${className}`.trim()}>{blocks}</div>
}
