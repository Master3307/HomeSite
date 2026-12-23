/*
 * The whole site in another colour for a while, exactly as if it were chosen
 * in Settings → Look (styles/accent.css computes everything from --user-tint).
 * It's mixed with the colours the page has (--own-*), so it comes out of them
 * and ends in them without a jump. An animation, so nothing of the visitor's
 * own setting is touched.
 */

const COLOURS = ['accent', 'accent-hover', 'bg-primary', 'bg-secondary', 'text-secondary']
let running = null

function end() {
  running = null
  const root = document.documentElement
  root.classList.toggle('has-accent', Boolean(root.style.getPropertyValue('--user-tint')))
  for (const name of COLOURS) root.style.removeProperty(`--own-${name}`)
}

/** `color` washes over the site and fades again. `stay`: turns into it slowly and keeps it until the returned function is called. */
export function tintSite(color, { stay = false } = {}) {
  const root = document.documentElement
  const now = getComputedStyle(root)
  // On top of another one: from the colour it has right now.
  const from = running ? { '--user-tint': now.getPropertyValue('--user-tint'), '--own-share': now.getPropertyValue('--own-share') } : { '--user-tint': color, '--own-share': '100%' }
  if (!running) {
    // All read before the first is set, or the browser computes the whole page again for each.
    const own = COLOURS.map((name) => now.getPropertyValue(`--${name}`))
    COLOURS.forEach((name, index) => root.style.setProperty(`--own-${name}`, own[index]))
  }
  const full = { '--user-tint': color, '--own-share': '0%' }
  const animation = root.animate(
    stay
      ? [{ ...from, easing: 'ease-in-out' }, full]
      : [{ ...from, easing: 'ease-out' }, { ...full, offset: 0.12, easing: 'cubic-bezier(0.35, 0, 0.3, 1)' }, { '--user-tint': color, '--own-share': '100%' }],
    { duration: stay ? 900 : 1900, fill: stay ? 'forwards' : 'none' },
  )
  const before = running
  running = animation
  before?.cancel()
  root.classList.add('has-accent')
  const stop = () => {
    animation.cancel()
    if (running === animation) end()
  }
  if (!stay) animation.finished.then(stop, () => {})
  return stop
}
