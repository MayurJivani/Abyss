// Rare moments the random playthrough seldom reaches. Each is found by the seeded sim, saved as a room,
// served by the real server, and played by tapping the real UI. Usage: npx tsx e2e/scenes.ts  (after vite build)
import { chromium, type Page } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import * as E from '../shared/engine';
import { table, step, seeded } from '../shared/sim';

const PORT = 4597, URL = `http://localhost:${PORT}`, SHOTS = join(import.meta.dirname, 'scene-shots');
rmSync(SHOTS, { recursive: true, force: true }); mkdirSync(SHOTS, { recursive: true });

/** Plays seeded voyages until `want` holds, then hands back that room. */
function find(code: string, map: E.MapId, want: (g: E.Game) => boolean, n = 11, characters = true) {
  for (let s = 1; s < 5000; s++) {
    const rng = seeded(s), room = table(n, map, rng, characters);
    for (let i = 0, now = 1000; i < 3000 && room.game!.phase !== 'over'; i++, now += 500) {
      if (want(room.game!)) { room.code = code; return room; }
      if (!step(room, rng, now)) break;
    }
  }
  throw new Error(`no seed reaches ${code}`);
}
const unused = (g: E.Game, c: string) => g.order.find(id => g.ps[id].alive && g.ps[id].character === c && !g.ps[id].charRevealed);

const rooms = [
  find('FLOG', 'long', g => g.phase === 'resolve' && g.pending?.k === 'flog'),
  find('TONG', 'long', g => g.phase === 'resolve' && g.pending?.k === 'tongue'),
  find('STSH', 'long', g => g.phase === 'resolve' && g.pending?.k === 'ritual' && g.pending.ritual === 'stash' && !!g.pending.by && g.supply > 0),
  find('CHAP', 'quick', g => g.phase === 'mutiny' && !!g.mutiny?.result?.success && !!unused(g, 'chaplain')),
  find('NORI', 'long', g => g.phase === 'reveal' && g.nav?.final?.action === 'uprising'),
  find('RAND', 'quick', g => g.phase === 'gathering', 7, false),
];
// the sim's clock is fake: give timed phases real time on the server's clock
const now = Date.now();
for (const r of rooms) {
  const g = r.game!;
  if (g.mutiny?.until) g.mutiny.until = now + 180_000; // scenes before it take about a minute
  if (g.pending?.k === 'ritual') g.pending.until = now + 25_000;
  if (r.code === 'NORI') g.rituals = [];
}
const DATA = join(tmpdir(), `abyss-scenes-${now}`);
mkdirSync(DATA, { recursive: true });
writeFileSync(join(DATA, 'rooms.json'), JSON.stringify(rooms.map(r => ({ ...r, touched: now }))));

const pw = join(homedir(), '.cache/ms-playwright');
const exe = process.env.CHROME ?? readdirSync(pw).filter(d => d.startsWith('chromium-')).sort().map(d => join(pw, d, 'chrome-linux64/chrome')).filter(existsSync).at(-1);
const srv = spawn('npx', ['tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(PORT), NODE_ENV: 'production', ABYSS_DATA: DATA }, stdio: 'inherit' });
await new Promise(r => setTimeout(r, 2500));
const browser = await chromium.launch({ executablePath: exe });
const errors: string[] = [];
let shot = 0;
const snap = (p: Page, name: string) => p.screenshot({ path: join(SHOTS, `${String(++shot).padStart(3, '0')}-${name}.jpg`), quality: 60 });

async function phone(code: string, pid: string) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(([k, t]) => localStorage.setItem(k, t), [`abyss:${code}`, pid.replace('p', 't')]);
  const p = await ctx.newPage(); p.setDefaultTimeout(6000);
  p.on('pageerror', e => errors.push(`${code} ${pid}: ${e.message}`));
  await p.goto(`${URL}/${code}`); await p.waitForTimeout(800);
  return p;
}
async function tv(code: string) {
  const p = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  p.on('pageerror', e => errors.push(`${code} tv: ${e.message}`));
  await p.goto(`${URL}/${code}/tv`); await p.waitForTimeout(1000);
  return p;
}
const by = (code: string) => rooms.find(r => r.code === code)!.game!;
const bystander = (g: E.Game, ...not: (string | null)[]) => g.order.find(id => g.ps[id].alive && !not.includes(id))!;

async function scene(code: string, actor: string, act: (p: Page) => Promise<void>, after = 1200) {
  const g = by(code), t = await tv(code), a = await phone(code, actor), b = await phone(code, bystander(g, actor, g.captain));
  await snap(t, `${code}-tv-before`); await snap(a, `${code}-actor-before`); await snap(b, `${code}-bystander-before`);
  try { await act(a); } catch (e) { errors.push(`${code}: ${(e as Error).message.split('\n')[0]}`); }
  await t.waitForTimeout(after);
  await snap(t, `${code}-tv-after`); await snap(a, `${code}-actor-after`); await snap(b, `${code}-bystander-after`);
  return { t, a, b };
}
const pickFirst = async (p: Page) => { await p.getByRole('radiogroup').first().getByRole('radio').first().click(); await snap(p, 'picked'); await p.getByRole('button', { name: /^Choose/ }).click(); };

// Flogging and the Tongue: the Captain picks a target, the target's phone and the TV must say what happened
for (const code of ['FLOG', 'TONG']) {
  const g = by(code), target = g.order.find(id => g.ps[id].alive && id !== g.captain)!;
  const { t } = await scene(code, g.captain, pickFirst);
  const victim = await phone(code, target); await snap(victim, `${code}-target`);
  await t.waitForTimeout(500);
}
// Guns stash: the Leader hides guns; everyone sees the same ritual screen; the gift lands when time runs out
{
  const g = by('STSH'), lead = g.order.find(id => g.ps[id].role === 'leader')!, gifted = g.order.find(id => g.ps[id].alive && id !== lead)!;
  const { b } = await scene('STSH', lead, async p => {
    const row = p.locator('li', { hasText: `Sailor ${gifted.slice(1)}` }).first();
    await row.getByRole('button', { name: '+' }).click(); await row.getByRole('button', { name: '+' }).click();
    await snap(p, 'STSH-two-guns-set');
    await p.getByRole('button', { name: /^Hide \d gun/ }).click();
  });
  await b.waitForTimeout(26_000);
  const rec = await phone('STSH', gifted); await rec.getByRole('button', { name: 'Secrets' }).click(); await snap(rec, 'STSH-gift-in-secrets');
  await snap(await tv('STSH'), 'STSH-tv-after-ritual');
}
// Chaplain overturns a mutiny that has just succeeded
{
  const g = by('CHAP');
  await scene('CHAP', unused(g, 'chaplain')!, async p => {
    await p.getByRole('button', { name: /^Play the Chaplain/ }).click(); await snap(p, 'CHAP-card-open');
    await p.getByRole('button', { name: 'Reveal to all & use' }).click();
  });
}
// Cult Uprising with no rituals left
{
  const g = by('NORI');
  const { t } = await scene('NORI', g.captain, p => p.getByRole('button', { name: 'Break the seal and reveal' }).click(), 700);
  await t.waitForTimeout(1500); await snap(t, 'NORI-tv-banner');
}
// No character cards: a random first Captain, no commission
{
  const g = by('RAND');
  await scene('RAND', g.order[0], async () => {});
}
console.log(errors.length ? `ERRORS:\n${errors.join('\n')}` : 'no page errors');
await browser.close(); srv.kill(); rmSync(DATA, { recursive: true, force: true });
process.exit(errors.length ? 1 : 0);
