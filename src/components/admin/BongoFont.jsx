import { useEffect, useRef, useState } from 'react'

/* The game's fonts, written in themselves (hub → Bongo Cat → Files). They're up to 10 MB: loaded once one comes into view. */

const SAMPLES = [
  [/arabic/i, 'أبج', 'نص حكيم له سر قاطع وذو شأن عظيم'],
  [/JP/, 'あア漢', 'いろはにほへと ちりぬるを 色は匂へど 散りぬるを'],
  [/KR/, '한글', '다람쥐 헌 쳇바퀴에 타고파'],
  [/SC/, '汉字', '天地玄黄 宇宙洪荒 日月盈昃 辰宿列张'],
  [/TC/, '漢字', '天地玄黃 宇宙洪荒 日月盈昃 辰宿列張'],
]
const sampleOf = (name) => SAMPLES.find(([match]) => match.test(name))?.slice(1) ?? ['Aa', 'The quick brown fox jumps over the lazy dog']
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789 !?&@%()'

const loaded = new Map()
let count = 0
function loadFont(url) {
  if (!loaded.has(url)) {
    const family = `Bongo file ${(count += 1)}`
    const loading = new FontFace(family, `url("${url}")`).load().then((face) => (document.fonts.add(face), family))
    loading.catch(() => loaded.delete(url))
    loaded.set(url, loading)
  }
  return loaded.get(url)
}

/* The family's name once it's there; null while it loads, false when it can't be read. */
function useFont(url, ref) {
  const [family, setFamily] = useState(null)
  useEffect(() => {
    let alive = true
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      loadFont(url).then((name) => alive && setFamily(name), () => alive && setFamily(false))
    })
    observer.observe(ref.current)
    return () => {
      alive = false
      observer.disconnect()
    }
  }, [url, ref])
  return family
}

/** A tile's picture: a few letters in the font. */
export function FontTile({ url, name }) {
  const ref = useRef(null)
  const family = useFont(url, ref)
  return (
    <span ref={ref} className={`ba-art ba-art--font${family ? '' : ' is-loading'}`} style={family ? { fontFamily: `"${family}"` } : undefined}>
      {family === false ? '?' : sampleOf(name)[0]}
    </span>
  )
}

/** The font large, with any text (inside ImageViewer). */
export function FontSample({ url, name }) {
  const ref = useRef(null)
  const family = useFont(url, ref)
  const [text, setText] = useState(sampleOf(name)[1])
  return (
    <div ref={ref} className="ba-font" style={family ? { fontFamily: `"${family}"` } : undefined}>
      {family === false && <p>This font can't be read by the browser.</p>}
      <textarea dir="auto" rows="2" value={text} spellCheck="false" aria-label="Text to try the font with" onChange={(event) => setText(event.target.value)} />
      {[2, 1.3, 1].map((size) => (
        <p key={size} dir="auto" style={{ fontSize: `${size}rem` }}>
          {text}
        </p>
      ))}
      <p className="ba-font__letters">{LETTERS}</p>
    </div>
  )
}
