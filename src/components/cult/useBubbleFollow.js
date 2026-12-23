import { useEffect, useLayoutEffect } from 'react'

/* Dispatched on the cat's hitbox by lib/catEntrance.js whenever one of its animations starts. */
const CAT_MOVES_EVENT = 'cat-moves'

/** What the elements around the cat do to it together: their transforms, each around its own origin. */
function movementOf(elements) {
  let all = new DOMMatrix()
  for (const element of elements) {
    const { transform, transformOrigin } = getComputedStyle(element)
    if (transform === 'none') continue
    const [x, y] = transformOrigin.split(' ').map(Number.parseFloat)
    all = all.translate(x, y).multiply(new DOMMatrix(transform)).translate(-x, -y)
  }
  return all
}

/*
 * While the cat is on the move (its entrance, flights), its speech bubble
 * goes along: the tail keeps its distance to the cat's middle, and the bubble
 * grows and shrinks with it. It never turns or flips with the cat, and stays
 * still while the cat is petted.
 */
export function useBubbleFollow(hitboxRef, bubbleRef, bubbleId, side) {
  // Above the cat it's wider than that: near the window's edge it moves aside, so all of it can be read.
  useLayoutEffect(() => {
    const bubble = bubbleRef.current
    if (!bubble || !bubbleId || side !== 'above') return undefined
    const stay = () => {
      const cat = bubble.parentElement.getBoundingClientRect()
      const middle = (cat.left + cat.right) / 2
      const half = bubble.offsetWidth / 2
      const over = Math.max(0, middle + half + 8 - document.documentElement.clientWidth) || Math.min(0, middle - half - 8)
      // The tail needs its place between the round corners.
      const most = Math.max(0, half - 26)
      bubble.style.setProperty('--cat-aside', `${Math.max(-most, Math.min(most, over))}px`)
    }
    stay()
    window.addEventListener('resize', stay)
    return () => {
      window.removeEventListener('resize', stay)
      bubble.style.removeProperty('--cat-aside')
    }
  }, [bubbleRef, bubbleId, side])
  useEffect(() => {
    const hitbox = hitboxRef.current
    const bubble = bubbleRef.current
    if (!hitbox || !bubble || !bubbleId) return undefined
    const shell = hitbox.querySelector('.cat-entrance')
    const parts = [shell, shell.firstElementChild]
    let frame = 0
    const rest = () => ['--cat-dx', '--cat-dy', '--cat-size'].forEach((name) => bubble.style.removeProperty(name))
    const follow = () => {
      // Its breathing (a CSS animation) doesn't count: text that never stands still is hard to read.
      if (!parts.some((part) => part.getAnimations().some((animation) => !(animation instanceof CSSAnimation)))) {
        frame = 0
        return rest()
      }
      const { m11, m12, m13, m21, m22, m23, ...all } = movementOf(parts).toJSON()
      // Lengths of its own axes: turning, also around itself like a coin, doesn't change them.
      const wide = Math.hypot(m11, m12, m13)
      const tall = Math.hypot(m21, m22, m23)
      const x = hitbox.offsetWidth / 2
      const y = hitbox.offsetHeight / 2
      const [originX, originY] = getComputedStyle(bubble).transformOrigin.split(' ').map(Number.parseFloat)
      const tailX = bubble.offsetLeft + originX + (side === 'above' ? bubble.offsetWidth / 2 : 0) - x
      const tailY = bubble.offsetTop + originY - y
      // On its way between two places of different sizes (SiteCat.jsx) only the show counts, not the size it sits in.
      const [from, after] = (hitbox.parentElement.dataset.travel ?? '').split(' ').map(Number)
      const size = Math.sqrt(wide * tall)
      bubble.style.setProperty('--cat-dx', `${m11 * x + m21 * y + all.m41 - x + tailX * (wide - 1)}px`)
      bubble.style.setProperty('--cat-dy', `${m12 * x + m22 * y + all.m42 - y + tailY * (tall - 1)}px`)
      bubble.style.setProperty('--cat-size', from ? Math.min(1, size / from) / after : size)
      frame = requestAnimationFrame(follow)
      return undefined
    }
    const start = () => {
      if (!frame) follow()
    }
    start()
    hitbox.addEventListener(CAT_MOVES_EVENT, start)
    return () => {
      hitbox.removeEventListener(CAT_MOVES_EVENT, start)
      cancelAnimationFrame(frame)
      rest()
    }
  }, [hitboxRef, bubbleRef, bubbleId, side])
}
