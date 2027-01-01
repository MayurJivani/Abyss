import { Router } from 'express';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { STATE_COOKIE, type createClubSso } from './club-sso.js';

/** Readable by the page, only to prefill the boarding name. Never trusted for anything. */
export const CLUB_COOKIE = 'abyss_club';
/** httpOnly and HMAC-signed: only a sub that club.finish() verified can reclaim a berth. */
export const CLUB_ID_COOKIE = 'abyss_club_id';
// shortcut: random per boot, signed cookies die on restart; set CLUB_COOKIE_SECRET to keep them
const SECRET = process.env.CLUB_COOKIE_SECRET || randomBytes(32);
const mac = (sub: string) => createHmac('sha256', SECRET).update(sub).digest('base64url');
export const signSub = (sub: string) => `${Buffer.from(sub).toString('base64url')}.${mac(sub)}`;
const RETURN_COOKIE = 'club_return';
// Only home or a ship link, so the callback can never redirect off-site.
const safeReturn = (p: unknown) => (typeof p === 'string' && /^\/([A-Za-z]{4})?$/.test(p) ? p : '/');

const readCookie = (header: string | undefined, name: string) => {
  const v = header?.split(/;\s*/).find(c => c.startsWith(name + '='))?.slice(name.length + 1);
  try { return v === undefined ? undefined : decodeURIComponent(v); } catch { return undefined; }
};

/** The Club sub this server signed, or null for a missing, unsigned or forged cookie. */
export function clubSub(header: string | undefined): string | null {
  const [b, m, extra] = (readCookie(header, CLUB_ID_COOKIE) ?? '').split('.');
  if (!b || !m || extra !== undefined) return null;
  const sub = Buffer.from(b, 'base64url').toString('utf8'), want = Buffer.from(mac(sub)), got = Buffer.from(m);
  return sub && got.length === want.length && timingSafeEqual(got, want) ? sub : null;
}

/** GET /auth/club/start and /auth/club/callback (Club SSO.md, room-only game). */
export function clubRoutes(club: ReturnType<typeof createClubSso>) {
  const r = Router();
  // The browser reaches us through PUBLIC_URL; behind Caddy req.protocol is plain http.
  const secure = club.callback.startsWith('https:');
  const short = { httpOnly: true, secure, sameSite: 'lax', path: '/auth/club' } as const;

  r.get('/auth/club/start', (req, res) => {
    const { url, state } = club.start();
    res.cookie(STATE_COOKIE, state, { ...short, maxAge: 600_000 });
    res.cookie(RETURN_COOKIE, safeReturn(req.query.return), { ...short, maxAge: 600_000 });
    res.redirect(url);
  });

  r.get('/auth/club/callback', async (req, res) => {
    res.clearCookie(STATE_COOKIE, short);
    res.clearCookie(RETURN_COOKIE, short);
    const back = safeReturn(readCookie(req.headers.cookie, RETURN_COOKIE));
    try {
      const p = await club.finish(req.query, readCookie(req.headers.cookie, STATE_COOKIE));
      res.cookie(CLUB_COOKIE, JSON.stringify({ name: p.name ?? '' }), { secure, sameSite: 'lax', maxAge: 30 * 86400_000, path: '/' });
      res.cookie(CLUB_ID_COOKIE, signSub(p.sub), { httpOnly: true, secure, sameSite: 'lax', maxAge: 30 * 86400_000, path: '/' });
      res.redirect(`${back}?club=ok`);
    } catch (e) {
      console.warn('club sign-in failed:', (e as Error).message);
      res.redirect(`${back}?club=failed`);
    }
  });
  return r;
}
