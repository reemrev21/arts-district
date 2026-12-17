# Arts District

[한국어](README.md) | **English**

A virtual arts district you can walk through in the browser: museums, galleries and paintings built from open 3D scans and CC0 artworks. It has two parts: the museum district, where five museums gather, and Art Street, with its galleries and painting museum. Walk into the museums that line the plaza and streets, move between floors and rooms, and pick any object to read about it, rotate it and zoom in. Nothing to install.

> This site is an unofficial virtual museum built with open 3D data. It is not an official service of the Smithsonian Institution or the Korea Heritage Service.

![The plaza of the museum district. 02 ATELIER is in the middle, 05 COSMOS on the left and 04 NATURA on the right.](docs/images/district.jpg)

- **204 objects**: 176 from Smithsonian Open Access (CC0) and 28 from the Korea Heritage Service's public data (KOGL Type 1)
- **123 paintings**: works held by the Smithsonian American Art Museum (SAAM) and marked CC0 in Smithsonian Open Access
- **Six museums and an Art Street**: five museums in the district, a street at dusk with three small galleries, and a painting gallery at the end of it
- **Docent tour**: walks you from object to object with subtitles and speech
- **A hand-built city**: the buildings, landscaping, sky, ambient sound and music are all produced by the code and Blender scripts in this repository

The site's interface and the docent narration are available in Korean and English. The site opens in your browser's language; switch with the language buttons on the start screen and the credits page, or in the menu's settings (adding `?lang=en` to the address also works).

## Contents

- [What's inside](#whats-inside)
- [Quick start](#quick-start)
- [Controls](#controls)
- [Tech stack](#tech-stack)
- [Project layout](#project-layout)
- [Commands](#commands)
- [Assets](#assets)
- [Data storage and deployment](#data-storage-and-deployment)
- [Copyright and attribution](#copyright-and-attribution)
- [Contributing](#contributing)
- [Collaboration and contact](#collaboration-and-contact)
- [Software and materials used](#software-and-materials-used)
- [License](#license)

## What's inside

### Museums

| Museum | Collection | Building | Count | Source |
| --- | --- | --- | --- | --- |
| 01 HERITAGE | Korean national heritage | A modern take on the hanok, with an inner courtyard | 28 objects | Korea Heritage Service public data (KOGL Type 1) |
| 02 ATELIER | Art of the world | A minimal, white-walled art museum | 35 objects | Smithsonian Open Access (CC0) |
| 03 ARCHIVE | American history | Modern classicism in stone and columns | 31 objects | Smithsonian Open Access (CC0) |
| 04 NATURA | Natural history | Stepped terraces of stone and wood with a roof garden | 99 objects | Smithsonian Open Access (CC0) |
| 05 COSMOS | Space and science | A curved building with a dark interior and blue indirect light | 11 objects | Smithsonian Open Access (CC0) |
| 06 SALON | Paintings | Salon-style rooms with dark walls and wooden floors, at the end of the Art Street | 84 paintings | Smithsonian Open Access (CC0) |

The museum names were invented for this virtual district and have nothing to do with any real institution. The district's streets and buildings, floor and wall textures, emblems and ambient sound are all made in code. No external images, audio or architectural models are used. The one exception is the Art Street at the east end of the district, which combines models made here with CC0 materials (see [Assets](#assets)).

### Docent tour

The docent takes you through each museum object by object, explaining each one with subtitles and speech.

- The narration is this site's own condensed rewrite of each object's source description. It is not the holding institution's official commentary.
- The voice is the visitor's browser reading the script with its built-in speech synthesis, so there are no audio files and no external service. In a browser without a voice for the interface language (Korean or English), the site says so once and continues with subtitles only.
- The narration keeps going while you walk, look around or open an object's inspect view.
- In the inspect view, objects that have a script offer "도슨트 해설 듣기" (listen to the docent), which plays the narration for that object alone.

### Art Street

![The Art Street. This was captured locally without the painting files, so the shop window shows a colour study instead of a painting.](docs/images/art-street.jpg)

Past the gate marked "예술의 거리" (Art Street) at the east end of the district's main road is a street at dusk. It runs through a passage, two main streets, a plaza with a fountain and an alley with music to the forecourt of the painting gallery at the far end. Walk in, or select "예술의 거리" in the top bar or on the map (adding `?artstreet=1` to the address also opens it).

**123 paintings hang here.** All of them are paintings from the Smithsonian American Art Museum (SAAM) whose record and image are both marked CC0 in Smithsonian Open Access.

| Where | Paintings |
| --- | --- |
| Three shop windows and six easels on the main streets | 9 |
| Three small galleries (들녘 화랑, 식탁 화랑, 물결 화랑) | 10 in each, 30 in all |
| The painting gallery at the end of the street (06 SALON) | 84 |

Enter a gallery with "들어가기" (enter) at its door and leave with "거리로 나가기" (back to the street) at the door of the room. "살펴보기" (inspect) in front of a painting opens a large view with the artist, date and holding institution, plus the source, licence and a link to the original record. On the street and in the galleries the paintings pick up the lighting and colour grading of the scene, so the inspect view is where you see the file's own colours. Frames and signboards without a painting keep the colour studies painted by the script.

**The painting gallery (06 SALON)** is entered from the forecourt with "06 SALON 들어가기". It has six rooms over two floors with fourteen paintings in each. The first floor holds landscapes from before 1870, 1870–1889 and the 1890s. The second holds landscapes from the 1900s and from 1910 onward, plus still lifes and waterside scenes (the room assignments are in `data/painting-rooms.json`). No artist has more than two paintings. The top bar, menu and start screen list it as the sixth museum and count paintings rather than objects ("그림 84점", 84 paintings). Its docent tour visits the seven paintings whose source records include a description, and condenses only what those descriptions and records say. SALON is an invented name, and the building, rooms and emblem were made for this project.

## Quick start

| Requirement | When |
| --- | --- |
| Node 22 or later | Always |
| An [api.data.gov](https://api.data.gov/signup/) API key | Optional. Pass it as `SI_API_KEY` when collecting Smithsonian data. Without it the scripts use `DEMO_KEY`, which has a low hourly limit |
| Blender 5.2 | Only to regenerate the street assets. The generated assets are already in the repository |
| Chrome | Only to capture screens with `npm run shots` |

```bash
git clone https://github.com/reemrev21/Arts-District.git
cd Arts-District
npm install
npm run dev       # open the address it prints
```

That is enough to open the streets and buildings. The object models and painting files are too large for the repository (`public/models/`, `data/raw/`), so to see the exhibits you download them from the sources yourself.

```bash
npm run collect             # 3D object models (once, takes a while)
npm run collect:paintings   # paintings for the Art Street and the painting gallery
```

- `npm run collect` can be interrupted and resumes from the files it already has. Downloaded models are compressed to 2048px WebP textures and Draco geometry (about 300MB in total). The painting files take about 188MB.
- If you have an API key, pass it as an environment variable: `SI_API_KEY=<key> npm run collect`.
- Both commands rewrite `data/manifest.json` and `data/paintings.json` from the current state of the sources. If a source has changed its data or terms since, the result can differ from the lists in the repository.
- Objects and paintings you have not downloaded simply do not appear. The site still works.

To bundle for deployment, run `npm run build`. The output goes to `dist/`, and `npm run preview` serves it.

## Controls

| Input | Action |
| --- | --- |
| W A S D, arrow keys | Move |
| Drag the mouse | Look around |
| Click or tap the floor | Walk to that spot |
| Shift | Run |
| E, click or tap | Enter or leave a museum, inspect an object, sit on a bench, use a sign or an elevator |
| 1 – 3 | Go to that floor inside a museum |
| M | Map |
| Docent button | Start, stop or resume the docent tour |
| Space | Pause or resume the narration (ignored while the menu or the first-visit guide is open) |
| F, fullscreen button | Toggle fullscreen (Esc also leaves fullscreen) |
| Esc | Menu (map, exhibition guide, settings, controls), close the inspect view |

- **Top bar**: Selecting a museum's name in the bar at the top takes you straight inside. Hovering over a name shows its theme and object count, and "문 앞으로" (to the door) puts you at its door on the street instead. Selecting the museum you are already in opens the exhibition guide.
- **Minimap**: The minimap at the top right shows the district when you are on the street and the floor plan of the current floor when you are inside (rooms, doors, stairs, elevators, exits, object positions). Either way, selecting a spot moves you there, and the floor buttons above the plan switch floors.
- **Inspect view**: Drag to rotate, and use the wheel or two fingers to zoom.
- **Map and exhibition guide**: From the map you can go to a museum's door or straight inside. The exhibition guide lets you pick a floor and room to go to.
- **Settings**: Graphics quality (low, medium, high), ambient volume, look sensitivity and movement style.

## Tech stack

- **Rendering**: [three.js](https://threejs.org) and TypeScript, bundled with [Vite](https://vite.dev). The UI is plain DOM with no framework.
- **Models and paintings**: Objects are GLB files, compressed with glTF Transform to 2048px WebP textures and Draco geometry. Paintings are only downscaled and converted to WebP with sharp.
- **Assets**: Blender Python scripts generate the streets, buildings and landscaping. The district's sky is rendered in Cycles, and the Art Street's lighting is baked in Cycles.
- **Sound**: The docent speaks through the browser's speech synthesis (Web Speech API). Ambient sound and music are synthesised with Web Audio. There are no voice or music files.
- **Checks**: Vitest tests, plus `npm run validate`, which confirms that every object and painting carries its licence and attribution. The build runs this check first.
- **Hosting**: The site is on Vercel. Model and painting files are in Vercel Blob.

## Project layout

```
src/
  main.ts            Entry point. Wires up the scene, movement and screen transitions
  data/              Museum and room definitions, loading and validating the object and painting lists
  world/             Layout planning and 3D scenes for the streets, buildings, interiors and Art Street
  exhibits/          Loading object models and placing them on stands
  inspect/           Inspect views for objects and paintings
  player/            Walking, looking and click-to-move
  docent/            Docent tour (script, route, speech, subtitles)
  audio/             Ambient sound and music synthesis
  ui/                Start screen, HUD, menu, maps, settings, the Sources & Licences page
scripts/
  collect/           Collecting objects and paintings and deciding whether their terms allow use
  street-sources/    Fetching materials for the Art Street (Poly Haven, CC0)
  blender/           Blender scripts that generate the street, building and Art Street assets
data/                Object and painting lists, translations, docent scripts, street material records
public/street/       Museum district assets (in git)
public/artstreet/    Art Street assets (in git)
credits/             The "출처와 라이선스" (Sources & Licences) page
docs/                Design and planning notes (in Korean), README images
```

- `src/data/museums.ts`: definitions of museums, floors and rooms. Adding a floor or room only needs a change here (a new museum also needs a plot in `districtPlan.ts` and an exterior in `facades.ts`). Only objects in `data/manifest.json` are placed, and rooms without objects are shown as in preparation.
- `src/world/districtPlan.ts`, `plan.ts`: compute the layout, collision and interaction points for the streets and interiors (testable without rendering).
- `src/world/district.ts`, `facades.ts`, `interior.ts`, `kit.ts`: turn the plans into 3D scenes. Only the museum you enter is built, and object models load nearest first.
- `src/ui/`: start screen, HUD, menu (map, exhibition guide, settings), inspect view, and the Sources & Licences page (`credits/index.html`, `src/credits-page.ts`).

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Validates the manifest, type-checks and builds |
| `npm run preview` | Serves the built output |
| `npm test` | Tests |
| `npm run validate` | Checks that every object and painting has its licence and attribution, that the paintings meet the inclusion criteria, and that the docent scripts (`data/docent.ko.json`, `data/docent.en.json`) are well formed and visit the same stops |
| `npm run collect` | Downloads the Smithsonian and Korea Heritage Service models and writes `data/manifest.json` |
| `npm run collect:paintings` | Downloads CC0 paintings from Smithsonian Open Access and writes `data/paintings.json` (`--refresh` looks the terms up again) |
| `npm run optimize` | Compresses Smithsonian models that were downloaded before compression was added (originals move to `data/raw/si-original/`) |
| `npm run credits` | Regenerates `CREDITS.md` from `data/manifest.json`, `data/paintings.json` and `data/street-sources.json` |
| `npm run upload` | Uploads the model and painting files to the Vercel Blob store (needs `BLOB_READ_WRITE_TOKEN`) |
| `npm run assets` | Regenerates the street, building and landscaping assets (`public/street/`) with Blender (needs Blender 5.2) |
| `npm run street:fetch` | Downloads the CC0 materials for the Art Street and writes `data/street-sources.json` |
| `npm run assets:artstreet` | Regenerates the Art Street (`public/artstreet/`) with Blender (needs Blender 5.2, about 20 minutes). `-- --only <zone>` rebakes the lighting of one zone, and `-- --lists` rewrites only the material images and lists |
| `npm run shots` | Captures the screen from fixed viewpoints into `shots/` (for before/after comparisons of assets; needs the dev server and Chrome) |

### Environment variables

| Variable | Used by | Meaning |
| --- | --- | --- |
| `VITE_MODEL_BASE_URL` | Site build | Base address when model and painting files are served from another store. Leave it empty to use `public/models/` on the same site ([.env.example](.env.example)) |
| `SI_API_KEY` | `npm run collect`, `npm run collect:paintings` | api.data.gov key. Falls back to `DEMO_KEY` |
| `BLOB_READ_WRITE_TOKEN` | `npm run upload` | Write token for the Vercel Blob store. Never commit it |

## Assets

### Streets, buildings and landscaping of the district

The floor and wall materials, trees and grass, sky, facades of the surrounding buildings, museum exterior parts such as columns and eaves, and interior light fixtures and door frames live in `public/street/`. All of them are computed by the Blender scripts in this repository (`scripts/blender/`). No external photos, textures or models are used, so unlike the object models they carry no licence terms. (`public/artstreet/` is separate and described below.)

- To regenerate: `npm run assets`. Blender 5.2 must be runnable as `blender`. The sky renders the atmosphere and volumetric clouds at 8K in Cycles, and that step alone takes about 20 minutes (to redo only the sky: `blender -b -P scripts/blender/sky.py -- public/street`). When the output changes, `npm test` checks the size budget (25MB for the folder, 1.5MB per texture).
- `public/street/` is in git and ships with the site (about 16MB). It is not uploaded to Vercel Blob, which is only for object models and painting files.
- If an asset fails to load, the site logs a warning and falls back to a simple shape drawn in code. It keeps working.
- The street is budgeted at 180 draw calls and 1.2 million triangles at medium quality. When adding parts, check against the numbers printed by `npm run shots`.

### Art Street

- The buildings, street lamps, fountain, tables, plants and other shapes are all generated by `scripts/blender/artstreet.py`, and the lighting is baked in Blender (Cycles) into `public/artstreet/`. There are no people or animals, no real brands or shop names, no institution names or logos, and no copies of specific real places. The only lettering on the street is "예술의 거리", "입구" (entrance), "06 SALON · 회화관" and the names of the three galleries, all drawn by the site. The gallery names and SALON were invented for this street and have nothing to do with any real gallery or institution.
- The gallery rooms (walls, floor, ceiling, benches) are drawn directly by the site's code and use no external material.
- Painting files are not in `public/artstreet/`. They live with the models (`public/models/paintings/`, Vercel Blob). Entering the street downloads only the small files (1024px) of the nine paintings on the street. Gallery and museum paintings load when you enter their room, and the large file (up to 4096px) loads when you inspect a painting. Visitors who stay in the museum district download no paintings.
- The music in the alley and the painting gallery is an original melody synthesised in the browser. There are no audio files.
- Only six materials (floors, walls, wood, roofs) come from outside, and all are CC0. `npm run street:fetch` downloads them only from Poly Haven, which publishes everything under CC0, and records each one's name, asset page, licence evidence and verification date in `data/street-sources.json`. That list is published on the Sources & Licences page (`/credits/`) and in [CREDITS.md](CREDITS.md) under "거리에 쓴 공개 자료" (open materials used on the street). The downloaded originals (`data/raw/street/`) are not in git. The site only carries downscaled WebP versions.
- To regenerate: `npm run assets:artstreet`. `npm test` checks the size budget (40MB for the folder, and for the initial download 20MB at medium quality and 8MB at low).
- `public/artstreet/` ships with the site (about 35MB), but visitors who stay in the museum district never download it. Loading starts when you come within 30m of the passage or select "예술의 거리".

## Data storage and deployment

Object data is split into a list and the model files, and the two are kept in different places. The list is small and is what the licence check runs on, so it is in git. The model files are large (about 300MB in total), so they sit in file storage outside git.

| What | Where | In git | Deployed to |
| --- | --- | --- | --- |
| Object list `data/manifest.json` | Repository | Yes | Bundled into the site code at build time and shipped to Vercel |
| Painting list `data/paintings.json` | Repository | Yes | Same (in a chunk that loads only when you enter the Art Street) |
| Korean translations `data/translations.ko.json` | Repository | Yes | Same |
| English translations `data/translations.en.json` | Repository | Yes | Same |
| Source list `CREDITS.md` | Repository | Yes | Repository document (generated by `npm run credits`) |
| Model and painting files `public/models/` | Local | No | Vercel Blob store `museum-models` |
| Collection cache and originals `data/raw/` | Local | No | Not deployed |

### Object list

`data/manifest.json` is an array of 204 objects (176 Smithsonian, 28 Korea Heritage Service) written only by the collection scripts. Entries are never added by hand. Each entry has these fields.

| Field | Content |
| --- | --- |
| `id`, `source` | Object identifier and source (`smithsonian`, `khs`) |
| `title`, `holder`, `description`, `facts` | Title, holding institution, description and additional details (original text) |
| `floor`, `room` | The floor and room it is placed in |
| `model` | Path of the model file. `/models/si/<id>.glb` or `/models/khs/<id>.glb` |
| `license`, `attribution`, `sourceUrl`, `licenseEvidenceUrl`, `verifiedAt` | Licence, attribution text, link to the original, link to the licence evidence, and the date the terms were looked up |

Korean titles and descriptions of the Smithsonian objects and the Korean names of holding institutions are kept separately in `data/translations.ko.json` and merged with the list for display (`src/data/catalog.ts`). In English, the English titles, descriptions and holder names of the Korea Heritage Service objects come from `data/translations.en.json`, and Smithsonian objects and paintings show their original English text. Attribution lines stay in their original wording in both languages.

Interface text lives in `src/i18n/`. `lang.ts` picks the language once when the page opens (`?lang=` in the address → saved choice → browser language), and each string is written as `t(korean, english)`. Switching language saves the choice and reloads the page. `words.ts` maps the Korean fact labels set by the collection scripts and the Art Street sign text to English for display only.

### Model files

All models are GLB, and only files that went through the collection step's compression (2048px WebP textures, Draco geometry) are used. Locally they sit in `public/models/si/` and `public/models/khs/`, matching the `model` paths in the list. `data/raw/` keeps cached API responses and uncompressed originals. These are intermediate files that can be downloaded again.

### Painting list and painting files

`data/paintings.json` is an array of 123 paintings written only by the collection script (`npm run collect:paintings`). Entries are never added by hand. Each entry has the title, artist, date, dimensions and holding institution (exactly as the source gives them), where it hangs (`place`: `street`, galleries `g1`–`g3`, painting gallery rooms `m1`–`m6`), three image files (`image` 2048px, `imageSmall` 1024px, `imageLarge` up to 4096px), and the same `license`, `attribution`, `sourceUrl`, `licenseEvidenceUrl` and `verifiedAt` fields as objects. Korean titles are kept separately in `data/translations.ko.json`.

Painting files sit in `public/models/paintings/` and are not in git (currently 369 files, about 188MB). They are the originals scaled down proportionally and converted to WebP, with no cropping or colour changes. `npm test` checks the 250MB limit for the folder and that the files in the folder match the list exactly.

### Deployment

```
Sources (Smithsonian Open Access, Korea's Public Data Portal)
   │  npm run collect  (licence check, download, compression)
   ├─ data/manifest.json ── git push ──▶ GitHub main ──▶ Vercel project 3d-museum (site)
   └─ public/models/*.glb ── npm run upload ──▶ Vercel Blob store museum-models (models)
```

- **Site**: Hosted as the Vercel project `3d-museum`. Pushing to `main` on GitHub deploys to production. The build runs `npm run validate` first, so nothing deploys if any object is missing its licence or source information.
- **Models**: Uploaded to the Vercel Blob store `museum-models` with public access. `npm run upload` uploads only the models in the list, under the same `models/...` paths as locally, and skips files that are already there with the same size (`--all` uploads everything again). It needs `BLOB_READ_WRITE_TOKEN` as an environment variable. If you keep the token in a file such as `.env.local`, do not commit it.
- **What connects the two**: The site loads a model by appending the list's `model` path to the environment variable `VITE_MODEL_BASE_URL` (`src/data/modelUrl.ts`). The Vercel project has it set to the Blob store's address. When it is empty the site uses its own `public/models/`, so local development needs no configuration. The value is baked in at build time, so changing it requires a redeploy.
- **Security headers**: `vercel.json` adds security headers, including a Content-Security-Policy, to every response. The only place outside the site it allows loading from is the Vercel Blob public store (`*.public.blob.vercel-storage.com`), so if you point `VITE_MODEL_BASE_URL` somewhere else, update `connect-src` and `img-src` in `vercel.json` as well or models and paintings will not load. If you edit the inline script in `index.html`, update the sha256 value in the policy too (`npm test` checks this). Vercel adds the headers, so they do not apply to the local dev server.
- **When objects change**: Run `npm run collect` → `npm run credits` → `npm run upload`, then push `data/manifest.json` and `CREDITS.md`. Upload the models first so that the new list never deploys with objects whose files are missing.
- **When paintings change**: Run `npm run collect:paintings` → `npm run credits` → `npm run upload`, then push `data/paintings.json`, `data/translations.ko.json` and `CREDITS.md`. Upload the painting files first so the deployed street has no empty spots. Delete the files of paintings that dropped out of the list from the Blob store by hand.
- **Deleting**: `npm run upload` only uploads. Models of objects that dropped out of the list have to be deleted from the Blob store by hand.
- **Limits**: The Vercel Hobby plan allows 1GB of Blob storage and 10GB of transfer per month. Going over does not incur charges but makes Blob unavailable for 30 days, so uncompressed models are never uploaded.
- File addresses in the Blob store are not put in documents or shared on their own (see "While the site is public" below).

## Copyright and attribution

- **Inclusion criteria**: Only Smithsonian material whose 3D file is marked CC0, and Korea Heritage Service material released on Korea's Public Data Portal (data.go.kr) under the Korea Open Government License (KOGL) Type 1 (attribution), is included. Material with no stated terms or with restrictions in its rights statement is dropped at collection.
- **Inclusion criteria for paintings**: Among paintings in Smithsonian Open Access whose record and image are both marked CC0 (only the machine-readable values are considered) and whose image is hosted at the institution's own address, only those whose recorded artists all died more than 70 years ago are included. When a death year cannot be read, only works made before 1880 are included. Paintings whose subject is a person, such as portraits and figure paintings, are not selected. Paintings are downloaded directly from the institution's official API and image addresses, and are only scaled down proportionally and converted to WebP, never cropped or colour-corrected. Titles, artists and dates are used exactly as the source gives them, and attribution qualifiers such as "attributed to" are kept. The Metropolitan Museum of Art (Open Access, CC0) is also designated as a source, but nothing has been downloaded from it yet. Before that happens, a person will open and re-read that institution's usage policies in a browser and record the date here, and the institution's name will be added to the "not an official service" notice.
- **Where attribution appears**: Each object's inspect view shows its holding institution, source, licence and a link to the original. Each painting's inspect view shows its artist, holding institution, source, licence and a link to the original. The full lists are on the site's Sources & Licences page (`/credits/`) and in [CREDITS.md](CREDITS.md).
- **Materials used on the street**: The Art Street's materials are not museum objects, and only CC0 materials are used. They are listed at `/credits/` and in [CREDITS.md](CREDITS.md) under "거리에 쓴 공개 자료".
- **Checks**: `npm run validate` fails if any object or painting is missing its licence, attribution or evidence, or if any painting does not meet the inclusion criteria. It always runs before a build.
- **Modifications**: The Korea Heritage Service models were converted to GLB and reduced in size for display. The Smithsonian models only had their texture size and compression changed to reduce size. The Korean object descriptions are translations of the original text, and the original title is shown alongside. The docent narration is a condensed Korean rewrite of the source descriptions (script: `data/docent.ko.json`), and the English narration is a translation of that script (`data/docent.en.json`). The English titles and descriptions of the Korea Heritage Service objects are this site's translations of the original Korean (`data/translations.en.json`). Paintings were scaled down and converted to WebP. Their Korean titles are translations, shown alongside the original titles.
- **While the site is public**: This site is deployed at an address that anyone can open.
  - The per-object source, licence and original link, and the "not an official service" notice, are never removed. KOGL Type 1 makes attribution a condition of use, and both sources prohibit implying that the institution sponsors or endorses the site.
  - Share the site's address, not the addresses of model files (Vercel Blob). Opening a file address directly delivers the file without its attribution.
  - Any move to commercial use, such as advertising or sales, needs a fresh review first. CC0 waives copyright only. Likeness-related rights in objects that depict real people, and trademark rights, are separate.
- **Re-checking the terms**: Sources can change their terms or withdraw material. `npm run collect` reuses the responses it has already saved, so to check again run `node scripts/collect/smithsonian.mjs --refresh && node scripts/collect/khs.mjs --refresh` (for paintings, `npm run collect:paintings -- --refresh`) and then `npm run credits` to update the lists. The verification date shown for each object is the date its terms were actually looked up.
- The same rules are written out for AI tools in [CLAUDE.md](CLAUDE.md) (in Korean).

## Contributing

- After a change, make sure `npm test` and `npm run build` pass. The build also runs the licence and attribution check and the type check.
- Do not edit `data/manifest.json`, `data/paintings.json` or `data/street-sources.json` by hand. Only the collection scripts write them.
- Do not loosen the licence decisions in the collection scripts or the checks in `npm run validate`.
- Do not remove or hide attribution or the "not an official service" notice. Institution names, logos and trademarks appear only in attribution text.
- If you propose adding material from another source, include its terms of use and a link to where they are stated.
- The detailed rules are in [CLAUDE.md](CLAUDE.md) (in Korean). AI tools follow the same rules ([AGENTS.md](AGENTS.md)).

## Collaboration and contact

For collaboration proposals or questions, write to [reemrev21@gmail.com](mailto:reemrev21@gmail.com).

## Software and materials used

| What | Terms |
| --- | --- |
| [three.js](https://threejs.org) | MIT |
| Draco decoder (the copy bundled with three.js, copied to `public/draco/`) | Apache-2.0 |
| Bodoni Moda typeface (via the [Fontsource](https://fontsource.org) package) | SIL Open Font License 1.1 |
| 3D objects and paintings from Smithsonian Open Access | CC0 |
| 3D survey models from the Korea Heritage Service's public data | KOGL Type 1 (attribution) |
| Art Street materials (Poly Haven) | CC0 |

The source and original link of every object, painting and material are listed in [CREDITS.md](CREDITS.md).

## License

Copyright © 2026 reemrev21. All rights reserved.

This repository is public so that it can be read and referenced. It is not released under an open-source license. You may view the code, scripts, documentation and assets made for this project and run them on your own computer, but you may not copy, modify or redistribute them, or use them in another product or service, without permission. If you would like to use something, open an issue. The full text is in [LICENSE](LICENSE).

The third-party materials and libraries in the table above are not covered by these terms and keep their own. Smithsonian Open Access material (CC0), Poly Haven materials (CC0) and Korea Heritage Service material (KOGL Type 1) remain available to anyone under the terms of their sources.
