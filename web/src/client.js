// The founder API as the page sees it: one fetch helper that turns error codes into plain words, plus the small formatters.
export const money = (n) => '$' + Number(n || 0).toFixed(2).replace(/\.00$/, '');
const GENERIC_ERROR = 'Something went wrong. Please try again.';
export const ERR = {
  not_found: 'This item could not be found.',
  server_error: GENERIC_ERROR,
  json_only: 'This request could not be read. Please try again.',
  bad_origin: 'Open Founder directly and try again.',
  sign_in: 'Please sign in.',
  empty: 'Enter something before sending.',
  no_test: 'There is no running test.',
  page_not_online: 'Put your web page online first.',
  variant_empty: 'Fill in all the fields for the new version.',
  name_invalid: 'Use only small letters, numbers and dashes, like marios-pizza.', name_reserved: 'That name is not available. Please pick another.',
  name_taken: 'Someone already uses that name. Please pick another.', name_held: 'That name is not available for 30 more days. Please pick another.', limit_reached: 'You can have up to 3 businesses for now.',
  north_star_missing: 'First fill in “How we measure success”.', over_cap: 'This costs more than your monthly limit. Raise the limit, or say no to it.',
  approval_mismatch: 'This job changed. Please look at it again.', business_stopped: 'Everything is stopped. Press Start first.', not_started: 'Press Start first.',
  confirm_name: 'Type the name exactly as shown.', cap_invalid: 'A limit can be from $0 to $10,000.', work_invalid: 'Write what the job is, and a cost from $0 to $1,000.', idea_short: 'Please write a few more words.',
};
export async function call(path, method = 'GET', body, signal) {
  const r = await fetch(path, {method, headers: body ? {'content-type': 'application/json'} : {}, body: body ? JSON.stringify(body) : undefined, signal})
    .catch(() => { throw new Error(GENERIC_ERROR); });
  const j = await r.json().catch(() => ({}));
  signal?.throwIfAborted();
  if (r.status === 401) { location.href = '/auth/start'; throw new Error('Please sign in.'); }
  if (!r.ok) throw new Error(Object.hasOwn(ERR, j?.error) ? ERR[j.error] : GENERIC_ERROR, {cause: r.status});
  return j;
}
export const nJobs = (n) => n + (n === 1 ? ' job' : ' jobs');
export const SPEND_LABEL = {llm: 'Assistant', ads: 'Advertising', infra: 'Web page', mail: 'Emails'};
