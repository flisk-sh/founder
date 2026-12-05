import {afterEach, describe, expect, test} from 'bun:test';
import {ApiError, call} from '../web/src/client.js';

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

describe('API error handling', () => {
  test('does not expose raw API error codes for HTTP failures', async () => {
    const cases = [
      [400, 'The request could not be completed. Please check the information and try again.'],
      [404, "We couldn't find what you were looking for."],
      [500, 'Something went wrong on our end. Please try again.'],
    ];

    for (const [status, message] of cases) {
      globalThis.fetch = async () => new Response(JSON.stringify({error: 'server_error'}), {status});
      const error = await call('/api/businesses/business-1').then(() => null, (x) => x);

      expect(error).toBeInstanceOf(ApiError);
      expect(error.status).toBe(status);
      expect(error.message).toBe(message);
      expect(error.message).not.toContain('server_error');
    }
  });

  test('preserves network errors for the business loading handler', async () => {
    globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };

    const error = await call('/api/businesses/business-1').then(() => null, (x) => x);
    expect(error).toBeInstanceOf(TypeError);
    expect(error.message).toBe('Failed to fetch');
  });
});
