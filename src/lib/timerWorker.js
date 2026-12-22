/* Wakes the page up on time: a page in the background has its own timers slowed down, a worker doesn't. */
const waiting = new Map()
self.onmessage = ({ data: { id, ms } }) => {
  clearTimeout(waiting.get(id))
  waiting.delete(id)
  if (ms !== null) waiting.set(id, setTimeout(() => (waiting.delete(id), self.postMessage(id)), ms))
}
