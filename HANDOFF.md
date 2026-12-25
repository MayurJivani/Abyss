# Handoff: swarm/2026-12-25

Branch `swarm/2026-12-25`, not merged. Review, then merge to `main` yourself.

## What changed

| Area | Commit | What |
| --- | --- | --- |
| Dependencies | Update dependencies (motion 15, vitest 5), fix audit, Node 26 LTS images | Every package on latest, `npm audit` clean, Docker and CI on `node:26-alpine` |
| Dependencies | Update fontsource packages to 6 | Fonts 5.x to 6.0; same family names, build and fonts checked |
| Security | Add CSP and security headers, per-address code-guess limit, own-key checks | Strict CSP, `nosniff`, referrer policy, no framing; SPA fallback skips file paths; wrong codes cost the address (60 per 10 min) without locking a NAT'd party out of its own ship; `Object.hasOwn` on chart ids and ability targets |
| Security and bugs | Limit new ships per address, sink emptied lobbies, hand over host | 30 new ships per address per 10 min plus a 10,000-room cap (the code space is 160,000 and `newCode` loops until free, so a full harbour would have hung the server); an emptied lobby is deleted; when the host is gone while nobody was aboard (e.g. after a restart) the host passes on once a sailor returns, so `nudge` and rematch are not stuck |
| Performance | Lazy-load the TV and phone screens | Landing entry 560 kB to 479 kB; Controller and Console load on demand |
| UI | TV lobby code and QR scale; shorter create button; labels | At 1280 px the 8.5rem code ran under the crew panel; now `clamp()`. Gun stash steppers and "Put ashore" got screen reader labels |
| Features | Invite a sailor; return to your last ship | Lobby button shares the boarding link (Web Share, clipboard fallback); landing shows "Return to ship XXXX" while this browser still holds a berth; leaving a ship forgets its token |

Every security fix has a socket test in `server/server.test.ts`.

## What failed and the fix

| Failed | Fix |
| --- | --- |
| Earlier agent was cut off with the security work uncommitted | Reviewed, tests and a browser check under the new CSP passed, committed as is |
| Landing "Three loyalties" looked empty in full-page screenshots | Not a bug: `whileInView` cards. The screenshot script now scrolls the page first |
| TV lobby room code overlapped the crew panel at 1280 px | `clamp()` on the code size, QR size and gap |
| `newCode()` could loop forever once every code was taken | Room cap plus per-address create limit, emptied lobbies freed |

## Not applicable

- Word content: ABYSS has no word, prompt or card-text lists (characters and charts are fixed game data).
- No TODO comments, unchecked boxes or earlier HANDOFF existed.

## Left for the owner

- Merge the branch and deploy as usual (not done here).
- The per-address limits trust `cf-connecting-ip` when the request comes from loopback (same as Noggin). If Caddy is ever reachable without Cloudflare in front, that header can be forged to dodge the per-address limits; the per-socket limits still hold.
- Add the GUIDELINES trap "a room-code generator that loops until a free code hangs once the space fills; cap rooms per address and globally" to `~/Projects/FRC/GUIDELINES.md` (this pass was limited to the Abyss folder).

## Next-session prompt

> Continue on ABYSS (`~/Projects/FRC/Abyss`). Read HANDOFF.md and HOW-IT-WORKS.md. Branch `swarm/2026-12-25` added CSP and headers, per-address code-guess and create limits, emptied-lobby cleanup, host handover after a restart, lazy screens, TV lobby scaling, an invite button and "Return to ship". Check it on a real phone and TV (Knock under the CSP especially), then merge if happy. Next ideas: split `motion` out of the landing chunk, and a rejoin hint on the TV for phones that lost their token.
