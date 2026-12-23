import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import OutfitPicker from '/src/components/bongo/OutfitPicker'
import { useAccountSettings } from '/src/lib/accountSettings'
import { useBongoTheme } from '/src/lib/bongoTheme'

/*
 * What someone's own lobby cat wears (prefs.catOutfit, synced with the
 * account) on every page but the cult's: there it's at work, in what the
 * editors put on it (bongo/LobbyWardrobe.jsx). `worn`: what it has on now.
 */
export default function OwnOutfit({ catalog, name, worn, onClose }) {
  const { t } = useTranslation('lobby-cat')
  const { prefs, setPrefs } = useAccountSettings()
  const [, , themed] = useBongoTheme(catalog)
  const [draft, setDraft] = useState(() => ({ skin: worn?.skin ?? null, hat: worn?.hat ?? null, bongos: worn?.bongos ?? null }))

  useEffect(() => {
    const onKey = (event) => event.key === 'Escape' && !event.defaultPrevented && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const wear = (catOutfit) => {
    setPrefs({ catOutfit })
    onClose()
  }
  return createPortal(
    <div className="bongo-modal" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className={`bongo-dialog bongo-dialog--wardrobe ${themed.className}`} style={themed.style} role="dialog" aria-modal="true" aria-label={t('ui.clothes', { name })}>
        <header className="bongo-dialog__head">
          <h2>{t('ui.clothes', { name })}</h2>
          <button type="button" className="bongo-icon-button" onClick={onClose} aria-label={t('ui.close')}>
            <span className="material-symbols-outlined" aria-hidden="true">
              close
            </span>
          </button>
        </header>
        <p className="bw-now">
          <span className="material-symbols-outlined" aria-hidden="true">
            info
          </span>
          <span>{t('ui.clothesHint')}</span>
        </p>
        <div className="bw">
          <OutfitPicker catalog={catalog} value={draft} onChange={setDraft} editor={false}>
            <button type="button" className="bongo-button bw-wear" onClick={() => wear(draft)}>
              <span className="material-symbols-outlined" aria-hidden="true">
                checkroom
              </span>
              {t('ui.wear')}
            </button>
            {prefs.catOutfit && (
              <button type="button" className="bongo-button bongo-button--quiet bw-wear" onClick={() => wear(null)}>
                {t('ui.wearShared')}
              </button>
            )}
          </OutfitPicker>
        </div>
      </div>
    </div>,
    document.body,
  )
}
