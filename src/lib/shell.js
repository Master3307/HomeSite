/*
 * The shell behind the terminal on /card (components/Terminal.jsx): a small
 * file system in memory and the usual commands for it. Nothing here touches
 * the page or a server; what a command wants from the page comes back as
 * `effect` ({ type: 'clear' | 'exit' | 'open' | 'reload' | 'update' | 'wipe' }). Its messages are
 * those of the real programs, so they aren't translated. The programs are
 * files in /usr/bin (and /bin, the same folder), so they can be deleted too;
 * when what `needs` names is gone after a command, that's a 'wipe'.
 */

import * as masterrc from './masterrc.js'

const dir = (entries) => new Map(Object.entries(entries).map(([name, value]) => [name, typeof value === 'string' ? value : dir(value)]))
const isDir = (node) => node instanceof Map

/* My fish aliases: `ls` is eza with icons, la and ll come with fish, and the typos I make. */
const ALIASES = { la: ['ls', '-lAh'], ll: ['ls', '-lh'], celar: ['clear'], claer: ['clear'], pamcan: ['pacman'], close: ['exit'], logout: ['exit'], quit: ['exit'], refresh: ['reload'], updates: ['aptt'], upgrades: ['aptt'] }
/* The icon eza draws for a file or folder (Nerd Font). */
const ICONS = { conf: '\u{f107b}', css: '\ue749', db: '\uf1c0', env: '\uf462', fish: '\uf489', git: '\ue5fb', html: '\uf13b', jpg: '\uf1c5', js: '\ue74e', json: '\ue60b', jsx: '\ue7ba', LICENSE: '\uf02d', log: '\uf18d', md: '\uf48a', mp3: '\uf001', png: '\uf1c5', sh: '\uf489', ts: '\ue628', txt: '\uf15c', webp: '\uf1c5' }
const icon = (name, node) => (isDir(node) ? (name === '.git' ? ICONS.git : node.size ? '\ue5ff' : '\uf115') : (ICONS[name.split('.').at(-1)] ?? '\uf15b'))
/* Part of the shell itself; every other command is a file. */
const BUILTIN = ['cd', 'echo', 'exit', 'help', 'history', 'pwd', 'reload', 'welcome']
const CAT = '   /\\_/\\\n  ( o.o )\n   > ^ <'
const TRAIN = '    ( )  ( )   ( )\n  ( )\n _||____   /\\_/\\   __________  __________\n|  __  |__( o.o )_|  ::  :: ||  ::  :: |\n|_|  |_|___> ^ <__|_________||_________|\n  (O)(O)   (O)(O)    (O)  (O)   (O)  (O)'
const weight = (node) => {
  if (isDir(node)) return '-'
  const bytes = new TextEncoder().encode(node).length
  return bytes < 1000 ? String(bytes) : `${(bytes / 1000).toFixed(1)}k`
}
const copy = (node) => (isDir(node) ? new Map([...node].map(([name, child]) => [name, copy(child)])) : node)

/* The words of a line as a shell reads them: quotes, backslashes, and && ; > >> on their own. */
export function words(line) {
  const out = []
  let word = null
  let quote = null
  const end = () => {
    if (word !== null) out.push({ text: word })
    word = null
  }
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i]
    if (quote) {
      if (char === quote) quote = null
      else word += char
    } else if (char === '"' || char === "'") {
      quote = char
      word ??= ''
    } else if (char === '\\' && i + 1 < line.length) {
      word = (word ?? '') + line[(i += 1)]
    } else if (/\s/.test(char)) {
      end()
    } else {
      const operator = /^(&&|;|>>|>)/.exec(line.slice(i))?.[0]
      if (operator) {
        end()
        out.push({ operator })
        i += operator.length - 1
      } else word = (word ?? '') + char
    }
  }
  end()
  return out
}

const LONG = { recursive: 'r', force: 'f', verbose: 'v', all: 'a', parents: 'p', 'no-preserve-root': 'N', 'preserve-root': 'P' }

/* -rf, -r -f, --recursive … into a set of letters; the rest are the files. */
function options(args) {
  const flags = new Set()
  const files = []
  let only = false
  for (const arg of args) {
    if (only || !arg.startsWith('-') || arg === '-') files.push(arg)
    else if (arg === '--') only = true
    else if (arg.startsWith('--')) flags.add(LONG[arg.slice(2)] ?? arg)
    else for (const letter of arg.slice(1)) flags.add(letter === 'R' ? 'r' : letter)
  }
  return { flags, files }
}

export function createShell({ files, home, start, user, about = [], needs = { site: [start] }, fortunes = [], random = Math.random }) {
  const root = new Map()
  // The system as it was at the start.
  const reset = () => {
    root.clear()
    for (const [name, node] of dir(files)) root.set(name, node)
    const usr = root.get('usr') ?? root.set('usr', new Map()).get('usr')
    usr.set('bin', new Map(Object.keys(COMMANDS).filter((name) => !BUILTIN.includes(name)).sort().map((name) => [name, `\u007fELF (${name})`])))
    // As on Arch: one folder with two names.
    root.set('bin', usr.get('bin'))
    if (usr.has('lib')) root.set('lib', usr.get('lib'))
    cwd = start
    before = start
  }
  const history = []
  let cwd
  let before

  const absolute = (path) => {
    const full = path === '~' || path.startsWith('~/') ? home + path.slice(1) : path.startsWith('/') ? path : `${cwd}/${path}`
    const parts = []
    for (const part of full.split('/')) {
      if (part === '..') parts.pop()
      else if (part && part !== '.') parts.push(part)
    }
    return `/${parts.join('/')}`
  }
  const at = (path) => {
    let node = root
    for (const part of absolute(path).split('/').filter(Boolean)) {
      node = isDir(node) ? node.get(part) : undefined
      if (node === undefined) return undefined
    }
    return node
  }
  const place = (path) => {
    const full = absolute(path)
    const cut = full.lastIndexOf('/')
    return { folder: at(full.slice(0, cut) || '/'), name: full.slice(cut + 1), full }
  }
  // Whether `path` is `other` or a folder around it.
  const holds = (path, other) => path === '/' || other === path || other.startsWith(`${path}/`)
  const entry = (name, node) => ({ name, dir: isDir(node), icon: icon(name, node), size: weight(node) })
  const names = (node, hidden) =>
    [...node.keys()]
      .filter((name) => hidden || !name.startsWith('.'))
      .sort((a, b) => a.localeCompare(b))
      .map((name) => entry(name, node.get(name)))
  // * and *.txt in the last part of a path.
  const spread = (word) => {
    const cut = word.lastIndexOf('/') + 1
    const pattern = word.slice(cut)
    const folder = at(word.slice(0, cut) || '.')
    if (!pattern.includes('*') || !isDir(folder)) return [word]
    const parts = pattern.split('*')
    const fits = ({ name }) => {
      let from = parts[0].length
      if (!name.startsWith(parts[0])) return false
      for (const part of parts.slice(1, -1)) {
        const found = name.indexOf(part, from)
        if (found < 0) return false
        from = found + part.length
      }
      return name.length - from >= parts.at(-1).length && name.endsWith(parts.at(-1))
    }
    const found = names(folder, pattern.startsWith('.')).filter(fits)
    return found.length ? found.map(({ name }) => word.slice(0, cut) + name) : [word]
  }

  const text = (value) => ({ text: value })
  const fail = (value) => ({ text: value, error: true })
  const MISSING = 'No such file or directory'

  function move(command, args) {
    const { flags, files: list } = options(args)
    if (list.length < 2) return [fail(`${command}: missing ${list.length ? 'destination ' : ''}file operand`)]
    const target = list.pop()
    const into = isDir(at(target))
    if (list.length > 1 && !into) return [fail(`${command}: target '${target}' is not a directory`)]
    return list.flatMap((path) => {
      const node = at(path)
      const from = place(path)
      const to = into ? { folder: at(target), name: from.name, full: absolute(`${target}/${from.name}`) } : place(target)
      if (node === undefined) return [fail(`${command}: cannot stat '${path}': ${MISSING}`)]
      if (!isDir(to.folder) || !to.name) return [fail(`${command}: cannot create '${target}': ${MISSING}`)]
      if (from.full === to.full) return [fail(`${command}: '${path}' and '${target}' are the same file`)]
      if (command === 'cp' && isDir(node) && !flags.has('r') && !flags.has('a')) return [fail(`cp: -r not specified; omitting directory '${path}'`)]
      if (isDir(node) && holds(from.full, to.full)) return [fail(`${command}: cannot ${command === 'mv' ? 'move' : 'copy'} '${path}' to a subdirectory of itself`)]
      if (command === 'mv' && holds(from.full, cwd)) return [fail(`mv: cannot move '${path}': Device or resource busy`)]
      to.folder.set(to.name, command === 'cp' ? copy(node) : node)
      if (command === 'mv') from.folder.delete(from.name)
      return []
    })
  }

  /* All files there are, each once. */
  function walk(node = root, path = '', seen = new Set()) {
    if (!isDir(node)) return [path]
    if (seen.has(node)) return []
    seen.add(node)
    return [...node].flatMap(([name, child]) => walk(child, `${path}/${name}`, seen))
  }

  /* What's no longer there of `needs`: { site, system }, or null if it all is. */
  function missing() {
    const gone = (paths = []) => paths.some((path) => !at(path)?.size)
    const [site, system] = [gone(needs.site), gone(needs.system)]
    return site || system ? { site, system } : null
  }

  function tree(node, indent = '') {
    const list = names(node, false)
    return list.flatMap(({ name, icon: glyph, dir: folder }, index) => {
      const last = index === list.length - 1
      return [`${indent}${last ? '└── ' : '├── '}${glyph} ${name}`, ...(folder ? tree(node.get(name), indent + (last ? '    ' : '│   ')) : [])]
    })
  }

  /* The address of the repo `path` lies in, from its .git/config. */
  function origin(path) {
    for (let full = absolute(path); full; full = full.slice(0, full.lastIndexOf('/'))) {
      const url = /url = (\S+)/.exec(at(`${full}/.git/config`) ?? '')?.[1]
      if (url) return url
    }
    return null
  }

  function remove(args) {
    const { flags, files: list } = options(args)
    if (!list.length) return flags.has('f') ? [] : [fail('rm: missing operand')]
    return list.flatMap((path) => {
      const node = at(path)
      const { folder, name, full } = place(path)
      if (full === '/' && !flags.has('r')) return [fail("rm: cannot remove '/': Is a directory")]
      if (full === '/' && flags.has('P')) return [fail("rm: it is dangerous to operate recursively on '/'")]
      if (full === '/') {
        root.clear()
        return []
      }
      if (/(^|\/)\.\.?\/?$/.test(path)) return [fail(`rm: refusing to remove '.' or '..' directory: skipping '${path}'`)]
      if (node === undefined) return flags.has('f') ? [] : [fail(`rm: cannot remove '${path}': ${MISSING}`)]
      if (isDir(node) && !flags.has('r')) return [fail(`rm: cannot remove '${path}': Is a directory`)]
      folder.delete(name)
      if (holds(full, cwd)) cwd = place(full).full.replace(/\/[^/]*$/, '') || '/'
      return flags.has('v') ? [text(`removed '${path}'`)] : []
    })
  }

  const quote = () => fortunes[Math.floor(random() * fortunes.length)] ?? ['No fortune today.', user]

  const COMMANDS = {
    // The page prints masterrc's steps one by one (lib/masterrc.js).
    aptt: () => ({ effect: { type: 'update', fortune: quote()[0] } }),
    cat: (args) =>
      args.length
        ? args.map((path) => {
            const node = at(path)
            if (node === undefined) return fail(`cat: ${path}: ${MISSING}`)
            return isDir(node) ? fail(`cat: ${path}: Is a directory`) : text(node)
          })
        : [{ text: `${CAT}\n    meow`, art: true }],
    catsay: (args) => {
      const lines = (args.join(' ') || 'feed me').match(/\S.{0,34}(?=\s|$)|\S{1,35}/g)
      const wide = Math.max(...lines.map((line) => line.length))
      return [{ text: ` ${'_'.repeat(wide + 2)}\n${lines.map((line) => `| ${line.padEnd(wide)} |`).join('\n')}\n ${'‾'.repeat(wide + 2)}\n    \\\n${CAT.replace(/^/gm, '   ')}`, art: true }]
    },
    cd: ([path = '~']) => {
      const target = path === '-' ? before : absolute(path)
      const node = at(target)
      if (!isDir(node)) return [fail(`cd: ${node === undefined ? 'The directory' : ''} '${path}' ${node === undefined ? 'does not exist' : 'is not a directory'}`.replace('  ', ' '))]
      before = cwd
      cwd = target
      return []
    },
    clear: () => ({ effect: { type: 'clear' } }),
    cp: (args) => move('cp', args),
    date: () => [text(new Date().toString().replace(/ \(.*/, ''))],
    echo: (args) => [text(args.join(' '))],
    exit: () => ({ effect: { type: 'exit' } }),
    fastfetch: () => about,
    fortune: () => {
      const [words, from] = quote()
      return [text(`${words}\n    — ${from}`)]
    },
    git: ([command, ...rest]) => {
      const url = origin('.')
      if (command === 'blame') return [text('It was the cat.')]
      if (!url) return [fail('fatal: not a git repository (or any of the parent directories): .git')]
      if (command === 'status') return [text(`On branch ${url.endsWith('/HomeSite') ? 'dev' : 'master'}\nnothing to commit, working tree clean`)]
      if (command === 'remote') return [text(rest.includes('-v') ? `origin  ${url} (fetch)\norigin  ${url} (push)` : 'origin')]
      if (command === 'push') return [fail(`remote: Permission to ${url.split('/').slice(-2).join('/')}.git denied to you. Nice try.`)]
      return [fail(`git: '${command ?? ''}' doesn't work in here. The real one: ${url} (open .)`)]
    },
    help: () => [text(`${Object.keys(COMMANDS).filter(known).join('  ')}\nMy repos are in ~/Projects/git-repos; \`open\` shows a repo or file on GitHub.\nTab completes, → takes the grey suggestion, ↑ and ↓ go through what you typed, Ctrl+L clears, Esc leaves.\nPlease don't run rm -rf /, and leave the data folder alone.`)],
    history: () => [text(history.map((line, index) => `${String(index + 1).padStart(4)}  ${line}`).join('\n'))],
    ls: (args) => {
      const { flags, files: list } = options(args)
      const paths = list.length ? list : ['.']
      return paths.flatMap((path) => {
        const node = at(path)
        if (node === undefined) return [fail(`ls: cannot access '${path}': ${MISSING}`)]
        const found = isDir(node) ? names(node, flags.has('a') || flags.has('A')) : [entry(path, node)]
        if (!found.length) return paths.length > 1 ? [text(`${path}:`)] : []
        return [...(paths.length > 1 && isDir(node) ? [text(`${path}:`)] : []), { names: found, long: flags.has('l'), header: flags.has('l') && flags.has('h') }]
      })
    },
    make: (args) => [args.join(' ') === 'me a sandwich' ? text('What? Make it yourself.') : fail(`make: *** No rule to make target '${args[0] ?? 'all'}'.  Stop.`)],
    masterrc: ([command = 'help']) => {
      if (['aptt', 'updates', 'upgrades'].includes(command)) return COMMANDS.aptt()
      if (command === 'help') return [text(masterrc.HELP)]
      if (command === 'masterrc') return masterrc.INSTALL.filter((entry) => !entry.live)
      if (command === 'welcome') return COMMANDS.welcome()
      if (Object.hasOwn(masterrc.SAYS, command)) return masterrc.SAYS[command] ? [text(masterrc.SAYS[command])] : []
      return [text(masterrc.REAL_ONLY.includes(command) ? `masterrc ${command} changes a real computer, so not in here. To get it: ${origin(`${home}/Projects/git-repos/masterrc`) ?? 'GitHub'}` : masterrc.unknown(command))]
    },
    meow: () => [text('Meow.')],
    mkdir: (args) => {
      const { flags, files: list } = options(args)
      if (!list.length) return [fail('mkdir: missing operand')]
      return list.flatMap((path) => {
        if (at(path) !== undefined) return flags.has('p') ? [] : [fail(`mkdir: cannot create directory '${path}': File exists`)]
        let folder = root
        const parts = absolute(path).split('/').filter(Boolean)
        for (const [index, part] of parts.entries()) {
          if (!folder.has(part)) {
            if (index < parts.length - 1 && !flags.has('p')) return [fail(`mkdir: cannot create directory '${path}': ${MISSING}`)]
            folder.set(part, new Map())
          }
          folder = folder.get(part)
          if (!isDir(folder)) return [fail(`mkdir: cannot create directory '${path}': Not a directory`)]
        }
        return []
      })
    },
    mv: (args) => move('mv', args),
    open: ([path]) => {
      const node = path === undefined ? undefined : at(path)
      if (node === undefined) return [fail(path === undefined ? 'open: which file?' : `open: ${path}: ${MISSING}`)]
      if (isDir(node)) return node.has('.git') ? { effect: { type: 'open', url: origin(path) } } : [fail(`open: ${path}: Is a directory`)]
      return /^https:\/\/\S+$/.test(node) ? { effect: { type: 'open', url: node } } : [text(node)]
    },
    pacman: () => [fail('error: you cannot perform this operation unless you are root.')],
    pwd: () => [text(cwd)],
    reload: () => ({ effect: { type: 'reload' } }),
    rm: remove,
    sl: () => [{ text: TRAIN, art: true, train: true }],
    sudo: (args) => {
      if (args.join(' ') === 'make me a sandwich') return [text('Okay.')]
      if ((ALIASES[args[0]]?.[0] ?? args[0]) === 'pacman') return [text(' there is nothing to do')]
      return args.length ? execute(args) : [fail('usage: sudo command')]
    },
    touch: (args) =>
      args.flatMap((path) => {
        const { folder, name } = place(path)
        if (!isDir(folder)) return [fail(`touch: cannot touch '${path}': ${MISSING}`)]
        if (name && !folder.has(name)) folder.set(name, '')
        return []
      }),
    tree: ([path = '.']) => {
      const node = at(path)
      return [isDir(node) ? { text: [path, ...tree(node)].join('\n'), art: true } : fail(`tree: ${path}: ${node === undefined ? MISSING : 'Not a directory'}`)]
    },
    uname: () => [text('Linux')],
    vim: () => [text("Not in here. You'd never find the way out.")],
    welcome: () => [...about, text(''), ...COMMANDS.fortune(), text(`\n${masterrc.welcome(user)}`)],
    whoami: () => [text(user)],
  }
  function known(name) {
    const command = Object.hasOwn(ALIASES, name) ? ALIASES[name][0] : name.replace(/^(\/usr)?\/bin\//, '')
    return Object.hasOwn(COMMANDS, command) && (BUILTIN.includes(command) || at(`/usr/bin/${command}`) !== undefined)
  }

  const execute = ([name, ...args]) => {
    if (!known(name)) return [fail(name.includes('/') && at(name) !== undefined ? `fish: Unknown command. '${name}' exists but is not an executable file.` : `fish: Unknown command: ${name}`)]
    return Object.hasOwn(ALIASES, name) ? execute([...ALIASES[name], ...args]) : COMMANDS[name.replace(/^.*\//, '')](args)
  }
  reset()

  /* One command, with its output into a file if it says so. */
  function step(parts) {
    const arrow = parts.findIndex((part) => part.operator)
    const line = (arrow < 0 ? parts : parts.slice(0, arrow)).flatMap((part) => spread(part.text))
    const all = walk()
    const result = line.length ? execute(line) : []
    const lost = missing()
    if (lost) {
      const gone = all.filter((path) => at(path) === undefined)
      reset()
      return { out: [], effect: { type: 'wipe', ...lost, files: gone } }
    }
    const { effect, out = [] } = Array.isArray(result) ? { out: result } : result
    if (arrow < 0 || effect) return { out, effect }
    const path = parts[arrow + 1]?.text
    const { folder, name } = place(path ?? '')
    if (!path || !isDir(folder) || isDir(folder.get(name)) || !name) return { out: [fail(`fish: can't write to '${path ?? ''}'`)] }
    const written = out.filter((entry) => !entry.error).map((entry) => entry.names?.map((item) => item.name).join('\n') ?? [entry.section, entry.label, entry.text].filter(Boolean).join(' '))
    // Colours stay in the terminal.
    folder.set(name, [...(parts[arrow].operator === '>>' && folder.get(name) ? [folder.get(name)] : []), ...written].join('\n').replace(/\x1b\[[\d;]*m/g, ''))
    return { out: out.filter((entry) => entry.error) }
  }

  return {
    get cwd() {
      return cwd
    },
    history,
    known,
    /* What fish would write in grey after `line`: the rest of the last command that began like it. */
    suggest: (line) => (line.trim() ? (history.findLast((entry) => entry.startsWith(line) && entry !== line) ?? '').slice(line.length) : ''),
    /* Runs a line: what it printed, and what it wants from the page. */
    run(line) {
      const out = []
      if (line.trim() && history.at(-1) !== line) history.push(line)
      let parts = []
      for (const part of [...words(line), { operator: ';' }]) {
        if (part.operator !== ';' && part.operator !== '&&') {
          parts.push(part)
          continue
        }
        const result = parts.length ? step(parts) : { out: [] }
        out.push(...result.out)
        if (result.effect) return { out, effect: result.effect }
        if (part.operator === '&&' && result.out.some((entry) => entry.error)) break
        parts = []
      }
      return { out }
    },
    /* Tab: the line with what is certain filled in, and the choices if that was nothing. */
    complete(line) {
      const head = /^(?:.*(?:&&|;))?\s*(?:sudo\s+)?/.exec(line)[0]
      const first = !/\s/.test(line.slice(head.length))
      const word = /(?:\\.|[^\s\\])*$/.exec(line)[0]
      const cut = word.lastIndexOf('/') + 1
      const typed = word.slice(cut).replace(/\\(.)/g, '$1')
      const folder = at(word.slice(0, cut).replace(/\\(.)/g, '$1') || '.')
      const all = first && !cut ? Object.keys(COMMANDS).filter(known).map((name) => ({ name })) : isDir(folder) ? names(folder, typed.startsWith('.')) : []
      const onlyDirs = /^cd\s/.test(line.slice(head.length))
      const found = all.filter((entry) => entry.name.startsWith(typed) && (!onlyDirs || entry.dir))
      if (!found.length) return { line, options: [] }
      let shared = found[0].name
      for (const { name } of found) while (!name.startsWith(shared)) shared = shared.slice(0, -1)
      const end = found.length > 1 ? '' : found[0].dir ? '/' : ' '
      const next = line.slice(0, line.length - word.length) + word.slice(0, cut) + shared.replace(/[\s\\'"&;>*]/g, '\\$&') + end
      return { line: next, options: next === line ? found : [] }
    },
  }
}
