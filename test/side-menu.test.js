import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../web/src/App.jsx', import.meta.url), 'utf8');
test('the Flisk side menu is asked for once signed in, and nowhere else', () => {
  expect(source.split('window.fliskMenu = me ? sideMenu(').length).toBe(2);
  expect(source.split(/window\.fliskMenu ?=(?!=)/).length).toBe(2);
});
test('the menu says what waits for the person, and only what the board knows', () => {
  const part = (from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));
  const rules = `${part('const STATUS = ', '\n')}\nconst nJobs = (n) => n + (n === 1 ? ' job' : ' jobs');\n${part('function sideState', 'export function sideMenu')}${part('export function sideMenu', '\nfunction Business').replace('export ', '')}`;
  const { sideMenu, sideState } = new Function(`${rules}\nreturn { sideMenu, sideState };`)();
  const me = { user: { id: 7, login: 'ada' }, businesses: [{ id: 'x', name: 'moon', one_liner: 'Coffee', status: 'active' }] };
  const board = sideState({ business: me.businesses[0], work: [{ status: 'proposed' }, { status: 'failed' }], site: { published: true, visits_week: 4 } });
  const menu = sideMenu(me, 'x', '/app', board);
  expect(menu.rows.map((r) => r.signal)).toEqual(['Ready', '1 needs a yes', '4 this week']);
  expect(menu.alert.title).toBe('1 job did not work');
  expect(sideMenu(me, 'x', '/app', null).rows.map((r) => r.signal)).toEqual(['Working', undefined, undefined]);
  // Four columns get tight beside an open menu, so it starts as a strip until the window is wide enough.
  const foldedAt = (width) => { globalThis.innerWidth = width; try { return sideMenu(me, 'x', '/app', board).folded; } finally { delete globalThis.innerWidth; } };
  expect([foldedAt(1500), foldedAt(1699), foldedAt(1700)]).toEqual([true, true, false]);
});
