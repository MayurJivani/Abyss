// Plays one whole voyage in real browsers: a TV page and N phones, every move made by tapping the UI.
// Usage: npm run e2e [-- players map]   Screenshots land in e2e/shots/.
import { chromium, type Page } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const N = Number(process.argv[2] ?? 6), MAP = process.argv[3] ?? 'quick', PORT = Number(process.env.E2E_PORT ?? 4598);
const SHOTS = join(import.meta.dirname, 'shots');
rmSync(SHOTS, { recursive: true, force: true }); mkdirSync(SHOTS, { recursive: true });

const pw = join(homedir(), '.cache/ms-playwright');
const exe = process.env.CHROME ?? readdirSync(pw).filter(d => d.startsWith('chromium-')).sort().map(d => join(pw, d, 'chrome-linux64/chrome')).filter(existsSync).at(-1);
const srv = spawn('npx', ['tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(PORT), NODE_ENV: 'production', ABYSS_DATA: join(tmpdir(), `abyss-e2e-${Date.now()}`) }, stdio: 'inherit' });
await new Promise(r => setTimeout(r, 2500));
const URL = `http://localhost:${PORT}`;
const browser = await chromium.launch({ executablePath: exe });
const errors: string[] = [];
const watch = (p: Page, who: string) => { p.on('pageerror', e => errors.push(`${who}: ${e.message}`)); p.on('console', m => m.type() === 'error' && errors.push(`${who}: ${m.text()}`)); };

let shot = 0;
const snap = async (p: Page, name: string) => p.screenshot({ path: join(SHOTS, `${String(++shot).padStart(3, '0')}-${name.replace(/\W+/g, '-')}.jpg`), quality: 60 });

const phoneCtx = () => browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const phones: Page[] = [];
for (let i = 0; i < N; i++) { const p = await (await phoneCtx()).newPage(); p.setDefaultTimeout(5000); watch(p, `phone${i}`); phones.push(p); }
const tvCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });

// host creates the ship
const host = phones[0];
await host.goto(URL);
await snap(host, 'landing-phone');
await host.getByRole('button', { name: 'Captain a ship' }).click();
await host.getByLabel('Your name aboard').fill('Anne');
const [popup] = await Promise.all([host.context().waitForEvent('page'), host.getByRole('button', { name: /Open the ship/ }).click()]);
await popup.close();
await host.waitForURL(/\/[A-Z]{4}$/);
const code = new globalThis.URL(host.url()).pathname.slice(1);
const tv = await tvCtx.newPage(); watch(tv, 'tv');
await tv.goto(`${URL}/${code}/tv`);

const names = ['Anne', 'Bart', 'Calico', 'Dorrit', 'Edda', 'Flint', 'Grace', 'Hob', 'Ivy', 'Jory', 'Kidd'];
for (let i = 1; i < N; i++) {
  await phones[i].goto(`${URL}/${code.toLowerCase()}`);
  await phones[i].getByLabel('Your name aboard').fill(names[i]);
  await phones[i].getByRole('button', { name: 'Climb aboard' }).click();
  await phones[i].getByRole('button', { name: 'Mark me ready' }).click();
}
if (MAP === 'long') await host.getByRole('button', { name: /Long Journey/ }).click();
// a controlled toggle: it flips once the server confirms
const quick = host.getByLabel(/tap Continue to skip a pause/);
await quick.click();
while (!(await quick.isChecked())) await host.waitForTimeout(100);
await tv.waitForTimeout(600);
await snap(tv, 'tv-lobby'); await snap(host, 'phone-host-lobby'); await snap(phones[1], 'phone-guest-lobby');
await host.getByRole('button', { name: 'Raise anchor' }).click();

// secret reveal: hold the seal, then acknowledge
for (const [i, p] of phones.entries()) {
  const seal = p.getByRole('button', { name: 'Hold to reveal your faction' });
  await seal.waitFor();
  const box = (await seal.boundingBox())!;
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down();
  await p.waitForTimeout(400);
  if (i < 3) await snap(p, `phone${i}-role`);
  await p.mouse.up();
  await p.getByRole('button', { name: 'I have seen it' }).click();
}
await snap(tv, 'tv-first-watch');

/** One bot move for a phone: tap whatever this sailor is being asked to do. Returns true when it acted. */
async function move(p: Page, i: number): Promise<string | null> {
  const btn = (name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' });
  const on = async (name: string | RegExp) => { const b = btn(name).first(); return (await b.count()) && await b.isVisible() && await b.isEnabled() ? b : null; };
  await p.getByRole('button', { name: 'Orders' }).click().catch(() => {});
  const cont = await on('Continue');
  if (cont) { await cont.click(); return 'continue'; }
  const play = await on(/^Play the /);
  if (play && Math.random() < 0.3) {
    await play.click();
    const card = p.locator('section', { has: btn('Not yet') });
    const picks = card.locator('.flex-wrap button');
    if (await picks.count()) await picks.first().click();
    await snap(p, `phone${i}-ability-open`);
    const use = card.getByRole('button', { name: /Reveal to all & use|Replace the/ }).first();
    if (await use.isEnabled()) { await use.click(); await p.waitForTimeout(200); await snap(p, `phone${i}-ability-used`); return 'ability'; }
    await btn('Not yet').click();
  }
  if (await p.getByText('Appoint your officers').count()) {
    const lt = p.getByRole('button', { name: / as Lieutenant$/ }), nav = p.getByRole('button', { name: / as Navigator$/ });
    const n = await lt.count();
    const ok: number[] = [];
    for (let k = 0; k < n; k++) if (await lt.nth(k).isEnabled()) ok.push(k);
    if (ok.length >= 2) { await lt.nth(ok[0]).click(); await nav.nth(ok[1]).click(); } else await nav.first().click();
    await btn('Announce the team').click(); return 'appoint';
  }
  if (await p.getByRole('radiogroup', { name: 'Guns to commit' }).count()) {
    const r = Math.random();
    if (r < 0.25) await p.getByRole('radio', { name: '2' }).click().catch(() => {});
    const b = await on(/Commit|Stay loyal/); if (b) { await b.click(); return 'guns'; }
  }
  if (await p.getByText(/choose a card to sink/).count()) {
    await p.getByRole('button', { name: /West|East|North/ }).first().click();
    await btn('Sink it, file the other').click(); return 'keep';
  }
  if (await p.getByText('Navigator: set the course').count()) {
    if (Math.random() < 0.12) { await btn('Refuse command…').click(); await snap(p, `phone${i}-refuse`); await btn('Leap').click(); return 'leap'; }
    await p.getByRole('button', { name: /West|East|North/ }).nth(Math.random() < .5 ? 0 : 1).click();
    await btn('Sink it and return the logbook').click(); return 'steer';
  }
  for (const name of ['Break the seal and reveal', 'Close your eyes', 'Leave it']) { const b = await on(name); if (b) { await b.click(); return name; } }
  const group = p.getByRole('radiogroup').first();
  if (await group.count()) {
    await group.getByRole('radio').first().click();
    const b = await on(/^(Confirm|Choose|Feed them|Convert)/); if (b) { await b.click(); return 'pick'; }
  }
  if (await on('Hide 0 guns') === null && await p.getByText('Hide 0 guns').count()) {
    await p.getByRole('button', { name: '+' }).first().click(); await btn(/Hide \d gun/).click(); return 'stash';
  }
  return null;
}

const seen = new Set<string>();
let idle = 0;
for (let turn = 0; turn < 400; turn++) {
  if (await tv.getByText(/wins?$/).count()) break;
  let acted = false;
  for (const [i, p] of phones.entries()) {
    // a timed phase can end mid-click and unmount the button: that is not a UI bug
    const did = await move(p, i).catch(e => { const m = (e as Error).message; if (!m.includes('detached from the DOM')) errors.push(`move ${i}: ${m.split('\n')[0]}`); return null; });
    if (!did) continue;
    acted = true;
    const key = did === 'guns' ? 'guns' : did;
    if (!seen.has(key)) { seen.add(key); await snap(p, `phone${i}-${key}`); await tv.waitForTimeout(300); await snap(tv, `tv-after-${key}`); }
    await p.waitForTimeout(150);
  }
  const phase = await tv.locator('[aria-live="polite"] h3').first().textContent().catch(() => '');
  if (phase && !seen.has(`tv:${phase}`)) { seen.add(`tv:${phase}`); await snap(tv, `tv-${phase}`); }
  // every screen a sailor can be shown, once each: the waiting ones must read clearly too
  for (const [i, p] of phones.entries()) {
    const h = (await p.locator('main h2').first().textContent({ timeout: 300 }).catch(() => ''))?.replace(new RegExp(names.join('|'), 'g'), 'X');
    if (h && !seen.has(`ph:${h}`)) { seen.add(`ph:${h}`); await snap(p, `phone${i}-${h}`); }
  }
  if (!acted) { if (++idle > 60) { errors.push('stuck'); break; } await tv.waitForTimeout(500); } else idle = 0;
}
await tv.waitForTimeout(2500);
await snap(tv, 'tv-end');
for (const [i, p] of phones.slice(0, 2).entries()) await snap(p, `phone${i}-end`);
await phones[1].getByRole('button', { name: 'Secrets' }).click().catch(() => {});
await phones[1].waitForTimeout(600); // tabs cross-fade
await snap(phones[1], 'phone1-secrets');
await phones[1].getByRole('button', { name: 'Chart' }).click().catch(() => {});
await phones[1].waitForTimeout(600);
await snap(phones[1], 'phone1-chart');
await tv.waitForTimeout(20_000);
await snap(tv, 'tv-end-scrolled');
await phones[1].getByRole('button', { name: 'Rules' }).click().catch(() => {});
await phones[1].waitForTimeout(600);
await snap(phones[1], 'phone1-rules');
console.log('steps seen:', [...seen].join(', '));
console.log(errors.length ? `ERRORS:\n${errors.join('\n')}` : 'no page errors');
await browser.close(); srv.kill();
process.exit(errors.filter(e => !e.startsWith('move')).length ? 1 : 0);
