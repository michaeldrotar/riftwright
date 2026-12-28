import { ENEMIES } from './enemies';
import { MAP } from './maps';
import { FAMILIES } from './families';
import type { Tag } from './types';

/** A long-term goal that teaches the builder something. `teaches` is a part id, 'c:' + chassis, 's:' + synergy or 'p:' + paint. */
export interface Project { id: string; teaches: string; key: string; goal: number; insight: number }
const P: Project[] = [];
const add = (tier: 1 | 2 | 3 | 4, lines: string) => { for (const l of lines.trim().split('\n')) { const [teaches, key, goal] = l.trim().split(/\s+/); P.push({ id: teaches, teaches, key, goal: +goal, insight: [0, 15, 30, 50, 80][tier] }); } };
/* key is a counter kept by game/progress; see projectText for what each one means. */
add(1, `
minelayer portal 12000
decoy dash 400
visor elite 30
m_spikes kind.melee 15000
m_relay tag.hive 12000
m_servo move 15000
m_spare quest 6
p:oxide kills 10000`);
add(2, `
autocannon kind.gun 40000
breaker kind.melee 60000
cryojet runs 5
pulselaser elite 100
plasmacaster dt.therm 40000
spitter kill.spitter 8000
harpoon kill.carapace 300
nanitefist dt.bio 30000
reaperclaw kill.stalker 6000
mortar kind.lob 40000
swarmrack quest 15
teslacoil dt.arc 40000
menderbay healed 12000
frostnova status.chill 15000
flakbattery kill.needler 6000
warhorn hurt 12000
acidcask kill.burster 6000
dockarm quest.supplies 5
crown summons 40000
berserker solo 1
ramskull boss.gorehorn 1
siegescope milestone 8
deathmask faction.brood 80000
nanitehive kill.broodmother 120
cloak quest.runner 3
capacitor abilities 1200
overdrive move 60000
siegeframe quest.defend 4
cargo quest.supplies 3
raptor dash 1000
quad win.mesa 1
hoverskirt win.jungle 1
c:bulwark win.farm 1
c:heron kind.beam 20000
c:shrike crits 100000
c:brood boss.queen 1
m_split milestone 14
m_ricochet kind.gun 80000
m_shock dt.arc 60000
m_frost status.chill 30000
m_bile status.corrode 30000
m_boom kind.lob 80000
m_raise raised 2000
m_vamp healed 30000
m_moment dash 2000
m_retal hurt 30000
m_castshield shielded 20000
m_pack summons 80000
m_kamikaze kill.burster 15000
m_ambush crits 200000
m_dashdmg abilities 3000
m_shift forms 100
m_minerage portal 100000
s:critChain five 1`);
add(3, `
thresher kind.gun 250000
railspike quest.champion 15
plasmablade crits 600000
pilebunker boss.winter 1
aegismaul shielded 100000
cryolance win.tundra 1
embermaw status.burn 100000
gravwell quest.ritual 15
bladehalo kind.melee 250000
prism kind.beam 100000
locusthive summons 250000
reclaimer raised 10000
judgement healed 120000
dome quest.defend 15
oracle abilities 10000
psimask faction.choir 100000
halo flawless 8
chimera forms 400
blinkdrive kill.blinkfiend 10000
silo dt.therm 300000
forge faction.husk 150000
beastframe kill.stalker 25000
skyframe quest.runner 12
leechtank boss 12
crawler tag.hive 300000
gyrowheel move 300000
stompers hurt 100000
mutalegs quest.hold 12
c:proteus quest.stronghold 12
c:cerberus bosskinds 9
c:colossus boss.saint 1
c:choirframe boss.kestrel 1
m_exec elite 800
m_giant boss 8
m_echo synergy 40
m_refund kills 500000
m_nova status.chill 150000
m_laststand close 5
m_droneleech tag.grave 150000
m_shatter dt.cryo 150000
m_glass mastered 25
m_wildfire status.burn 250000
m_shieldburst shielded 250000
m_plague status.corrode 200000
s:meteor synergy 15`);
add(4, `
sunbreaker boss.prism 1
singer boss.sovereign 1
sovereign win.hollow 3
phasestriders win.hollow 1
m_meteor mastered 80
p:sov threat 5`);
export const PROJECTS = P;
export const PROJECT: Record<string, Project> = Object.fromEntries(P.map((p) => [p.id, p]));

const DT: Record<string, string> = { kin: 'kinetic', therm: 'thermal', arc: 'arc', cryo: 'cryo', void: 'void', bio: 'bio' };
const KIND: Record<string, string> = { gun: 'guns', melee: 'melee weapons', lob: 'launchers', beam: 'beams' };
const STATUS: Record<string, string> = { burn: 'burning', chill: 'chilled', corrode: 'corroded' };
const QUEST: Record<string, string> = { defend: 'Hold a building against raiders', supplies: 'Recover a supply drop', ritual: 'Stop a summoning', stronghold: 'Break a nest', hold: 'Hold a point', runner: 'Catch a runner', champion: 'Kill a champion' };
const n = (v: number) => v.toLocaleString('en-US');
/** The task, in one line. Bosses are named by whoever displays it, so this takes a lookup. */
export function projectText(p: Project, bossName: (id: string) => string): string {
  const [k, x] = p.key.split('.'); const g = p.goal, times = g > 1 ? ` ${n(g)} times` : '';
  switch (k) {
    case 'kills': return `Kill ${n(g)} aliens`; case 'kill': return `Kill ${n(g)} ${ENEMIES[x].name}s`; case 'faction': return `Kill ${n(g)} aliens of the ${x[0].toUpperCase() + x.slice(1)}`;
    case 'elite': return `Kill ${n(g)} elites`; case 'kind': return `Kill ${n(g)} aliens with ${KIND[x]}`; case 'dt': return `Kill ${n(g)} aliens with ${DT[x]} damage`; case 'tag': return `Kill ${n(g)} aliens with ${FAMILIES[x as Tag].name} parts`;
    case 'status': return `Kill ${n(g)} aliens while they are ${STATUS[x]}`; case 'portal': return `Kill ${n(g)} aliens right next to a portal`; case 'summons': return `Let drones, turrets and thralls kill ${n(g)} aliens`; case 'raised': return `Raise ${n(g)} aliens as thralls`;
    case 'boss': return x ? `Defeat ${bossName(x)}${times}` : `Defeat ${n(g)} bosses`; case 'win': return `Win at ${MAP[x].name}${times}`; case 'runs': return `Finish ${n(g)} runs`; case 'quest': return x ? `${QUEST[x]}${times}` : `Complete ${n(g)} quests`; case 'flawless': return `Complete all four quests in one run${times}`;
    case 'bosskinds': return `Defeat ${n(g)} different bosses`;
    case 'milestone': return `Pick ${n(g)} major upgrades`; case 'mastered': return `Take a part to level 15 in one run${times}`; case 'synergy': return `Activate ${n(g)} synergies`; case 'solo': return `Win with only one weapon mounted${times}`; case 'five': return `Win with five or more weapons mounted${times}`; case 'close': return `Come back above half hull after dropping below 15%${times}`;
    case 'dash': return `Use a movement ability ${n(g)} times`; case 'abilities': return `Use ${n(g)} abilities`; case 'forms': return `Change shape ${n(g)} times`; case 'crits': return `Land ${n(g)} critical hits`; case 'move': return `Walk ${n(g)} meters in battle`; case 'healed': return `Repair ${n(g)} hull in battle`; case 'shielded': return `Absorb ${n(g)} damage with shields`; case 'hurt': return `Take ${n(g)} damage and live with it`;
    case 'threat': return `Win any front at threat ${g}`;
  }
  return p.key;
}
export const PAINTS = [
  { id: 'hazard', name: 'Yard Yellow', a: '#d99a1e', b: '#3a3d42', c: '#ffb347' }, { id: 'ox', name: 'Barn Red', a: '#a8382a', b: '#e2d5b8', c: '#ffcf6b' }, { id: 'patina', name: 'Patina', a: '#4f8f7b', b: '#4a4038', c: '#9ff0d0' }, { id: 'cobalt', name: 'Tractor Blue', a: '#2f64a8', b: '#d8d2c0', c: '#7fd0ff' },
  { id: 'bone', name: 'Whitewash', a: '#d8cfb8', b: '#5a4a3c', c: '#ff8a4a' }, { id: 'olive', name: 'Militia Olive', a: '#6a7040', b: '#2e2f28', c: '#f2e07a' }, { id: 'oxide', name: 'Oxide', a: '#8a4a30', b: '#6b6a68', c: '#ff6a3a' }, { id: 'sov', name: 'Hollow', a: '#3a2466', b: '#1c1a24', c: '#d79bff' },
];
