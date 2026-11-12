# 예술의 거리 시험 제작(8.1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 예술의 거리 한 토막(건물 네 채, 돌바닥 30m, 가로등 두 개, 불 켜진 쇼윈도와 빈 액자)을 Blender 로 지어 빛을 굽고, 디버그 주소로만 열어 "밤거리 사진" 같은 화면이 나오는지와 용량·속도 한도에 드는지를 사용자에게 보인다.

**Architecture:** 배치 수치는 `data/artstreet-layout.json` 한 곳에 두고 TypeScript 계획(`artStreetPlan.ts`, 충돌·높낮이의 순수 계산)과 Blender 스크립트가 함께 읽는다. Blender 스크립트가 장면을 통째로 지어 GLB 로 내보내고, Cycles 로 구운 빛(두 번째 UV 의 라이트맵)·반사용 환경·저녁 하늘을 `public/artstreet/` 에 쓴다. 화면 쪽은 `artStreet.ts` 가 품질에 맞는 파일 목록(`load.json`)을 읽어 장면을 올리며, `main.ts` 는 `?artstreet=1` 일 때만 이 모듈을 동적으로 불러온다.

**Tech Stack:** three.js 0.187, Vite 8, TypeScript, vitest, Blender 5.2 LTS 헤드리스(Cycles, numpy), Node 스크립트(.mjs). 새 npm 실행 의존성 없음.

**Spec:** `docs/superpowers/specs/2026-11-12-art-street-design.md` (8.1 과, 거기에 닿는 6·8.0·10·11). 8.2~8.4 는 이 계획의 범위가 아니다(맨 끝 "이 계획 다음" 참고).

## Global Constraints

- **커밋·스테이징·push 를 하지 않는다.** 각 작업의 끝에서는 커밋 메시지를 제안만 한다(`Co-Authored-By` 줄 없음). `main` 에 push 하면 프로덕션에 배포된다.
- 코드 주석과 문서는 한국어. 사용자에게 하는 말도 한국어.
- 외부 자료는 **CC0 로 명시된 것만** 쓴다. 이 계획에서 받는 곳은 Poly Haven 하나다(https://polyhaven.com/license). CC BY 를 포함해 다른 조건은 쓰지 않는다. 다른 곳이 필요해지면 멈추고 사용자에게 묻는다.
- 쓴 외부 자료는 전부 `data/street-sources.json` 에 적는다. **받는 스크립트만 이 파일을 쓴다**(손으로 고치지 않는다).
- 외부 서비스에 보내는 요청(User-Agent 포함)에 사용자 이름·이메일·프로젝트 이름을 넣지 않는다. User-Agent 는 `asset-fetch-script` 로 한다.
- 받은 원본은 `data/raw/street/` 에 둔다(`.gitignore` 에 `data/raw/` 가 이미 있다).
- 한도: `public/artstreet/` 전체 40MB 이하, 들어설 때 받는 양은 보통 품질 20MB 이하·낮음 품질 8MB 이하. 보통 품질에서 그리기 호출 200회 이하, 삼각형 100만 개 이하. 프레임 시간은 박물관 지구보다 10% 넘게 길지 않다.
- 예술의 거리는 늘 저녁이다. 화면 모드(밝게/어둡게)에 따라 장면이 달라지지 않는다.
- 사람 모양을 넣지 않는다. 실재하는 도시·가게·기관의 이름이나 모습을 쓰지 않는다. 간판 글자는 이 단계에서 넣지 않는다.
- 박물관 지구만 다닐 때는 `public/artstreet/` 의 파일을 하나도 받지 않는다. 박물관 지구에서 이 토막으로 가는 길을 만들지 않는다(디버그 주소로만 연다).
- 박물관 지구의 기존 파일(`public/street/`, `districtPlan.ts`, 유물 매니페스트, 수집 스크립트)은 건드리지 않는다. `npm run validate` 의 검사를 바꾸지 않는다.
- 생성물은 난수 시드를 고정해, 스크립트를 다시 돌리면 눈으로 같은 결과가 나오게 한다.
- 모든 작업 끝에서 `npx tsc --noEmit` 과 `npm test` 가 통과한다.

## Review Focus

1. **에셋이 없거나 받다가 실패할 때** — `public/artstreet/` 가 없거나 파일 하나가 404 인데 `?artstreet=1` 로 열면, 멈추거나 검은 화면이 되지 않고 박물관 지구가 그대로 뜨고 콘솔에 이유가 한 줄 남는다. (Task 5 Step 1, Task 6 Step 5)
2. **걷는 중에 품질을 바꿀 때** — 설정에서 낮음↔보통↔높음을 오가면 구운 빛과 재질이 그 품질 것으로 바뀌고, 낮음에서는 반사와 빛무리가 꺼진다. 바꿀 때 이전 텍스처를 치운다. (Task 5 Step 5, Task 7 Step 3)
3. **화면 모드를 바꿀 때** — 밝게/어둡게를 바꿔도 거리의 하늘·빛·안개가 그대로다. (Task 5 Step 1, Task 7 Step 4)
4. **재질을 받다가 끊길 때** — 받는 스크립트가 중간에 실패하면 `data/street-sources.json` 에 그 자료의 항목이 남지 않고, 0 이 아닌 코드로 끝난다. 다시 돌리면 이미 받은 것은 건너뛴다. (Task 2 Step 1)
5. **작은 기기** — `renderer.capabilities.maxTextureSize` 가 4096 보다 작으면 높음 품질이어도 2k 구운 빛을 받는다. (Task 5 Step 1)

---

## 파일 구성

| 파일 | 하는 일 |
|---|---|
| `data/artstreet-layout.json` (새로) | 토막의 배치 수치. TypeScript 와 Blender 가 함께 읽는 단 하나의 원본 |
| `src/world/artStreetPlan.ts` (새로) | 배치 수치 → 충돌 상자·걸을 수 있는 땅·출발 자리 (순수 계산) |
| `src/world/artStreetPlan.test.ts` (새로) | 위 계산의 테스트 |
| `scripts/street-sources/wanted.json` (새로) | 받을 CC0 재질 목록(쓰임새 → 자료 id) |
| `scripts/street-sources/lib.mjs`, `fetch.mjs` (새로) | Poly Haven 에서 재질을 받고 `data/street-sources.json` 을 쓴다 |
| `scripts/street-sources.test.mjs` (새로) | 기록과 실제 파일이 맞는지, 받기 실패 처리 |
| `data/street-sources.json` (스크립트가 만든다) | 쓴 외부 자료의 기록 |
| `scripts/blender/artstreet_slice.py` (새로) | 장면 짓기, 재질 변환, 빛 굽기, GLB·텍스처·`load.json` 내보내기 |
| `scripts/artstreet.test.mjs` (새로) | GLB 의 부품 이름·두 번째 UV·삼각형 수 |
| `scripts/asset-budget.test.mjs` (고침) | `public/artstreet/` 한도 |
| `src/world/artStreetFiles.ts` (새로) | `load.json` 을 읽어 품질별로 받을 파일을 고른다 (순수) |
| `src/world/artStreetFiles.test.ts` (새로) | 위의 테스트 |
| `src/world/artStreet.ts` (새로) | 장면을 올리는 화면 모듈: 라이트맵, 환경, 하늘, 젖은 바닥, 품질 |
| `src/main.ts` (고침) | `?artstreet=1` 진입, 디버그 상태에 `frameMs` |
| `package.json` (고침) | `street:fetch`, `assets:artstreet` 명령 |
| `README.md`, `scripts/gen-credits-lib.mjs`, `CREDITS.md`, `CLAUDE.md` (고침) | 외부 CC0 자료를 쓴다는 사실과 기록 |

`public/artstreet/` 의 내용(Blender 스크립트가 만든다):

```
slice.glb                    장면 (Draco, 재질은 이름만)
tex/<이름>_c|_n|_orm.webp    재질 (2048px, 기존 public/street/tex 와 같은 규칙)
light_1k.webp light_2k.webp light_4k.webp    구운 빛
probe.hdr                    반사용 환경 (1024×512)
sky.webp                     저녁 하늘 (4096×2048)
load.json                    품질별로 받을 파일 목록
```

---

### Task 1: 배치 수치와 걷는 계획

**Files:**
- Create: `data/artstreet-layout.json`, `src/world/artStreetPlan.ts`
- Test: `src/world/artStreetPlan.test.ts`

**Interfaces:**
- Consumes: `src/world/types.ts` 의 `Box`, `Rect`, `Walkable`, `Interactable`, `box()`, `groundHeight`, `yawToward` (`districtPlan.ts` 가 쓰는 방식 그대로).
- Produces:
  - `data/artstreet-layout.json` — 아래 모양. Task 3 의 Blender 스크립트가 같은 파일을 읽는다.
  - `interface ArtStreetLayout { ground: { x0: number; x1: number; half: number; kerb: number }; buildings: Building[]; lamps: Lamp[]; window: ShopWindow }`
  - `interface Building { id: string; side: 'n' | 's'; x0: number; x1: number; setback: number; depth: number; floors: number; floorHeight: number; roof: 'mansard' | 'gable' | 'flat' }`
  - `interface Lamp { id: string; x: number; z: number; height: number }`
  - `interface ShopWindow { building: string; x0: number; x1: number; sill: number; top: number; frame: { width: number; height: number; centerY: number; inset: number } }`
  - `interface ArtStreetPlan { layout: ArtStreetLayout; walkable: Walkable; interactables: Interactable[]; spawn: { position: [number, number, number]; yaw: number } }`
  - `buildArtStreetPlan(layout?: ArtStreetLayout): ArtStreetPlan` (인자를 생략하면 JSON 을 쓴다)

좌표: 이 장소만의 좌표계. 길은 +x 로 뻗고, 길 가운데가 z = 0, 땅 높이 y = 0.

- [ ] **Step 1: `data/artstreet-layout.json` 을 쓴다**

```json
{
  "ground": { "x0": 0, "x1": 30, "half": 3.5, "kerb": 0.9 },
  "buildings": [
    { "id": "n1", "side": "n", "x0": 0,    "x1": 13.5, "setback": 0.0, "depth": 9, "floors": 4, "floorHeight": 3.3, "roof": "mansard" },
    { "id": "n2", "side": "n", "x0": 13.5, "x1": 30,   "setback": 0.6, "depth": 9, "floors": 3, "floorHeight": 3.5, "roof": "gable" },
    { "id": "s1", "side": "s", "x0": 0,    "x1": 16,   "setback": 0.4, "depth": 9, "floors": 3, "floorHeight": 3.4, "roof": "gable" },
    { "id": "s2", "side": "s", "x0": 16,   "x1": 30,   "setback": 0.0, "depth": 9, "floors": 4, "floorHeight": 3.2, "roof": "mansard" }
  ],
  "lamps": [
    { "id": "lamp-a", "x": 8,  "z": 2.9,  "height": 4.2 },
    { "id": "lamp-b", "x": 22, "z": -2.9, "height": 4.2 }
  ],
  "window": { "building": "n2", "x0": 17.4, "x1": 20.6, "sill": 0.6, "top": 3.0,
              "frame": { "width": 1.2, "height": 0.9, "centerY": 1.6, "inset": 0.5 } }
}
```

`half` 는 길 가운데에서 건물선까지(보도 포함), `kerb` 는 그 안쪽 보도의 너비다. 건물 앞면은 북쪽이 `z = half + setback`, 남쪽이 `z = -(half + setback)`.

- [ ] **Step 2: 실패하는 테스트를 쓴다** (`src/world/artStreetPlan.test.ts`)

`districtPlan.test.ts` 가 충돌을 확인하는 도우미를 그대로 따른다. 확인할 것:

```ts
describe('예술의 거리 토막의 계획', () => {
  it('출발 자리는 [1.5, 0, 0] 이고 +x 를 본다', …);            // yaw === yawToward(1, 0)
  it('출발 자리는 어떤 충돌 상자에도 들어 있지 않다', …);
  it('길 가운데(z=0)를 x 1 → 29 로 0.25m 씩 걸으면 어디에도 부딪히지 않는다', …);
  it('토막 밖으로 나갈 수 없다: x < 0.5, x > 29.5 는 걸을 수 없는 땅이다', …);
  it('건물 앞면보다 안쪽으로 들어갈 수 없다: 건물마다 (가운데 x, 앞면에서 0.5m 안쪽) 이 충돌 상자 안', …);
  it('뒤로 물러난 건물 앞까지는 걸을 수 있다: n2 앞 (20, 3.9) 는 부딪히지 않고 n1 앞 (6, 3.9) 는 부딪힌다', …);
  it('가로등 두 개에 충돌 상자가 있다 (한 변 0.4m)', …);
  it('땅 높이는 걸을 수 있는 어디에서나 0', …);                // groundHeight
  it('같은 쪽 건물끼리 x 범위가 겹치지 않고 0–30 을 빈틈없이 덮는다', …);
  it('쇼윈도는 제 건물의 x 범위 안에 있고, 액자는 쇼윈도보다 작다', …);
  it('상호작용 지점은 없다 (시험 제작)', …);
});
```

- [ ] **Step 3: 실패를 확인한다** — `npx vitest run src/world/artStreetPlan.test.ts` → 모듈이 없어 FAIL.

- [ ] **Step 4: `buildArtStreetPlan` 을 만든다**

걸을 수 있는 땅은 사각형 `[0.5, -(half + 가장 큰 setback), 29.5, half + 가장 큰 setback]`, 건물은 건물마다 상자 하나(앞면에서 `depth` 만큼 뒤까지, 높이는 `floors * floorHeight`), 가로등은 한 변 0.4m 상자. JSON 을 `import layout from '../../data/artstreet-layout.json'` 으로 읽는다(`tsconfig` 에 `resolveJsonModule` 이 꺼져 있으면 켠다).

- [ ] **Step 5: 통과를 확인한다** — `npx vitest run src/world/artStreetPlan.test.ts` → PASS. `npx tsc --noEmit` 통과.

- [ ] **Step 6: 커밋 메시지 제안:** `feat: 예술의 거리 시험 토막의 배치 수치와 충돌·높낮이 계획을 더함`

---

### Task 2: CC0 재질 받기와 기록

**Files:**
- Create: `scripts/street-sources/wanted.json`, `scripts/street-sources/lib.mjs`, `scripts/street-sources/fetch.mjs`
- Create(스크립트가): `data/street-sources.json`, `data/raw/street/<id>/…`
- Modify: `package.json` (`"street:fetch": "node scripts/street-sources/fetch.mjs"`)
- Test: `scripts/street-sources.test.mjs`

**Interfaces:**
- Produces:
  - `data/street-sources.json`: `{ "sources": Source[] }`, `Source = { id: string; name: string; pageUrl: string; license: 'CC0'; licenseEvidenceUrl: string; verifiedAt: string /* YYYY-MM-DD */; usedIn: string[] /* wanted.json 의 쓰임새 */; files: string[] /* data/raw/street/ 기준 경로 */ }`
  - `data/raw/street/<id>/{diffuse,normal,arm}.jpg` (2k). `arm` 은 AO·거칠기·금속이 R·G·B 에 든 한 장이다. Task 3 이 이 이름으로 읽는다.
  - `lib.mjs`: `planDownloads(info, files): { url: string; to: string }[]`, `recordSource(sources: Source[], entry: Source): Source[]` (같은 id 는 바꿔 쓴다), `validateSources(sources): string[]` (문제 목록, 없으면 빈 배열), `ALLOWED_HOSTS = ['polyhaven.com']`

- [ ] **Step 0: API 이용 조건을 확인한다**

Poly Haven 공개 API 의 안내(https://github.com/Poly-Haven/Public-API 의 README 와 약관 문서)를 읽고, 이 사이트 같은 비상업적 개인 프로젝트가 스크립트로 받아도 되는지, User-Agent 요구가 무엇인지 확인한다. API 를 쓸 수 없는 조건이면 **멈추고 사용자에게 알린다**(대안: 사람이 자료 페이지에서 직접 받아 `data/raw/street/` 에 두고, 스크립트는 기록만 쓴다). 엔드포인트 모양(`/info/<id>`, `/files/<id>`)도 여기서 실제 응답으로 확인하고, 아래 단계와 다르면 실제 응답에 맞춘다.

- [ ] **Step 1: 실패하는 테스트를 쓴다** (`scripts/street-sources.test.mjs`)

```js
describe('거리 외부 자료 기록', () => {
  it('validateSources: license 가 CC0 가 아니면 문제로 잡는다', …);
  it('validateSources: pageUrl 의 호스트가 ALLOWED_HOSTS 밖이면 문제로 잡는다', …);
  it('validateSources: name·pageUrl·licenseEvidenceUrl·verifiedAt(YYYY-MM-DD)·usedIn·files 가 비면 문제로 잡는다', …);
  it('recordSource: 같은 id 를 다시 적으면 항목이 늘지 않고 바뀐다', …);
  it('planDownloads: Diffuse·nor_gl·arm 의 2k jpg 세 개를 diffuse.jpg·normal.jpg·arm.jpg 로 받는다', …);   // Step 0 에서 본 응답 조각을 고정 자료로 쓴다
  it('planDownloads: 셋 중 하나라도 없으면 던진다', …);
});
describe.skipIf(!existsSync('data/street-sources.json'))('기록과 실제 파일', () => {
  it('data/street-sources.json 은 validateSources 를 통과한다', …);
  it('wanted.json 의 모든 쓰임새가 어느 항목의 usedIn 에 있다', …);
  it('public/artstreet/tex 의 재질 이름은 모두 wanted.json 의 쓰임새다', …);   // 폴더가 있을 때만
});
```

받기 실패(Review Focus 4)는 `fetch.mjs` 의 흐름을 `run({ fetch, write, read })` 로 주입 가능하게 만들어 확인한다:

```js
it('한 자료를 받다가 실패하면 그 자료는 기록에 남지 않고 run 이 던진다', …);
it('이미 세 파일이 있는 자료는 다시 받지 않는다', …);
```

- [ ] **Step 2: 실패를 확인한다** — `npx vitest run scripts/street-sources.test.mjs` → FAIL.

- [ ] **Step 3: `wanted.json` 을 쓴다**

쓰임새 여섯 가지: `cobble`(젖은 느낌이 나는 어두운 돌바닥), `paving`(보도 판석), `plaster`(낡은 회벽), `stone`(석재 벽·문틀), `wood`(가게 앞 목재), `roof`(슬레이트 또는 아연 지붕). 모양은 `{ "cobble": "<Poly Haven 자료 id>", … }`. id 는 Poly Haven 의 텍스처 목록에서 고른다(빌더 재량). 고르는 기준: 2k 에서 반복이 눈에 덜 띄는 것, 특정 도시를 떠올리게 하는 무늬가 아닌 것.

- [ ] **Step 4: `lib.mjs` 와 `fetch.mjs` 를 만든다**

`fetch.mjs` 의 흐름: 쓰임새마다 자료 정보를 받고 → 세 파일을 임시 이름으로 받은 뒤 모두 성공하면 제 이름으로 바꾸고 → 그 뒤에야 `recordSource` 로 기록한다. `pageUrl` 은 `https://polyhaven.com/a/<id>`, `licenseEvidenceUrl` 은 `https://polyhaven.com/license`, `verifiedAt` 은 받은 날. 요청 사이에 300ms 쉰다. 429 를 받으면 우회하지 않고 멈춘다.

- [ ] **Step 5: 받는다** — `npm run street:fetch` → `data/raw/street/` 에 여섯 폴더, `data/street-sources.json` 에 여섯 항목.

- [ ] **Step 6: 통과를 확인한다** — `npx vitest run scripts/street-sources.test.mjs` → PASS.

- [ ] **Step 7: 커밋 메시지 제안:** `feat: 예술의 거리에 쓸 CC0 재질을 받고 출처를 data/street-sources.json 에 기록하는 스크립트를 더함`

---

### Task 3: Blender 로 토막을 짓고 내보내기 (빛 굽기 전)

**Files:**
- Create: `scripts/blender/artstreet_slice.py`
- Modify: `package.json` (`"assets:artstreet": "blender -b -P scripts/blender/artstreet_slice.py -- public/artstreet"`. 기존 `assets` 묶음에는 넣지 않는다. 굽는 데 오래 걸리기 때문이다)
- Test: `scripts/artstreet.test.mjs`

**Interfaces:**
- Consumes: `data/artstreet-layout.json` (Task 1), `data/raw/street/<id>/{diffuse,normal,arm}.jpg` 와 `scripts/street-sources/wanted.json` (Task 2). 기존 스크립트의 관례(`OUT = sys.argv[sys.argv.index('--') + 1]`, `read_factory_settings(use_empty=True)`, `street_kit.py` 의 `MeshB`)를 따른다.
- Produces:
  - `public/artstreet/slice.glb` — 메시 이름은 `ground`, `building_n1`, `building_n2`, `building_s1`, `building_s2`, `lamps`, `window_glass`, `frame`, `glow`(빛을 내는 면: 창, 가로등 등, 쇼윈도 안쪽), `ends`(토막 양 끝을 막는 어두운 건물 실루엣). 재질 이름은 `wanted.json` 의 쓰임새(`cobble`, `paving`, `plaster`, `stone`, `wood`, `roof`)와 `iron`, `glass`, `glow_warm`, `frame_gilt`, `canvas_blank`, `silhouette`.
  - 빛을 받는 메시(`ground`, `building_*`, `lamps`, `frame`)는 UV 가 두 벌이다: 첫째는 재질용(반복), 둘째(`TEXCOORD_1`)는 구운 빛용(0–1 안, 겹치지 않음, 장면 전체가 한 장).
  - `public/artstreet/tex/<쓰임새>_c.webp`, `_n.webp`, `_orm.webp` — 2048px. `_orm` 은 받은 `arm` 과 채널 순서가 같다.
  - 스크립트 인자 `--no-bake` (Task 4 가 굽기를 더한 뒤에도 장면만 빠르게 다시 내보낼 수 있게).

- [ ] **Step 1: 실패하는 테스트를 쓴다** (`scripts/artstreet.test.mjs`, `street-kit.test.mjs` 처럼 GLB 의 JSON 조각을 읽는다. `public/artstreet/slice.glb` 가 없으면 건너뛴다)

```js
it('정해진 메시 이름이 모두 있다', …);                          // 위 Produces 의 열 개
it('빛을 받는 메시는 TEXCOORD_1 이 있다', …);                    // ground, building_*, lamps, frame
it('빛을 내는 면과 유리, 실루엣은 TEXCOORD_1 이 없다', …);        // glow, window_glass, ends
it('삼각형은 100만 개 이하', …);                                // indices accessor 의 count 합 / 3
it('재질 이름은 정해진 것만 쓴다', …);
it('GLB 에 이미지가 들어 있지 않다', …);                         // json.images 가 없거나 비었다
it('건물 메시의 x 범위가 배치 수치와 0.05m 안에서 맞는다', …);    // POSITION accessor 의 min/max 와 layout
```

- [ ] **Step 2: 실패를 확인한다** — 파일이 없어 건너뛰어진다. `existsSync` 조건을 잠시 빼고 돌려 FAIL 하는 것을 본 뒤 되돌린다.

- [ ] **Step 3: 스크립트를 쓴다 — 장면**

배치 수치를 `json.load` 로 읽어 짓는다. 건물의 모습(빌더 재량, 아래는 고정):
- 1층은 가게 앞(목재 틀과 큰 유리, 높이는 `floorHeight` + 0.4m), 위층은 회벽에 세로로 긴 창과 석재 창틀·돌림띠, 창의 절반쯤은 덧문. 지붕은 `roof` 값대로. 처마와 굴뚝이 하늘선을 들쭉날쭉하게 만든다.
- 위층 창 가운데 3분의 1쯤은 불이 켜져 있다(`glow`, 따뜻한 색). 어느 창이 켜지는지는 시드 20261112 의 난수로 정한다.
- 쇼윈도(`window`)는 n2 의 1층에 있고 안쪽에 얕은 진열 공간(깊이 1.2m)이 있다. 뒷벽에서 `inset` 만큼 앞에 금빛 액자(`frame_gilt`)와 빈 화면(`canvas_blank`, 밝은 회백색)이 걸리고, 위에서 따뜻한 빛이 비춘다.
- 바닥: 차도는 `cobble`, 양쪽 `kerb` 너비는 `paving` 이며 3cm 높다(충돌에는 반영하지 않는다). 차도는 가운데가 가장자리보다 4cm 높고, 물이 고일 얕은 자리가 서너 곳 있다. 바닥은 x −8 … 38 까지 깔아 양 끝이 허공으로 보이지 않게 한다.
- 가로등: 주철 기둥에 유리 등갓 하나, 높이는 `height`.
- 양 끝(`ends`): x −8 과 38 에 길을 가로막는 어두운 건물 실루엣. 빛을 받지 않는 재질(`silhouette`).
- 사람·간판 글자·실재하는 상표를 넣지 않는다.

- [ ] **Step 4: 스크립트를 쓴다 — 재질과 내보내기**

`data/raw/street/` 의 세 장을 2048px WebP(품질 85)로 줄여 `tex/` 에 쓴다(`textures.py` 가 WebP 를 쓰는 방식을 따른다). 두 번째 UV 는 장면의 빛 받는 면 전체를 한 장에 펴되, 면적에 비례하게 하고 섬 사이 여백을 4k 기준 8픽셀 둔다. 바닥과 쇼윈도 둘레는 다른 곳보다 두 배 촘촘하게 준다. GLB 는 Draco 로 내보내고 이미지는 넣지 않는다(재질은 이름만).

- [ ] **Step 5: 내보낸다** — `blender -b -P scripts/blender/artstreet_slice.py -- public/artstreet --no-bake` → `slice.glb` 와 `tex/` 18장.

- [ ] **Step 6: 통과를 확인한다** — `npx vitest run scripts/artstreet.test.mjs` → PASS.

- [ ] **Step 7: Blender 에서 한 장 그려 눈으로 본다** — 스크립트에 `--preview <경로>` 를 두어 출발 자리의 눈높이(1.6m)에서 +x 를 보는 Cycles 그림(1280×720, 64샘플)을 스크래치 폴더에 쓴다. 건물이 상자처럼 보이거나 창이 비율에 맞지 않으면 여기서 고친다.

- [ ] **Step 8: 커밋 메시지 제안:** `feat: 예술의 거리 시험 토막을 Blender 스크립트로 지어 GLB 와 재질로 내보냄`

---

### Task 4: 빛 굽기, 반사용 환경, 저녁 하늘, 받을 파일 목록

**Files:**
- Modify: `scripts/blender/artstreet_slice.py`, `scripts/asset-budget.test.mjs`
- Test: `scripts/asset-budget.test.mjs`, `scripts/artstreet.test.mjs`

**Interfaces:**
- Consumes: Task 3 의 장면과 두 번째 UV.
- Produces (`public/artstreet/`):
  - `light_4k.webp`, `light_2k.webp`, `light_1k.webp` — 두 번째 UV 에 맞는 구운 빛. **담긴 값 = 면에 닿는 빛(직접 + 간접, 재질 색은 뺌) ÷ `LIGHT_RANGE`**, sRGB 로 저장. `LIGHT_RANGE = 4`.
  - `probe.hdr` — 길 가운데 (15, 1.6, 0) 에서 본 장면, 1024×512 등장방형.
  - `sky.webp` — 저녁 하늘, 4096×2048 등장방형. 외부 자료 없이 Blender 의 하늘 셰이더로 만든다.
  - `load.json`:

```json
{
  "lightRange": 4,
  "common": ["slice.glb", "probe.hdr", "sky.webp"],
  "low":    { "light": "light_1k.webp", "maps": ["c"] },
  "medium": { "light": "light_2k.webp", "maps": ["c", "n", "orm"] },
  "high":   { "light": "light_4k.webp", "maps": ["c", "n", "orm"] },
  "materials": ["cobble", "paving", "plaster", "stone", "wood", "roof"]
}
```

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`scripts/asset-budget.test.mjs` 에 `public/artstreet` 용 묶음을 더한다(폴더가 없으면 건너뛴다. 기존 `public/street` 검사는 그대로 둔다):

```js
it('예술의 거리 에셋 폴더는 40MB 이하', …);
it('보통 품질로 들어설 때 받는 양은 20MB 이하', …);   // load.json 의 common + medium.light + materials × medium.maps
it('낮음 품질로 들어설 때 받는 양은 8MB 이하', …);
it('load.json 이 가리키는 파일이 모두 있다', …);       // 세 품질 모두
it('폴더의 모든 파일은 load.json 의 어느 품질에선가 쓰인다', …);   // 안 쓰는 파일이 배포되지 않게
```

`scripts/artstreet.test.mjs` 에: `load.json 의 lightRange 는 4`, `materials 는 wanted.json 의 쓰임새와 같다`.

- [ ] **Step 2: 실패를 확인한다** — `npx vitest run scripts/asset-budget.test.mjs scripts/artstreet.test.mjs` → `load.json` 이 없어 FAIL.

- [ ] **Step 3: 빛을 배치하고 굽는다**

- 하늘: 해가 막 진 뒤의 짙푸른 하늘, 지평선 쪽에 옅은 주황빛이 남아 있다. 하늘빛만으로는 벽의 윤곽이 겨우 보이는 정도여야 하고, 장면의 주된 빛은 가로등·창·쇼윈도다.
- 가로등은 색온도 2200K 쯤, 창과 쇼윈도는 2700K 쯤. 가로등 아래 바닥이 가장 밝고, 두 가로등 사이는 어둠이 남는다.
- Cycles, Metal GPU(없으면 CPU), 256샘플에 디노이즈. 굽기 종류는 재질 색을 뺀 확산광(직접 + 간접). 4k 로 한 번 굽고 2k·1k 는 줄여 만든다. 섬 가장자리는 16픽셀 번지게 해 이음매가 보이지 않게 한다.
- 굽는 값이 `LIGHT_RANGE` 를 넘는 픽셀이 전체의 0.5% 를 넘으면 스크립트가 경고를 찍는다(가로등 바로 아래가 하얗게 잘리는지 보는 용도).
- `probe.hdr` 와 `sky.webp` 를 그린다. `sky.webp` 에는 건물이 들어가지 않는다.
- `load.json` 을 쓴다.

- [ ] **Step 4: 굽는다** — `npm run assets:artstreet`. 걸린 시간을 적어 둔다(보고에 쓴다).

- [ ] **Step 5: 통과를 확인한다** — `npx vitest run scripts/asset-budget.test.mjs scripts/artstreet.test.mjs` → PASS. 한도를 넘으면 구운 빛의 WebP 품질 → 재질 크기 순으로 줄인다. 검사의 숫자는 바꾸지 않는다.

- [ ] **Step 6: 구운 빛을 눈으로 본다** — `light_2k.webp` 를 열어 검은 섬(빛을 못 받은 면), 이음매, 얼룩(샘플 부족)이 없는지 본다.

- [ ] **Step 7: 커밋 메시지 제안:** `feat: 예술의 거리 시험 토막의 빛을 Cycles 로 굽고 반사 환경·저녁 하늘·품질별 파일 목록을 내보냄`

---

### Task 5: 화면 모듈

**Files:**
- Create: `src/world/artStreetFiles.ts`, `src/world/artStreet.ts`
- Test: `src/world/artStreetFiles.test.ts`

**Interfaces:**
- Consumes: `public/artstreet/load.json` 과 파일들(Task 3·4), `Quality`(`lighting.ts`), `Environment`(`types.ts`), `ArtStreetPlan`(Task 1). GLB 를 읽는 방식(Draco 디코더 경로 포함)은 `assets.ts` 의 `loadParts` 와 같게 한다.
- Produces:
  - `artStreetFiles.ts`:
    - `artStreetUrl(path: string): string` — `${import.meta.env.BASE_URL}artstreet/${path}`
    - `interface LoadList { lightRange: number; common: string[]; low: Tier; medium: Tier; high: Tier; materials: string[] }`, `interface Tier { light: string; maps: ('c' | 'n' | 'orm')[] }`
    - `readLoadList(fetchFn?: typeof fetch): Promise<LoadList>` — 200 이 아니거나 모양이 틀리면 이유를 담아 던진다
    - `filesFor(list: LoadList, quality: Quality, maxTextureSize: number): { scene: string; probe: string; sky: string; light: string; textures: Record<string, Partial<Record<'c' | 'n' | 'orm', string>>> }`
    - `ART_STREET_ENV: Environment` (화면 모드를 받지 않는 상수)
  - `artStreet.ts`:
    - `interface ArtStreetView { group: Group; environment: Texture; setQuality(quality: Quality): Promise<void>; dispose(): void }`
    - `loadArtStreet(renderer: WebGLRenderer, quality: Quality): Promise<ArtStreetView>` — 필요한 파일을 모두 받은 뒤에 풀린다. 하나라도 실패하면 받은 것을 치우고 던진다.

- [ ] **Step 1: 실패하는 테스트를 쓴다** (`src/world/artStreetFiles.test.ts`)

```ts
it('readLoadList: 404 면 "예술의 거리 에셋을 찾을 수 없다"를 담아 던진다', …);
it('readLoadList: lightRange·common·세 품질·materials 가운데 하나라도 없으면 던진다', …);
it('filesFor: 보통 품질은 light_2k 와 재질마다 c·n·orm 세 장', …);
it('filesFor: 낮음 품질은 light_1k 와 재질마다 c 한 장', …);
it('filesFor: 높음 품질이라도 maxTextureSize 가 4096 보다 작으면 보통 품질의 구운 빛을 고른다', …);   // 2048 → light_2k.webp
it('filesFor: 고른 파일의 합은 load.json 이 말하는 그 품질의 파일과 같다', …);                     // 용량 검사와 실제 받는 것이 어긋나지 않게
it('ART_STREET_ENV: 실외이고, 해의 세기는 0', …);                                               // indoor false, sunIntensity 0
```

`ART_STREET_ENV` 의 값(구운 빛이 주인공이므로 실시간 빛은 거의 없다):

```ts
{ indoor: false, background: 0x141b33, fog: 0x141b33, fogNear: 25, fogFar: 120,
  hemiSky: 0x5a6a9a, hemiGround: 0x2a231c, hemi: 0.06, sun: 0xffffff, sunIntensity: 0,
  sunDir: [0, 1, 0], exposure: 1.0, bloom: 0.6, spot: 0xffe2b8 }
```

- [ ] **Step 2: 실패를 확인한다** — `npx vitest run src/world/artStreetFiles.test.ts` → FAIL.

- [ ] **Step 3: `artStreetFiles.ts` 를 만든다** → 테스트 PASS.

- [ ] **Step 4: `loadArtStreet` 을 만든다**

- 재질 이름으로 `MeshStandardMaterial` 을 만든다: 쓰임새 여섯은 `tex/` 의 세 장(낮음은 색만), `iron`·`frame_gilt`·`canvas_blank` 는 색과 거칠기·금속 값만, `glass` 는 투명하고 거칠기 낮게, `glow_warm` 은 발광(빛무리가 걸리는 밝기), `silhouette` 는 `MeshBasicMaterial` 의 어두운 색.
- 빛 받는 재질에 구운 빛을 건다: `lightMap` 은 두 번째 UV(`channel = 1`), `colorSpace = SRGBColorSpace`, `lightMapIntensity = lightRange`. 세기가 Blender 의 그림(Task 3 Step 7 을 굽는 조명으로 다시 그린 것)과 눈으로 맞지 않으면 여기의 배율만 고치고 이유를 주석에 적는다.
- `probe.hdr` 를 PMREM 으로 바꿔 `environment` 로 내놓는다(반사용). 하늘은 `sky.webp` 를 입힌 큰 구(안개의 영향을 받지 않는다).
- 젖은 바닥: `cobble` 의 거칠기를 낮추고(물 고인 자리는 더 낮게) `envMapIntensity` 를 올린다. 물 고인 자리는 바닥 높이로 가른다(가장 낮은 4cm). 이 단계에서는 `probe.hdr` 반사만 쓴다. 평면 반사와의 비교는 Task 7 에서 한다.
- 그림자 지도는 쓰지 않는다(이 장면의 메시는 `castShadow`·`receiveShadow` 모두 끈다).

- [ ] **Step 5: `setQuality` 와 `dispose` 를 만든다**

`setQuality` 는 새 품질의 구운 빛과 재질을 받아 바꿔 끼운 뒤 이전 텍스처를 `dispose` 한다. 받는 동안에는 이전 것이 그대로 보인다. 낮음에서는 `cobble` 의 `envMapIntensity` 를 0 으로 한다(반사 끔). 받다가 실패하면 이전 상태를 그대로 두고 던진다.

- [ ] **Step 6: 확인한다** — `npx tsc --noEmit`, `npm test` 통과. (화면 확인은 Task 6 에서 한다.)

- [ ] **Step 7: 커밋 메시지 제안:** `feat: 예술의 거리 토막을 구운 빛과 함께 올리는 화면 모듈을 더함`

---

### Task 6: 디버그 주소로 들어가기

**Files:**
- Modify: `src/main.ts` (`world`/`worldGroup`/`interactables`/`environment` 가 있는 164–167행 부근, `showPlace` 194행 부근, 확인용 주소를 다루는 1012–1045행 부근, 디버그 상태 1070–1085행 부근)

**Interfaces:**
- Consumes: `buildArtStreetPlan`(Task 1), `loadArtStreet`, `ART_STREET_ENV`(Task 5).
- Produces:
  - 주소 `?artstreet=1` — 시작 화면 없이 토막의 출발 자리에서 걷기 시작한다. `&shot=x,y,z,yaw,pitch` 와 함께 쓸 수 있다.
  - `window.__museum.state()` 에 `place: 'district' | 'interior' | 'artstreet'` 와 `frameMs: number`(최근 120프레임의 평균 프레임 시간, 밀리초).

- [ ] **Step 1: 장소를 하나 더한다**

`let street: { plan: ArtStreetPlan; view: ArtStreetView } | null = null` 을 두고, `world()`·`worldGroup()`·`interactables()`·`environment()` 가 `street` 를 가장 먼저 본다(`environment()` 는 화면 모드와 관계없이 `ART_STREET_ENV`). `street` 가 있을 때: 박물관 지구의 그룹을 숨기고, 하늘 돔과 환경 맵을 거리의 것으로 바꾸고, 지구의 미니맵·안내 바·도슨트·상단의 박물관 이동은 숨긴다(이 단계에서는 거리용 UI 를 만들지 않는다). `changeTheme` 은 UI 색만 바꾸고 장면의 빛을 다시 걸지 않는다.

- [ ] **Step 2: 동적으로 불러온다**

`params.has('artstreet')` 일 때만 `await Promise.all([import('./world/artStreetPlan'), import('./world/artStreet')])` 로 불러온다. `main.ts` 의 맨 위 `import` 에는 이 두 모듈과 `artStreetFiles` 를 넣지 않는다(타입만 `import type` 으로).

- [ ] **Step 3: 품질 바꾸기를 잇는다**

설정에서 품질을 바꾸면 `street.view.setQuality(quality)` 를 부른다. 낮음에서는 지금 지구가 하는 것과 같이 빛무리가 꺼지는지 확인하고, 꺼지지 않으면 `street` 일 때 낮음이면 `bloom` 을 0 으로 한다.

- [ ] **Step 4: `frameMs` 와 `place` 를 디버그 상태에 더한다**

- [ ] **Step 5: 실패할 때 지구로 돌아간다**

`loadArtStreet` 가 던지면 `console.warn('예술의 거리를 열 수 없습니다:', 이유)` 한 줄을 남기고, `?artstreet` 이 없을 때와 똑같이 진행한다(시작 화면 → 박물관 지구).

확인: `public/artstreet` 를 잠시 다른 이름으로 바꾸고 `http://localhost:5199/?artstreet=1` 을 열면 박물관 지구의 시작 화면이 뜨고 콘솔에 위 한 줄이 있다. 확인한 뒤 폴더 이름을 되돌린다.

- [ ] **Step 6: 걸어 본다**

`npm run dev -- --port 5199` 뒤 `http://localhost:5199/?artstreet=1&debug=1` : 출발 자리에서 길 끝까지 걸을 수 있고, 건물·가로등에 막히고, 양 끝에서 더 나가지 못한다.

- [ ] **Step 7: 박물관 지구만 다닐 때 아무것도 받지 않는지 확인한다**

`npm run build` 뒤 `dist/` 에서 `artStreet` 모듈이 별도 청크로 나뉘었는지 본다(진입 청크에 `artstreet/` 문자열이 없어야 한다: `grep -l "artstreet/" dist/assets/*.js` 의 결과에 진입 청크가 없다). 그리고 `http://localhost:5199/` 를 열어 박물관 한 곳에 들어갔다 나오는 동안 네트워크 기록에 `/artstreet/` 요청이 없다.

- [ ] **Step 8: `npx tsc --noEmit`, `npm test`, `npm run build` 통과**

- [ ] **Step 9: 커밋 메시지 제안:** `feat: ?artstreet=1 주소로 예술의 거리 시험 토막을 열 수 있게 함`

---

### Task 7: 다듬기, 재기, 사용자에게 보이기

**Files:**
- Modify: `src/world/artStreet.ts`, `scripts/blender/artstreet_slice.py` (다듬는 만큼)
- Create(스크래치, 저장소 밖 또는 `shots/`): 스크린샷과 측정값

**Interfaces:**
- Consumes: Task 6 의 주소와 디버그 상태, `npm run shots`(`scripts/shoot.mjs`: 세 번째 인자부터 `이름=<값>`, 값이 `?` 로 시작하면 그대로 주소에 붙는다).
- Produces: 사용자에게 보일 스크린샷 묶음과 측정표. 코드 인터페이스는 바꾸지 않는다. 단, 평면 반사를 고르면 `ArtStreetView` 에 `update(camera: Camera): void` 가 더해질 수 있다.

고정 위치(값은 `x,y,z,yaw,pitch`):

| 이름 | 자리 | 값 |
|---|---|---|
| `start` | 출발 자리에서 길을 따라 | `1.5,0,0,-1.571,0` |
| `window` | 쇼윈도 앞, 길 건너편 보도에서 | `19,0,-2.6,3.142,0.05` |
| `lamp` | 길 끝에서 돌아본 모습 | `28.5,0,0.8,1.571,0` |
| `puddle` | 가로등 아래 젖은 바닥 | `10,0,-1,-0.9,-0.35` |

- [ ] **Step 1: 스크린샷을 찍는다**

```bash
npm run shots -- art-proto dark \
  "start=?debug=1&artstreet=1&shot=1.5,0,0,-1.571,0" \
  "window=?debug=1&artstreet=1&shot=19,0,-2.6,3.142,0.05" \
  "lamp=?debug=1&artstreet=1&shot=28.5,0,0.8,1.571,0" \
  "puddle=?debug=1&artstreet=1&shot=10,0,-1,-0.9,-0.35"
```

- [ ] **Step 2: 스스로 본다 — "밤거리 사진"인가**

찍은 그림을 직접 열어 아래를 하나씩 본다. 걸리는 것이 있으면 Blender 스크립트나 화면 모듈을 고쳐 다시 찍는다(두세 번 돌 것으로 본다).
- 빛: 가로등 아래가 따뜻하게 밝고 그 사이는 어둡다. 벽에 창의 빛이 번진다. 하얗게 날아간 곳이나 완전히 검은 덩어리가 없다.
- 바닥: 젖은 돌바닥에 가로등과 쇼윈도의 빛이 길게 비친다. 재질의 반복이 눈에 띄지 않는다.
- 건물: 상자가 아니라 건물로 보인다(창틀의 깊이, 돌림띠, 지붕선). 구운 빛의 이음매와 얼룩이 없다.
- 쇼윈도: 길에서 빈 액자가 또렷이 보이고, 그림이 걸리면 주인공이 될 자리로 읽힌다.
- 특정 도시로 읽히는 것이 없다.

- [ ] **Step 3: 젖은 바닥의 두 방식을 견준다**

`artStreet.ts` 에 `?wet=planar` 일 때만 차도에 평면 반사(three 의 `Reflector` 를 바닥 재질과 섞어 쓰는 방식, 보통·높음에서만)를 거는 길을 임시로 더하고, `puddle`·`start` 를 두 방식으로 찍어 나란히 둔다. 프레임 시간과 그리기 호출도 두 방식으로 잰다. 한도 안에서 더 보기 좋은 쪽을 권하되, **어느 쪽으로 할지는 사용자에게 보여 주고 정한다.** 낮음 품질 그림도 `start` 한 장 찍는다(`&quality` 를 주는 주소가 없으면 디버그 상태에서 품질을 바꾸는 함수를 `__museum` 에 더한다).

- [ ] **Step 4: 화면 모드와 무관한지 본다**

`npm run shots -- art-proto-light light "start=?debug=1&artstreet=1&shot=1.5,0,0,-1.571,0"` → Step 1 의 `start` 와 장면이 같다(UI 색만 다르다).

- [ ] **Step 5: 잰다**

보통 품질, 같은 창 크기로:

| 항목 | 재는 법 | 한도 |
|---|---|---|
| 그리기 호출 | `__museum.state().calls`, 네 자리 가운데 가장 큰 값 | ≤ 200 |
| 삼각형 | `__museum.state().triangles`, 가장 큰 값 | ≤ 1,000,000 |
| 프레임 시간 | `__museum.state().frameMs`, `start` 자리에서 5초 뒤 | 박물관 지구 출발 자리(`?debug=1&shot=0,0.15,21,0,0`, 어둡게)의 값 × 1.10 이하 |
| 들어설 때 받는 양 | 용량 테스트가 계산한 값(보통·낮음) | ≤ 20MB / ≤ 8MB |
| 폴더 전체 | `du -sh public/artstreet` | ≤ 40MB |
| 굽는 시간 | Task 4 Step 4 에서 적은 값 | (거리 전체의 작업량을 어림하는 데 쓴다) |

한도를 넘는 항목이 있으면 고쳐서 다시 잰다. 고쳐도 넘으면 숫자를 그대로 보고한다(한도를 바꾸지 않는다).

- [ ] **Step 6: 전체 확인** — `npx tsc --noEmit`, `npm test`, `npm run validate`, `npm run build` 통과.

- [ ] **Step 7: 사용자에게 보인다 — 여기서 멈추고 답을 기다린다**

스크린샷 네 장(+ 반사 비교 두 쌍, 낮음 품질 한 장)과 Step 5 의 표를 보이고, 걸어 볼 주소(`npm run dev -- --port 5199` 뒤 `http://localhost:5199/?artstreet=1`)를 알린다. 묻는 것은 세 가지다: 이 모습으로 거리 전체를 지어도 되는가, 고칠 점은 무엇인가, 젖은 바닥은 어느 방식으로 할 것인가. 사용자가 고칠 점을 말하면 고쳐서 다시 보인다. **사용자의 답 없이 8.2 로 넘어가지 않는다.**

- [ ] **Step 8: 커밋 메시지 제안:** `feat: 예술의 거리 시험 토막의 빛과 젖은 바닥을 다듬음`

---

### Task 8: 문서와 출처 표기

토막은 디버그 주소로만 열리지만, 파일은 저장소에 들어가 사이트와 함께 배포된다. 그 시점부터 "외부 자료를 쓰지 않는다"는 문장이 사실이 아니게 되므로 이 단계에서 고친다.

**Files:**
- Modify: `README.md` (17행, 77행 부근의 "거리·건물·조경 에셋", 명령 목록), `scripts/gen-credits-lib.mjs` (33행의 안내 문구와 새 항목), `CLAUDE.md`
- Regenerate: `CREDITS.md` (`npm run credits`), `/credits/` 페이지가 같은 라이브러리로 만들어지는지 확인하고 아니면 그쪽에도 같은 항목을 더한다
- Test: `scripts/gen-credits.test.mjs`

**Interfaces:**
- Consumes: `data/street-sources.json` (Task 2).
- Produces: `CREDITS.md` 와 `/credits/` 의 "거리에 쓴 공개 자료" 항목(자료 이름, 자료 페이지 링크, CC0, 확인한 날짜).

- [ ] **Step 1: 실패하는 테스트를 쓴다** (`scripts/gen-credits.test.mjs` 에 더한다)

```js
it('거리의 외부 자료가 있으면 "거리에 쓴 공개 자료" 항목에 자료마다 이름·페이지 링크·CC0·확인한 날짜가 실린다', …);
it('거리의 외부 자료가 없으면 그 항목을 쓰지 않는다', …);
it('안내 문구는 박물관 지구는 직접 만들었고 예술의 거리는 CC0 공개 자료를 함께 썼다고 말한다', …);
it('스미스소니언·국가유산청의 공식 서비스가 아니라는 문구가 그대로 있다', …);   // 이미 있는 검사가 있으면 그대로 둔다
```

- [ ] **Step 2: 실패 확인 → `gen-credits-lib.mjs` 를 고친다 → 통과 확인 → `npm run credits`**

안내 문구: "박물관 지구의 거리와 다섯 박물관의 건물, 바닥·벽의 질감, 박물관 상징 무늬, 환경음은 모두 이 저장소의 코드로 직접 만들었습니다. 예술의 거리는 직접 만든 모델에 CC0 로 공개된 재질을 함께 썼고, 쓴 자료는 아래 '거리에 쓴 공개 자료'에 적었습니다." 박물관 이름에 관한 뒷문장은 그대로 둔다. 유물의 출처 표시와 비공식 안내 문구는 건드리지 않는다.

- [ ] **Step 3: `README.md` 를 고친다**

17행과 77행 부근의 "외부 이미지·음원·건축 모델을 쓰지 않습니다"를 같은 뜻으로 고치고, 명령 목록에 `npm run street:fetch`, `npm run assets:artstreet` 을 더한다. 예술의 거리를 완성된 장소처럼 소개하지 않는다(아직 시험 제작이다). 재질 파일의 주소를 싣지 않는다.

- [ ] **Step 4: `CLAUDE.md` 에 규칙을 더한다**

"이용조건 때문에 지켜야 할 것"에 한 항목: 예술의 거리의 재질·모델·환경 맵에는 CC0 로 명시된 외부 자료만 쓰고, 받는 스크립트(`scripts/street-sources/`)가 `data/street-sources.json` 에 기록하며 이 파일을 손으로 고치지 않는다. "유물은 두 출처에서만 옵니다"와 그림에 관한 규칙은 **이 단계에서 고치지 않는다**(그림은 8.3 에서 들어온다). 프로젝트 규칙 파일이므로 **고친 문장을 사용자에게 따로 알린다.**

- [ ] **Step 5: `npm test`, `npm run validate`, `npm run build` 통과**

- [ ] **Step 6: 커밋 메시지 제안:** `docs: 예술의 거리에 CC0 공개 재질을 쓴다는 사실과 출처 기록을 README·CREDITS·CLAUDE.md 에 반영`

---

## 작업 순서

1 → 2 → 3 → 4 → 5 → 6 → 7 → 8. Task 1 과 2 는 서로 기대지 않으므로 함께 진행할 수 있다. Task 8 은 Task 2 뒤라면 언제든 할 수 있지만, 사용자가 Task 7 에서 방향을 크게 바꾸면 쓰는 재질이 달라질 수 있으므로 맨 뒤에 둔다.

## 이 계획 다음

사용자가 Task 7 에서 모습을 승인하면, 그 결과(고른 반사 방식, 잰 용량·속도·굽는 시간)를 가지고 다음 계획을 따로 쓴다.

- **8.2 거리 전체** — 통로(박물관 지구 동쪽 끝)와 장소 전환, 큰길·광장·옆 골목, 카페, 이젤과 악기 자리, 미술관과 갤러리의 외관, 지도·미니맵·안내 바, 소리. 시험 토막의 `?artstreet=1` 진입은 이때 정식 진입으로 바뀐다.
- **8.3 그림과 작은 갤러리** — 수집 스크립트(스미스소니언, 메트로폴리탄), 매니페스트·검증 확장, 그림 규칙을 `CLAUDE.md` 에 반영, 출처 표기, 그림 살펴보기. 시작하기 전에 메트로폴리탄의 이용 약관 페이지를 사람이 브라우저로 다시 확인한다(자동 요청은 막혀 있었다).
- **8.4 미술관** — 실내, 벽면 전시, 도슨트, 배경 음악.
