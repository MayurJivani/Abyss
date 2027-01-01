# ABYSS

**No one sails innocent.**

A hidden-faction pirate voyage for 5 to 11 players, played on one shared TV with everyone's phone in hand. Sailors want to reach Bluewater Bay in the east. Pirates want Crimson Cove in the west. The Cult wants the ship in the Kraken's jaws up north, or its Leader thrown to the beast.

ABYSS is a Futile Studio fan adaptation of the mechanics of *Feed the Kraken* (Funtails). The art, characters, chart and text are original. It is not affiliated with the publisher.

## Play

1. Open the site on a phone and tap **Captain a ship**. A TV tab opens at `/<CODE>/tv`. Put it on the big screen.
2. Everyone else scans the QR code on the TV, or types the four-letter code.
3. The host picks the chart (Quick Journey or Long Journey), the house rules, and raises anchor once everyone is ready.
4. Each phone shows its owner a faction and a character in private. The TV never shows who is who.

## Run it

```sh
npm install
npm run dev        # server on :4511, Vite on :5190 with the socket proxied
npm test           # engine rules, full simulated voyages at 5 to 11 seats, socket tests
npm run typecheck
npm run e2e        # builds, then plays a whole game in headless Chromium: e2e/play.ts [players] [quick|long]
```

`npm start` serves the built site and the socket on one port (`PORT`, default 4511). Rooms persist to `ABYSS_DATA` (default `./data`), so a restart resumes every table. Futile Club sign-in needs `PUBLIC_URL` (this site's origin) and optionally `CLUB_URL` (default `https://club.futile.studio`) and `CLUB_COOKIE_SECRET` (signs the Club id cookie; unset, a random key per boot signs everyone out of Club reclaim on restart).

## Layout

| Path | What |
| --- | --- |
| `shared/engine.ts` | The whole rulebook as a pure state machine, plus the per-player `view()` that decides what each screen may see |
| `shared/rules.ts` | Crew compositions, mutiny thresholds, off-duty rules, the two navigation decks |
| `shared/maps.ts` | The two charts as data: spaces, arrows, actions, goals, supply line |
| `shared/characters.ts` | Character abilities as data (timing, reveal, reuse, targets) with small apply functions |
| `shared/sim.ts` | Bots and invariants used by the tests |
| `server/index.ts` | Socket.IO server: rooms, tokens, rate limits, timers, persistence |
| `src/` | React client: `Console.tsx` (TV), `Controller.tsx` (phone), `Board.tsx` (chart), `art.tsx` (all illustrations), `sound.ts` (synthesised audio) |
| `deploy/` | Coolify compose, Caddy block and box script for Jinx |

See [HOW-IT-WORKS.md](HOW-IT-WORKS.md) for the rules as implemented and the security model.

## Deploy

Same path as every FRC app (see `../DEPLOY.md`). Push to `main` builds `ghcr.io/mayurjivani/abyss` and Coolify pulls it. Run `deploy/deploy.sh` once to create `/var/lib/private/abyss` and the `abyss.futile.studio` Caddy block. Port 4511.
