import { FALLBACK_SEASON, seasonFor } from '/shared/seasons.mjs'
import { readPrefs } from './prefs'

/* The seasonal logo and favicon (the seasons are in shared/seasons.mjs). */

const ASSET_BASE_PATH = '/hehehe'

/* December's is Santa: not for those who switched Christmas off (Settings → Winter). */
const getSeasonalCode = (date) => {
  const code = seasonFor(date)
  return code === 'winter' && !readPrefs().winter.christmas ? FALLBACK_SEASON : code
}

export function getDiscordPicSrc(date = new Date()) {
  return `${ASSET_BASE_PATH}/${getSeasonalCode(date)}-logo.webp`
}

export function getFaviconSrc(date = new Date()) {
  return `${ASSET_BASE_PATH}/${getSeasonalCode(date)}-icon.webp`
}
