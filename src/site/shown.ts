/** What the homepage shows. scripts/pictures.ts takes a picture of each mech, from the sample builds in src/dev/builds.ts. */

/** The mechs that take turns in the garage, starting with the one that is there when the page opens. */
export const GARAGE = [
  { id: 'four-hands', name: 'Four Hands', text: 'Four arms: two hammers, a saw and a pile driver.' },
  { id: 'fever-dream', name: 'Fever Dream', text: 'Fire in one hand, frost in the other.' },
  { id: 'night-shift', name: 'Night Shift', text: 'A welder, a cannon and a factory on four legs.' },
  { id: 'bad-dog', name: 'Bad Dog', text: 'One claw, and six legs to bring it to you.' },
  { id: 'good-word', name: 'Good Word', text: 'A different enormous hammer on each side.' },
  { id: 'half-there', name: 'Half There', text: 'One sword, one singing rifle, part-time legs.' },
  { id: 'standing-army', name: 'Standing Army', text: 'Locusts on one shoulder, worse on the other.' },
  { id: 'long-reach', name: 'Long Reach', text: 'Two mortars up top, and one very long shot.' },
  { id: 'many-moods', name: 'Many Moods', text: 'A saw on one arm, a cannon on the other.' },
  { id: 'pit-fighter', name: 'Pit Fighter', text: 'A harpoon to fetch them, a fist to greet them.' },
]
/** The garage picture, and the part of it that changes with the mech: left, top, width, height. */
export const STAGE = { w: 1600, h: 900 }
export const CROP = [660, 20, 800, 800]
/** Examples standing in the yard. */
export const CREW = ['broadside', 'doorman', 'three-opinions', 'no-brakes', 'bee-keeper', 'grave-shift', 'weather-system']
/** Stands after them as a silhouette, for the mech nobody has built yet. */
export const YOURS = 'many-moods'
/** How many parts it takes to weld the wreck back together. */
export const WELD = 4
