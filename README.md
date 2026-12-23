# Ink Duel

A playable browser experiment in bringing a six-stroke sketch to life. Plain JavaScript and Canvas draw the game. A local Node server pairs two players and simulates their match.

[Watch a 17-second gameplay clip](demo/ink-duel.webm) from a CPU fight. The video is silent. The game has synthesized sound effects.

## Player names and patch notes

On first visit, enter a name of up to 16 characters. Closing the prompt without saving uses **Player 1** for this visit. Click the pencil on the home screen to rename yourself.

The latest notes appear once per patch and can be reopened with **Patch notes** beside **How to play**. For a new release, give [public/patch.js](public/patch.js) a new unique `id` and update its title and changes. Keep the ID unchanged for copy edits. The browser remembers the name and last seen patch separately, using session storage if persistent storage is blocked.

## Weapon moves

[Watch the scythe and dual swords in motion](demo/blades.webm), including a slow-motion replay. Try them with **Use example** and **Preview moves**, then press **K** or **Power** in a fight.

- **Scythe** — Start at a hand, draw a long shaft, then curve a broad blade out and down. The overhead sweep does 19 damage. You can also draw the shaft and hook separately.
- **Dual swords** — Draw a pointed blade with a grip at each hand. The strokes stay attached to separate hands. The crossing slash lands once for 15 damage. If recognition misses, set each blade to **Greatsword** in **Edit stroke**. Two blades by the same hand do not count as a pair.

| Ranged weapon | Ammo per refill | Damage per hit | Automatic reload |
| --- | ---: | ---: | ---: |
| Pistol | 4 | 6 | 3 seconds |
| Bow | 3 | 9 | 3.5 seconds |

Each round starts full. The last shot starts the reload. Watch the ammo marks below each fighter's health bar. Movement, punches and defense remain available during reload after the shot's recovery.

## Start

Use Node.js 24 LTS or newer (minimum 22.13 for [built-in SQLite](https://nodejs.org/api/sqlite.html)). From the project directory, run the following in PowerShell.

```powershell
npm.cmd ci
npm.cmd start
```

Open [Ink Duel](http://127.0.0.1:4173). On macOS and Linux use `npm` in place of `npm.cmd`. The game server serves the installed fonts and all artwork locally. The default address is loopback. Set `PORT` or `HOST` in the environment before starting to change the listener.

- **Practice vs CPU** starts an untimed drawing session. Set the CPU level, sound or camera motion in Settings.
- **Find match** joins a real queue on this server. Open two windows and choose it in each. Click **Wait for a player** to disable the eight-second CPU fallback. The pencil beside the player name lets you change your name.
- Two people can test with separate devices on a trusted network if the server listens on its local network address and both open that same address. This prototype has no accounts or moderation.

## Run with Docker

Run `docker compose up -d --build --wait` and open [the containerized game](http://127.0.0.1:4174). Run `node deploy/check.mjs http://127.0.0.1:4174` after installing the local Node dependencies to check the site and WebSocket. Stop the game with `docker compose down`.

For public multiplayer, follow the [Ubuntu deployment guide](DEPLOY.md). It uses the existing host Nginx and a separate HTTPS site for `inkduel.alfino.dev`.

## Server stats

Set a unique `STATS_PASSWORD` in the project’s ignored `.env` file. Docker Compose reads it when creating the game container. For local development without Docker use `node --env-file=.env server.js`. Open `/stats` on the same host as the game. A blank password disables access. See the [VPS instructions](DEPLOY.md#private-server-stats).

The page refreshes every ten seconds. The server counts one visitor per browser profile with the game open. Active players include matchmaking, drawing and combat, including CPU practice. The dashboard itself and server health checks are excluded. Tabs share a random browser ID when storage is available. Clearing storage or switching devices creates a new ID. These figures are estimates, since browsers report their own presence.

Daily totals change at midnight in Jakarta. Match counts cover multiplayer rooms from pairing through the final result, including drawing time. A disconnect before completion counts once per room. Abrupt server stops can interrupt matches without recording a result. SQLite stores daily totals and a hash of each visitor ID with its latest visit and play dates. The statistics database does not store names, IP addresses, passwords or drawings.

## Try the drawing system

1. Draw the head as a loop. Use a line down the middle for the spine, a single sweep for both arms, and two legs joined at the hip in one stroke. **Use example** fills in this four-stroke starting point. You can undo it.
2. Draw a line near a hand. It should become a club. Spend the sixth stroke on an arrowhead near the far end to create a spear. Click the weapon name for more examples. **Edit stroke** lets you select any stroke by number and correct its meaning.
3. Click **Preview moves** to watch the rig. Click the HP value to inspect the drawing score. Hit **Ready** when you like the result.
4. Win two rounds. At 1–1, both players get three strokes to add gear before the deciding round. The original strokes stay locked. Draw armor over the chest or a shield by a hand.

Multiplayer allows 90 seconds for the first drawing and 45 for upgrades. Both players can finish early. During drawing the server holds drafts privately. If time expires it uses the latest completed strokes, or the example fighter for a blank first drawing. Disconnecting ends the match.

## Controls

| Action | Keys |
| --- | --- |
| Move | A / D or left / right |
| Jump | W or up |
| Dash | Space |
| Punch chain | J |
| Weapon or heavy kick | K |
| Guard | L or left Shift |
| Pause CPU play or leave | Esc |
| Undo / redo in the editor | Ctrl+Z / Ctrl+Y |

Tap guard just before a melee strike to parry. Blocking consumes the thin guard bar. Let go to recover. Hold an attack to repeat it. A jump attack becomes a dive kick. Touch controls support simultaneous movement and attacks. A live match continues while the menu is open.

A round lasts 60 seconds of combat time. A knockout wins immediately. Otherwise the higher remaining health percentage wins, with sudden death on a tie.

## How it works

- [ink.js](public/ink.js) resamples each line, looks for a head loop, estimates the body axis and extremities, and binds points to nearby bones. It checks for limbs meeting the spine and gives missing limbs light fallback lines. A complete, connected, balanced body earns up to 40 points over the 80 HP base. Armor adds 12 once. The score measures geometry.
- Gear recognition uses line straightness, curvature, closure, corners, position and contact between strokes. A shaft and tip can share a grip. The latest offensive item powers K. Older weapons are stowed. Shield and armor bonuses coexist with an offensive weapon. Reach and visual scale are capped so a page-wide stroke cannot hit the whole arena.
- [motion.js](public/motion.js) combines authored poses and inverse kinematics. The renderer moves the actual sampled ink along posed limbs. [arena.js](public/arena.js) projects those joints, the paper grid and ink effects through a perspective camera. This is a 2.5D fighter with movement on one fighting plane.
- [combat.js](public/combat.js) advances fixed 60 Hz simulation steps. The server computes player stats and resolves live hits, round changes and upgrades. Browser clients interpolate positions. The same simulation runs locally for CPU practice. [sound.js](public/sound.js) synthesizes short effects with Web Audio.

## Limits and next experiment

The model expects an approximately upright, humanoid figure. Loops, overlapping marks, very unusual proportions and complicated weapons can bind to the wrong body part. A user correction changes a stroke's role. It cannot place an individual joint. The pose library and hit effects are a first playable pass. The match server is in memory and aimed at low-latency tests. It has no reconnection or rollback.

A useful next playtest would collect consensual, anonymous example sketches and player corrections. Measure how often the first guess needs correction separately for heads, limbs and each item. Review motion at contact and recovery for those same sketches. That evidence can guide whether to improve the geometry rules, add draggable joints, or train a classifier.

## Verify

```powershell
npm.cmd test
npx.cmd playwright install chromium
npm.cmd run test:browser
```

The recognition tests include 360 procedurally varied stick figures and 960 variations of the eight single-stroke guide items. Separate tests check paired swords. These are regression cases derived from the same examples used to tune the geometry rules. Accuracy on real players' drawings is still an open question.

The browser checks use a separate local test server. They cover pointer and touch drawing, undo, preview, private matching, synchronized combat, a complete 2–1 match, disconnection and a 2–0 replay flow against the CPU. Screenshots go under `.test-output/`. Set `BROWSER_PATH` to an existing Chromium executable to use it instead of installing one.

[Artwork notes and prompts](ARTWORK.md) cover the original title illustration, lettering and arena background. [Product brief](PRODUCT.md) records the scope. [Design notes](DESIGN.md) document the visual system.

