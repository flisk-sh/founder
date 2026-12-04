import {describe, expect, mock, test} from 'bun:test';

let activeStates = [], effects = [], request, calls = [];
mock.module('react', () => ({
  useCallback: (fn) => fn,
  useEffect: (effect) => { effects.push(effect); },
  useRef: (initial) => ({current: initial}),
  useState: (initial) => {
    const state = {value: initial, history: [initial]};
    activeStates.push(state);
    return [initial, (next) => {
      state.value = typeof next === 'function' ? next(state.value) : next;
      state.history.push(state.value);
    }];
  },
}));
mock.module('../web/src/client.js', () => ({
  call: (...args) => { calls.push(args); return request(...args); },
  money: (n) => String(n),
  nJobs: (n) => String(n),
  SPEND_LABEL: {},
}));

const {useBusiness} = await import('../web/src/useBusiness.js');

function setup(fetcher, id) {
  if (arguments.length < 2) id = 'business-1';
  activeStates = []; effects = []; calls = []; request = fetcher;
  const messages = [];
  const business = useBusiness(id, {say: (message) => messages.push(message), onChange: () => {}});
  return {business, messages, states: activeStates};
}

function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return {promise, resolve, reject};
}

describe('useBusiness loading', () => {
  test('keeps loading true while the request is pending and stores successful data', async () => {
    const pending = deferred(), data = {business: {id: 'business-1'}};
    const {business, states} = setup(() => pending.promise);

    const result = business.load();
    expect(states[2].value).toBe(true);
    expect(calls).toEqual([['/api/businesses/business-1']]);
    pending.resolve(data);

    expect(await result).toBe(data);
    expect(states[0].value).toBe(data);
    expect(states[2].value).toBe(false);
    expect(states[3].value).toBe('');
  });

  test('maps HTTP failures to friendly business errors and stops loading', async () => {
    const cases = [
      [400, "We couldn't load this business. Please check the link and try again."],
      [404, "We couldn't find this business. It may have been removed or you may not have access."],
      [500, 'Something went wrong while loading this business. Please try again.'],
    ];

    for (const [status, message] of cases) {
      const {business, states, messages} = setup(async () => {
        throw Object.assign(new Error('server_error'), {status});
      });

      expect(await business.load()).toBeNull();
      expect(states[2].value).toBe(false);
      expect(states[3].value).toBe(message);
      expect(states[3].value).not.toContain('server_error');
      expect(messages).toEqual([message]);
    }
  });

  test('shows a friendly message for a network failure', async () => {
    const {business, states} = setup(async () => { throw new TypeError('Failed to fetch'); });

    await business.load();
    expect(states[2].value).toBe(false);
    expect(states[3].value).toBe('We could not reach the server. Check your connection and try again.');
  });

  test('retry clears the error, shows loading, and loads the business on success', async () => {
    const pending = deferred(), data = {business: {id: 'business-1'}};
    let attempts = 0;
    const {business, states} = setup(() => ++attempts === 1
      ? Promise.reject(Object.assign(new Error('temporary'), {status: 500}))
      : pending.promise);

    await business.load();
    expect(states[3].value).toBe('Something went wrong while loading this business. Please try again.');

    const retry = business.load();
    expect(states[2].value).toBe(true);
    expect(states[3].value).toBe('');
    expect(calls).toEqual([['/api/businesses/business-1'], ['/api/businesses/business-1']]);
    pending.resolve(data);

    expect(await retry).toBe(data);
    expect(states[0].value).toBe(data);
    expect(states[2].value).toBe(false);
    expect(states[3].value).toBe('');
  });

  test('a failed retry remains in the error state and stops loading', async () => {
    let attempts = 0;
    const {business, states} = setup(async () => {
      attempts++;
      throw Object.assign(new Error('failure'), {status: attempts === 1 ? 500 : 404});
    });

    await business.load();
    await business.load();
    expect(attempts).toBe(2);
    expect(states[2].value).toBe(false);
    expect(states[3].value).toBe("We couldn't find this business. It may have been removed or you may not have access.");
  });

  test('missing or malformed business IDs fail gracefully through the API', async () => {
    for (const [id, endpoint] of [['', '/api/businesses/'], [undefined, '/api/businesses/'], ['bad/id', '/api/businesses/bad%2Fid']]) {
      const {business, states} = setup(async () => {
        throw Object.assign(new Error('not_found'), {status: 404});
      }, id);

      expect(await business.load()).toBeNull();
      expect(calls).toEqual([[endpoint]]);
      expect(states[0].value).toBeNull();
      expect(states[2].value).toBe(false);
      expect(states[3].value).toBe("We couldn't find this business. It may have been removed or you may not have access.");
    }
  });

  test('only the newest overlapping request can update data or loading state', async () => {
    const older = deferred(), newer = deferred(), oldData = {business: {id: 'old'}}, newData = {business: {id: 'new'}};
    const pending = [older, newer];
    let next = 0;
    const {business, states, messages} = setup(() => pending[next++].promise);

    const first = business.load();
    const second = business.load();
    expect(states[2].value).toBe(true);
    newer.resolve(newData);
    await second;
    expect(states[0].value).toBe(newData);
    expect(states[2].value).toBe(false);

    older.reject(new TypeError('late network failure'));
    await first;
    expect(states[0].value).toBe(newData);
    expect(states[2].value).toBe(false);
    expect(states[3].value).toBe('');
    expect(messages).toEqual([]);
  });

  test('effect cleanup invalidates a request after unmount', async () => {
    const pending = deferred(), data = {business: {id: 'business-1'}};
    const {states} = setup(() => pending.promise);
    const cleanup = effects[0]();

    expect(calls).toHaveLength(1);
    cleanup();
    pending.resolve(data);
    await Promise.resolve();
    await Promise.resolve();
    expect(states[0].value).toBeNull();
    expect(states[2].value).toBe(true);
  });
});
