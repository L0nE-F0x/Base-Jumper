# Base Jumper

**Wingsuit BASE jumping above a Norwegian fjord, in your browser.** Jump off Ravnafjellet, fly close to the rock, open your parachute in time and land in a meadow.

**[Play in your browser](https://base-jumper-game.netlify.app)** with touch, keyboard, mouse or gamepad.

![A wingsuit flyer above a Norwegian fjord, with the Base Jumper title](site/media/og.jpg)

## Play offline

Double-click **base-jumper.html**. That's the entire game, including three.js. Send just that file to a friend. No server, internet or installation is needed. Use a recent Chrome or Chromium with graphics acceleration. The game tries WebGPU first and falls back to WebGL 2.

## On a phone or tablet

Tap **Choose a line**, select **Fjordlinja**, then tap **Jump**. Drag your left thumb to steer. Slide up to dive and down to pull up. Let go to follow the easy line. Tap **Open** when the circle lights up, then hold **Flare** at about five metres. Under canopy, drag on the right to look around.

Use the camera icon for a helmet view and the pause icon for settings or photos. Drag to orbit and pinch to zoom in photo mode. Portrait and landscape both work. Auto quality uses smaller textures and caps the number of pixels drawn on touch devices.

## Your first jump

Press **Space**, select **Fjordlinja**, then press **Space** to jump. Let go of the controls to follow the streak of light. Experiment with short turns. The assist steers toward the meadow under canopy too. You decide when to open and flare. Tap **Space** when *Open chute* appears. Hold **Space** at the flare prompt, about five metres off the ground.

| Action | Keyboard | Mouse | Standard gamepad |
|---|---|---|---|
| Jump, open, hold to flare | Space | Left click, hold for flare | A |
| Dive / pull up | W / S | Down / up | Stick forward / back |
| Bank or steer under canopy | A / D | Left / right in the suit, A / D under canopy | Stick left / right |
| Look around under canopy | | Move mouse | Right stick |
| Switch chase / helmet camera in flight | C | | LB or RB |
| Retry / return to lines | R / L | Result buttons | Y / X |
| Choose at the exit | Arrows or 1–4 | Hover or click | D-pad |
| Pause and settings | Esc | | Start |

**V** freezes a view for photos. Drag or use the arrows to orbit, scroll or use + and − to zoom. Save PNG captures just the scene. Press **V** again to return. Photo mode is also in the pause menu. **H** hides the instruments, **F** toggles full screen and **M** mutes sound.

## Flying better lines

Dive to build speed and pull up to trade it for height. Flying within 25 m scores points. Spend time within 17 m to build a multiplier. Hold the route, open in the orange band and land softly near the centre of a meadow for more points. The results show your personal best or the next score to aim for.

- **Fjordlinja** skims the upper ridge and banks over the river. Turn off Fjordlinja assist in settings for a manual run.
- **Eggen** sticks to the crest all the way down to the fjord.
- **Juvet** threads the narrow gorge. Open as you clear the falls.
- **Fri flukt** gives you the whole mountain without a marked line.

Quality is automatic by default. Esc also lets you adjust the camera, shake, blur, controls, music and master sound. Settings and scores stay in this browser when local storage is available.

## Building from source

    npm install
    node tools/build.mjs

The release build writes base-jumper.html. For editable source see src/, including world/, render/, jumper/ and ui/. All artwork, lettering and sound are made in code. The three.js MIT notice is embedded in the HTML. If the terrain changes, run node tools/bake/bake.mjs and then node tools/lines.mjs before rebuilding.

The browser checks use the built file. Run `node tools/offline.mjs` to test all three landings and saved scores in one isolated offline copy. The scripts use local Linux browser paths. For a real-time keyboard flight, replace `fjord` below with `ridge` or `gorge` to try the other routes. Omit `--headless` to watch the jump in a desktop window.

    WORK="$PWD/.cache" node tools/real.mjs /usr/bin/google-chrome-stable fjord 19382 --headless

## Website

The game's home page lives in [site/](site/README.md). `node site/build.mjs` builds the game and assembles `site/dist`, with the landing page at `/` and the game at `/play/`. Netlify publishes it on every push to `main`.

## Rights

No open-source license has been chosen for Base Jumper, so its code, artwork and lettering are not licensed for reuse. The built game includes [three.js](https://threejs.org), which is MIT licensed.

For a touch-only Chrome flight in a phone viewport, run `node tools/mobile.mjs`. Add `--quick` to advance between gestures, `--gl` to exercise the fallback, or the website URL to enter through Play now.
