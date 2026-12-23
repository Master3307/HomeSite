/*
 * What the lobby cat can sit on (cult/SiteCat.jsx): both edges of every
 * card and every line across the page, found by how they look, so new pages need
 * nothing for it. A dash widget is one card, whatever is in it.
 */

const WIDE_PX = 120
const CARD_PX = 48 // lower boxes are buttons and fields
const BOTH = ['top', 'bottom']

/** Whether a computed colour can be seen at all. */
export function isSeen(color) {
  const alpha = /(?:\/\s*|^rgba\(.*,\s*)([\d.e-]+)\)$/.exec(color)
  return color !== 'transparent' && (!alpha || Number(alpha[1]) > 0.03)
}

/** The edges of an element to sit on (`top`, `bottom`), from its computed style and size. */
export function edgesOf(style, { width, height }) {
  if (width < WIDE_PX) return []
  const drawn = (side) => Number.parseFloat(style[`border${side}Width`]) > 0 && style[`border${side}Style`] !== 'none' && isSeen(style[`border${side}Color`])
  const filled = isSeen(style.backgroundColor) || style.backgroundImage !== 'none'
  // A divider drawn as a flat box.
  if (height <= 2) return filled || drawn('Top') || drawn('Bottom') ? ['top'] : []
  const round = Number.parseFloat(style.borderTopLeftRadius) >= 8
  if (drawn('Left') || (filled && round)) return height >= CARD_PX ? BOTH : []
  return ['Top', 'Bottom'].filter(drawn).map((side) => side.toLowerCase())
}

const CARDS = '.dash-widget[data-widget], .site-search__form, .card, iframe'
const CLOSED = '.dash-widget, .site-search__form, .cat-host, .cat-home, dialog, [role="dialog"], button, svg, canvas, iframe'

/** Everything to sit on, as { element, edge }. Not in what stays in place or scrolls by itself: the cat wouldn't go along. With `pinned` it stops at the outermost cards, and adds what stays in place to that list. */
export function findPerches(element = document.getElementById('root'), found = [], pinned = null) {
  for (const child of element?.children ?? []) {
    const style = getComputedStyle(child)
    // One that only holds others (`data-panes`) and isn't drawn itself is none.
    const card = child.matches(CARDS) && !(child.dataset.panes !== undefined && style.boxShadow === 'none')
    // A card may just be fading in.
    if (['fixed', 'sticky'].includes(style.position)) {
      pinned?.push(child)
      continue
    }
    if (style.display === 'none' || style.visibility === 'hidden' || (style.opacity === '0' && !card)) continue
    const size = { width: child.offsetWidth, height: child.offsetHeight }
    const edges = card ? (size.width ? BOTH : []) : child.matches(CLOSED) ? [] : edgesOf(style, size)
    edges.forEach((edge) => found.push({ element: child, edge }))
    const scrolls = /auto|scroll/.test(style.overflowY) && child.scrollHeight > child.clientHeight
    if (!scrolls && !child.matches(CLOSED) && !(pinned && edges.length === 2)) findPerches(child, found, pinned)
  }
  return found
}

/* Found again by its widget, its id, or as the nth one with its class (or tag). */
const alike = (name) => (name.startsWith('.') ? document.getElementsByClassName(name.slice(1)) : document.getElementsByTagName(name))
function nameOf(element) {
  if (element.dataset.widget) return element.dataset.widget
  if (element.matches('.site-search__form')) return 'search'
  if (element.id) return `#${element.id}`
  const name = element.classList.length ? `.${element.classList[0]}` : element.localName
  return `${name}~${[...alike(name)].indexOf(element)}`
}
function named(name) {
  if (name === 'search') return document.querySelector('.site-search__form')
  if (name.startsWith('#')) return document.getElementById(name.slice(1))
  const [, group, nth] = /^(.+)~(\d+)$/.exec(name) ?? []
  return group ? alike(group)[nth] : document.querySelector(`.dash-widget[data-widget="${CSS.escape(name)}"]`)
}
export const perchKey = ({ element, edge }) => `${nameOf(element)}${edge === 'bottom' ? ' bottom' : ''}`
export function perchOf(key) {
  const [name, edge = 'top'] = key.split(' ')
  const element = named(name)
  return element?.offsetWidth ? { element, edge } : null
}

/** Where it is in the window: { left, right, width, top }, `top` being the edge to sit on. */
export function perchBox({ element, edge }) {
  const { left, right, width, top, bottom } = element.getBoundingClientRect()
  return { left, right, width, top: edge === 'bottom' ? bottom - element.offsetHeight + element.clientTop + element.clientHeight : top }
}
