# Terp Days

A cozy, walkable fall simulator of the University of Maryland, College Park campus. It runs in the browser.
Fan-made and unofficial. Not affiliated with the University of Maryland.

Walk the real campus (built from OpenStreetMap footprints and open elevation data). Rub Testudo's nose. Leave him
offerings. Ride Lime scooters, and get bonus XP for riding across the lawns, which counts as cutting through campus.
Read your TERP 101 textbook. Find things people dropped. Earn XP to level up from Freshman to Señor Senior.

## Run it locally

```sh
python3 tools/serve.py 5390     # then open http://127.0.0.1:5390/
```

URL options: `?play` skips the title screen. `?data=sample` loads the made-up offline sample map instead of UMD.
`?debug` keeps frames readable for screenshots.

## Put it online (GitHub Pages, free)

1. Create a new **public** repository on GitHub, for example `terp-days`.
2. Upload everything in this folder to it: drag the files onto the repo page and choose *Commit changes*. Keep the folders.
3. Open the repo's **Settings → Pages**. Under *Build and deployment*, choose *Deploy from a branch*, branch `main`,
   folder `/ (root)`, then *Save*.
4. After a minute or two, the site is live at `https://<your-username>.github.io/terp-days/`.
5. Open the live link, play it for a minute on your computer and your phone, then go to the Campus Simulators map,
   press **+**, and submit the university, the link, and your name and handle.

No build step is needed. three.js is in `vendor/`, so the site depends on no outside servers.

## Change things

| What | Where |
|---|---|
| Level names and XP needed | `src/game/config.js` → `LEVELS` |
| XP amounts (nose rub, Lime, reading…) | `src/game/config.js` → `XP` |
| Collectibles and easter eggs | `src/game/config.js` → `ITEMS` (`near` = which building) |
| Tasks in the journal | `src/game/config.js` → `TASKS` |
| Textbook chapters and quizzes | `src/game/book.js` |
| Colours, sun, haze | `src/look.js` → `palette` |
| Building colours and window styles by name | `src/styles.js` |
| Porticos, Testudo, cupola, Armory vault | `src/landmarks/umd.js` |
| Title, fonts, UI | `index.html` |

To refresh the map data (for a bigger area, or after OpenStreetMap changes):

```sh
python3 tools/fetch_campus.py --name umd --center 38.9870,-76.9425 --radius 850 --grid 64
# if the server is busy: add --overpass https://overpass.private.coffee/api/interpreter
```

## Credits and licences

- Map data © OpenStreetMap contributors, ODbL (https://www.openstreetmap.org/copyright). `data/umd.json` is a
  derived database and is also under the ODbL.
- Elevation: Open-Meteo (CC BY 4.0), Copernicus DEM GLO-90 (© DLR e.V. / © Airbus Defence and Space GmbH, provided
  under COPERNICUS by the European Union and ESA).
- Starter code: campus toolkit (MIT, see `LICENSE`), from the campus-simulator skill by Stanford Simulator.
- three.js (MIT).
- University names are used descriptively. No official logos or seals.
