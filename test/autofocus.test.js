import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../web/src/App.jsx', import.meta.url), 'utf8');

test('the first screen opens with the cursor in the business box, and nowhere else', () => {
  expect(app).toContain('<TextArea hasAutoFocus label="Your business"');
  expect(app.match(/hasAutoFocus|autoFocus/g)).toHaveLength(1);
});
