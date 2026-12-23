import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { SOFTWARE } from '../data/links.js'
import { formatLocal } from '../lib/fdcTime'
import { useAccountSettings } from '../lib/accountSettings.jsx'
import { isCalm } from '../lib/catMoves.js'
import { arrive, isVisiting } from '../lib/future.js'
import { ansi, aptt } from '../lib/masterrc.js'
import { createShell } from '../lib/shell.js'
import { filesFor, FORTUNES, HOME, NEEDS, REPOS, SITE } from '../lib/shellFiles.js'

const COMMANDS = ['whoami', 'cat about.txt', 'ls interests/']
/* What the session keeps on screen. */
const MOST = 200

/*
 * The prompt as in my terminal (fish with Tide): OS logo, folder, git
 * branch, Node and the time on the right, the command on the second line.
 * The frame joining both lines is drawn in CSS so it always lines up.
 */
function Prompt({ time, cwd = SITE, children }) {
  const path = cwd === HOME || cwd.startsWith(`${HOME}/`) ? `~${cwd.slice(HOME.length)}` : cwd
  const cut = path.lastIndexOf('/') + 1
  const repo = cwd.startsWith(`${REPOS}/`) && cwd.slice(REPOS.length + 1).split('/')[0]
  return (
    <div className="me-shell__prompt">
      <p className="me-shell__line">
        <span className="me-shell__os">{'\uf303'}</span>
        <span className="me-shell__sep">/</span>
        <span className="me-shell__dir">
          {'\uf07c'} {path.slice(0, cut)}
          <b>{path.slice(cut)}</b>
        </span>
        {repo && (
          <>
            <span className="me-shell__sep">/</span>
            <span className="me-shell__git">{'\ue702'} {repo === 'HomeSite' ? 'dev' : 'master'}</span>
          </>
        )}
        <span className="me-shell__right">
          <span className="me-shell__node">{'\u2b22'} 26.13.1</span>
          <span className="me-shell__sep">/</span>
          <span className="me-shell__time">{time}</span>
        </span>
      </p>
      <p className="me-shell__line">
        <span className="me-shell__arrow">❯</span>
        {children}
      </p>
    </div>
  )
}

/* As eza draws it: a grid with icons, or (`long`) one line each with rights, size, owner and date. */
function Listing({ names, long, header, date }) {
  const name = (item) => (
    <span key={item.name} className={item.dir ? 'is-dir' : 'is-file'}>
      {item.icon && <span aria-hidden="true">{item.icon} </span>}
      {item.name}
    </span>
  )
  if (!long) return <p className="me-shell__out me-shell__ls">{names.map(name)}</p>
  return (
    <table className="me-shell__out me-shell__long">
      {header && (
        <thead>
          <tr>
            {['Permissions', 'Size', 'User', 'Date Modified', 'Name'].map((title) => (
              <th key={title} scope="col">
                {title}
              </th>
            ))}
          </tr>
        </thead>
      )}
      <tbody>
        {names.map((item) => (
          <tr key={item.name}>
            <td>
              {[...(item.dir ? 'drwxr-xr-x' : '.rw-r--r--')].map((letter, index) => (
                <span key={index} data-right={letter}>
                  {letter}
                </span>
              ))}
            </td>
            <td data-right={item.dir ? '-' : 'x'}>{item.size}</td>
            <td data-right="r">mrkoby07</td>
            <td data-right="d">{date}</td>
            <td>{name(item)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/* A command that ran collapses to a short line (Tide's transient prompt), with its output under it. */
function Block({ command, valid = true, out, date }) {
  return (
    <div className="me-shell__block">
      {command !== undefined && (
        <p className="me-shell__line">
          <span className="me-shell__frame">╰─</span>
          <span className="me-shell__arrow">❯</span>
          <span className={`me-shell__cmd me-shell__cmd--ran${valid ? '' : ' is-unknown'}`}>{command}</span>
        </p>
      )}
      {out.map((entry, index) =>
        entry.names ? (
          <Listing key={index} {...entry} date={date} />
        ) : entry.section ? (
          <p key={index} className="me-shell__out me-shell__section" style={{ color: entry.color }}>
            {entry.section}
          </p>
        ) : entry.label ? (
          <p key={index} className="me-shell__out me-shell__fact">
            <i>{entry.last ? '╰' : '├'}</i> {entry.label} <i>{'·'.repeat(Math.max(2, 10 - entry.label.length))}</i> <span>{entry.text}</span>
          </p>
        ) : entry.art ? (
          <pre key={index} className={`me-shell__out me-shell__art${entry.train && !isCalm() ? ' is-train' : ''}`}>
            {entry.text}
          </pre>
        ) : entry.rule ? (
          <p key={index} className="me-shell__out me-shell__rule" aria-hidden="true">
            {'-'.repeat(200)}
          </p>
        ) : (
          <p key={index} className={`me-shell__out me-shell__text${entry.error ? ' is-error' : ''}`}>
            {ansi(entry.text).map(({ text, color, bold, dim }, part) => (
              <span key={part} data-ansi={color} className={bold ? 'is-bold' : dim ? 'is-dim' : undefined}>
                {text}
              </span>
            ))}
          </p>
        ),
      )}
    </div>
  )
}

/*
 * The intro as a terminal session: `whoami`, `cat about.txt` (the bio),
 * `ls interests/`. Each command is typed at the prompt, then it collapses to
 * one line with its output under it, and the next follows. What is typed
 * meanwhile waits its turn. Until the Nerd
 * Font is there only the cursor shows (no boxes where the glyphs go); with
 * fewer motions it is all there at once. Focus it and it is a real one
 * (lib/shell.js): the typing itself goes into an unseen field over the line,
 * so phones' keyboards work too. `rm -rf /` does what it says (lib/rmRf.js).
 */
export default function Terminal() {
  const { t, i18n } = useTranslation('card')
  const navigate = useNavigate()
  const { prefs, setPrefs } = useAccountSettings()
  const box = useRef(null)
  const field = useRef(null)
  const scroller = useRef(null)
  const animate = !isCalm()
  const language = i18n.language

  const words = t('interests', { returnObjects: true })
  const interests = useMemo(() => (Array.isArray(words) ? words : []), [words])
  const intro = useMemo(
    () => [
      { command: COMMANDS[0], out: [{ text: 'mrkoby07' }] },
      { command: COMMANDS[1], out: [{ text: t('bio') }] },
      { command: COMMANDS[2], out: [{ names: interests.map((name) => ({ name, dir: true, icon: '\uf115' })) }] },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [language],
  )
  const shell = useMemo(
    () =>
      createShell({
        files: filesFor(t, interests),
        home: HOME,
        start: SITE,
        user: 'mrkoby07',
        needs: NEEDS,
        fortunes: FORTUNES,
        // In the groups and colours of my own fastfetch.
        about: [
          ['System', '#00afff', [['OS', SOFTWARE.os], ['Kernel', SOFTWARE.kernel]]],
          ['Desktop', '#00d7af', [['DE', `${SOFTWARE.desktop} ${SOFTWARE.plasma}`], ['WM', SOFTWARE.wm], ['Theme', SOFTWARE.theme], ['Icons', SOFTWARE.icons]]],
          ['Hardware', '#ff8700', [['CPU', SOFTWARE.processors], ['GPU', SOFTWARE.graphics]]],
        ].flatMap(([section, color, facts]) => [{ section, color }, ...facts.map(([label, text], index) => ({ label, text, last: index === facts.length - 1 }))]),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [language],
  )

  // Where the intro is: step index and how much of its command is typed.
  const [ready, setReady] = useState(false)
  const [step, setStep] = useState(animate ? 0 : COMMANDS.length)
  const [typed, setTyped] = useState(0)
  const [clock, setClock] = useState(() => new Date())
  const [opened] = useState(clock)
  // The session after it.
  const [past, setPast] = useState([])
  const [introGone, setIntroGone] = useState(false)
  const [line, setLine] = useState('')
  const [caret, setCaret] = useState(0)
  const [focused, setFocused] = useState(false)
  const back = useRef(0) // how far ↑ went
  const count = useRef(0)
  const [wiping, setWiping] = useState(false)
  // Lines entered while something was still running: they run after it, as in any terminal.
  const ahead = useRef([])
  const atEnd = useRef(true)

  useEffect(() => {
    let alive = true
    const loaded = document.fonts?.load?.('1em "JetBrainsMono Nerd Font Mono"') ?? Promise.resolve()
    Promise.race([loaded, new Promise((resolve) => setTimeout(resolve, 2000))]).then(() => alive && setReady(true))
    const timer = setInterval(() => setClock(new Date()), 1000)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    if (!ready || step >= COMMANDS.length) return undefined
    const command = COMMANDS[step]
    const timer =
      typed < command.length
        ? setTimeout(() => setTyped((value) => value + 1), 55 + Math.random() * 65)
        : setTimeout(() => {
            setStep((value) => value + 1)
            setTyped(0)
          }, 420)
    return () => clearTimeout(timer)
  }, [ready, step, typed])

  const print = useCallback((entry) => {
    count.current += 1
    const id = count.current
    setPast((entries) => {
      const last = entries.at(-1)
      // More output of the command before.
      if (entry.command === undefined && last) return [...entries.slice(0, -1), { ...last, out: [...last.out.filter((line) => !line.live), ...entry.out] }]
      return [...entries, { id, ...entry }].slice(-MOST)
    })
  }, [])

  // The end stays in view, unless someone scrolled up to read; typing goes back to it.
  useLayoutEffect(() => {
    if (atEnd.current) scroller.current.scrollTop = scroller.current.scrollHeight
  }, [past, line, introGone, wiping])

  // Hit by a snowball (lib/snowSplash.js).
  useEffect(() => {
    const element = box.current
    const onSnow = () => print({ command: '*splat*', valid: false, out: [{ text: 'fish: Unknown command: *splat*', error: true }] })
    element.addEventListener('snowball', onSnow)
    return () => element.removeEventListener('snowball', onSnow)
  }, [print])

  const write = (text, at = text.length) => {
    atEnd.current = true
    setLine(text)
    setCaret(at)
    // The field gets the text with the next paint, then the caret.
    requestAnimationFrame(() => field.current?.setSelectionRange(at, at))
  }

  /* `aptt`: line by line, and the site has an update too: its futuristic look (lib/future.js). */
  const update = async (fortune) => {
    setWiping(true)
    const wait = (ms) => (isCalm() ? null : new Promise((resolve) => setTimeout(resolve, ms)))
    const fresh = !isFuture()
    for (const entry of aptt({ fresh, fortune: fresh ? "Welcome to the future. It's gone when you reload, unless you find the switch that keeps it." : fortune })) {
      print({ out: [entry] })
      if (entry.arrive) {
        await arrive(box.current, isCalm())
        setPrefs({ future: { ...prefs.future, unlocked: true } })
      }
      await wait((entry.wait ?? 90) * (0.7 + Math.random() * 0.6))
    }
    setWiping(false)
    setTimeout(() => field.current?.focus({ preventScroll: true }))
  }
  const isFuture = () => prefs.future.on || isVisiting()

  const enter = (text) => {
    const { out, effect } = shell.run(text)
    back.current = 0
    if (effect?.type === 'clear') {
      setIntroGone(true)
      setPast([])
      return
    }
    print({ command: text, valid: shell.known(text.trim().split(/\s+/)[0]), out })
    if (effect?.type === 'reload') window.location.reload()
    if (effect?.type === 'exit') {
      // A page may only close a tab that a page has opened.
      window.close()
      setTimeout(() => print({ out: [{ text: `${text.trim()}: you opened this tab yourself, so the browser won't let me close it. Ctrl+W does.` }] }), 400)
    }
    if (effect?.type === 'open') window.open(effect.url, '_blank', 'noopener')
    if (effect?.type === 'update') update(effect.fortune)
    if (effect?.type === 'wipe') {
      ahead.current = []
      setWiping(true)
      import('../lib/rmRf.js')
        .then(({ rmRf }) => rmRf({ ...effect, terminal: box.current, navigate, lastWords: t('terminal.cat'), print: (text, error) => print({ out: [{ text, error }] }) }))
        .finally(() => {
          setWiping(false)
          setTimeout(() => field.current?.focus({ preventScroll: true }))
        })
    }
  }

  const done = step >= intro.length
  const suggestion = shell.suggest(line)
  useEffect(() => {
    if (!done) return
    for (const text of ahead.current.splice(0)) enter(text)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done])

  const onKeyDown = (event) => {
    const { key } = event
    const control = event.ctrlKey && !event.altKey && !event.metaKey
    const letter = control ? key.toLowerCase() : ''
    if (event.nativeEvent.isComposing) return
    if (!done || wiping) {
      if (key === 'Enter') ahead.current.push(line)
      if (letter === 'c') ahead.current = []
      if (key === 'Enter' || letter === 'c') write('')
      else if (key !== 'Tab' || !line) return
      event.preventDefault()
      return
    }
    if (key === 'Enter') {
      enter(line)
      write('')
    }
    // On an empty line Tab goes on to the next thing on the page, as everywhere.
    else if (key === 'Tab' && !event.shiftKey && line.trim()) {
      const { line: next, options } = shell.complete(line.slice(0, caret))
      if (options.length) print({ command: line, valid: shell.known(line.trim().split(/\s+/)[0]), out: [{ names: options }] })
      write(next + line.slice(caret), next.length)
    } else if (key === 'ArrowUp' || key === 'ArrowDown') {
      const { history } = shell
      back.current = Math.max(0, Math.min(history.length, back.current + (key === 'ArrowUp' ? 1 : -1)))
      write(back.current ? history[history.length - back.current] : '')
    } else if (key === 'ArrowRight' && caret === line.length && suggestion) write(line + suggestion)
    else if (key === 'PageUp' || key === 'PageDown') scroller.current.scrollBy({ top: (key === 'PageUp' ? -0.8 : 0.8) * scroller.current.clientHeight })
    else if (key === 'Escape') field.current.blur()
    else if (letter === 'c' && !String(window.getSelection())) {
      print({ command: `${line}^C`, valid: false, out: [] })
      write('')
    } else if (letter === 'l') {
      setIntroGone(true)
      setPast([])
    } else if (letter === 'u') write(line.slice(caret), 0)
    else return
    event.preventDefault()
  }

  const time = formatLocal(clock, language, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  const date = formatLocal(opened, language, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
  const session = (at, typing) => (
    <>
      {intro.slice(0, at).map((entry) => (
        <Block key={entry.command} {...entry} />
      ))}
      <Prompt time={time}>
        <span className="me-shell__cmd me-shell__typed">
          {at < intro.length && intro[at].command.slice(0, typing)}
          <span className="me-shell__cursor is-on" />
        </span>
      </Prompt>
    </>
  )
  const unknown = !shell.known(line.trim().split(/\s+/)[0])

  return (
    // Clicking anywhere in it goes to the line; with text marked that waits for the next key, so it can be copied.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div
      ref={box}
      className={`me-shell${focused ? ' is-focused' : ''}`}
      tabIndex={-1}
      onClick={() => !String(window.getSelection()) && field.current.focus({ preventScroll: true })}
      onKeyDown={(event) => event.target !== field.current && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && field.current.focus({ preventScroll: true })}
      onFocus={() => setFocused(true)}
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setFocused(false)}
    >
      {/* The finished intro, unseen: the box has its final height from the start, so nothing below moves while it types. */}
      <div className="me-shell__layer me-shell__layer--ghost" aria-hidden="true">
        {session(intro.length, 0)}
      </div>
      <div
        ref={scroller}
        className="me-shell__layer me-shell__layer--live"
        onScroll={({ currentTarget: view }) => (atEnd.current = view.scrollHeight - view.scrollTop - view.clientHeight < 8)}
      >
        {!ready && (
          <p className="me-shell__line" aria-hidden="true">
            <span className="me-shell__cursor" />
          </p>
        )}
        {ready && !done && <div className="me-shell__session" aria-hidden="true">{session(step, typed)}</div>}
        {ready && done && (
          <div className="me-shell__session">
            {!introGone && intro.map((entry) => <Block key={entry.command} {...entry} />)}
            <div className="me-shell__log" role="log">
              {past.map(({ id, ...entry }) => (
                <Block key={id} {...entry} date={date} />
              ))}
            </div>
            {!wiping && <Prompt time={time} cwd={shell.cwd}>
              <span className={`me-shell__cmd me-shell__typed${unknown ? ' is-unknown' : ''}`} aria-hidden="true">
                {line.slice(0, caret)}
                <span className="me-shell__cursor">{line[caret] ?? (focused && <i>{suggestion[0]}</i>)}</span>
                {line.slice(caret + 1)}
                {focused && caret === line.length && <i>{suggestion.slice(1)}</i>}
              </span>
            </Prompt>}
          </div>
        )}
      </div>
      <input
        ref={field}
        className="me-shell__field"
        value={line}
        maxLength={300}
        aria-label={t('terminal.label')}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        onChange={(event) => {
          atEnd.current = true
          setLine(event.target.value)
          setCaret(event.target.selectionStart)
        }}
        onSelect={(event) => setCaret(event.target.selectionStart)}
        onKeyDown={onKeyDown}
      />
    </div>
  )
}
