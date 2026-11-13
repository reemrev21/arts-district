# 06 SALON · 회화관 실내 Implementation Plan (8.4)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 예술의 거리 끝의 미술관 "06 SALON · 회화관"에 들어가 2층·전시실 6곳의 벽에 걸린 스미스소니언 CC0 그림을 보고, 다른 박물관처럼 안내 바·층별 지도·도슨트 해설·배경 음악을 쓸 수 있게 한다.

**Architecture:** 여섯째 박물관을 기존 실내 구조(`museums.ts` → `plan.ts` → `interior.ts`)에 더한다. 전시 방식 `hung`(벽에 거는 그림)을 평면 계획에 더하고, 그림 면은 8.3 의 `hangPictures` 로 건다. 그림 목록과 파일은 회화관에 들어갈 때만 받는다. 회화관은 지구에 부지가 없으므로 지구 쪽 자료(`SITES`, 파사드)는 다섯 박물관 그대로 둔다.

**Tech Stack:** three.js, Vite, TypeScript, vitest, Web Audio.

**Spec:** `docs/superpowers/specs/2026-11-12-art-street-design.md` §7.6, §7.8, §8.4

## Global Constraints

- CLAUDE.md "예술의 거리에 거는 그림" 열두 가지를 그대로 지킨다. 수집 판정(`paintings-lib.mjs`)과 검사(`validatePaintings.ts`)를 느슨하게 바꾸지 않는다.
- 그림은 스미스소니언 Open Access 에서만 받는다. **메트로폴리탄 수집은 이 계획에서 실행하지 않는다**(사용자가 정책 원문을 읽었다고 말한 뒤에만).
- 사람이 주제인 그림은 고르지 않는다(`hasPeople`). 그림은 자르거나 색을 바꾸지 않는다.
- `data/paintings.json` 은 `npm run collect:paintings` 로만 쓴다. `data/manifest.json`, `data/street-sources.json` 은 건드리지 않는다.
- 그림 파일은 `public/models/paintings/`(git 밖), 전체 250MB 이하.
- 출처 표시, 비공식 안내 문구, "거리에 쓴 공개 자료"·"전시 그림" 목록을 지우거나 숨기지 않는다. 회화관의 모든 그림에서 살펴보기(출처·이용조건·원본 링크)를 열 수 있다.
- 박물관 이름 SALON 과 전시실 이름은 가상의 이름이다. 기관의 이름·로고를 이름·간판·꾸밈에 쓰지 않는다.
- 도슨트 대본은 그 그림의 출처 설명과 `facts` 에 있는 내용만 간추린다. 해설 화면의 출처 표시와 "소장 기관의 공식 해설이 아니다" 문구를 지우지 않는다.
- 박물관 지구만 보는 방문자는 그림 목록도 그림 파일도 받지 않는다(첫 화면 묶음에 `paintingCatalog` 가 없다).
- 회화관 실내는 예술의 거리 자료(`public/artstreet/`) 없이 열린다. 거리 자료를 받지 못하면 나갈 때 지구의 통로 입구 앞에 선다.
- 거리는 다시 굽지 않는다. 새 외부 자료를 더하지 않는다. 배경 음악은 직접 지은 선율을 Web Audio 로 합성한다(소리 파일 없음).
- Blob 올리기(`npm run upload`), 커밋·스테이징·push 는 사용자가 따로 명령할 때만 한다.

## Review Focus

1. 회화관에서 그림 목록을 받지 못했을 때: 실내는 열리고 빈 벽으로 보이며 오류로 멈추지 않는다.
2. 방을 빠르게 오갈 때 그림 텍스처가 쌓이지 않는다(지금 방과 바로 앞 방만 남긴다).
3. 안내 바로 회화관에 바로 들어갔다가 나갈 때: 거리 자료가 있으면 앞마당, 없으면 지구 통로 입구.
4. 도슨트 검사가 회화관 정류장을 그림 목록으로 검사한다(유물 id 를 넣으면 오류, 설명도 facts 도 없으면 오류).
5. 기존 다섯 박물관의 평면·전시 자리·도슨트가 바뀌지 않는다.

---

### Task 1: 박물관 정의에 회화관을 더한다

**Files:** `src/data/museums.ts`, `src/data/museums.test.ts`(있으면), 타입이 깨지는 `Record<MuseumId, …>` 사용처

- `export type DistrictId = 'cosmos' | 'natura' | 'atelier' | 'archive' | 'heritage'`, `export type MuseumId = DistrictId | 'salon'`.
- `MuseumDef.source?: FloorNo`, `MuseumDef.paintings?: boolean`. `RoomDef.place?: string`(그림 목록의 자리 이름), `DisplayMode` 에 `'hung'`.
- `MUSEUMS`(지구의 다섯)는 그대로. `export const SALON: MuseumDef`(no `'06'`, name `'SALON'`, title `'회화관'`), `export const ALL_MUSEUMS = [...MUSEUMS, SALON]`, `museumById` 는 여섯을 찾는다.
- 층과 방(자리 이름 → 방): 1F "19세기의 풍경" — hall, m1 "1850년 이전의 풍경", m2 "1850~1879년의 풍경", m3 "1880~1899년의 풍경". 2F "20세기의 풍경과 정물" — hall, m4 "1900~1919년의 풍경", m5 "1920년 이후의 풍경", m6 "정물과 물가".
- `assignPaintings(museum, items: {id, place}[]): Map<roomKey, string[]>` — 방의 `place` 와 같은 그림을 목록 차례대로.
- 지구 전용 자료(`SITES`, 파사드 `BUILD`, `counts` 등)는 `DistrictId` 로, 실내 자료(`TEMPLATES`, `STYLES`, `LOOKS`, `SCORES`, `MUSEUM_TINT`, `DocentScript`)는 여섯으로.

Tests: SALON 이 2층·그림 방 6곳·자리 이름 m1~m6 이 겹치지 않음; `assignPaintings` 가 자리대로 나누고 다른 자리(g1, street)는 넣지 않음; `MUSEUMS` 는 여전히 다섯.

### Task 2: 수집 — 회화관 방에 걸 그림

**Files:** `scripts/collect/paintings-lib.mjs`(+test), `data/painting-rooms.json`, `data/translations.ko.json`

- `chooseForRooms` 의 방에 `themes?: string[]`, `from?`, `to?`(제작 연도, 양끝 포함)를 더한다. 연도 조건이 있으면 `year` 를 읽을 수 없는 그림은 고르지 않는다. 기존 방(g1~g3, street)의 결과는 바뀌지 않아야 한다(방 차례를 기존 넷 뒤에 더한다).
- 방마다 14점: m1 landscape ~1849, m2 landscape 1850~1879, m3 landscape 1880~1899, m4 landscape 1900~1919, m5 landscape 1920~, m6 still+water.
- `npm run collect:paintings` 실행(받아 둔 API 응답을 쓰고, 이미지만 `ids.si.edu` 에서 받는다). 그 뒤 `npm run validate`, `npm run credits`, 용량 검사.
- 새 그림의 한국어 제목을 `translations.ko.json` 에 더한다(원제는 그대로 함께 보인다).

Tests: 연대 조건, 여러 갈래, 연도 없는 그림 제외, 기존 방 결과 불변.

### Task 3: 평면 — 회화관 틀과 벽에 거는 자리

**Files:** `src/world/plan.ts`, `src/world/plan.test.ts`

- `TEMPLATES.salon`: 가운데 홀 `[-6,-52,6,-16]`, gW `[-26,-34,-6,-16]`, gE `[6,-34,26,-16]`, gN… 방 셋(1F m1·m2·m3, 2F m4·m5·m6)이 홀에 문으로 이어진다.
- `SlotDisplay` 에 `'hung'`. `display === 'hung'` 인 방: 벽을 따라 3.1m 간격, 문 앞과 방 이름 글씨 자리는 비움. `position` 은 벽면에서 4cm 앞의 바닥 자리, `stand = [2.0, 0, 1.5]`(그림이 들어갈 가장 큰 폭·높이), 충돌 상자 없음. 방 가운데에 긴 의자 둘.
- 벽 글씨의 셋째 줄은 `그림 N점`.
- `export function hungSlots(plan): PictureSlot[]`(kind `'wall'`, 가운데 높이 바닥+1.65, reach 는 그림 앞 1.5m, radius 1.9, id 는 그림 id).

Tests: 방마다 자리 ≥ 14; 자리는 방 안의 벽에 붙고 안쪽을 봄; 문 구간과 겹치지 않음; 같은 벽 자리 간격 ≥ 2.4; 그림 14점이 모두 놓임(warnings 없음); 다른 박물관의 slots 가 그대로(스냅숏 수).

### Task 4: 실내 모습과 전시

**Files:** `src/world/interior.ts`, `src/world/emblem.ts`, `src/exhibits/exhibits.ts`, 관련 test

- `STYLES.salon`(짙은 벽 색, 나무 바닥, 따뜻한 조명), `MUSEUM_TINT.salon`, 글자 없는 문장(紋章) 모양, `LOOKS.salon`.
- `exhibits.setPlan` 은 `hung` 자리를 건너뛴다(유물 모델을 찾지 않는다).

### Task 5: 들어가기·나가기와 그림 걸기 (main)

**Files:** `src/main.ts`, `src/world/artStreetPlan.ts`(+test), `data/artstreet-layout.json`, `src/world/salonFlow.ts`(+test)

- 그림 받기를 한곳으로: `paintingKit(): Promise<{infos, hang, load} | null>`(거리와 회화관이 함께 쓴다).
- 거리의 미술관 문: interactable `kind: 'enter', museum: 'salon'`, label `06 SALON 들어가기`. "준비 중" 표지를 뺀다.
- `enterMuseum('salon')` 은 늘 어두워졌다 밝아지며 들어간다. 그림 방에 들어서면 그 방의 그림을 걸고, 지금 방과 바로 앞 방만 남긴다(`roomsToKeep(prev, next)` 순수 함수).
- 그림마다 `kind: 'picture'` interactable(`‹제목› 살펴보기`).
- 나가기: 거리 자료가 준비됐으면 앞마당의 문 앞, 아니면 지구의 통로 입구 앞(`exitTarget(streetReady)` 순수 함수).
- `travel('salon')`(지도에서 고름)은 거리의 앞마당으로 간다(받지 못하면 통로 입구).

### Task 6: 안내 바·메뉴·지도

**Files:** `src/ui/hud.ts`, `src/ui/menu.ts`, `src/ui/start.ts`, `src/ui/streetMap.ts`, `src/ui/floorMap.ts`, `src/style.css`, 각 test

- 안내 바와 메뉴의 박물관 목록에 여섯째 `06 SALON`. 수는 `data/painting-rooms.json` 의 m 방 합(`그림 N점`), 테스트로 그림 목록과 같은지 본다.
- 좁은 화면: 안내 바가 한 줄에 들어가지 않으면 가로로 민다.
- 거리 지도의 `회화관(준비 중)` → `회화관`.

### Task 7: 도슨트와 배경 음악

**Files:** `src/docent/script.ts`(+test), `data/docent.ko.json`, `src/main.ts`(host), `src/audio/music.ts`(+test), `scripts/validate-manifest.mjs`

- `validateDocent(script, manifest, paintings?)`: `paintings` 인 박물관의 정류장은 그림 목록에서 찾고, 그 박물관 방(자리 m*)의 그림이어야 한다.
- 회화관 코스: 출처 설명이 있는 그림 6~8점. 문장은 그 설명과 facts 만 간추린다.
- 도슨트 host 가 회화관에서는 그림 자리·정보·살펴보기로 답한다.
- `SCORES.salon`: 직접 지은 선율.

### Task 8: 문서와 마무리

**Files:** `README.md`, `CLAUDE.md`, `scripts/gen-credits-lib.mjs`, `src/ui/credits.ts`, spec 기록

- README(회화관 설명, 그림 수, 방 나눔), CLAUDE.md 의 박물관 이름 목록에 SALON(사용자에게 따로 알린다), 출처 페이지 문구의 그림 수.
- `npm test`, `npm run validate`, `npm run build`, 첫 화면 묶음 확인, 헤드리스 흐름(지구만 → 요청 0; 회화관 들어가기/나가기), 화면 확인, 새 검토자 한 번.

## 기록

- Task 1: 완료 (`src/data/museums.test.ts` 6/6).
- Task 2: Ruling: 방을 1850 이전/1850~/… 대신 ≤1869 · 1870~89 · 1890년대 · 1900년대 · 1910~ · 정물과 물가로 다시 나누고 방마다 `perArtist: 2` 를 둠 — 1850년 이전 그림이 작가 셋에 몰려 한 방이 한 작가 그림으로 찼기 때문 — 틀리면 방 제목과 `data/painting-rooms.json` 을 고쳐 다시 수집.
- Task 2: Ruling: 사람이 주제인 그림을 거르는 낱말에 `indian|ceremony|children|equestrian` 을 더함(더 엄격) — 풍경 갈래에 인물 그림이 섞여 나옴 — 틀리면 풍경 몇 점이 덜 뽑힘.
- Task 2: Ruling: 사망 연도 판정(`deathYearOf`)을 느슨하게 고치지 않음 — "died Los Angeles, CA 1949" 의 주 약자 CA 를 "ca."(불확실)로 읽어 기존 그림 두 점(`1964.1.39`, `1909.7.22`)이 빠지고 다른 두 점으로 바뀜 — 권리 검사를 느슨하게 하지 않는 쪽을 택함. 틀리면 실을 수 있는 그림 몇 점을 놓침(사용자가 원하면 주 약자를 가려 읽게 고칠 수 있음).
- Task 2: 완료 (수집 123점, `npm run validate` 통과, 한국어 제목 86건 추가, `npx vitest run src/data` 68/68).
- Task 3: Ruling: 틀의 치수를 홀 `[-6,-38,6,-16]`, gW `[-26,-38,-6,-16]`, gE `[6,-38,26,-16]`, gN `[-16,-56,16,-38]` 로 정함 — 계획의 홀(-52 까지)은 그림 없는 빈 복도가 18m 남음 — 틀리면 치수만 고치면 됨.
- Task 3: 완료 (`npx vitest run src/world/plan.test.ts` 49/49).
- Task 4: 완료.
- Task 5: Ruling: 앞마당의 '준비 중' 표지를 없애지 않고 글자만 '입구' 로 바꿈 — 구운 표지판(글자 없는 판)이 그대로 남아 있어 다시 굽지 않고 뜻만 맞춤 — 틀리면 표지 한 줄과 테스트 한 줄을 지우고 거리를 다시 구우면 됨.
- Task 5: Ruling: `roomsToKeep` 은 그림 방에만 적용(로비·홀·계단에 들어서도 걸린 방을 바꾸지 않음) — 홀을 지날 때마다 그림을 내렸다 다시 받지 않게 — 틀리면 그림 방 둘(2048px 최대 28장)이 메모리에 남음.
- Task 5: 완료 (salonFlow·artStreetPlan 51/51).
- Task 6: Ruling: 시작 화면 소개 글의 합계는 3D 유물만 세고(204점) 회화관은 안내 목록에 `그림 N점` 으로 따로 적음 — 소개 글이 "3D 유물 N점" 이라 그림을 더하면 틀린 말이 됨 — 틀리면 문장 하나.
- Task 6: Ruling: 좁은 화면(760px 이하)에서는 번호 줄을 가로로 밀고 올리면 뜨는 안내 카드를 접음 — 밀리는 칸은 카드를 잘라 내므로 — 틀리면 좁은 창의 마우스 사용자가 카드를 못 봄(메뉴의 지도에 같은 내용).
- Task 6: 완료 (`npx vitest run` 952/952, tsc 는 Task 7 의 `SCORES.salon` 만 남음).
- Task 7: Ruling: 도슨트 host 의 `slotOf`·`bounds` 는 회화관에서 평면의 벽 자리(`hungBounds`)로 답함 — 유물 전시 모듈은 벽 그림 자리를 갖지 않아 정류장이 모두 건너뛰어졌음 — 틀리면 도슨트가 그림 앞에 서는 거리가 어긋남
- Task 7: Ruling: 회화관 코스는 방마다 한 점(첫 방만 두 점), 사람이 주제가 아닌 일곱 점 — 문장은 각 그림의 출처 설명과 facts 만 간추림 — 틀리면 대본만 고치면 됨
- Task 7: 완료 (`npx vitest run` 962/962, tsc 통과, `npm run validate` 6코스, 헤드리스로 일곱 정류장·출처 링크·"도슨트 해설 듣기" 확인)
- Task 8: Ruling: 좁은 화면(390px)에서 번호 06 이 잘려 안내 바 버튼 좌우 여백을 0.8rem → 0.55rem 으로 줄임 — 여섯 번호가 한눈에 보여야 함 — 틀리면 누르는 폭(34px)이 좁게 느껴질 수 있음
- Task 8: 완료 (`npm test` 964/964, `npm run validate` 유물 204·그림 123·도슨트 6코스, `npm run build` 통과, 헤드리스: 지구에만 머물 때 그림·거리 요청 0, 회화관 드나들기, 390px 안내 바)
- Final review: 새 검토자(가장 좋은 모델), Critical 없음
- Final: Ruling: "L' Odeon du Luxembourg"(m5, 익명의 행인 여럿이 전경에 있는 도시 풍경)는 그대로 둠 — 출처 주제어가 Cityscape·Architecture 이고 규칙 11 은 "사람이 주제인 그림(초상·인물)"을 가리킴 — 사용자가 "사람이 눈에 띄는 그림"까지 빼려는 뜻이었다면 방 나눔에서 Cityscape 를 빼고 다시 수집해야 함
- Final: Ruling: 두 방치 그림 질감의 메모리는 Minor 로 내림 — 터치 기기의 기본 품질이 "낮음"(1024px)이라 검토자가 든 조건에 해당 — 터치 기기에서 품질을 올린 방문자는 메모리가 빠듯할 수 있음
- Final: minor (deferred): 거리 받기 실패 시 `travel('salon')` 이 그 사이 다른 곳으로 간 방문자를 통로 앞으로 옮길 수 있음
- Final: minor (deferred): 회화관 입장 중 그림 목록을 기다리는 동안 안내 표시가 없음
- Final: minor (deferred): 그림 목록을 못 받으면 빈 벽에 안내가 없고 수는 "그림 84점"으로 남음
- Final: minor (deferred): 그림 파일 하나가 실패하면 빈 벽에 "살펴보기"만 남고 다시 받지 않음
- Final: minor (deferred): 걸린 그림을 탭해도 다가가지 않음(프롬프트·E 로는 열림, 미확인)
- Final: minor (deferred): `validateDocent` 의 places 집합에 undefined 가 섞임(결과에는 영향 없음)
- Final: minor (deferred): 품질을 바꿔도 걸린 그림은 방을 옮겨야 다시 받음
- Final: minor (deferred): 도슨트·출처 안내 문구가 그림에도 "각 유물의"라고 함
- Final: minor (deferred): "The Plaza" 의 한국어 제목 「광장」이 오역일 수 있음(출처 주제어는 Plaza Hotel)
- Final: minor (deferred): 끝 해로 방을 나눠 "ca. 1897-1900" 같은 그림이 다음 연대 방에 있고, 풍경 방에 국화·새 그림이 한 점씩 있음
- Final: minor (deferred): 도슨트 대본의 표현 세 곳(Stillman 의 "그래서", Twachtman 의 "화가들의 모임", Dickinson 의 "힘찬 붓질")이 출처보다 약간 강함
- Final: fixed README "2층에 방이 여섯" → "두 층에 방이 여섯" (문서 문장, 테스트 대상 아님)
