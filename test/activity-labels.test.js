import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

// The plain-words labels the Activity list ("What happened") shows for each
// audit action, read straight from the cabinet source.
function didLabels() {
  const src = readFileSync(join(root, 'web/src/App.jsx'), 'utf8');
  const m = src.match(/const DID = \{([^}]+)\}/);
  expect(m).not.toBeNull();
  const labels = {};
  for (const [, key, label] of m[1].matchAll(/([a-z_]+): '([^']+)'/g)) labels[key] = label;
  return labels;
}

// Every action passed to audit() anywhere under src/. The action is the 4th
// argument (after env, business id and user id); detail strings live in the
// 5th argument, so a quoted word there — e.g. 'b' in the experiment-winner
// detail — is never mistaken for an action. The done/failed ternary counts
// as both actions. The scan runs over the whole file text, so a call whose
// arguments span lines is found too.
function auditActionsFromText(text) {
  const actions = new Set();
  for (const m of text.matchAll(/audit\(\s*[^,]+,\s*[^,]+,\s*[^,]+,\s*([^,]+)/g)) {
    for (const [, word] of m[1].matchAll(/'([a-z_]+)'/g)) actions.add(word);
  }
  return actions;
}

function auditActions() {
  const actions = new Set();
  for (const file of readdirSync(join(root, 'src')).filter((f) => f.endsWith('.js'))) {
    const text = readFileSync(join(root, 'src', file), 'utf8');
    for (const action of auditActionsFromText(text)) actions.add(action);
  }
  return actions;
}

describe('activity labels', () => {
  test('experiment rows read in plain words, not the code word', () => {
    const labels = didLabels();
    expect(labels.experiment).toBeDefined();
    expect(labels.experiment).not.toBe('experiment');
  });

  test('every audit action used in src/ has a DID label', () => {
    const labels = didLabels();
    const actions = [...auditActions()].sort();
    expect(actions).toContain('experiment');
    expect(actions.length).toBeGreaterThan(5);
    for (const action of actions) {
      expect(labels[action], `audit action '${action}' has no DID label`).toBeDefined();
    }
  });

  test('a multiline audit call is discovered and fails the label check when unlabeled', () => {
    const fixture = `audit(
      env,
      b.id,
      me.id,
      'multiline_probe',
      'detail'
    )`;
    const actions = auditActionsFromText(fixture);
    expect(actions).toContain('multiline_probe');
    const labels = didLabels();
    expect(() => {
      for (const action of actions) {
        expect(labels[action], `audit action '${action}' has no DID label`).toBeDefined();
      }
    }).toThrow();
  });
});
