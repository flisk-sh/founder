import { describe, expect, test } from 'bun:test';

// @astryxdesign/core's Avatar resolves named sizes with resolveSize(): xsm, sm, md, lg, xl (or a number).
// Any other string, such as "small", resolves to undefined and makes styleq log "typeof undefined" in the browser console.
const NAMED_SIZES = new Set(['xsm', 'sm', 'md', 'lg', 'xl']);

describe('Avatar sizes in the web app', () => {
  test('every <Avatar size="..."> uses a size the design system resolves', async () => {
    const src = await Bun.file(new URL('../web/src/App.jsx', import.meta.url)).text();
    const tags = src.match(/<Avatar\b[^>]*>/g) || [];
    expect(tags.length).toBeGreaterThan(0);
    for (const tag of tags) {
      const m = tag.match(/\bsize="([^"]*)"/);
      if (!m) continue;
      const ok = NAMED_SIZES.has(m[1]) || /^\d+$/.test(m[1]);
      expect({ tag, ok }).toEqual({ tag, ok: true });
    }
  });
});
