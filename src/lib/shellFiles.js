import { LINKS, SETUP, SOFTWARE } from '../data/links.js'

/*
 * What there is to find in the terminal on /card: this site's folder, some
 * of my public repos (their own words, shortened; the other files lead to
 * GitHub with `open`) and enough of a system to delete. Only what's public
 * anyway belongs in here.
 */

export const HOME = '/home/mrkoby07'
export const REPOS = `${HOME}/Projects/git-repos`
export const SITE = `${REPOS}/HomeSite`
/* Without these the site is gone, and without those everything is. */
export const NEEDS = { site: [SITE, `${SITE}/data`], system: ['/bin', '/boot', '/etc', '/lib', '/usr', '/usr/bin', '/usr/lib'] }

const GITHUB = LINKS.find((link) => link.id === 'github').url

/* A repo: its README, and files that are links to the real ones ('folder/file' makes the folder). */
function repo(name, readme, files = [], more = {}) {
  const folder = { '.git': { HEAD: 'ref: refs/heads/master', config: `[remote "origin"]\n\turl = ${GITHUB}/${name}` }, ...(readme && { 'README.md': readme }), ...more }
  for (const path of files) {
    const parts = path.split('/')
    const file = parts.pop()
    parts.reduce((at, part) => (at[part] ??= {}), folder)[file] = `${GITHUB}/${name}/blob/HEAD/${encodeURI(path)}`
  }
  return folder
}

const repos = {
  Bongo_Cat_Spam: repo(
    'Bongo_Cat_Spam',
    '# Bongo Cat Spam\n\nSpams Bongo Cat with inputs.\n\nThis currently only works on KDE systems. Well okay it seems to also only work on my System haha. But if you want this, here it is.\n\nBy the way I do not know how to write in sh.',
    ['build/installer.sh', 'build/requirements.sh', 'build/runme.sh', 'scripts/bcat_wrapper.sh', 'unused/start_spam.sh', 'unused/stop_spam.sh'],
    { scripts: { 'spam.sh': '#!/usr/bin/env bash\nset -u\n\nSTEAM_CLASS="${1:-steam_app_3419430}"\nSPAM_KEY="${SPAM_KEY:-a}"\nSPAM_DELAY="${SPAM_DELAY:-0.005}"   # 5ms default\n\n# … and then it presses that key until the cat has had enough.' } },
  ),
  'curve-counter-simple': repo(
    'curve-counter-simple',
    '# Curve Counter Simple\n\nCounts your left and right curves on every ride: big buttons, plain words, phone anywhere.\nZählt deine Links- und Rechtskurven bei jeder Fahrt: große Knöpfe, einfache Worte, Handy egal wo.',
    ['CHANGELOG.md', 'LICENSE', 'PRIVACY.md', 'capacitor.config.ts', 'docs/curve-detection.md', 'docs/screenshots/riding.png', 'index.html', 'package.json', 'vite.config.ts'],
  ),
  'enclose.solver': repo(
    'enclose.solver',
    "# enclose.solver\n\nYou dirty cheater… Pathetic. Imagine having to cheat in a Puzzle Game\n\nSolves Enclose Horse puzzles with the site's local Clingo solver.",
    ['LICENSE', 'enclose.solver.user.js', 'screenshots/grid.png'],
  ),
  KobysFilter: repo(
    'KobysFilter',
    "# Koby's Filter\n\nA continuation of Parcew's Master Filter for Core Keeper, with more filter options, a cleaner interface, and type filtering.\n\nWork in Progress",
    ['KobysFilter.asmdef', 'LICENSE.md'],
  ),
  Master3307: repo('Master3307', "Ja Servus 👋 I'm MrKoby07! :D\n\nWelcome to my README!", ['LICENSE', 'package.json'], {
    Hi: "- 👋 Hi, I'm @Master3307\n- 👀 I'm interested in chatting\n- 🌱 I'm currently learning englisch",
  }),
  'master-music-manager': repo(
    'master-music-manager',
    '# Master Music Manager\n\nManage, tag, play and share your music library.\nFor Navidrome, Jellyfin, any OpenSubsonic server, or just a folder.',
    ['Artist A - Song A.mp3', 'Artist B - Song B.mp3', 'Dockerfile', 'LICENSE', 'brand/banner.png', 'docker-compose.yml', 'install.sh', 'package.json'],
  ),
  masterrc: repo(
    'masterrc',
    "# MasterRC\n\nMasterRC is a simple bash script that mainly updates pretty much everything on your system with one command. (Try `aptt`.)\n\nPlease review this code before you install it. Don't blame me for any damage!\nIt should be 100% safe, but you never know.",
    ['.bash_custom', 'LICENSE', 'dotfiles/files.txt', 'install.sh', 'masterrc.sh', 'mkdocs.yml', 'uninstall.sh'],
  ),
  PlaySpot: repo('PlaySpot', '# PlaySpot\n\nI am damn lazy so half of this Project comes from HomeSite (cd ../HomeSite)\n\nAlso this is *not* a real Company. Everything is purely fictional and related to a private School Project!', ['index.html']),
  TiltGuns: repo('TiltGuns', '# TiltGuns\n\nEnable a Card Tilt effect on guns.lol pages.', ['LICENSE', 'tiltguns.user.js']),
  wallpapers: repo('wallpapers', null, ['4kWallpapers/jinx-graffiti-1920x1080-19975.jpg', '4kWallpapers/tropical-beach-5120x2880-14811.jpg', '4kWallpapers/your-name-shooting-7680x4320-14938.jpg', 'Cachy/Cachy_Topography0.jpg', 'Cachy/Cachy_TopographyDark.jpg', 'OldOnes/Retro.webp', 'OldOnes/city.png', 'Stardew Expanded/Ice Fishing Frenzy 1920x1080.png', 'Stardew Expanded/The Little Wizard 1920x1080.png']),
}

/* What `fortune` says: from my own READMEs and descriptions. */
export const FORTUNES = [
  ['You dirty cheater… Pathetic. Imagine having to cheat in a Puzzle Game', 'enclose.solver'],
  ['I am damn lazy so half of this Project comes from here', 'PlaySpot'],
  ['Well okay it seems to also only work on my System haha.', 'Bongo_Cat_Spam'],
  ['By the way I do not know how to write in sh.', 'Bongo_Cat_Spam'],
  ["Please review this code before you install it. Don't blame me for any damage!", 'masterrc'],
  ['It should be 100% safe, but you never know.', 'masterrc'],
  ['I use a lot of AI, sorry.', 'masterrc'],
  ['Manages Music for myself only. Might make it Public some day.', 'MusicManager'],
  ['My Wallpaper Collection (mostly unused)', 'wallpapers'],
  ["I'm currently learning englisch", 'Master3307'],
]

/* Which of them go with my interests, in the order of card.json. */
const RELATED = [['KobysFilter', 'Bongo_Cat_Spam'], ['KobysFilter'], ['masterrc'], ['master-music-manager'], [], ['wallpapers']]

export function filesFor(t, interests) {
  const parts = SETUP.filter((part) => part.name).map((part) => `${t(`setup.${part.id}`)}: ${part.name}`)
  return {
    boot: { 'initramfs-linux-cachyos.img': '(a very small Linux that starts the big one)', 'vmlinuz-linux-cachyos': `Linux ${SOFTWARE.kernel}` },
    etc: {
      fstab: '# <file system>  <dir>  <type>\n/dev/homesite   /      btrfs',
      hostname: 'homesite',
      motd: 'Welcome. Look around, take nothing, delete nothing.',
      'os-release': `NAME="${SOFTWARE.os}"\nID_LIKE=arch`,
      'pacman.conf': '[options]\nColor\nILoveCandy',
      passwd: 'root:x:0:0::/root:/usr/bin/bash\nmrkoby07:x:1000:1000::/home/mrkoby07:/usr/bin/fish\nlobbycat:x:1001:1001:the actual owner:/cult:/usr/bin/meow',
    },
    home: {
      mrkoby07: {
        '.bash_history': 'sl\nls\ngti status\ngit status\ngit commit -m "fix"\ngit commit -m "fix fix"\nclaer\nclear',
        '.config': { fish: { 'config.fish': "alias ls 'eza --icons'\nalias claer clear\nalias celar clear\nalias pamcan pacman" } },
        Projects: {
          'git-repos': {
            ...repos,
            HomeSite: {
              ...repo('HomeSite', null, ['LICENSE', 'package.json', 'src/App.jsx', 'src/components/Terminal.jsx', 'src/components/cult/LobbyCat.jsx', 'src/lib/rmRf.js', 'vite.config.js']),
              '.env': 'NICE_TRY=1',
              'about.txt': t('bio'),
              data: {
                'README.txt': 'HomeSite runs on what is in this folder. Without it there is no site.\nSo please leave it alone.',
                'cat.json': '{ "alive": true, "bongos": 2, "mood": "judging you" }',
                'pages.db': 'SQLite format 3\u2026 every page you can see here',
                'snow.json': '{ "flakes": "enough", "melts": "in March" }',
              },
              interests: Object.fromEntries(interests.map((name, index) => [name, Object.fromEntries((RELATED[index] ?? []).map((id) => [`${id}.url`, `${GITHUB}/${id}`]))])),
              links: Object.fromEntries(LINKS.map((link) => [`${link.id}.url`, link.url])),
              'setup.txt': parts.join('\n'),
            },
          },
        },
      },
    },
    tmp: { 'important-do-not-delete.txt': 'Everything in /tmp is gone after a restart. I know that now.' },
    usr: {
      lib: { 'libbongo.so.2': '\u007fELF (left and right)', 'libc.so.6': '\u007fELF (everything here needs this one)' },
      share: { icons: { 'Papirus-Dark': {} }, themes: { Darkly: {} } },
    },
    var: { log: { 'pacman.log': '[ALPM] upgraded linux-cachyos\n[ALPM] upgraded linux-cachyos\n[ALPM] upgraded linux-cachyos' } },
  }
}
