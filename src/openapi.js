// The machine-readable description of the cabinet API, served at GET /openapi.json. Only routes that api.js really answers are listed;
// test/openapi.test.js calls each one, so a documented route that the router does not have fails the suite.
const ERR = { $ref: '#/components/schemas/Error' };
const json = (description, schema = { type: 'object' }) => ({ description, content: { 'application/json': { schema } } });
// The HTTP status each refusal code is sent with (see src/api.js); responses are keyed by status, not by code.
const STATUS = { sign_in: 401, over_cap: 402, bad_origin: 403, not_found: 404, json_only: 415, declined: 422,
  name_taken: 409, name_held: 409, already_decided: 409, approval_mismatch: 409, business_stopped: 409, not_failed: 409, not_started: 409, page_not_online: 409, no_test: 409 };
const errors = (...codes) => {
  const out = {};
  for (const c of codes) {
    const status = STATUS[c] ?? 400;
    out[status] ??= { description: 'Refused; see error, code and hint.', content: { 'application/json': { schema: ERR } } };
  }
  return out;
};
const bid = { name: 'id', in: 'path', required: true, schema: { type: 'string' }, description: 'Business id from GET /api/me.' };
const wid = { name: 'id', in: 'path', required: true, schema: { type: 'string' }, description: 'Work item id from GET /api/businesses/{id}.' };
const body = (schema) => ({ required: false, content: { 'application/json': { schema } } });
const obj = (properties) => ({ type: 'object', properties });

export const OPENAPI = {
  openapi: '3.1.0',
  info: { title: 'Founder cabinet API', version: '1.0.0', description: 'The signed-in owner API behind founder.flisk.si. Every query is scoped to the signed-in account; another account\'s business answers 404 not_found. Changes must come from the site itself (Origin matches) and send JSON.' },
  servers: [{ url: 'https://founder.flisk.si' }],
  security: [{ session: [] }],
  paths: {
    '/api/me': { get: { operationId: 'me', summary: 'The signed-in person and their businesses.', responses: { 200: json('Account and businesses.'), ...errors('sign_in') } } },
    '/api/onboard': { post: { operationId: 'onboard', summary: 'Make a business plan from a short idea.', requestBody: body(obj({ idea: { type: 'string', maxLength: 500 }, name: { type: 'string' } })), responses: { 201: json('Business created as paused.'), ...errors('too_long', 'idea_short', 'declined', 'limit_reached', 'name_invalid', 'name_reserved', 'name_taken', 'name_held', 'bad_origin', 'json_only', 'sign_in') } } },
    '/api/businesses': { post: { operationId: 'createBusiness', summary: 'Create an empty business (paused).', requestBody: body(obj({ name: { type: 'string' }, one_liner: { type: 'string', maxLength: 160 }, north_star: { type: 'string', maxLength: 80 } })), responses: { 201: json('Business created.'), ...errors('limit_reached', 'name_invalid', 'name_reserved', 'name_taken', 'name_held', 'bad_origin', 'json_only', 'sign_in') } } },
    '/api/businesses/{id}': {
      parameters: [bid],
      get: { operationId: 'getBusiness', summary: 'Business detail: jobs, audit log, site, spend and draft.', responses: { 200: json('Business detail.'), ...errors('not_found', 'sign_in') } },
      delete: { operationId: 'deleteBusiness', summary: 'Delete the business and all its data. The name is held for 30 days.', requestBody: body(obj({ confirm: { type: 'string', description: 'Must equal the business name.' } })), responses: { 200: json('Deleted.'), ...errors('confirm_name', 'not_found', 'bad_origin', 'json_only', 'sign_in') } },
    },
    '/api/businesses/{id}/chat': { parameters: [bid], post: { operationId: 'chat', summary: 'Send a message to the business brain; it may propose one job.', requestBody: body(obj({ text: { type: 'string', maxLength: 1000 } })), responses: { 200: json('Reply, optional proposed job, offline flag.'), ...errors('too_long', 'empty', 'not_found', 'bad_origin', 'json_only', 'sign_in') } } },
    '/api/businesses/{id}/start': { parameters: [bid], post: { operationId: 'start', summary: 'Start the business so approved jobs can run.', responses: { 200: json('Started.'), ...errors('north_star_missing', 'not_found', 'bad_origin', 'sign_in') } } },
    '/api/businesses/{id}/stop': { parameters: [bid], post: { operationId: 'stop', summary: 'Stop the business; queued work is cancelled and no job runs until it is started again.', responses: { 200: json('Stopped.'), ...errors('not_found', 'bad_origin', 'sign_in') } } },
    '/api/businesses/{id}/run-next': { parameters: [bid], post: { operationId: 'runNextWork', summary: 'Run the next approved job, one per call, while the business is started. Answers idle when nothing is queued.', responses: { 200: json('One job ran, or idle.'), ...errors('not_found', 'not_started', 'bad_origin', 'sign_in') } } },
    '/api/businesses/{id}/caps': { parameters: [bid], put: { operationId: 'setCaps', summary: 'Set monthly spend caps per kind (USD, 0 to 10000).', requestBody: body(obj({ llm: { type: 'number' }, ads: { type: 'number' }, infra: { type: 'number' }, mail: { type: 'number' } })), responses: { 200: json('Caps.'), ...errors('cap_invalid', 'not_found', 'bad_origin', 'json_only', 'sign_in') } } },
    '/api/businesses/{id}/settings': { parameters: [bid], put: { operationId: 'setSettings', summary: 'Set the one-liner and north star.', requestBody: body(obj({ one_liner: { type: 'string', maxLength: 160 }, north_star: { type: 'string', maxLength: 80 } })), responses: { 200: json('Saved.'), ...errors('not_found', 'bad_origin', 'json_only', 'sign_in') } } },
    '/api/businesses/{id}/work': { parameters: [bid], post: { operationId: 'proposeWork', summary: 'Propose a job for the owner to approve. Nothing runs until approved.', requestBody: body(obj({ kind: { type: 'string', enum: ['engineering', 'research', 'growth', 'ops'] }, title: { type: 'string', maxLength: 120 }, body: { type: 'string', maxLength: 4000 }, spend_kind: { type: 'string', enum: ['llm', 'ads', 'infra', 'mail'] }, cost_usd: { type: 'number', minimum: 0, maximum: 1000 } })), responses: { 201: json('Proposed job.'), ...errors('work_invalid', 'not_found', 'bad_origin', 'json_only', 'sign_in') } } },
    '/api/businesses/{id}/unpublish': { parameters: [bid], post: { operationId: 'unpublish', summary: 'Take the web page offline.', responses: { 200: json('Offline.'), ...errors('not_found', 'bad_origin', 'sign_in') } } },
    '/api/businesses/{id}/experiment': {
      parameters: [bid],
      post: { operationId: 'startExperiment', summary: 'Start an A/B test: half the visitors see version B.', requestBody: body(obj({ headline: { type: 'string' }, sub: { type: 'string' }, cta: { type: 'string' } })), responses: { 200: json('Experiment stats.'), ...errors('page_not_online', 'variant_empty', 'not_found', 'bad_origin', 'json_only', 'sign_in') } },
      delete: { operationId: 'endExperiment', summary: 'End the A/B test and keep version A or B.', requestBody: body(obj({ winner: { type: 'string', enum: ['a', 'b'] } })), responses: { 200: json('Experiment stats.'), ...errors('no_test', 'not_found', 'bad_origin', 'json_only', 'sign_in') } },
    },
    '/api/businesses/{id}/signups': { parameters: [bid], delete: { operationId: 'removeSignup', summary: 'Remove one email from the waitlist.', requestBody: body(obj({ email: { type: 'string' } })), responses: { 200: json('Removed.'), ...errors('not_found', 'bad_origin', 'json_only', 'sign_in') } } },
    '/api/businesses/{id}/export': { parameters: [bid], get: { operationId: 'exportBusiness', summary: 'Download all data for the business as JSON (format founder-export.v1).', responses: { 200: json('Export file.'), ...errors('not_found', 'sign_in') } } },
    '/api/work/{id}/approve': { parameters: [wid], post: { operationId: 'approveWork', summary: 'Approve a proposed job; it is queued and runs one at a time while the business is started. hash must match the job so the approval binds to what was shown.', requestBody: body(obj({ hash: { type: 'string' } })), responses: { 200: json('Approved and queued.'), ...errors('not_found', 'already_decided', 'approval_mismatch', 'business_stopped', 'over_cap', 'bad_origin', 'json_only', 'sign_in') } } },
    '/api/work/{id}/reject': { parameters: [wid], post: { operationId: 'rejectWork', summary: 'Reject a proposed job, or take back a yes given before Start; the reservation is released.', responses: { 200: json('Rejected.'), ...errors('not_found', 'already_decided', 'bad_origin', 'sign_in') } } },
    '/api/work/{id}/run': { parameters: [wid], post: { operationId: 'runWork', summary: 'Run one approved job now, while the business is started.', responses: { 200: json('Run.'), ...errors('not_found', 'not_started', 'bad_origin', 'sign_in') } } },
    '/api/work/{id}/retry': { parameters: [wid], post: { operationId: 'retryWork', summary: 'Retry a failed job.', responses: { 200: json('Retried.'), ...errors('not_found', 'not_failed', 'bad_origin', 'sign_in') } } },
  },
  components: {
    securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: '__Host-flisk_founder', description: 'Signed session cookie from the sign-in at login.flisk.si.' } },
    schemas: { Error: { type: 'object', required: ['error', 'code', 'hint'], properties: { error: { type: 'string', description: 'Unchanged error value.' }, code: { type: 'string', description: 'Stable snake_case code; same as error.' }, hint: { type: 'string', description: 'One sentence on what to do next.' }, suggestions: { type: 'array', items: { type: 'string' }, description: 'With name_taken and name_held: up to three free names.' } } } },
  },
};
