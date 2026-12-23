/* Colours picked or kept last, newest first; in this browser only (the colour picker, the search bar's colour tool). */
const KEY = 'homesite:quick:colors'

export function recentColors() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(list) ? list.filter((value) => /^#[0-9a-f]{6}$/i.test(value)).slice(0, 12) : []
  } catch {
    return []
  }
}

/** Puts `hex` first; returns the new list. */
export function keepColor(hex) {
  const next = [hex, ...recentColors().filter((entry) => entry !== hex)].slice(0, 12)
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // this visit only
  }
  return next
}
