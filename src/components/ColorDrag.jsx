import '../styles/color.css'

const within = (value) => Math.max(0, Math.min(1, value))
const KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/** A field (`x` and `y`, both 0 to 1, y down) or a line (only `x`) with a knob: by pointer, or arrow keys (Shift: ten times as far). */
export default function ColorDrag({ className, label, x, y, onMove, ...rest }) {
  const move = (event) => {
    const box = event.currentTarget.getBoundingClientRect()
    onMove(within((event.clientX - box.left) / box.width), within((event.clientY - box.top) / box.height))
  }
  const line = y === undefined
  const percent = Math.round(x * 100)
  return (
    <div
      {...rest}
      data-drag
      className={`color-drag ${className}`}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuenow={percent}
      aria-valuetext={line ? undefined : `${percent} %, ${Math.round((1 - y) * 100)} %`}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        move(event)
      }}
      onPointerMove={(event) => event.buttons && move(event)}
      onKeyDown={(event) => {
        const way = KEYS[event.key]
        if (!way) return
        event.preventDefault()
        const step = event.shiftKey ? 0.1 : 0.01
        if (line) onMove(within(x + (way[0] - way[1]) * step))
        else onMove(within(x + way[0] * step), within(y + way[1] * step))
      }}
    >
      <span className="color-knob" style={{ left: `${x * 100}%`, top: line ? undefined : `${y * 100}%` }} />
    </div>
  )
}
