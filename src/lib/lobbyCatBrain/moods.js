/*
 * Which of the game's emojis go with which of the cat's lines (by their key in
 * the `lobby-cat` texts, so it works in every language): LobbyCat.jsx lets it
 * float up a few times while it says the line. First match wins; `chance`: not every
 * time.
 */

const MOODS = [
  [/^birthday\./, ['Face Celebrate Emoji', 'Food Birthday Cake Emoji'], 1],
  [/^context\.(newYear|midnight)/, ['Face Celebrate Emoji', 'Symbol Sparkle Emoji'], 1],
  [/^context\.christmas/, ['Heart Gifted', 'Object Bow Emoji'], 1],
  [/^(context|idle\.holiday)\.halloween/, ['Object Jack O Lantern Emoji', 'Cats Ghost Emoji'], 1],
  [/^context\.advent/, ['Nature Star Emoji', 'Symbol Sparkle Emoji'], 1],
  [/^context\.(lateNight|usualTime)|sleepy|tired|nap\./, ['Face Yawn Emoji', 'Symbol Sleep Emoji']],
  [/^context\.morning/, ['Food Coffee Emoji', 'Face Yawn Emoji']],
  [/^context\.lunch/, ['Food Onigiri Emoji', 'Food Pizza Emoji', 'Face Yum Emoji']],
  [/^context\.streakReminder/, ['Face Pleading Emoji']],
  [/^context\./, ['Face Happy Emoji', 'Symbol Sparkle Emoji']],
  [/longAbsence/, ['Face Hug Emoji', 'Face Pleading Emoji'], 1],
  [/^cultbot\.meet|^owner\.meet|^leader\.meet/, ['Mark Interrobang Emoji', 'Face Excited Emoji'], 1],
  [/^leader\.(zealous|devoted|offering)/, ['Face Obsessed Emoji', 'Nature Fire Emoji', 'Face Halo Emoji']],
  [/^(greet|login)\.|\.(greet|login)$/, ['Paw Wave Emoji', 'Face Happy Emoji'], 0.8],
  [/^pet\.combo100/, ['Symbol Hundred Points Emoji'], 1],
  [/^pet\.(combo30|combo60)/, ['Face Heart Smile Emoji', 'Face Drool Emoji'], 1],
  [/^pet\.rapid/, ['Face Dizzy Emoji', 'Face Giggle Emoji'], 1],
  [/^pet\.|\.(pet|firstPet)$/, ['Face Love Emoji', 'Face Content Emoji', 'Face Blush Emoji', 'Heart Sparkling Emoji'], 0.4],
  [/^levelUp|\.levelUp|^milestone\./, ['Face Celebrate Emoji', 'Nature Star Emoji', 'Heart Sparkling Emoji'], 1],
  [/^mood\.great/, ['Face Excited Emoji', 'Face Grin Emoji'], 1],
  [/^mood\.down/, ['Face Hug Emoji', 'Heart Mended Emoji'], 1],
  [/^mood\.okay/, ['Paw Thumbs Up Emoji'], 1],
  [/^notice\.(lobbyCopied|site\.copy)/, ['Paw Thumbs Up Emoji', 'Mark Check Emoji'], 1],
  [/^notice\.lobby/, ['Face Excited Emoji', 'Mark Check Emoji']],
  [/^notice\.fdcVoteRemoved/, ['Face Expressionless Emoji']],
  [/^notice\.fdc/, ['Mark Check Emoji', 'Face Wink Emoji', 'Face Cool Emoji']],
  [/^notice\.hover/, ['Face Pleading Emoji', 'Face Unamused Emoji'], 1],
  [/^notice\.tabReturn/, ['Face Happy Emoji', 'Face Sweaty Smile Emoji']],
  [/^notice\.woken/, ['Face Yawn Emoji'], 1],
  [/^notice\.cold/, ['Face Cold Emoji'], 1],
  [/^notice\.warm/, ['Face Relaxed Emoji', 'Nature Fire Emoji'], 1],
  [/^notice\.snowcatLost$/, ['Face Crying Emoji', 'Face Sad Emoji', 'Heart Broken Emoji', 'Face Single Tear Emoji'], 1],
  [/^notice\.snowcat$/, ['Cats Snowman Emoji', 'Face Excited Emoji', 'Face Pleased Emoji'], 1],
  [/^notice\.called/, ['Paw Wave Emoji', 'Face Happy Emoji'], 1],
  [/^notice\.snowballHit\.(mine|face|mascot)/, ['Face Giggle Emoji', 'Face Cheeky Emoji'], 0.8],
  [/^notice\.snowballHit\.(theme|language|logo|button|number|server|game|service|chart|tool|social|music|name|fact|terminal|part|stage)/, ['Face Smirk Emoji', 'Paw Thumbs Up Emoji'], 0.6],
  [/^notice\.site\.birthdays/, ['Food Birthday Cake Emoji'], 1],
  [/^notice\.site\.lost/, ['Mark Question Emoji', 'Face Surprise Emoji'], 1],
  [/^notice\.site\.error/, ['Face Sweaty Smile Emoji', 'Mark Exclamation Emoji'], 1],
  [/^notice\.site\.(home|cult)$/, ['Paw Wave Emoji', 'Face Happy Emoji'], 0.8],
  [/^notice\.site\.about/, ['Face Pout Emoji', 'Symbol Speech Bubble Emoji'], 0.8],
  [/^notice\.site\.dash/, ['Face Relaxed Emoji', 'Face Pleased Emoji'], 0.8],
  [/^notice\.site\.maps/, ['Flag Green Emoji', 'Symbol Thought Bubble Emoji'], 0.8],
  [/^notice\.site\.card/, ['Face Greedy Emoji', 'Symbol Sparkle Emoji'], 0.8],
  [/^notice\.site\.activity/, ['Face Smirk Emoji', 'Symbol Speech Bubble Emoji'], 0.8],
  [/^notice\.site\.hub/, ['Face Cool Emoji', 'Face Hot Emoji'], 0.8],
  [/^notice\.site\.device/, ['Symbol Thought Bubble Emoji'], 0.8],
  [/^notice\.site\.(license|terms)/, ['Face Yawn Emoji', 'Mark Check Emoji'], 0.8],
  [/^notice\.site\.credits/, ['Heart Base Emoji', 'Face Blush Emoji'], 1],
  [/^notice\.site\.members/, ['Paw Wave Emoji', 'Face Greedy Emoji'], 0.8],
  [/^notice\.site\.stats/, ['Symbol Hundred Points Emoji', 'Face Cheeky Emoji'], 0.8],
  [/^notice\.site\.notifications/, ['Mark Exclamation Emoji', 'Face Excited Emoji'], 0.8],
  [/^notice\.site\.moderation/, ['Face Expressionless Emoji'], 1],
  [/^notice\.site\.privacy/, ['Face Wink Emoji', 'Face Halo Emoji'], 0.8],
  [/^notice\.site\.settings/, ['Face Cheeky Emoji', 'Face Smirk Emoji'], 0.8],
  [/^notice\.site\.profile/, ['Face Surprise Emoji', 'Face Smile Emoji'], 0.8],
  [/^notice\.site\.music/, ['Symbol Musical Note Yellow Emoji', 'Symbol Musical Note Purple Emoji'], 1],
  [/^notice\.site\.search/, ['Mark Question Emoji'], 1],
  [/^notice\.site\.theme/, ['Face Cool Emoji', 'Face Squint Emoji'], 1],
  [/^notice\.site\.wander/, ['Face Dizzy Emoji', 'Nature Air Emoji'], 1],
  [/^notice\.favoriteRoom/, ['Face Love Emoji']],
  [/^notice\.shaken\.1/, ['Face Giggle Emoji'], 1],
  [/^notice\.shaken\.2/, ['Face Pout Emoji', 'Face Grimace Emoji'], 1],
  [/^notice\.shaken\.3/, ['Face Scream Emoji'], 1],
  [/^notice\.dizzy\.1/, ['Face Cheeky Emoji'], 1],
  [/^notice\.dizzy\./, ['Face Dizzy Emoji', 'Face Nauseated Emoji'], 1],
  [/^notice\.renamed/, ['Face Blush Emoji'], 1],
  [/^entrance\.zombie/, ['Face Skull Emoji', 'Food Meat Emoji'], 1],
  [/^entrance\.vine/, ['Object Banana Peel Emoji', 'Food Peeled Banana Emoji'], 1],
  [/^entrance\.(helicopter|jetpack|sled)/, ['Face Cool Emoji'], 1],
  [/^entrance\.pumpkin/, ['Object Jack O Lantern Emoji'], 1],
  [/^entrance\.climb/, ['Face Sweaty Smile Emoji'], 1],
  [/^(questions\.treat\.answers|remember\.treat)\.fish/, ['Animal Shrimp Emoji', 'Face Yum Emoji'], 1],
  [/^(questions\.treat\.answers|remember\.treat)/, ['Face Yum Emoji', 'Face Drool Emoji'], 1],
  [/^questions\.(fur|spot|cutest|leaderFavorite)\.answers|^remember\.(spot|cutest)/, ['Face Blush Emoji', 'Face Blow Kiss Emoji', 'Face Love Emoji']],
  [/^questions\.\w+\.answers|^remember\./, ['Face Smile Emoji', 'Face Grin Emoji', 'Face Wink Emoji']],
  [/^questions\.|^mood\.ask/, ['Mark Question Emoji'], 0.7],
  [/^idle\./, ['Face Smile Emoji', 'Face Goofy Emoji', 'Face Smirk Emoji', 'Symbol Musical Note Yellow Emoji'], 0.3],
];
const CAKE = ['Face Celebrate Emoji', 'Food Birthday Cake Emoji', 'Heart Gifted'];

/** The emoji for the line `key`, or null. On someone's own birthday (`birthday`) many of them turn festive. */
export function moodFor(key, { birthday = false, random = Math.random } = {}) {
  const [, emojis, chance = 0.6] = MOODS.find(([keys]) => keys.test(key)) ?? [];
  if (birthday && random() < 0.4) return CAKE[Math.floor(random() * CAKE.length)];
  if (!emojis || random() >= chance) return null;
  return emojis[Math.floor(random() * emojis.length)];
}

/* The lines waiting to be said, by their text: it's decided when one is shown. */
const keys = new Map();
export function noteLine(text, key) {
  keys.set(text, key);
  if (keys.size > 60) keys.delete(keys.keys().next().value);
  return text;
}
export const keyOf = (text) => keys.get(text) ?? null;
