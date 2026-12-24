# Snake Battles

A 3D snake fighting game that runs in the browser, built for phones first.

**Play: https://hunterh37.github.io/snake-battles/**

- **Mortal Coil**: one on one, best of three, 3-2-1 start, combos, ultimates and a finisher.
- **Battle Royale**: ten snakes, eggs that heal and level you up, power gems and a closing ring.
- Offline against bots (three difficulty levels and a five-rival gauntlet), online quick match, or a private room with an invite link.

## The six

| Snake | What makes it different |
| --- | --- |
| Khepra, king cobra | Bites stack venom, Sunlash detonates it |
| Magmaw, horned viper | Builds heat until every hit burns |
| Volta, sea krait | Moving charges the next hit, dashes through rivals |
| Nyx, black mamba | Teleports, vanishes, hits harder from behind |
| Borea, ice python | Unblockable grab, chill that freezes solid |
| Dustbell, rattlesnake | Counter stance, guard breaker, returning bell |

## How it is built

- `sim/`: the fight simulation, fighter data and bots. No dependencies; the same code runs in the browser and on the server.
- `server/`: authoritative 30 Hz WebSocket match server with matchmaking, rooms, bot fill and reconnect.
- `client/`: three.js renderer, UI, vector art, synthesised audio, and client prediction with server reconciliation.
- `tools/sculpt.mjs`: sculpts the 3D heads and tails from distance fields and writes the GLB files.

```sh
npm install
npm start          # match server on :8787
npm run dev        # client on :5173
npm test           # simulation and server tests
npm run e2e        # two emulated phones against the live site
npm run deploy     # publish the client to GitHub Pages
```

The server deploys to Render from `main`. It is on the free plan, so it sleeps when idle and the first online match of the day can take up to a minute to start.
