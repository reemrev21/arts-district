# 그림과 작은 갤러리 (8.3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 공개 명화를 규칙대로 모아 예술의 거리의 쇼윈도·이젤과 작은 갤러리 세 곳에 걸고, 유물처럼 살펴볼 수 있게 한다.

**Architecture:** 그림은 3D 유물 매니페스트와 따로 `data/paintings.json`(그림 매니페스트)에 수집 스크립트만 쓴다. 판정(권리 표시, 사후 70년)은 네트워크 없는 순수 함수(`scripts/collect/paintings-lib.mjs`)에 두고 시험한다. 거리에서는 구운 장면을 다시 굽지 않고, 구운 액자·캔버스 위에 사이트가 바탕지(매트)와 그림 면을 덧댄다. 갤러리 실내는 거리 장면에 사이트가 지은 방 셋이다.

**Tech Stack:** Node 스크립트(fetch, sharp — 개발 의존성), TypeScript, three.js 0.187, vitest.

**Spec:** `docs/superpowers/specs/2026-11-12-art-street-design.md` (6.1, 6.3, 7.4, 7.6, 7.7, 8.3, 10, 11)

## Global Constraints

- 그림 규칙 열두 가지(설계 7.6)를 그대로 지킨다. 판정을 느슨하게 바꾸지 않는다.
- 출처는 스미스소니언 Open Access 와 메트로폴리탄 Open Access 둘뿐. 공식 API 만 쓴다(`api.si.edu`, `collectionapi.metmuseum.org`), 이미지는 그 기관의 주소(`ids.si.edu`, `images.metmuseum.org`)에서만 받는다. 요청에 사용자 정보를 넣지 않는다.
- **메트로폴리탄 수집은 이 계획에서 실행하지 않는다.** 설계는 "수집을 시작할 때 사람이 브라우저로 정책 원문을 다시 확인"하라고 한다(도구는 429). 수집기와 시험은 만들되, 수집기는 `--policy-read=YYYY-MM-DD` 없이는 멈춘다. 사용자가 확인했다고 말한 뒤에만 돌린다. 그때 비공식 안내 문구에 기관 이름을 더한다.
- 사후 70년: 작가 사망 연도 ≤ 수집 연도 − 71. 작가를 모르거나 사망 연도를 못 읽으면 제작 연도(끝 해) < 1880. 연도를 못 읽으면 싣지 않는다.
- 그림은 크기 줄이기와 WebP 압축만 한다. 자르지 않는다(가로세로 비율은 원본과 1% 안).
- `data/paintings.json` 과 `data/manifest.json` 을 손으로 고치지 않는다. 유물의 출처 표시, 비공식 안내 문구, "거리에 쓴 공개 자료" 목록을 지우지 않는다. `data/street-sources.json` 은 건드리지 않는다.
- 그림 파일은 `public/models/paintings/`(git 밖, Blob 에 올림): `<id>_1k.webp`(긴 변 1024), `<id>.webp`(2048), `<id>_4k.webp`(4096 이하). 그림 전체 250MB 이하.
- 박물관 지구만 다니는 방문자는 그림 파일을 하나도 받지 않는다. 그림은 거리에 들어선 뒤 가까운 것부터 받는다.
- 갤러리 이름은 가상의 이름. 기관 이름·로고·상표는 출처 문구에만 쓴다. 거리(쇼윈도·이젤)에는 인물화를 걸지 않는다.
- Blob 올리기(`npm run upload`), 커밋·스테이징·push 는 사용자가 따로 명령할 때만 한다.
- `public/artstreet/` 는 다시 굽지 않는다(구운 파일의 체크섬이 그대로다).

## 결정 (계획을 쓰며 내린 것)

1. 그림 매니페스트는 `data/paintings.json` — 유물 매니페스트의 `floor 1~5`·`model .glb` 를 쓰는 코드가 많아 한 파일에 섞으면 모든 소비자를 고쳐야 한다. 권리 항목 다섯 가지와 검증은 같다. 틀리면: 두 파일을 합치는 작업.
2. 8.3 의 그림은 스미스소니언(SAAM)만으로 채운다(거리 9점, 갤러리 30점). 메트로폴리탄은 사용자 확인 뒤 8.4 의 미술관 그림과 함께 모은다. 틀리면: 유럽 회화가 늦게 들어온다.
3. 8.3 에서는 주제(topic)에 Portrait·Figure 가 든 그림을 모으지 않는다 — 프로젝트 규칙의 "거리에 사람의 얼굴"과 부딪히지 않고, 실존 인물의 초상 권리를 따로 따질 일이 없다. 틀리면: 초상 갤러리는 나중에 사용자와 정한다.
4. 구운 장면을 다시 굽지 않고 바탕지를 덧댄다 — 그림마다 비율이 달라 구운 액자와 맞지 않는다. 틀리면: 액자를 그림 비율에 맞춰 다시 굽는다.
5. 갤러리 방은 거리 장면 안, 건물 뒤 먼 자리(x 200 부근)에 사이트가 짓고 문에서 화면을 어둡게 했다 밝히며 옮긴다 — 실내 구조(`MuseumId`, 층·전시실)는 8.4 에서 미술관을 위해 넓힌다. 틀리면: 갤러리를 8.4 의 실내 구조로 옮긴다.

## Review Focus

1. 작가 이름 칸에 사망 연도가 없는데 제작 연도가 1880 이후인 그림이 통과하는가(통과하면 안 된다).
2. 이미지 미디어가 CC0 가 아닌데 메타데이터만 CC0 인 레코드가 통과하는가.
3. 그림 파일을 받지 못했을 때(404) 액자가 비어 보이고 살펴보기가 정보만 보이는가.
4. 좁은 화면(390px)에서 그림 살펴보기의 정보 패널과 그림이 겹치지 않는가.
5. 갤러리 방 안에서 지도·"박물관 지구로" 이동·품질 바꾸기가 깨지지 않는가.

---

### Task 1: 그림 판정과 변환 (순수 함수)

**Files:** Create `scripts/collect/paintings-lib.mjs`, `scripts/collect/paintings-lib.test.mjs`

**Interfaces — Produces:**
- `deathYearOf(text: string): number | null` — `"… 1872-died … 1945"`, `"(1760-1849)"`, `", 1850-1920"` 꼴만 읽는다. `born 1900`, `active`, `ca.` 만 있는 사망 연도 없음 → null.
- `madeYearOf(text: string): number | null` — `"1875"`, `"1870-1875"`, `"ca. 1875"` → 끝 해. `n.d.`, `19th century` → null.
- `ageProblem({ deaths: (number|null)[], made: number|null }, collectYear): string | null`
- `pickCc0Image(record): { url, width, height, idsId } | null` — 미디어 `type === 'Images'`, `usage.access === 'CC0'`, 리소스 라벨 `High-resolution JPEG`, 주소가 `https://ids.si.edu/` 로 시작.
- `sizeCm(text): { widthCm, heightCm } | null` — `"(91.7 x 71.6 cm)"` 는 높이 × 너비.
- `siPainting(record, today, collectYear): Painting | null`, `metPainting(object, today, collectYear): Painting | null`
- `themeOf(painting): 'landscape' | 'still' | 'water' | null`, `chooseForRooms(candidates, plan): Painting[]` (결정적, 한 작가 한 점 먼저)
- `Painting`: `{ id, source: 'smithsonian'|'met', title, artist, date, year, artistDeathYear?, widthCm?, heightCm?, holder, description, facts, topics, place, image, imageSmall, imageLarge, pixels: [w,h], license: 'CC0', attribution, sourceUrl, licenseEvidenceUrl, verifiedAt }`

- [ ] 실패하는 시험: 위 함수마다 통과·거절 사례(Review Focus 1·2 포함), 메트로폴리탄은 `isPublicDomain: false`, `primaryImage: ''`, `artistEndDate: '9999'`, 제작자가 둘인 경우.
- [ ] 실패 확인 → 구현 → 통과 확인.

### Task 2: 그림 매니페스트의 타입과 검증

**Files:** Create `src/data/paintings.ts`(타입, `paintingCatalog`), `src/data/validatePaintings.ts`, 시험. Modify `scripts/validate-manifest.mjs`.

**Interfaces — Produces:** `validatePaintings(items: unknown[], collectYear: number): string[]` — 권리 항목 다섯 가지, `source ∈ {smithsonian, met}`, `license === 'CC0'`, 이미지 세 경로가 `/models/paintings/` 아래 `.webp`, `pixels`, `year`, 사후 70년 규칙을 **다시** 검사, id 중복, 유물 매니페스트와 id 겹침. `npm run validate` 는 `data/paintings.json` 이 있으면 검사하고, `public/models/paintings/` 가 있으면 파일 유무도 본다.

- [ ] 실패하는 시험 → 구현 → 통과.

### Task 3: 수집기와 이미지 줄이기, 스미스소니언 수집 실행

**Files:** Create `scripts/collect/picture.mjs`(`shrink(input, outBase): Promise<[w,h]>`, sharp, 자르지 않음), `scripts/collect/paintings-si.mjs`, `scripts/collect/paintings-met.mjs`(게이트), `data/painting-rooms.json`(자리 수: street 9, g1·g2·g3 각 10, 주제). Modify `package.json`(`collect:paintings`, sharp devDependency), README 명령.

- [ ] `picture` 시험(비율 보존, 세 크기) → 구현.
- [ ] 스미스소니언 수집: `unit_code:SAAM`, 회화, 이미지. 응답은 `data/raw/paintings/` 에 둔다. `--refresh` 지원. 스미스소니언 그림만 갈아 쓴다.
- [ ] 실행 → `data/paintings.json` 39점, `npm run validate` 통과, 용량 확인.
- [ ] 메트로폴리탄 수집기: `--policy-read` 없으면 exit 1(시험), 변환은 Task 1 의 `metPainting`.

### Task 4: 출처 표기와 번역

**Files:** Modify `scripts/gen-credits-lib.mjs`, `scripts/gen-credits.mjs`, `src/ui/credits.ts`, `src/credits-page.ts`, `data/translations.ko.json`(그림 제목), 시험. `npm run credits`.

- [ ] 시험: 그림마다 `CREDITS.md` 에 한 줄(작가·출처표시·라이선스·원본·확인일), `/credits/` 에 "전시 그림 N점" 구역. 유물 줄 수와 비공식 문구는 그대로.

### Task 5: 올리기 스크립트

**Files:** Modify `scripts/upload-models.mjs` → 올릴 파일 목록을 순수 함수 `uploadList(manifest, paintings)`(`scripts/upload-list.mjs`)로 빼고 시험. 그림은 `image/webp`. 실행하지 않는다.

### Task 6: 그림 살펴보기

**Files:** Create `src/inspect/pictureView.ts`(순수: `clampPan`, `zoomAt`), 시험. Modify `src/inspect/inspect.ts`(`openPicture(info, texture|null)`), `src/ui/infoPanel.ts`(작가·연도·크기 줄, 출처 이름 `met`), 스타일.

- [ ] 돌리지 않는다. 끌어서 옮기고 휠·두 손가락으로 확대(최대: 화면 1px = 그림 1px 의 2배). 살펴보기를 열 때 `_4k` 를 받는다. 못 받으면 정보만.

### Task 7: 거리의 그림 자리

**Files:** Modify `src/world/artStreetPlan.ts`(`pictureSlots`: 쇼윈도 3, 이젤 6 — 자리, 방향, 바탕지 크기), 시험. Create `src/world/artStreetPictures.ts`(바탕지·그림 면, 가까운 것부터 받기), `src/world/pictureFit.ts`(순수 `fitInside`). Modify `src/world/artStreet.ts`, `src/main.ts`(상호작용 "그림 살펴보기").

### Task 8: 갤러리 세 곳

**Files:** Create `src/world/galleryPlan.ts`(방, 벽 자리 10, 충돌, 문), 시험, `src/world/galleryRoom.ts`(방 짓기). Modify `data/artstreet-layout.json`(`galleries`, 표지 글자), `src/world/artStreetPlan.ts`, `src/main.ts`, `src/ui/streetMap.ts`, `src/ui/hud.ts`.

- [ ] 문 앞 상호작용 "들어가기" → 방 안, 방의 문 "나가기" → 문 앞. 장소 이름에 갤러리 이름.
- [ ] 표지 글자: 갤러리 셋의 이름(가상), 미술관은 "준비 중" 그대로.

### Task 9: 문서와 규칙, 한도 시험

**Files:** Modify `README.md`, `CLAUDE.md`(그림 규칙 열두 가지, "그림은 아직 걸지 않으며" 문장 — 사용자에게 따로 알림), `scripts/asset-budget.test.mjs`(그림 250MB, 매니페스트와 파일 수 일치), `scripts/gen-credits-lib.mjs` 안내 문구.

- [ ] `npx tsc --noEmit`, `npm test`, `npm run validate`, `npm run build`. 첫 화면 덩어리에 그림 모듈·`paintings.json` 이 없다. 박물관 지구에서 그림 요청 0건(헤드리스).
- [ ] 고정 위치 스크린샷. 마지막에 새 검토자 한 번.

## 기록

실행 2026-11-13. 커밋·스테이징·push·Blob 올리기는 하지 않았다(사용자의 명령을 기다린다).

검증: `npx tsc --noEmit` 통과, `npm test` 65파일 893건 통과, `npm run validate` 유물 204건·그림 39점 통과, `npm run build` 통과. 첫 화면 덩어리(`main`, `theme`)에 `paintings.json`·그림 모듈·갤러리 모듈 없음(`paintingCatalog`, `galleryRoom`, `galleryPlan`, `artStreetPictures` 는 따로 나뉜 덩어리). 헤드리스: 박물관 지구에 머물면 그림·거리 요청 0건, 거리에 들어서면 1024px 그림 9장만, 갤러리에 들어가면 그 방의 10장만 요청.

Ruling:
1. 검증기는 항목마다 `verifiedAt` 의 해를 수집한 해로 쓴다 — 검증이 돌아가는 날짜에 따라 결과가 달라지지 않게 — 틀리면: 해가 바뀐 뒤에도 옛 기준으로 통과(기준은 해마다 느슨해지는 쪽이라 안전).
2. 사망 연도를 읽었으면 제작 연도(`year`)는 없어도 된다 — 설계 규칙 2 가 그렇게 읽힌다 — 틀리면: 연도 없는 그림 몇 점이 빠져야 함.
3. 이미지 내려받기는 `ids.si.edu` 와, 그곳이 넘겨 주는 스미스소니언 Open Access 공식 저장소(`smithsonian-open-access.s3-us-west-2.amazonaws.com`) 한 곳만 허용 — 넘겨 주는 주소를 막으면 한 장도 받지 못한다 — 틀리면: 허용 목록에서 빼고 다시 받음.
4. 메트로폴리탄 수집 스크립트는 쓰지 않고 8.4 로 미룸 — 정책 원문을 사용자가 읽기 전에는 실행할 수 없다 — 틀리면: 8.4 가 그만큼 길어짐.
5. 고르는 기준에 `fitsWall`(너무 길쭉한 그림 제외) 더함 — 벽 자리에 맞지 않는 그림이 걸리지 않게 — 틀리면: 좋은 그림 몇 점을 놓침.
6. 39점만 실음(66MB). 설계의 120~150점은 지금 파일 크기로 250MB 를 넘는다 — 8.4 에서 4k 파일의 품질을 낮추거나 수를 조정 — 틀리면: 갤러리가 설계보다 성김.
7. `fitZoom` 의 여백은 축마다 합계로 센다(시험 값 0.4→0.45 로 바로잡음) — 계획의 식이 그렇게 쓰여 있다 — 틀리면: 살펴보기 첫 크기가 조금 다름.
8. `openPicture(info, texture, large?)` 에 인자 하나 더함 — 걸린 질감을 먼저 보이고 큰 파일로 바꾸려고 — 틀리면: 없음.
9. 그림 제목 번역이 빠짐없는지 보는 엄한 시험은 두지 않음 — 다시 수집하면 목록이 바뀐다 — 틀리면: 번역 없는 제목은 원문만 보임.
10. `pictureView` 는 `inspect.ts` 와 함께 첫 덩어리에 있다(작은 코드, 그림 자료는 아님) — 틀리면: 첫 화면이 몇 KB 큼.
11. 거리의 자리는 늘 1024px 파일, 갤러리 벽은 2048px(낮음 품질이면 1024px), 살펴보기는 4096px(낮음 품질이거나 기기가 못 받으면 2048px) — 들어설 때 받는 양을 줄이려고 — 틀리면: 가까이서 흐려 보임.
12. 이젤의 바탕지는 0.95m 까지 넓힐 수 있고 액자는 구운 크기 그대로 — 구운 모양을 바꾸지 않으려고 — 틀리면: 이젤 그림이 조금 작음.
13. 거리 자리 배정은 비율 차이의 합이 가장 작은 짝짓기 — 틀리면: 여백이 조금 늘어남.
14. 거리의 그림 면은 0.86 으로 어둡게 곱한다(해 질 녘 빛에 맞춤. 파일은 그대로) — 화면에서만의 밝기라 규칙 4 의 "색 보정"이 아니라고 봄 — 틀리면: 곱을 1 로 되돌리면 됨. 갤러리 벽과 살펴보기는 곱하지 않는다.
15. `artStreetPictures.ts` 와 그 시험을 같이 씀(먼저 실패를 보지 못한 시험이 있음) — 틀리면: 그 시험의 값어치가 낮음.
16. 그림 목록 덩어리를 받지 못하면 거리는 열고 구운 색면 습작을 그대로 둔다 — 그림 때문에 거리가 막히지 않게 — 틀리면: 없음.
17. 갤러리 문의 자리는 구운 장면에서 읽어 `layout.galleries` 에 적음.
18. 갤러리 이름 "들녘 화랑·식탁 화랑·물결 화랑"은 실행하며 지은 가상의 이름 — 계획이 "가상의 이름"만 정했다 — 틀리면: 이름 세 개와 문서 문구를 바꿈.
19. 표지 `text` 의 타입을 `string` 으로 넓히고 표지 시험이 세 이름을 허용하게 고침.
20. 방은 `view.group` 이 아니라 `scene` 에 두고, 방의 그림은 들어갈 때 받고 나올 때 버림.
21. 방마다 "앉기"가 되는 긴 의자를 둠(계획에 없음) — 틀리면: 지우면 됨.
22. 벽의 그림은 그림에 꼭 맞는 액자를 두른다(`slot.kind === 'wall'` 로 가름).
23. 방의 그림은 목록 순서대로 건다.
24. 거리 지도에는 갤러리를 글자 대신 금빛 점(`<title>` 에 이름)으로 표시 — 작은 지도에 글자가 들어가지 않는다.
25. 갤러리 안에서는 지도의 내 위치를 그 갤러리 문 앞에 두고 작은 지도는 숨김.
26. 카페 의자 시험이 갤러리의 긴 의자를 세지 않게 고침.
27. 그림 한국어 제목은 `data/translations.ko.json` 에 있어 첫 덩어리에 39줄이 들어감(그림 목록·파일 주소는 아님).
28. 출처 목록의 그림 안내에 "갤러리 이름은 지은 이름"이라는 문장을 더함(설계 규칙 8).
29. 비공식 안내 문구는 고치지 않음 — 그림의 기관(스미스소니언)이 이미 들어 있다. 메트로폴리탄은 그 그림을 실을 때 더함.

Final review: 새 검토자 한 번(Critical 0, Important 2, Minor 10). 고친 뒤 `npm test` 908건 통과.
- Final: fixed 확실하지 않은 사망 연도("died ca./after/before", "1935/36", "1935?")를 확정 연도로 읽던 것 — `deathYearOf` '확실하지 않은 사망 연도는 읽지 않는다' RED→GREEN.
- Final: fixed 검증기가 미래·없는 날짜의 `verifiedAt` 을 받아 사후 70년 검사를 넘길 수 있던 것 — '확인일이 검사하는 날보다 늦으면 오류다', '달력에 없는 확인일은 오류다' RED→GREEN. (하루의 여유: 수집기와 검사하는 곳의 시간대 차이)
- Final: fixed `sourceUrl` 이 출처의 사이트(si.edu, metmuseum.org)인지 검사 — '원본 URL 이 그 출처의 사이트가 아니면 오류다' RED→GREEN.
- Final: fixed 그림을 거는 중의 예외가 거리를 막던 것(Ruling 16 과 어긋남), `transit` 이 예외 뒤 `busy` 로 남던 것, 갤러리 안에서 "예술의 거리" 버튼이 반응하지 않던 것 — 단위 시험 없이 `main.ts` 를 고치고 헤드리스 흐름으로 확인(갤러리 안에서 버튼 → 문 앞, `busy: false`).
- Final: Ruling: 0.86 곱(Ruling 14)은 화면 표시라 규칙 4 위반이 아니라는 검토 의견을 따르되, README 에 "정확한 색은 살펴보기 화면"이라고 적음 — 틀리면: 곱을 1 로.
- Final: Ruling: 실제 지명이 제목인 풍경화는 "특정 실제 장소를 옮긴 모양"(거리의 조형에 대한 규칙)에 해당하지 않는다고 봄 — 사용자에게 알림.

minor (deferred): 넘겨받기는 마지막 주소만 확인한다(중간 단계는 보지 않음).
minor (deferred): 큰 그림을 받는 중에 실패 문구가 먼저 보일 수 있다.
minor (deferred): "식탁 화랑"의 표지가 문에서 6.7m 떨어진 기둥에 있다(구운 판의 자리. 다시 구울 때 옮김).
minor (deferred): `validatePaintings` 의 오래된 오류 시험이 `length > 0` 만 본다.
minor (deferred): 갤러리 안에서 품질을 바꿔도 방의 그림은 다시 걸지 않는다(나갔다 들어오면 바뀜).
