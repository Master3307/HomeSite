import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import twemoji from '@twemoji/api'
import { borrowLanguage, giveLanguageBack, supportedLngs } from '../lib/i18n'
import { letterStorm } from '../lib/letterStorm'
import { useAccountSettings } from '../lib/accountSettings.jsx'

const twemojiOptions = {
  base: '/twemoji/',
  folder: 'svg',
  ext: '.svg',
  className: 'discord-emoji',
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }

    return entities[character]
  })
}

function EmojiText({ text }) {
  return (
    <span
      dangerouslySetInnerHTML={{
        __html: twemoji.parse(escapeHtml(text), twemojiOptions),
      }}
    />
  )
}

/** `inline`: inside a page (settings), opening downwards; else the corner switch. */
export default function LanguageSwitch({ inline = false }) {
  const { t, i18n } = useTranslation('language')
  const { language, setLanguage } = useAccountSettings()
  const pickerRef = useRef(null)
  // What the page shows: another one for a moment after a snowball (lib/letterStorm.js).
  const shown = supportedLngs.includes(i18n.language) ? i18n.language : language

  const languageLabel = t('label', {
    defaultValue: 'Language',
  })

  function getLanguageName(code) {
    return t(`languages.${code}`, {
      defaultValue: code.toUpperCase(),
    })
  }

  function closePicker() {
    if (pickerRef.current) {
      pickerRef.current.open = false
    }
  }

  function selectLanguage(code) {
    setLanguage(code)
    closePicker()
    pickerRef.current?.querySelector('summary')?.focus()
  }

  useEffect(() => {
    function handlePointerDown(event) {
      if (!pickerRef.current?.contains(event.target)) {
        closePicker()
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape' && pickerRef.current?.open) {
        closePicker()
        pickerRef.current.querySelector('summary')?.focus()
      }
    }

    const picker = pickerRef.current
    const handleSnowball = () => letterStorm(picker, { borrow: borrowLanguage, giveBack: giveLanguageBack })

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    picker.addEventListener('snowball', handleSnowball)

    return () => {
      picker.removeEventListener('snowball', handleSnowball)
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  return (
    <div className={`picker language-picker${inline ? ' picker--inline' : ''}`}>
      <details ref={pickerRef} className="picker-dropdown">
        <summary
          className="picker-trigger"
          aria-label={`${languageLabel}: ${getLanguageName(shown)}`}
        >
          <EmojiText text={getLanguageName(shown)} />

          <span
            className="material-symbols-outlined"
            aria-hidden="true"
          >
            language
          </span>
        </summary>

        <div
          className="picker-options"
          role="group"
          aria-label={languageLabel}
        >
          {supportedLngs.map((code) => (
            <button
              key={code}
              type="button"
              className="picker-option"
              aria-pressed={language === code}
              onClick={() => selectLanguage(code)}
            >
              <EmojiText text={getLanguageName(code)} />

              {language === code && (
                <span
                  className="material-symbols-outlined"
                  aria-hidden="true"
                >
                  check
                </span>
              )}
            </button>
          ))}
        </div>
      </details>
    </div>
  )
}
