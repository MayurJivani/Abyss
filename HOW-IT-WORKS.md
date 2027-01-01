# How ABYSS works

## Architecture

The same shape as BLEEP: one Node process serves the built React site and a Socket.IO channel on one port.

- `shared/engine.ts` is the whole game as pure functions over a `Room`. Every player action is one exported function (`appoint`, `commit`, `keepCard`, `steer`, `jump`, `reveal`, `target`, `ritualChoice`, `ability`, ...). Illegal moves throw `RuleError` and change nothing.
- `server/index.ts` maps socket events to those functions, persists rooms, runs timers (mutiny reveal, ritual window) and after every change sends each socket its own `view(room, pid)`.
- `view()` is the only way state leaves the server. The TV gets `view(room, null)`, which has no `secret` block at all.

## Rules as implemented

Taken from the official rulebook.

**Crews.** 5 players: one Cult Leader plus three Sailors and one Pirate, or two and two (one bag removed unseen). 6: 3/2. 7: 4/2. 8: 4/3. 9: 5/3. 10: 5/4. 11: 5/4 plus one Cultist. Every crew has one Cult Leader. Pirates see each other. The Cult Leader and the starting Cultist do not know each other.

**Commission.** Whoever is dealt the commission card is the first Captain, reveals it, and draws a replacement character.

**Round.**
1. *Appoint.* The Captain names a Lieutenant and a Navigator: not themselves, not each other, not off duty. With only one other crew member alive, that one navigates alone.
2. *Loyalty.* Everyone but the Captain commits 0 or more guns in secret. Nothing is shown until all have committed. Thresholds: 3 guns at 5 to 7 players, 4 at 8 to 9, 5 at 10 to 11. On success the top contributor becomes Captain and every committed gun goes to the supply; ties are broken as in the rulebook, by the deposed Captain eliminating tied players one at a time, each eliminated player choosing the next. Silenced players' guns count toward the total but not toward command. No navigation and no off-duty changes after a mutiny. On failure the guns go back.
3. *Navigation.* Fewer than 4 cards in the deck: the Deep Sea is shuffled back. Captain and Lieutenant draw two each, sink one, file one. The logbook is shuffled, the Navigator sinks one, and the Captain reveals the last card, which goes to the Captain's résumé and never returns to the deck. Order: move the ship, then the space's action, then the card's action.
4. *Off duty.* 5 to 6: Navigator. 7 to 8: Lieutenant and Navigator. 9 to 11: all three. Last round's markers are cleared first.

**Denial of command.** The Navigator may leap overboard: both logbook cards sink, they are eliminated, and the Captain appoints an emergency Navigator, who may be off duty. No mutiny, same Lieutenant, navigation is repeated. If nobody is left, the Captain navigates alone. The Cult Leader cannot win by leaping.

**Map actions.** Cabin Search (Captain privately sees a faction; target becomes unconvertible), Flogging (everyone learns one faction the target is not; unconvertible), Off with the Tongue (no words, never Captain, guns count zero for command), Feed the Kraken (target eliminated; the Cult Leader fed means the Cult wins). Each space fires once.

**Card actions.** Drunk (command passes clockwise to the next living, non-silenced player with the fewest résumé cards), Disarmed (Navigator loses a gun), Armed (Navigator gains a gun, Long Journey only), Mermaid (a chosen player sees the last three sunk cards), Telescope (a chosen player sees the top card and keeps or sinks it), Cult Uprising (next Cult Ritual).

**Rituals.** Three Conversions, one Guns Stash, one Cult Cabin Search. Every phone shows the ritual screen for the same 20 seconds, so the Leader's phone looks like everyone else's. Only the Leader can act. A conversion makes the target a Cultist and tells them who the Leader is.

**Victory.** Bluewater Bay: Sailors. Crimson Cove: Pirates. The Kraken, or the Leader fed: Cult (Leader plus all Cultists). The dead win with their faction.

## Charts

Both charts are fixed data in `shared/maps.ts`, built on a doubled-height hex grid. Red moves north-west, blue north-east, yellow due north, so every card gains northing and every voyage ends. The Long Journey is longer, adds Flogging, Off with the Tongue, three Feed spaces and a supply line that refills every gun supply to three. Goal widths were tuned with bot games so each faction wins a fair share at every seat count (see the `full voyages` test).

## Characters

`shared/characters.ts` holds 14 playable characters plus the commission. Each entry declares its phases, whether it is reusable, whether playing it reveals the card, and what it may target. The engine only checks those fields and runs `apply()`, which either edits state through a small context, sets a flag the engine already reads (`mutiny.doubled`, `mutiny.overturned`), or returns a follow-up the engine performs (`helm`, `reappoint`). Adding a character means adding one entry.

## Security

- **Identity.** Joining returns a random UUID token (122 random bits), kept in `localStorage` under the room code. Nothing else is stored in the browser. A seat can only be resumed with its token; a new tab with the same token takes over the seat.
- **Rejoin from a new device.** Typing the code and the name of a dropped seat never hands it over on its own: anyone who knows both could read that hand. The join waits as a request, and the current host's phone shows "<name> wants their seat back" with Allow and Deny. Allow reseats the device with a fresh token (the old one dies) and sends it that seat's full view; before that it is not in the room and sees nothing. Deny, 2 minutes without an answer, the seat connecting again, or the asker leaving all end the request. One request per seat. With nobody connected to approve, the name claim is refused.
- **Club reclaim.** After a good Club callback the server sets `abyss_club_id`: httpOnly, holding the verified `sub` with an HMAC signature (`CLUB_COOKIE_SECRET`, or a random key per boot, which logs everyone's Club id out on restart). A seat records the sub it boarded with, and that signed sub takes its dark seat back without asking. The readable `abyss_club` cookie holds only the display name for the form and is never trusted.
- **Private delivery.** Each socket receives only `view(room, itsPid)`. Factions, characters, hands, the logbook, mutiny commitments before the reveal, notes, ritual choices and conversions exist only in the owner's `secret` block. The tests walk thousands of states and check no foreign secret appears in any view.
- **Locked rooms.** After the anchor is raised, joining is refused. Host actions check the host id. Host changes only when the host is gone past a grace period.
- **Replays and races.** Every state change bumps `seq`. An action that carries an older `seq` is refused, so a duplicate tap or a replayed packet cannot land twice. Node runs handlers one at a time, so simultaneous commits are serialised.
- **Enumeration.** Room codes are random. Each socket has a sliding-window rate limit; a socket that keeps hitting missing rooms is disconnected. Wrong codes also count against the address (60 per 10 minutes, Cloudflare's header trusted only from loopback), but an address whose crew is already aboard a ship still reaches that ship, and a valid berth token always resumes, so one typo-prone party behind a NAT never locks out its own TV or phones. One address may open 30 ships per 10 minutes, and an emptied lobby is deleted at once.
- **Headers.** A strict CSP (`'self'` only; `blob:` scripts for Knock's AudioWorklet, `data:` images for the CSS textures), `nosniff`, `same-origin` referrer, and no framing. Missing files are a 404, not the app page.
- **Object keys.** Chart ids and ability targets are checked with `Object.hasOwn`, so `__proto__` or `constructor` never reads as a real entry.
- **Randomness.** Shuffles and deals use `crypto.randomInt`.
- **Persistence.** Rooms are written to `ABYSS_DATA/rooms.json` (mode 600) and reloaded on start. Idle rooms expire after 12 hours.

## Sound

All audio is synthesised with Web Audio in `src/sound.ts`: surf, wind, creaking timbers, thunder, card slides, gun clicks, drums, the Kraken. Nothing to license. The TV plays ambience after the first tap; players can mute, turn ambience off, set effects volume, reduce motion and switch to high contrast.
