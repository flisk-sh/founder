// The founder API as the page sees it: one fetch helper that turns error codes into plain words, plus the small formatters.
export const money = (n) => '$' + Number(n || 0).toFixed(2).replace(/\.00$/, '');
// Revenue is not tracked yet: say so, never a fake $0.
export const moneyIn = (d) => d.revenue == null ? 'Money in: not tracked yet' : money(d.revenue) + ' in';
export const ERR = {
  name_invalid: 'Use only small letters, numbers and dashes, like marios-pizza.', name_reserved: 'That name is not available. Please pick another.',
  name_taken: 'Someone already uses that name. Please pick another.', name_held: 'That name is not available for 30 more days. Please pick another.', limit_reached: 'You can have up to 3 businesses for now.',
  north_star_missing: 'First fill in “How we measure success”.', over_cap: 'This costs more than your monthly limit. Raise the limit, or say no to it.',
  approval_mismatch: 'This job changed. Please look at it again.', business_stopped: 'Everything is stopped. Press Start first.', not_started: 'Press Start first.',
  already_decided: 'This job was already answered. It is up to date in your list.', not_failed: 'Only a job that did not work can be tried again.',
  confirm_name: 'Type the name exactly as shown.', cap_invalid: 'A limit can be from $0 to $10,000.', work_invalid: 'Write what the job is, and a cost from $0 to $1,000.', idea_short: 'Please write a few more words.', declined: 'Founder can only help with a legal and honest business. Please describe another idea.',
  not_found: 'This business could not be found.', server_error: 'Something went wrong on our end. Please try again.',
  json_only: 'This request could not be processed. Please refresh the page and try again.', bad_origin: 'This request could not be verified. Please refresh the page and try again.',
  account_switched: 'You switched to another account in another tab, so nothing was changed. Please refresh this page.',
  sign_in: 'Please sign in again to continue.', empty: 'Please enter a message before sending it.',
  too_long: 'That is too long. Please shorten it and try again. Nothing was sent.',
  no_test: 'There is no active test to update yet.', page_not_online: 'Your web page is not online yet.',
  variant_empty: 'Add at least one change before saving the test.',
  network_error: "We couldn't connect to Founder. Check your internet connection and try again.",
};
// The account this page shows. Every call names it, so a tab from before a switch to another account changes nothing (src/index.js).
let shown = '';
export const showing = (id) => { shown = id || ''; };
export const asShown = () => (shown ? {'x-flisk-account': shown} : {});
// Our own API only: an id from the address bar is part of some of these paths.
const API_PATH = /^\/api\/[\w/-]+$/;
export async function call(path, method = 'GET', body) {
  if (!API_PATH.test(path)) throw new Error(ERR.not_found);
  let r;
  try {
    r = await fetch(path, {method, headers: {...asShown(), ...(body ? {'content-type': 'application/json'} : {})}, body: body ? JSON.stringify(body) : undefined});
  } catch {
    throw new Error(ERR.network_error);
  }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) {
    if (typeof location !== 'undefined') location.href = '/auth/start';
    throw new Error(ERR.sign_in);
  }
  if (!r.ok) throw Object.assign(new Error((j.error === 'declined' && j.reason ? j.reason + ' ' : '') + (ERR[j.error] || 'Something went wrong. Please try again.')), {suggestions: j.suggestions ?? []});
  return j;
}
export const nJobs = (n) => n + (n === 1 ? ' job' : ' jobs');
export const SPEND_LABEL = {llm: 'Assistant', ads: 'Advertising', infra: 'Web page', mail: 'Emails'};
// Shown under a web page draft made without a model (no INFERENCE_KEY), so the owner knows the text is a fixed template.
export const OFFLINE_DRAFT_NOTE = 'Offline draft: no AI model was reachable, so this text is a fixed template from your idea. Read it and change it before you put the page online.';
export const draftNote = (draft) => (draft?.offline ? OFFLINE_DRAFT_NOTE : '');
