# Wrenlight

[Play Wrenlight](https://bell-kevin.github.io/wrenlight/)

A small 3D adventure for phone, tablet and desktop. Guide a bird through Lantern Vale, recover three lights and bring the flock home. Pick any arch to begin.

| Sanctum | Trial | Guardian |
| --- | --- | --- |
| Whisper Grove, west | Walk the stones in number order. | The Thornwing sends out a ring of sparks. |
| Tidal Spire, north | Step on a stone to switch it and its two neighbors. Light the whole ring. | The Hollow Tide follows each attack with a second wave. |
| Ember Peak, east | Light every stone before the timer expires. | The Cinder King aims fire at your last position. |

Each arch leads to two puzzles and a guardian. Step off a stone before you try to activate it again. After the third victory, walk south to the golden lantern.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move | WASD or arrows | Drag the left stick |
| Strike nearby enemies | Space | Strike |
| Dash in the direction you face | Shift | Dash |
| Pause, retry or leave a sanctum | Escape | Pause in the upper right |

Hold Strike to swing repeatedly. Dash as the expanding red circle reaches its edge to evade the blast. You can move and use either action together.

The game saves each room on entry in browser storage when available. Leaving a sanctum resets its unfinished rooms. Recovered lanterns stay lit. Pause the game and choose **New journey** to reset progress. The sound button toggles synthesized effects, and the game respects reduced-motion preferences for ambient animation.

## Run and test

Serve the repository over HTTP. No build, installation, asset downloads or API keys are needed.

```sh
python3 -m http.server 8000
```

Open [localhost:8000](http://localhost:8000/). To run the tests with Node.js 22 or newer, use `node --test`. They include a complete playthrough using directional input, attacks and dodges.

- `game.mjs` runs the simulation at 60 fixed steps per second.
- `scene.mjs` projects 3D geometry onto a 2D canvas and draws the scenery and characters.
- `app.mjs` connects the game to keyboard, pointer, audio, menus and local storage.

GitHub Actions runs the tests and checks the JavaScript files before deploying the six static site files from `main` to GitHub Pages.

## License

Copyright © 2026 Kevin Bell. Free software under the [GNU Affero General Public License v3.0](LICENSE).
