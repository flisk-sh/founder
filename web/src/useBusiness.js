// One business as the page uses it: the loaded record plus every action on it (start, stop, say yes, change a limit).
// The buttons, the right-click menus and the command palette all call these, so each action is defined once.
import {useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore} from 'react';
import {call, money, nJobs, SPEND_LABEL} from './client.js';

export function createBusinessResource(fetchBusiness) {
  let state = {status: 'loading', data: null, error: ''};
  let request = 0;
  const listeners = new Set();
  const publish = (next) => {
    state = next;
    listeners.forEach((listener) => listener());
  };
  return {
    getSnapshot: () => state,
    subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    load: async () => {
      const current = ++request;
      publish({status: 'loading', data: state.data, error: ''});
      let data;
      try {
        data = await fetchBusiness();
      } catch (error) {
        if (current !== request) return null;
        const message = error instanceof Error ? error.message : 'Something went wrong. Please try again.';
        publish(state.data === null
          ? {status: 'error', data: null, error: message}
          : {status: 'success', data: state.data, error: message});
        return state;
      }
      if (current !== request) return null;
      publish({status: 'success', data, error: ''});
      return state;
    },
    cancel: () => { request += 1; },
  };
}

// Is there a job the owner said yes to that was not in `before` (a Set of ids)? A job that stays approved is not new, so one that
// cannot run now (over a limit, no network) does not start the queue again and again.
export const approvedIds = (work) => new Set((work || []).filter((w) => w.status === 'approved').map((w) => w.id));
export const hasNewYes = (before, work) => [...approvedIds(work)].some((id) => !before.has(id));

export function useBusiness(id, {say, onChange}) {
  const [busy, setBusy] = useState(false);
  const resource = useMemo(() => createBusinessResource(() => call('/api/businesses/' + id)), [id]);
  const {data: d, status: loadStatus, error: loadError} = useSyncExternalStore(resource.subscribe, resource.getSnapshot, resource.getSnapshot);
  const sayRef = useRef(say);
  sayRef.current = say;
  const load = useCallback(async () => {
    const result = await resource.load();
    if (result?.data && result.error) sayRef.current(result.error);
  }, [resource]);
  useEffect(() => {
    load();
    return () => resource.cancel();
  }, [load, resource]);
  const refresh = async () => { await load(); onChange(); };

  // Several calls in a row, one message at the end.
  const run = async (fn, ok) => {
    setBusy(true);
    try { await fn(); say(ok); } catch (x) { say(x.message); } finally { await refresh(); setBusy(false); }
  };
  // One call. The server's note or a failed job changes what the owner is told.
  const act = async (url, method, body, ok) => {
    setBusy(true);
    try {
      const j = await call(url, method, body);
      say(j.note ? ok + '. ' + j.note : j.status === 'failed' ? 'It did not work. Open the job to see why.' : ok);
      await refresh();
      return true;
    } catch (x) { say(x.message); return false; } finally { setBusy(false); }
  };

  const base = '/api/businesses/' + id;
  // Runs approved jobs one at a time through /run-next, reloading after each. It does not set `busy`:
  // STOP stays pressable the whole time, and the server cancels the job that is mid-call at its next write.
  const pumping = useRef(false);
  const pump = useCallback(async () => {
    if (pumping.current) return;
    pumping.current = true;
    try {
      for (;;) {
        const current = resource.getSnapshot().data;
        if (!current?.business || current.business.status !== 'active') break;
        let j;
        try { j = await call(base + '/run-next', 'POST', {}); }
        catch (x) { sayRef.current(x.message); break; }
        if (!j || j.status === 'idle' || j.status === 'cancelled') break;
        await resource.load();
        onChange();
      }
    } finally {
      pumping.current = false;
      await resource.load();
      onChange();
    }
  }, [base, resource, onChange]);

  // Every yes starts the queue, whichever button it came from, and so does a page reloaded while jobs were queued.
  // While the queue runs nothing is noted: the reload at its end comes back here and catches a yes given in its last moment.
  const seenYes = useRef(new Set());
  useEffect(() => {
    if (pumping.current || !d?.business || d.business.status !== 'active') return;
    const isNew = hasNewYes(seenYes.current, d.work);
    seenYes.current = approvedIds(d.work);
    if (isNew) pump();
  }, [d, pump]);

  return {
    d, busy, load, loadStatus, loadError, run, act, pump,
    start: async () => { if (await act(base + '/start', 'POST', {}, 'Started')) pump(); },
    stop: () => act(base + '/stop', 'POST', {}, 'Stopped. Nothing else will happen.'),
    approve: async (w) => { if (await act('/api/work/' + w.id + '/approve', 'POST', {hash: w.hash}, 'You said yes')) pump(); },
    withdraw: (w) => act('/api/work/' + w.id + '/reject', 'POST', {}, 'You took back your yes to “' + w.title + '”'),
    // Stops at the first refusal, and says how many were already approved before it, so the owner knows what went through.
    yesAll: async (waiting) => { await run(async () => {
      let done = 0;
      for (const w of waiting) {
        try { await call('/api/work/' + w.id + '/approve', 'POST', {hash: w.hash}); done += 1; } catch (x) {
          throw new Error(done ? `You said yes to ${nJobs(done)} of ${nJobs(waiting.length)}. The rest did not go through: ${x.message}` : x.message);
        }
      }
    }, `You said yes to ${nJobs(waiting.length)}`); pump(); },
    setCap: (k, v) => act(base + '/caps', 'PUT', {...d.caps, [k]: v}, `${SPEND_LABEL[k]} limit is now ${money(v)} a month`),
  };
}
