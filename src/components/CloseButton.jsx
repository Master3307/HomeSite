import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

export default function CloseButton() {
  const { t } = useTranslation('common')
  return (
    <Link className="material-symbols-outlined close-icon" to="/" aria-label={t('image.close')} title={t('image.close')}>
      close
    </Link>
  )
}
