// a seat for a film that wants to play. only the one that sat down last is on, and the one before it goes on once it
// has left, so one picture moves on the page at a time
export type Seat = { isOn: () => boolean; leave: () => void }

export type Playing = { sit: () => Seat }

export function createPlaying(): Playing {
  let seats: symbol[] = []

  return {
    sit: () => {
      const seat = Symbol('film')

      seats = [...seats, seat]

      return {
        isOn: () => seats.at(-1) === seat,
        leave: () => {
          seats = seats.filter((each) => each !== seat)
        },
      }
    },
  }
}

// the page's one row of seats
export const playing = createPlaying()
