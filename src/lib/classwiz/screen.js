/*
 * The emulator's display: 192 × 63 dots that are on or off, letters drawn dot
 * by dot, and expressions set in textbook form (fractions, roots, integrals).
 */
export const WIDTH = 192
export const HEIGHT = 63

/* 5 × 7 letters, one byte per column (lowest bit on top; bit 7 hangs below the line). */
const FONT = {}
const letters = (list) => list.split(' ').forEach((entry) => {
  FONT[entry[0]] = entry.slice(1).match(/../g).map((byte) => parseInt(byte, 16))
})
letters('!5F "070007 #147F147F14 $242A7F2A12 %2313086462 &3649562050 \'0503 (1C2241 )41221C +08083E0808 ,503000 .6060 /2010080402 :24 ;5634 <08142241 =1414141414 >41221408 ?0201590906 [7F4141 ]41417F _4040404040 |7F ~0804081008')
letters('03E4141413E 1427F40 24261514946 32241494936 41814127F10 52745454539 63C4A494931 70171090503 83649494936 9464949291E')
letters('A7C1211127C B7F49494936 C3E41414122 D7F4141413E E7F49494941 F7F09090901 G3E41415132 H7F0808087F I417F41 J2040413F01 K7F08142241 L7F40404040 M7F020C027F N7F0408107F O3E4141413E P7F09090906 Q3E4151215E R7F09192946 S2649494932 T01017F0101 U3F4040403F V1F2040201F W3F4038403F X6314081463 Y0304780403 Z6151494543')
letters('a2054545478 b7F48444438 c3844444428 d384444487F e3854545418 f087E0902 g18A4A4A47C h7F08040478 i7D j40807D k7F102844 l7F m7C04180478 n7C08040478 o3844444438 pFC24242418 q18242424FC r7C080408 s4854545424 t043F4424 u3C4040207C v1C2040201C w3C4030403C x4428102844 y1CA0A0A07C z4464544C44')
letters('-080808 −0808080808 ×2214081422 ÷08082A0808 π047C04043C44 √0830403C03 ∠4060504844 °020502 ′0403 ″030003 ʳ1E0402 ᵍ0C52523E ▸3E1C08 ◂081C3E ▲10181C1810 ▼040C1C0C04 ¹121F10 ²191512 ³11150A ⁴07041F ⁵171509 ⁻0404 ₀F888F8 ₁90F880 ₂C8A890 ₃88A850 ₄3820F8')
letters('σ3844443C04 μFC2020103C λ61120C1060 θ3E4949493E Σ6355494163 Φ1C227F221C ε28545444 α3844443844 γ0418E01804 ∞1824182418 ħ027F0A0478 ≥51514A4A44 ≤444A4A5151 ≈2412244824 •1818 ·08 ◉1C2E2E2E1C ○1C2222221C ⌟40407C …4000400040 ∫20403F0102 Π7F0101017F □3E22223E \u25AA3C3C3C \uE0014529112945 \uE0021DA1A1A17D \uE0034424384844')
const SPACE = [0, 0]
const glyph = (mark) => (mark === ' ' ? SPACE : (FONT[mark] ?? FONT['□']))

/* Taller letters (menus, input): the rows in between twice; signs stay as they are. */
const TALL = [0, 1, 1, 2, 3, 4, 5, 5, 6, 7]
const SIGNS = new Set('+−×÷=▸◂▲▼•·◉○')
const RAISED = new Set('°′″²³¹⁴⁻ʳᵍ')
/* Bold letters that would fill up when every line gets twice as wide. */
const BOLD = { M: [127, 127, 6, 12, 6, 127, 127], W: [63, 127, 64, 56, 64, 127, 63], m: [124, 124, 4, 124, 120, 4, 124, 120], w: [60, 124, 64, 56, 64, 124, 60] }
const made = new Map()
/** One letter: { w, rows } with rows of bits; style 'small' 7, 'tall' 9 and 'bold' 9 dots high. */
function shape(mark, style) {
  const key = style + mark
  if (made.has(key)) return made.get(key)
  let columns = glyph(mark)
  const rows = style === 'small' ? [0, 1, 2, 3, 4, 5, 6, 7] : RAISED.has(mark) ? [0, 1, 2, 3, 4, 5, 6] : SIGNS.has(mark) ? [8, 0, 1, 2, 3, 4, 5, 6] : TALL
  if (style === 'bold') columns = BOLD[mark] ?? [...columns, 0].map((column, i, all) => column | (all[i - 1] ?? 0))
  const result = { w: columns.length, rows: rows.map((row) => columns.map((column) => (column >> row) & 1)) }
  made.set(key, result)
  return result
}

/** A row on a strip of its own, for the history: { p, w, h }. */
export function strip(row) {
  let box = layout(row)
  if (box.w > WIDTH) box = layout(row, false)
  const p = blank()
  box.draw(p, 0, box.up)
  return { p, w: Math.min(WIDTH, box.w), h: Math.min(HEIGHT, box.up + box.down) }
}
export const blank = () => new Uint8Array(WIDTH * HEIGHT)
export function dot(p, x, y, on = 1) {
  if (x >= 0 && y >= 0 && x < WIDTH && y < HEIGHT) p[y * WIDTH + x] = on
}
export function fill(p, x, y, w, h, on = 1) {
  for (let j = y; j < y + h; j += 1) for (let i = x; i < x + w; i += 1) dot(p, i, j, on)
}
export function invert(p, x, y, w, h) {
  for (let j = y; j < y + h; j += 1) for (let i = x; i < x + w; i += 1) if (i >= 0 && i < WIDTH && j >= 0 && j < HEIGHT) p[j * WIDTH + i] ^= 1
}
export const textWidth = (text, style = 'small') => [...text].reduce((sum, mark) => sum + shape(mark, style).w + 1, 0) - (text ? 1 : 0)
export function write(p, text, x, y, style = 'small', most = Infinity) {
  const from = x
  for (const mark of text) {
    const { w, rows } = shape(mark, style)
    if (x + w - from > most) return x
    rows.forEach((row, j) => row.forEach((on, i) => on && dot(p, x + i, y + j)))
    x += w + 1
  }
  return x
}

/* ---------- expressions ---------- */

const NAMES = { '(-)': '−', x: '\uE003', '𝐂': 'C', '÷R': '÷R', and: ' and ', or: ' or ', xor: ' xor ', xnor: ' xnor ' }
/** What a string node looks like. */
export const nameOf = (node) => NAMES[node] ?? (/^[kuc]:/.test(node) ? node.slice(2) : node)

/* A box: w wide, `up` dots above its middle line and `down` from it on. */
const textBox = (text, bold) => {
  const [style, up, down] = bold ? ['bold', 4, 5] : ['small', 3, 4]
  return { w: textWidth(text, style), up, down, draw: (p, x, y) => write(p, text, x, y - up, style) }
}
const bracket = (up, down, open) => ({
  w: 3,
  up,
  down,
  paren: true,
  draw: (p, x, y) => {
    const [a, b] = open ? [x, x + 2] : [x + 2, x]
    dot(p, b, y - up)
    dot(p, x + 1, y - up + 1)
    fill(p, a, y - up + 2, 1, up + down - 4)
    dot(p, x + 1, y + down - 2)
    dot(p, b, y + down - 1)
  },
})
/* Boxes side by side at given places: { box, x, y } with y = where its middle line is. */
function group(parts, { up = 0, down = 0, w = 0 } = {}) {
  return {
    w: Math.max(w, ...parts.map(({ box, x }) => x + box.w)),
    up: Math.max(up, ...parts.map(({ box, y }) => box.up - y)),
    down: Math.max(down, ...parts.map(({ box, y }) => box.down + y)),
    draw: (p, x, y) => parts.forEach((part) => part.box.draw(p, x + part.x, y + part.y)),
    cursor: parts.map((part) => part.box.cursor && { ...part.box.cursor, x: part.box.cursor.x + part.x, y: part.box.cursor.y + part.y }).find(Boolean),
  }
}
const shapeBox = (w, up, down, draw) => ({ w, up, down, draw })

/** A row of nodes as a box; `cur`: the way to the cursor in it (doc.js) or null. */
export function layout(row, bold = true, cur = null, depth = 0) {
  if (!row.length) {
    const [up, down] = bold ? [4, 5] : [3, 4]
    // an empty slot: a small frame to fill in
    const w = depth ? (bold ? 6 : 4) : 0
    return { w, up, down, draw: depth ? (p, x, y) => (fill(p, x, y - up + 1, w, up + down - 2), fill(p, x + 1, y - up + 2, w - 2, up + down - 4, 0)) : () => {}, cursor: cur && { x: 0, w: 2, y: 0, up, down } }
  }
  const parts = []
  const opened = []
  let [x, before, seconds] = [0, null, 0]
  let cursor = null
  const at = cur?.length === 1 ? cur[0] : -1
  const put = (box, y = 0, gap = 1) => {
    parts.push({ box, x, y })
    x += box.w + gap
    return box
  }
  const inside = (slot, node, big = bold) => layout(node[slot], big, cur?.length > 1 && row[cur[0]] === node && cur[1] === slot ? cur.slice(2) : null, depth + 1)
  row.forEach((node, index) => {
    if (index === at) cursor = { x: x - 1, w: 1, y: 0, up: before?.up ?? (bold ? 4 : 3), down: before?.down ?? (bold ? 5 : 4) }
    if (typeof node === 'string') {
      seconds = node === '˚' ? seconds + 1 : /^[0-9.]$/.test(node) ? seconds : 0
      const text = node === '˚' ? '°′″'[Math.min(2, seconds - 1)] : nameOf(node)
      if (text.endsWith('(')) {
        if (text.length > 1) put(textBox(text.slice(0, -1), bold))
        opened.push(parts.length)
        before = put(bracket(bold ? 4 : 3, bold ? 5 : 4, true))
      } else if (node === ')') {
        const start = opened.pop() ?? 0
        const held = parts.slice(start)
        const up = Math.max(bold ? 4 : 3, ...held.map((part) => part.box.up - part.y))
        const down = Math.max(bold ? 5 : 4, ...held.map((part) => part.box.down + part.y))
        if (parts[start]?.box.paren) parts[start].box = bracket(up, down, true)
        before = put(bracket(up, down, false))
      } else {
        const infix = '+−×÷='.includes(text) && index > 0 && node !== '(-)'
        if (infix && bold) x += 1
        before = put(textBox(text, bold), 0, infix && bold ? 2 : 1)
      }
      return
    }
    if (node.t === 'pow' || node.t === 'exp') {
      if (node.t === 'exp') before = put(textBox('×10', false), bold ? 1 : 0)
      const power = inside('a', node, false)
      const top = before?.up ?? (bold ? 4 : 3)
      const y = -(top + power.down - (bold ? 4 : 3))
      put(power, y)
      before = { up: power.up - y, down: before?.down ?? 5 }
      return
    }
    before = put(template(node, inside, bold))
  })
  if (at === row.length) cursor = { x, w: 2, y: 0, up: bold ? 4 : 3, down: bold ? 5 : 4 }
  const box = group(parts)
  return { ...box, cursor: cursor ?? box.cursor }
}

function template(node, inside, bold) {
  const line = (w) => shapeBox(w, 0, 1, (p, x, y) => fill(p, x, y, w, 1))
  const center = (box, w) => Math.floor((w - box.w) / 2)
  const wrapped = (box) => group([{ box: bracket(box.up, box.down, true), x: 0, y: 0 }, { box, x: 4, y: 0 }, { box: bracket(box.up, box.down, false), x: box.w + 5, y: 0 }])
  const fraction = (a, b) => {
    const w = Math.max(a.w, b.w) + 2
    return group([{ box: a, x: center(a, w), y: -a.down - 1 }, { box: line(w), x: 0, y: 0 }, { box: b, x: center(b, w), y: b.up + 2 }])
  }
  const radical = (a, index) => {
    const lead = index ? Math.max(0, index.w - 2) : 0
    const [up, down] = [a.up + 2, a.down]
    const sign = shapeBox(a.w + 7, up, down, (p, x, y) => {
      dot(p, x, y + down - 4)
      dot(p, x + 1, y + down - 3)
      dot(p, x + 2, y + down - 2)
      dot(p, x + 2, y + down - 1)
      fill(p, x + 3, y - up + 4, 1, up + down - 5)
      fill(p, x + 4, y - up, 1, 4)
      fill(p, x + 4, y - up, a.w + 3, 1)
    })
    return group([{ box: sign, x: lead, y: 0 }, { box: a, x: lead + 6, y: 0 }, ...(index ? [{ box: index, x: 0, y: down - 5 - index.down }] : [])])
  }
  // A big sign with what stands above and below it.
  const signed = (sign, above, below) => {
    const w = Math.max(sign.w, above.w, below.w)
    return group([{ box: sign, x: center(sign, w), y: 0 }, { box: above, x: center(above, w), y: -sign.up - above.down - 1 }, { box: below, x: center(below, w), y: sign.down + below.up + 1 }])
  }
  switch (node.t) {
    case 'frac':
      return fraction(inside('a', node), inside('b', node))
    case 'mixed': {
      const w = inside('w', node)
      const part = fraction(inside('a', node), inside('b', node))
      return group([{ box: w, x: 0, y: 0 }, { box: part, x: w.w + 2, y: 0 }])
    }
    case 'sqrt':
      return radical(inside('a', node))
    case 'root':
      return radical(inside('a', node), inside('n', node, false))
    case 'abs': {
      const a = inside('a', node)
      const bar = shapeBox(1, a.up + 1, a.down + 1, (p, x, y) => fill(p, x, y - a.up - 1, 1, a.up + a.down + 2))
      return group([{ box: bar, x: 0, y: 0 }, { box: a, x: 3, y: 0 }, { box: bar, x: a.w + 5, y: 0 }])
    }
    case 'log': {
      const [name, b, a] = [textBox('log', bold), inside('b', node, false), wrapped(inside('a', node))]
      return group([{ box: name, x: 0, y: 0 }, { box: b, x: name.w + 1, y: 5 }, { box: a, x: name.w + b.w + 3, y: 0 }])
    }
    case 'int': {
      const f = inside('f', node)
      const sign = shapeBox(5, f.up + 2, f.down + 2, (p, x, y) => {
        const [top, bottom] = [y - f.up - 2, y + f.down + 1]
        fill(p, x + 3, top, 1, 1)
        dot(p, x + 4, top + 1)
        fill(p, x + 2, top + 1, 1, bottom - top - 1)
        dot(p, x + 1, bottom)
        dot(p, x, bottom - 1)
      })
      const whole = signed(sign, inside('hi', node, false), inside('lo', node, false))
      const end = textBox('d\uE003', bold)
      return group([{ box: whole, x: 0, y: 0 }, { box: f, x: whole.w + 2, y: 0 }, { box: end, x: whole.w + f.w + 4, y: 0 }])
    }
    case 'sum':
    case 'prod': {
      const f = wrapped(inside('f', node))
      const sign = shapeBox(9, 5, 6, (p, x, y) => {
        if (node.t === 'prod') return fill(p, x, y - 5, 9, 1), fill(p, x + 1, y - 5, 2, 11), fill(p, x + 6, y - 5, 2, 11)
        fill(p, x, y - 5, 9, 1)
        fill(p, x, y + 5, 9, 1)
        for (let i = 0; i < 5; i += 1) fill(p, x + i, y - 5 + i, 2, 1), fill(p, x + i, y + 5 - i, 2, 1)
        return undefined
      })
      const low = inside('lo', node, false)
      const start = textBox('\uE003=', false)
      const whole = signed(sign, inside('hi', node, false), group([{ box: start, x: 0, y: 0 }, { box: low, x: start.w + 1, y: 0 }]))
      return group([{ box: whole, x: 0, y: 0 }, { box: f, x: whole.w + 2, y: 0 }])
    }
    default: {
      // d/dx (f) |x=at
      const [head, f, spot] = [fraction(textBox('d', bold), textBox('d\uE003', bold)), wrapped(inside('f', node)), inside('at', node, false)]
      const start = textBox('\uE003=', false)
      const [up, down] = [Math.max(head.up, f.up), Math.max(head.down, f.down)]
      const bar = shapeBox(1, up, down, (p, x, y) => fill(p, x, y - up, 1, up + down))
      const x = head.w + f.w + 5
      return group([{ box: head, x: 0, y: 0 }, { box: f, x: head.w + 2, y: 0 }, { box: bar, x, y: 0 }, { box: start, x: x + 2, y: down - 4 }, { box: spot, x: x + start.w + 3, y: down - spot.down }])
    }
  }
}

/** Nodes on one line, for the small cells of tables (5⌟3, √(2)). */
export const flat = (row) => row.map((node) => {
  if (typeof node === 'string') return nameOf(node)
  const s = Object.fromEntries(Object.entries(node).filter(([, nodes]) => Array.isArray(nodes)).map(([slot, nodes]) => [slot, flat(nodes)]))
  return { frac: () => `${s.a}⌟${s.b}`, mixed: () => `${s.w}⌟${s.a}⌟${s.b}`, sqrt: () => `√(${s.a})`, pow: () => (s.a === '2' ? '²' : `^${s.a}`), exp: () => `E${s.a}` }[node.t]?.() ?? '…'
}).join('')
