import { Suspense, lazy, useEffect, useRef, useState } from 'react'

/*
 * The site's colour picker: opens instead of the browser's own (which can't be
 * styled) for every <input type="color">, installed once in Root.jsx. The
 * fields stay ordinary ones: their onChange fires as usual while a colour is
 * being chosen (ColorPanel.jsx).
 */
const load = () => import('./ColorPanel.jsx')
const ColorPanel = lazy(load)

const isField = (element) => element instanceof HTMLInputElement && element.type === 'color' && !element.disabled

export default function ColorPicker() {
  const [open, setOpen] = useState(null) // { input, id }: a new panel for each time
  const closed = useRef({ input: null, at: 0 })

  useEffect(() => {
    const onClick = (event) => {
      if (!isField(event.target)) return
      event.preventDefault()
      // The press on its own circle has just closed it: that's all it was for.
      if (closed.current.input === event.target && event.timeStamp - closed.current.at < 400) return
      setOpen((current) => (current?.input === event.target ? current : { input: event.target, id: event.timeStamp }))
    }
    // About to be used: its code is there before the click.
    const onNear = ({ target }) => target.closest?.('input[type="color"], label:has(input[type="color"])') && load()
    document.addEventListener('click', onClick, true)
    document.addEventListener('pointerover', onNear, { passive: true })
    document.addEventListener('focusin', onNear)
    return () => {
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('pointerover', onNear)
      document.removeEventListener('focusin', onNear)
    }
  }, [])

  if (!open) return null
  return (
    <Suspense fallback={null}>
      <ColorPanel
        key={open.id}
        input={open.input}
        onClose={(pressed) => {
          if (pressed) closed.current = { input: open.input, at: performance.now() }
          setOpen((current) => (current === open ? null : current))
        }}
      />
    </Suspense>
  )
}
