import { Suspense, lazy, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Loading } from './kit.jsx'
import { EXTRA_VIEWS } from './widgetsExtra.jsx'
import '../../styles/science.css'

/*
 * The calculator opened: number pad and maths keys, the scientific one to
 * press keys on (ClassWiz.jsx), and next to them the
 * formula collection, the constants and the periodic table (the same ones
 * the search bar opens, science/Reference.jsx).
 */
const Formulas = lazy(() => import('./science/Formulas.jsx'))
const Constants = lazy(() => import('./science/Formulas.jsx').then((module) => ({ default: module.Constants })))
const ClassWiz = lazy(() => import('./ClassWiz.jsx'))
const PeriodicTable = lazy(() => import('./science/PeriodicTable.jsx'))
const ElementCard = lazy(() => import('./science/ElementCard.jsx'))

const TABS = [
  ['calc', 'calculate'],
  ['scientific', 'dialpad'],
  ['formulas', 'function'],
  ['constants', 'pin'],
  ['table', 'grid_view'],
]

export default function CalculatorDetail({ widget }) {
  const { t } = useTranslation('dash')
  const { t: names } = useTranslation('elements')
  const [tab, setTab] = useState(() => (widget.options.layout === 'emulator' || (widget.options.scientific !== false && localStorage.getItem(`dash:calc-view:${widget.id}`)) ? 'scientific' : 'calc'))
  const [element, setElement] = useState(null)
  // the lines view here, whatever the widget itself shows
  const opened = { ...widget, options: { ...widget.options, layout: widget.options.layout === 'emulator' ? 'auto' : widget.options.layout } }
  return (
    <div className="dash-dt dash-dt-calc">
      <div className="dash-segment dash-dt-calc__tabs" role="tablist" aria-label={t('widgets.calculator.view')}>
        {TABS.map(([id, icon]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'is-active' : ''} onClick={() => setTab(id)}>
            <span className="material-symbols-outlined" aria-hidden="true">
              {icon}
            </span>
            {id === 'calc' ? t('widgets.calculator.name') : id === 'scientific' ? t('widgets.calculator.scientificShort') : names(`tabs.${id}`)}
          </button>
        ))}
      </div>
      <div className="dash-dt-calc__body">
        {tab === 'calc' && <EXTRA_VIEWS.CalculatorView widget={opened} detail />}
        <Suspense fallback={<Loading lines={8} />}>
          {tab === 'scientific' && <ClassWiz id={widget.id} />}
          {tab === 'formulas' && <Formulas />}
          {tab === 'constants' && <Constants />}
          {tab === 'table' && (element ? <ElementCard element={element} onPick={setElement} onClose={() => setElement(null)} onShowInTable={() => setElement(null)} /> : <PeriodicTable focus={null} onOpen={setElement} />)}
        </Suspense>
      </div>
    </div>
  )
}
