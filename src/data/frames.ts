import type { Flags, PStats } from './types';

/** What a completed quest offers: a change to the mech itself, for the rest of the run. `for` keeps it to one frame. */
export interface FramePower { id: string; name: string; icon: string; stats?: PStats; flags?: Flags; for?: string }
const F: FramePower[] = [];
const p = (id: string, name: string, icon: string, flags: Flags = {}, stats: PStats = {}, chassis?: string) => F.push({ id, name, icon, flags, stats, for: chassis });
p('storm', 'Thunderhead', 'lightning-storm', { castStorm: 6 });
p('waste', 'Waste Not', 'skull-crack', { corpseBoom: 0.3 });
p('ground', 'Hold Your Ground', 'anchor', { bunker: 1 });
p('tilt', 'Full Tilt', 'running-ninja', { tilt: 1 }, { speedPct: 0.15 });
p('blood', 'Blood Price', 'vampire-dracula', { killHeal: 0.4 }, { dmg: 0.2 });
p('escort', 'Escort Wing', 'delivery-drone', { escort: 3 });
p('stars', 'Falling Sky', 'falling-star', { meteor: 4 });
p('cold', 'Cold Front', 'snowflake-2', { autoNova: 1, shatter: 1, chillHit: 0.08 });
p('glass', 'Glass Engine', 'glass-heart', {}, { dmg: 0.7, hullPct: -0.3 });
p('mercy', 'Short Goodbye', 'guillotine', { execute: 0.2, killRefund: 0.06 });
p('dread', 'Dread Field', 'skull-signet', { slowAura: 1 });
p('restless', 'Restless Dead', 'raise-zombie', { raise: 0.14, thrallPower: 0.8 });
p('spare', 'Spare Batteries', 'battery-pack', { charge: 1 }, { haste: 0.25 });
p('twice', 'Everything Twice', 'echo-ripples', { echo: 0.5 }, { power: 0.3 });
p('salvage', 'Live Salvage', 'magnet', { zapPick: 1 }, { magnet: 1.5 });
p('dynamo', 'Shield Engine', 'lightning-dome', { poiseAll: 0.35 }, { shield: 80 });
// Two for each frame
p('nothing', 'Nothing to Lose', 'mineral-heart', { lastStand: 1, phoenix: 1 }, { dmg: 0.2 }, 'junker'); p('together', 'Held Together', 'crossed-chains', { growth: 0.025 }, {}, 'junker');
p('line', 'Assembly Line', 'gears', { splitShot: 1, extraSummon: 2 }, { rate: 0.1 }, 'rivet'); p('union', 'Union Rules', 'machine-gun-magazine', { fourthShot: 1 }, { rate: 0.3 }, 'rivet');
p('clinch', 'Clinch', 'mailed-fist', { clinch: 0.4 }, {}, 'pugil'); p('counter', 'Counterpunch', 'punch', { counter: 1 }, { armor: 15 }, 'pugil');
p('hen', 'Mother Hen', 'bee', { escort: 2, quickBuild: 0.5 }, { summon: 0.3 }, 'tinker'); p('crew', 'Skeleton Crew', 'spider-bot', { liveDrones: 1, extraSummon: 1 }, { summon: 0.5 }, 'tinker');
p('door', 'Hold the Door', 'brick-wall', { bunker: 1.3 }, { shield: 40 }, 'bulwark'); p('shared', 'Shared Shield', 'shield-echoes', { poiseAll: 0.45, shieldBurst: 1 }, { shield: 90 }, 'bulwark');
p('survey', 'Survey Marks', 'targeting', { autoMark: 0.6 }, { range: 0.2 }, 'heron'); p('airburst', 'Airburst', 'bright-explosion', { undertow: 1 }, { area: 0.5 }, 'heron');
p('gone', 'Gone Already', 'sprint', { legCharge: 2, dashBlast: 1 }, {}, 'shrike'); p('first', 'First Cut', 'backstab', { ambush: 0.6, critChain: 2 }, { crit: 0.15 }, 'shrike');
p('graves', 'Open Graves', 'tombstone', { raise: 0.18, thrallPower: 1 }, {}, 'brood'); p('bad', 'Bad Blood', 'poison-gas', { plague: 1, corrodeHit: 0.4, corpseBoom: 0.15 }, {}, 'brood');
p('fourth', 'Fourth Shape', 'mecha-mask', { formLong: 1, formSurge: 1 }, { haste: 0.3 }, 'proteus'); p('same', 'Never the Same', 'dna2', { tilt: 1, echo: 0.4 }, {}, 'proteus');
p('trample', 'Trample', 'boot-stomp', { trample: 1 }, { speedPct: 0.15, hullPct: 0.15 }, 'colossus'); p('swing', 'Longer Arms', 'mechanical-arm', {}, { melee: 0.45, area: 0.35 }, 'colossus');
p('round', 'Choral Round', 'sound-waves', { echo: 0.6 }, { haste: 0.3 }, 'choirframe'); p('resonance', 'Resonance', 'crystal-shine', { conduct: 0.5, shockHit: 0.25 }, {}, 'choirframe');
p('bark', 'All Three at Once', 'echo-ripples', { echo: 0.6, castStorm: 4 }, {}, 'cerberus'); p('watch', 'Never Asleep', 'cyber-eye', { charge: 1, autoMark: 0.4 }, { haste: 0.35 }, 'cerberus');
p('shift', 'Night Shift', 'factory', { quickBuild: 1, extraSummon: 1 }, {}, 'foundry'); p('dug', 'Dug In', 'sentry-gun', { bunker: 1.2 }, { repair: 4 }, 'foundry');
p('halo', 'Clear Light', 'winged-shield', { sealLoop: 1 }, {}, 'seraph'); p('heat', 'Righteous Heat', 'sunbeams', { retribution: 1, killHeal: 0.4 }, { healing: 0.5 }, 'seraph');
p('home', 'Harvest Home', 'scythe', { killHeal: 0.6, execute: 0.18 }, {}, 'revenant'); p('legion', 'Standing Army', 'dread-skull', { raise: 0.16, thrallPower: 1.2 }, {}, 'revenant');
p('broadside', 'Broadside', 'cannon', { splitShot: 2 }, { rate: 0.15 }, 'leviathan'); p('wake', 'Heavy Wake', 'boot-stomp', { trample: 1.5, slowAura: 1 }, {}, 'leviathan');
p('phase', 'Half Here', 'ghost', { dashBlast: 1, legCharge: 1 }, { dodge: 0.2 }, 'wraith'); p('rift', 'Rift Wake', 'vortex', { trail: 1, tilt: 1 }, { speedPct: 0.1 }, 'wraith');
export const FRAME_POWERS = F;
