/*
 * Editing an expression in textbook form: { row, cur }. `cur` is the way to
 * the cursor: [index] in the row itself, [index, slot, index, …] inside the
 * slots of templates.
 */
export const SLOTS = { frac: ['a', 'b'], mixed: ['w', 'a', 'b'], sqrt: ['a'], root: ['n', 'a'], pow: ['a'], exp: ['a'], log: ['b', 'a'], int: ['f', 'lo', 'hi'], diff: ['f', 'at'], sum: ['f', 'lo', 'hi'], prod: ['f', 'lo', 'hi'], abs: ['a'] }
/* Slots above each other, top to bottom (▲ ▼). */
const STACKS = { frac: ['a', 'b'], mixed: ['a', 'b'], int: ['hi', 'lo'], sum: ['hi', 'f', 'lo'], prod: ['hi', 'f', 'lo'] }
const MOST = 199

export const template = (t, filled = {}) => ({ t, ...Object.fromEntries(SLOTS[t].map((slot) => [slot, []])), ...filled })
export const emptyDoc = (row = []) => ({ row, cur: [row.length] })

/** The row the cursor (or the way `cur`) is in. */
export function rowAt(row, cur) {
  let at = row
  for (let i = 0; i + 2 < cur.length; i += 2) at = at[cur[i]][cur[i + 1]]
  return at
}
const count = (row) => row.reduce((sum, node) => sum + (typeof node === 'string' ? 1 : 1 + SLOTS[node.t].reduce((all, slot) => all + count(node[slot]), 0)), 0)

/** Puts nodes in at the cursor; `into`: the slot of the (single) template to go on in. */
export function insert(doc, nodes, into = null) {
  if (count(doc.row) + nodes.length > MOST) return
  const row = rowAt(doc.row, doc.cur)
  const at = doc.cur.at(-1)
  row.splice(at, 0, ...nodes)
  if (into) doc.cur = [...doc.cur.slice(0, -1), at, into, 0]
  else doc.cur = [...doc.cur.slice(0, -1), at + nodes.length]
}

const VALUE = /^([0-9.A-FMxyzeiπ]|Ans|PreAns)$/
/* Where the value just before index `at` starts: a number, a variable, brackets, a template. */
function valueBefore(row, at) {
  let from = at
  while (from > 0 && typeof row[from - 1] === 'string' && /^[0-9.]$/.test(row[from - 1])) from -= 1
  if (from < at) return from
  const last = row[at - 1]
  if (last === ')') {
    for (let i = at - 1, depth = 0; i >= 0; i -= 1) {
      if (row[i] === ')') depth += 1
      else if (typeof row[i] === 'string' && row[i].endsWith('(')) depth -= 1
      if (!depth) return i
    }
    return at
  }
  if (last?.t === 'pow') return valueBefore(row, at - 1)
  return last && (typeof last === 'object' ? last.t !== 'exp' : VALUE.test(last)) ? at - 1 : at
}

/** A fraction key: the value before the cursor becomes the top. */
export function insertFraction(doc) {
  const row = rowAt(doc.row, doc.cur)
  const at = doc.cur.at(-1)
  const from = valueBefore(row, at)
  const top = row.splice(from, at - from)
  doc.cur = [...doc.cur.slice(0, -1), from]
  insert(doc, [template('frac', { a: top })], top.length ? 'b' : 'a')
}

export function right(doc) {
  const row = rowAt(doc.row, doc.cur)
  const at = doc.cur.at(-1)
  const node = row[at]
  if (node === undefined) return leave(doc, 1)
  doc.cur = typeof node === 'object' && !node.fixed ? [...doc.cur, SLOTS[node.t][0], 0] : [...doc.cur.slice(0, -1), at + 1]
  return true
}
export function left(doc) {
  const row = rowAt(doc.row, doc.cur)
  const at = doc.cur.at(-1)
  if (!at) return leave(doc, -1)
  const node = row[at - 1]
  if (typeof node !== 'object' || node.fixed) doc.cur = [...doc.cur.slice(0, -1), at - 1]
  else {
    const slot = SLOTS[node.t].at(-1)
    doc.cur = [...doc.cur.slice(0, -1), at - 1, slot, node[slot].length]
  }
  return true
}
/* Out of a slot: to the next / previous one of the template, else past it. False at the very end. */
function leave(doc, direction) {
  if (doc.cur.length < 3) return false
  const [at, slot] = doc.cur.slice(-3)
  const node = rowAt(doc.row, doc.cur.slice(0, -2))[at]
  const next = SLOTS[node.t][SLOTS[node.t].indexOf(slot) + direction]
  const outside = doc.cur.slice(0, -3)
  doc.cur = next ? [...outside, at, next, direction > 0 ? 0 : node[next].length] : [...outside, at + (direction > 0 ? 1 : 0)]
  return true
}
/** ▲ (-1) or ▼ (1): the slot above / below, else false. */
export function vertical(doc, direction) {
  for (let end = doc.cur.length; end >= 3; end -= 2) {
    const [at, slot] = doc.cur.slice(end - 3, end)
    const node = rowAt(doc.row, doc.cur.slice(0, end - 2))[at]
    const stack = STACKS[node.t] ?? []
    const next = stack.includes(slot) ? stack[stack.indexOf(slot) + direction] : null
    if (next) {
      doc.cur = [...doc.cur.slice(0, end - 2), next, node[next].length]
      return true
    }
    if (node.t === 'pow' && direction > 0) {
      doc.cur = [...doc.cur.slice(0, end - 3), at + 1]
      return true
    }
  }
  return false
}
/** ⌫: the node before the cursor; at the start of a slot the template goes and leaves what was in it. */
export function backspace(doc) {
  const row = rowAt(doc.row, doc.cur)
  const at = doc.cur.at(-1)
  if (at) {
    const node = row[at - 1]
    if (typeof node === 'object' && !node.fixed && SLOTS[node.t].some((slot) => node[slot].length)) return left(doc)
    row.splice(at - 1, 1)
    doc.cur = [...doc.cur.slice(0, -1), at - 1]
    return true
  }
  if (doc.cur.length < 3) return false
  const [index] = doc.cur.slice(-3)
  const outside = rowAt(doc.row, doc.cur.slice(0, -2))
  const node = outside[index]
  const slots = SLOTS[node.t]
  const inside = slots.flatMap((slot) => node[slot])
  const before = slots.slice(0, slots.indexOf(doc.cur.at(-2))).reduce((sum, slot) => sum + node[slot].length, 0)
  outside.splice(index, 1, ...inside)
  doc.cur = [...doc.cur.slice(0, -3), index + before]
  return true
}

/** INS: a new template around the number, bracket or template right of the cursor. */
export function enclose(doc, t) {
  const row = rowAt(doc.row, doc.cur)
  const at = doc.cur.at(-1)
  let end = at + 1
  if (/^[0-9.]$/.test(row[at])) while (/^[0-9.]$/.test(row[end])) end += 1
  else if (typeof row[at] === 'string' && row[at].endsWith('(')) {
    for (let depth = 1; end < row.length && depth; end += 1) depth += row[end] === ')' ? -1 : typeof row[end] === 'string' && row[end].endsWith('(') ? 1 : 0
  }
  const slot = SLOTS[t].at(t === 'root' || t === 'log' ? -1 : 0)
  insert(doc, [template(t, { [slot]: row.splice(at, end - at) })], slot)
}
