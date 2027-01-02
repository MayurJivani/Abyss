<div align="center">

# ABYSS

**No one sails innocent.**

[Play it](https://abyss.futile.studio) · [How it works](HOW-IT-WORKS.md) · [Futile Studio](https://futile.studio)

[![live](https://img.shields.io/badge/live-abyss.futile.studio-0d0b19?style=flat-square&labelColor=0b0b0b)](https://abyss.futile.studio)
![React](https://img.shields.io/badge/React-19-0b0b0b?style=flat-square&logo=react)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4-0b0b0b?style=flat-square&logo=socketdotio)
![last commit](https://img.shields.io/github/last-commit/MayurJivani/Abyss?style=flat-square&labelColor=0b0b0b&color=0d0b19)

</div>

> **Futile Studio** · Games, party game · Live since Dec 2026

A hidden-faction pirate voyage for 5 to 11 players, played on one shared TV with everyone's phone in hand. Sailors want to reach Bluewater Bay in the east. Pirates want Crimson Cove in the west. The Cult wants the ship in the Kraken's jaws up north, or its Leader thrown to the beast.

ABYSS is a Futile Studio fan adaptation of the mechanics of *Feed the Kraken* (Funtails). The art, characters, chart and text are original. It is not affiliated with the publisher.

## Play

1. Open the site on a phone and tap **Captain a ship**. A TV tab opens at `/<CODE>/tv`. Put it on the big screen.
2. Everyone else scans the QR code on the TV, or types the four-letter code.
3. The host picks the chart (Quick Journey or Long Journey), the house rules, and raises anchor once everyone is ready.
4. Each phone shows its owner a faction and a character in private. The TV never shows who is who.

## Stack

React 19 and Vite on the client, Tailwind 4 and motion for the look, and an Express 5 plus Socket.IO server run with tsx. The rules live in `shared/` as a pure state machine that both sides import.

## Run it

Needs Node 20 or newer.

```sh
npm install
npm run dev        # server on :4511, Vite on :5190 with the socket proxied
npm run build      # client build
npm start          # serves the built site and the socket on one port
```

## Configuration

| Variable | Default | What |
| --- | --- | --- |
| `PORT` | `4511` | Port for the site and the socket |
| `ABYSS_DATA` | `./data` | Where rooms persist, so a restart resumes every table |
| `PUBLIC_URL` | `http://localhost:5190` | This site's origin, needed for Futile Club sign-in |
| `CLUB_URL` | `https://club.futile.studio` | Futile Club to sign in against |
| `CLUB_COOKIE_SECRET` | random per boot | Signs the Club id cookie. Unset, a restart signs everyone out of Club reclaim |

## Tests

```sh
npm test           # engine rules, full simulated voyages at 5 to 11 seats, socket tests
npm run typecheck
npm run e2e        # builds, then plays a whole game in headless Chromium: e2e/play.ts [players] [quick|long]
```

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

Push to `main` builds `ghcr.io/mayurjivani/abyss` and Coolify pulls it. Run `deploy/deploy.sh` once to create `/var/lib/private/abyss` and the `abyss.futile.studio` Caddy block. `CLUB_COOKIE_SECRET` is read from `/etc/apps/abyss.env` on the box.

Port on Jinx: 4511 (abyss.futile.studio). Check or pick ports with FRC/port.sh; the full table is in FRC/DEPLOY.md.

## Licence

No licence file yet, all rights reserved.

---

<p align="center">
  <a href="https://futile.studio"><img src="https://raw.githubusercontent.com/MayurJivani/MayurJivani/main/assets/futile-studio.png" alt="futile.studio" width="180"></a>
  <br>
  <sub>Built by <a href="https://github.com/MayurJivani">Mayur Jivani</a>. Everything is futile. Do it anyway.</sub>
</p>
