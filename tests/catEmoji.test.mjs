import assert from 'node:assert/strict'
import test from 'node:test'

import { withoutDoubles } from '../src/lib/catEmoji.js'

const GAME = ['Face Base Emoji', 'Face Angry Emoji', 'Face Heart Smile Emoji', 'Face Surprise Emoji', 'Food Birthday Cake Emoji', 'Heart Base Emoji', 'Heart Broken Emoji', 'Flag Pirate Emoji', 'Symbol Sleep Emoji', 'Paw Thumbs Up Emoji', 'Cats Ghost Emoji', 'Object Jack O Lantern Emoji']
const left = (...names) => withoutDoubles(names.map((name) => ({ name })), GAME).map(({ name }) => name)

test('the server\'s copies of the game\'s emojis are left out', () => {
  assert.deepEqual(left('BongoAngry', 'BongoHeartSmile', 'BirthdayCake', 'Heart', 'HeartBroken', 'BongoPirateFlag', 'BongoSymbolSleep', 'PawThumbsUp', 'ghost', 'pumpkin', 'surprised'), [])
})

test('its own stay, each picture once', () => {
  assert.deepEqual(left('Bongo', 'CoolCat', 'heh', 'meow', 'stare', 'stimulation', 'BongoCatWaving', 'steamhappy'), ['Bongo', 'CoolCat', 'heh', 'stimulation', 'BongoCatWaving', 'steamhappy'])
})
