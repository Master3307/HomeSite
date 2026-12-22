import { useEffect, useState } from 'react'

import { useAccountSettings } from '../../lib/accountSettings.jsx'
import { catOptionsOf, setCat, useCatPlace } from '../../lib/catPlace.js'
import { mergeDashSettingsFromAccount, setDashSyncAccount, updateWidget, useDashSettings } from '../../lib/dashSettings.js'
import DashWidgetEditor from '../dash/DashWidgetEditor.jsx'
import '../../styles/dash.css'

/*
 * The lobby cat's settings away from the dash: its widget's editor with only
 * what counts everywhere (`general` fields). With a home on the dash they are
 * saved there (and so on every device), else in this browser.
 */
export default function CatSettings({ onClose }) {
  const { account, isAccountLoading } = useAccountSettings()
  const { own } = useCatPlace()
  const { widgets } = useDashSettings()
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (isAccountLoading) return
    // The dash may not have been open since another device changed it.
    if (account && !account.local && !account.isAdminSession) {
      setDashSyncAccount(account)
      mergeDashSettingsFromAccount(account)
    }
    setReady(true)
  }, [account, isAccountLoading])
  if (!ready) return null
  const { name = '', ...options } = own
  const widget = widgets.find((entry) => entry.type === 'lobbycat') ?? { id: '', type: 'lobbycat', title: name, options, look: {} }
  return (
    <DashWidgetEditor
      general
      widget={widget}
      onClose={onClose}
      onSave={(change) => {
        if (widget.id) updateWidget(widget.id, change)
        setCat(catOptionsOf(change.title, change.options))
      }}
    />
  )
}
