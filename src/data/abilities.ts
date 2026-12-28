import type { AbilityDef, WeaponDef } from './types';

const A: AbilityDef[] = [];
/** Numbers written as '40*' grow with ability power. Abilities never need aiming: they go where you are moving, or find their own target. */
const ab = (id: string, name: string, icon: string, kind: AbilityDef['kind'], cd: number, v: (number | string)[], desc: string, dt?: AbilityDef['dt']) =>
  A.push({ id, name, icon, kind, cd, desc, dt, v: v.map((n) => (typeof n === 'string' ? parseFloat(n) : n)), scaled: v.map((n) => typeof n === 'string') });
// Legs
ab('sidestep', 'Sidestep', 'dodging', 'mobility', 4, [6], 'Dash {1} m the way you are moving. Nothing can hit you on the way.');
ab('bulldoze', 'Bulldoze', 'bulldozer', 'mobility', 7, [9, '60*'], 'Plow {1} m forward, dealing {2} and shoving everything aside.', 'kin');
ab('brace', 'Brace', 'anchor', 'defense', 13, [6, 45, 30, 40], 'For {1} s take {2}% less damage and fire {3}% faster. You and the machines within 9 m of you hit {4}% harder and reach 35% further.');
ab('pounce', 'Pounce', 'boot-stomp', 'mobility', 6, [8, '70*'], 'Leap {1} m the way you are moving. Landing deals {2} and stuns.', 'kin');
ab('boost', 'Boost', 'rocket-thruster', 'mobility', 5, [7, 35], 'Slide {1} m, then move {2}% faster for 2 s.');
ab('skitter', 'Skitter', 'spider-bot', 'mobility', 10, [3.5, 45], 'For {1} s move {2}% faster and walk straight through aliens.');
ab('drift', 'Burnout', 'tire-tracks', 'mobility', 6, [11, '45*'], 'Skid {1} m, leaving fire that burns for {2} per second.', 'therm');
ab('quake', 'Quake Stomp', 'earth-crack', 'offense', 8, ['150*', 7.5], 'Stomp for {1} in {2} m, stunning whatever survives.', 'kin');
ab('phasewalk', 'Phase Walk', 'ghost', 'mobility', 10, [2.8, 45], 'For {1} s nothing can touch you, you move {2}% faster and pass through walls.');
// Heads
ab('mark', 'Mark Target', 'targeting', 'offense', 10, [50, 8], 'The biggest alien nearby takes {1}% more damage for {2} s.');
ab('rally', 'Rally', 'rally-the-troops', 'summon', 16, [7, 80], 'Repairs every drone, turret and thrall. For {1} s they attack {2}% faster.');
ab('rampage', 'Rampage', 'enrage', 'offense', 18, [7, 50, 20], 'For {1} s fire {2}% faster and move {3}% faster. Kills extend it.');
ab('ramcharge', 'Ram', 'bull-horns', 'mobility', 8, [11, '130*'], 'Charge {1} m, dealing {2} and stunning everything you run over.', 'kin');
ab('fear', 'Dread Signal', 'skull-signet', 'defense', 16, [3, '40*'], 'Aliens around you run away for {1} s and take {2}.', 'void');
ab('overclock', 'Overclock', 'time-trap', 'offense', 26, [6, 60], 'Resets your other abilities. For {1} s everything fires {2}% faster.');
ab('dominate', 'Dominate', 'puppet', 'summon', 18, [25], 'The biggest ordinary alien nearby fights for you for {1} s.');
ab('divineseal', 'Seal of Light', 'winged-shield', 'defense', 24, [3, 18], 'Immune to damage for {1} s, and repairs {2}% hull.');
ab('morphBeast', 'Beast Form', 'wolverine-claws', 'form', 18, [10, 50, 25], 'For {1} s: melee and close weapons hit {2}% harder, you move {3}% faster and heal as you hit.');
ab('timestop', 'Stillness', 'stopwatch', 'offense', 30, [4], 'Everything but you stops for {1} s.');
// Backs
ab('leap', 'Rocket Leap', 'jump-across', 'mobility', 8, [11, '75*'], 'Jump {1} m the way you are moving, over anything. Landing deals {2}.', 'therm');
ab('selfrepair', 'Emergency Weld', 'auto-repair', 'defense', 22, [25], 'Repairs {1}% of your hull.');
ab('nanitecloud', 'Nanite Cloud', 'dust-cloud', 'offense', 16, ['40*', 8], 'For {2} s a cloud around you deals {1} per second and repairs 1% hull per second.', 'bio');
ab('cloak', 'Cloak', 'invisible', 'defense', 18, [5, 100], 'Aliens lose you for {1} s, and your weapons hit {2}% harder.');
ab('surge', 'Surge', 'lightning-dissipation', 'offense', 18, [6, 60], 'For {1} s your weapons deal {2}% more damage.');
ab('overdrive', 'Overdrive', 'sprint', 'mobility', 14, [5, 60], 'Move {2}% faster for {1} s, burning what you pass.', 'therm');
ab('morphSiege', 'Siege Form', 'cannon', 'form', 20, [10, 60, 30], 'For {1} s: +{2}% damage, +30% range and area, {3}% less damage taken. You move at half speed.');
ab('blink', 'Blink', 'teleport', 'mobility', 6, [10, '65*'], 'Step {1} m through a rift the way you are moving. It bursts for {2} where you were and where you land.', 'void');
ab('barrage', 'Full Barrage', 'missile-launcher', 'offense', 20, ['65*', 20], '{2} heavy missiles land on the thickest crowds nearby for {1} each.', 'therm');
ab('golem', 'Assemble Golem', 'robot-golem', 'summon', 34, [30], 'A hulking golem draws aliens and smashes them for {1} s.');
ab('morphSky', 'Skimmer Form', 'jet-fighter', 'form', 18, [8, 60], 'For {1} s: fly over walls and aliens, {2}% faster, weapons still firing.');
ab('siphon', 'Soul Siphon', 'soul-vessel', 'defense', 16, ['80*', 1.5], 'Drains aliens within 9 m for {1} each and repairs {2}% hull for each one.', 'void');
ab('novaburst', 'Ember Nova', 'fire-ring', 'offense', 14, ['240*', 9], 'Erupts for {1} in {2} m and sets everything alight.', 'therm');
ab('storm', 'Unleash Storm', 'lightning-storm', 'offense', 24, ['60*', 8], 'For {2} s lightning hits aliens around you for {1}, six times a second.', 'arc');
ab('armydead', 'Army of the Lost', 'dread-skull', 'summon', 40, [10, 25], '{1} thralls rise around you for {2} s.');
// Chassis
ab('proteus', 'Shift Form', 'mecha-mask', 'form', 12, [9], 'Changes shape for {1} s: siege, then beast, then skimmer.');
// Weapons. All of these work with the weapon's own numbers, so everything that improves the weapon improves them.
ab('fullauto', 'Hold the Trigger', 'machine-gun-magazine', 'offense', 15, [4, 3], 'For {1} s this weapon fires {2} times as fast.');
ab('ringfire', 'Everywhere at Once', 'shotgun-rounds', 'offense', 11, [4], 'Empties {1} volleys in every direction.');
ab('whirl', 'Whirl', 'spinning-blades', 'offense', 12, [2.5], 'Cuts everything around you for {1} s, eight times a second.');
ab('slam', 'Haymaker', 'earth-crack', 'offense', 11, ['5*'], 'One huge blow all around you for {1} times its damage. Stuns.');
ab('flashover', 'Flashover', 'fire-ring', 'offense', 12, ['9*'], 'Erupts all around you, with {1} seconds of its spray in one breath.');
ab('sweep', 'Full Turn', 'lighthouse', 'offense', 13, ['6*'], 'Swings a beam all the way around you. Whatever it crosses takes {1} seconds of its damage.');
ab('salvo', 'Empty the Racks', 'missile-swarm', 'offense', 16, [5], 'Fires {1} times in a row, each at a different crowd.');
ab('surgearc', 'Lightning Web', 'lightning-dissipation', 'offense', 13, ['4*'], 'Hits every alien within reach at once for {1} times its damage.');
ab('dive', 'All In', 'falling-bomb', 'summon', 16, ['10*'], 'Every drone dives into the crowd and explodes for {1} times its damage. New ones launch at once.');
ab('gunline', 'Quick Setup', 'sentry-gun', 'summon', 20, [4], 'Sets up {1} turrets around you at once.');
ab('crowd', 'Whole Family', 'target-dummy', 'summon', 20, [5], 'Throws out {1} decoys around you.');
ab('minering', 'Ring of Mines', 'land-mine', 'offense', 15, [12], 'Lays {1} mines around you.');
ab('fling', 'Let Go', 'orbital', 'offense', 14, [3.5], 'For {1} s the blades swing out to twice their reach and spin faster.');
ab('pulse', 'Three in a Row', 'echo-ripples', 'offense', 15, [3], 'Goes off {1} times in a row.');
ab('collapse', 'Bottomless', 'vortex', 'offense', 19, ['12*'], 'Opens a well twice as wide on the thickest crowd. It ends in a blast of {1} times its damage.');
ab('patch', 'Full Service', 'health-capsule', 'defense', 24, ['22*'], 'Repairs {1}% of your hull at once.');
ab('raiseshield', 'Shields Up', 'shield', 'defense', 18, ['2*'], 'Raises the shield at once, {1} times as strong, and throws aliens back.');
/** The ability that comes with a weapon. */
export const weaponAbility = (d: WeaponDef): string => {
  switch (d.kind) { case 'gun': return (d.count ?? 1) > 4 ? 'ringfire' : 'fullauto'; case 'melee': return d.rate < 1.3 ? 'slam' : 'whirl'; case 'cone': return 'flashover'; case 'beam': return 'sweep'; case 'chain': return 'surgearc'; case 'drone': return 'dive'; case 'turret': return d.boom ? 'crowd' : 'gunline'; case 'mines': return 'minering'; case 'orbit': return 'fling'; case 'nova': return 'pulse'; case 'well': return 'collapse'; case 'mender': return 'patch'; case 'ward': return 'raiseshield'; default: return 'salvo'; }
};
export const ABILITIES: Record<string, AbilityDef> = Object.fromEntries(A.map((a) => [a.id, a]));
export const describeAbility = (d: AbilityDef, power = 1) => d.desc.replace(/\{(\d)\}/g, (_, i) => { const n = d.v[+i - 1] * (d.scaled[+i - 1] ? power : 1); return String(n >= 10 ? Math.round(n) : Math.round(n * 10) / 10); });
