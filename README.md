# Arts District

English · [한국어](#한국어)

Walk down the street, step into a museum or gallery, and get close to the work. Arts District is a virtual arts district in the browser—museums, galleries and paintings built from open 3D scans and CC0 artworks, with nothing to install.

[Walk through Arts District](https://arts-district.vercel.app/)

It has two parts: the museum district, where five museums gather, and Art Street, with its galleries and painting museum. Walk into the museums that line the plaza and streets, move between floors and rooms, and pick any object to read about it, rotate it and zoom in.

> This site is an unofficial virtual museum built with open 3D data. It is not an official service of the Smithsonian Institution or the Korea Heritage Service.

- **204 objects**: 176 from Smithsonian Open Access (CC0) and 28 from the Korea Heritage Service's public data (KOGL Type 1)
- **123 paintings**: works held by the Smithsonian American Art Museum (SAAM) and marked CC0 in Smithsonian Open Access
- **Six museums and an Art Street**: five museums in the district, a street at dusk with three small galleries, and a painting gallery at the end of it
- **Docent tour**: walks you from object to object with subtitles and speech
- **A hand-built city**: the buildings, landscaping, sky, ambient sound and music are all produced by the code and Blender scripts in this repository

The site's interface and the docent narration are available in Korean and English. The site opens in English unless you have chosen otherwise (it does not follow the browser's language); switch with the language buttons on the start screen and the credits page, or inside the district with the EN/KR button in the top bar or the menu's settings, which brings you back to where you were standing (adding `?lang=en` to the address also works).

The start screen is at `/`. Once you enter, the address becomes `/district`, and opening `/district` directly drops you onto the street without the start screen. The browser's back button returns to the start screen.

## Contents

- [What's inside](#whats-inside)
- [Quick start](#quick-start)
- [Controls](#controls)
- [How walking and inspecting work](#how-walking-and-inspecting-work)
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

## How walking and inspecting work

Each place—the district, a museum interior, or Art Street—hands the first-person controls a `Walkable`: a set of axis-aligned collision boxes plus a `groundHeightAt(x, z, y)` function for streets, stairs and ramps. Entering or leaving a building swaps that walkable world while keeping the same camera and input code. The eye sits 1.7 m above the feet.

Keyboard input, dragging to look around, the mouse wheel, and click-or-tap-to-walk all feed the same movement step. A tap on the floor becomes a target; `steerToward` converts it into forward/right input relative to the current view. Movement is split into substeps of at most 0.15 m and resolved one axis at a time against the collision boxes, treating the visitor as a 0.4 m-radius circle. That is what lets you slide along a wall instead of sticking to it, while the ground-height function carries you up stairs and between floors.

For exhibits, the nearest interactable within reach competes with what the centre of the screen is pointing at; a direct tap raycasts against exhibit bounds and the surrounding walls, and the exhibit wins only if it is closer. Inspecting opens a separate scene: 3D objects can be orbited and zoomed with damped OrbitControls, while paintings switch to a flat orthographic view for panning and zooming into the large image file. Inside a museum, models load nearest-first within 24 m (at most 32 loaded, three at a time) and unload beyond 30 m, so the whole collection is never resident at once.

## Tech stack

- **Rendering**: [three.js](https://threejs.org) and TypeScript, bundled with [Vite](https://vite.dev). The UI is plain DOM with no framework.
- **Models and paintings**: Objects are GLB files, compressed with glTF Transform to 2048px WebP textures and Draco geometry. Paintings are only downscaled and converted to WebP with sharp.
- **Assets**: Blender Python scripts generate the streets, buildings and landscaping. The district's sky is rendered in Cycles, and the Art Street's lighting is baked in Cycles.
- **Sound**: The docent speaks through the browser's speech synthesis (Web Speech API). Ambient sound and music are synthesised with Web Audio. There are no voice or music files.
- **Checks**: Vitest tests, plus `npm run validate`, which confirms that every object and painting carries its licence and attribution. The build runs this check first.
- **Hosting**: The site is on Vercel. Model and painting files are in Vercel Blob.
- **Visitor statistics**: Vercel Web Analytics counts page views without cookies (`src/analytics.ts`). It runs only in production builds, and its script and endpoint are on the site's own domain (`/_vercel/insights/`), so the Content-Security-Policy needs no extra entry.

## Project layout

```
src/
  main.ts            Entry point. Wires up the scene, movement and screen transitions
  app/               The parts main.ts wires together: moving between places, using things, settings, the frame loop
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
docs/                Design and planning notes (in Korean)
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
| `npm run favicon` | Regenerates the site icon (`public/favicon.svg`, `favicon.ico`, `apple-touch-icon.png`): the A of the Bodoni Moda wordmark in ivory on ink black |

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

Interface text lives in `src/i18n/`. `lang.ts` picks the language once when the page opens (`?lang=` in the address → saved choice → English), and each string is written as `t(korean, english)`. Switching language saves the choice and reloads the page. Inside the district, the current place and position are kept in `sessionStorage` for that reload so the visitor comes back to the same spot (`src/route.ts`). `words.ts` maps the Korean fact labels set by the collection scripts and the Art Street sign text to English for display only.

### Model files

All models are GLB, and only files that went through the collection step's compression (2048px WebP textures, Draco geometry) are used. Locally they sit in `public/models/si/` and `public/models/khs/`, matching the `model` paths in the list. `data/raw/` keeps cached API responses and uncompressed originals. These are intermediate files that can be downloaded again.

### Painting list and painting files

`data/paintings.json` is an array of 123 paintings written only by the collection script (`npm run collect:paintings`). Entries are never added by hand. Each entry has the title, artist, date, dimensions and holding institution (exactly as the source gives them), where it hangs (`place`: `street`, galleries `g1`–`g3`, painting gallery rooms `m1`–`m6`), three image files (`image` 2048px, `imageSmall` 1024px, `imageLarge` up to 4096px), and the same `license`, `attribution`, `sourceUrl`, `licenseEvidenceUrl` and `verifiedAt` fields as objects. Korean titles are kept separately in `data/translations.ko.json`.

Painting files sit in `public/models/paintings/` and are not in git (currently 369 files, about 188MB). They are the originals scaled down proportionally and converted to WebP, with no cropping or colour changes. `npm test` checks the 250MB limit for the folder and that the files in the folder match the list exactly.

### Deployment

```
Sources (Smithsonian Open Access, Korea's Public Data Portal)
   │  npm run collect  (licence check, download, compression)
   ├─ data/manifest.json ── git push ──▶ GitHub main ──▶ Vercel project arts-district (site)
   └─ public/models/*.glb ── npm run upload ──▶ Vercel Blob store museum-models (models)
```

- **Site**: Hosted as the Vercel project `arts-district`. Pushing to `main` on GitHub deploys to production. The build runs `npm run validate` first, so nothing deploys if any object is missing its licence or source information.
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
| Bodoni Moda typeface (via the [Fontsource](https://fontsource.org) package; the A in the site icon is its glyph) | SIL Open Font License 1.1 |
| 3D objects and paintings from Smithsonian Open Access | CC0 |
| 3D survey models from the Korea Heritage Service's public data | KOGL Type 1 (attribution) |
| Art Street materials (Poly Haven) | CC0 |

The source and original link of every object, painting and material are listed in [CREDITS.md](CREDITS.md).

## License

Copyright © 2026 reemrev21. All rights reserved.

This repository is public so that it can be read and referenced. It is not released under an open-source license. You may view the code, scripts, documentation and assets made for this project and run them on your own computer, but you may not copy, modify or redistribute them, or use them in another product or service, without permission. If you would like to use something, open an issue. The full text is in [LICENSE](LICENSE).

The third-party materials and libraries in the table above are not covered by these terms and keep their own. Smithsonian Open Access material (CC0), Poly Haven materials (CC0) and Korea Heritage Service material (KOGL Type 1) remain available to anyone under the terms of their sources.

---

# 한국어

[English](#arts-district) · **한국어**

거리를 걷다가 박물관이나 갤러리에 들어가 작품을 가까이 살펴보세요. Arts District는 공개된 3D 스캔 유물과 CC0 그림으로 만든 브라우저 속 예술 동네로, 설치 없이 바로 열립니다.

[Arts District 걸어보기](https://arts-district.vercel.app/)

박물관 다섯 곳이 모인 박물관 지구와 화랑·회화관이 있는 예술의 거리로 나뉩니다. 광장과 거리를 따라 선 박물관에 걸어 들어가 층과 전시실을 둘러보고, 유물을 고르면 설명과 함께 돌려 보고 확대·축소할 수 있습니다.

> 이 사이트는 공개 3D 데이터를 활용한 비공식 가상 박물관이며, 스미스소니언 협회나 국가유산청의 공식 서비스가 아닙니다.

- **유물 204점**: 스미스소니언 Open Access(CC0) 176점, 국가유산청 공공데이터(공공누리 제1유형) 28점
- **그림 123점**: 스미스소니언 Open Access 에서 CC0 로 표시된 스미스소니언 미국미술관(SAAM)의 회화
- **박물관 여섯 곳과 예술의 거리**: 박물관 지구의 다섯 박물관, 해 질 녘의 거리와 작은 갤러리 세 곳, 길 끝의 회화관
- **도슨트**: 유물을 차례로 찾아가며 자막과 소리로 설명
- **직접 만든 거리**: 건물·조경·하늘·환경음·음악은 이 저장소의 코드와 Blender 스크립트가 만든 것

화면의 글과 도슨트 해설은 한국어와 영어로 볼 수 있습니다. 고른 적이 없으면 브라우저 언어와 상관없이 영어로 열리고, 시작 화면·출처 페이지의 언어 버튼, 거리 안에서는 상단 바의 EN/KR 버튼이나 메뉴의 설정에서 바꿀 수 있습니다. 거리 안에서 바꾸면 서 있던 자리로 돌아옵니다(주소에 `?lang=en` 을 붙여도 됩니다).

시작 화면의 주소는 `/` 입니다. 거리로 들어가면 주소가 `/district` 로 바뀌고, `/district` 를 바로 열면 시작 화면 없이 거리에 섭니다. 브라우저의 뒤로 가기를 누르면 시작 화면으로 돌아갑니다.

## 목차

- [둘러볼 곳](#둘러볼-곳)
- [빠른 시작](#빠른-시작)
- [조작](#조작)
- [걷기와 살펴보기의 구현](#걷기와-살펴보기의-구현)
- [기술 구성](#기술-구성)
- [폴더 구조](#폴더-구조)
- [명령](#명령)
- [에셋](#에셋)
- [유물 데이터 저장과 배포](#유물-데이터-저장과-배포)
- [저작권과 출처 표기](#저작권과-출처-표기)
- [기여할 때](#기여할-때)
- [협업 및 문의](#협업-및-문의)
- [사용한 소프트웨어와 자료](#사용한-소프트웨어와-자료)
- [라이선스](#라이선스)

## 둘러볼 곳

### 박물관

| 박물관 | 전시 | 건물 | 수량 | 출처 |
| --- | --- | --- | --- | --- |
| 01 HERITAGE | 한국 국가유산 | 한옥을 현대적으로 풀어낸 건물과 안마당 | 유물 28점 | 국가유산청 공공데이터 (공공누리 제1유형) |
| 02 ATELIER | 세계의 예술 | 흰 벽의 미니멀한 미술관 | 유물 35점 | Smithsonian Open Access (CC0) |
| 03 ARCHIVE | 미국의 역사 | 석재와 기둥의 현대적 고전주의 | 유물 31점 | Smithsonian Open Access (CC0) |
| 04 NATURA | 자연사 | 석재와 목재, 옥상 정원이 있는 단 구조 | 유물 99점 | Smithsonian Open Access (CC0) |
| 05 COSMOS | 우주·과학 | 곡선형 건물, 어두운 실내와 푸른 간접조명 | 유물 11점 | Smithsonian Open Access (CC0) |
| 06 SALON | 회화 | 짙은 벽과 나무 바닥의 살롱풍 전시실 (예술의 거리 끝) | 그림 84점 | Smithsonian Open Access (CC0) |

박물관 이름은 이 가상 지구를 위해 지은 것으로 실제 기관과 관계가 없습니다. 박물관 지구의 거리와 건물, 바닥·벽의 질감, 상징 무늬, 환경음은 모두 코드로 직접 만들며 외부 이미지·음원·건축 모델을 쓰지 않습니다. 지구 동쪽 끝에서 이어지는 예술의 거리만 직접 만든 모델에 CC0 로 공개된 재질을 함께 씁니다(아래 [에셋](#에셋)).

### 도슨트

도슨트는 박물관마다 유물을 차례로 찾아가며 자막과 소리로 설명해 주는 기능입니다.

- 해설은 각 유물의 출처 설명을 이 사이트가 간추려 고쳐 쓴 것이며 소장 기관의 공식 해설이 아닙니다.
- 소리는 방문자 브라우저의 내장 음성 합성이 대본을 읽어 주는 것이라 음성 파일이나 외부 서비스를 쓰지 않습니다. 화면 언어의 목소리(한국어 또는 영어)가 없는 브라우저에서는 안내를 한 번 띄우고 자막으로만 진행합니다.
- 해설을 듣는 동안 직접 걷거나 둘러보거나 유물 살펴보기를 열어도 해설은 이어집니다.
- 살펴보기 화면에서는 대본이 있는 유물에 한해 "도슨트 해설 듣기"로 그 유물의 해설만 따로 들을 수 있습니다.

### 예술의 거리

박물관 지구의 큰길 동쪽 끝, "예술의 거리"라고 적힌 문을 지나면 나오는 해 질 녘의 거리입니다. 통로, 큰길 둘, 분수가 있는 광장, 음악이 들리는 골목, 길 끝의 회화관 앞마당으로 이어집니다. 걸어서 들어가거나 안내 바·지도의 "예술의 거리"를 눌러 갑니다(주소 끝에 `?artstreet=1` 을 붙여도 열립니다).

**그림 123점을 걸었습니다.** 모두 스미스소니언 Open Access 에서 기록과 이미지가 CC0 로 표시된 스미스소니언 미국미술관(SAAM)의 회화입니다.

| 곳 | 그림 |
| --- | --- |
| 큰길의 쇼윈도 세 곳과 이젤 여섯 곳 | 9점 |
| 작은 갤러리 세 곳(들녘 화랑·식탁 화랑·물결 화랑) | 방마다 10점, 모두 30점 |
| 길 끝의 회화관(06 SALON) | 84점 |

갤러리는 문 앞에서 "들어가기"로 들어가고 방의 문에서 "거리로 나가기"로 나옵니다. 그림 앞에서 "살펴보기"를 누르면 크게 볼 수 있고, 작가·연대·소장처와 출처·이용조건·원본 링크가 함께 나옵니다. 거리와 갤러리에서는 그림도 그곳의 빛과 화면 보정을 받아 보이므로, 파일 그대로의 색은 살펴보기 화면에서 볼 수 있습니다. 그림이 걸리지 않은 액자와 입간판에는 스크립트가 칠한 색면 습작이 그대로 있습니다.

**회화관(06 SALON)** 은 앞마당의 문에서 "06 SALON 들어가기"로 들어갑니다. 두 층에 방이 여섯이고 방마다 열네 점씩 걸려 있습니다. 1층은 1870년 이전·1870~1889년·1890년대의 풍경, 2층은 1900년대·1910년 이후의 풍경과 정물·물가입니다(방 나눔은 `data/painting-rooms.json`). 한 작가의 그림은 두 점까지만 골랐습니다. 안내 바·메뉴·시작 화면에는 여섯째 박물관으로 나오고, 유물이 아니라 그림 수("그림 84점")로 적습니다. 도슨트 해설은 출처에 설명이 있는 그림 일곱 점을 돌며, 그 그림의 출처 설명과 기록에 있는 내용만 간추린 것입니다. SALON 은 지은 이름이고, 건물과 방의 모양·상징 무늬는 직접 만들었습니다.

## 빠른 시작

| 필요한 것 | 언제 |
| --- | --- |
| Node 22 이상 | 항상 |
| [api.data.gov](https://api.data.gov/signup/) API 키 | 선택. 스미스소니언 자료를 받을 때 `SI_API_KEY` 로 넘깁니다. 없으면 `DEMO_KEY` 를 쓰는데 시간당 한도가 낮습니다 |
| Blender 5.2 | 거리 에셋을 다시 만들 때만. 만들어 둔 에셋은 저장소에 들어 있습니다 |
| Chrome | `npm run shots` 로 화면을 찍을 때만 |

```bash
git clone https://github.com/reemrev21/Arts-District.git
cd Arts-District
npm install
npm run dev       # 안내되는 주소를 브라우저로 엽니다
```

여기까지만 해도 거리와 건물은 열립니다. 유물 모델과 그림 파일은 용량이 커서 저장소에 넣지 않으므로(`public/models/`, `data/raw/`), 전시를 보려면 출처에서 직접 받습니다.

```bash
npm run collect             # 3D 유물 모델 (처음 한 번, 시간이 걸립니다)
npm run collect:paintings   # 예술의 거리와 회화관의 그림
```

- `npm run collect` 는 중간에 멈춰도 받은 파일부터 이어서 진행합니다. 받은 모델은 질감을 2048px WebP 로, 형상을 Draco 로 압축해 둡니다(전체 약 300MB). 그림 파일은 약 188MB 입니다.
- API 키가 있으면 `SI_API_KEY=<키> npm run collect` 처럼 환경 변수로 넘깁니다.
- 두 명령은 그때의 출처 상태로 `data/manifest.json` 과 `data/paintings.json` 을 다시 씁니다. 출처에서 자료나 이용조건이 바뀌었으면 저장소의 목록과 달라질 수 있습니다.
- 받지 않은 유물과 그림은 화면에 보이지 않을 뿐, 사이트는 그대로 동작합니다.

배포용으로 묶으려면 `npm run build` 를 실행합니다. 결과는 `dist/` 에 놓이고 `npm run preview` 로 열어 볼 수 있습니다.

## 조작

| 입력 | 동작 |
| --- | --- |
| W A S D, 방향키 | 이동 |
| 마우스 끌기 | 시점 |
| 바닥 누르기 | 그 자리로 걸어가기 |
| Shift | 달리기 |
| E, 누르기 | 박물관 입장·나가기, 유물 살펴보기, 벤치에 앉기, 안내판·엘리베이터 쓰기 |
| 1 ~ 3 | 박물관 안에서 그 층으로 이동 |
| M | 지도 |
| 도슨트 버튼 | 도슨트 해설 시작·멈춤·이어 듣기 |
| 스페이스바 | 도슨트 해설 중 일시정지·이어 듣기 (메뉴나 처음 안내가 열려 있는 동안에는 듣지 않습니다) |
| F, 전체 화면 버튼 | 전체 화면 켜기·끄기 (전체 화면에서는 Esc 로도 끝납니다) |
| Esc | 메뉴 (지도, 전시 안내, 설정, 조작법), 살펴보기 닫기 |

- **안내 바**: 화면 위 안내 바에서 박물관 이름을 누르면 그 박물관으로 바로 들어갑니다. 이름에 마우스를 올리면 주제와 유물 수가 보이고 "문 앞으로"를 골라 거리의 문 앞으로 갈 수도 있습니다. 지금 있는 박물관의 이름을 누르면 전시 안내가 열립니다.
- **미니맵**: 오른쪽 위 미니맵은 거리에서는 박물관 지구를, 박물관 안에서는 지금 층의 평면도(전시실, 문, 계단, 엘리베이터, 출구, 유물 자리)를 보여 줍니다. 어느 쪽이든 누른 곳으로 이동하고, 평면도 위의 층 버튼으로 다른 층에 갑니다.
- **살펴보기**: 끌어서 돌리고 휠이나 두 손가락으로 확대·축소합니다.
- **지도와 전시 안내**: 지도에서는 박물관의 문 앞으로 바로 가거나 입장할 수 있고, 전시 안내에서는 층과 전시실을 골라 이동합니다.
- **설정**: 그래픽 품질(낮음·보통·높음), 환경음 크기, 둘러보기 감도, 이동 방식을 바꿉니다.

## 걷기와 살펴보기의 구현

박물관 지구, 박물관 내부, 예술의 거리처럼 장소마다 1인칭 조작 코드에 `Walkable`을 건넵니다. 축에 정렬된 충돌 상자 목록과 거리·계단·경사로의 높이를 알려 주는 `groundHeightAt(x, z, y)` 함수로 이루어져 있습니다. 건물에 들어가거나 나올 때는 카메라와 입력 코드는 그대로 두고 이 걷는 공간만 바꿔 끼웁니다. 눈높이는 발에서 1.7m입니다.

키보드 이동, 끌어서 둘러보기, 마우스 휠, 바닥을 눌러 걸어가기는 모두 같은 이동 계산으로 들어갑니다. 바닥을 누르면 그 자리가 목표가 되고, `steerToward`가 현재 시점을 기준으로 앞·옆 입력으로 바꿉니다. 이동은 최대 0.15m 간격으로 잘게 나누어 축마다 따로 충돌 상자와 대조하며, 방문객은 반지름 0.4m인 원으로 취급합니다. 그래서 벽에 붙어 멈추지 않고 벽을 따라 미끄러지듯 움직이고, 바닥 높이 함수가 계단과 층 사이 이동을 맡습니다.

전시물을 고를 때는 닿을 거리 안에서 가장 가까운 상호작용 대상과 화면 중앙이 가리키는 대상을 견줍니다. 직접 누르면 전시물의 경계 상자와 주변 벽에 광선을 쏘아, 전시물이 더 가까울 때만 전시물을 고릅니다. 살펴보기는 별도 장면에서 열립니다. 3D 유물은 감쇠가 있는 OrbitControls로 돌리고 확대·축소하고, 그림은 평면 직교 화면으로 바꿔 큰 이미지 파일을 옮겨 가며 확대합니다. 박물관 안에서는 24m 안의 모델을 가까운 순서로 불러오고(최대 32개, 한 번에 세 개씩), 30m 밖으로 멀어지면 메모리에서 내리므로 전체 소장품이 한꺼번에 올라오지 않습니다.

## 기술 구성

- **화면**: [three.js](https://threejs.org) 와 TypeScript 로 만들고 [Vite](https://vite.dev) 로 묶습니다. UI 는 프레임워크 없이 DOM 으로 직접 그립니다.
- **모델과 그림**: 유물은 GLB 이고, glTF Transform 으로 질감을 2048px WebP, 형상을 Draco 로 압축합니다. 그림은 sharp 로 크기만 줄여 WebP 로 바꿉니다.
- **에셋**: 거리·건물·조경은 Blender 의 Python 스크립트가 만듭니다. 박물관 지구의 하늘은 Cycles 로 렌더하고, 예술의 거리의 빛은 Cycles 로 미리 굽습니다.
- **소리**: 도슨트는 브라우저의 음성 합성(Web Speech API)으로 읽고, 환경음과 음악은 Web Audio 로 합성합니다. 음성·음원 파일이 없습니다.
- **검사**: Vitest 테스트와, 모든 유물·그림의 라이선스와 출처 표기를 확인하는 `npm run validate` 가 있습니다. 빌드는 이 검사를 먼저 거칩니다.
- **배포**: 사이트는 Vercel, 모델과 그림 파일은 Vercel Blob 에 둡니다.
- **방문 통계**: Vercel Web Analytics 가 쿠키 없이 페이지 조회를 셉니다(`src/analytics.ts`). 프로덕션 빌드에서만 켜지고, 스크립트와 전송 주소가 사이트 자신의 주소(`/_vercel/insights/`)라서 Content-Security-Policy 에 따로 더할 것이 없습니다.

## 폴더 구조

```
src/
  main.ts            진입점. 장면, 이동, 화면 전환을 잇습니다
  app/               main.ts 가 잇는 부분들: 장소 이동, 쓰기와 살펴보기, 설정, 프레임 루프
  data/              박물관·전시실 정의, 유물·그림 목록 읽기와 검사
  world/             거리·건물·실내·예술의 거리의 배치 계산과 3D 화면
  exhibits/          유물 모델 불러오기와 전시대 배치
  inspect/           유물·그림 살펴보기 화면
  player/            걷기, 시점, 누른 곳으로 이동
  docent/            도슨트 해설 (대본, 동선, 음성, 자막)
  audio/             환경음과 음악 합성
  ui/                시작 화면, HUD, 메뉴, 지도, 설정, 출처와 라이선스
scripts/
  collect/           유물·그림 수집과 이용조건 판정
  street-sources/    예술의 거리 재질 받기 (Poly Haven, CC0)
  blender/           거리·건물·예술의 거리 에셋을 만드는 Blender 스크립트
data/                유물·그림 목록, 번역, 도슨트 대본, 거리 자료 기록
public/street/       박물관 지구 에셋 (git 포함)
public/artstreet/    예술의 거리 에셋 (git 포함)
credits/             "출처와 라이선스" 페이지
docs/                설계·계획 문서
```

- `src/data/museums.ts`: 박물관·층·전시실 정의. 층이나 전시실을 더하려면 이 자료만 고칩니다(박물관을 새로 더할 때는 `districtPlan.ts` 의 부지와 `facades.ts` 의 외관도 필요합니다). 유물은 `data/manifest.json` 에 있는 것만 배치하며, 유물이 없는 방은 준비 중으로 표시합니다.
- `src/world/districtPlan.ts`, `plan.ts`: 거리와 실내의 배치·충돌·상호작용 지점을 계산합니다(화면 없이 테스트 가능).
- `src/world/district.ts`, `facades.ts`, `interior.ts`, `kit.ts`: 계획을 3D 화면으로 만듭니다. 실내는 들어간 박물관만 만들고, 유물 모델은 가까운 것부터 불러옵니다.
- `src/ui/`: 시작 화면, HUD, 메뉴(지도·전시 안내·설정), 살펴보기, 출처와 라이선스 페이지(`credits/index.html`, `src/credits-page.ts`).

## 명령

| 명령 | 하는 일 |
| --- | --- |
| `npm run dev` | 개발 서버 |
| `npm run build` | 매니페스트 검증, 타입 검사, 빌드 |
| `npm run preview` | 빌드한 결과를 열어 봅니다 |
| `npm test` | 테스트 |
| `npm run validate` | 모든 유물과 그림에 라이선스와 출처 표기가 있는지, 그림이 싣는 기준에 맞는지, 도슨트 대본(`data/docent.ko.json`, `data/docent.en.json`)이 형식에 맞고 같은 정류장을 도는지 검사합니다 |
| `npm run collect` | 스미스소니언·국가유산청 모델을 받고 `data/manifest.json` 을 씁니다 |
| `npm run collect:paintings` | 스미스소니언 Open Access 에서 CC0 회화를 받고 `data/paintings.json` 을 씁니다(`--refresh` 는 이용조건을 다시 조회) |
| `npm run optimize` | 압축 전에 받아 둔 스미스소니언 모델을 압축합니다(원본은 `data/raw/si-original/` 로 옮깁니다) |
| `npm run credits` | `data/manifest.json`, `data/paintings.json`, `data/street-sources.json` 으로 `CREDITS.md` 를 다시 만듭니다 |
| `npm run upload` | 모델과 그림 파일을 Vercel Blob 저장소에 올립니다(`BLOB_READ_WRITE_TOKEN` 필요) |
| `npm run assets` | 거리·건물·조경 에셋(`public/street/`)을 Blender 로 다시 만듭니다(Blender 5.2 필요) |
| `npm run street:fetch` | 예술의 거리에 쓸 CC0 재질을 받고 `data/street-sources.json` 을 씁니다 |
| `npm run assets:artstreet` | 예술의 거리(`public/artstreet/`)를 Blender 로 다시 만듭니다(Blender 5.2 필요, 20분쯤). `-- --only <구역>` 은 한 구역의 빛만, `-- --lists` 는 재질 그림과 목록만 다시 씁니다 |
| `npm run shots` | 고정된 자리에서 화면을 찍어 `shots/` 에 둡니다(에셋을 바꾸기 전후 비교용, 개발 서버와 Chrome 필요) |
| `npm run favicon` | 사이트 아이콘(`public/favicon.svg`, `favicon.ico`, `apple-touch-icon.png`)을 다시 만듭니다. 먹색 바탕에 워드마크 글꼴 Bodoni Moda 의 A 를 아이보리색으로 둡니다 |

### 환경 변수

| 변수 | 쓰는 곳 | 내용 |
| --- | --- | --- |
| `VITE_MODEL_BASE_URL` | 사이트 빌드 | 모델과 그림 파일을 다른 저장소에서 받을 때 그 주소. 비워 두면 같은 사이트의 `public/models/` 를 씁니다([.env.example](.env.example)) |
| `SI_API_KEY` | `npm run collect`, `npm run collect:paintings` | api.data.gov 키. 없으면 `DEMO_KEY` |
| `BLOB_READ_WRITE_TOKEN` | `npm run upload` | Vercel Blob 저장소의 쓰기 토큰. 커밋하지 않습니다 |

## 에셋

### 박물관 지구의 거리·건물·조경

거리의 바닥·벽 재질, 나무와 풀, 하늘, 둘레 건물의 외벽, 박물관 외관의 기둥·처마 같은 부품, 실내의 조명 기구·문틀은 `public/street/` 에 있습니다. 모두 이 저장소의 Blender 스크립트(`scripts/blender/`)가 계산해서 만든 것이고, 외부 사진·텍스처·모델은 쓰지 않았습니다. 유물 모델과 달리 이용조건이 붙지 않습니다. (`public/artstreet/` 는 따로이며 아래에 적었습니다.)

- 다시 만들기: `npm run assets`. Blender 5.2 가 `blender` 명령으로 실행되어야 합니다. 하늘은 Cycles 로 대기와 볼륨 구름을 8K 로 렌더하므로 그 단계만 20분쯤 걸립니다(하늘만 다시 만들려면 `blender -b -P scripts/blender/sky.py -- public/street`). 결과가 바뀌면 `npm test` 가 용량 한도(폴더 25MB, 텍스처 한 장 1.5MB)를 검사합니다.
- `public/street/` 는 git 에 들어가고 사이트와 함께 배포됩니다(약 16MB). Vercel Blob 에는 올리지 않습니다. Blob 은 유물 모델과 그림 파일 전용입니다.
- 에셋을 받지 못하면 콘솔에 경고를 남기고 코드로 그린 단순한 모습으로 보입니다. 사이트는 그대로 동작합니다.
- 화면 부담은 거리에서 보통 품질 기준 그리기 호출 180회, 삼각형 120만 개 이하로 맞췄습니다. 부품을 더할 때는 `npm run shots` 가 출력하는 수치로 확인합니다.

### 예술의 거리

- 건물·가로등·분수·탁자·식물 같은 모양은 모두 `scripts/blender/artstreet.py` 가 직접 만들고, 빛은 Blender(Cycles)로 미리 구워 `public/artstreet/` 에 둡니다. 사람과 동물, 실제 상표·가게 이름, 기관의 이름·로고, 특정한 실제 장소를 옮긴 모양은 넣지 않습니다. 거리에 쓰인 글자는 "예술의 거리", "입구", "06 SALON · 회화관"과 갤러리 세 곳의 이름뿐이고 사이트가 그립니다. 갤러리 이름과 SALON 은 이 거리를 위해 지은 이름으로 실제 화랑이나 기관과 관계가 없습니다.
- 갤러리의 방(벽·바닥·천장·긴 의자)은 사이트의 코드가 직접 그리며 외부 자료를 쓰지 않습니다.
- 그림 파일은 `public/artstreet/` 가 아니라 모델과 같은 곳(`public/models/paintings/`, Vercel Blob)에 있습니다. 거리에 들어설 때 거리에 걸린 아홉 점의 작은 파일(1024px)만 받고, 갤러리와 회화관의 그림은 그 방에 들어갈 때, 큰 파일(최대 4096px)은 살펴볼 때 받습니다. 박물관 지구에만 머무는 방문자는 그림을 받지 않습니다.
- 골목과 회화관의 음악은 직접 지은 선율을 브라우저에서 합성해 내는 것이고, 음원 파일을 쓰지 않습니다.
- 바닥·벽·나무·지붕 재질 여섯 가지만 외부 자료이고, 모두 CC0 로 공개된 것입니다. `npm run street:fetch` 가 모든 자료를 CC0 로 공개하는 Poly Haven 에서만 받아 이름·자료 페이지·이용조건 근거·확인일을 `data/street-sources.json` 에 적고, 그 목록은 "출처와 라이선스" 페이지(`/credits/`)와 [CREDITS.md](CREDITS.md) 의 "거리에 쓴 공개 자료"에 실립니다. 받은 원본(`data/raw/street/`)은 git 에 넣지 않으며, 사이트에는 크기를 줄여 WebP 로 바꾼 것만 둡니다.
- 다시 만들기: `npm run assets:artstreet`. `npm test` 가 용량 한도(폴더 40MB, 들어설 때 받는 양이 보통 품질 20MB·낮음 품질 8MB)를 검사합니다.
- `public/artstreet/` 는 사이트와 함께 배포되지만(약 35MB), 박물관 지구에만 머무는 방문자는 받지 않습니다. 통로에 30m 안으로 다가가거나 "예술의 거리"를 눌렀을 때 받기 시작합니다.

## 유물 데이터 저장과 배포

유물 데이터는 "목록"과 "모델 파일"로 나누어 서로 다른 곳에 둡니다. 목록은 용량이 작고 라이선스 검사의 대상이라 git 에 넣고, 모델 파일은 용량이 커서(전체 약 300MB) git 밖의 파일 저장소에 둡니다.

| 무엇 | 어디에 있나 | git | 배포되는 곳 |
| --- | --- | --- | --- |
| 유물 목록 `data/manifest.json` | 저장소 | 포함 | 빌드할 때 사이트 코드에 묶여 Vercel 로 나갑니다 |
| 그림 목록 `data/paintings.json` | 저장소 | 포함 | 위와 같음(예술의 거리에 들어설 때만 받는 덩어리) |
| 한국어 번역 `data/translations.ko.json` | 저장소 | 포함 | 위와 같음 |
| 영어 번역 `data/translations.en.json` | 저장소 | 포함 | 위와 같음 |
| 출처 목록 `CREDITS.md` | 저장소 | 포함 | 저장소 문서(`npm run credits` 로 생성) |
| 모델과 그림 파일 `public/models/` | 로컬 | 제외 | Vercel Blob 저장소 `museum-models` |
| 수집 캐시·원본 `data/raw/` | 로컬 | 제외 | 배포하지 않음 |

### 유물 목록

`data/manifest.json` 은 유물 204점(스미스소니언 176점, 국가유산청 28점)의 배열이며, 수집 스크립트만 씁니다. 손으로 항목을 넣지 않습니다. 항목 하나는 다음 값을 가집니다.

| 필드 | 내용 |
| --- | --- |
| `id`, `source` | 유물 식별자와 출처(`smithsonian`, `khs`) |
| `title`, `holder`, `description`, `facts` | 제목, 소장처, 설명, 부가 정보(원문) |
| `floor`, `room` | 놓일 층과 전시실 |
| `model` | 모델 파일 경로. `/models/si/<id>.glb` 또는 `/models/khs/<id>.glb` |
| `license`, `attribution`, `sourceUrl`, `licenseEvidenceUrl`, `verifiedAt` | 라이선스, 출처 표기 문구, 원본 링크, 이용조건 근거 링크, 이용조건을 조회한 날짜 |

스미스소니언 유물의 한국어 제목·설명과 소장처 이름은 `data/translations.ko.json` 에 따로 두고, 화면에 낼 때 목록과 합칩니다(`src/data/catalog.ts`). 영어 화면에서는 국가유산청 유물의 영어 제목·설명과 소장처 이름을 `data/translations.en.json` 에서 가져오고, 스미스소니언 유물과 그림은 원문(영어)을 그대로 보입니다. 출처 표기 문구는 어느 언어 화면에서든 원문 그대로 둡니다.

화면의 글은 `src/i18n/` 에 있습니다. `lang.ts` 가 페이지를 열 때 언어를 한 번 정하고(주소의 `?lang=` → 저장한 선택 → 영어), 글마다 `t(한국어, 영어)` 로 적습니다. 언어를 바꾸면 선택을 저장하고 페이지를 다시 엽니다. 거리 안에서 바꿨으면 서 있던 곳과 자리를 그 한 번만 `sessionStorage` 에 적어 두었다가 같은 자리로 돌아옵니다(`src/route.ts`). 수집 스크립트가 한국어로 붙인 항목 이름과 예술의 거리 간판 글은 `words.ts` 의 표로 영어 화면에서만 바꿔 보입니다.

### 모델 파일

모델은 모두 GLB 이고, 수집 단계에서 질감을 2048px WebP 로, 형상을 Draco 로 압축한 것만 씁니다. 로컬에서는 `public/models/si/`, `public/models/khs/` 에 놓이며 목록의 `model` 경로와 그대로 대응합니다. `data/raw/` 에는 출처 API 응답 캐시와 압축 전 원본이 남는데, 다시 받을 수 있는 중간 산출물입니다.

### 그림 목록과 그림 파일

`data/paintings.json` 은 그림 123점의 배열이며, 수집 스크립트(`npm run collect:paintings`)만 씁니다. 손으로 항목을 넣지 않습니다. 항목에는 제목·작가·연대·크기·소장처(출처의 값 그대로), 걸리는 곳(`place`: 거리 `street`, 갤러리 `g1`~`g3`, 회화관의 방 `m1`~`m6`), 그림 파일 세 가지(`image` 2048px, `imageSmall` 1024px, `imageLarge` 최대 4096px)와 유물과 같은 `license`, `attribution`, `sourceUrl`, `licenseEvidenceUrl`, `verifiedAt` 이 있습니다. 한국어 제목은 `data/translations.ko.json` 에 따로 둡니다.

그림 파일은 `public/models/paintings/` 에 놓이고 git 에 넣지 않습니다(지금 369개, 약 188MB). 원본을 비율대로 줄여 WebP 로 바꾼 것이며, 자르거나 색을 고치지 않습니다. `npm test` 가 폴더 250MB 한도와, 폴더의 파일이 목록과 하나도 어긋나지 않는지를 검사합니다.

### 배포

```
출처 (스미스소니언 Open Access, 공공데이터포털)
   │  npm run collect  (이용조건 판정, 내려받기, 압축)
   ├─ data/manifest.json ── git push ──▶ GitHub main ──▶ Vercel 프로젝트 arts-district (사이트)
   └─ public/models/*.glb ── npm run upload ──▶ Vercel Blob 저장소 museum-models (모델)
```

- **사이트**: Vercel 프로젝트 `arts-district` 에 있습니다. GitHub `main` 에 push 하면 프로덕션으로 배포되고, 빌드는 `npm run validate` 를 먼저 거치므로 라이선스·출처 정보가 빠진 유물이 있으면 배포되지 않습니다.
- **모델**: Vercel Blob 저장소 `museum-models` 에 공개 접근으로 올립니다. `npm run upload` 는 목록에 있는 모델만, 로컬과 같은 `models/...` 경로로 올리고, 이미 올라가 있고 크기가 같은 파일은 건너뜁니다(`--all` 로 전부 다시 올림). `BLOB_READ_WRITE_TOKEN` 을 환경 변수로 넘겨야 하며, `.env.local` 같은 파일에 두더라도 커밋하지 않습니다.
- **둘을 잇는 값**: 사이트는 환경 변수 `VITE_MODEL_BASE_URL` 뒤에 목록의 `model` 경로를 붙여 모델을 불러옵니다(`src/data/modelUrl.ts`). Vercel 프로젝트에는 Blob 저장소 주소를 넣어 두었고, 비워 두면 같은 사이트의 `public/models/` 를 쓰므로 로컬 개발에서는 설정이 필요 없습니다. 이 값은 빌드할 때 들어가므로 바꾸면 다시 배포해야 합니다.
- **보안 헤더**: `vercel.json` 이 모든 응답에 Content-Security-Policy 를 비롯한 보안 헤더를 붙입니다. 사이트 밖에서 받도록 허용한 곳은 Vercel Blob 공개 저장소(`*.public.blob.vercel-storage.com`)뿐이므로, `VITE_MODEL_BASE_URL` 을 다른 곳으로 바꾸면 `vercel.json` 의 `connect-src` 와 `img-src` 도 함께 고쳐야 모델과 그림이 뜹니다. `index.html` 에 직접 적힌 스크립트를 고치면 정책의 sha256 값도 바꿉니다(`npm test` 가 확인합니다). 헤더는 Vercel 이 붙이므로 로컬 개발 서버에는 적용되지 않습니다.
- **유물이 바뀌었을 때**: `npm run collect` → `npm run credits` → `npm run upload` 를 실행한 뒤 `data/manifest.json` 과 `CREDITS.md` 를 push 합니다. 모델을 먼저 올려야 새 목록이 배포됐을 때 파일이 없는 유물이 생기지 않습니다.
- **그림이 바뀌었을 때**: `npm run collect:paintings` → `npm run credits` → `npm run upload` 를 실행한 뒤 `data/paintings.json`, `data/translations.ko.json`, `CREDITS.md` 를 push 합니다. 그림 파일을 먼저 올려야 배포된 거리에 빈 자리가 생기지 않습니다. 목록에서 빠진 그림의 파일은 Blob 저장소에서 직접 지웁니다.
- **지울 때**: `npm run upload` 는 올리기만 합니다. 목록에서 빠진 유물의 모델은 Blob 저장소에서 직접 지워야 합니다.
- **한도**: Vercel Hobby 요금제는 Blob 저장 1GB, 월 전송 10GB 까지입니다. 넘으면 과금되지 않고 30일간 Blob 을 쓸 수 없게 되므로 압축을 거치지 않은 모델은 올리지 않습니다.
- Blob 저장소의 파일 주소는 문서에 싣거나 따로 공유하지 않습니다(아래 "공개 중에 지킬 것").

## 저작권과 출처 표기

- **싣는 기준**: 3D 파일의 이용조건이 CC0 로 표시된 스미스소니언 자료와, 공공데이터포털에 공공누리 제1유형(출처표시)으로 개방된 국가유산청 자료만 싣습니다. 이용조건이 없거나 권리 표기에 제한이 있는 자료는 수집 단계에서 뺍니다.
- **그림을 싣는 기준**: 스미스소니언 Open Access 에서 기록과 이미지가 둘 다 CC0 로 표시되고(기계가 읽는 값만 봅니다) 이미지가 그 기관의 주소에 있는 회화 가운데, 기록에 나온 작가가 모두 세상을 떠난 지 70년이 넘은 것만 싣습니다. 사망 연도를 읽을 수 없으면 1880년 이전에 만든 작품만 싣고, 초상·인물처럼 사람이 주제인 그림은 고르지 않습니다. 그림은 기관의 공식 API 와 이미지 주소에서 직접 받고, 비율대로 줄여 WebP 로 바꿀 뿐 자르거나 색을 고치지 않습니다. 제목·작가·연대는 출처의 값을 그대로 쓰며 "attributed to" 같은 귀속 표현을 지우지 않습니다. 메트로폴리탄 미술관(Open Access, CC0)도 출처로 정해 두었지만 아직 한 점도 받지 않았습니다. 받기 전에 그 기관의 이용 정책 원문을 사람이 브라우저로 열어 다시 확인하고 그 날짜를 여기에 적으며, 그때 "공식 서비스가 아니다" 안내 문구에 그 기관의 이름을 더합니다.
- **표기 위치**: 유물마다 살펴보기 화면에 소장처·출처·라이선스·원본 링크가 나오고, 그림도 살펴보기 화면에 작가·소장처·출처·이용조건·원본 링크가 나옵니다. 전체 목록은 사이트의 "출처와 라이선스" 페이지(`/credits/`)와 [CREDITS.md](CREDITS.md) 에 있습니다.
- **거리에 쓴 자료**: 예술의 거리의 재질은 유물이 아니며, CC0 로 공개된 것만 씁니다. 목록은 `/credits/` 와 [CREDITS.md](CREDITS.md) 의 "거리에 쓴 공개 자료"에 있습니다.
- **검사**: `npm run validate` 가 라이선스·출처 표기·근거가 빠진 유물이나 그림이 하나라도 있으면, 또는 싣는 기준에 맞지 않는 그림이 있으면 실패하며, 빌드 전에 항상 실행됩니다.
- **변경 사항**: 국가유산청 모델은 화면에 맞게 형식(GLB)과 용량을 바꿨고, 스미스소니언 모델은 질감 크기와 압축 방식만 바꿔 용량을 줄였습니다. 유물 설명의 한국어는 원문을 옮긴 것이며, 원문 제목을 함께 보여 줍니다. 도슨트 해설은 출처 설명을 간추려 우리말로 고쳐 쓴 것이고(대본: `data/docent.ko.json`), 영어 해설은 그 대본을 옮긴 것입니다(`data/docent.en.json`). 국가유산청 유물의 영어 제목·설명은 이 사이트가 원문(한국어)을 옮긴 것입니다(`data/translations.en.json`). 그림은 크기를 줄이고 WebP 로 바꿨으며, 한국어 제목은 원문을 옮긴 것으로 원문 제목을 함께 보여 줍니다.
- **공개 중에 지킬 것**: 이 사이트는 외부에서 열 수 있는 주소로 배포되어 있습니다.
  - 유물별 출처·라이선스·원본 링크와 "공식 서비스가 아니다"라는 안내 문구를 지우지 않습니다. 공공누리 제1유형은 출처 표시가 이용 조건이고, 두 출처 모두 기관이 후원·보증하는 것처럼 보이게 하는 것을 금지합니다.
  - 모델 파일 주소(Vercel Blob)만 따로 공유하지 않고 사이트 주소를 공유합니다. 파일 주소를 직접 열면 출처 표시 없이 파일만 받게 됩니다.
  - 광고·판매 같은 상업적 이용으로 바꾸려면 먼저 다시 검토합니다. CC0 는 저작권만 포기한 것이라 실존 인물 유물의 초상 관련 권리와 상표권은 별개입니다.
- **이용조건 다시 확인하기**: 출처에서 조건을 바꾸거나 자료를 내릴 수 있습니다. `npm run collect` 는 받아 둔 응답을 재사용하므로, 다시 확인하려면 `node scripts/collect/smithsonian.mjs --refresh && node scripts/collect/khs.mjs --refresh`(그림은 `npm run collect:paintings -- --refresh`)를 실행한 뒤 `npm run credits` 로 목록을 갱신합니다. 유물마다 표시되는 확인일은 이용조건을 실제로 조회한 날짜입니다.
- AI 도구가 따를 규칙은 [CLAUDE.md](CLAUDE.md) 에 같은 내용으로 적어 두었습니다.

## 기여할 때

- 바꾼 뒤에는 `npm test` 와 `npm run build` 가 통과하는지 확인합니다. 빌드는 라이선스·출처 검사와 타입 검사를 함께 돌립니다.
- `data/manifest.json`, `data/paintings.json`, `data/street-sources.json` 은 손으로 고치지 않습니다. 수집 스크립트만 씁니다.
- 수집 스크립트의 이용조건 판정과 `npm run validate` 의 검사를 느슨하게 바꾸지 않습니다.
- 출처 표시와 "공식 서비스가 아니다" 안내 문구를 지우거나 숨기지 않습니다. 기관의 이름·로고·상표는 출처를 밝히는 문구에만 씁니다.
- 다른 출처의 자료를 더하자는 제안에는 그 자료의 이용조건과 근거 주소를 함께 적어 주세요.
- 자세한 규칙은 [CLAUDE.md](CLAUDE.md) 에 있습니다. AI 도구도 같은 규칙을 따릅니다([AGENTS.md](AGENTS.md)).

## 협업 및 문의

협업 제안이나 문의는 [reemrev21@gmail.com](mailto:reemrev21@gmail.com) 으로 보내 주세요.

## 사용한 소프트웨어와 자료

| 무엇 | 이용조건 |
| --- | --- |
| [three.js](https://threejs.org) | MIT |
| Draco 디코더 (three.js 에 포함된 것을 `public/draco/` 로 복사) | Apache-2.0 |
| 글꼴 Bodoni Moda ([Fontsource](https://fontsource.org) 패키지, 사이트 아이콘의 A 도 이 글꼴의 글자) | SIL Open Font License 1.1 |
| 스미스소니언 Open Access 의 3D 유물과 회화 | CC0 |
| 국가유산청 공공데이터의 3D 실측 모델 | 공공누리 제1유형 (출처표시) |
| 예술의 거리의 재질 (Poly Haven) | CC0 |

유물·그림·재질 하나하나의 출처와 원본 링크는 [CREDITS.md](CREDITS.md) 에 있습니다.

## 라이선스

Copyright © 2026 reemrev21. All rights reserved.

이 저장소는 읽고 참고할 수 있도록 공개한 것이며, 오픈소스 라이선스로 배포하는 것이 아닙니다. 직접 만든 코드·스크립트·문서·에셋은 보거나 자신의 컴퓨터에서 실행해 볼 수 있지만, 허락 없이 복사·수정·재배포하거나 다른 제품·서비스에 쓸 수 없습니다. 쓰고 싶다면 이슈로 알려 주세요. 전문은 [LICENSE](LICENSE) 에 있습니다.

위 표의 외부 자료와 라이브러리는 이 조건의 대상이 아니며 각자의 이용조건을 따릅니다. 스미스소니언 Open Access 자료(CC0)와 Poly Haven 재질(CC0), 국가유산청 자료(공공누리 제1유형)는 출처의 조건대로 누구나 쓸 수 있습니다.
