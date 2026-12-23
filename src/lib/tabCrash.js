import looks from '../styles/tab-crash.css?inline'

/*
 * The crash page a wiped site ends in (rmRf.js), as the visitor's own browser
 * shows it: Chrome and its relatives, Edge, Firefox or Safari, on a computer
 * or a phone, in the browser's language and the system's theme. Wording,
 * sizes and colours are those of the real pages; only the sad folder became
 * a cat. It lives in a shadow root, so nothing of the site's styles, sounds
 * or press animations reaches it.
 */

/* title, message, code, more, reload | what phones add ([…] is the link) */
const CHROMIUM = {
  en: ['Aw, Snap!', 'Something went wrong while displaying this webpage.', 'Error code: ', 'Learn more', 'Reload', 'If you’re seeing this frequently, try these [suggestions].'],
  de: ['Oh nein!', 'Fehler beim Anzeigen dieser Webseite.', 'Fehlercode: ', 'Weitere Informationen', 'Neu laden', 'Solltest du diese Meldung häufiger erhalten, sieh dir unsere [Empfehlungen] an.'],
  es: ['¡Vaya!', 'Se ha producido un error al mostrar esta página web.', 'Código de error: ', 'Más información', 'Volver a cargar', 'Si este mensaje aparece con frecuencia, prueba estas [sugerencias].'],
  fr: ['Aïe aïe aïe', "Une erreur s'est produite lors de l'affichage de la page Web.", "Code d'erreur\u00a0: ", 'En savoir plus', 'Actualiser', 'Si vous rencontrez souvent ce problème, essayez les [suggestions] suivantes.'],
  hr: ['O, ne!', 'Nešto nije u redu s prikazivanjem ove web-stranice.', 'Kôd pogreške: ', 'Saznajte više', 'Ponovno učitaj', 'Ako se to često događa, isprobajte ove [prijedloge].'],
  it: ['Uffa!', 'Si è verificato un problema durante la visualizzazione della pagina web.', 'Codice di errore: ', 'Scopri di più', 'Ricarica', 'Se il problema si verifica di frequente, prova questi [suggerimenti].'],
  lv: ['Cilnes avārija.', 'Šīs tīmekļa lapas rādīšanas laikā radās kļūda.', 'Kļūdas kods: ', 'Uzzināt vairāk', 'Pārlādēt', 'Ja šis ziņojums tiek rādīts bieži, izmēģiniet šos [ieteikumus].'],
  uk: ['От халепа!', 'Під час завантаження цієї сторінки сталася помилка.', 'Код помилки: ', 'Докладніше', 'Перезавантажити', 'Якщо ви часто бачите таку сторінку, скористайтеся цими [пропозиціями].'],
}
/* tab title, header, offer, message, close, restore | phones: header, close, restore */
const FIREFOX = {
  en: ['Tab crash reporter', 'Gah. Your tab just crashed.', 'We can help!', 'Choose Restore This Tab to reload the page.', 'Close Tab', 'Restore This Tab', 'Sorry. Firefox can’t load that page.', 'Close tab', 'Restore tab'],
  de: ['Absturzmelder für Tabs', 'Der Tab ist gerade abgestürzt.', 'So können wir Ihnen helfen:', 'Wählen Sie "Diesen Tab wiederherstellen", um die Seite neu zu laden.', 'Tab schließen', 'Diesen Tab wiederherstellen', 'Es tut uns leid. Firefox kann diese Seite nicht laden.', 'Tab schließen', 'Tab wiederherstellen'],
  es: ['Agente de informe de fallos en pestañas', '¡Vaya! Su pestaña acaba de fallar.', '¡Podemos ayudarle!', 'Elija Restaurar esta pestaña para recargar la página.', 'Cerrar pestaña', 'Restaurar esta pestaña', 'Lo sentimos. Firefox no puede cargar esa página.', 'Cerrar pestaña', 'Restaurar pestaña'],
  fr: ['Rapporteur de plantage d’onglet', 'Zut, l’onglet a planté…', 'Nous pouvons vous aider !', 'Choisissez Restaurer cet onglet pour recharger la page.', 'Fermer l’onglet', 'Restaurer cet onglet', 'Firefox n’a pas pu charger cette page.', 'Fermer l’onglet', 'Restaurer l’onglet'],
  hr: ['Izvjestitelj o prekidu rada kartica', 'Ups. Kartica je prisilno prekinula s radom.', 'Možemo pomoći!', 'Odaberi Obnovi ovu karticu za ponovno učitavanje stranice.', 'Zatvori karticu', 'Obnovi ovu karticu', 'Oprosti. Firefox ne može učitati tu stranicu.', 'Zatvori karticu', 'Obnovi karticu'],
  it: ['Segnalazione blocco delle schede', 'Argh! Questa scheda si è bloccata.', 'Possiamo essere d’aiuto!', 'Seleziona Ripristina questa scheda per ricaricare la pagina.', 'Chiudi scheda', 'Ripristina questa scheda', 'Siamo spiacenti, non è possibile caricare la pagina in Firefox.', 'Chiudi scheda', 'Ripristina scheda'],
  lv: ['Cilnes avāriju ziņotājs', 'Eh! Cilne tikko kā avarēja.', 'Mēs varam palīdzēt.', 'Nospiest pogu “Atjaunot šo cilni”, lai pārlādētu lapu.', 'Aizvērt cilni', 'Atjaunot šo cilni', 'Atvainojiet. Firefox nevar ielādēt šo lapu.', 'Aizvērt cilni', 'Atjaunot cilni'],
  uk: ['Звіти про збої вкладок', 'Отакої. Ваша вкладка не працює.', 'Ми можемо допомогти!', 'Оберіть Відновити цю вкладку, щоб перезавантажити сторінку.', 'Закрити вкладку', 'Відновити цю вкладку', 'Шкода, але Firefox не може завантажити цю сторінку.', 'Закрити вкладку', 'Відновити вкладку'],
}

/* Drawn on the grid of Chrome's own folder: 3 px lines, 2 px for the face. */
const cat = '<svg class="cat" viewBox="0 0 48 39" width="48" height="39" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path d="M3 0h6v3h-6zM39 0h6v3h-6zM3 3h3v9h-3zM9 3h3v3h-3zM36 3h3v3h-3zM42 3h3v9h-3zM12 6h24v3h-24zM0 12h3v18h-3zM45 12h3v18h-3zM3 30h3v3h-3zM42 30h3v3h-3zM6 33h6v3h-6zM36 33h6v3h-6zM12 36h24v3h-24zM12 15h2v2h-2zM16 15h2v2h-2zM14 17h2v2h-2zM12 19h2v2h-2zM16 19h2v2h-2zM30 15h2v2h-2zM34 15h2v2h-2zM32 17h2v2h-2zM30 19h2v2h-2zM34 19h2v2h-2zM22 23h4v2h-4zM23 25h2v2h-2zM20 27h8v2h-8zM18 29h2v2h-2zM28 29h2v2h-2zM5 23h6v2h-6zM37 23h6v2h-6zM5 27h6v2h-6zM37 27h6v2h-6z"/></svg>'
const icon = (inside) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${inside}</svg>`)}`
const CAT_ICON = icon('<style>path{fill:#474747}@media (prefers-color-scheme:dark){path{fill:#e3e3e3}}</style><path fill-rule="evenodd" d="M1 1h2l2 2h6l2-2h2v5h1v6h-1v1h-1v1H2v-1H1v-1H0V6h1zM4 6v1h1v1H4v1h1V8h1v1h1V8H6V7h1V6H6v1H5V6zM10 6v1h1v1h-1v1h1V8h1v1h1V8h-1V7h1V6h-1v1h-1V6zM6 11v1h4v-1z"/>')
const GLOBE_ICON = icon('<style>g{stroke:#15141a}@media (prefers-color-scheme:dark){g{stroke:#fbfbfe}}</style><g fill="none" stroke-width="1.2"><circle cx="7.5" cy="7.5" r="6.4"/><ellipse cx="7.5" cy="7.5" rx="2.9" ry="6.4"/><path d="M1.1 7.5h12.8"/></g><circle cx="12" cy="12" r="4" fill="#d7332b"/><path d="M12 9.8v2.6M12 13.3v1" stroke="#fff" stroke-width="1.2"/>')

/* Which page it is, and what's on it. */
export function crashPage(agent, language, address) {
  const phone = /Android|iPhone|iPad|CriOS/.test(agent)
  const lang = language.slice(0, 2).toLowerCase()
  const code = /Windows/.test(agent) ? 'STATUS_ACCESS_VIOLATION' : /Macintosh/.test(agent) ? '11' : 'SIGSEGV'
  if (/Firefox\//.test(agent)) {
    const [tab, header, offer, message, close, restore, sorry, closeTab, restoreTab] = FIREFOX[lang] ?? FIREFOX.en
    return phone
      ? { look: 'firefox-phone', title: sorry, icon: GLOBE_ICON, html: `<main>${cat}<h1>${sorry}</h1><footer><button data-close>${closeTab}</button><button class="primary">${restoreTab}</button></footer></main>` }
      : { look: 'firefox', title: tab, icon: GLOBE_ICON, html: `<main><h1>${header}</h1><h2>${offer}</h2><p>${message}</p><footer><button data-close>${close}</button><button class="primary">${restore}</button></footer></main>` }
  }
  if (/Edg\//.test(agent)) return { look: 'edge', title: 'This page is having a problem', icon: CAT_ICON, html: `<main>${cat}<h1>This page is having a problem</h1><p>Try coming back to it later.</p><p>You could also:</p><ul><li>Open a new tab</li><li>Refresh this page</li></ul><small>Error code: ${code}</small><footer><button class="primary">Refresh</button></footer></main>` }
  if (/Chrome\/|CriOS\//.test(agent)) {
    const [title, message, label, more, reload, often] = CHROMIUM[lang] ?? CHROMIUM.en
    const help = (text) => `<a href="https://support.google.com/chrome/answer/95669" target="_blank" rel="noopener noreferrer">${text}</a>`
    return phone
      ? { look: 'chrome-phone', title, icon: CAT_ICON, html: `<main>${cat}<h1>${title}</h1><p>${message}</p><p>${often.replace(/\[(.+)\]/, (_, text) => help(text))}</p><footer><button class="primary">${reload}</button></footer></main>` }
      : { look: 'chrome', title, icon: CAT_ICON, html: `<main>${cat}<h1>${title}</h1><p>${message}</p><small>${label}${code}</small><footer>${help(more)}<button class="primary">${reload}</button></footer></main>` }
  }
  // Safari, and every other browser on iPhones, which are Safari inside.
  return { look: 'safari', title: address, icon: null, html: `<main><h1>A problem repeatedly occurred on “${address}”.</h1><button class="primary">Reload Webpage</button></main>` }
}

/* An element over everything that the site's styles don't reach. */
function cover(look, label, html) {
  const host = document.createElement('div')
  host.className = 'tab-crash'
  host.setAttribute('role', 'alertdialog')
  host.setAttribute('aria-label', label)
  host.attachShadow({ mode: 'open' }).innerHTML = `<style>${looks}</style><div class="page ${look}">${html}</div>`
  document.body.append(host)
  return host
}

/* Linux's own panic screen, with a cat for the penguin. */
export function kernelPanic() {
  const cat = String.raw`   /\_/\       _
  ( x.x )     | |
   > ^ <      | |
  /     \     |_|
 (  | |  )     _
  \_|_|_/__/  (_)`
  return cover('panic', 'Kernel panic', `<pre aria-hidden="true">${cat.replace(/</g, '&lt;')}</pre><main><p>KERNEL PANIC!</p><p>Please reboot your computer.</p><p>Attempted to kill init! exitcode=0x0000000b</p></main>`)
}

export function crashTab() {
  const page = crashPage(navigator.userAgent, navigator.language, `${window.location.origin}/card`)
  document.title = page.title
  document.querySelectorAll('link[rel~="icon"], meta[name="theme-color"], .tab-crash').forEach((element) => element.remove())
  if (page.icon) document.head.append(Object.assign(document.createElement('link'), { rel: 'icon', href: page.icon }))
  Object.assign(document.documentElement.style, { overflow: 'hidden', scrollbarGutter: 'auto' })
  const root = cover(page.look, page.title, page.html).shadowRoot
  const back = () => window.location.replace('/card')
  root.querySelector('.primary').addEventListener('click', back)
  root.querySelector('[data-close]')?.addEventListener('click', () => {
    // Works only in a tab a page has opened; any other comes back.
    window.close()
    setTimeout(back, 300)
  })
  root.querySelector('.primary').focus({ focusVisible: false })
}
