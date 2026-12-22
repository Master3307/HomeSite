/*
 * What LobbyCat knows about someone's habits, all in this browser's memory
 * (memory.js): `rooms` { <page>: visits } and `hours` [24 visit counts], plus
 * the special days it notices. Pure functions (tests/lobbyCatHabits.test.mjs).
 */

const DAY = 24 * 60 * 60 * 1000;
const sum = (list) => list.reduce((total, count) => total + count, 0);

/** Counts a look into a room (a page of the site); the number of times so far. */
export function noteRoom(memory, room) {
  memory.rooms = { ...memory.rooms, [room]: (memory.rooms?.[room] ?? 0) + 1 };
  return memory.rooms[room];
}

/** The room someone is in clearly more than in any other, or null. */
export function favoriteRoom(memory) {
  const rooms = Object.entries(memory.rooms ?? {}).sort((a, b) => b[1] - a[1]);
  const [room, count] = rooms[0] ?? [];
  return count >= 8 && count >= 2 * (rooms[1]?.[1] ?? 0) ? room : null;
}

export function noteHour(memory, hour) {
  const hours = Array.from({ length: 24 }, (_, index) => memory.hours?.[index] ?? 0);
  hours[hour] += 1;
  memory.hours = hours;
}

/** Whether someone nearly always comes around this time (an hour more or less). */
export function isUsualHour(memory, hour) {
  const hours = memory.hours ?? [];
  const near = sum([-1, 0, 1].map((offset) => hours[(hour + offset + 24) % 24] ?? 0));
  return sum(hours) >= 10 && near >= sum(hours) / 2;
}

/** halloween | advent | christmas | newYear | null */
export function holidayOf(date) {
  const day = (date.getMonth() + 1) * 100 + date.getDate();
  if (day === 1031) return "halloween";
  if (day >= 1224 && day <= 1226) return "christmas";
  if (day === 1231 || day === 101) return "newYear";
  return adventCandles(date) ? "advent" : null;
}

/** How many candles burn on the advent wreath: 1-4, 0 outside of Advent. */
export function adventCandles(date) {
  const eve = new Date(date.getFullYear(), 11, 24);
  // The fourth Sunday of Advent: the last one up to Christmas Eve.
  const fourth = new Date(date.getFullYear(), 11, 24 - eve.getDay());
  const today = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  if (today >= eve) return 0;
  const weeks = Math.ceil(Math.round((fourth - today) / DAY) / 7);
  return weeks > 3 ? 0 : 4 - Math.max(0, weeks);
}
