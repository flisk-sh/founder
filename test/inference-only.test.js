import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';

// Org rule: every model call goes through inference.flisk.si. No direct Workers AI in product code.
test('src/ and wrangler.toml never use Workers AI directly', () => {
  const files = readdirSync('src').filter((f) => f.endsWith('.js') && f !== 'app.generated.js').map((f) => `src/${f}`).concat('wrangler.toml');
  const banned = [/env\.AI\b/, /\bai\.run\b/i, /@cf\//, /^\s*\[ai\]/m];
  for (const f of files) for (const re of banned) expect({ f, hit: re.test(readFileSync(f, 'utf8')) }).toEqual({ f, hit: false });
});
