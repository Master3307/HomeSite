import { useTranslation } from 'react-i18next'

/*
 * Shown while a page's code is still on its way (App.jsx, Suspense): a soft
 * light passes through the title bar (.loading-sheen in index.html). It keeps
 * the page's height so nothing below jumps, and only comes after a short
 * moment, so quick loads never flash it.
 */
/** `screen`: as tall as the screen (pages whose footer would otherwise show and then jump away). */
export default function PageLoading({ label, screen = false }) {
  const { t } = useTranslation('common')
  const text = label ?? t('loading', { defaultValue: 'Loading…' })
  return (
    <div className={`page-loading${screen ? ' page-loading--screen' : ''}`} role="status" aria-live="polite">
      <span className="loading-sheen" aria-hidden="true" />
      <span className="sr-only">{text}</span>
    </div>
  )
}
