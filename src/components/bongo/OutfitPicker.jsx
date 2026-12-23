import { useState } from 'react'

import { describeOutfit } from '/shared/bongo-design.mjs'
import CatPicker from './CatPicker'
import { BongoCat } from './BongoRender'
import '/src/styles/bongo.css'

/*
 * Trying clothes on: the cat (tap it and it drums) next to every skin,
 * accessory and bongos (CatPicker). `children`: what to do with the outfit,
 * under the cat. Used by the shared wardrobe (LobbyWardrobe), everyone's own
 * (cult/OwnOutfit) and the hub's Bongo Cat page.
 */
export default function OutfitPicker({ catalog, value, onChange, extraTabs, editor = true, children }) {
  const [pose, setPose] = useState('up')
  return (
    <>
      <aside className="bw-side">
        <button
          type="button"
          className="bw-stage"
          title="Click to make it tap"
          onClick={() => {
            setPose((current) => (current === 'left' ? 'right' : 'left'))
            setTimeout(() => setPose('up'), 150)
          }}
        >
          <BongoCat catalog={catalog} outfit={value} pose={pose} width={176} />
        </button>
        <p className="bw-desc">{describeOutfit(catalog, value)}</p>
        {children}
      </aside>
      <CatPicker catalog={catalog} value={value} onChange={(slot, id) => onChange({ ...value, [slot]: id })} extraTabs={extraTabs} editor={editor} />
    </>
  )
}
