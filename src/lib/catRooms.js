/*
 * The rooms of the lobby cat's home: every page has one, with its own remarks
 * (`notice.site.<room>` in the lobby-cat texts) and emojis (lobbyCatBrain/moods.js).
 * First match wins; an address nothing matches is one that doesn't exist (`lost`).
 * tests/catRooms.test.mjs checks that no route goes without.
 */
const ROOMS = [
  [/^\/(home|heim)?$/, 'home'],
  [/^\/about\/?$/, 'about'],
  [/^\/dash\/?$/, 'dash'],
  [/^\/maps\/?$/, 'maps'],
  [/^\/card\/?$/, 'card'],
  [/^\/search\/?$/, 'search'],
  [/^\/activity\/?$/, 'activity'],
  [/^\/(hub|admin-settings)(\/|$)|^\/backup\/?$/, 'hub'],
  [/^\/(filter|collect)\/?$/, 'device'],
  [/^\/license\/?$/, 'license'],
  [/^\/terms\/?$/, 'terms'],
  [/^\/credits\/?$/, 'credits'],
  [/^\/error\/?$/, 'error'],
  [/^\/cult\/?$/, 'cult'],
  [/^\/cult\/members\/?$/, 'members'],
  [/^\/cult\/birthdays\/?$/, 'birthdays'],
  [/^\/cult\/stats\/?$/, 'stats'],
  [/^\/cult\/notifications\/?$/, 'notifications'],
  [/^\/cult\/moderation\/?$/, 'moderation'],
  [/^(\/cult)?\/privacy\/?$/, 'privacy'],
  [/^(\/cult\/settings|\/settings(\/[^/]+)?)\/?$/, 'settings'],
  [/^\/cult\/(user\/)?[^/]+\/?$/, 'profile'],
]

/** Where something went wrong: it has a word about that before anything else. */
export const isWrongRoom = (room) => room === 'lost' || room === 'error'

export const roomOf = (path) => ROOMS.find(([pattern]) => pattern.test(path))?.[1] ?? 'lost'
