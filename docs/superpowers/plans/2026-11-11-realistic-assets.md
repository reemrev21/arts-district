# 거리·건물·실내 에셋 사실감 개선 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Blender 스크립트로 만든 재질·부품·하늘로 거리, 건물 안팎, 조경을 사실적으로 바꾼다.

**Architecture:** 장면의 큰 형태와 충돌은 지금 코드(`Batcher`)가 계속 만든다. Blender 헤드리스 스크립트가 PBR 텍스처 세트, 부품 GLB, 하늘 환경 맵을 `public/street/` 에 만들고, three 쪽은 코드로 만든 모습을 먼저 그린 뒤 받아지면 바꿔 끼운다. 받기에 실패하면 경고만 남기고 예전 모습을 유지한다.

**Tech Stack:** three.js 0.187, Vite 8, TypeScript, vitest, Blender 5.2 LTS (`blender -b -P`), numpy(Blender 내장).

**Spec:** `docs/superpowers/specs/2026-11-11-realistic-assets-design.md`

## Global Constraints

- 외부 텍스처·모델·HDRI 를 쓰지 않는다. 전부 `scripts/blender/` 스크립트로 만든다.
- 새 npm 의존성을 넣지 않는다.
- `districtPlan.ts`, `plan.ts` 의 배치·충돌 수치를 바꾸지 않는다.
- 유물 모델·설명·출처 표시 화면·`/credits/`·`data/manifest.json`·`scripts/collect/` 를 건드리지 않는다.
- 건물 꾸밈에 기관 이름·로고를 쓰지 않는다. 박물관 이름은 COSMOS, NATURA, ATELIER, ARCHIVE, HERITAGE.
- `public/street/` 전체 25MB 이하, 거리 진입에 필요한 것 12MB 이하.
- 거리, 보통 품질: 그리기 호출 180회 이하, 삼각형 120만 개 이하, 프레임 시간이 지금보다 10% 넘게 늘지 않는다.
- 품질별 텍스처: 낮음은 색 맵만, 보통은 1024px 이하, 높음만 그 이상.
- 스크립트의 난수 시드를 고정한다. 생성물은 스크립트를 바꿨을 때만 다시 만든다.
- **커밋·스테이징·push 를 하지 않는다.** 각 작업의 끝에서는 커밋 메시지를 제안만 한다(`Co-Authored-By` 줄 없음). 작업 트리에 있는 다른 사람의 변경은 되돌리지 않는다.
- 코드 주석과 문서는 한국어.

## Review Focus

1. 에셋 받기 실패(404, 오프라인): 장면이 비거나 멈추지 않고 예전 모습으로 보인다. → Task 8 Step 2 의 폴더 치우고 확인(받기 실패는 네트워크에 달려 단위 테스트로 잡지 않는다).
2. 받는 도중에 화면 모드(낮/밤)를 바꿈: 늦게 도착한 에셋이 현재 모드에 맞게 적용된다. → Task 3 의 `pickSky` 테스트, Task 4 의 `setDusk` 가 교체 뒤에도 유지되는지 확인.
3. 받는 도중에 박물관에 들어가거나 거리를 버림(dispose): 버려진 장면에 뒤늦게 붙지 않고, 받은 자원이 해제된다. → Task 5·7 의 로더가 `disposed` 를 확인.
4. 실행 중 품질 단계 변경: 낮음으로 내리면 법선·ORM 맵이 빠지고, 다시 올리면 돌아온다. → Task 1 의 `pbrMaps` 테스트.
5. 에셋 폴더가 한도를 넘음: 조용히 커지지 않고 테스트가 실패한다. → Task 1 의 `assetBudget.test.ts`.

---

## 파일 구성

| 파일 | 책임 |
|---|---|
| `scripts/blender/textures.py` (수정) | PBR 세트 합성. 세트 추가: `plaster`, `tile`, `metal`, `gravel`, `roof`, `tower_stone`, `tower_brick`, `tower_panel`, `tower_glass` |
| `scripts/blender/street_kit.py` (수정) | 나무·관목·의자·가로등·풀 포기, 가벼운 나무 |
| `scripts/blender/sky.py` (신규) | 낮·해질녘 하늘 렌더 |
| `scripts/blender/facade_kit.py` (신규) | 박물관 외관 부품 GLB |
| `scripts/blender/interior_kit.py` (신규) | 실내 조명 기구·문틀 등 부품 GLB |
| `scripts/shoot.mjs` (신규) | 고정 위치 스크린샷 (헤드리스 Chrome, CDP) |
| `src/world/assets.ts` (신규) | 에셋 주소, 품질별 맵 선택, GLB 부품 찾기 공통 코드 |
| `src/world/kit.ts` (수정) | `mat()`/`texture()` 의 PBR 교체가 품질을 따름 |
| `src/world/streetKit.ts` (수정) | 풀 포기, 가벼운 나무 |
| `src/world/sky.ts` (신규) | 하늘 돔 텍스처와 반사 환경 |
| `src/world/towers.ts` (신규) | 배경 건물 |
| `src/world/facadeKit.ts` (신규), `facades.ts` (수정) | 외관 부품 얹기 |
| `src/world/interiorKit.ts` (신규), `interior.ts` (수정) | 실내 마감 |
| `src/world/assetBudget.test.ts` (신규) | 폴더 용량·파일 구성 검사 |

---

### Task 1: 공통 기반 — 에셋 모듈, 품질별 맵, 용량 검사, 스크린샷 도구

**Files:**
- Create: `src/world/assets.ts`, `src/world/assets.test.ts`, `src/world/assetBudget.test.ts`, `scripts/shoot.mjs`
- Modify: `src/world/kit.ts` (242–360 의 PBR 부분), `src/world/streetKit.ts`, `src/main.ts` (품질 변경 처리 182–200 부근), `package.json`

**Interfaces:**
- Produces (`src/world/assets.ts`):
  - `assetUrl(path: string): string` — `kit.ts` 에서 옮겨 오고 `kit.ts` 는 다시 내보낸다.
  - `type PbrMap = 'c' | 'n' | 'orm'`
  - `pbrMaps(quality: Quality): PbrMap[]` — low `['c']`, medium·high `['c','n','orm']`
  - `loadParts(file: string): Promise<Map<string, BufferGeometry>>` — GLB 의 메시를 `모델이름/재질이름` 으로 모은다(`streetKit.ts` 85–93 의 규칙을 옮김).
- Produces (`src/world/kit.ts`): `setAssetQuality(quality: Quality): void` — 이미 만든 재질에도 적용한다(낮음이면 `normalMap`/`roughnessMap`/`aoMap` 을 떼고 예전 `bumpMap` 을 되돌림, 올리면 다시 붙임).
- Produces: `npm run assets` (Blender 스크립트 전부 실행), `npm run shots -- <접두어> <light|dark> name=x,y,z,yaw,pitch …` → `shots/<접두어>-<name>.png` (`shots/` 는 `.gitignore` 에 추가).

- [ ] **Step 1: 실패하는 테스트 작성** — `src/world/assets.test.ts`

```ts
it('낮음 품질은 색 맵만 받는다', () => expect(pbrMaps('low')).toEqual(['c']));
it('보통·높음은 법선과 ORM 도 받는다', () => {
  expect(pbrMaps('medium')).toEqual(['c', 'n', 'orm']);
  expect(pbrMaps('high')).toEqual(['c', 'n', 'orm']);
});
```

`src/world/assetBudget.test.ts` (node `fs` 로 `public/street` 를 읽음. 폴더가 없으면 건너뜀):

```ts
it('에셋 폴더는 25MB 이하', () => expect(totalBytes('public/street')).toBeLessThanOrEqual(25 * 1024 * 1024));
it('PBR 세트는 색·법선·ORM 세 장이 모두 있다', () => { /* tex/*_c.webp 마다 _n, _orm 존재 */ });
it('텍스처 한 장은 1.5MB 이하', () => { /* 1024px WebP 기준 */ });
```

- [ ] **Step 2:** `npm test -- assets` → `pbrMaps` 없음으로 실패 확인.
- [ ] **Step 3:** `assets.ts` 구현, `kit.ts`·`streetKit.ts` 가 이를 쓰도록 옮김. `kit.ts` 의 `PBR` 집합은 그대로 두되 `loadPbr` 이 `pbrMaps(현재 품질)` 만 받는다.
- [ ] **Step 4:** `setAssetQuality` 구현, `main.ts` 의 `lighting.setQuality(...)` 호출 자리 세 곳 옆에서 함께 부른다.
- [ ] **Step 5:** 스크래치패드의 스크린샷 스크립트를 `scripts/shoot.mjs` 로 옮긴다. 개발 서버 주소는 환경 변수 `SHOT_URL` (기본 `http://localhost:5199/`), 화면 모드는 localStorage `museum.theme`. `package.json` 에 `"assets"`, `"shots"` 추가.
- [ ] **Step 6:** `npx tsc --noEmit && npm test` 통과. `npm run shots -- base light a=-10,1.7,34,1.2,0` 로 그림이 나오는지 확인.
- [ ] **Step 7:** 커밋 메시지 제안: `chore: 거리 에셋의 품질별 맵 선택과 용량 검사, 스크린샷 도구를 더함`

---

### Task 2: 조경 다듬기 — 잎, 아스팔트, 풀 포기, 가벼운 나무

**Files:**
- Modify: `scripts/blender/street_kit.py`, `scripts/blender/textures.py` (`asphalt()`), `src/world/streetKit.ts`, `src/world/district.ts` (`buildProps`)

**Interfaces:**
- Consumes: `loadParts`, `pbrMaps`.
- Produces: `kit.glb` 에 모델 `tuft`(재질 `leaves`), `tree_round_a_lite`, `tree_round_b_lite`, `tree_tall_lite`, `tree_pine_lite` 추가. `loadStreetKit(lite: boolean)` — 낮음 품질이면 `_lite` 나무를 내준다(`part('tree_round_a', …)` 호출부는 그대로).

- [ ] **Step 1:** 잎 뭉치 판: 판 한 장의 크기를 지금의 60% 안팎으로 줄이고 개수를 늘려 수관 윤곽이 둥글게 닫히게 한다. 아틀라스의 잎 뭉치는 가장자리로 갈수록 잎이 성기지 않게 둥근 덩어리로 렌더한다. 나무 한 그루 삼각형은 6천 개 이하, `_lite` 는 2천 개 이하.
- [ ] **Step 2:** `asphalt()`: 균열 선을 지우고, 골재 알갱이와 얕은 얼룩·덧씌운 자국만 남긴다.
- [ ] **Step 3:** `tuft`: 풀잎 판 6–8장을 엇갈려 세운 포기(높이 0.25 m). `buildProps` 에서 `plan.lawns` 가장자리 안쪽 0.3–1.2 m 띠와 나무 밑동 둘레에 `seeded` 난수로 뿌린다(InstancedMesh 한 개, 2,500 포기 이하). 낮음 품질에서는 뿌리지 않는다.
- [ ] **Step 4:** `npm run assets`, `npm run shots` 로 a·b·c 를 낮·밤으로 찍어 전(시험 제작)·후를 비교한다. 잎 윤곽이 삐죽하지 않은지, 2 m 앞에서 판이 눈에 띄지 않는지 본다.
- [ ] **Step 5:** `npx tsc --noEmit && npm test`.
- [ ] **Step 6:** 커밋 메시지 제안: `feat: 거리의 나무·관목·의자·가로등과 바닥 재질을 Blender 로 만든 것으로 바꿈`

---

### Task 3: 하늘과 반사

**Files:**
- Create: `scripts/blender/sky.py`, `src/world/sky.ts`, `src/world/sky.test.ts`
- Modify: `src/world/district.ts` (하늘 돔 483–512, `ENV` 44–70), `src/main.ts` (88–89, 351–353)

**Interfaces:**
- Produces (파일): `public/street/sky_light.webp`, `sky_dark.webp` (2048×1024 sRGB, 하늘 돔용), `sky_light.hdr`, `sky_dark.hdr` (512×256 Radiance HDR, 반사용).
- Produces (`src/world/sky.ts`):
  - `interface Sky { dome: Record<Theme, Texture>; env: Record<Theme, Texture>; dispose(): void }`
  - `loadSky(renderer: WebGLRenderer): Promise<Sky>` — `HDRLoader` + `PMREMGenerator.fromEquirectangular`.
  - `pickEnvironment(sky: Sky | null, room: Texture, theme: Theme, indoor: boolean): Texture` — 실내이거나 하늘이 없으면 `room`.
- `DistrictView` 에 `setSky(dome: Record<Theme, Texture>): void` 추가(현재 화면 모드에 맞는 것을 바로 적용).

- [ ] **Step 1: 실패하는 테스트** — `sky.test.ts`

```ts
it('실내에서는 방 환경을 쓴다', () => expect(pickEnvironment(sky, room, 'light', true)).toBe(room));
it('하늘을 못 받았으면 방 환경을 쓴다', () => expect(pickEnvironment(null, room, 'dark', false)).toBe(room));
it('거리에서는 화면 모드에 맞는 하늘을 쓴다', () => expect(pickEnvironment(sky, room, 'dark', false)).toBe(sky.env.dark));
```

- [ ] **Step 2:** 실패 확인 후 `sky.ts` 구현.
- [ ] **Step 3:** `sky.py`: Blender 하늘 텍스처(물리 기반 하늘 모델)에 얇은 구름층(절차적 노이즈)을 더해 등장방형 카메라로 렌더한다. 해 방향은 `district.ts` 의 `ENV.light.sunDir`, `ENV.dark.sunDir` 값을 그대로 쓴다(스크립트 상수로 복사하고 양쪽에 서로를 가리키는 주석). 해질녘은 지금 돔의 색 구성(위는 짙은 남색, 지평선에 주황 띠)을 따른다. 지평선 아래는 안개 색에 가까운 단색으로 채운다.
- [ ] **Step 4:** `main.ts`: `applyTheme`/환경 갱신 자리에서 `scene.environment = pickEnvironment(...)`. `environmentIntensity` 는 스크린샷을 보며 다시 맞춘다(지금 0.4 / 0.14 는 `RoomEnvironment` 기준). `ENV` 의 `fog`, `background`, `hemiSky` 색을 새 하늘의 지평선 색에 맞춘다.
- [ ] **Step 5:** 낮·밤 스크린샷 a·b·c 비교. 지평선에서 안개와 하늘이 이어지는지, 유리·물·금속에 하늘이 비치는지, 밤이 너무 밝아지지 않았는지 본다. 박물관 실내 한 곳을 찍어 전과 같은지 확인한다.
- [ ] **Step 6:** `npx tsc --noEmit && npm test`.
- [ ] **Step 7:** 커밋 메시지 제안: `feat: 거리의 하늘과 반사를 Blender 로 렌더한 하늘로 바꿈`

---

### Task 4: 배경 도시 건물

**Files:**
- Create: `src/world/towers.ts`, `src/world/towers.test.ts`
- Modify: `scripts/blender/textures.py`, `src/world/district.ts` (100–128 `towerTextures`, 469–479, 504–512)

**Interfaces:**
- Produces (파일): `tex/tower_{stone,brick,panel,glass}_{c,n,orm,e}.webp` (`_e` 는 켜진 창 발광 마스크). 한 장이 24 m × 24 m (창 8칸 × 8층) — 지금 `towerTextures` 와 같은 축척.
- Produces (`src/world/towers.ts`):
  - `towerStyle(tone: number): 0 | 1 | 2 | 3` — `Math.floor(tone * 4) % 4` (지금 재질 고르는 식과 같음).
  - `buildTowers(towers: Tower[]): { group: Group; setDusk(on: boolean): void; dispose(): void }` — 코드 무늬로 먼저 짓고, 세트가 받아지면 재질만 바꾼다. `setDusk` 상태는 교체 뒤에도 유지된다.

- [ ] **Step 1: 실패하는 테스트** — `towerStyle(0)=0`, `towerStyle(0.26)=1`, `towerStyle(0.99)=3`, `towerStyle(1)=0`.
- [ ] **Step 2:** 텍스처 합성: 창이 벽면에서 0.25 m 들어간 높이맵으로 법선·AO 를 만든다(석조: 창 둘레 돌림띠, 벽돌: 줄눈과 인방, 패널: 패널 줄눈과 띠창, 유리: 멀리언 격자와 층 띠). 유리창 부분은 거칠기 0.1·금속 0.5 로 하늘이 비치게 한다. `_e` 는 창의 38% 를 켜고 밝기·색온도를 창마다 다르게 한다.
- [ ] **Step 3:** `buildTowers`: 건물마다 옥상 난간(높이 0.9 m, 두께 0.3 m)과 1층 띠(높이 4.5 m, 벽에서 0.15 m 나온 어두운 띠)를 `Batcher` 상자로 더한다. 건물당 상자 6개 이하. 낮음 품질은 `pbrMaps` 에 따라 색·발광 맵만 쓴다.
- [ ] **Step 4:** `district.ts` 에서 `towerTextures`·`towerMats`·`far` 를 `buildTowers` 호출로 바꾸고 `setTheme` 이 `setDusk` 를 부르게 한다.
- [ ] **Step 5:** 스크린샷 a·b·c 낮·밤 비교. 창이 들어가 보이는지, 타일 반복이 눈에 띄지 않는지, 밤 창 불빛이 유지되는지 본다.
- [ ] **Step 6:** `npx tsc --noEmit && npm test`.
- [ ] **Step 7:** 커밋 메시지 제안: `feat: 거리 둘레 건물의 외벽을 창이 들어가 보이는 재질로 바꾸고 옥상 난간을 더함`

---

### Task 5: 외관 부품 기반과 ARCHIVE

**Files:**
- Create: `scripts/blender/facade_kit.py`, `src/world/facadeKit.ts`
- Modify: `src/world/facades.ts` (ARCHIVE 부분과 `Facade`/`buildFacade`), `src/world/district.ts` (494 부근)

**Interfaces:**
- Produces (파일): `public/street/facades.glb`. 모델 이름은 `<박물관>_<부품>` (예: `archive_capital`), 원점은 부품의 밑면 가운데, 축은 three 좌표, 치수는 미터.
- Produces (`src/world/facadeKit.ts`): `loadFacadeKit(): Promise<FacadeKit>`, `interface FacadeKit { part(model: string, material: string): BufferGeometry; dispose(): void }`.
- `Facade` 에 `addDetails(kit: FacadeKit): void` 추가 — 건물 기준 좌표의 `Group` 에 부품을 얹는다. 두 번 불러도 한 번만 얹는다. `district.ts` 는 받아지면 다섯 건물에 부르고, 거리가 이미 버려졌으면 `kit.dispose()` 만 한다.
- 부품의 자리는 `facades.ts` 가 덩어리를 지을 때 쓴 수치에서 얻는다(기둥 위치 배열 등을 건물 함수가 `details` 목록으로 남긴다: `{ model: string; material: Material; at: [x, y, z]; scale?: [x, y, z]; yaw?: number }[]`). 같은 부품이 여럿이면 `InstancedMesh`.

- [ ] **Step 1:** ARCHIVE 부품: `archive_capital`(기둥머리), `archive_base`(주춧돌), `archive_flute`(세로 홈이 파인 기둥 몸통 — 지금의 민 원기둥을 대신함, 받아지면 원기둥을 숨김), `archive_cornice`(돌림띠 1 m 길이 단면, 길이 방향으로 늘려 씀), `archive_pilaster_cap`.
- [ ] **Step 2:** 석재 재질: 벽은 `stone` 세트에 줄눈 간격이 큰 `ashlar` 세트를 더할지 판단해 정한다(더하면 `textures.py`, `TexName`, `TEX_METRES`, `PBR` 에 함께 넣는다).
- [ ] **Step 3:** `addDetails` 와 `district.ts` 연결. 부품이 없을 때(받기 전·실패)는 지금 모습 그대로다.
- [ ] **Step 4:** 스크린샷: ARCHIVE 정면과 비스듬한 각도, 낮·밤. 간판 글씨가 가려지지 않는지, 문 열림이 그대로인지 확인(`?museum=archive` 로 들어가 보기).
- [ ] **Step 5:** `npx tsc --noEmit && npm test`.
- [ ] **Step 6:** 커밋 메시지 제안: `feat: ARCHIVE 외관에 홈이 파인 기둥과 기둥머리, 돌림띠를 더함`

---

### Task 6: 나머지 네 박물관의 외관

**Files:**
- Modify: `scripts/blender/facade_kit.py`, `scripts/blender/textures.py`, `src/world/facades.ts`

**Interfaces:**
- Consumes: Task 5 의 `FacadeKit`, `details` 목록, `addDetails`.

- [ ] **Step 1: COSMOS** — `cosmos_rib`(돔 리브 한 줄), `cosmos_mullion`(유리 입구 틀). 원통 벽에는 패널 줄눈 재질(`tower_panel` 의 줄눈 높이맵을 재사용한 `panel` 세트).
- [ ] **Step 2: NATURA** — 단마다의 화단에 Task 2 의 관목·풀 포기를 심는다(`StreetKit` 을 `addDetails` 에 함께 넘기지 않고, `district.ts` 의 `buildProps` 가 건물이 내준 화단 사각형 목록을 받아 심는다). 나무 살과 캐노피는 `wood` 세트로 결 방향을 길이 방향에 맞춘다. `natura_fin`(모서리가 둥근 나무 살).
- [ ] **Step 3: ATELIER** — `atelier_frame`(큰 창의 창틀: 벽 두께만큼 들어간 깊이와 얇은 금속 틀). 흰 벽은 `plaster` 세트(Task 7 에서 만든다. 순서를 바꿔 먼저 만들어도 된다)로 미세한 얼룩과 수평 줄눈.
- [ ] **Step 4: HERITAGE** — `roof` 세트(암키와·수키와 줄, 지붕 경사 방향으로 UV), `heritage_rafter`(서까래 끝, 처마 밑에 줄지어), `heritage_lattice`(창살 한 칸), 기단은 `stone` 을 쌓기 무늬가 보이는 축척으로.
- [ ] **Step 5:** 다섯 건물을 각각 정면·비스듬한 각도, 낮·밤으로 찍어 한 번에 비교한다. 다섯 형태가 서로 구별되는지, 간판·현판이 읽히는지 본다.
- [ ] **Step 6:** `npx tsc --noEmit && npm test`. 그리기 호출·삼각형 수를 재어 한도와 비교(`?debug=1` 의 `__museum.state()`).
- [ ] **Step 7:** 커밋 메시지 제안: `feat: 박물관 다섯 곳의 외관에 재질과 디테일 부품을 더함`

---

### Task 7: 실내 재질과 마감

**Files:**
- Create: `scripts/blender/interior_kit.py`, `src/world/interiorKit.ts`
- Modify: `scripts/blender/textures.py`, `src/world/kit.ts` (`PBR` 집합), `src/world/interior.ts`

**Interfaces:**
- Produces (파일): `tex/{plaster,tile,metal,gravel}_{c,n,orm}.webp`, `public/street/interior.glb` (모델: `downlight`, `track_head`, `door_frame`, `plinth_edge`).
- Produces (`src/world/interiorKit.ts`): `loadInteriorKit(): Promise<FacadeKit>` 와 같은 모양의 `part()`/`dispose()`. 한 번 받은 것을 박물관 사이에서 함께 쓴다(모듈 수준 캐시, 앱 종료 때만 해제).
- `InteriorView` 는 그대로. 받아지면 `buildInterior` 가 만든 `group` 에 마감 부품 그룹을 더하고, 실내가 이미 버려졌으면 더하지 않는다.

- [ ] **Step 1:** 재질 세트 넷. `plaster` 는 흙손 자국이 아주 옅게, `tile` 은 1.6 m 에 4×4 장과 줄눈, `metal` 은 헤어라인(금속 채널 1), `gravel` 은 알갱이. 색은 중립 — 방마다의 색 지정이 계속 색조를 정한다.
- [ ] **Step 2:** `kit.ts` 의 `PBR` 에 네 이름을 더한다. 실내 스크린샷으로 방마다 지나치게 거칠어지거나 어두워지지 않았는지 본다. 필요하면 `MatOptions.bump` 값으로 세기를 줄인다.
- [ ] **Step 3:** 코드로 만드는 마감(`interior.ts`, `Batcher`): 걸레받이(높이 0.12 m, 두께 0.02 m, 벽 밑을 따라), 천장과 벽이 만나는 그림자 홈(0.03 m). 문 자리는 비운다.
- [ ] **Step 4:** 부품: 천장 조명(`downlight`, `track_head` — 지금 레일 `track` 위에), 문틀(`door_frame`), 전시대 받침 모서리(`plinth_edge`). `InstancedMesh`.
- [ ] **Step 5:** 다섯 박물관 실내를 한 곳씩 찍어 전후 비교. 유물과 설명 패널의 위치·밝기·가독성이 그대로인지 확인한다.
- [ ] **Step 6:** `npx tsc --noEmit && npm test` (`interior.test.ts` 포함).
- [ ] **Step 7:** 커밋 메시지 제안: `feat: 박물관 실내의 벽·바닥 재질과 걸레받이·조명 기구 같은 마감을 다듬음`

---

### Task 8: 한도 점검과 문서

**Files:**
- Modify: `README.md`, 필요하면 `scripts/blender/*.py` (크기 줄이기)

- [ ] **Step 1:** 거리 a·b·c 와 실내 한 곳에서 낮음·보통·높음 품질로 그리기 호출·삼각형 수를 잰다. 프레임 시간은 `?debug=1` 로 30초 걷는 평균을 작업 전 커밋(`git worktree` 로 따로 받아 같은 기기에서)과 비교한다. 한도를 넘으면 텍스처 크기·부품 수를 줄인다.
- [ ] **Step 2:** `public/street/` 를 잠시 다른 이름으로 바꾸고 사이트가 예전 모습으로 정상 동작하는지(콘솔에 경고만) 확인한 뒤 되돌린다.
- [ ] **Step 3:** 유물 살펴보기 화면과 `/credits/` 가 그대로인지 눈으로 확인한다.
- [ ] **Step 4:** README 에 "거리·건물·조경 에셋" 절을 더한다: 이 저장소의 Blender 스크립트로 만들었고 외부 자료를 쓰지 않았다는 것, 다시 만드는 명령(`npm run assets`, Blender 5.2 필요), `public/street/` 는 git 에 들어간다는 것.
- [ ] **Step 5:** `npx tsc --noEmit && npm test && npm run validate && npm run build`.
- [ ] **Step 6:** 커밋 메시지 제안: `docs: 거리·건물 에셋을 만드는 방법을 README 에 적음`
