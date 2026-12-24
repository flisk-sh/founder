import { describe, expect, test } from 'bun:test';

// Dimmed text (opacity below 0.8) fell under WCAG AA 4.5:1 for 12-14px text on the cabinet's light background,
// e.g. "up to $0.50" at 3.2:1 and "Sign out" at 3.5:1. Disabled and rejected/cancelled items are exempt by design.
const EXEMPT = /:disabled|\.rejected|\.cancelled|\.future/;

describe('text contrast in the web app', () => {
  test('no text is dimmed below opacity 0.8 except disabled or finished-as-rejected items', async () => {
    const css = (await Bun.file(new URL('../web/src/app.css', import.meta.url)).text()).replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)];
    const dim = [];
    for (const [, sel, body] of rules) {
      if (EXEMPT.test(sel)) continue;
      for (const m of body.matchAll(/opacity:\s*(0?\.\d+)/g)) {
        if (Number(m[1]) < 0.8) dim.push(`${sel.trim()} {opacity:${m[1]}}`);
      }
    }
    expect(dim).toEqual([]);
  });
});
