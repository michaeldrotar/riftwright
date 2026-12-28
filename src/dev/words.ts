import type { BossPattern } from '../data/bosses';
import type { QuestType } from '../data/maps';
import type { EnemyDef } from '../data/types';

/** Boss attacks. Where phases differ, the first number is for phase 1 and the last for phase 3. */
export const PATTERNS: Record<BossPattern, [name: string, text: string]> = {
  slam: ['Slam', 'A heavy blow right in front of it. From phase 2 a ring follows.'], cone: ['Breath', 'A wide cone in your direction.'], charge: ['Charge', 'Runs 20 m in a straight line.'], gallop: ['Gallop', 'Three charges in a row, each one aimed again.'],
  burrow: ['Burrow', 'Digs down, follows you and breaks out where you stand. In phase 3 it throws shots as it comes up.'], tunnel: ['Tunnel', 'Goes under. The ground breaks 2 to 4 times where you are heading before it comes up.'], leap: ['Leap', 'Jumps to where you are heading. From phase 2 a ring follows, and in phase 3 a second leap.'], swoop: ['Swoop', 'Flies across the field with a line of blasts behind it. Twice from phase 2.'],
  trail: ['Trail', 'Keeps moving and leaves burning or acid ground behind for 4 s.'], surround: ['Ambush', '10 to 16 aliens appear in a circle around you, with one gap.'], summon: ['Summon', '6 to 12 aliens appear around the boss.'], homing: ['Seekers', '5 to 9 slow shots that turn to follow you.'],
  radial: ['Volleys', '2 to 4 rings of shots in every direction.'], spiral: ['Spiral', '3 to 5 arms of shots that turn.'], rain: ['Rain', '11 to 21 blasts around you. Every third lands where you are heading.'], rings: ['Rings', 'Three rings go off one after another, from the inside out or the outside in.'],
  sweep: ['Sweep', 'Two beams turn around it, three in phase 3.'], prison: ['Prison', 'A circle of blasts closes around you with one way out, then the middle goes.'], blinkstorm: ['Blink storm', 'Teleports next to you three times, with a blast each time.'], wall: ['Wall', 'Beams fill the field with one lane open. Twice from phase 2.'],
  pull: ['Undertow', 'Drags you in from up to 17 m away for 2 s, then blasts everything close.'], plant: ['Plant', 'Sets up 2 or 3 towers near you that shoot until you break them.'], sting: ['Sting', '3 to 5 quick stabs in a line.'],
};
export const QUESTS: Record<QuestType, { name: string; rule: string; fail?: string }> = {
  defend: { name: 'Defend', rule: 'Raiders head for one building, such as a barn, or for the base once no other is left. It has to stand until the clock runs out.', fail: 'The building is gone for the rest of the run. The base always stays.' },
  supplies: { name: 'Supplies', rule: 'Five crates land around you. Touch every one. Each gives experience.' },
  ritual: { name: 'Ritual', rule: 'Five singers stand in a circle. Kill all five while waves keep coming, every fourth one with something big.', fail: 'The ritual calls up an elite.' },
  stronghold: { name: 'Stronghold', rule: 'Break a nest guarded by three towers. While all three stand it takes 22% of your damage.' },
  hold: { name: 'Hold', rule: 'Stand in a 7 m circle for 30 s. Leaving it lets the progress drain slowly.' },
  runner: { name: 'Runner', rule: 'A Pack Rat runs off with something. Kill it before the time is up.' },
  champion: { name: 'Champion', rule: 'Kill one oversized elite. A third fewer aliens come through the portals while it lives.' },
};
export const HABITS: Record<EnemyDef['ai'], string> = { melee: 'Walks up and hits', ranged: 'Shoots from a distance', burst: 'Runs in and explodes', leap: 'Circles, then leaps', charge: 'Charges in a straight line', artillery: 'Shells the ground you stand on', support: 'Shields other aliens', summon: 'Keeps its distance and hatches Skitterlings', blink: 'Teleports next to you', drain: 'Slows your ability recharge', static: 'Plants itself and keeps firing', runner: 'Runs away' };
