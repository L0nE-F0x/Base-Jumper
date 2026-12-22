# Base Jumper

Wingsuit BASE jumping above a Norwegian fjord. The whole game is one file: **base-jumper.html**.
Double-click it and it plays. It needs no internet, no server and nothing installed.

It wants a recent Chrome or Edge with graphics acceleration on. It draws with WebGPU, and with WebGL 2 where WebGPU is missing.

## How to play

| | Keyboard | Mouse | Gamepad |
|---|---|---|---|
| Jump, open the parachute, flare | Space | Click | A |
| Dive, pull up | W, S | Down, up | Stick forward, back |
| Turn | A, D | Left, right | Stick left, right |
| Start again at once | R | R | Y |
| Choose a line | L | L | X |
| Pause and settings | Esc | Esc | Start |

Diving builds speed, and pulling up trades that speed for height. Flying close to rock scores more the longer you hold it.
Open while the marker on the right is in the orange, steer to a meadow, and flare just before you touch down.

- **Fjordlinja** (easy): a long glide down the valley to the boathouses.
- **Eggen** (fast): along the crest of the ridge.
- **Juvet** (hard): down through the gully and out past the waterfall.
- **Fri flukt**: no line, fly where you like.

## Changing it

    npm install
    node tools/build.mjs          # writes base-jumper.html
    node tools/build.mjs --dev    # the same, readable, for debugging

| Folder | What is in it |
|---|---|
| `src/` | the game: flight, camera, scoring, sound, screens |
| `src/world/`, `src/render/` | mountains, water, trees, buildings, sky, light |
| `src/jumper/` | the jumper, the suit and the parachute |
| `tools/bake/` | makes the landscape (`assets/world.bin`) |
| `tools/lines.mjs` | fits the three lines to the landscape; run it after every bake |
| `tools/film.mjs`, `tools/keys.mjs`, `tools/layout.mjs` | fly whole jumps, play with real key presses, check the text at many window sizes |

Everything in it (landscape, textures, lettering and sound) is made by the code here. The only library is three.js.
