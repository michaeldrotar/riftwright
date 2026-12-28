/** What the homepage shows. scripts/pictures.ts takes a picture of each, and of every mech the builder can make. */
export const HEADS = [
  { id: 'foreman', name: 'Foreman Helm', text: 'Hard hat for a six-ton worker.' },
  { id: 'ramskull', name: 'Ram Skull', text: 'Carapace horn bolted to a reinforced neck.' },
  { id: 'oracle', name: 'Oracle Array', text: 'Predicts the next four seconds.' },
]
export const ARMS = [
  { id: 'buzzsaw', name: 'Buzzsaws', text: 'Fast circular saws that chew through everything in a wide sweep.' },
  { id: 'embermaw', name: 'Ember Maws', text: 'They breathe a wall of liquid emberite.' },
  { id: 'rivetgun', name: 'Rivet Guns', text: 'Construction rivet drivers with the safety filed off.' },
  { id: 'breaker', name: 'Breaker Hammers', text: 'Every swing lands on a crowd, not a target.' },
]
export const LEGS = [
  { id: 'gyrowheel', name: 'Gyrowheel', text: 'One wheel. No brakes. The floor is briefly on fire.' },
  { id: 'spiderkit', name: 'Tripod Kit', text: 'Three legs from three different cranes.' },
  { id: 'treads', name: 'Tread Base', text: 'Slow, stable and strong. Loves bad roads.' },
  { id: 'strider', name: 'Strider Legs', text: 'Two legs, good balance, a quick sidestep.' },
]
/** The garage picture, and the part of it that changes with the mech: left, top, width, height. */
export const STAGE = { w: 1600, h: 900 }
export const CROP = [660, 20, 800, 800]
/** Sample builds standing in the yard. */
export const CREW = ['nail-house', 'doorman', 'bee-keeper', 'no-brakes', 'grave-shift', 'weather-system', 'four-hands', 'broadside']
/** How many parts it takes to weld the wreck back together. */
export const WELD = 4
