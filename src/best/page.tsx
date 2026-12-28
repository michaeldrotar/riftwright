import { useEffect, useMemo, useState } from 'preact/hooks'
import { MAP } from '../data/maps'
import { CHASSIS, PARTS } from '../data/parts'
import { Lazy, clock } from '../dev/bits'
import { mechPhoto } from '../dev/shots'
import { rank, type Entry } from './rank'

/** The studio's shared sign-in: https://github.com/michaeldrotar/stay-put-games#keep-saves-in-an-account */
interface Session { available: boolean; followUser(on: (user: string | null) => void): Promise<void>; signIn(): Promise<void>; store(name: 'browse', args: { game: string; cursor: string | null }): Promise<{ saves: { data: string }[]; next: string | null }> }
const SESSION = new URL('session.js', import.meta.env.VITE_ACCOUNT ?? 'https://www.stayputgames.com/account/account.js').href
const SHOWN = 100

export function Page() {
  const [session, open] = useState<Session | null>(null), [saves, add] = useState<string[]>([]), [says, say] = useState('Opening the books…')
  useEffect(() => {
    let asked = 0
    const read = async (s: Session, user: string | null) => {
      const mine = ++asked; add([])
      if (!user) return say('Sign in as the site’s owner to see them.')
      say('Reading the workshops…')
      try {
        for (let cursor: string | null = null, more = true; more; more = cursor !== null) {
          const page = await s.store('browse', { game: 'riftwright', cursor }); if (mine !== asked) return
          cursor = page.next; add((all) => [...all, ...page.saves.map((x) => x.data)])
        }
        say('')
      } catch (e) { if (mine === asked) say((e as { refused?: string }).refused ?? 'The workshops can’t be reached right now.') }
    }
    import(/* @vite-ignore */ SESSION).then(async (s: Session) => { if (!s.available) throw new Error('No accounts here'); await s.followUser((user) => { open(user ? null : s); void read(s, user) }) }).catch((e) => { console.warn(e); say('Accounts aren’t open yet.') })
  }, [])
  const all = useMemo(() => rank(saves), [saves])
  return <main class="best">
    <p><a class="home" href="/">Riftwright</a></p>
    <h1>The best mechs</h1>
    <p role="status">{says || (all.length ? `${all.length.toLocaleString('en-US')} ${all.length === 1 ? 'mech has' : 'mechs have'} been out, from ${saves.length.toLocaleString('en-US')} ${saves.length === 1 ? 'workshop' : 'workshops'}.${all.length > SHOWN ? ` These are the best ${SHOWN}.` : ''}` : 'No mech in an account has been out yet.')}</p>
    {session && <button type="button" onClick={() => { session.signIn().catch(() => say('Sign-in didn’t load.')) }}>Sign in</button>}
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
