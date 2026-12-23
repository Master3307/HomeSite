import { loadCatalog, textureUrl } from '/src/lib/bongo'
import { useAccountSettings } from '/src/lib/accountSettings'
import { adventCandles } from '/src/lib/lobbyCatBrain/habits'
import { seasonFor } from '/shared/seasons.mjs'
import { useEffect, useState } from 'react'

/*
 * December on /cult (Settings → Winter → Christmas decorations): the game's
 * tree and presents stand on the lobby cat's line, and until Christmas Eve
 * one candle more burns every Sunday of Advent. Nothing without the imported art.
 */

const CANVAS = 256

function Piece({ catalog, name, layer = 'sprite', zoom, className = '' }) {
  const file = catalog.items.find((item) => item.name === name)?.layers?.[layer]
  if (!file) return null
  const [x, y, w, h] = catalog.bounds?.[file] ?? [0, 0, CANVAS, CANVAS]
  return (
    <span
      className={`christmas__piece ${className}`}
      style={{ '--x': x, '--y': y, '--w': w, '--h': h, '--zoom': zoom, backgroundImage: `url("${textureUrl(catalog, file)}")` }}
    />
  )
}

export default function Christmas() {
  const { prefs } = useAccountSettings()
  const shown = prefs.winter.christmas && seasonFor() === 'winter'
  const [catalog, setCatalog] = useState(null)
  useEffect(() => {
    if (shown) loadCatalog().then(setCatalog, () => {})
  }, [shown])
  if (!shown || !catalog?.items) return null
  const candles = adventCandles(new Date())
  return (
    <div className="christmas" aria-hidden="true">
      <Piece catalog={catalog} name="Christmas Tree" zoom={0.38} />
      {/* The tree is cut out below, for a cat to sit in: the presents cover that. */}
      <Piece catalog={catalog} name="Christmas Presents" layer="right" zoom={0.36} className="christmas__presents" />
      <Piece catalog={catalog} name="Gift Pile" zoom={0.32} className="christmas__gifts" />
      {candles > 0 && [1, 2, 3, 4].map((count) => <Piece key={count} catalog={catalog} name="First Advent Candle" zoom={0.42} className={`christmas__candle${count > candles ? ' christmas__candle--out' : ''}`} />)}
    </div>
  )
}
