import { lazy, Suspense, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { Trans, useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router'

import LanguageSwitch from '../components/LanguageSwitch.jsx'
import TimeZonePicker from '../components/TimeZonePicker.jsx'
import OriginShell, { usePageOrigin } from '../components/OriginShell.jsx'
import AvatarEditor from '../components/AvatarEditor.jsx'
import SecuritySettings from '../components/cult/SecuritySettings.jsx'
import PushSettings from '../components/cult/PushSettings.jsx'
import VisibilityChoice from '../components/cult/VisibilityChoice.jsx'
import { DashCustomize, DashSearchSettings } from '../components/dash/DashSettings.jsx'
import { useAccountSettings } from '../lib/accountSettings.jsx'
import { isCalm } from '../lib/catMoves.js'
import { arrive, isVisiting, onVisit, slam, visitFuture } from '../lib/future.js'
import { forgetAccountDash, useDashSettings, updateDashSettings } from '../lib/dashSettings.js'
import { deleteAccount, forgetThisBrowser, GOODBYE_KEY, loadProfile, profilePath, updateProfile } from '../lib/members.js'
import { loadStaff } from '../lib/moderation.js'
import { timeOptions } from '../lib/prefs.js'
import { siteConfig, discordInviteUrl, isOwner } from '../lib/siteConfig.js'
import { getFaviconSrc } from '../lib/seasonalAssets'
import { accountFetch } from '../lib/account.js'
import { purr, uiSound } from '../lib/sounds.js'

/*
 * /settings[/<tab>]: everything someone can change, in tabs (look, general,
 * account, notifications, dash, search, about), with a search over all of
 * them. Synced with the account, kept in this browser when logged out.
 * Every setting is one row: its name and what it does, then the control.
 *
 * It wears the look of where it was opened from (components/OriginShell.jsx);
 * /cult/settings and its old #hash links lead here.
 */

const Dash = lazy(() => import('./Dash.jsx'))

const TABS = [
  { id: 'look', icon: 'palette' },
  { id: 'general', icon: 'tune' },
  { id: 'account', icon: 'account_circle' },
  { id: 'notifications', icon: 'notifications' },
  { id: 'dash', icon: 'dashboard' },
  { id: 'search', icon: 'travel_explore' },
  { id: 'about', icon: 'info' },
]
const FIRST_TAB = 'look'
const ACCENTS = ['#b91c1c', '#c2410c', '#a16207', '#4d7c0f', '#0f766e', '#1d4ed8', '#6d28d9', '#be185d', '#57534e']

/* The futuristic look (lib/future.js), unlocked in the terminal on /card; with a badge the first time it's found. */
function FutureChoice() {
  const { t } = useTranslation('settings')
  const { prefs, setPrefs } = useAccountSettings()
  const { future } = prefs
  const visiting = useSyncExternalStore(onVisit, isVisiting)
  const [found] = useState(!future.seen)
  const [thrown, setThrown] = useState(null) // where the switch falls while the look itself still waits for it
  useEffect(() => {
    if (!future.seen) setPrefs({ future: { ...future, seen: true } })
  }, [future, setPrefs])
  return (
    <Section
      title={
        <>
          {t('future.title')}
          {found && (
            <span className="settings-unlocked">
              <span className="material-symbols-outlined" aria-hidden="true">
                lock_open
              </span>
              {t('future.unlocked')}
            </span>
          )}
        </>
      }
      text={t('future.text')}
    >
      <Switch
        heavy
        checked={thrown ?? future.on}
        onChange={async (on, control) => {
          if (thrown !== null) return
          setThrown(on)
          if (!isCalm()) await slam(control)
          await arrive(control, isCalm(), on, () =>
            flushSync(() => {
              if (!on) visitFuture(false)
              setPrefs({ future: { ...future, on } })
            }),
          )
          setThrown(null)
        }}
        title={t('future.keep')}
        text={visiting && !future.on ? t('future.visit') : null}
      />
    </Section>
  )
}

function Section({ title, text, children, danger = false, id }) {
  return (
    <section id={id} className={`settings-card${danger ? ' settings-card--danger' : ''}`} data-settings-card>
      <header>
        <h3>{title}</h3>
        {text && <p>{text}</p>}
      </header>
      <div className="settings-card__body">{children}</div>
    </section>
  )
}

function Row({ label, text, children, as: Tag = 'div' }) {
  return (
    <Tag className="settings-row">
      <span className="settings-row__label">
        {label}
        {text && <small>{text}</small>}
      </span>
      {children}
    </Tag>
  )
}

function Segment({ label, text, value, options, onChange }) {
  return (
    <Row label={label} text={text}>
      <div className="members-segment" role="radiogroup" aria-label={label}>
        {options.map(([id, name, icon]) => (
          <button key={id} type="button" role="radio" aria-checked={value === id} className={value === id ? 'is-active' : ''} onClick={() => onChange(id)}>
            {icon && (
              <span className="material-symbols-outlined" aria-hidden="true">
                {icon}
              </span>
            )}
            {name}
          </button>
        ))}
      </div>
    </Row>
  )
}

function Switch({ checked, onChange, title, text, heavy = false }) {
  return (
    <label className={`members-switch${heavy ? ' members-switch--heavy' : ''}`}>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked, event.target)} />
      <span>
        <strong>{title}</strong>
        {text && <small>{text}</small>}
      </span>
    </label>
  )
}

/*
 * The colour of one part of the site: a small picture of it as it looks now
 * (the same colour rules as the pages, .look-mini), "Automatic" (its own
 * look, which changes with the season) and the colours to choose from.
 */
function ColourChoice({ part, value, onChange }) {
  const { t } = useTranslation('settings')
  const name = t(`colours.${part}`)
  const own = value && !ACCENTS.includes(value)
  return (
    <div className="colour-choice">
      <div className={`look-mini look-mini--${part}`} aria-hidden="true">
        <span className="look-mini__bar">
          <img src={part === 'cult' ? getFaviconSrc() : '/img/HomeSiteIcon.svg'} alt="" width="22" height="22" />
          <i />
        </span>
        <span className="look-mini__card">
          <i />
          <i />
          <b />
        </span>
        <span className="look-mini__card">
          <i />
          <i />
        </span>
      </div>
      <p>
        <strong>{name}</strong>
        <small>{t(`colours.${part}Text`)}</small>
      </p>
      <div className="settings-swatches" role="radiogroup" aria-label={name}>
          <button type="button" role="radio" aria-checked={!value} className={`settings-auto settings-auto--${part}${value ? '' : ' is-active'}`} onClick={() => onChange(null)} title={t('colours.autoText')}>
            <span>{t('colours.auto')}</span>
          </button>
          {ACCENTS.map((color) => (
            <button key={color} type="button" role="radio" aria-checked={value === color} className={`settings-swatch${value === color ? ' is-active' : ''}`} style={{ '--swatch': color }} onClick={() => onChange(color)} aria-label={color} />
          ))}
          <label className={`settings-swatch settings-swatch--any${own ? ' is-active' : ''}`} title={t('look.anyColour')} style={own ? { '--swatch': value } : undefined}>
            <input type="color" value={value ?? (part === 'cult' ? '#b60b0b' : '#63369e')} onChange={(event) => onChange(event.target.value)} aria-label={`${name}: ${t('look.anyColour')}`} />
          </label>
        </div>
    </div>
  )
}

/* Typing the word before something that can't be undone. */
function Confirmed({ openLabel, title, points, finalText, word = 'DELETE', confirmLabel, busyLabel, onConfirm, icon = 'delete_forever' }) {
  const { t } = useTranslation('settings')
  const id = useId()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  if (!open)
    return (
      <button type="button" className="members-button members-button--danger" onClick={() => setOpen(true)}>
        <span className="material-symbols-outlined" aria-hidden="true">
          {icon}
        </span>
        {openLabel}
      </button>
    )
  return (
    <div className="settings-delete" role="alertdialog" aria-labelledby={`${id}-title`}>
      <p id={`${id}-title`}>
        <strong>{title}</strong>
      </p>
      {points?.length > 0 && (
        <ul>
          {points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      )}
      {finalText && <p>{finalText}</p>}
      <label className="members-label" htmlFor={`${id}-confirm`}>
        <Trans t={t} i18nKey="delete.type" values={{ word }} components={{ word: <strong /> }} />
      </label>
      <input id={`${id}-confirm`} className="members-input" value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" spellCheck={false} />
      {error && (
        <p className="members-error" role="alert">
          {error}
        </p>
      )}
      <div className="settings-delete__actions">
        <button type="button" className="members-button members-button--quiet" onClick={() => setOpen(false)} disabled={busy}>
          {t('delete.keep')}
        </button>
        <button
          type="button"
          className="members-button members-button--danger"
          disabled={typed !== word || busy}
          onClick={async () => {
            setBusy(true)
            setError(null)
            try {
              await onConfirm()
              setOpen(false)
              setTyped('')
            } catch (reason) {
              setError(reason.message)
            } finally {
              setBusy(false)
            }
          }}
        >
          {busy ? busyLabel : confirmLabel}
        </button>
      </div>
    </div>
  )
}

/* ---------- tabs ---------- */

function LookTab({ loggedIn }) {
  const { t } = useTranslation('settings')
  const { themeChoice, setTheme, prefs, setPrefs, motion, motionLevel, setMotion } = useAccountSettings()
  const dash = useDashSettings()
  const [css, setCss] = useState(dash.customCss ?? '')
  const { winter } = prefs
  const setWinter = (patch) => setPrefs({ winter: { ...winter, ...patch } })
  // Always both, so the other one is never taken from this one (lib/prefs.js).
  const setColour = (patch) => setPrefs({ accent: prefs.accent, cultAccent: prefs.cultAccent, ...patch })
  return (
    <>
      <Section title={t('colours.title')} text={t('colours.text')}>
        <Segment
          label={t('look.theme')}
          value={themeChoice}
          onChange={setTheme}
          options={[
            ['light', t('look.light'), 'light_mode'],
            ['dark', t('look.dark'), 'dark_mode'],
            ['system', t('look.system'), 'contrast'],
          ]}
        />
        <ColourChoice part="site" value={prefs.accent} onChange={(accent) => setColour({ accent })} />
        <ColourChoice part="cult" value={prefs.cultAccent} onChange={(cultAccent) => setColour({ cultAccent })} />
      </Section>

      {prefs.future.unlocked && <FutureChoice />}

      <Section title={t('look.motion')} text={t('look.motionDevice')}>
        <Segment
          label={t('look.motionLevel')}
          text={motion === 'auto' ? t(motionLevel === 'light' ? 'look.motionAutoLight' : 'look.motionAutoFull') : t(`look.motionHint.${motion}`)}
          value={motion}
          onChange={setMotion}
          options={[
            ['auto', t('look.motionAuto')],
            ['full', t('look.motionAll')],
            ['light', t('look.motionLighter')],
            ['reduce', t('look.motionFewer')],
            ['none', t('look.motionNone')],
          ]}
        />
      </Section>

      <Section title={t('winter.title')} text={t('winter.text')}>
        <Segment
          label={t('winter.snow')}
          text={['reduce', 'none'].includes(motion) && winter.snow !== 'off' ? t('winter.calm') : null}
          value={winter.snow}
          onChange={(snow) => setWinter({ snow })}
          options={[
            ['auto', t('winter.snowAuto')],
            ['on', t('winter.snowOn')],
            ['off', t('winter.snowOff')],
          ]}
        />
        {winter.snow !== 'off' &&
          ['amount', 'speed', 'size', 'opacity'].map((key) => (
            <Row key={key} as="label" label={t(`winter.${key}`)}>
              <input className="settings-range" type="range" min="1" max="5" step="1" value={winter[key]} onChange={(event) => setWinter({ [key]: Number(event.target.value) })} />
            </Row>
          ))}
        {winter.snow !== 'off' && <Switch checked={winter.settle} onChange={(settle) => setWinter({ settle })} title={t('winter.settle')} text={t('winter.settleText')} />}
        <Switch checked={winter.christmas} onChange={(christmas) => setWinter({ christmas })} title={t('winter.christmas')} text={t('winter.christmasText')} />
      </Section>

      <Section title={t('css.title')} text={t('css.text')}>
        <Switch checked={dash.customCssEnabled !== false} onChange={(value) => (loggedIn ? setPrefs({ customCssEnabled: value }) : updateDashSettings({ customCssEnabled: value }, { quiet: true }))} title={t('css.use')} />
        <div className="settings-block">
          <textarea className="members-input settings-css" rows={8} spellCheck={false} value={css} maxLength={20000} onChange={(event) => setCss(event.target.value)} placeholder={'body {\n  /* … */\n}'} aria-label={t('css.title')} />
          <div className="settings-inline">
            <button type="button" className="members-button" disabled={css === (dash.customCss ?? '')} onClick={() => (loggedIn ? setPrefs({ customCss: css }) : updateDashSettings({ customCss: css }, { quiet: true }))}>
              {t('css.apply')}
            </button>
            <span className="members-hint">{t('css.count', { count: css.length.toLocaleString(), max: '20,000' })}</span>
          </div>
        </div>
      </Section>
    </>
  )
}

function GeneralTab({ loggedIn }) {
  const { t, i18n } = useTranslation('settings')
  const { prefs, setPrefs } = useAccountSettings()
  const [now] = useState(() => new Date())
  const [insightsChanged, setInsightsChanged] = useState(false)
  const example = now.toLocaleTimeString(i18n.language, { hour: 'numeric', minute: '2-digit', ...timeOptions(prefs) })
  const { sounds } = prefs
  const setSounds = (patch) => setPrefs({ sounds: { ...sounds, ...patch } })
  const chrome = prefs.chrome ?? { themeSwitch: true, languageSwitch: true, account: 'full' }
  const setChrome = (patch) => setPrefs({ chrome: { ...chrome, ...patch } })
  return (
    <>
      <Section title={t('time.title')}>
        <Row label={t('time.language')}>
          <LanguageSwitch inline />
        </Row>
        <Segment
          label={t('time.clock', { time: example })}
          value={prefs.clock}
          onChange={(clock) => setPrefs({ clock })}
          options={[
            ['auto', t('time.clockAuto')],
            ['12', t('time.clock12')],
            ['24', t('time.clock24')],
          ]}
        />
        <Row label={t('time.zone')}>
          <TimeZonePicker value={prefs.timeZone ?? 'auto'} onChange={(timeZone) => setPrefs({ timeZone })} />
        </Row>
      </Section>

      <Section title={t('chrome.title')} text={`${t('chrome.text')} ${t('chrome.hint')}`}>
        <Switch checked={chrome.themeSwitch} onChange={(themeSwitch) => setChrome({ themeSwitch })} title={t('chrome.themeSwitch')} text={t('chrome.themeSwitchText')} />
        <Switch checked={chrome.languageSwitch} onChange={(languageSwitch) => setChrome({ languageSwitch })} title={t('chrome.languageSwitch')} text={t('chrome.languageSwitchText')} />
        {loggedIn && (
          <Segment
            label={t('chrome.account')}
            value={chrome.account}
            onChange={(account) => setChrome({ account })}
            options={[
              ['full', t('chrome.accountFull'), 'badge'],
              ['avatar', t('chrome.accountAvatar'), 'account_circle'],
            ]}
          />
        )}
      </Section>

      <Section title={t('look.sound')}>
        <Switch
          checked={sounds.ui}
          onChange={(ui) => {
            setSounds({ ui })
            // Once it's saved (they read the setting themselves).
            if (ui) setTimeout(() => uiSound())
          }}
          title={t('look.uiSounds')}
          text={t('look.uiSoundsText')}
        />
        <Switch
          checked={sounds.cat}
          onChange={(cat) => {
            setSounds({ cat })
            if (cat) setTimeout(() => purr({ now: true }))
          }}
          title={t('look.catSounds')}
          text={t('look.catSoundsText')}
        />
        {(sounds.ui || sounds.cat) && (
          <Row as="label" label={t('look.volume')}>
            <input
              className="settings-range"
              type="range"
              min="1"
              max="5"
              step="1"
              value={sounds.volume}
              onChange={(event) => {
                setSounds({ volume: Number(event.target.value) })
                setTimeout(() => (sounds.ui ? uiSound() : purr({ now: true })))
              }}
            />
          </Row>
        )}
        <Switch checked={prefs.loudSounds !== false} onChange={(loudSounds) => setPrefs({ loudSounds })} title={t('look.loudSounds')} text={t('look.loudSoundsText')} />
      </Section>

      <Section title={t('analytics.title')} text={t('analytics.text')}>
        <Switch
          checked={prefs.blockInsights === true}
          onChange={(blockInsights) => {
            setPrefs({ blockInsights })
            setInsightsChanged(true)
          }}
          title={t('analytics.block')}
          text={
            <>
              {t('analytics.blockText')} <Link to="/privacy#analytics">{t('analytics.what')}</Link>
            </>
          }
        />
        {insightsChanged && (
          <div className="settings-block">
            <button type="button" className="members-button members-button--quiet" onClick={() => window.location.reload()}>
              <span className="material-symbols-outlined" aria-hidden="true">
                refresh
              </span>
              {t('analytics.reload')}
            </button>
          </div>
        )}
      </Section>
    </>
  )
}

function LoginPrompt() {
  const { t } = useTranslation('settings')
  return (
    <Section title={t('account.title')} text={t('account.text')}>
      <button type="button" className="members-button" onClick={() => window.dispatchEvent(new CustomEvent('homesite:open-login'))}>
        <span className="material-symbols-outlined" aria-hidden="true">
          login
        </span>
        {t('account.login')}
      </button>
    </Section>
  )
}

function AccountTab({ account, loggedIn, isAccountLoading }) {
  const { t } = useTranslation('settings')
  const [profile, setProfile] = useState(null)
  useEffect(() => {
    if (!loggedIn) return
    loadProfile(`@${account.username}`)
      .then(setProfile)
      .catch(() => {})
  }, [loggedIn, account?.username])
  if (!loggedIn) return isAccountLoading ? null : <LoginPrompt />
  return (
    <>
      <Section title={t('profile.title')} text={t('profile.text')}>
        {account.member === false ? (
          <p className="members-hint settings-hint">{t('profile.notMember')}</p>
        ) : (
          <VisibilityChoice
            value={profile?.visibility ?? 'members'}
            disabled={!profile}
            onChange={async (visibility) => {
              const result = await updateProfile({ visibility })
              setProfile((current) => ({ ...current, public: result.public, visibility: result.visibility }))
            }}
          />
        )}
        <div className="settings-links">
          <Link className="members-button members-button--quiet" to={profilePath(account)}>
            <span className="material-symbols-outlined" aria-hidden="true">
              account_circle
            </span>
            {t('profile.mine')}
          </Link>
          <Link className="members-button members-button--quiet" to={`${profilePath(account)}?edit=avatar`}>
            <span className="material-symbols-outlined" aria-hidden="true">
              pets
            </span>
            {t('profile.avatar')}
          </Link>
          <Link className="members-button members-button--quiet" to="/privacy">
            <span className="material-symbols-outlined" aria-hidden="true">
              policy
            </span>
            {t('profile.privacy')}
          </Link>
        </div>
      </Section>

      <Section title={t('avatar.title')} text={t('avatar.text')}>
        <AvatarEditor />
      </Section>

      <Section title={t('login.title')} text={t('login.text')}>
        <SecuritySettings />
      </Section>

      <Section title={t('dashData.title')} text={t('dashData.text')} danger>
        <Confirmed
          icon="restart_alt"
          openLabel={t('dashData.open')}
          title={t('dashData.confirmTitle')}
          points={[t('dashData.points.layout'), t('dashData.points.integrations'), t('dashData.points.files')]}
          finalText={t('dashData.final')}
          confirmLabel={t('dashData.confirm')}
          busyLabel={t('dashData.busy')}
          onConfirm={async () => {
            const response = await accountFetch('/dash/forget', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm: 'DELETE' }) })
            const data = await response.json().catch(() => ({}))
            if (!response.ok) throw new Error(data.error || t('dashData.failed'))
            forgetAccountDash()
          }}
        />
      </Section>

      <Section title={t('delete.section')} text={t('delete.sectionText')} danger>
        <Confirmed
          openLabel={t('delete.open')}
          title={t('delete.title')}
          points={[t('delete.profile'), t('delete.stats'), t('delete.mentions'), t('delete.log')]}
          finalText={<Trans t={t} i18nKey="delete.final" components={{ privacy: <Link to="/privacy#deleting" /> }} />}
          confirmLabel={t('delete.confirm')}
          busyLabel={t('delete.deleting')}
          onConfirm={async () => {
            await deleteAccount()
            forgetThisBrowser()
            try {
              sessionStorage.setItem(GOODBYE_KEY, '1')
            } catch {
              // storage blocked: no goodbye
            }
            window.location.replace('/')
          }}
        />
      </Section>
    </>
  )
}

function NotificationsTab({ loggedIn, isAccountLoading }) {
  const { t } = useTranslation('settings')
  const { prefs, setPrefs } = useAccountSettings()
  const [staff, setStaff] = useState(false)
  useEffect(() => {
    if (loggedIn) loadStaff().then((role) => setStaff(role.staff))
  }, [loggedIn])
  if (!loggedIn) return isAccountLoading ? null : <LoginPrompt />
  const categories = [
    ['moderation', t('notify.moderation'), t('notify.moderationText')],
    ['fdc', t('notify.fdc'), t('notify.fdcText')],
    ['birthdays', t('notify.birthdays'), t('notify.birthdaysText')],
    ...(staff ? [['reports', t('notify.reports'), t('notify.reportsText')]] : []),
  ]
  return (
    <Section title={t('notify.title')} text={t('notify.text')} id="notifications">
      <div className="notify-prefs">
        <PushSettings />
        {categories.map(([category, label, text]) => {
          const choice = { site: true, email: false, push: true, ...(prefs.notify?.[category] ?? {}) }
          const change = (patch) => setPrefs({ notify: { ...(prefs.notify ?? {}), [category]: { ...choice, ...patch } } })
          return (
            <div key={category} className="notify-pref">
              <span>
                <strong>{label}</strong>
                <small>{text}</small>
              </span>
              <span className="notify-pref__toggles">
                {['site', 'email', 'push'].map((channel) => (
                  <label key={channel} className="notify-pref__toggle">
                    <input type="checkbox" checked={choice[channel]} onChange={(event) => change({ [channel]: event.target.checked })} />
                    {t(`notify.${channel}`)}
                  </label>
                ))}
              </span>
            </div>
          )
        })}
      </div>
    </Section>
  )
}

/*
 * A look at the dash as it is now: hold the button (the dash shows while it's
 * held, scrolling works), or click it once to keep it open with a way out.
 */
function DashPreview() {
  const { t } = useTranslation('settings')
  const [mode, setMode] = useState(null) // null | 'hold' | 'locked'
  const pressed = useRef(null)
  useEffect(() => {
    if (mode !== 'locked') return undefined
    const onKey = (event) => event.key === 'Escape' && setMode(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mode])
  return (
    <>
      <button
        type="button"
        className={`members-button settings-preview-button${mode ? ' is-active' : ''}`}
        aria-pressed={mode === 'locked'}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          pressed.current = { at: Date.now(), timer: setTimeout(() => setMode('hold'), 180) }
        }}
        onPointerUp={() => {
          clearTimeout(pressed.current?.timer)
          const quick = pressed.current && Date.now() - pressed.current.at < 180
          pressed.current = null
          setMode((current) => (quick ? (current === 'locked' ? null : 'locked') : current === 'hold' ? null : current))
        }}
        onPointerCancel={() => {
          clearTimeout(pressed.current?.timer)
          pressed.current = null
          setMode((current) => (current === 'hold' ? null : current))
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            setMode((current) => (current === 'locked' ? null : 'locked'))
          }
        }}
      >
        <span className="material-symbols-outlined" aria-hidden="true">
          visibility
        </span>
        {t('dashTab.preview')}
      </button>
      {mode && (
        <div className={`settings-preview settings-preview--${mode}`} role="dialog" aria-modal={mode === 'locked'} aria-label={t('dashTab.previewLabel')}>
          <Suspense fallback={null}>
            <Dash preview />
          </Suspense>
          {mode === 'locked' && (
            <button type="button" className="members-button settings-preview__exit" onClick={() => setMode(null)} autoFocus>
              <span className="material-symbols-outlined" aria-hidden="true">
                close
              </span>
              {t('dashTab.exitPreview')}
            </button>
          )}
        </div>
      )}
    </>
  )
}

function DashTab({ account, loggedIn, owner, isAccountLoading }) {
  const { t } = useTranslation('settings')
  const navigate = useNavigate()
  const location = useLocation()
  const query = new URLSearchParams(location.search)
  const section = query.get('section') ?? (query.has('connected') ? 'integrations' : 'look')
  if (!loggedIn) return isAccountLoading ? null : <LoginPrompt />
  return (
    <>
      <div className="settings-dash-head">
        <div className="settings-inline">
          <DashPreview />
          <Link className="members-button members-button--quiet" to="/dash">
            <span className="material-symbols-outlined" aria-hidden="true">
              dashboard
            </span>
            {t('dashTab.open')}
          </Link>
        </div>
      </div>
      <section className="settings-card settings-card--wide" data-settings-card>
        <DashCustomize
          account={account}
          owner={owner}
          loggedIn={loggedIn}
          tab={section}
          onTab={(next) => navigate({ search: `?section=${next}` }, { replace: true, state: location.state })}
          onEditBoard={() => navigate('/dash', { state: { edit: true } })}
        />
      </section>
    </>
  )
}

function SearchTab({ owner }) {
  return (
    <>
      <section className="settings-card settings-card--wide" data-settings-card>
        <DashSearchSettings owner={owner} />
      </section>
    </>
  )
}

function AboutTab() {
  const { t } = useTranslation('settings')
  const issues = siteConfig.sourceRepoUrl ? `${siteConfig.sourceRepoUrl.replace(/\/+$/, '')}/issues` : ''
  return (
    <>
      <Section title={t('about.title')} text={t('about.text')}>
        <p className="settings-about">
          <Trans t={t} i18nKey="about.credit" components={{ name: <strong /> }} />
        </p>
        <div className="settings-links">
          {issues && (
            <a className="members-button" href={issues} target="_blank" rel="noopener noreferrer">
              <span className="material-symbols-outlined" aria-hidden="true">
                bug_report
              </span>
              {t('about.issues')}
            </a>
          )}
          {siteConfig.sourceRepoUrl && (
            <a className="members-button members-button--quiet" href={siteConfig.sourceRepoUrl} target="_blank" rel="noopener noreferrer">
              <span className="material-symbols-outlined" aria-hidden="true">
                code
              </span>
              {t('about.source')}
            </a>
          )}
          {discordInviteUrl && (
            <a className="members-button members-button--quiet" href={discordInviteUrl} target="_blank" rel="noopener noreferrer">
              <span className="material-symbols-outlined" aria-hidden="true">
                forum
              </span>
              {t('about.discord')}
            </a>
          )}
          {siteConfig.privacyEmail && (
            <a className="members-button members-button--quiet" href={`mailto:${siteConfig.privacyEmail}`}>
              <span className="material-symbols-outlined" aria-hidden="true">
                mail
              </span>
              {t('about.mail')}
            </a>
          )}
        </div>
      </Section>
      <Section title={t('about.legal')}>
        <div className="settings-links">
          <Link className="members-button members-button--quiet" to="/privacy">
            <span className="material-symbols-outlined" aria-hidden="true">
              shield_person
            </span>
            {t('about.privacy')}
          </Link>
          <Link className="members-button members-button--quiet" to="/terms">
            <span className="material-symbols-outlined" aria-hidden="true">
              assignment
            </span>
            {t('about.terms')}
          </Link>
          <Link className="members-button members-button--quiet" to="/credits">
            <span className="material-symbols-outlined" aria-hidden="true">
              favorite
            </span>
            {t('about.credits')}
          </Link>
          <Link className="members-button members-button--quiet" to="/license">
            <span className="material-symbols-outlined" aria-hidden="true">
              gavel
            </span>
            {t('about.license')}
          </Link>
          <Link className="members-button members-button--quiet" to="/about">
            <span className="material-symbols-outlined" aria-hidden="true">
              info
            </span>
            {t('about.site')}
          </Link>
        </div>
      </Section>
    </>
  )
}

/* ---------- search over every tab ---------- */

/* While searching, every tab is shown and every card / row that doesn't match is hidden. */
function useSettingsSearch(query, rootRef) {
  useEffect(() => {
    const root = rootRef.current
    if (!root) return undefined
    const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
    const apply = () => {
      const blocks = root.querySelectorAll('[data-settings-card]')
      let any = false
      for (const block of blocks) {
        if (!words.length) {
          block.hidden = false
          for (const row of block.querySelectorAll('[data-settings-hidden]')) {
            row.hidden = false
            row.removeAttribute('data-settings-hidden')
          }
          continue
        }
        const whole = block.textContent.toLocaleLowerCase()
        const match = words.every((word) => whole.includes(word))
        block.hidden = !match
        if (match) any = true
        // Inside a matching card, only the rows that match (unless the card's title does).
        const title = block.querySelector('header')?.textContent.toLocaleLowerCase() ?? ''
        const rows = block.querySelectorAll('.settings-row, .members-switch, .dash-field, .dash-check, .dash-section, .notify-pref')
        for (const row of rows) {
          const hide = match && !words.every((word) => title.includes(word)) && !words.every((word) => row.textContent.toLocaleLowerCase().includes(word))
          if (hide) {
            row.hidden = true
            row.setAttribute('data-settings-hidden', '')
          } else if (row.hasAttribute('data-settings-hidden')) {
            row.hidden = false
            row.removeAttribute('data-settings-hidden')
          }
        }
      }
      root.dataset.searchEmpty = words.length && !any ? 'true' : 'false'
    }
    apply()
    // Parts load later (tabs, the dash's lists): search them too when they appear.
    const observer = new MutationObserver(() => apply())
    if (words.length) observer.observe(root, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [query, rootRef])
}

export default function Settings() {
  const { t } = useTranslation('settings')
  const { tab: param } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { account, isAccountLoading } = useAccountSettings()
  const loggedIn = Boolean(account && !account.local && !account.isAdminSession)
  const owner = isOwner(account)
  // HomeSite's header already says "Settings of HomeSite"; the cult's has its own name.
  const inCult = usePageOrigin() === 'cult'
  const [query, setQuery] = useState('')
  const rootRef = useRef(null)
  useSettingsSearch(query, rootRef)
  const tab = TABS.some((entry) => entry.id === param) ? param : FIRST_TAB
  if (param && !TABS.some((entry) => entry.id === param)) return <Navigate to="/settings" replace />
  const searching = query.trim().length > 0
  const shown = searching ? TABS.map((entry) => entry.id) : [tab]
  const content = {
    look: <LookTab loggedIn={loggedIn} />,
    general: <GeneralTab loggedIn={loggedIn} />,
    account: <AccountTab account={account} loggedIn={loggedIn} isAccountLoading={isAccountLoading} />,
    notifications: <NotificationsTab loggedIn={loggedIn} isAccountLoading={isAccountLoading} />,
    dash: <DashTab account={account} loggedIn={loggedIn} owner={owner} isAccountLoading={isAccountLoading} />,
    search: <SearchTab owner={owner} />,
    about: <AboutTab />,
  }
  const body = (
    <div className="settings-page" ref={rootRef}>
      <aside className="settings-side">
        {inCult && <h1>{t('title')}</h1>}
        <label className="settings-search">
          <span className="material-symbols-outlined" aria-hidden="true">
            search
          </span>
          <input type="search" value={query} placeholder={t('searchPlaceholder')} aria-label={t('searchPlaceholder')} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <nav className="settings-tabs" aria-label={t('title')} role="tablist">
          {TABS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={!searching && tab === entry.id}
              className={!searching && tab === entry.id ? 'is-active' : ''}
              onClick={() => {
                setQuery('')
                navigate(`/settings${entry.id === FIRST_TAB ? '' : `/${entry.id}`}`, { state: location.state })
              }}
            >
              <span className="material-symbols-outlined" aria-hidden="true">
                {entry.icon}
              </span>
              {t(`tabs.${entry.id}`)}
            </button>
          ))}
        </nav>
        <p className="settings-side__saved">{loggedIn ? t('savedAccount') : t('savedBrowser')}</p>
      </aside>
      <div className="settings-panels">
        {shown.map((id) => (
          <div key={id} className="settings-panel" role="tabpanel" aria-label={t(`tabs.${id}`)}>
            <header className="settings-panel__head">
              <h2>{t(`tabs.${id}`)}</h2>
              {!searching && <p>{t(`tabs.${id}Text`)}</p>}
            </header>
            <div className="settings-grid">{content[id]}</div>
          </div>
        ))}
        <p className="settings-empty">{t('searchEmpty', { query })}</p>
      </div>
    </div>
  )
  return (
    <OriginShell title={t('title')} heading={t('settings', { ns: 'title', defaultValue: 'Settings of HomeSite' })} backLabel={t('back')} wide>
      {body}
    </OriginShell>
  )
}
