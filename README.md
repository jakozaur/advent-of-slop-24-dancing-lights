# Dancing lights

Day 24 of [Advent of AI Slop](https://advent-of-slop.quesma.com): a four-minute light show in 3D on plac Chrobrego in
Bielsko-Biała, the square under the Sułkowski Castle. Live: https://jakozaur.github.io/advent-of-slop-24-dancing-lights/

![Beams, drones and dancers in front of the castle](public/preview.png)

The same evening as a 90-second film:

[![A Fiat 126p with a Christmas tree on its roof, drawn by drones above the castle](public/dancing-lights-90s.jpg)](https://jakozaur.github.io/advent-of-slop-24-dancing-lights/dancing-lights-90s.mp4)

- Light the first star, and four carols follow as four national dances: kujawiak, krakowiak, oberek, polonez.
- Watch the director's cut, or walk: five places to stand, drag to look, W A S D to move.
- Steer the lights with the pointer. Write in the sky with 3,072 drones; `?say=Wesołych%20Świąt` sends your words along with the link.
- An imagined show. Measured: the buildings within 600 m (state of 2017), the terrain, the sky of 24 December 2026 from 16:24 to 18:00. Made up: house fronts, far lights, crowd, snow. Left out for the view: the round tree before the castle, a blue spruce on the square and one street tree.

## How it works

- `tools/music/show.py` renders the soundtrack and, with it, `public/score.json`: every beat, drum hit and melody note. The page plays the mp3 and draws lamps, drones, projection and dancers as a function of its time, so the seek bar works everywhere.
- three.js with its own shaders (`src/gl`): 58 moving heads whose beams stop at roofs and walls, half-resolution fog light, wet paving that mirrors, projection mapped onto the castle windows.
- The page times a few frames at load, picks one of six picture sizes, and steps down if frames come late. If that does not help, a low power mode holds the rate, and the larger picture returns.
- Cues, shots and captions count in beats of their section (`src/show/cues.ts`, `src/show/stage.ts`, `src/show/camera.ts`, `src/ui.ts`); the sections themselves are written in `tools/music/show.py`.
- The film: `tools/video/cut.json` lists its nine pieces in beats. `show.py` plays only those bars, with bridges at the joins, and `tools/video/film.mjs` draws them frame by frame, 1920 by 1080 at 60 fps. The first frame alone is the car, for thumbnails.
- Calm mode (on the title page; on by itself when the system asks for reduced motion): one slow camera, no pulsing.
- Flashing: the director's cut and all five places were measured frame by frame, 1280 by 720 at 30 fps, with a script of our own: at most 2 general flashes in any second (WCAG 2.3.1 allows 3). The film was measured the same way at 640 by 360, with the same result.

## Sources

Map data in `public/data` was packed by `tools/geo`.

- Buildings: [Modele 3D budynków, LoD2](https://www.geoportal.gov.pl), Główny Geodeta Kraju, www.geoportal.gov.pl, state of 2017, obtained 24 December 2026. Cropped, rounded, triangulated; castle front remodelled. An illustration, not a register; the office answers for none of it. Near terrain: the 1 m model (NMT) from the same office.
- Streets, lamps, trees, paving, ski slope, gondola: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Their part of `public/data` is under the [ODbL](https://opendatacommons.org/licenses/odbl/).
- Far hills: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), Mapzen/Tilezen. Produced using Copernicus data and information funded by the European Union (EU-DEM layers); SRTM and GMTED2010 courtesy of the U.S. Geological Survey.
- Stars: [Yale Bright Star Catalogue 5](http://tdc-www.harvard.edu/catalogs/bsc5.html). Saturn, Moon and Sun: JPL DE421 through [Skyfield](https://rhodesmill.org/skyfield/).
- Samples: [Sonatina Symphonic Orchestra](https://github.com/peastman/sso) by Mattias Westlund and others, [CC Sampling Plus 1.0](https://creativecommons.org/licenses/sampling+/1.0/). Accordion, drums, bass and pads are synthesised.
- Carols (traditional), checked against the notation on Wikipedia: [Lulajże, Jezuniu](https://pl.wikipedia.org/wiki/Lulaj%C5%BCe,_Jezuniu), [Przybieżeli do Betlejem](https://pl.wikipedia.org/wiki/Przybie%C5%BCeli_do_Betlejem), [Dzisiaj w Betlejem](https://pl.wikipedia.org/wiki/Dzisiaj_w_Betlejem), [Bóg się rodzi](https://pl.wikipedia.org/wiki/Pie%C5%9B%C5%84_o_Narodzeniu_Pa%C5%84skim).
- Castle front modelled from photographs on [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Bielsko-Bia%C5%82a_Castle).
- Type: Brygada 1918, Lato, Lobster, from [Fontsource](https://fontsource.org), SIL Open Font License.

## How it was made

- Model: Claude Opus 5.6 (`claude-opus-5-6`). Agent: Claude Code, in T3 Code.
- Tokens: about 1.3 million written, 6 million put into the prompt cache and 115 million read back from it, in some 570 requests. The reviewers' share of the written ones: 0.5 million.
- The brief: a grand show in the town square of Bielsko-Biała, next to the castle, as a 3D simulation, with feedback by held-out agents, deployed in one go.
- Feedback: one round by three fresh agents that had not seen it being built, a viewer, a hands-on tester and a fact checker; a planned second round was dropped to ship sooner. They found, among much else, a broken picture between two acts, legs through skirts, a misspelt greeting in one browser, a pop-up that phones could not reach, four flashes a second from the castle tower, and a tree called by the wrong name. All of that is fixed.

## Commands

```sh
pnpm install
pnpm dev      # http://localhost:5173/
pnpm build    # typecheck and build to dist/
```

The film again, after a build (the samples are under Sources; needs Chrome and ffmpeg):

```sh
SSO=".../Sonatina Symphonic Orchestra" python tools/music/show.py /tmp tools/video/cut.json   # /tmp/medley.wav
node tools/video/film.mjs /tmp/medley.wav /tmp/film
```

`?still&t=90` draws a single frame at second 90 without the interface; `public/preview.png` is `?still&clean&t=45` at 1200 by 630.
