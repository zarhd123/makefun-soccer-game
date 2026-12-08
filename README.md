# Kampung Kick

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/zarhd123/makefun-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/zarhd123/makefun-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A complete arcade soccer game for the [make.fun "Make the best soccer game" bounty](https://make.fun/competitions/best-soccer-game-20261207-1600).

Street football under the floodlights: **Warteg United vs Angkringan FC**, a full 3-minute match (two halves, halftime, full time) on a marked pitch with two goals, two 5-a-side teams, a ball, a scoreboard and a clock.

## Play

- **Move:** WASD or arrow keys
- **Pass:** X — finds the best teammate upfield
- **Shoot:** SPACE — the shot rises off the grass
- **Sprint:** SHIFT — drains stamina, shown as a ring under your player
- **Pause:** P — **Mute:** M — menus work with the mouse

Your controlled player switches automatically: the carrier when your side has the ball, the nearest chaser when it does not. Teammates make supporting runs, opponents press, the keeper tracks the ball and dives at shots. Goals bring a crowd roar, confetti, and a GOOOL! banner; the match ends at full time with the final score.

## Run it

```sh
node serve.ts   # then open http://localhost:8080
```

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Files

- `game/index.html` — the page, `game/src/` — the game, one job per file:
  `config.js` (tuning), `audio.js` (synthesised WebAudio sounds), `input.js`,
  `physics.js` (ball, passing, shooting, tackling), `ai.js` (teammates,
  opponents, keeper), `render.js` (pitch, crowd, players, ball),
  `hud.js` (scoreboard, clock, menus), `game.js` (match state machine),
  `main.js` (loop and screenshot scenes)
- `screenshots/` — 4 real renders of the game's own code
- `play.mjs` — headless-Chromium playtest, `shots.mjs` — screenshot capture
- `main.ts` — the hand-in program, `vendor/makefun-game.ts` — the kit library

Original idea, art, sounds and names. No assets from any commercial game.
