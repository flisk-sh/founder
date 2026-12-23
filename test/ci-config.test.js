import { test, expect } from 'bun:test';
import { readFileSync } from 'node:fs';

const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

test('CI does not mask test or lint failures', () => {
  expect(ci).not.toMatch(/\|\|\s*true/);
  expect(ci).not.toMatch(/continue-on-error:\s*true/);
  // every `bun run <name>` the workflow calls must exist in package.json
  for (const m of ci.matchAll(/bun run ([\w:-]+)/g)) {
    expect(Object.keys(pkg.scripts)).toContain(m[1]);
  }
  expect(ci).toMatch(/run:\s*bun test\s*$/m);
});
