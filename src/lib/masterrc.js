/*
 * What my masterrc prints (github.com/Master3307/masterrc, masterrc.sh and
 * install.sh), word for word and with its own colour codes, on my computer:
 * CachyOS, so cachy-update looks after pacman, the AUR and Flatpak, and what
 * isn't installed is skipped. When masterrc.sh changes, change it here.
 */

const paint = (code) => (text) => `\x1b[${code}m${text}\x1b[0m`
const [bold, dim, red, green, yellow, purple, cyan, white] = [1, 2, 31, 32, 33, 35, 36, 37].map(paint)
const [boldRed, boldGreen, boldBlue, boldPurple, boldCyan] = ['1;31', '1;32', '1;34', '1;35', '1;36'].map(paint)

/** A text with colour codes as [{ text, color, bold, dim }]; `color` is 1 (red) to 7 (white). */
export function ansi(text) {
  let style = {}
  return text.split(/\x1b\[([\d;]*)m/).flatMap((part, index) => {
    if (index % 2 === 0) return part ? [{ text: part, ...style }] : []
    for (const code of part.split(';').map(Number)) style = code === 0 ? {} : code === 1 ? { ...style, bold: true } : code === 2 ? { ...style, dim: true } : { ...style, color: code - 30 }
    return []
  })
}

const LINE = '              ----------------'
const heading = (color, title) => ({ text: color(`\n------------------------------\n${title}`), wait: 380 })
const bar = (steps, message) => {
  const text = `<${'-'.repeat(steps * 8).padEnd(24)}> ${String(Math.floor((steps * 100) / 3)).padStart(3)}%`
  return { text: `${(steps === 3 ? green : white)(text)} ${dim(`(${steps}/3)`)} ${message}`, live: steps < 3, wait: 260 }
}
const checked = (item, message) => ({ text: `${green('[✓]')} ${red(item)} ${message}` })

/** install.sh, which also updates it. `live` lines are replaced by what comes next, `wait` is how long one takes. */
export const INSTALL = [
  { text: `\n${LINE}` },
  bar(0, '~/.bash_custom — Checking for updates...'),
  checked('~/.bash_custom', 'is Up to Date.'),
  bar(1, '~/.bashrc — Checking source line...'),
  checked('~/.bashrc', 'Source line is Up to Date.'),
  { text: `\n${LINE}` },
  bar(2, 'masterrc — Checking for updates...'),
  { ...checked('masterrc', 'is Up to Date.'), wait: 0 },
  { text: '' },
  bar(3, 'All checks complete.'),
  {
    text: `\n${LINE}\nDone, checked masterrc for updates.\n... and have fun with whatever you just installed :3\n\nFeel free to try "${red('masterrc aptt')}" in a Terminal. It updates everything.\nAlso.. you can run "${red('masterrc help')}" to see all available commands.\n\nReload your shell with: ${red('source ~/.bashrc')}`,
  },
]

const info = (text) => ({ text: `\n${boldGreen('==>')} ${bold(text)}` })
const main = (text) => `\n${boldBlue('==>')} ${bold(text)}`
const ask = (text, answer) => [
  { text, live: true, wait: 700 },
  { text: `${text}${answer}` },
]
const RULE = { rule: true, wait: 0 }

/* The site is a package like any other, and this is its update (lib/future.js). `arrive`: the look comes with this line. */
const SITE_UPDATE = [
  { text: `${main('Packages:')}\n${bold('homesite')}  ${boldRed('2026-1')}  ->  ${boldGreen('2099-1')}` },
  ...ask(`\n${boldBlue('->')} ${bold('Proceed with update? [Y/n]')} `, 'y'),
  { text: main('Updating Packages...') },
  { text: `\n${boldBlue('::')} ${bold('Synchronizing package databases...')}`, wait: 300 },
  { text: `${boldBlue('::')} ${bold('Starting full system upgrade...')}\nresolving dependencies...\nlooking for conflicting packages...`, wait: 300 },
  { text: `\n${bold('Packages (1)')} homesite-2099-1` },
  ...ask(`\n${boldBlue('::')} ${bold('Proceed with installation? [Y/n]')} `, 'y'),
  ...[0, 5, 11, 16].map((done) => ({ text: `(1/1) upgrading homesite  [${'#'.repeat(done).padEnd(22, '-')}] ${String(Math.round((done * 100) / 22)).padStart(3)}%`, live: true, wait: 130 })),
  { text: `(1/1) upgrading homesite  [${'#'.repeat(22)}] 100%`, arrive: true },
]

/** `masterrc aptt`, step by step; `fresh`: the site's update isn't installed yet. */
export const aptt = ({ fresh, fortune }) => [
  heading(purple, 'Updating Masterrc...'),
  ...INSTALL,
  heading(white, 'Updating cachy...'),
  { ...info('Looking for updates...'), wait: 700 },
  ...(fresh ? SITE_UPDATE : [info('No update available')]),
  info('No orphan package found'),
  info('No Flatpak unused package found'),
  info('No old or uninstalled cached package found'),
  info('No pending kernel update found'),
  heading(cyan, 'Refreshing Snap...'),
  { text: '\nAll snaps up to date.' },
  heading(red, 'Updating Appman Apps...'),
  { text: '', wait: 0 },
  RULE,
  { text: ` >> ${boldBlue('START OF ALL PROCESSES')} << `, wait: 300 },
  RULE,
  { text: ' No apps to update here!' },
  RULE,
  { text: ' Check for updates in modules...', wait: 300 },
  RULE,
  { text: ` >> ${boldBlue('END OF ALL PROCESSES')} << `, wait: 0 },
  RULE,
  heading(boldCyan, 'Upgrading Shelly...'),
  { text: '\nUpgrading all selected package backends...', wait: 400 },
  { text: 'Everything is up to date.' },
  { text: purple('\n\nUpdated Everything, Enjoy :D\nHave a fortune :3') },
  { text: `\n${sheep(fortune)}`, art: true },
]

/** `cowsay -f sheep`. */
export function sheep(words) {
  const lines = words.match(/\S.{0,38}(?=\s|$)|\S{1,39}/g) ?? ['']
  const wide = Math.max(...lines.map((line) => line.length))
  const edges = (index) => (lines.length === 1 ? '<>' : index === 0 ? '/\\' : index === lines.length - 1 ? '\\/' : '||')
  return [
    ` ${'_'.repeat(wide + 2)}`,
    ...lines.map((line, index) => `${edges(index)[0]} ${line.padEnd(wide)} ${edges(index)[1]}`),
    ` ${'-'.repeat(wide + 2)}`,
    '  \\',
    '   \\',
    '       __',
    "      UooU\\.'@@@@@@`.",
    '      \\__/(@@@@@@@@@@)',
    '           (@@@@@@@@)',
    "           `YY~~~~YY'",
    '            ||    ||',
  ].join('\n')
}

const DOCS = paint(34)('https://masterrc-docs.master3307.org')
const row = (name, dots, about) => `  ${green(name)} ${dots} ${about}`

export const HELP = `\n${boldBlue('(Main) MasterRC commands:')}
${[
  row('help', ' . . . . . . . .', 'Show this help message'),
  row('welcome', '. . . . . . .', 'Show welcome message'),
  row('aptt', ' . . . . . . . .', 'Update everything (APT, Flatpak, Discord, etc.)'),
  row('masterrc', ' . . . . . .', 'Update/Reinstall masterrc'),
  row('feature', '. . . . . . .', 'Install additional features like fortune and nerdfetch'),
  row('dotfiles', ' . . . . . .', 'Pick and install my dotfiles, apps and KDE setup (also: dotfiles list / status / revert)'),
  '',
  row('ugit', ' . . . . . . . .', 'Quick GitHub upload (git add, commit, push)'),
  row('megit', '. . . . . . . .', 'Quick GitHub merge (git checkout master, merge dev, pull, push, checkout dev)'),
  row('discord-update', ' . . .', `Updates Discord in ${red('Debian')} Systems`),
  row('discord-install', '. . .', `Install Discord in ${red('Debian')} Systems`),
  row('hack-install', ' . . . .', 'Install cmatrix and btop (hacker mode)'),
  row('uninstall', '. . . . . .', 'Uninstall masterrc'),
].join('\n')}

${red('(Some) Advanced commands:')}
${[
  row('install-uia', ' . . . . . . . .', 'Install Upload Internet Archive (only run once.)'),
  row('update-uia', '. . . . . . . .', 'Update Upload Internet Archive'),
  row('uninstall-uia', '. . . .', 'Uninstall Upload Internet Archive'),
  row('setup-uia', ' . . . . . . . .', 'Setup Upload Internet Archive for the first time'),
  row('uia', '. . . . . . . . .', 'Upload Internet Archive (requires setup)'),
].join('\n')}

For more info, visit the docs: ${paint(34)('https://masterrc-docs.master3307.org/usage')}`

/** The commands that only print something. */
export const SAYS = {
  feature: `\nFeatures already installed, run ${purple('welcome')} to see what it is :3`,
  'discord-update': '',
  'discord-install': `discord-install only works on ${red('Debian')}-based systems (apt).`,
}
/* These would change a real computer. */
export const REAL_ONLY = ['dotfiles', 'hack-install', 'install-uia', 'megit', 'setup-uia', 'ugit', 'uia', 'uninstall', 'uninstall-uia', 'update-uia']
export const unknown = (command) => `Unknown command: ${command}\n\ntry ${red('masterrc help')}\nor visit the docs: ${DOCS}`
export const welcome = (user) => `${red('-')} ${yellow('Welcome to the Terminal')} ${boldPurple(user)} ${red('-')}\n${cyan('What magical thing might you do today?')}`
