/*
 * The bodies of the scientific calculator (ClassWiz.jsx), own drawings in the
 * measures of the real ones (598 × 1256): the round keys of the CW series and
 * the rectangular ones of the EX and ES PLUS. What a key does: lib/classwiz/keymaps.js.
 */
const [W, H] = [598, 1256]
export const MODELS = {
  de: { name: 'fx-85DE CW', glass: [61, 188, 476, 190], ink: '8 14 14' },
  cw: { name: 'fx-991CW', glass: [61, 188, 476, 190], ink: '8 14 14' },
  ex: { name: 'fx-991EX', glass: [58, 191, 482, 190], ink: '8 14 14' },
  es: { name: 'fx-991ES PLUS', glass: [59, 195, 481, 194], ink: '26 30 104' },
}

/* ---------- print ---------- */

/* Letters a little narrower than the site's font has them, like the print on the keys. */
const Print = ({ x = 0, y = 0, size, narrow = 0.8, children, ...rest }) => (
  <text transform={`translate(${x} ${y}) scale(${narrow} 1)`} fontSize={size} textAnchor="middle" {...rest}>
    {children}
  </text>
)
const Letter = ({ children, ...rest }) => (
  <Print narrow={1} className="cw-letter" {...rest}>
    {children}
  </Print>
)
/* The squares that stand for "something goes here": the one before the cursor filled, the next open. */
const Full = ({ x, y, s }) => <rect x={x} y={y} width={s} height={s} fill="currentColor" />
const Open = ({ x, y, w, h = w }) => <rect x={x} y={y} width={w} height={h} fill="none" stroke="currentColor" strokeWidth={Math.max(1.6, w / 5)} />
const Fraction = ({ x = 0, y = 0, k = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`}>
    <rect x="-10" y="-15" width="20" height="10" fill="currentColor" />
    <rect x="-13" y="-1.5" width="26" height="3" fill="currentColor" />
    <rect x="-9" y="6" width="18" height="8" fill="none" stroke="currentColor" strokeWidth="2.2" />
  </g>
)
const Root = ({ k = 1, x = 0, y = 0, open = false }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`}>
    <path d="M-17 1l4-2 5 12L-1-13H17" fill="none" stroke="currentColor" strokeWidth="2.6" />
    {open ? <Open x={1} y={-6} w={12} /> : <Full x={0} y={-7} s={15} />}
  </g>
)
const Stroke = ({ d }) => (
  <>
    <path d={d} className="cw-cut cw-cut--light" transform="translate(0 1.4)" />
    <path d={d} className="cw-cut" />
  </>
)
const FACES = {
  pow: (
    <>
      <Full x={-13} y={-4} s={19} />
      <Open x={9} y={-15} w={9} />
    </>
  ),
  log: (
    <>
      <Print x={-9} y={8} size={25} narrow={0.72}>log</Print>
      <Full x={5} y={2} s={7} />
      <Open x={15} y={-10} w={7} h={19} />
    </>
  ),
}
const sign = (d) => <path d={d} fill="none" stroke="currentColor" strokeWidth="4.4" />
const SIGNS = {
  mul: sign('M-11-11L11 11M11-11L-11 11'),
  div: (
    <>
      {sign('M-15 0H15')}
      <circle cy="-11" r="3.6" fill="currentColor" />
      <circle cy="11" r="3.6" fill="currentColor" />
    </>
  ),
  add: sign('M-15 0H15M0-15V15'),
  sub: sign('M-15 0H15'),
}
const degrees = (
  <g fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="-14" cy="-8" r="3.4" />
    <path d="M-1-12Q0-8-3-4M10-12Q11-8 8-4M16-12Q17-8 14-4" strokeWidth="3" />
  </g>
)

/* ---------- the CW series ---------- */

const inverse = (name) => (
  <text className="cw-second__text" x="-4">
    {name}
    <tspan dy="-7" fontSize="13">−1</tspan>
  </text>
)
const second = (text) => (
  <text className="cw-second__text" textAnchor="middle" transform="scale(0.85 1)">
    {text}
  </text>
)
const slanted = (text) => (
  <text className="cw-letter" fontSize="23" textAnchor="middle">
    {text}
  </text>
)
const word = (text, size = 25, narrow = 0.76) => <Print y={size * 0.36} size={size} narrow={narrow}>{text}</Print>
const digit = (text) => <Print y={15} size={44} narrow={0.92} className="cw-digit">{text}</Print>

/* key: [x, y, radius, kind, face, second function above it, name printed above it] */
const ROUND = {
  on: [80, 487, 24, 'dark', <rect key="on" x="-5" y="-23" width="10" height="15" rx="2" className="cw-notch" />, null, 'ON'],
  home: [167, 492, 28, 'dark', <Stroke key="home" d="M0-14L14-2V13H-14V-2ZM-14-2H-9M14-2H9" />, null, 'HOME'],
  settings: [79, 570, 28, 'dark', <Stroke key="settings" d="M-15-9H15M-15 0H15M-15 9H15M7-13V-5M-7-4V4M4 5V13" />, null, 'SETTINGS'],
  back: [167, 570, 28, 'dark', <Stroke key="back" d="M-6-13L-13-6L-6 1M-13-6H6A8.5 8.5 0 0 1 6 11H-9" />],
  up: [343, 492, 28, 'dark', <Stroke key="up" d="M-10 7L0-10L10 7" />],
  left: [255, 570, 28, 'dark', <Stroke key="left" d="M8-10L-9 0L8 10" />],
  ok: [343, 570, 28, 'dark', <g key="ok"><Print y={12.4} size={33} narrow={0.72} className="cw-engraved cw-engraved--light">OK</Print><Print y={11} size={33} narrow={0.72} className="cw-engraved">OK</Print></g>],
  right: [431, 570, 28, 'dark', <Stroke key="right" d="M-8-10L9 0L-8 10" />],
  down: [343, 648, 28, 'dark', <Stroke key="down" d="M-10-7L0 10L10-7" />],
  shift: [79, 662, 28, 'shift', <path key="shift" d="M0-17L13-2H6V16H-6V-2H-13Z" className="cw-shift" />, null, 'SHIFT'],
  variable: [167, 662, 28, 'key', <g key="variable"><rect x="-3" y="-13" width="22" height="26" fill="none" stroke="currentColor" strokeWidth="2.4" /><path d="M-21-6H-8M-12-10l4 4-4 4M-8 6H-21M-17 2l-4 4 4 4" fill="none" stroke="currentColor" strokeWidth="2.2" /><Letter x={8} y={7} size={25}>x</Letter></g>, null, 'VARIABLE'],
  function: [255, 662, 28, 'key', <g key="function"><Print x={-11} y={10} size={32}>f</Print><Print x={-3} y={8} size={22}>(</Print><Letter x={6} y={8} size={22}>x</Letter><Print x={16} y={8} size={22}>)</Print></g>, null, 'FUNCTION'],
  catalog: [431, 662, 28, 'key', <path key="catalog" d="M0-7C-4-11-10-12-16-11V8C-10 7-4 8 0 12C4 8 10 7 16 8V-11C10-12 4-11 0-7V12" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" />, null, 'CATALOG'],
  tools: [519, 662, 28, 'key', <g key="tools" fill="none" stroke="currentColor" strokeWidth="2.8"><circle cx="-14" r="4.6" /><circle r="4.6" /><circle cx="14" r="4.6" /></g>, null, 'TOOLS'],
  x: [79, 740, 28, 'key', <Letter key="x" y={10} size={38}>x</Letter>, second('QR')],
  frac: [167, 740, 28, 'key', <Fraction key="frac" />, <g key="s"><Full x={-20} y={-10} s={10} /><Fraction x={2} y={-5} k={0.62} /></g>],
  sqrt: [255, 740, 28, 'key', <Root key="sqrt" />, <g key="s"><Full x={-14} y={-16} s={8} /><Root x={2} y={-5} k={0.62} open /></g>],
  pow: [343, 740, 28, 'key', FACES.pow, <g key="s"><Full x={-18} y={-9} s={10} /><text className="cw-second__text" x="-7" y="-7" fontSize="13">−1</text></g>],
  sq: [431, 740, 28, 'key', <g key="sq"><Full x={-13} y={-4} s={19} /><Print x={13} y={-1} size={21}>2</Print></g>, second('log')],
  log: [519, 740, 28, 'key', FACES.log, second('ln')],
  ans: [79, 817, 28, 'key', word('Ans')],
  sin: [167, 817, 28, 'key', word('sin'), inverse('sin')],
  cos: [255, 817, 28, 'key', word('cos'), inverse('cos')],
  tan: [343, 817, 28, 'key', word('tan'), inverse('tan')],
  '(': [431, 817, 28, 'key', word('(', 30, 0.8), second('=')],
  ')': [519, 817, 28, 'key', word(')', 30, 0.8), second(',')],
}
const DEL = (
  <>
    <path d="M-24 0L-13-15H20V15H-13Z" fill="currentColor" />
    <path d="M-6-8L9 8M9-8L-6 8" className="cw-cross" />
  </>
)
;[
  ['7', digit('7'), slanted('π')], ['8', digit('8'), slanted('e')], ['9', digit('9'), slanted('i')], ['del', DEL, second('INS')], ['ac', word('AC', 39, 0.78), second('OFF')],
  ['4', digit('4'), second('A')], ['5', digit('5'), second('B')], ['6', digit('6'), second('C')], ['mul', SIGNS.mul], ['div', SIGNS.div],
  ['1', digit('1'), second('D')], ['2', digit('2'), second('E')], ['3', digit('3'), second('F')], ['add', SIGNS.add, degrees], ['sub', SIGNS.sub, second('(−)')],
  ['0', digit('0'), slanted('x')], ['.', <circle key="dot" cy="12" r="3.8" fill="currentColor" />, slanted('y')],
  ['exp', <g key="exp"><Print x={-6} y={14} size={33} narrow={0.8}>×10</Print><Full x={17} y={-19} s={9} /></g>, slanted('z')],
  ['format', <g key="format"><Print y={8} size={23} narrow={0.68}>FORMAT</Print><path d="M-18-13Q0-32 17-15M18 14Q0 32-17 16M18-23V-14H9M-18 24V15H-9" fill="none" stroke="currentColor" strokeWidth="2" /></g>],
  ['exe', word('EXE', 34, 0.74), second('≈')],
].forEach(([key, ...faces], i) => {
  ROUND[key] = [[84, 192, 300, 407, 515][i % 5], [903, 993, 1083, 1173][Math.floor(i / 5)], 36, 'key', ...faces]
})
/* The German one: π and Ans change places, a comma for decimals. */
const relabel = (key, face, above) => [...ROUND[key].slice(0, 4), face, above]
const ROUND_DE = {
  ...ROUND,
  ans: relabel('ans', <Letter key="pi" y={9} size={36}>π</Letter>, second('Ans')),
  7: relabel('7', digit('7')),
  ')': relabel(')', word(')', 30, 0.8), second(';')),
  '.': relabel('.', <Print key="comma" y={13} size={46}>,</Print>, slanted('y')),
}

const Solar = ({ x, y, w, h }) => (
  <>
    <rect x={x} y={y} width={w} height={h} rx="17" fill="#0c0908" stroke="#56504d" strokeWidth="1.4" />
    <rect x={x + 3} y={y + 3} width={w - 6} height={h - 6} rx="15" fill="url(#cw-solar)" />
    <path d={[1, 2, 3].map((i) => `M${x + (w * i) / 4} ${y + 3}V${y + h - 3}`).join('')} stroke="#1c100e" strokeWidth="1.6" opacity="0.7" />
  </>
)
const Name = ({ x, y, model }) => (
  <>
    <Print x={x} y={y} size={33} narrow={0.92} textAnchor="start" className="cw-brand">HomeSite</Print>
    <Print x={x + 2} y={y + 32} size={20} narrow={0.92} textAnchor="start" className="cw-brand">{MODELS[model].name}</Print>
  </>
)

function RoundCase({ model }) {
  return (
    <>
      <rect width={W} height={H} rx="64" fill="#1b1b1c" />
      {model === 'cw' ? <rect width={W} height={H} rx="64" filter="url(#cw-grain)" opacity="0.5" /> : <rect x="1" y="1" width={W - 2} height={H - 2} rx="63" fill="none" stroke="#fff" strokeOpacity="0.14" strokeWidth="2" />}
      <rect x="15" y="12" width="568" height="1230" rx="54" fill="#050505" />
      <rect x="21" y="18" width="556" height="1216" rx="49" fill={`url(#cw-front-${model})`} />
      <rect x="21" y="18" width="556" height="1216" rx="49" fill="url(#cw-side)" />
      <path d="M26 66Q28 21 72 20H526Q570 21 572 66" fill="none" stroke="#fff" strokeOpacity="0.16" strokeWidth="1.6" />
      <Name x={65} y={103} model={model} />
      <Solar x={267} y={37} w={266} h={117} />
      <rect x="45" y="177" width="508" height="245" rx="22" fill="#141516" stroke="#000" strokeWidth="2" />
      <path d="M46 400V199Q46 178 67 178H531Q552 178 552 199" fill="none" stroke="#000" strokeOpacity="0.8" strokeWidth="3" />
      <path d="M552 205V400Q552 421 531 421H67Q46 421 46 400" fill="none" stroke="#fff" strokeOpacity="0.13" strokeWidth="1.6" />
      <path d="M307 456Q299 456 299 470V514Q299 530 283 530H255A40 40 0 0 0 255 610H283Q299 610 299 626V648A44 44 0 0 0 387 648V626Q387 610 403 610H431A40 40 0 0 0 431 530H403Q387 530 387 514V470Q387 456 379 456Z" fill="#060608" />
      <Print x={466} y={407} size={23} narrow={0.9} className="cw-brand cw-brand--thin">SCIENTIFIC</Print>
    </>
  )
}
function RoundKeys({ model, Key }) {
  return (
    <>
      {Object.entries(model === 'de' ? ROUND_DE : ROUND).map(([key, [x, y, r, kind, face, above, printed]]) => (
        <g key={key} transform={`translate(${x} ${y})`}>
          {printed && (
            <Print y={-r - (key === 'on' ? 8 : 9)} size={18} narrow={0.78} className={`cw-name${key === 'shift' ? ' cw-name--second' : ''}`}>
              {printed}
            </Print>
          )}
          {above && (
            <g className="cw-second">
              <g transform={r > 30 ? 'translate(-40 -35)' : `translate(${['x', 'ans', '(', ')', 'sq', 'log'].includes(key) ? -36 : -34} -30)`}>{above}</g>
              <path d={r > 30 ? 'M-38-32V-20H-32' : 'M-33-25V-13H-26'} fill="none" stroke="currentColor" strokeWidth="1.8" />
            </g>
          )}
          <Key id={key} kind={kind}>
            <circle r={r + 2.5} fill="#000" />
            <circle r={r} fill={`url(#cw-${kind === 'dark' ? 'dark' : `${kind}-${model}`})`} />
            <circle r={r - 0.9} fill="none" stroke="url(#cw-edge)" strokeWidth="1.8" />
            <g className="cw-key__face">{face}</g>
          </Key>
        </g>
      ))}
      <rect x="489" y="462" width="60" height="138" rx="30" fill="#000" />
      <rect x="491.5" y="464.5" width="55" height="133" rx="27.5" fill="url(#cw-dark)" stroke="url(#cw-edge)" strokeWidth="1.8" />
      {[['pageup', 497, 'M-12-1L0-14L12-1M-12 12L0-1L12 12'], ['pagedown', 565, 'M-12-12L0 1L12-12M-12 1L0 14L12 1']].map(([key, y, d]) => (
        <g key={key} transform={`translate(519 ${y})`}>
          <Key id={key} kind="dark">
            <rect x="-27" y="-32" width="54" height="65" fill="transparent" />
            <g className="cw-key__face">
              <Stroke d={d} />
            </g>
          </Key>
        </g>
      ))}
    </>
  )
}

/* ---------- EX and ES PLUS ---------- */

/* Print above a key: text, or a drawing { w, el } from 0 to w; [text, what's raised after it]. */
const Above = ({ children, x, anchor, tone, size = 17 }) => {
  const at = { start: 0, middle: -0.5, end: -1 }[anchor]
  if (children.el) return <g transform={`translate(${x + at * children.w} 0)`} className={`cw-tone--${tone}`}>{children.el}</g>
  const [text, raised] = [children].flat()
  return (
    <text x={x} textAnchor={anchor} fontSize={size} className={`cw-above cw-tone--${tone}${/^[xyi]$/.test(text) ? ' cw-letter' : ''}`}>
      {text}
      {raised && <tspan dy="-6" fontSize="11">{raised}</tspan>}
    </text>
  )
}
const SMALL = {
  mixed: { w: 24, el: <><Full x={0} y={-10} s={8} /><Fraction x={17} y={-6} k={0.52} /></> },
  cbrt: { w: 24, el: <><text className="cw-above" y="-7" fontSize="11">3</text><Root x={14} y={-5} k={0.56} open /></> },
  root: { w: 26, el: <><Full x={0} y={-15} s={6} /><Root x={16} y={-5} k={0.56} open /></> },
  diff: { w: 30, el: <><text className="cw-above" y="-8" fontSize="11">d</text><path d="M0-6H13" stroke="currentColor" strokeWidth="1.4" /><text className="cw-above" y="4" fontSize="11">dx</text><Full x={18} y={-10} s={9} /></> },
  sum: { w: 26, el: <><text className="cw-above" fontSize="21">Σ</text><Full x={16} y={-10} s={9} /></> },
  prod: { w: 26, el: <><text className="cw-above" fontSize="21">Π</text><Full x={16} y={-10} s={9} /></> },
  mixedform: { w: 46, el: <><text className="cw-above" fontSize="13" textLength="46" lengthAdjust="spacingAndGlyphs">a<tspan dy="-5" fontSize="10">b</tspan><tspan dy="5">/c⇔d/c</tspan></text></> },
}
const BIG = {
  int: <><path d="M-10 12Q-15 13-13 5L-8-8Q-6-15-2-12" fill="none" stroke="currentColor" strokeWidth="2.6" /><Open x={-1} y={-14} w={7} /><Open x={-7} y={6} w={7} /><Full x={8} y={-4} s={11} /></>,
  sq: <Letter x={-2} y={8} size={27}>x<tspan dy="-9" fontSize="16">2</tspan></Letter>,
  pow: <><Letter x={-5} y={8} size={27}>x</Letter><Full x={5} y={-11} s={9} /></>,
  inverse: <Letter y={8} size={27}>x<tspan dy="-9" fontSize="15">−1</tspan></Letter>,
  x: <Letter y={8} size={30}>x</Letter>,
  frac: <Fraction k={0.95} />,
  sqrt: <Root k={0.9} />,
  log: FACES.log,
  dms: <g transform="translate(0 8)">{degrees}</g>,
  neg: word('(−)', 24, 0.9),
}
const T = (text, size = 22) => word(text, size, 0.86)
/* A row: [y, y of the print above, w, h, keys]; a key: [id, x, face, SHIFT, ALPHA, Base-N]. */
const RECT = {
  ex: {
    pad: 'ring',
    round: [['shift', 74, 'SHIFT'], ['alpha', 154, 'ALPHA'], ['menu', 442, 'MENU'], ['on', 522, 'ON']],
    roundAt: [497, 456, 25],
    middle: [299, 530],
    rows: [
      [598, 566, 73, 41, [['optn', 77, T('OPTN'), 'QR'], ['calc', 166, T('CALC'), 'SOLVE', '='], ['int', 432, BIG.int, SMALL.diff], ['x', 520, BIG.x, SMALL.sum, SMALL.prod]]],
      [668, 637, 73, 41, [['frac', 77, BIG.frac, SMALL.mixed, '÷R'], ['sqrt', 166, BIG.sqrt, SMALL.cbrt], ['sq', 255, BIG.sq, ['x', '3'], null, 'DEC'], ['pow', 343, BIG.pow, SMALL.root, null, 'HEX'], ['log', 432, BIG.log, ['10', '■'], null, 'BIN'], ['ln', 520, T('ln', 24), ['e', '■'], null, 'OCT']]],
      [739, 708, 73, 41, [['neg', 77, BIG.neg, 'log', 'A'], ['dms', 166, BIG.dms, 'FACT', 'B'], ['inverse', 255, BIG.inverse, 'x!', 'C'], ['sin', 343, T('sin', 24), ['sin', '−1'], 'D'], ['cos', 432, T('cos', 24), ['cos', '−1'], 'E'], ['tan', 520, T('tan', 24), ['tan', '−1'], 'F']]],
      [810, 779, 73, 41, [['sto', 77, T('STO'), 'RECALL'], ['eng', 166, T('ENG'), '←', 'i'], ['(', 255, T('(', 26), 'Abs', 'x'], [')', 343, T(')', 26), ',', 'y'], ['sd', 432, T('S⇔D'), SMALL.mixedform, 'z'], ['mplus', 520, T('M+', 24), 'M−', 'M']]],
    ],
    numbers: { ys: [896, 983, 1069, 1155], above: 41, xs: [84, 190, 297, 404, 511], w: 90, h: 62, seconds: { 1: [], 2: [], 3: [], 4: [], 5: [], 9: ['RESET'], ans: ['%', 'PreAns'] }, exe: '=' },
  },
  es: {
    pad: 'lobes',
    round: [['shift', 85, 'SHIFT'], ['alpha', 165, 'ALPHA'], ['menu', 433, 'MODE'], ['on', 513, 'ON']],
    roundAt: [489, 448, 25],
    middle: [299, 529],
    rows: [
      [591, 560, 68, 38, [['calc', 87, T('CALC'), 'SOLVE', '='], ['int', 172, BIG.int, SMALL.diff], ['inverse', 426, BIG.inverse, 'x!'], ['log', 511, BIG.log, SMALL.sum]]],
      [663, 633, 68, 38, [['frac', 87, BIG.frac, SMALL.mixed, '÷R'], ['sqrt', 172, BIG.sqrt, SMALL.cbrt], ['sq', 257, BIG.sq, ['x', '3'], null, 'DEC'], ['pow', 342, BIG.pow, SMALL.root, null, 'HEX'], ['log10', 426, T('log', 24), ['10', '■'], null, 'BIN'], ['ln', 511, T('ln', 24), ['e', '■'], null, 'OCT']]],
      [735, 705, 68, 38, [['neg', 87, BIG.neg, '∠', 'A'], ['dms', 172, BIG.dms, '←', 'B'], ['hyp', 257, T('hyp', 24), 'Abs', 'C'], ['sin', 342, T('sin', 24), ['sin', '−1'], 'D'], ['cos', 426, T('cos', 24), ['cos', '−1'], 'E'], ['tan', 511, T('tan', 24), ['tan', '−1'], 'F']]],
      [808, 777, 68, 38, [['rcl', 87, T('RCL'), 'STO'], ['eng', 172, T('ENG'), '←', 'i'], ['(', 257, T('(', 26), '%'], [')', 342, T(')', 26), ',', 'x'], ['sd', 426, T('S⇔D', 20), SMALL.mixedform, 'y'], ['mplus', 511, T('M+', 24), 'M−', 'M']]],
    ],
    numbers: { ys: [901, 988, 1076, 1163], above: 38, xs: [95, 197, 300, 402, 504], w: 83, h: 58, seconds: { 1: ['STAT'], 2: ['CMPLX'], 3: ['BASE'], 4: ['MATRIX'], 5: ['VECTOR'], 9: ['CLR'], ans: ['DRG', 'PreAns'] }, exe: '=' },
  },
}
const NUMBERS = [
  ['7', digit('7'), 'CONST'], ['8', digit('8'), 'CONV'], ['9', digit('9')], ['del', word('DEL', 32, 0.8), 'INS', 'UNDO'], ['ac', word('AC', 34, 0.8), 'OFF'],
  ['4', digit('4')], ['5', digit('5')], ['6', digit('6')], ['mul', SIGNS.mul, 'nPr', 'GCD'], ['div', SIGNS.div, 'nCr', 'LCM'],
  ['1', digit('1')], ['2', digit('2')], ['3', digit('3')], ['add', SIGNS.add, 'Pol', 'Int'], ['sub', SIGNS.sub, 'Rec', 'Intg'],
  ['0', digit('0'), 'Rnd'], ['.', <circle key="dot" r="4.6" fill="currentColor" />, 'Ran#', 'RanInt'],
  ['exp', <g key="exp"><Print x={-6} y={12} size={33} narrow={0.8}>×10</Print><Letter x={27} y={-4} size={24}>x</Letter></g>, 'π', 'e'],
  ['ans', word('Ans', 31, 0.8)], ['exe', sign('M-14-6H14M-14 6H14'), '≈'],
]

function RectCase({ model }) {
  const ex = model === 'ex'
  const [x, y] = MODELS[model].glass
  return (
    <>
      {ex && <rect width={W} height={H} rx="66" fill="url(#cw-rim)" />}
      <path d={ex ? 'M7 66Q7 7 66 7H532Q591 7 591 66V1130Q588 1198 530 1204Q299 1226 68 1204Q10 1198 7 1130Z' : `M0 58Q0 0 58 0H540Q598 0 598 58V1190Q598 1256 532 1256H66Q0 1256 0 1190Z`} fill={`url(#cw-front-${model})`} />
      {ex ? <path d="M7 66Q7 7 66 7H532Q591 7 591 66V1130Q588 1198 530 1204Q299 1226 68 1204Q10 1198 7 1130Z" fill="url(#cw-weave)" /> : <rect x="1" y="1" width="596" height="1254" rx="60" fill="none" stroke="#6b6e7c" strokeOpacity="0.55" strokeWidth="2" />}
      <Name x={70} y={ex ? 84 : 78} model={model} />
      <Solar x={259} y={ex ? 41 : 40} w={272} h={ex ? 118 : 106} />
      <rect x={x - 21} y={y - 17} width="524" height={ex ? 228 : 222} rx={ex ? 26 : 12} fill="#0b0b0d" stroke="#3b3c42" strokeWidth="1.6" />
      {!ex && <path d="M50 184V388M548 184V388" stroke="#a9adb8" strokeWidth="2.4" />}
    </>
  )
}
/* The four ways of the pad: turned copies of "up". */
const WAYS = [['up', 0], ['right', 90], ['down', 180], ['left', 270]]
function RectKeys({ model, Key }) {
  const { pad, round, roundAt: [ry, ly, r], middle: [px, py], rows, numbers } = RECT[model]
  const small = (id, x, y, above, w, h, face, [s, a, b], kind) => {
    const more = a ?? b
    // two long names over one key: smaller, so that they stay apart
    const size = typeof s === 'string' && typeof more === 'string' && s.length + more.length > 8 ? 13.5 : 17
    return (
      <g key={id}>
        <g transform={`translate(0 ${above})`}>
          {s && <Above x={more ? x - w / 2 : x} anchor={more ? 'start' : 'middle'} tone="shift" size={size}>{s}</Above>}
          {more && <Above x={x + w / 2} anchor="end" tone={a ? 'alpha' : 'base'} size={size}>{more}</Above>}
        </g>
        <g transform={`translate(${x} ${y})`}>
          <Key id={id} kind={kind}>
            <rect x={-w / 2 - 2} y={-h / 2 - 1} width={w + 4} height={h + 6} rx="12" fill="#000" fillOpacity="0.75" />
            <rect x={-w / 2} y={-h / 2} width={w} height={h} rx="10" fill={`url(#cw-${kind}-${model})`} />
            <rect x={-w / 2 + 0.9} y={-h / 2 + 0.9} width={w - 1.8} height={h - 1.8} rx="9.2" fill="none" stroke="url(#cw-edge)" strokeWidth="1.8" />
            <g className="cw-key__face">{face}</g>
          </Key>
        </g>
      </g>
    )
  }
  return (
    <>
      {round.map(([key, x, name]) => (
        <g key={key}>
          <Print x={key === 'menu' ? x - 26 : x} y={ly} size={18} narrow={0.86} className={`cw-name cw-tone--${key}`}>{name}</Print>
          {key === 'menu' && <Print x={x + 27} y={ly} size={18} narrow={0.86} className="cw-name cw-tone--shift">SETUP</Print>}
          <g transform={`translate(${x} ${ry})`}>
            <Key id={key} kind="metal">
              <circle r={r + 3} fill="#000" />
              <circle r={r} fill="url(#cw-metal)" />
              <circle r={r - 1} fill="none" stroke="url(#cw-edge)" strokeWidth="2" />
            </Key>
          </g>
        </g>
      ))}
      <g transform={`translate(${px} ${py})`}>
        {pad === 'ring' ? <ellipse rx="101" ry="74" fill="#050506" /> : <ellipse rx="86" ry="72" fill="#0a0a0d" />}
        {WAYS.map(([id, turn]) => {
          const flat = turn % 180 === 0
          const [dx, dy] = [Math.sin((turn * Math.PI) / 180), -Math.cos((turn * Math.PI) / 180)]
          return (
            <Key key={id} id={id} kind="metal">
              {pad === 'ring' ? (
                <path d={flat ? `M${-62} ${dy * 52}A97 70 0 0 ${dy < 0 ? 1 : 0} 62 ${dy * 52}L29 ${dy * 25}A46 33 0 0 ${dy < 0 ? 0 : 1} -29 ${dy * 25}Z` : `M${dx * 72} -45A97 70 0 0 ${dx > 0 ? 1 : 0} ${dx * 72} 45L${dx * 37} 19A46 33 0 0 ${dx > 0 ? 0 : 1} ${dx * 37} -19Z`} fill={`url(#cw-metal)`} stroke="#000" strokeWidth="1.5" />
              ) : (
                <rect x={dx * 61 - (flat ? 23 : 30)} y={dy * 43 - (flat ? 28 : 21)} width={flat ? 46 : 60} height={flat ? 56 : 42} rx="17" fill="url(#cw-metal)" stroke="#000" strokeWidth="1.5" />
              )}
              <path d="M-7 5L0-5L7 5Z" transform={`translate(${dx * (pad === 'ring' ? 72 : 63)} ${dy * (pad === 'ring' ? 50 : 46)}) rotate(${turn})`} fill="#1b1c20" fillOpacity="0.72" />
            </Key>
          )
        })}
      </g>
      {rows.map(([y, above, w, h, keys]) => keys.map(([id, x, face, ...prints]) => small(id, x, y, above, w, h, face, prints, 'fn')))}
      {NUMBERS.map(([id, face, ...prints], i) => {
        const y = numbers.ys[Math.floor(i / 5)]
        return small(id, numbers.xs[i % 5], y, y - numbers.above + (model === 'ex' ? 2 : 4), numbers.w, numbers.h, face, numbers.seconds[id] ?? prints, ['del', 'ac'].includes(id) ? 'clear' : 'key')
      })}
    </>
  )
}

/* ---------- colours ---------- */

const GRADIENTS = {
  'front-cw': ['#434648', '#303234 12%', '#1f2021 36%', '#0f0e10 55%', '#0c0a0c'],
  'front-de': ['#37383b', '#2a2a2d 14%', '#232326 45%', '#1b1b1e'],
  'front-ex': ['#39393c', '#2b2b2e 20%', '#242427'],
  'front-es': ['#3b3d4a', '#2a2b35 14%', '#23242d 60%', '#1e1f27'],
  dark: ['#4a4b4d', '#39393b 50%', '#2c2c2e'],
  'key-cw': ['#5f686e', '#4e565b 50%', '#424a4f'],
  'key-de': ['#f7f7f5', '#e8e8e5 55%', '#d2d2cf'],
  'shift-cw': ['#dcc45c', '#b79a2f 50%', '#8d7418'],
  'shift-de': ['#3f63d2', '#2447b4 45%', '#183590'],
  'fn-ex': ['#3a3a3e', '#232327 40%', '#18181b'],
  'key-ex': ['#fafbfc', '#e6e8ec 60%', '#c9ccd2'],
  'clear-ex': ['#2f6fc9', '#1a4fa3 50%', '#123c82'],
  'fn-es': ['#33343b', '#131318 30%', '#08080b'],
  'key-es': ['#8a8e98', '#686c76 45%', '#50535c'],
  'clear-es': ['#8bcc45', '#63a82b 50%', '#4a861d'],
  rim: ['#f3f4f5', '#c9ccd0 45%', '#e7e8ea 90%', '#a9acb1'],
}
const DEFS = (
  <defs>
    {Object.entries(GRADIENTS).map(([id, stops]) => (
      <linearGradient key={id} id={`cw-${id}`} x2={/key|shift|dark/.test(id) ? 0.25 : 0} y2="1">
        {stops.map((stop, i) => {
          const [color, at] = stop.split(' ')
          return <stop key={stop} offset={at ?? (i ? '100%' : '0%')} stopColor={color} />
        })}
      </linearGradient>
    ))}
    <linearGradient id="cw-metal" x2="1" y2="1">
      <stop offset="0" stopColor="#f0f1f3" />
      <stop offset="0.28" stopColor="#84878d" />
      <stop offset="0.5" stopColor="#d5d7db" />
      <stop offset="0.74" stopColor="#6d7076" />
      <stop offset="1" stopColor="#b8bbc1" />
    </linearGradient>
    <linearGradient id="cw-side">
      <stop offset="0" stopColor="#000" stopOpacity="0.6" />
      <stop offset="0.05" stopColor="#000" stopOpacity="0" />
      <stop offset="0.95" stopColor="#000" stopOpacity="0" />
      <stop offset="1" stopColor="#000" stopOpacity="0.6" />
    </linearGradient>
    <linearGradient id="cw-solar" x2="1" y2="1">
      <stop offset="0" stopColor="#3b2722" />
      <stop offset="0.5" stopColor="#32211d" />
      <stop offset="1" stopColor="#2a1a17" />
    </linearGradient>
    <linearGradient id="cw-edge" x2="0" y2="1">
      <stop offset="0" stopColor="#fff" stopOpacity="0.42" />
      <stop offset="0.45" stopColor="#fff" stopOpacity="0.05" />
      <stop offset="1" stopColor="#000" stopOpacity="0.5" />
    </linearGradient>
    <pattern id="cw-weave" width="26" height="14" patternUnits="userSpaceOnUse">
      <path d="M0 4Q6-1 13 4T26 4M-13 11Q-6 6 0 11T13 11T26 11T39 11" fill="none" stroke="#fff" strokeOpacity="0.045" strokeWidth="2.4" />
    </pattern>
    <filter id="cw-grain">
      <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="4" />
      <feColorMatrix values="0 0 0 0 0.35  0 0 0 0 0.35  0 0 0 0 0.36  0 0 0 1.6 -0.75" />
      <feComposite in2="SourceGraphic" operator="in" />
    </filter>
  </defs>
)

/** The case with its keys; `Key` wraps each key ({ id, kind, children }). */
export default function ClassWizBody({ model, Key }) {
  const rect = model === 'ex' || model === 'es'
  const [Case, Keys] = rect ? [RectCase, RectKeys] : [RoundCase, RoundKeys]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`cw-svg cw-svg--${model}`}>
      {DEFS}
      <Case model={model} />
      <Keys model={model} Key={Key} />
    </svg>
  )
}
/** Where the display is, in % of the body. */
export const glassOf = (model) => {
  const [x, y, w, h] = MODELS[model].glass
  return { left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, width: `${(w / W) * 100}%`, height: `${(h / H) * 100}%` }
}
