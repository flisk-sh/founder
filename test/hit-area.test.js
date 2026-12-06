import { describe, expect, test } from 'bun:test';

// WCAG 2.5.5: on phone widths (max-width 760px) every control is at least 40x40 CSS px. Buttons and fields grow;
// small links and the icon-only topbar button keep their look and widen their target with an invisible ::after.
// The ::after only reaches past the element when the element is positioned and does not clip it with overflow.
const cssText = async () => (await Bun.file(new URL('../web/src/app.css', import.meta.url)).text()).replace(/\/\*[\s\S]*?\*\//g, '');
const phoneRules = (css) => [...css.matchAll(/@media \(max-width:760px\)\{([\s\S]*?)\n\}/g)].map((m) => m[1]).join('\n');
// .sec-h .link is listed too: its all:unset (specificity 0,2,0) would otherwise beat .link (0,1,0) and leave it static.
const POSITIONED = '.topbar-link,.topbar-user a,.link,.sec-h .link,.docs li button,.try button{position:relative}';

describe('touch hit areas in the web app', () => {
  test('buttons and fields are at least 40px on phone widths', async () => {
    const phone = phoneRules(await cssText());
    expect(phone).toMatch(/\.astryx-button\{[^}]*min-width:40px[^}]*min-height:40px/);
    expect(phone).toMatch(/select,\.astryx-text-input input\{[^}]*min-height:40px/);
  });

  test('small links and the icon-only topbar button widen their target to 40x40 on phone widths', async () => {
    const css = await cssText();
    const ext = phoneRules(css).match(/\.topbar-link::after,[^{]*\{content:"";position:absolute;inset:-(\d+)px -(\d+)px\}/);
    expect(ext).not.toBeNull();
    const v = Number(ext[1]);
    const h = Number(ext[2]);
    // The 16px icon-only topbar button is the smallest target: 16 + 2 x v must reach 40 tall, 16 + 2 x h 40 wide.
    expect(16 + 2 * v).toBeGreaterThanOrEqual(40);
    expect(16 + 2 * h).toBeGreaterThanOrEqual(40);
    expect(css).toContain(POSITIONED);
  });

  test('buttons, fields and small links are at least 32px tall on desktop', async () => {
    const css = await cssText();
    expect(css).toMatch(/\.astryx-button,\.astryx-collapsible-trigger\{min-height:32px\}/);
    expect(css).toMatch(/select,\.astryx-text-input input,\.task-title\{min-height:32px\}/);
    const ext = css.match(/\.topbar-link::after,[^{]*\{content:"";position:absolute;inset:-(\d+)px -(\d+)px\}/);
    expect(ext).not.toBeNull();
    // The 19px-tall topbar text link is the shortest desktop target: 19 + 2 x v must reach 32.
    expect(19 + 2 * Number(ext[1])).toBeGreaterThanOrEqual(32);
  });

  test('the touch hit-area rules have one definition in app.css', async () => {
    const css = await cssText();
    const phone = phoneRules(css);
    expect(css.split(POSITIONED).length - 1).toBe(1);
    expect(phone.match(/\.astryx-button\{[^}]*min-width:40px[^}]*min-height:40px/g)).toHaveLength(1);
    expect(css.match(/\.astryx-button,\.astryx-collapsible-trigger\{min-height:32px\}/g)).toHaveLength(1);
  });
});
