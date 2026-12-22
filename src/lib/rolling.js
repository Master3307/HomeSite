/*
 * How rolling numbers move (components/RollingText.jsx). Only the old and the
 * new digit are ever drawn, so nothing in between can show a value that was
 * never true.
 */

export const ROLL_MS = 300
/* The ease-out is halfway after about 40 ms, and a frame passes before it shows: clocks start this much early, so the digits change places on the second itself. */
export const ROLL_LEAD_MS = 50

/** Which way a number rolls: 1 up (it grew), -1 down. 59 → 00 is up and 00 → 59 down, by the last digit. */
export function rollStep(before, after) {
  const [a, b] = [before, after].map((text) => String(text).replace(/\D/g, ''))
  const last = (Number(b.at(-1)) - Number(a.at(-1)) + 10) % 10
  if (last === 1) return 1
  if (last === 9) return -1
  return Number(b) < Number(a) ? -1 : 1
}

/** How long a digit rolls: never longer than most of the time since it last changed, so fast counters keep up. */
export const rollDuration = (gap) => Math.min(ROLL_MS, Math.max(0, gap * 0.8))
