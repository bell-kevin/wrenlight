# Wrenlight

[Play Wrenlight](https://bell-kevin.github.io/wrenlight/) · [Report a bug](https://github.com/bell-kevin/wrenlight/issues)

Wrenlight is a short, single-player 3D adventure for phones, tablets and computers.
Explore Wren Valley with WebGL 2. The separate [Lantern Vale](https://github.com/bell-kevin/lantern-vale)
game has [its own website](https://bell-kevin.github.io/lantern-vale/) and does not require WebGL.

## Wren Valley

The white dot on the map marks your position; its small pointer shows where the camera
faces. Try the mint practice stone near the spawn to learn targeting and combos, then
follow the marked sky bridges to any of the three sanctums. Stand near a puzzle stone
until a white ring appears, then strike it. The map fills in a colored island when you
defeat its guardian.

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move | WASD or arrow keys | Drag the thumbstick |
| Focus / release target | Z | Diamond button |
| Strike / chain a combo | Space or J | Tap or hold Strike |
| Guard | Hold X | Hold Guard |
| Recenter camera | C | Camera button |
| Dash | Shift or K | Tap Dash |
| Pause or resume | Esc | Pause or Resume |

On a phone, the game goes full screen when you start or resume it, or when you turn the phone sideways
and tap, and stays full screen when you turn the phone. iPhone Safari doesn't
allow full screen for web pages, so on an iPhone add the game to the Home Screen from the Share menu
to play without Safari's bars.

In combat, focus on a guardian to keep facing it while you strafe. Press back and Dash
to hop away, or dash sideways out of a charge. Red marks warn of an attack. Guard
while facing it to create a counterattack opportunity, or dodge and strike after it
recovers. A gold ring signals a real opening; the third chained strike hits harder.
Each victory adds one heart. A defeat lets you retry the guardian with full health.

- **Sun orchard** sits west of the valley. Follow the numbers to play the melody.
- **Moon hollow** lies to the north. Light all four stones before the timer runs out.
- **Star garden** is east. Each strike flips a stone and its two neighbors. Striking it twice reverses the move.

The game saves solved puzzles, restored lights and the sound preference in this browser's
local storage when available. Returning to the title drops unsolved puzzle progress and
resets the current fight. Choose a new journey after the ending to play again.

## Running locally

Use Node.js 22 or later and npm to build the game.

```sh
npm ci
npm test
npm run build
python3 -m http.server 8080 --directory dist
```

Open [localhost on port 8080](http://localhost:8080/). Any static HTTP server can serve
`dist/`. Rebuild after editing files. The build copies Three.js from the pinned npm
dependency, including its MIT license. All models, effects and sounds are generated
locally. Playing requires no account or external asset service.

## Development

- `game/world.js` runs the game simulation at a fixed 60 Hz. Its tests use Node's built-in runner, including a complete journey driven by movement and strikes.
- `game/models.js` assembles the character, islands, trees and guardians from 3D geometry.
- `game/view.js` handles the scene, camera, lighting and effects.
- `game/app.js` handles input, menus, audio, saves and timing.
- `build.mjs` creates the static site with relative paths so it works under a repository URL.

The Pages workflow tests and builds pull requests. A passing push to `main` deploys
`dist/` using GitHub Actions. Select **GitHub Actions** as the Pages source when hosting a fork.

## License

Copyright © 2026 Kevin Bell. Wrenlight is free software under the [GNU Affero General Public License v3.0](LICENSE).
[Three.js](https://github.com/mrdoob/three.js) is distributed under the MIT license.
