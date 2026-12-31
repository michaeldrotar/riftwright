import { loadSave, outdated } from '../core/save';
import type { Save } from '../game/model';
import { battle, dropBattle } from './battle';
import { Btn } from './kit';
import { G, go, modal, refresh } from './state';

/* The same workshop can be open in several tabs. The first one to store it wins, and the others close their old copy. */
function close(s: Save) {
  const gone = !loadSave(s.slot), fighting = !!battle; dropBattle(); G.save = null; go('title');
  modal(() => <div class="ask"><h2>{s.callsign}’s workshop was {gone ? 'erased' : 'changed'} somewhere else</h2><p>{gone ? 'It was erased in another tab or in your account, so it closed here too.' : 'It changed in another tab or in your account. This tab had an older copy, so it closed it. Open the workshop again to carry on with the newer one.'}{fighting && ' The run in this tab has ended.'}</p><Btn first onClick={() => modal(null)}>OK</Btn></div>);
}
/** Closes the open workshop if its slot has changed. */
export const checkOpen = () => { if (G.save && outdated(G.save)) close(G.save); };
export function watchTabs() {
  G.onOutdated = close;
  addEventListener('storage', (e) => { if (e.key && !e.key.startsWith('riftwright:slot')) return; checkOpen(); if (G.screen === 'title') refresh(); });
}
