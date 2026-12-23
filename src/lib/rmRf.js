import { catSay } from './lobbyCat'
import { tintSite } from './siteTint'
import { crashTab, kernelPanic } from './tabCrash'

/*
 * What happens when the terminal on /card loses what the site needs
 * (lib/shell.js). Without its folder or `data` (`site`) the page goes piece
 * by piece, the terminal last; then the error page opens on red and goes as
 * well, the lobby cat last. Without the system (`system`) everything stands
 * still and the kernel panics. Both end in the browser's own crash page.
 * Nothing is removed for real: the pieces are faded by animations, so Ctrl+C
 * or Esc brings everything back, and so does going back. The crash page is
 * drawn (tabCrash.js), since a page can only crash its tab by filling the
 * computer's memory.
 */

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
/* Gone in one go. */
const WHOLE = 'canvas, svg, img, button, a, input, .snowfall, .snow-pile, .roll, .lobby-cat-wrap'

const painted = (style) => style.backgroundImage !== 'none' || style.borderTopWidth !== '0px' || style.borderBottomWidth !== '0px' || style.boxShadow !== 'none' || !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(style.backgroundColor)

/* Everything seen, in the order it goes: at random, but what lies in a card before the card, `last` at the end. */
function pieces(last) {
  const found = []
  const walk = (element) => {
    const isLast = element.matches(last)
    const box = element.getBoundingClientRect()
    const style = getComputedStyle(element)
    if (style.display === 'none' || element.matches('script, style')) return 0
    // (Snow has no box of its own.)
    const seen = element.matches('.snow-pile') || (box.width > 0 && box.height > 0 && box.bottom > 0 && box.top < window.innerHeight)
    const text = [...element.childNodes].some((child) => child.nodeType === 3 && child.data.trim())
    if (isLast || element.matches(WHOLE) || text || !element.childElementCount) {
      const turn = isLast ? 2 : Math.random()
      if (seen) found.push({ element, turn })
      return turn
    }
    const turn = Math.max(0, ...[...element.children].map(walk)) + 0.001
    if (seen && painted(style)) found.push({ element, turn })
    return turn
  }
  for (const element of document.body.children) walk(element)
  return found.sort((a, b) => a.turn - b.turn).map(({ element }) => element)
}

export async function rmRf({ site, system, files, terminal, navigate, print, lastWords }) {
  const root = document.getElementById('root')
  const gone = []
  let stopped = false
  let crashed = false
  let colorBack = () => {}
  let panic = null
  let frozen = []
  const restore = () => {
    gone.splice(0).forEach((animation) => animation.cancel())
    frozen.splice(0).forEach((animation) => animation.play())
    panic?.remove()
  }
  const stop = () => {
    stopped = true
    restore()
    colorBack()
    root.inert = false
  }
  // Nothing on the page answers meanwhile, not even the cat; only Ctrl+C and Esc, and the browser's own shortcuts.
  const INPUT = ['keydown', 'pointerdown', 'mousedown', 'touchstart', 'touchmove', 'wheel', 'click', 'dblclick', 'contextmenu']
  const onInput = (event) => {
    if (crashed) return
    const stopping = event.key === 'Escape' || (event.ctrlKey && event.key?.toLowerCase() === 'c')
    if (event.type === 'keydown' && !stopping && (event.ctrlKey || event.metaKey || event.altKey || /^F\d+$/.test(event.key))) return
    event.stopImmediatePropagation()
    if (event.cancelable) event.preventDefault()
    if (!stopping) return
    stop()
    if (terminal.isConnected) print('^C')
  }
  const onBack = () => (crashed ? window.location.reload() : stop())
  for (const type of INPUT) window.addEventListener(type, onInput, { capture: true, passive: false })
  window.addEventListener('popstate', onBack)

  // One after another, faster and faster, all of it in `ms`.
  const remove = async (last, ms, tell) => {
    const list = pieces(last)
    const start = performance.now()
    for (const [index, element] of list.entries()) {
      const due = start + ms * ((index + 1) / list.length) ** 0.6
      if (due - performance.now() > 8) await wait(due - performance.now())
      if (stopped) return
      gone.push(element.animate([{ opacity: getComputedStyle(element).opacity }, { opacity: 0 }], { duration: element.matches(last) ? 900 : 90, fill: 'forwards' }))
      tell?.(index / list.length)
    }
    await wait(1000)
  }

  try {
    // Its code is needed when there's no page left to show a loading state.
    import('../pages/Error.jsx').catch(() => {})
    root.inert = true
    let told = 0
    const tell = (share) => {
      while (told < Math.floor(share * files.length)) print(`removed '${files[told++]}'`)
    }
    await wait(500)
    if (site) {
      await remove('.me-shell', 8000, tell)
      if (stopped) return

      // The red the error page used to have.
      colorBack = tintSite('#980000', { stay: true })
      await wait(1100)
      if (stopped) return
      navigate('/error?code=404')
      for (let tries = 0; tries < 60 && !document.querySelector('.error-hero'); tries += 1) await wait(50)
      if (stopped) return
      restore()
      // Long enough to read it, and for the cat to come and say what it thinks.
      await wait(5500)
      if (stopped) return
      if (document.querySelector('.lobby-cat-wrap')) catSay(lastWords)
      await remove('.lobby-cat-wrap', 6000)
      await wait(1400)
    } else {
      for (let part = 1; part <= 12 && !stopped; part += 1) {
        tell(part / 12)
        await wait(90)
      }
      for (const line of ['fish: error while loading shared libraries: libc.so.6: cannot open shared object file', 'systemd[1]: Caught <SEGV>, dumped core as pid 1337.', 'systemd[1]: Freezing execution.']) {
        if (stopped) return
        print(line, true)
        await wait(700)
      }
      if (stopped) return
      // Everything stands still.
      frozen = document.getAnimations().filter((animation) => animation.playState === 'running')
      frozen.forEach((animation) => animation.pause())
      await wait(1300)
    }
    if (stopped) return
    if (system) {
      panic = kernelPanic()
      await wait(5000)
      if (stopped) return
    }
    crashed = true
    crashTab()
  } finally {
    if (!crashed) {
      for (const type of INPUT) window.removeEventListener(type, onInput, { capture: true })
      window.removeEventListener('popstate', onBack)
      if (!stopped) stop()
    }
  }
}
