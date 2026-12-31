/** Calls `beat` every `ms`, also while the page is hidden, where a page's own timers nearly stop. Returns how to end it. */
export function clock(beat: () => void, ms: number) {
  const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms})`], { type: 'text/javascript' })), worker = new Worker(url); worker.onmessage = beat;
  // To save battery, Chrome stops a busy page that has been hidden for some minutes, unless it holds a lock.
  let release = () => { }; const held = new Promise<void>((done) => { release = done; }); navigator.locks?.request('riftwright-battle', { mode: 'shared' }, () => held).catch(() => { });
  return () => { worker.terminate(); URL.revokeObjectURL(url); release(); };
}
