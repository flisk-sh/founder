// The page calls Founder's own API only: part of some paths is an id from the address bar.
import {afterEach, expect, test} from 'bun:test';
import {call, ERR} from '../web/src/client.js';

const real = globalThis.fetch;
afterEach(() => { globalThis.fetch = real; });
const asked = () => {
  const paths = [];
  globalThis.fetch = async (path) => { paths.push(path); return Response.json({ok: true}); };
  return paths;
};

test('a path of our own API is called as it is', async () => {
  const paths = asked();
  await call('/api/businesses/marios-pizza_2/start', 'POST');
  expect(paths).toEqual(['/api/businesses/marios-pizza_2/start']);
});

test('a path that leaves our API is refused and never requested', async () => {
  const paths = asked();
  for (const path of ['https://example.com/api/me', '//example.com/api/me', '/api/../auth/logout', '/api/businesses/%2e%2e/me', '/api/me?to=x', '/auth/logout', '/api/me\n']) {
    await expect(call(path)).rejects.toThrow(ERR.not_found);
  }
  expect(paths).toEqual([]);
});
