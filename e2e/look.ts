// Phone screenshots of chosen moments at a small Android width. Usage: npx tsx e2e/look.ts [tag]  (after vite build)
import { chromium, type Page } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import * as E from '../shared/engine';
import { table, step, seeded } from '../shared/sim';

const TAG = process.argv[2] ?? 'now', PORT = 4596, URL = `http://localhost:${PORT}`, SHOTS = join(import.meta.dirname, 'look-shots');
mkdirSync(SHOTS, { recursive: true });

function find(code: string, map: E.MapId, want: (g: E.Game) => boolean, n = 11) {
  for (let s = 1; s < 5000; s++) {
    const rng = seeded(s), room = table(n, map, rng, true);
    for (let i = 0, now = 1000; i < 3000 && room.game!.phase !== 'over'; i++, now += 500) {
      if (want(room.game!)) { room.code = code; return room; }
      if (!step(room, rng, now)) break;
    }
  }
  throw new Error(`no seed reaches ${code}`);
}
const rooms = [
  find('APPT', 'long', g => g.phase === 'appoint' && g.round > 3 && !g.hold && g.order.some(id => g.ps[id].offDuty)),
  find('CONV', 'long', g => g.phase === 'resolve' && g.pending?.k === 'ritual' && g.pending.ritual === 'conversion' && !!g.pending.by),
  find('NORT', 'long', g => g.phase === 'appoint' && !g.hold && (E.MAPS.long.spaces[g.ship]?.r ?? 0) >= 10),
];
const now = Date.now();
for (const r of rooms) { const g = r.game!; g.hold = null; if (g.pending?.k === 'ritual') g.pending.until = now + 120_000; }
const DATA = join(tmpdir(), `abyss-look-${now}`);
mkdirSync(DATA, { recursive: true });
writeFileSync(join(DATA, 'rooms.json'), JSON.stringify(rooms.map(r => ({ ...r, touched: now }))));

const pw = join(homedir(), '.cache/ms-playwright');
const exe = process.env.CHROME ?? readdirSync(pw).filter(d => d.startsWith('chromium-')).sort().map(d => join(pw, d, 'chrome-linux64/chrome')).filter(existsSync).at(-1);
const srv = spawn('npx', ['tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(PORT), NODE_ENV: 'production', ABYSS_DATA: DATA, BREATHE_MS: '0' }, stdio: 'inherit' });
await new Promise(r => setTimeout(r, 2500));
const browser = await chromium.launch({ executablePath: exe });
const errors: string[] = [];
const snap = (p: Page, name: string, full = true) => p.screenshot({ path: join(SHOTS, `${TAG}-${name}.jpg`), quality: 60, fullPage: full });
async function phone(code: string, pid: string) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(([k, t]) => localStorage.setItem(k, t), [`abyss:${code}`, pid.replace('p', 't')]);
  const p = await ctx.newPage(); p.setDefaultTimeout(6000);
  p.on('pageerror', e => errors.push(`${code} ${pid}: ${e.message}`));
  await p.goto(`${URL}/${code}`); await p.waitForTimeout(1000);
  return p;
}
const g = (c: string) => rooms.find(r => r.code === c)!.game!;
try {
  const cap = await phone('APPT', g('APPT').captain);
  await snap(cap, 'appoint', false); await snap(cap, 'appoint-full');
  await cap.locator('button:enabled', { hasText: /^Lieut/ }).first().click(); await cap.locator('button:enabled', { hasText: /^Nav/ }).nth(1).click();
  await cap.evaluate(() => scrollTo(0, 400)); await snap(cap, 'appoint-scrolled', false);
  await snap(cap, 'appoint-picked', false);
  for (const t of ['Chart', 'Rules', 'Secrets']) { await cap.getByRole('navigation').getByRole('button', { name: new RegExp(`^${t}`, 'i') }).click(); await cap.waitForTimeout(400); await snap(cap, `tab-${t.toLowerCase()}`); }
  const lead = g('CONV').order.find(id => g('CONV').ps[id].role === 'leader')!;
  const lp = await phone('CONV', lead); await snap(lp, 'conversion', false); await snap(lp, 'conversion-full');
  const nort = await phone('NORT', g('NORT').order.find(id => id !== g('NORT').captain && g('NORT').ps[id].alive)!);
  await snap(nort, 'north-orders'); await nort.getByRole('navigation').getByRole('button', { name: /^chart/i }).click(); await nort.waitForTimeout(600); await snap(nort, 'north-chart');
  const tv = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  await tv.goto(`${URL}/NORT/tv`); await tv.waitForTimeout(2500); await snap(tv, 'north-tv', false);
  const withChar = g('APPT').order.find(id => g('APPT').ps[id].alive && g('APPT').ps[id].character && !g('APPT').ps[id].charRevealed && id !== g('APPT').captain);
  if (withChar) { const c = await phone('APPT', withChar); await snap(c, `ability-${g('APPT').ps[withChar].character}`); }
  const land = await (await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })).newPage();
  await land.goto(URL); await land.waitForTimeout(800); await snap(land, 'landing');
  await land.getByRole('button', { name: /full rules/ }).click(); await land.waitForTimeout(800); await snap(land, 'landing-rules', false);
  const ab = g('APPT').order.find(id => g('APPT').ps[id].character && !g('APPT').ps[id].charRevealed && id !== g('APPT').captain && g('APPT').ps[id].alive);
  if (ab) { const c = await phone('APPT', ab); await c.getByRole('navigation').getByRole('button', { name: /^secrets/i }).click(); await c.waitForTimeout(400); await snap(c, 'secrets-ability'); }
} catch (e) { errors.push((e as Error).message.split('\n')[0]); }
console.log(errors.length ? `ERRORS:\n${errors.join('\n')}` : 'no page errors');
await browser.close(); srv.kill(); rmSync(DATA, { recursive: true, force: true });
process.exit(errors.length ? 1 : 0);
