import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '..');
const workflow = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

describe('CI workflow configuration', () => {
  test('never masks test, lint, or build failures with || true', () => {
    expect(workflow).not.toMatch(/\bbun\s+(?:test|run\s+(?:lint|build))\b[^\n]*\|\|\s*true/);
  });

  test('every bun run <name> in ci.yml has a matching script in package.json', () => {
    const matches = [...workflow.matchAll(/\bbun\s+run\s+([a-zA-Z0-9:_-]+)/g)];
    expect(matches.length).toBeGreaterThan(0);
    for (const [, name] of matches) {
      expect(pkg.scripts).toHaveProperty(name);
    }
  });
});
