import { useEffect, useMemo, useState } from 'preact/hooks'
import { MAP } from '../data/maps'
import { CHASSIS, PARTS } from '../data/parts'
import { store } from '../admin/admin'
import { Lazy, clock } from '../dev/bits'
import { mechPhoto } from '../dev/shots'
import { rank, type Entry } from './rank'

const SHOWN = 100

export function Page() {
  const [saves, add] = useState<string[]>([]), [says, say] = useState('Reading the workshops…')
  useEffect(() => {
    const read = async () => {
      for (let cursor: string | null = null, more = true; more; more = cursor !== null) {
        const page: { saves: { data: string }[]; next: string | null } = await store('browse', { game: 'riftwright', cursor })
        cursor = page.next; add((all) => [...all, ...page.saves.map((x) => x.data)])
      }
      say('')
    }
    read().catch((e) => say(e.refused ?? 'The workshops can’t be reached right now.'))
  }, [])
  const all = useMemo(() => rank(saves), [saves])
  return <main class="best">
    <p><a class="home" href="/admin">Admin</a></p>
    <h1>The best mechs</h1>
    <p role="status">{says || (all.length ? `${all.length.toLocaleString('en-US')} ${all.length === 1 ? 'mech has' : 'mechs have'} been out, from ${saves.length.toLocaleString('en-US')} ${saves.length === 1 ? 'workshop' : 'workshops'}.${all.length > SHOWN ? ` These are the best ${SHOWN}.` : ''}` : 'No mech in an account has been out yet.')}</p>
    <ol>{all.slice(0, SHOWN).map((e, i) => <Mech key={e.id} e={e} place={i + 1} />)}</ol>
  </main>
}

function Mech({ e, place }: { e: Entry; place: number }) {
  const { best: b } = e, parts = CHASSIS[e.chassis].slots.filter((s) => b.parts[s.key])
  return <li>
    <Lazy make={() => mechPhoto({ chassis: e.chassis, paint: e.paint, parts: b.parts })} class="photo" icon="battle-mech" alt="" />
    <div>
      <h2><span>{place}</span> {e.name}</h2>
      <p class="by">Built by {e.builder}</p>
      <p class="run">{b.won ? `Won ${MAP[b.map].name}` : `Lasted ${clock(b.time)} at ${MAP[b.map].name}`}, threat {b.threat}</p>
      <dl>{([['Kills', b.kills], ['Level', b.level], ['Rating', b.rating], ['Runs', e.runs], ['Kills in all', e.kills]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v.toLocaleString('en-US')}</dd></div>)}</dl>
      <details><summary>Frame: {CHASSIS[e.chassis].name}, {parts.length} {parts.length === 1 ? 'part' : 'parts'}</summary><ul>{parts.map((s) => <li key={s.key}>{s.label}: {PARTS[b.parts[s.key]].name}</li>)}</ul></details>
    </div>
  </li>
}
