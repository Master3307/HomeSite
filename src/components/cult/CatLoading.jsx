import { useEffect, useLayoutEffect, useRef } from 'react'

import { isCalm } from '../../lib/catMoves.js'
import { CAT_WIDTH } from '../../lib/catPlace.js'

/* How long the end takes (LobbyCat.css): of a wheel that was to be seen, and only the checkmark. */
const END_MS = 1450
const QUICK_MS = 650
/* Pictures ready sooner than that after they were asked for were in the browser already. */
const CACHED_MS = 150

/* How far a wheel had turned that just left while the cat still loads: the next one goes on from there. */
let leftAt = null

/*
 * In the cat's place until all of it is loaded: a wheel that draws itself, only
 * if that takes a moment. Once `ready` its line closes, the circle fills and a
 * checkmark is drawn; if it was too quick for a wheel, only the finished circle
 * with its checkmark; if the pictures (`asked` for then) were there already, nothing.
 * `onEnd`: it's gone, the cat may come (never both at once).
 */
export default function CatLoading({ width = CAT_WIDTH, ready = false, asked, onEnd }) {
  const ref = useRef(null)

  useLayoutEffect(() => {
    const wheel = ref.current
    if (leftAt !== null) {
      wheel.classList.add('is-running')
      wheel.style.setProperty('--turn', `${leftAt}deg`)
    }
    return () => {
      if (Number(getComputedStyle(wheel).opacity) < 0.5) return
      leftAt = turnOf(wheel)
      queueMicrotask(() => (leftAt = null))
    }
  }, [])

  useEffect(() => {
    if (!ready) return undefined
    const wheel = ref.current
    const seen = Number(getComputedStyle(wheel).opacity) >= 0.5
    if (isCalm() || (!seen && performance.now() - asked.current < CACHED_MS)) {
      onEnd()
      return undefined
    }
    wheel.style.setProperty('--line', parseFloat(getComputedStyle(wheel.querySelector('.loading-wheel__line')).strokeDasharray))
    wheel.style.setProperty('--turn', `${turnOf(wheel)}deg`)
    wheel.classList.add('loading-wheel--done')
    wheel.classList.toggle('loading-wheel--quick', !seen)
    const timer = setTimeout(onEnd, seen ? END_MS : QUICK_MS)
    return () => clearTimeout(timer)
  }, [ready, asked, onEnd])

  return (
    <div className="lobby-cat-wrap" style={{ display: 'grid', placeItems: 'center', width, height: width * 0.47 }}>
      <span ref={ref} className="loading-wheel" aria-hidden="true">
        <svg viewBox="0 0 40 40">
          <circle cx="20" cy="20" r="17" />
          <circle className="loading-wheel__line" cx="20" cy="20" r="17" pathLength="100" />
        </svg>
        <svg className="loading-wheel__check" viewBox="0 0 40 40">
          <path d="M12.5 20.8 17.8 26 28 15" pathLength="100" />
        </svg>
      </span>
    </div>
  )
}

function turnOf(wheel) {
  const { a, b } = new DOMMatrixReadOnly(getComputedStyle(wheel.firstElementChild).transform)
  return (Math.atan2(b, a) * 180) / Math.PI
}
