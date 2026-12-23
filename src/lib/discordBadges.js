/*
 * Discord's own badges, from its CDN (like the avatars, nothing is kept here):
 * [bit of `public_flags`, name, picture], in the order Discord shows them.
 */
const FLAGS = [
  [0, 'Discord Staff', '5e74e9b61934fc1f67c65515d1f7e60d'],
  [1, 'Partnered Server Owner', '3f9748e53446a137a052f3454e2de41e'],
  [18, 'Moderator Programs Alumni', 'fee1624003e2fee35cb398e125dc479b'],
  [2, 'HypeSquad Events', 'bf01d1073931f921909045f3a39fd264'],
  [6, 'HypeSquad Bravery', '8a88d63823d8a71cd5e390baa45efa02'],
  [7, 'HypeSquad Brilliance', '011940fd013da3f7fb926e4a1cd2e618'],
  [8, 'HypeSquad Balance', '3aa41de486fa12454c3761e8e223442e'],
  [3, 'Discord Bug Hunter', '2717692c7dca7289b35297368a940dd0'],
  [14, 'Discord Bug Hunter', '848f79194d4be5ff5f81505cbd0ce1e6'],
  [22, 'Active Developer', '6bdc42827a38498929a4920da12695d9'],
  [17, 'Early Verified Bot Developer', '6df5892e0f35b051f8b61eace34f4967'],
  [9, 'Early Supporter', '7060786766c9c840eb3019e725d2b358'],
]
/* The boost badge grows with the months: [from this many, picture]. */
const BOOSTS = [
  [24, 'ec92202290b48d0879b7413d2dde3bab'],
  [18, '7142225d31238f6387d9f09efaa02759'],
  [15, 'cb3ae83c15e970e8f3d410bc62cb8b99'],
  [12, '991c9f39ee33d7537d9f408c3e53141e'],
  [9, '996b3e870e8a22ce519b3a50e6bdd52f'],
  [6, 'df199d2050d3ed4ebf84d64ae83989f8'],
  [3, '72bed924410c304dbe3d00a6e593ff59'],
  [2, '0e4080d1d333bc7ad29ef6528b6f2fb7'],
  [0, '51040c70d4f20a921ad6674ff86fc95c'],
]
const CDN = 'https://cdn.discordapp.com'
const picture = (hash) => `${CDN}/badge-icons/${hash}.png`

export function monthsSince(iso, now = new Date()) {
  const since = new Date(iso)
  const months = (now.getUTCFullYear() - since.getUTCFullYear()) * 12 + now.getUTCMonth() - since.getUTCMonth()
  return Math.max(0, now.getUTCDate() < since.getUTCDate() ? months - 1 : months)
}

/** `[{ id, name, url }]`; the boost badge has no name (`boost`: since when). */
export function discordBadges({ flags = 0, boostingSince = null }, now = new Date()) {
  const badges = FLAGS.filter(([bit]) => Number(flags) & (1 << bit)).map(([bit, name, hash]) => ({ id: `flag-${bit}`, name, url: picture(hash) }))
  if (boostingSince && Number.isFinite(Date.parse(boostingSince))) {
    const months = monthsSince(boostingSince, now)
    badges.push({ id: 'boost', boost: boostingSince, url: picture(BOOSTS.find(([from]) => months >= from)[1]) })
  }
  return badges
}

/** The nameplate behind a name on Discord: a picture, and the moving one. */
export function nameplateOf(collectibles) {
  const asset = collectibles?.nameplate?.asset
  if (!asset || !/^[\w/-]+$/.test(asset)) return null
  const base = `${CDN}/assets/collectibles/${asset.replace(/\/?$/, '/')}`
  return { still: `${base}static.png`, moving: `${base}asset.webm` }
}
