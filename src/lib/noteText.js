/*
 * What the note editor (components/dash/NoteEditor.jsx) does to its text, as
 * plain functions: each takes the text and the selection and answers what to
 * replace: { from, to, text, select: [from, to] }. Tested in tests/noteText.test.mjs.
 */

const lineStart = (text, at) => text.lastIndexOf('\n', at - 1) + 1
const lineEnd = (text, at) => (text.indexOf('\n', at) === -1 ? text.length : text.indexOf('\n', at))

/** **bold**, *italic*, `code`: put around the selection, or taken away again. */
export function wrap(text, start, end, mark) {
  const inner = text.slice(start, end)
  if (text.slice(start - mark.length, start) === mark && text.slice(end, end + mark.length) === mark && !(mark === '*' && text[start - 2] === '*'))
    return { from: start - mark.length, to: end + mark.length, text: inner, select: [start - mark.length, end - mark.length] }
  return { from: start, to: end, text: `${mark}${inner}${mark}`, select: [start + mark.length, end + mark.length] }
}

const PREFIXES = { heading: '## ', list: '- ', task: '- [ ] ', quote: '> ' }
const ANY_PREFIX = /^(\s*)(?:#{1,6} |- \[[ xX]\] |[-*+] |\d+[.)] |> )?/
/** Lines as a heading, list, tasks or quote; the same again takes it away. */
export function prefix(text, start, end, kind) {
  const from = lineStart(text, start)
  const to = lineEnd(text, end)
  const lines = text.slice(from, to).split('\n')
  const mark = PREFIXES[kind]
  const has = (line) => line.trimStart().startsWith(mark) && !(kind === 'list' && /^\s*- \[[ xX]\] /.test(line))
  const off = lines.every((line) => has(line) || !line.trim()) && lines.some(has)
  const next = lines.map((line) => (lines.length > 1 && !line.trim() ? line : line.replace(ANY_PREFIX, (_, indent) => indent + (off ? '' : mark)))).join('\n')
  return { from, to, text: next, select: lines.length > 1 ? [from, from + next.length] : [from + next.length, from + next.length] }
}

/** Enter inside a list, task or quote: the next one starts; on an empty one the list ends. Null: just a new line. */
export function nextLine(text, at) {
  const from = lineStart(text, at)
  const line = text.slice(from, at)
  const match = /^(\s*)(- \[[ xX]\] |[-*+] |(\d+)([.)]) |> )/.exec(line)
  if (!match) return null
  if (line.length === match[0].length && at === lineEnd(text, at)) return { from, to: at, text: '', select: [from, from] }
  const mark = match[3] ? `${Number(match[3]) + 1}${match[4]} ` : match[2].replace(/\[[xX]\]/, '[ ]')
  const added = `\n${match[1]}${mark}`
  return { from: at, to: at, text: added, select: [at + added.length, at + added.length] }
}

/** [selected text](address), ready to type whichever is missing. */
export function link(text, start, end, address = '') {
  const inner = text.slice(start, end)
  const added = `[${inner}](${address})`
  const at = inner ? start + inner.length + 3 : start + 1
  return { from: start, to: end, text: added, select: address && inner ? [start + added.length, start + added.length] : [at, at] }
}

const PICTURE = /\.(png|jpe?g|gif|webp|avif)$/i
/** Files on lines of their own: pictures shown (![[…]]), others linked. */
export function embeds(text, at, paths) {
  const before = at > 0 && text[at - 1] !== '\n' ? '\n' : ''
  const added = `${before}${paths.map((path) => `${PICTURE.test(path) ? '!' : ''}[[${path}]]`).join('\n')}\n`
  return { from: at, to: at, text: added, select: [at + added.length, at + added.length] }
}

/** Pasted pictures are all called image.png: a name with the time instead. */
export function pastedName(name, now = new Date()) {
  if (!/^image\.\w+$/i.test(name)) return name
  const pad = (value) => String(value).padStart(2, '0')
  return `Pasted ${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}.${pad(now.getMinutes())}.${pad(now.getSeconds())}${name.slice(name.lastIndexOf('.'))}`
}

/** The lines of a leading --- block (properties), which reading view leaves out. */
export function frontmatterLines(text) {
  const match = /^---\n[\s\S]*?\n---(?:\n|$)/.exec(text)
  return match ? match[0].replace(/\n$/, '').split('\n').length : 0
}

export const countWords = (text) => (text.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? []).length
