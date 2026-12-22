# 🔭 The Astronomer's Vault — Escape Room

[![make.fun · best-escape-room-game-20261221-1600](https://make.fun/badge/best-escape-room-game-20261221-1600.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)
[![rank](https://make.fun/badge/best-escape-room-game-20261221-1600/IqbalRebel21/musecloe-escaperoom-20261222/rank.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)
[![reward](https://make.fun/badge/best-escape-room-game-20261221-1600/IqbalRebel21/musecloe-escaperoom-20261222/reward.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)

You wake locked in a lamplit observatory study. **One room, one frame,
three locks** on the great vault door — and dawn is coming.

- 🔒 **Lock 1 · Brass padlock** — the key is buried somewhere in plain sight.
- ⌨ **Lock 2 · Number keypad** — the 4-digit code is hidden in plain sight:
  count the stars in each constellation on the star chart, left to right.
- ☾ **Lock 3 · Symbol dial** — three wheels (sun / moon / star / comet);
  the order is split between a torn note and the cat Nix's collar tag.

## What's inside

- **20 clickable hotspots** in a single dense room: bookshelf of 214 star
  atlases, arched moon window, telescope, pendulum clock, pinned clue
  board, moon-phase strip, celestial globe, desk, plant, rug, chest —
  and Nix the observatory cat.
- **5 inventory items** (trowel, torn note, brass key, collar tag, star
  lens) in an always-visible inventory bar, with a message panel that
  narrates every discovery.
- **Zoom panels** for the keypad, the symbol dial and the star chart.
- **3 vaults to escape**: the Astronomer's, Botanist's and Clockmaker's
  vaults re-skin the room and change both codes, so each escape is a new
  solve (`T` or NEXT VAULT).
- 10-minute dawn timer, staged hints (`H`, with score penalty), wrong-code
  shake + buzz, score screen (time / clicks / hints / wrong codes),
  WebAudio sound effects with mute (`M`), animated pendulum, candle
  flames, cat tail, hanging star lanterns, drifting dust and confetti.
- **Keyboard + mouse**: click hotspots, or `Tab` to cycle them and
  `Enter` to interact; `0–9` type on the keypad, `1–3` turn dial wheels,
  `Esc` steps back, `R` restarts.

## Play

Static files, no build step, no network. Serve `game/` with any static
server (or `node serve.ts`) and open it in desktop Chrome.

## Test

`node tests/logic.test.mjs` stubs the DOM, loads the real game module and
plays the full escape chain — including wrong code/dial rejection — in
all three vault themes.

## License

MIT — see [LICENSE](LICENSE).
