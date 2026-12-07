# Nusantara Night League — Garuda vs Komodo

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600/Kabantuhi/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600/Kabantuhi/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A five-a-side night soccer match, made for the [make.fun bounty "Make the best soccer game"](https://make.fun/bounty/best-soccer-game-20261207-1600).

You are **Bima #9** of Garuda Nusantara, under the floodlights against Komodo Selatan. Dribble, pass, shoot past the keeper, and lift the cup before the final whistle.

## Play

Open `game/index.html` in desktop Chrome (or serve the folder: `node serve.ts`, then http://localhost:8080). No network, no downloads — every file the game loads lives under `game/`.

- **WASD / Arrows** — move Bima
- **Space** — shoot at the far post
- **X** — pass to the best-placed teammate
- **Click** — shoot toward the pointer
- **P** — pause, **M** — mute, **R** — restart

## The match

- Two halves of 60 seconds, shown as 45 match minutes each, with a halftime break
- Goals with a celebration, crowd roar and confetti; throw-ins and goal kicks
- AI teammates that support and pass, AI opponents that press and tackle, AI keepers that track, dive, catch and parry
- Full time shows the final score and the winner, then lets you play again
- All art is drawn in code and all sound is synthesised WebAudio — an original game, its own teams, art and sounds

## Build

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are real renders of the game's own code, staged deterministically with `?shot=cover|title|play|goal|end&seed=1` (see `shots.json` and `game/src/shots.js`).

## License

MIT — see [LICENSE](LICENSE).
