import {describe, expect, test} from 'bun:test';
import {resolveBusinessRoute} from '../web/src/routes.js';

const businesses = [{id: 'first-business'}, {id: 'second-business'}];

describe('business dashboard routes', () => {
  test('uses the requested ID without falling back for unknown or malformed business routes', () => {
    expect(resolveBusinessRoute('/app/b/unknown-business', businesses)).toEqual({
      isBusinessRoute: true, businessId: 'unknown-business', shownId: 'unknown-business',
    });
    expect(resolveBusinessRoute('/app/b/', businesses)).toEqual({
      isBusinessRoute: true, businessId: '', shownId: '',
    });
    expect(resolveBusinessRoute('/app/b/bad/id', businesses)).toEqual({
      isBusinessRoute: true, businessId: '', shownId: '',
    });
  });

  test('the dashboard route selects the first existing business', () => {
    expect(resolveBusinessRoute('/app', businesses)).toEqual({
      isBusinessRoute: false, businessId: '', shownId: 'first-business',
    });
  });
});
