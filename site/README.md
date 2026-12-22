# The Base Jumper website

The landing page at `/` and the game at `/play/`. Plain HTML, CSS and JavaScript: no framework and nothing to install beyond the game's own `npm install`.

## How it meets the game

There is one rule between the two: **`npm run build` writes a self-contained `base-jumper.html` at the repository root.** `site/build.mjs` runs that, checks the result looks like the game, and publishes it at `/play/` with link-preview tags in the head. Nothing in `src/` or `tools/` knows the website exists, so the game can change freely. If the game does not build, the deploy fails and the previous version stays online.

## Work on it

```bash
npm install
node site/build.mjs        # builds the game, then writes site/dist
node site/check.mjs        # opens site/dist in Chrome and checks it (screenshots in .cache/check/)
```

`node site/build.mjs --no-game` skips rebuilding the game. To look around by hand, serve `site/dist` with any static server, for example `npx serve site/dist`.

`check.mjs` needs Chrome (set `CHROME=/path/to/chrome` if it is not `/usr/bin/google-chrome-stable`). It covers desktop, tablet and phone sizes, the hero film, the lines map, reduced motion, a real jump at `/play/`, full screen, redirects and cache headers. Give it an address to test a live site: `node site/check.mjs https://example.netlify.app`.

## The pictures and film

Everything shown is recorded from the game itself by `site/capture.mjs`, and committed in `site/media/` because the hosting build has no graphics card. Re-record after the game's looks change:

```bash
npm run build
node site/capture.mjs              # film, stills, map and link picture (needs Chrome, ffmpeg, ImageMagick)
node site/capture.mjs stills map   # or only some of them
node site/capture.mjs social       # new 1200 × 630 JPEG from the in-game camera
```

The shots are listed at the top of `capture.mjs` as line and seconds after the jump. The map is drawn from the game's terrain, and the line names, descriptions and lengths shown on the page come from the game at capture time, so re-run `map` when the lines change.

## Sharing the site

The homepage and the playable page share a JPEG and Open Graph metadata in the first kilobyte. The Share button uses a version of the homepage link tied to the image hash. When changing the picture, run the social capture, commit `site/media/og.jpg`, rebuild, and check both the wide and square crops. The site test requests the image and both pages with a WhatsApp user agent. The final card layout is chosen by the receiving app.

## Settings

`site/config.json`:

| Key | Meaning |
|---|---|
| `status` | `playable`, or `coming-soon` to replace every Play button and `/play/` with an honest holding page |
| `repo` | The source link on the page |
| `siteUrl` | Address used for link previews in local builds. Netlify supplies its own |

The controls table and the descriptions of the jump are written by hand in `site/index.html`. Check them against `src/input.js` when controls change.

## Hosting

Netlify builds every push to `main` with the settings in `netlify.toml`: command `node site/build.mjs`, publish folder `site/dist`, Node 22.

- `/media/*` files carry a hash of their content in their names and are cached for a year.
- `/play/` is revalidated on every visit, so players always get the newest game.
- `/game` and `/base-jumper.html` redirect to `/play/`.
- The landing page has a Content-Security-Policy that only allows its own files. The game is not restricted by one.

## Shipping a game update

From the folder where the game is developed (branch `master`):

```bash
git fetch origin
git merge origin/main          # anything that changed on GitHub, including this website
npm run build                  # commit the rebuilt base-jumper.html with your change
git push origin master:main    # Netlify builds and publishes it
```

Push that branch by name, as above. `git push --all` or `--mirror` would also publish local snapshot refs that are not meant to be public.
