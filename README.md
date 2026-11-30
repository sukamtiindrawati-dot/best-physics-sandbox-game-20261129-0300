# Bricks & Bounce — Physics Sandbox

[![Bricks & Bounce](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/sukamtiindrawati-dot/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/sukamtiindrawati-dot/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A stacking-and-domino physics sandbox. Stack bricks into towers, line up dominoes,
drop bouncy balls, add bounce pads and planks — then hit **TRIGGER CHAIN!** and watch
the whole construction tumble in a chain reaction. Knock down every domino and land
a ball in the golden cup for +500 points.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static server).
No network needed — every file is local.

- **Tools (toolbar):** Brick, Bouncy Ball, Domino, Bounce Pad, Plank, Eraser (keys 1–6)
- **Mouse:** click / drag on the board to build
- **Space:** drop a ball · **T:** trigger chain · **C:** clear board
- **Sliders:** gravity and bounciness

## Scoring

- Domino knocked flat: +25 each
- Every part that moves in a chain reaction: +10 each
- Ball landed in the golden cup: +500
- Best chain length is tracked; a chain of 5+ parts shows the result panel

## How it works

A hand-written 2D rigid-body engine in `game/src/physics.js` (circles and rotated
rectangles, gravity, restitution, friction, SAT box-vs-box, circle-vs-box and
circle-vs-circle impulses with positional correction, two substeps per frame).
`game/src/render.js` draws everything on canvas (no image files).
`game/src/main.js` is the game logic and input; `game/src/shots.js` builds the
deterministic screenshot scenes.

## Entry

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to
`/output` and writes `/output/dossier.json` with `buildDossier` from
`vendor/makefun-game.ts`. Test locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
