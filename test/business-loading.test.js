import { afterEach, describe, expect, test } from 'bun:test';
import { ERR, call } from '../web/src/client.js';
import { approvedIds, createBusinessResource, hasNewYes } from '../web/src/useBusiness.js';

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

describe('business loading', () => {
  test('starts in the loading state', () => {
    const resource = createBusinessResource(async () => ({business: {id: 'business-1'}}));
    expect(resource.getSnapshot()).toEqual({status: 'loading', data: null, error: ''});
  });

  test('preserves the successful business response', async () => {
    const business = {business: {id: 'business-1'}, work: []};
    const resource = createBusinessResource(async () => business);
    await resource.load();
    expect(resource.getSnapshot()).toEqual({status: 'success', data: business, error: ''});
    expect(resource.getSnapshot().data).toBe(business);
  });

  test('a failed refresh keeps the last successful business data', async () => {
    let requests = 0;
    const business = {business: {id: 'business-1'}, work: []};
    const resource = createBusinessResource(async () => {
      requests += 1;
      if (requests > 1) throw new Error(ERR.network_error);
      return business;
    });
    await resource.load();
    await resource.load();
    expect(resource.getSnapshot()).toEqual({status: 'success', data: business, error: ERR.network_error});
  });

  test('a missing business becomes a friendly 404 error state', async () => {
    globalThis.fetch = async () => new Response(JSON.stringify({error: 'not_found'}), {status: 404});
    const resource = createBusinessResource(() => call('/api/businesses/missing'));
    await resource.load();
    expect(resource.getSnapshot()).toEqual({status: 'error', data: null, error: ERR.not_found});
  });

  test('a server failure becomes a friendly 500 error state', async () => {
    globalThis.fetch = async () => new Response(JSON.stringify({error: 'server_error'}), {status: 500});
    const resource = createBusinessResource(() => call('/api/businesses/business-1'));
    await resource.load();
    expect(resource.getSnapshot()).toEqual({status: 'error', data: null, error: ERR.server_error});
  });

  test('a network failure is readable and does not expose a raw fetch error', async () => {
    globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
    const resource = createBusinessResource(() => call('/api/businesses/business-1'));
    await resource.load();
    expect(resource.getSnapshot()).toEqual({status: 'error', data: null, error: ERR.network_error});
  });

  test('retry makes a fresh request', async () => {
    let requests = 0;
    const resource = createBusinessResource(async () => {
      requests += 1;
      throw new Error(ERR.not_found);
    });
    await resource.load();
    await resource.load();
    expect(requests).toBe(2);
    expect(resource.getSnapshot().status).toBe('error');
  });

  test('a successful retry recovers from the error state', async () => {
    let requests = 0;
    const business = {business: {id: 'business-1'}, work: []};
    const resource = createBusinessResource(async () => {
      requests += 1;
      if (requests === 1) throw new Error(ERR.not_found);
      return business;
    });
    await resource.load();
    expect(resource.getSnapshot().status).toBe('error');
    await resource.load();
    expect(resource.getSnapshot()).toEqual({status: 'success', data: business, error: ''});
  });

  test('known API errors use friendly messages instead of raw codes', async () => {
    const codes = ['not_found', 'server_error', 'json_only', 'bad_origin', 'empty', 'no_test', 'page_not_online', 'variant_empty'];
    for (const code of codes) {
      const status = code === 'not_found' ? 404 : code === 'server_error' ? 500 : 400;
      globalThis.fetch = async () => new Response(JSON.stringify({error: code}), {status});
      await expect(call('/api/businesses/business-1')).rejects.toThrow(ERR[code]);
      expect(ERR[code]).not.toBe(code);
    }
    globalThis.fetch = async () => new Response(JSON.stringify({error: 'sign_in'}), {status: 401});
    await expect(call('/api/businesses/business-1')).rejects.toThrow(ERR.sign_in);
  });

  test('a newer retry result is not replaced by an older response', async () => {
    const pending = [];
    const resource = createBusinessResource(() => new Promise((resolve) => pending.push(resolve)));
    const older = resource.load();
    const newer = resource.load();
    const latestBusiness = {business: {id: 'newer'}, work: []};
    pending[1](latestBusiness);
    await newer;
    pending[0]({business: {id: 'older'}, work: []});
    await older;
    expect(resource.getSnapshot().data).toBe(latestBusiness);
  });

  test('responses after navigation cancellation are ignored', async () => {
    let resolveRequest;
    const resource = createBusinessResource(() => new Promise((resolve) => { resolveRequest = resolve; }));
    const pending = resource.load();
    resource.cancel();
    resolveRequest({business: {id: 'old-page'}, work: []});
    await pending;
    expect(resource.getSnapshot()).toEqual({status: 'loading', data: null, error: ''});
  });
});

describe('a yes starts the queue', () => {
  const job = (id, status) => ({id, status});
  test('from any button: a newly approved job is seen in the reloaded work', () => {
    const before = approvedIds([job('a', 'proposed')]);
    expect(hasNewYes(before, [job('a', 'approved')])).toBe(true);
  });
  test('a job that stays approved does not start it again and again', () => {
    const work = [job('a', 'approved')];
    expect(hasNewYes(approvedIds(work), work)).toBe(false);
  });
  test('a second yes, and a yes to a retried job, both count', () => {
    expect(hasNewYes(approvedIds([job('a', 'approved')]), [job('a', 'approved'), job('b', 'approved')])).toBe(true);
    expect(hasNewYes(approvedIds([job('a', 'proposed')]), [job('a', 'approved')])).toBe(true);
  });
  test('no work yet is no yes', () => expect(hasNewYes(new Set(), undefined)).toBe(false));
});

test('a declined idea shows the reason the model gave, then what Founder can help with', async () => {
  globalThis.fetch = async () => Response.json({error: 'declined', reason: 'Selling fake reviews is not allowed.'}, {status: 422});
  await expect(call('/api/onboard', 'POST', {})).rejects.toThrow('Selling fake reviews is not allowed. ' + ERR.declined);
  globalThis.fetch = async () => Response.json({error: 'declined'}, {status: 422});
  await expect(call('/api/onboard', 'POST', {})).rejects.toThrow(ERR.declined);
});
