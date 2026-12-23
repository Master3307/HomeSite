import { lazy, Suspense, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { DashMenu, useMenuTrigger } from '../dash/menus.jsx'
import { sendCatHome } from '../../lib/catPlace.js'

const CatSettings = lazy(() => import('./CatSettings.jsx'))

/* The lobby cat's right-click menu (long press on touch), on every page. */
export default function CatMenu({ name, atHome, dragging, children }) {
  const { t } = useTranslation('lobby-cat')
  const navigate = useNavigate()
  const [menu, setMenu] = useState(null)
  const [editing, setEditing] = useState(false)
  // A dash with its widget opens that one's settings, with its home in them.
  const settings = () => window.dispatchEvent(new CustomEvent('dash:cat-settings', { cancelable: true })) && setEditing(true)
  const visit = async () => {
    const { getDashSettings, showPage } = await import('../../lib/dashSettings.js')
    const widget = getDashSettings().widgets.find((entry) => entry.type === 'lobbycat')
    if (widget && widget.options.placement !== 'search') showPage(widget.page)
    navigate(widget ? '/dash' : '/cult', { state: { catHome: Date.now() } })
  }
  const trigger = useMenuTrigger(({ x, y }) => {
    if (dragging.current) return
    const emotes = document.querySelector('.cat-host .cat-button--emotes')
    const dress = document.querySelector('.cat-host .cat-button--dress')
    setMenu({
      x,
      y,
      label: name,
      items: [
        // Its button, which is there when the game's emojis are imported (CatEmotes.jsx).
        emotes && { label: t('ui.allEmotes'), icon: 'celebration', onSelect: () => emotes.click() },
        // On /cult only for editors (LobbyCat.jsx).
        dress && { label: dress.title, icon: 'checkroom', onSelect: () => dress.click() },
        { label: t('ui.settings', { name }), icon: 'tune', onSelect: settings },
        { label: t('ui.visitHome', { name }), icon: 'home', onSelect: visit },
        !atHome && { label: t('ui.sendHome', { name }), icon: 'pets', onSelect: sendCatHome },
      ],
    })
  })
  return (
    <>
      <div className="cat-menu-area" {...trigger}>
        {children}
      </div>
      {createPortal(<DashMenu cat={false} menu={menu} onClose={() => setMenu(null)} />, document.body)}
      {editing && createPortal(<Suspense fallback={null}><CatSettings onClose={() => setEditing(false)} /></Suspense>, document.body)}
    </>
  )
}
