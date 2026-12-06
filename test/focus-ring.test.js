import { describe, expect, test } from 'bun:test';

// `all: unset` also resets outline, so a control styled that way has no focus ring unless it adds one for
// :focus-visible (WCAG 2.4.7). Every such control in app.css must draw a visible ring for keyboard users.
describe('keyboard focus in the web app', () => {
  test('every all:unset control draws a visible :focus-visible outline', async () => {
    const css = (await Bun.file(new URL('../web/src/app.css', import.meta.url)).text()).replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)].map((m) => ({ selectors: m[1].trim().split(/\s*,\s*/), body: m[2] }));
    const unset = [...new Set(rules.filter((r) => /all:\s*unset/.test(r.body)).flatMap((r) => r.selectors))];
    expect(unset).toContain('.link');
    const rings = rules.filter((r) => r.selectors.some((s) => s.endsWith(':focus-visible')));
    for (const sel of unset) {
      const covered = rings.some((r) => r.selectors.some((s) => s.endsWith(':focus-visible') && (sel === s || sel.endsWith(' ' + s.replace(/:focus-visible$/, '')) || sel === s.replace(/:focus-visible$/, ''))));
      expect({ sel, covered }).toEqual({ sel, covered: true });
    }
    for (const r of rules.filter((x) => x.selectors.some((s) => s.endsWith(':focus-visible')) && /outline:/.test(x.body))) {
      expect(r.body).not.toMatch(/outline:\s*(none|0)\b/);
    }
  });
});

// WCAG 1.4.11: a focus indicator needs 3:1 contrast against its background. The ring is the text colour (currentColor),
// which is dark on the app's light surfaces, and sits 2px outside the Astryx field wrapper or the native select.
describe('focus rings on text fields in the web app', () => {
  test('text inputs, textareas and selects draw a 2px ring in the text colour', async () => {
    const css = (await Bun.file(new URL('../web/src/app.css', import.meta.url)).text()).replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = '.astryx-text-input:has(>input:focus-visible),.astryx-text-area:has(>textarea:focus-visible),select:focus-visible{outline:2px solid currentColor;outline-offset:2px}';
    expect(css.split(rule).length - 1).toBe(1);
  });
});
