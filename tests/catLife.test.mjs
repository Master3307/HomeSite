import assert from 'node:assert/strict'
import test from 'node:test'

import { quietTime } from '../src/lib/catAway.js'
import { isFireworksNight, mischiefGap, mischiefOf, scatter } from '../src/lib/catEffects.js'
import { moodFor } from '../src/lib/lobbyCatBrain/moods.js'
import { isWinter } from '../shared/seasons.mjs'

test('snow only falls in winter, and not before someone was away for a while', () => {
  assert.deepEqual([...Array(12).keys()].filter((month) => isWinter(new Date(2026, month, 15))), [0, 1, 11])
  assert.equal(quietTime(() => 0), 90_000)
  assert.ok(quietTime(() => 0.999) < 300_000)
})

test('lines come with a fitting emoji, birthdays with cake', () => {
  assert.equal(moodFor('pet.combo100', { random: () => 0.5 }), 'Symbol Hundred Points Emoji')
  assert.equal(moodFor('birthday.own', { random: () => 0.99 }), 'Food Birthday Cake Emoji')
  assert.equal(moodFor('idle.talk', { random: () => 0.9 }), null)
  assert.equal(moodFor('notice.snowcatHit.1', { random: () => 0 }), null) // has its own (lib/snowCat.js)
})

test('rockets on New Year\'s Eve, snowballs for the rest of the winter', () => {
  const at = (...when) => mischiefOf(new Date(...when))
  assert.equal(at(2026, 11, 31, 17, 59), 'snowballs')
  assert.equal(at(2026, 11, 31, 18, 0), 'rockets')
  assert.equal(at(2027, 0, 1, 2, 59), 'rockets')
  assert.equal(at(2027, 0, 1, 3, 0), 'snowballs')
  assert.equal(at(2026, 6, 1), null)
  assert.ok(!isFireworksNight(new Date(2026, 11, 30, 23)))
  // Never more than two in twenty minutes.
  assert.equal(mischiefGap('snowballs', () => 0), 600_000)
})

test("snow lands on a card, but not on the one it starts in", async () => {
  const { fly } = await import("../src/lib/snowSplash.js");
  const card = [{ left: 0, right: 100, top: 100, bottom: 200 }];
  const edge = { left: 0, right: 300, top: 0, bottom: 400 };
  const drop = (y, solid = true, vx = 0) => {
    const piece = { x: 50, y, vx, vy: 0, solid, still: false };
    for (let i = 0; i < 240 && !piece.still; i += 1) fly(piece, 1 / 60, card, edge);
    return piece;
  };
  assert.deepEqual([drop(20).still, drop(20).y], [true, 100]);
  // Started in it, or one of those that fall in front: down to the window's edge, never out of it.
  assert.equal(drop(150).y, 400);
  assert.equal(drop(20, false).y, 400);
  assert.ok(drop(20, false, 900).x <= 300 && drop(20, false, -900).x >= 0);
});

test("snow stays on what it lies on while scrolling", async () => {
  const { fly } = await import("../src/lib/snowSplash.js");
  const card = { left: 0, right: 100, top: 100, bottom: 200, pinned: null };
  const header = { left: 200, right: 300, top: 50, bottom: 80, pinned: 0 };
  const rest = (piece, scroll, by = 0) => {
    const edge = { left: 0, right: 300, top: scroll, bottom: scroll + 400, scroll };
    for (let i = 0; i < 240; i += 1) fly(piece, 1 / 60, [card, header], { ...edge, by: i ? 0 : by });
    return piece.y;
  };
  const at = (x) => ({ x, y: 20, vx: 0, vy: 0, solid: true, still: false, left: 1 });
  const [onCard, onHeader, onGround] = [at(50), at(250), at(150)];
  assert.deepEqual([rest(onCard, 0), rest(onHeader, 0), rest(onGround, 0)], [100, 50, 400]);
  // The card scrolls with the page, the header and the window's bottom don't.
  assert.deepEqual([rest(onCard, 300, 300), rest(onHeader, 300, 300), rest(onGround, 300, 300)], [100, 350, 700]);
  assert.deepEqual([rest(onCard, 0, -300), rest(onHeader, 0, -300), rest(onGround, 0, -300)], [100, 50, 400]);
});

test("what reached the window's bottom isn't picked up by a card scrolled past", async () => {
  const { fly } = await import("../src/lib/snowSplash.js");
  const piece = { x: 50, y: 300, vx: 0, vy: 0, solid: true, still: false, spring: 1, left: 1 };
  const edge = { left: 0, right: 300, top: 0, bottom: 400, scroll: 0 };
  for (let i = 0; i < 240; i += 1) fly(piece, 1 / 60, [], edge);
  // Thrown up by a quick scroll, right over a card.
  for (let i = 0; i < 300; i += 1) fly(piece, 1 / 60, [{ left: 0, right: 100, top: 380, bottom: 460 }], { ...edge, push: i < 3 ? 1500 : 0 });
  assert.deepEqual([piece.y, piece.on, piece.still], [400, null, true]);
});

test("scrolling up quickly throws the snow up, each piece to its own height", async () => {
  const { fly } = await import("../src/lib/snowSplash.js");
  const highest = (spring, push) => {
    const piece = { x: 50, y: 700, vx: 0, vy: 0, solid: true, still: true, on: null, spring, left: 1 };
    let top = 400;
    for (let i = 0; i < 300; i += 1) {
      fly(piece, 1 / 60, [], { left: 0, right: 300, top: 0, bottom: 400, scroll: 0, push: i < 3 ? push : 0 });
      top = Math.min(top, piece.y);
    }
    assert.deepEqual([piece.y, piece.still], [400, true]);
    return Math.round(400 - top);
  };
  const [low, high] = [highest(0.4, 1500), highest(1, 1500)];
  assert.ok(low > 20 && high > low * 3, `${low} ${high}`);
  // A slow scroll only carries it along.
  assert.equal(highest(1, 100), 0);
});

test("the cat's snowballs land all over the window", () => {
  for (let round = 0; round < 50; round += 1) {
    const spots = scatter(6);
    assert.ok(spots.flat().every((share) => share > 0 && share < 1));
    const across = spots.map(([x]) => x).sort((a, b) => a - b);
    assert.ok(across[0] < 0.25 && across[5] > 0.75);
  }
});
