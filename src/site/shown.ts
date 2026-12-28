/** What the homepage shows. scripts/pictures.ts takes the pictures, with the sample builds in src/dev/builds.ts. */

/** Examples standing in the yard. */
export const CREW = ['broadside', 'doorman', 'three-opinions', 'no-brakes', 'bee-keeper', 'grave-shift', 'weather-system', 'nail-house']
/** What visitors can build with: a few of everything, by the start of the mount's name. */
export const SHELF = {
  frame: ['rivet', 'colossus', 'cerberus', 'heron', 'leviathan'],
  head: ['foreman', 'ramskull', 'oracle', 'crown', 'deathmask', 'berserker'],
  arm: ['buzzsaw', 'harpoon', 'embermaw', 'breaker', 'reaperclaw', 'thresher'],
  sho: ['missilepod', 'warhorn', 'mortar', 'dronebay', 'teslacoil'],
  back: ['jumpjets', 'fixer', 'auxreactor', 'ammorack'],
  legs: ['strider', 'gyrowheel', 'spiderkit', 'treads', 'hoverskirt', 'quad'],
}
/** Every mount those frames have between them, laid out like a body: left and right as you look at it, top to bottom. */
export const MOUNTS = ['head2', 'head', 'head3', 'shoR', 'back', 'shoL', 'shoR2', 'shoL2', 'armR', 'legs', 'armL', 'armR2', 'armL2']
export const shelf = (mount: string) => SHELF[mount.match(/^(head|arm|sho|back|legs)/)![0] as keyof typeof SHELF]
/** The part a mount gets first. Mounts of the same kind start with different ones. Until then its outline stands in. */
export const first = (mount: string) => shelf(mount)[(mount.includes('R') ? 1 : 0) + (+(mount.match(/\d/)?.[0] ?? 1) - 1) * (/^(arm|sho)/.test(mount) ? 2 : 1)]
/** How many parts it takes to weld the wreck back together. */
export const WELD = 4
