import { describe, expect, test } from 'bun:test';
import { draftNote, OFFLINE_DRAFT_NOTE } from '../web/src/client.js';

// The API already says whether a page draft came from a model or the offline template; the page must say so too.
describe('offline draft note', () => {
  test('an offline draft is labelled honestly', () => {
    expect(draftNote({ headline: 'x', offline: true })).toBe(OFFLINE_DRAFT_NOTE);
    expect(OFFLINE_DRAFT_NOTE).toMatch(/Offline draft/);
  });

  test('a model-written draft and a missing draft get no note', () => {
    expect(draftNote({ headline: 'x', offline: false })).toBe('');
    expect(draftNote(null)).toBe('');
    expect(draftNote(undefined)).toBe('');
  });
});
