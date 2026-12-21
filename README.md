# Wrenlight

[Play Wren Valley](https://bell-kevin.github.io/wrenlight/) · [Play Lantern Vale](https://bell-kevin.github.io/wrenlight/lantern.html) · [Report a bug](https://github.com/bell-kevin/wrenlight/issues)

Wrenlight is a short, single-player 3D adventure for phones, tablets and computers.
Choose between two campaigns using the link in the upper left of either title screen.
Each campaign keeps its own save and sound preferences in this browser. Wren Valley
uses WebGL 2. Lantern Vale runs on a 2D canvas and needs no WebGL support.

## Wren Valley

The white dot on the map marks your position. Cross any bridge to begin.
Stand near a stone until a white ring appears, then strike it.
The map fills in a colored island when you defeat its guardian.

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move | WASD or arrow keys | Drag the thumbstick |
| Strike | Space or J | Tap Strike |
| Dash | Shift or K | Tap Dash |
| Pause or resume | Esc | Pause or Resume |

In combat, stay near the guardian and hold Strike to keep attacking.
Red marks warn of an attack. Dash through waves or away from a charge.
Each victory adds one heart. A defeat lets you retry the guardian with full health.

- **Sun orchard** sits west of the valley. Follow the numbers to play the melody.
- **Moon hollow** lies to the north. Light all four stones before the timer runs out.
- **Star garden** is east. Each strike flips a stone and its two neighbors. Striking it twice reverses the move.

The game saves solved puzzles, restored lights and the sound preference in this browser's
local storage when available. Returning to the title drops unsolved puzzle progress and
resets the current fight. Choose a new journey after the ending to play again.

## Lantern Vale

Guide a bird through three arches. Each arch leads to two puzzle chambers and a guardian.
Step on a stone to activate it, then step off before trying it again. Move with WASD,
arrow keys or the thumbstick. Hold Space or Strike to attack. Use Shift or Dash to
dodge as the red circle expands. After all three victories, walk south to the golden lantern.

| Sanctum | Trial | Guardian |
| --- | --- | --- |
| Whisper Grove, west | Walk the stones in number order. | The Thornwing sends out a ring of sparks. |
| Tidal Spire, north | Each step flips a stone and its neighbors. Light the whole ring. | The Hollow Tide sends a second wave after each attack. |
| Ember Peak, east | Light every stone before time runs out. | The Cinder King aims fire at your last position. |

Rooms save on entry when storage is available. Leaving a sanctum resets its unfinished
rooms and preserves recovered lanterns. Press Esc or tap Pause to retry, leave, return to
the title screen or start a new journey.

## Running locally

Use Node.js 22 or later and npm to build both campaigns.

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

To run Lantern Vale alone without installing anything, serve the repository root
with `python3 -m http.server 8080` and open [lantern.html](http://localhost:8080/lantern.html).

## Development

- `game/world.js` runs the game simulation at a fixed 60 Hz. Its tests use Node's built-in runner, including a complete journey driven by movement and strikes.
- `game/models.js` assembles the character, islands, trees and guardians from 3D geometry.
- `game/view.js` handles the scene, camera, lighting and effects.
- `game/app.js` handles input, menus, audio, saves and timing.
- Lantern Vale uses `game.mjs` for simulation, `scene.mjs` for projected 3D geometry and
  `app.mjs` for controls, menus, audio and storage. Its tests cover a full playthrough.
- `build.mjs` creates the static site with relative paths so it works under a repository URL.

The Pages workflow tests and builds pull requests. A passing push to `main` deploys
`dist/` using GitHub Actions. Select **GitHub Actions** as the Pages source when hosting a fork.

## License

Copyright © 2026 Kevin Bell. Wrenlight is free software under the [GNU Affero General Public License v3.0](LICENSE).
[Three.js](https://github.com/mrdoob/three.js) is distributed under the MIT license.
