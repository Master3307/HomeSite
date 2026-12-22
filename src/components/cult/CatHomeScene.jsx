import { useId } from 'react'

/*
 * The lobby cat's home on the dash, drawn like the things in the game: seen
 * a little from above and from the side, never quite even, a thick brown
 * line, one darker tone below and a few light strokes. All of it is behind
 * the cat, which sits in the middle (LobbyCat.css .cat-home--cozy). The
 * fabric's colour is --home-fabric.
 */

const PATTERNS = {
  stripes: (
    <>
      <path className="print" d="M0 0H9V26H0Z" />
      <path className="print print--soft" d="M14 0H16V26H14Z" />
    </>
  ),
  check: (
    <>
      <path className="print print--soft" d="M0 0H12V26H0Z" />
      <path className="print print--soft" d="M0 0H26V12H0Z" />
    </>
  ),
  paws: (
    <g className="print">
      <path d="M8 16C5 16 4 13 6 11.5C7.5 10 10.5 10 12 11.5C14 13 13 16 10 16Z" />
      <ellipse cx="4" cy="9.5" rx="1.6" ry="2.1" />
      <ellipse cx="7.5" cy="7" rx="1.6" ry="2.2" />
      <ellipse cx="11.5" cy="7.2" rx="1.6" ry="2.2" />
      <ellipse cx="14.6" cy="10" rx="1.5" ry="2" />
    </g>
  ),
}

/* A piece of fabric: its colour, and the print lying on it in the same tilted view. */
function Fabric({ d, pattern }) {
  const id = useId()
  return (
    <>
      <path className="fabric" d={d} />
      {PATTERNS[pattern] && (
        <>
          <pattern id={id} width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="translate(6 4) skewX(-24) scale(1 0.72)">
            {PATTERNS[pattern]}
          </pattern>
          <path className="flat" d={d} fill={`url(#${id})`} />
        </>
      )}
    </>
  )
}

function Cushion({ pattern }) {
  const shape = 'M19 137C12 126 31 106 40 97C41 88 52 88 62 92C104 97 156 91 194 88C207 81 224 84 222 97C219 112 229 125 222 143C222 157 210 163 197 159C150 166 92 164 47 162C32 168 14 160 15 148C14 143 16 140 19 137Z'
  return (
    <>
      <Fabric d={shape} pattern={pattern} />
      <path className="shade" d="M19 137C38 151 66 147 118 148C168 149 206 149 224 131C226 135 224 139 222 143C222 157 210 163 197 159C150 166 92 164 47 162C32 168 14 160 15 148C14 143 16 140 19 137Z" />
      {/* Sat down in the middle for years. */}
      <path className="shade" d="M60 121C82 106 164 102 190 113C182 128 92 133 60 121Z" />
      <path className="crease" d="M46 101C50 105 54 107 60 108M212 96C207 99 203 100 198 101M34 142C42 145 50 146 57 146" />
      <path className="shine" d="M33 120C36 114 40 109 44 106M28 128L29 126" />
      <path className="line" d={shape} />
    </>
  )
}

/* The turns of the rope: slanted strokes around the rim, not all the same. */
const TURNS = Array.from({ length: 38 }, (_, index) => {
  const turn = (index / 38) * Math.PI * 2 + Math.sin(index * 2.3) * 0.025
  const at = (angle, rx, ry, y) => `${(120 + Math.cos(angle) * rx).toFixed(1)} ${(y + Math.sin(angle) * ry).toFixed(1)}`
  return `M${at(turn, 95, 32, 114)}L${at(turn + 0.1, 104, 43, 116)}`
}).join('')

function Basket({ pattern }) {
  return (
    <>
      <path className="rope rope--low" d="M17 124C14 147 27 164 58 164C98 167 148 166 186 163C214 162 227 146 224 121Z" />
      <path className="rope-turns" d="M22 143C44 159 82 162 120 161S200 159 220 140M34 147L31 156M58 155L56 163M84 159L83 165M112 161V165M140 160L142 165M168 157L171 163M194 151L199 159" />
      <path className="rope" d="M15 117C13 88 62 72 119 72C181 70 226 86 225 115C226 143 180 159 121 159C60 160 16 146 15 117Z" />
      <path className="rope-turns" d={TURNS} />
      <path className="inside" d="M26 115C27 92 70 83 120 82C173 81 214 91 214 113C214 134 172 146 121 146C68 147 26 137 26 115Z" />
      <Fabric pattern={pattern} d="M31 119C34 103 74 95 121 94C170 93 209 101 210 116C208 134 170 145 121 145C70 146 32 137 31 119Z" />
      <path className="shade" d="M33 124C50 135 84 138 122 138S196 134 209 120C206 135 170 145 121 145C74 146 38 139 33 124Z" />
      <path className="crease" d="M46 113C54 108 62 105 70 104M196 109C189 106 183 105 177 104" />
      <path className="line" d="M31 119C34 103 74 95 121 94C170 93 209 101 210 116" />
      <path className="line" d="M26 115C27 92 70 83 120 82C173 81 214 91 214 113C214 134 172 146 121 146C68 147 26 137 26 115Z" />
      <path className="line" d="M17 124C14 147 27 164 58 164C98 167 148 166 186 163C214 162 227 146 224 121M15 117C13 88 62 72 119 72C181 70 226 86 225 115C226 143 180 159 121 159C60 160 16 146 15 117Z" />
    </>
  )
}

function Box({ pattern }) {
  return (
    <>
      {/* The flaps behind and on the left, one corner chewed off. */}
      <path className="card card--back line-around" d="M57 94L67 66L206 69L211 74L219 73L228 99Z" />
      <path className="print-ink" d="M184 90V79M180 83L184 78L188 83M195 91V80M191 84L195 79L199 84" />
      <path className="card line-around" d="M57 93L20 143L-8 135L30 86Z" />
      <path className="card card--in line-around" d="M57 93L227 98L187 147L20 143Z" />
      <Fabric pattern={pattern} d="M32 134C40 120 52 108 64 103C92 99 108 106 134 102C162 99 190 100 212 106C206 118 196 132 186 141C160 147 142 139 116 143C88 147 56 146 32 142Z" />
      <path className="crease" d="M70 112C80 109 88 111 96 115M176 109C184 109 190 112 196 117M52 132C62 129 70 131 76 136" />
      <path className="line" d="M32 137C40 120 52 108 64 103C92 99 108 106 134 102C162 99 190 100 212 106" />
      <path className="card card--side line-around" d="M187 147L227 98L223 119L185 164Z" />
      <path className="card line-around" d="M20 143L187 147L185 164L25 163Z" />
      <path className="tape" d="M92 145L117 145.5L116 157L112 155L108 158L103 155L99 157L93 155Z" />
      <path className="crease" d="M34 150L52 150.5M148 157L170 157.5" />
    </>
  )
}

/* Its food, with its name on the bowl. */
function Bowl({ name }) {
  const short = [...name.trim()].slice(0, 9).join('')
  return (
    <g transform="translate(228 147) rotate(-2)">
      <path className="bowl line-around" d="M-23 -7C-22 5 -25 12 -27 17C-10 20 12 20 27 16C24 11 22 4 23 -8Z" />
      <path className="shade" d="M-26 13C-10 16 12 16 26 12L27 16C12 20 -10 20 -27 17Z" />
      <ellipse className="bowl-in line-around" cx="0" cy="-8" rx="23" ry="6.5" />
      <path className="food line-around" d="M-17 -8C-15 -13 -10 -12 -8 -15C-4 -18 0 -15 3 -16C8 -17 9 -13 13 -12C17 -11 17 -8 16 -7C8 -4 -9 -4 -17 -8Z" />
      {short ? (
        <text className="bowl-name" x="0" y="9" textAnchor="middle" {...([...short].length > 5 ? { textLength: 36, lengthAdjust: 'spacingAndGlyphs' } : {})}>
          {short}
        </text>
      ) : (
        <path className="bowl-fish" d="M-11 5C-6 -1 4 -1 8 5L13 1V9L8 5C4 11 -6 11 -11 5Z" />
      )}
    </g>
  )
}

const HOMES = { cushion: Cushion, basket: Basket, box: Box }

export default function CatHomeScene({ look, pattern = 'plain', bowl = false, name = '' }) {
  const Home = HOMES[look]
  return (
    <svg className="cat-home__scene" viewBox="-14 0 268 166" aria-hidden="true" focusable="false">
      <Home pattern={pattern} />
      {bowl && <Bowl name={name} />}
    </svg>
  )
}
