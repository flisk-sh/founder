// The business lifecycle: start, stop, approve, reject and run. Every rule about when a job may run, what it reserves and what is
// written to the audit trail lives here, so a route handler only parses the request and calls one of these.
// Each returns a plain result, or { http, error } when the request must be refused.
import { runTask } from './brain.js';
import { publish } from './site.js';
import { audit, caps, spent } from './store.js';
import { fitsCap, PUBLISH_KIND, workHash } from './policy.js';

const refuse = (http, error, extra = {}) => ({ http, error, ...extra });

// Does one approved task. Claims it first (approved -> running) so two clicks never run it twice.
// `decided` is stamped with the claim time, so a job left 'running' by an interrupted request can be
// recognised as stale (see the lease in api.js) instead of blocking the queue forever.
export async function runApproved(env, me, wid, now) {
  const claim = await env.DB.prepare("UPDATE work_items SET status = 'running', decided = ? WHERE id = ? AND status = 'approved'").bind(now, wid).run();
  if (!(claim.changes ?? claim.meta?.changes)) return { status: 'already_running_or_done' };
  const w = await env.DB.prepare('SELECT * FROM work_items WHERE id = ?').bind(wid).first();
  const b = await env.DB.prepare('SELECT * FROM businesses WHERE id = ?').bind(w.business_id).first();
  const goesOnline = w.kind === PUBLISH_KIND;
  const out = await (goesOnline ? publish(env, b, now) : runTask(env, b, w)).catch(() => ({ ok: false, result: '', verified: 'Failed with an error. Nothing was spent.' }));
  const t = Math.max(Date.now(), now + 1);
  // The owner may press STOP while this job runs. Only a job still 'running' is finished; one STOP
  // cancelled keeps 'cancelled', and its reservation is released here, once.
  const fin = await env.DB.prepare("UPDATE work_items SET status = ?, result = ?, verified = ?, finished = ? WHERE id = ? AND status = 'running'").bind(out.ok ? 'done' : 'failed', out.result, out.verified, t, wid).run();
  if (!(fin.changes ?? fin.meta?.changes)) {
    // STOP already released this job's reservation when it cancelled it, so only the trail is written here.
    await audit(env, w.business_id, me.id, 'stopped', `${w.title}: stopped before it finished.`, t);
    return { status: 'cancelled' };
  }
  // The reservation is released and replaced by what was really spent: the free models cost $0.
  await env.DB.prepare('INSERT INTO meter (business_id, kind, cost_usd, note, at) VALUES (?, ?, ?, ?, ?)').bind(w.business_id, w.spend_kind, -w.cost_usd, `released: ${w.title}`, t).run();
  await audit(env, w.business_id, me.id, out.ok ? 'done' : 'failed', `${w.title}. ${out.verified}`, t);
  return { status: out.ok ? 'done' : 'failed' };
}

// Run one job the owner asked for by hand: only while the business is started.
export async function runNow(env, me, w, now) {
  if (w.b_status !== 'active') return refuse(409, 'not_started');
  return runApproved(env, me, w.id, now);
}

export async function start(env, me, b, now) {
  if (!b.north_star) return refuse(400, 'north_star_missing');
  await env.DB.prepare("UPDATE businesses SET status = 'active' WHERE id = ?").bind(b.id).run();
  await audit(env, b.id, me.id, 'started', 'Started.', now);
  // Start returns at once and runs nothing itself: the page pulls approved jobs one at a time through
  // /run-next, so STOP stays reachable and one slow model call cannot hold the request open.
  const queued = (await env.DB.prepare("SELECT COUNT(*) AS c FROM work_items WHERE business_id = ? AND status = 'approved'").bind(b.id).first())?.c ?? 0;
  const note = queued ? `Doing ${queued === 1 ? 'the 1 job' : `the ${queued} jobs`} you said yes to, one at a time.` : 'Nothing is waiting. A job you say yes to now runs right away.';
  return { status: 'active', queued, ran: 0, note };
}

// Runs the next approved job, one per call, while the business is started. The page calls this until it
// answers 'idle', so each job is a short request and STOP can land between any two of them.
export async function runNext(env, me, b, now) {
  if (b.status !== 'active') return refuse(409, 'not_started');
  const w = await env.DB.prepare("SELECT id FROM work_items WHERE business_id = ? AND status = 'approved' ORDER BY decided, created LIMIT 1").bind(b.id).first();
  if (!w) return { status: 'idle', ran: 0 };
  const out = await runApproved(env, me, w.id, now);
  return { ...out, id: w.id, ran: out.status === 'done' || out.status === 'failed' ? 1 : 0 };
}

export async function stop(env, me, b, now) {
  await env.DB.prepare("UPDATE businesses SET status = 'stopped' WHERE id = ?").bind(b.id).run();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO meter (business_id, kind, cost_usd, note, at) SELECT business_id, spend_kind, -cost_usd, 'released: stop', decided FROM work_items WHERE business_id = ? AND status IN ('approved', 'running')").bind(b.id),
    // A job already running cannot be interrupted mid-call, but it is marked cancelled: when it finishes
    // it keeps 'cancelled' and releases its own reservation (see runApproved).
    env.DB.prepare("UPDATE work_items SET status = 'cancelled', decided = ? WHERE business_id = ? AND status IN ('proposed', 'approved', 'running')").bind(now, b.id),
  ]);
  await audit(env, b.id, me.id, 'stopped', 'STOP pressed. All queued work cancelled.', now);
  return { status: 'stopped', ran: 0 };
}

// A job that did not work goes back to "waiting for your answer", so the owner can say yes to it again.
export async function retry(env, me, w, now) {
  const back = await env.DB.prepare("UPDATE work_items SET status = 'proposed', result = '', verified = '', decided = NULL, finished = NULL WHERE id = ? AND status = 'failed'").bind(w.id).run();
  if (!(back.changes ?? back.meta?.changes)) return refuse(409, 'not_failed');
  await audit(env, w.business_id, me.id, 'retry', w.title, now);
  return { status: 'proposed' };
}

export async function reject(env, me, w, now) {
  // A yes given before Start can be taken back: the reservation is released and the job returns to "no".
  if (w.status === 'approved') {
    const back = await env.DB.prepare("UPDATE work_items SET status = 'rejected', decided = ? WHERE id = ? AND status = 'approved'").bind(now, w.id).run();
    if (!(back.changes ?? back.meta?.changes)) return refuse(409, 'already_decided');
    await env.DB.prepare('INSERT INTO meter (business_id, kind, cost_usd, note, at) VALUES (?, ?, ?, ?, ?)').bind(w.business_id, w.spend_kind, -w.cost_usd, `released: ${w.title}`, now).run();
    await audit(env, w.business_id, me.id, 'withdrawn', w.title, now);
    return { status: 'rejected', note: 'Your yes was taken back; the money is free again.' };
  }
  if (w.status !== 'proposed') return refuse(409, 'already_decided');
  await env.DB.prepare("UPDATE work_items SET status = 'rejected', decided = ? WHERE id = ?").bind(now, w.id).run();
  await audit(env, w.business_id, me.id, 'rejected', w.title, now);
  return { status: 'rejected' };
}

export async function approve(env, me, w, hash, now) {
  if (w.status !== 'proposed') return refuse(409, 'already_decided');
  // The approval names the exact item it saw. If the item changed since, the hash differs and nothing runs.
  if (hash !== w.hash || (await workHash(w)) !== w.hash) return refuse(409, 'approval_mismatch');
  if (w.b_status === 'stopped') return refuse(409, 'business_stopped');
  const fit = fitsCap(w.spend_kind, w.cost_usd, await spent(env, w.business_id, now), await caps(env, w.business_id));
  if (!fit.ok) return refuse(402, 'over_cap', fit);
  // Claim the row conditionally first so two concurrent approvals cannot both reserve spend in meter.
  const upd = await env.DB.prepare("UPDATE work_items SET status = 'approved', decided = ? WHERE id = ? AND status = 'proposed'").bind(now, w.id).run();
  if (!(upd.changes ?? upd.meta?.changes)) return refuse(409, 'already_decided');
  await env.DB.prepare('INSERT INTO meter (business_id, kind, cost_usd, note, at) VALUES (?, ?, ?, ?, ?)').bind(w.business_id, w.spend_kind, w.cost_usd, `reserved: ${w.title}`, now).run();
  await audit(env, w.business_id, me.id, 'approved', `${w.title} (up to $${w.cost_usd} ${w.spend_kind}, hash ${w.hash.slice(0, 12)})`, now);
  // Queued either way: the page pulls it through /run-next while the business is on, so STOP can land
  // in between jobs and an approval is never an invisible 85-second request.
  return w.b_status === 'active' ? { status: 'approved', note: 'Queued. It runs in a moment.' } : { status: 'approved', note: 'Runs when you press Start.' };
}
