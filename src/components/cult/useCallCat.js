import { useTranslation } from 'react-i18next'

import { callCat, catState } from '../../lib/catPlace.js'

/** The menu entry that calls the cat to `at` ({ x, y } in the window), for any right-click menu; null where there is no cat. */
export function useCallCat() {
  const { t } = useTranslation('lobby-cat')
  return (at) => {
    const { available, own } = catState()
    return available === false ? null : { label: t('ui.call', { name: own.name || t('ui.name') }), icon: 'pets', onSelect: (there = at) => callCat(there) }
  }
}
