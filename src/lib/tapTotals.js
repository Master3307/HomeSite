/*
 * The lobby cat's counters (components/cult/TapCounter.jsx): the server's
 * totals + your own counts still on their way. Nothing ever steps back.
 */

const grow = (previous, next) => (typeof previous === 'number' && !(next > previous) ? previous : next)

/*
 * A total read before your last batch was counted can arrive after it. Taken
 * as it is, the shown number would stand still until new taps made up for it.
 */
function newest(previous, next) {
  if (!previous) return next
  const pets = next.pets ?? previous.pets
  return {
    ...next,
    total: grow(previous.total, next.total),
    mine: typeof next.mine === 'number' ? grow(previous.mine, next.mine) : next.mine,
    myPets: typeof next.myPets === 'number' ? grow(previous.myPets, next.myPets) : next.myPets,
    pets: pets && { ...pets, total: grow(previous.pets?.total, pets.total) },
  }
}

export function tapTotals(state, action) {
  const server = action.server ? newest(state.server, action.server) : state.server
  const extra = action.extra ?? state.extra
  if (!server) return { ...state, extra }
  const loggedIn = typeof server.mine === 'number'
  const shown = {
    taps: grow(state.shown.taps, server.total + extra.tap),
    pets: grow(state.shown.pets, (server.pets?.total ?? 0) + extra.pet),
    myTaps: loggedIn ? grow(state.shown.myTaps, server.mine + extra.tap) : null,
    myPets: loggedIn ? grow(state.shown.myPets, (server.myPets ?? 0) + extra.pet) : null,
  }
  return { server, extra, shown }
}
