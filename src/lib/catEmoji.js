/*
 * The Discord server's and the bot's emojis next to the game's (cult/CatEmotes.jsx).
 * Many of them are the game's own pictures under another name ("BongoAngry" is
 * "Face Angry Emoji"): those are left out, the game's stay.
 */

/* The same drawing, but the names don't tell. */
const SAME = { pumpkin: 'Jack O Lantern', surprised: 'Surprise', stare: 'stimulation', meow: 'BongoCatWaving' }

const keyOf = (words) => words.map((word) => word.toLowerCase()).sort().join(' ')
const wordsOf = (name) => name.replace(/([a-z\d])([A-Z])/g, '$1 $2').split(/[\s_]+/).filter(Boolean)
/** What an emoji shows, whatever the order of its words: "BongoPirateFlag" and "Flag Pirate Emoji" are both "flag pirate". */
const customKey = (name) => {
  const words = wordsOf(SAME[name] ?? name)
  return keyOf(words.length > 1 && words[0] === 'Bongo' ? words.slice(1) : words)
}

/** `custom` ([{ name, … }]) without what the game has (`gameNames`) and without doubles; the first of two stays. */
export function withoutDoubles(custom, gameNames) {
  const seen = new Set()
  for (const name of gameNames) {
    const words = name.split(' ').filter((word) => !['Emoji', 'Base'].includes(word))
    // With and without its kind: "Heart Broken", but just "Angry" for "Face Angry".
    seen.add(keyOf(words)).add(keyOf(words.slice(1)))
  }
  // The ones named after another one last, so that one is known by then.
  return [...custom]
    .sort((a, b) => (a.name in SAME) - (b.name in SAME))
    .filter(({ name }) => {
      const key = customKey(name)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
}
