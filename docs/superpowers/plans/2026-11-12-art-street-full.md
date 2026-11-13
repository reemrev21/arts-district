# 예술의 거리 전체(8.2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 시험 토막 30m 를 박물관 지구에서 걸어 들어가는 예술의 거리 전체(통로, 큰길 130m, 광장, 음악 골목, 카페, 이젤, 갤러리·미술관 외관, 지도·안내 바, 소리)로 넓히고, 사용자가 청한 대로 더 낭만적인 저녁 거리로 만든다.

**Architecture:** 배치 수치는 지금처럼 `data/artstreet-layout.json` 한 곳에 두고 TypeScript 의 걷는 계획과 Blender 스크립트가 같이 읽는다. Blender 스크립트는 "곧은 길 하나"에서 "길 여러 개 + 광장"으로 일반화하고, 구운 빛을 구역(zone)마다 한 장씩 네 장으로 나눈다. 박물관 지구 쪽 입구는 지구의 방식(코드 + `public/street/` 재질, 실시간 빛)으로 짓고, 통로 한가운데의 면에 건너편을 `portal.ts` 로 미리 비춘 뒤 그 면을 지날 때 장소를 바꾼다.

**Tech Stack:** three.js 0.187, Vite 8, TypeScript strict, vitest, Blender 5.2 헤드리스(Cycles), numpy, Web Audio. 새 npm 실행 의존성 없음.

**Spec:** `docs/superpowers/specs/2026-11-12-art-street-design.md` (8.2 = 7.1~7.5). 8.1 의 계획과 결과: `docs/superpowers/plans/2026-11-12-art-street-prototype.md`.

## Global Constraints

- 커밋·스테이징·push 는 하지 않는다. 이 계획에는 커밋 단계가 없고, 끝에서 커밋 메시지를 제안만 한다. (사용자 규칙)
- 외부 자료는 지금 쓰는 Poly Haven CC0 재질 여섯 가지뿐이다. 이 계획은 새 외부 자료를 더하지 않는다. 새 모양은 모두 Blender 스크립트가 직접 만든다. 더해야 할 일이 생기면 멈추고 사용자와 이용조건을 확인한다.
- `data/street-sources.json` 은 손으로 고치지 않는다. `data/manifest.json`, 유물 출처 표시, 비공식 안내 문구, "거리에 쓴 공개 자료" 목록을 건드리지 않는다.
- 거리에 사람·동물·탈것(자전거는 소품으로 허용, spec 7.2), 사람의 얼굴, 실제 상표·가게 이름·간판 글자, 기관의 이름·로고, 알아볼 수 있는 실제 도시·명소·영화 장면을 넣지 않는다. 글자는 "예술의 거리", "준비 중", "06 SALON · 회화관" 세 가지뿐이다.
- 그림은 걸지 않는다. 쇼윈도와 이젤의 액자·캔버스는 비어 있다.
- 박물관 지구 쪽 입구는 `public/street/` 의 지금 있는 재질만 쓴다. `public/street/` 에 파일을 더하지 않는다(≤ 25MB).
- `public/artstreet/` ≤ 40MB. 들어설 때 받는 양: 보통 ≤ 20MB, 낮음 ≤ 8MB. 보통 품질에서 그리기 호출 ≤ 200, 삼각형 ≤ 100만. 프레임 시간은 박물관 지구보다 10% 넘게 길지 않다.
- 박물관 지구만 다니는 방문자는 `public/artstreet/` 에서 아무것도 받지 않는다. 받기는 입구에 30m 안으로 다가가거나 안내 바에서 "예술의 거리"를 눌렀을 때 시작한다.
- 좌표: +x 동, +z 남, y 위. 거리는 자기 좌표계를 쓰고, 지구 좌표 = 거리 좌표 + (104, 0, 34.5).
- 8.1 에서 사용자가 좋다고 한 첫 30m(건물 n1·n2·s1·s2 의 색, 덧문, 발코니, 유럽풍 가로등, 줄조명)의 모습을 바꾸지 않는다. 초록 차양은 쓰지 않는다.
- 모든 설명·주석·화면 문구는 한국어.

### "더 낭만적으로"의 뜻 **[이 계획을 쓴 쪽의 해석. 사용자의 말은 "거리를 좀 더 낭만적이게"뿐이다]**

1. 광장 가운데 작은 돌 분수. 물은 고요하고 둘레 바닥이 젖어 등불이 비친다.
2. 하늘을 해 진 직후의 보랏빛에서 지평선의 장밋빛으로 물들인다(`SKY` 색만 바꾼다. 거리가 어두워지면 안 된다. 구운 빛의 평균 밝기는 8.1 의 ±10% 안).
3. 줄조명을 큰길 전체와 광장 둘레에 걸고, 광장의 나무 세 그루에 꼬마전구를 감는다.
4. 골목에는 벽에서 벽으로 건 낮은 등 아치 세 곳과 벽등. 큰길보다 어둡고 따뜻하다.
5. 창가 꽃 상자와 덩굴을 늘리고, 광장에 꽃 수레 하나.
6. 카페 테라스 탁자마다 촛불, 위층 창 몇 곳의 창턱에도 촛불.
7. 골목에서 흘러나오는 느린 3박자 선율(Web Audio 로 직접 합성).

## 계획을 쓴 뒤에 바뀐 것(실행하면서 내린 결정)

이 계획은 저녁 거리일 때 썼다. 그 뒤 사용자의 두 브리프("Visual Direction Refinement", "Botanical Realism Improvement")로 첫 30m 가 바뀌었고 커밋 `38da17a` 에 들어 있다. 아래가 위의 문장보다 앞선다.

- **결정 1 — 때는 저녁이 아니라 해 질 녘(골든아워)이다.** "더 낭만적으로"의 2번(보랏빛 하늘)은 하지 않는다. 밝기의 기준은 `38da17a` 의 구운 빛이다. 틀리면: 하늘 색 값을 다시 고르고 굽는다.
- **결정 2 — 액자·이젤·입간판은 비어 있지 않고, 스크립트가 그린 색면 습작이 들어 있다.** 실제 그림은 여전히 걸지 않는다(CLAUDE.md). 간판은 글자 없는 문양이다. 틀리면: 재질 하나를 빈 캔버스 색으로 돌린다.
- **결정 3 — 식물은 종별 생성기(제라늄·아이비·올리브·라벤더·로즈메리·등나무)로 심는다.** 새 구간에는 `grow(seed, …)` 로 자리마다 다르게 심고, 용량 때문에 첫 30m 밖은 `detail` 을 낮춘다. 틀리면: 구간별 detail 값을 고친다.
- **결정 4 — 지금 배경으로 지어 둔 서쪽 난간·아랫마을과 동쪽 작은 광장은 이 계획의 통로와 큰길 A 30~60 으로 바뀐다.** 광장의 조형물과 큰 나무는 새 광장(x 60~82)으로 옮긴다. 틀리면: 서쪽 전망을 잃는다(사용자가 따로 좋다고 한 적은 없다).
- **결정 5 — 커밋은 사용자가 그때그때 시킬 때만 한다.** 과제가 끝날 때마다 커밋 메시지를 제안만 한다.
- **결정 6 (Task 2) — 계획의 테스트 값 `n2 → a: [13.5, -4.1], b: [30, -4.1]` 은 잘못 적힌 것이다.** n2 는 s 7.5~13.5, setback 0.5 이므로 `a: [7.5, -4], b: [13.5, -4]` 로 본다. 첫 30m 의 갤러리도 n2 가 아니라 쇼윈도가 있는 n3 이다. 틀리면: 값 두 줄.
- **결정 7 (Task 2) — 광장과 앞마당의 건물은 `street: 'square' | 'forecourt'` 와 `edge: 'n'|'e'|'s'|'w'` 로 적고, `s0, s1` 은 그 변을 따라 잰 거리 좌표다.** 계획의 `Building` 에는 광장 건물의 방향을 적을 자리가 없었다. 미술관은 앞마당의 남쪽 변이다. 틀리면: `frontOf` 의 한 갈래.
- **결정 8 (Task 2) — 큰길 B 와 골목의 첫 7m 는 광장을 보는 건물의 옆벽이 막는다.** 광장 쪽에 앞면을 주는 편이 넓은 곳에서 더 잘 보이기 때문이다. 틀리면: 길 들머리 7m 가 밋밋하다 → 옆벽에 덩굴·창을 더한다.
- **결정 9 (Task 2) — 이젤은 여섯이다(8.1 의 x 19.2 하나 + 계획의 다섯).** 조형물은 따로 세우지 않고 분수의 가운데 장식으로 옮기며, 큰 나무 둘은 광장 서쪽으로 옮긴다. 골목 끝 악기 자리(±1.2m)와 앉는 의자(반경 1.6m)는 계획에 없던 수치다. `standAt` 은 없는 함수라 테스트는 기존의 `blocked` 를 쓴다.
- **결정 10 (Task 3) — `Facade(a, b, out)` 로 바꾸지 않고 `Facade(z, out)` 을 그대로 두며, 건물은 길의 좌표계(u = 길을 따라, zl = 가로)에서 지은 뒤 변환 `XF` 로 사이트 좌표에 놓는다.** `fbox` 가 축에 나란한 상자를 만들기 때문에 앞면만 비스듬히 잡을 수 없다. 틀리면: 남북 길 건물의 재질 무늬 방향이 어긋난다 → 변환에서 UV 를 따로 돌린다.
- **결정 11 (Task 3) — 바닥 범위 테스트의 x 는 −12~83 이다.** 계획의 85 는 미술관 건물의 폭이고, 걷는 바닥(앞마당)은 83 까지다.
- **결정 12 (Task 3) — 색은 짓는 쪽의 이름을 `poly()` 에서 (재질, 꼭짓점 색)으로 바꾸는 표로 옮긴다.** 금칠·청동은 재질 `iron` + 꼭짓점 색이고, 주철도 제 어두운 색을 꼭짓점 색으로 가진다(Task 4 에서 iron 재질 색은 흰색, `vertexColors` 켬). 칠마다 달랐던 거칠기(0.3~0.95)는 `flat` 하나의 값으로 합쳐진다. 틀리면: 대리석·칠한 나무의 윤기가 덜하다 → 꼭짓점 색의 알파에 거칠기를 싣는다.
- **결정 13 (Task 3) — 가로등 13개는 이 과제에서 모두 세운다.** 구역마다 `lit_<zone>` 메시가 비지 않아야 하기 때문이다. 나머지 건물·소품은 a1 것만 짓는다(`READY`), 다른 구역은 Task 5.
- **결정 14 (Task 3) — 8.1 의 배경(서쪽 난간, 아랫마을, 동쪽 작은 광장과 조형물)은 뺐다.** `ends` 메시는 지금 골목 끝을 막는 면 하나뿐이고 Task 5 에서 채운다.
- **결정 15 (Task 3) — 꾸밈용 난수(`rng2`)는 화분·이젤·입간판마다 따로 씨를 준다.** 목록이 늘어도 먼저 있던 것이 바뀌지 않게 하려는 것이다. 그래서 화분 크기와 습작 색 배치가 8.1 과 조금 다를 수 있다. 틀리면: 8.1 과 똑같지 않다(건물의 색·덧문·발코니·가로등·줄조명은 같다).
- **결정 16 (Task 3) — 첫 굽기는 네 구역을 모두 굽는다(빛 그림 12장).** `--only <zone>` 은 그 뒤에 한 구역만 다시 구울 때 쓴다. 통로(x −12~0)의 바닥은 a1 에 넣었다.

- **결정 17 (Task 4) — `flat` 재질은 한 가지로 두고 양면(DoubleSide)에 잎 뒷면 셰이더를 쓴다.** 잎·꽃·칠한 면이 한 재질을 나눠 쓰기 때문이다. 틀리면: 칠한 면의 뒷면이 잎처럼 밝게 보인다 → 꼭짓점 색의 알파로 잎을 가리거나 Task 5 의 다시 굽기에서 `leaf` 재질을 따로 둔다.
- **결정 18 (Task 6) — 철문의 충돌을 여닫는 계산 `setGateBox(gate, open)` 을 `passagePlan.ts` 에 두고 테스트한다. 문이 열려도 지구에서는 x 98.35 쯤까지만 걷는다(막는 상자가 x 98.75 에서 시작).** 계획의 "x > 98 은 막는다"를 그대로 하면 몸 반지름(0.4m) 때문에 면(x 98)을 넘지 못해 `crossing` 이 일어나지 않는다. 틀리면: 장소가 바뀌기 전에 벽에 닿는 느낌 → 상자를 더 뒤로 민다.
- **결정 19 (Task 6) — 철문은 높이 2.3m 의 두 짝이고 그 위 부채꼴 살은 붙박이다. 글자는 짙은 판 위의 금빛 글자로 한다. 문은 뷰 안에서 0.9초에 걸쳐 돈다(충돌은 바로 바뀐다).** 아치 끝까지 닿는 문짝은 열면 둥근 천장을 뚫고, 벽 위의 밝은 글자는 낮에 읽히지 않았다. 틀리면: 모양만 다시 고치면 된다.
- **결정 20 (Task 5) — 통로(굴)는 x −12~0 이고, 문루는 해를 가리지 않는다(굽기에서 빛을 막지 않게 하고 그늘 면을 따로 둔다). 문의 면은 a1 과 함께 굽는다.** 문루가 해를 막으면 사용자가 좋다고 한 첫 30m 가 어두워진다. 틀리면: 해의 방향과 굴 위 그림자가 엄밀하게 맞지 않는다.
- **결정 21 (Task 5) — 골목 끝은 `ends` 가림면이 아니라 실제 벽과 닫힌 문이고, `ends` 는 굴의 서쪽 면에만 쓴다. 미술관 문머리는 평평하다.** 가림면은 가까이에서 검은 판으로 보였다. 틀리면: 모양만 다시 고친다.
- **결정 22 (Task 5) — 배치 파일에 `extras`(자전거·광고 기둥·꽃수레)와 `portico`, 큰길 B 의 줄조명을 더했다. 표지의 바탕판에는 글자가 없고, 글자는 사이트가 쓴다(결정 34).** 틀리면: 배치 값만 고친다.
- **결정 23 (Task 5) — 건물마다 난수의 씨를 따로 주고 짓고 난 뒤 되돌린다. 골목 1층 창과 카페는 늘 불이 켜져 있다. 창 없는 옆벽(`blind_walls`), 그늘 나무(`shade_tree`), 미술관의 매단 등, 골목 바닥 띠를 더했다.** 모두 스크립트가 만든 모양이다. 틀리면: 건물 하나를 고쳐도 다른 건물이 바뀌지 않는 성질만 잃는다.
- **결정 24 (Task 7) — 통로 너머의 모습은 `createPortal(false)` 대신 통로 전용의 떠 있는 창으로 보인다(창의 자리는 98.3 / −6.14). 철문은 서쪽으로 열린다.** 박물관용 포털은 문틀과 바닥을 같이 그려 통로에 맞지 않았다. 틀리면: 통로 창만 다시 만든다.
- **결정 25 (Task 7) — `nearPassage` 는 들어설 때 한 번만 받기를 시작한다(가장자리에서만). "예술의 거리" 단추는 `ol` 뒤의 `button` 이고, 곳 이름의 아랫줄은 "해 질 녘의 거리"다. `?artstreet=1` 은 `arrival` 에 선다. 낮음 품질로 바꿀 때는 200ms 의 이동 화면을 거친다. 디버그용 `walkTo` 를 더했다.** 틀리면: 문구와 단추 자리만 고친다.
- **결정 26 (Task 8) — 거리 지도 모듈은 문(gate)과 함께 받는다. 지구 지도의 "예술의 거리 →" 는 `MapData.artStreet` 네모가 누르는 자리다. 메뉴에는 `setStreetMap` 으로 거리 지도를 바꿔 끼운다. 걷는 바닥 검사의 x 한계는 83 이다(앞마당 끝).** 틀리면: 지도만 고친다.
- **결정 27 (Task 8) — 거리에서도 지도를 눌러 옮겨 갈 수 있다(`travelTo` 의 막는 조건을 바꿨다).** 거리 지도의 "눌러 바로 이동"이 지구와 같게 움직여야 해서다. 틀리면: 거리에서 벽 안으로 옮겨질 수 있다 → `standAt` 이 걷는 바닥으로 당겨 준다.
- **결정 28 (Task 9) — 골목 음악의 거리·방향 계산은 `src/audio/alley.ts` 에 따로 두고, 음악은 줄이는 버스(duck)를 거치지 않고 master 로 간다. 거리의 바탕 소리는 `evening` 버스다. 2m 안에서는 소리가 가운데로 모인다. 세기는 바뀔 때만 다시 건다.** 틀리면: 해설을 들을 때 골목 음악이 줄지 않는다(거리에는 해설이 없다).
- **결정 29 (예산) — 낮음 품질은 1k 색 그림(`tex/{material}_{map}_1k.webp`)과 절반 크기 반사 그림(`probe_1k.hdr`)을 받는다. `load.json` 의 단계에 `tex`·`probe` 를 둘 수 있게 했다. 한도 8MB 는 그대로다.** 거리가 커져 낮음 품질의 받는 양이 11.99MB 였다. 1k 그림은 기록된 CC0 재질 여섯을 줄인 것이고 새 자료가 아니다. 틀리면: 보통↔낮음을 오갈 때 색 그림을 다시 받는다(파일 이름이 다르다).
- **결정 30 (예산) — 굽는 스크립트에 `--lists` 를 더했다(GLB 와 구운 빛은 두고 재질 그림·반사 그림·`load.json` 만 다시 쓴다). `street-sources.test.mjs` 의 이름 검사는 `_c_1k` 꼬리를 읽게만 고쳤고, 이름이 `wanted.json` 의 쓰임새여야 한다는 조건은 그대로다.** 틀리면: 없음(검사는 약해지지 않았다).
- **결정 31 (Task 5) — 빛 그림에서 가는 섬은 6픽셀(4k)까지 늘리고(`THIN`), 범위를 넘는 빛은 빛깔을 지킨 채 밝기만 누른다.** 연석 옆면(3cm)이 한두 픽셀이라 점점이 구워지고, 해를 정면으로 받는 면이 채널마다 잘려 하얗게 떴다. 틀리면: 해 받는 면이 전보다 조금 덜 밝다.
- **결정 32 (Task 8) — 거리 지도의 글자를 13px 기준으로 키우고 테두리를 짙게 했다.** 미니맵 자리(200px)에서 8px 로 보여 읽기 어려웠다. 틀리면: 글자가 겹친다 → 값만 줄인다.
- **결정 33 (Task 9) — 골목 음악은 직접 지은 선율(`ALLEY_SCORE`)이고 음원 파일이 없다.** 계획 그대로다. 틀리면: 없음.
- **결정 34 (Task 5·7) — 표지의 글자("준비 중", "06 SALON · 회화관")는 사이트가 바탕판 2mm 앞에 그린다(`plan.signBoards`, `view.addSigns`). 판 크기는 굽는 스크립트의 `sign_plates` 와 같은 값(0.9×0.34, 3.6×0.56)을 두 곳에 적었다.** 글자를 구운 장면에 넣으면 글꼴 파일이 필요하다. 틀리면: 한쪽 크기만 고치면 글자가 판을 벗어난다.

- **결정 35 (Task 7·8):** 좁은 화면(760px 이하)에서는 안내 바의 "예술의 거리" 단추를 숨기고, 곳 이름 칸에 같은 글자의 단추(`.hud-place-art`)를 둔다. — 390px 에서 안내 바에 단추 하나가 더 들어가자 소리·메뉴 단추가 화면 밖(x 479)으로 밀렸다. — 틀리면: 좁은 화면에서 거리로 가는 단추를 찾기 어려워진다(걸어서 가는 길과 메뉴 지도의 표시는 그대로 있다).
- **결정 36 (Task 5) — 턱과 문 둘레의 흰 점선은 구운 빛이 아니라 틈으로 비친 하늘이었다(하늘을 빨갛게 칠해 확인). 바닥 3cm 밑에 빛을 굽지 않는 어두운 깔판(`underlay`, `ends` 메시)을 깔고, 문·먼 건물 창의 옆면을 유리 뒤 가림막까지 늘렸다.** 결정 31(가는 섬 늘리기, 빛깔 지키기)은 원인이 아니었지만 해가 없어 그대로 둔다. 틀리면: 낭떠러지 쪽에서 깔판 옆모서리가 어두운 선으로 보인다 → 깔판을 그 변에서 줄인다.

### 마지막 리뷰 (새 리뷰어 한 번, 고침 한 번)

- **고침 I1 — 낮음 품질의 색 그림(`_c_1k.webp`)을 sRGB 로 읽지 않았다.** 이름의 꼬리 대신 그림의 종류로 가린다(`colorMapsOf`). `colorMapsOf` 테스트 둘 RED→GREEN, 전체 722/722.
- **고침 I2 — 받는 사이에 바꾼 품질이 버려졌다.** `loadFollowing` 이 받은 뒤 지금 품질로 맞춘다. 테스트 둘 RED→GREEN, 전체 722/722.
- **고침 I3 — 안내 바에서 누르고 기다리는 사이에 박물관 드나들기·살펴보기·메뉴·해설을 시작해도 거리로 끌려갔다.** `jumpStands` 로 누를 때와 견주어 그만두고, 잠깐 바쁜 때(문 지나기)에 끝났으면 그것이 끝나기를 기다린다. 테스트 넷 RED→GREEN, 전체 722/722.
- **결정 37 (리뷰어가 판단하지 않은 것) — 구운 장면의 내용 규칙(사람·동물·글자·상표 없음)은 굽는 스크립트와 화면 사진으로 확인한 것으로 둔다. 굽는 시간 "20분쯤"은 이 기기에서 두 번 잰 값이다. 읽지 않았다고 한 테스트 파일들은 따로 다시 검토하지 않았다.** 틀리면: 약해진 테스트가 남아 있을 수 있다 → 다음 리뷰에서 그 파일들만 본다.
- 미룸(minor): M1 품질을 올려도 반사 그림은 작은 것 그대로 / M2 지도 이동으로 바꿈 면 너머에 서면 다시 지나야 곳이 바뀜 / M3 박물관 문을 지나는 동안 통로 창이 멈춤 / M4 실패 문구가 다가갈 때마다, 박물관 안에서도 뜸 / M5 모듈 받기 실패는 새로 고쳐야 다시 받을 수 있음(브라우저에 따라) / M6 보통 품질 받는 양이 MiB 로 19.66(한도 20), README 의 MB 는 MiB / M7 `filesToFetch` 테스트 하나가 실제 목록 모양과 다름 / M8 메뉴 지도의 "예술의 거리 →" 가 키보드로 눌리지 않음 / M9 받는 띠가 화면 낭독기에 % 마다 읽힘 / M10 좁은 화면의 거리 지도 글자가 7px 쯤 / M11 `swingGate` 주석과 굽는 스크립트 머리말의 낡은 줄 / M12 높음 품질에서 지구로 돌아와도 4k 빛 그림 넉 장이 메모리에 남음.

## Review Focus

1. **에셋을 받다가 실패하거나 느린 연결**: 통로 끝에 먼저 닿으면 띠가 보이고, 실패하면 철문이 닫힌 채 "지금은 들어갈 수 없다"가 뜨고 지구에 남는다. 다시 다가가면 다시 받는다. → Task 7 의 `gate` 상태 기계 테스트.
2. **통로의 면 위에서 서성이기/뒤로 걷기**: 면을 앞뒤로 넘나들어도 장소가 한 번씩만 바뀌고 위치가 튀지 않는다. → Task 6 의 `crossing` 테스트.
3. **거리 안에서 안내 바의 박물관을 누르기, 박물관 안에서 "예술의 거리" 누르기**: 어느 조합에서도 두 장소가 겹쳐 보이거나 `busy` 가 풀리지 않는 일이 없다. → Task 7 의 디버그 훅 시나리오 점검.
4. **낮음 품질·4096 텍스처를 못 올리는 기기**: 구운 빛 네 장을 작은 것으로 받고, 미리 보기 면은 꺼지고 짧은 어두워짐으로 바뀐다. → Task 4 의 `filesFor` 테스트.
5. **소리를 끄거나 메뉴를 연 채 골목에 있기**: 골목 음악이 환경음 크기·음소거·메뉴 줄임을 그대로 따른다. → Task 9 의 `alleyLevel` 테스트와 손 점검.

---

## 배치(모든 과제가 쓰는 수치, 거리 좌표)

| 무엇 | 수치 |
|---|---|
| 통로 | x −12~0, 폭 5(z −2.5~2.5), 아치 높이 4.5. 장소를 바꾸는 면 x = −6 (지구 x = 98) |
| 큰길 A `main-a` | 원점 (0,0), 방향 +x, 길이 60, half 3.5, kerb 0.9. 0~30 은 8.1 의 토막 그대로 |
| 광장 `square` | x 60~82, z −11~11. 분수 중심 (71,0), 반지름 2.4 |
| 큰길 B `main-b` | 원점 (71,11), 방향 +z, 길이 48, half 4, kerb 1.0 |
| 앞마당과 미술관 | 앞마당 x 59~83, z 59~69. 미술관 앞면 z = 69, x 57~85, 3층(층고 5) |
| 골목 `alley` | 원점 (71,−11), 방향 −z, 길이 35, half 1.75, 보도 없음. 악기 자리 z −42~−46, 음악의 자리 (71, −44) |
| 카페 | 광장 동쪽 변(x = 82, 서쪽을 봄), z −11~3. 테라스 x 77.5~81.5, z −9~1, 탁자 4, 앉는 의자 4(서쪽을 봄) |
| 이젤 5 | (40,−2.4) (52,2.4) (65,−6) (76,6) (73.6,30) |
| 갤러리 3 | n2 의 지금 쇼윈도, main-a 남쪽 s 42~46, main-b 서쪽 s 18~22 |
| 구역(구운 빛 한 장씩) | `a1` x<30 · `a2` 30≤x<60 · `sq` 광장과 골목 · `b` z>11 |

건물은 길마다 `side: 'l' | 'r'`(길의 방향으로 걸을 때 왼쪽·오른쪽)과 길을 따라 잰 `s0, s1` 로 적는다. 8.1 의 `n` 은 `main-a` 의 `l`, `s` 는 `r` 이다. 새 건물의 폭 9~17m, 3~5층, 층고 3.2~3.5, setback 0~0.6, 지붕 셋 중 하나, 벽 색은 `TINTS` 에서 이웃과 다르게 고르는 일은 실행자가 정한다(spec 7.2: 반복으로 보이지 않게).

---

### Task 1: 8.1 에서 미뤄 둔 것 정리

**Files:**
- Modify: `src/world/artStreet.ts` (`?wet=planar` 비교 코드 삭제, Draco 경로, 비치는 등이 0개일 때의 셰이더)
- Modify: `scripts/street-sources/lib.mjs`, `scripts/street-sources/lib.test.mjs`(있는 테스트 파일 이름을 따른다)

- [ ] **Step 1: 실패하는 테스트** — `lib.test.mjs` 에 더한다.

```js
it('Poly Haven 이 아닌 주소의 파일은 받지 않는다', () => {
  expect(() => assertHost('https://example.com/a.jpg')).toThrow(/polyhaven/);
  expect(() => assertHost('https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/x/x_diff_2k.jpg')).not.toThrow();
});
it('기록이 검사를 통과하지 못하면 파일을 쓰지 않는다', async () => {
  const writes = [];
  await expect(saveSources([{ id: 'x', license: 'CC-BY' }], (path, text) => writes.push(path))).rejects.toThrow(/CC0/);
  expect(writes).toEqual([]);
});
```

- [ ] **Step 2:** `npx vitest run scripts/street-sources` → FAIL (`assertHost`, `saveSources` 없음).
- [ ] **Step 3:** `assertHost(url: string): void`(허용: `polyhaven.com`, `api.polyhaven.com`, `dl.polyhaven.org`), `saveSources(records, write): Promise<void>`(검사 → 쓰기 순서), API 호출 사이 300ms 쉼을 `lib.mjs` 에 넣고 받는 코드가 이것들을 쓰게 한다. CC0 판정은 그대로다(느슨하게 바꾸지 않는다).
- [ ] **Step 4:** `artStreet.ts`: `wet=planar` 가지 삭제, Draco 경로를 `${import.meta.env.BASE_URL}draco/` 로, `shineLights` 가 빈 배열이면 반사 항을 건너뛰게 한다.
- [ ] **Step 5:** `npm test` → 모두 통과. `npx tsc --noEmit` → 0.

### Task 2: 배치 수치와 걷는 계획

**Files:**
- Modify: `data/artstreet-layout.json`, `src/world/artStreetPlan.ts`
- Test: `src/world/artStreetPlan.test.ts`

**Interfaces — Produces:**

```ts
export interface Street { id: 'main-a' | 'main-b' | 'alley'; origin: [number, number]; dir: [number, number]; length: number; half: number; kerb: number }
export interface Building { id: string; street: Street['id'] | 'square'; side: 'l' | 'r'; s0: number; s1: number; setback: number; depth: number; floors: number; floorHeight: number; roof: 'mansard' | 'gable' | 'flat'; role?: 'cafe' | 'gallery' | 'museum' | 'gate'; zone: Zone }
export type Zone = 'a1' | 'a2' | 'sq' | 'b';
export interface Spot { x: number; z: number }
export interface ArtStreetLayout { passage: { x0: number; x1: number; half: number; height: number; swapX: number }; streets: Street[]; square: { rect: Rect; fountain: Spot & { r: number } }; forecourt: Rect; buildings: Building[]; lamps: Lamp[]; windows: ShopWindow[]; strings; tables: Spot[]; seats: (Spot & { face: [number, number] })[]; planters: Spot[]; easels: Spot[]; trees: Spot[]; climbers; music: Spot; signs: { text: '준비 중' | '06 SALON · 회화관'; x: number; y: number; z: number; face: [number, number] }[] }
export interface ArtStreetPlan { layout; walkable: Walkable; interactables: Interactable[]; spawn; /** 안내 바로 왔을 때 서는 곳 */ arrival: { position: [number, number, number]; yaw: number }; /** 지도에 그릴 걷는 바닥 */ floors: Rect[]; footprints: Rect[] }
/** 건물 앞면의 두 끝과 길 쪽을 보는 방향(거리 좌표) */
export function frontOf(layout: ArtStreetLayout, building: Building): { a: [number, number]; b: [number, number]; out: [number, number] }
export function buildArtStreetPlan(layout?: ArtStreetLayout): ArtStreetPlan
```

`frontZ` 는 없앤다. `spawn` 은 통로의 면 바로 동쪽 `(swapX + 0.5, 0, 0)`, +x 를 본다. `arrival` 은 `(2, 0, 0)`.

- [ ] **Step 1: 실패하는 테스트**

```ts
const plan = buildArtStreetPlan();
const free = (x: number, z: number) => standAt(plan.walkable, x, z) !== null;
it('통로에서 미술관 앞마당과 골목 끝까지 걸어갈 수 있다', () => {
  for (const [x, z] of [[-5, 0], [15, 0], [45, 0], [66, 6], [71, 30], [71, 62], [71, -25], [71, -41]]) expect(free(x, z), `${x},${z}`).toBe(true);
});
it('건물 속, 분수, 길 밖에는 설 수 없다', () => {
  for (const [x, z] of [[15, 8], [71, 0], [45, -9], [90, 30], [71, -50], [-13, 0], [71, 72]]) expect(free(x, z), `${x},${z}`).toBe(false);
});
it('카페 테라스의 의자 네 곳에 앉을 수 있고 서쪽을 본다', () => {
  const seats = plan.interactables.filter((one) => one.kind === 'bench');
  expect(seats).toHaveLength(4);
  for (const seat of seats) expect(seat.seat!.yaw).toBeCloseTo(yawToward(-1, 0));
});
it('큰길은 폭 7~9m, 길이 110~140m, 골목은 폭 3~4m, 길이 30~40m', () => { /* streets 와 square 의 수치로 계산 */ });
it('건물 앞면이 서로 겹치지 않는다', () => { /* footprints 끼리 rectsOverlap === false */ });
it('8.1 의 네 건물은 제자리에 있다', () => {
  expect(frontOf(plan.layout, plan.layout.buildings.find((b) => b.id === 'n2')!)).toEqual({ a: [13.5, -4.1], b: [30, -4.1], out: [0, 1] });
});
```

- [ ] **Step 2:** `npx vitest run src/world/artStreetPlan` → FAIL.
- [ ] **Step 3:** layout.json 을 위 표의 수치로 다시 쓰고(8.1 의 건물·가로등·줄조명·탁자·화분·덩굴 수치는 그대로 옮긴다), `buildArtStreetPlan` 을 구현한다. 충돌: 건물, 통로의 양 벽과 x < −12, 분수(정사각 ±2.4), 가로등, 탁자, 화분, 이젤(0.9 정사각), 나무(0.5), 길과 광장·앞마당 바깥을 막는 벽. `groundHeightAt` 은 0.
- [ ] **Step 4:** 테스트 통과, `npx tsc --noEmit` 은 Blender 쪽과 `artStreet.ts` 가 옛 모양을 쓰는 곳에서 깨질 수 있다 → 이 과제에서 `artStreet.ts` 의 `shineLights` 를 새 layout 에 맞춘다.

### Task 3: Blender 스크립트를 "길 여러 개"로 일반화

**Files:**
- Rename: `scripts/blender/artstreet_slice.py` → `scripts/blender/artstreet.py`; `package.json` 의 `assets:artstreet`
- Modify: `scripts/artstreet.test.mjs`
- 생성물: `public/artstreet/street.glb`(옛 `slice.glb` 삭제), `load.json`

**Interfaces — Produces (Task 4 가 읽는다):**

- GLB 메시 이름: 구역마다 `ground_<zone>`, `lit_<zone>`(건물·가로등·소품·액자를 재질별 primitive 로 합친 것, `TEXCOORD_1` 있음), 그리고 구역과 무관한 `glow`, `window_glass`, `ends`, `wires`(`TEXCOORD_1` 없음).
- 재질 이름: `cobble paving plaster stone wood roof`(그림 재질) + `flat`(매끈한 칠), `iron`, `water`, `glass`, `glow_warm`, `silhouette`. 벽 색·칠 색·꽃 색·차양 색은 재질이 아니라 꼭짓점 색(`COLOR_0`, 선형)으로 넣는다. `plaster@색`, `paint_*`, `flower_*`, `awning_*`, `leaf`, `marble`, `frame_gilt`, `canvas_blank` 재질은 없어진다. → 그리기 호출을 구역 4 × 재질 8 + 4 ≈ 40 안팎으로 묶는다.
- `load.json`: `{ lightRange: 4, sceneBytes, common: ['street.glb','probe.hdr','sky.webp'], zones: ['a1','a2','sq','b'], low: { light: 'light_{zone}_1k.webp', maps }, medium: { light: 'light_{zone}_2k.webp', maps }, high: { light: 'light_{zone}_4k.webp', maps }, materials }`. `{zone}` 은 글자 그대로 들어가고 읽는 쪽이 바꾼다.
- 명령줄: `--only <zone>` 은 그 구역의 빛만 다시 굽는다(나머지 빛 그림은 그대로, `sceneBytes` 는 새로 쓴다).

- [ ] **Step 1: 실패하는 테스트** — `scripts/artstreet.test.mjs` 를 새 모양으로 고친다: `SLICE = 'public/artstreet/street.glb'`; 메시 이름은 위 목록과 정확히 같다; `lit_*`·`ground_*` 의 모든 primitive 에 `TEXCOORD_1`, `flat`·`plaster` primitive 에 `COLOR_0`; 재질 이름은 위 12개뿐; 구역 `a1` 의 `lit_a1` x 범위는 −12.05~30.05 안, `ground` 넷을 합친 범위는 x −12~85, z −46~69 를 ±0.5 로 덮는다; `load.json.zones` 는 `['a1','a2','sq','b']`; 구운 빛 12장이 모두 있다. 기존의 `sceneBytes`, `--python-exit-code 1`, `materials === wanted.json` 테스트는 남긴다.
- [ ] **Step 2:** `npx vitest run scripts/artstreet.test.mjs` → FAIL (`street.glb` 없음 → `skipIf` 로 건너뛰면 안 되므로, 이 단계에서만 `existsSync` 건너뛰기가 아니라 실패인지 `ls public/artstreet` 로 확인한다. 건너뛰어지면 Step 3 뒤에 처음 도는 것으로 본다).
- [ ] **Step 3:** 스크립트를 고친다.
  - `Facade(a, b, out)`: 앞면의 두 끝과 길 쪽 방향을 받고 `p(u, v, d)` 는 `a` 에서 `b` 쪽으로 `u` 만큼 간 자리. `building`, `ground`, `lamps`, `strings`, `props`, `ends` 는 `frontOf` 와 같은 계산(파이썬 쪽 `front_of`)을 쓴다. 건물 안의 장식 함수(`upper_window`, `balcony`, `pediment`, `awning` …)는 `F.p` 만 쓰므로 그대로 둔다.
  - `Part(kind, zone, …)`: 같은 구역의 lit 부품을 `lit_<zone>` 하나로 합치고, 구운 빛 UV 는 구역마다 따로 채운다(`pack_light` 를 구역마다 한 번).
  - 색: `Part.poly(…, colour=)` 가 `COLOR_0` 을 쓴다. 굽기용 재질은 Attribute 노드(꼭짓점 색) × 그림의 평균색을 바탕색으로 쓴다(8.1 의 mix-노드 처리를 대신한다).
  - `bake_light` 는 구역마다 4k 한 장을 굽고 2k·1k 를 줄여 만든다. `--only` 를 지킨다.
  - 이 과제에서는 **지금 있는 것(0~30m)만** 새 구조로 내보내고 나머지 구역은 바닥만 깐다. 모습이 8.1 과 같은지 보는 것이 목적이다.
- [ ] **Step 4:** `npm run assets:artstreet -- --only a1`(굽기 약 5분) → `OK` 로 끝난다. 테스트 통과.
- [ ] **Step 5:** Task 4 뒤에 8.1 의 고정 자리 두 곳을 찍어 8.1 의 마지막 스크린샷과 나란히 본다(색·밝기가 같아야 한다). 다르면 여기로 돌아온다.

### Task 4: 받는 쪽을 구역·꼭짓점 색·진행률에 맞춘다

**Files:**
- Modify: `src/world/artStreetFiles.ts`, `src/world/artStreet.ts`
- Test: `src/world/artStreetFiles.test.ts`, `scripts/asset-budget.test.mjs`

**Interfaces — Produces:**

```ts
export interface LoadList { lightRange: number; common: string[]; zones: string[]; low: Tier; medium: Tier; high: Tier; materials: string[] }
export interface ArtStreetFileSet { scene: string; probe: string; sky: string; /** 구역 → 구운 빛 파일 */ lights: Record<string, string>; textures: Record<string, Partial<Record<ArtMap, string>>> }
/** 품질을 바꿀 때 새로 받아야 하는 파일만 (이미 가진 것은 뺀다) */
export function filesToFetch(have: ArtStreetFileSet | null, want: ArtStreetFileSet): string[]
export function loadArtStreet(renderer: WebGLRenderer, quality: Quality, onProgress?: (done: number, total: number) => void): Promise<ArtStreetView>
```

`ART_TINTS`, `paintOf` 는 없앤다.

- [ ] **Step 1: 실패하는 테스트**

```ts
const list: LoadList = { lightRange: 4, common: ['street.glb', 'probe.hdr', 'sky.webp'], zones: ['a1', 'b'], low: { light: 'light_{zone}_1k.webp', maps: ['c'] }, medium: { light: 'light_{zone}_2k.webp', maps: ['c', 'n', 'orm'] }, high: { light: 'light_{zone}_4k.webp', maps: ['c', 'n', 'orm'] }, materials: ['cobble'] };
it('구역마다 구운 빛을 한 장씩 고른다', () => expect(filesFor(list, 'medium', 8192).lights).toEqual({ a1: 'light_a1_2k.webp', b: 'light_b_2k.webp' }));
it('4096 을 못 올리는 기기는 높음에서도 2k 빛을 쓴다', () => expect(filesFor(list, 'high', 2048).lights.a1).toBe('light_a1_2k.webp'));
it('보통에서 낮음으로 내리면 이미 가진 색 그림은 다시 받지 않는다', () => {
  expect(filesToFetch(filesFor(list, 'medium', 8192), filesFor(list, 'low', 8192))).toEqual(['light_a1_1k.webp', 'light_b_1k.webp']);
});
it('zones 가 없으면 모양이 틀렸다고 던진다', async () => { /* readLoadList 에 zones 없는 JSON → /zones/ */ });
```

- [ ] **Step 2:** FAIL 확인.
- [ ] **Step 3:** 구현. `artStreet.ts`: `lit_<zone>`·`ground_<zone>` 메시에 그 구역의 구운 빛을 물리고, `flat`·`plaster` 재질에 `vertexColors = true`, `water` 는 거칠기 0.05 의 어두운 재질, `onProgress` 는 파일 하나를 받을 때마다 부른다. `setQuality` 는 `filesToFetch` 로 바뀐 것만 받는다.
- [ ] **Step 4:** `asset-budget.test.mjs` 의 "들어설 때 받는 양" 계산을 `zones × tier.light` 로 고친다(한도 숫자는 그대로: 40MB / 20MB / 8MB).
- [ ] **Step 5:** `npm test`, `npx tsc --noEmit`, `npm run build` → 0. `?artstreet=1` 로 열어 Task 3 Step 5 의 비교 사진을 찍는다.

### Task 5: 거리 전체를 짓고 굽는다

**Files:**
- Modify: `scripts/blender/artstreet.py`, `data/artstreet-layout.json`(건물·소품 목록 채우기), `scripts/artstreet.test.mjs`
- 생성물: `public/artstreet/*`

- [ ] **Step 1: 실패하는 테스트** — `scripts/artstreet.test.mjs` 에 더한다: 네 구역의 `lit_*` 가 모두 primitive 를 가진다; `water` 재질 primitive 의 중심이 (71, 0) 에서 2.5m 안; 삼각형 ≤ 1,000,000; `lit_b` 의 z 최댓값 ≥ 69; `lit_sq` 의 z 최솟값 ≤ −46.
- [ ] **Step 2:** FAIL 확인.
- [ ] **Step 3:** 짓는다. 모두 스크립트가 만든 모양이다.
  - **통로와 문 건물**(구역 a1): x −12~0 의 둥근 천장 통로, 그 위 3층 건물. 통로 안은 등을 두지 않아 어둡다. 서쪽 x < −6 은 지구 쪽에서 실시간으로 짓는 부분과 겹치지 않게 x −6~0 만 만든다.
  - **큰길 A 30~60, 큰길 B**: 건물, 가로등(14m 안팎마다 좌우 번갈아), 줄조명, 벽등, 꽃 상자, 덩굴, 화분, 빈 간판, 자전거 한 대, 포스터 기둥 하나(포스터는 글·그림 없는 빛바랜 종이 빛깔).
  - **광장**: 분수(8각 수반, 가운데 기둥과 작은 윗수반, `water` 면), 나무 세 그루와 꼬마전구(`glow_warm` 작은 면), 꽃 수레, 둘레 줄조명, 분수 둘레 바닥의 얕은 물웅덩이.
  - **카페**: 큰 창 안에 탁자 둘과 선반, 창에서 쏟아지는 빛, 테라스 탁자 넷과 의자, 탁자마다 촛불.
  - **이젤 다섯**: 이젤, 빈 캔버스, 물감 상자, 붓통, 빈 접이의자.
  - **골목**: 양쪽 건물(3~4층, 창과 덧문은 있고 가게는 없다), 등 아치 셋, 벽등, 화분. 끝에 악기 자리: 의자, 보면대, 기타처럼 생긴 현악기 하나와 벽에 기댄 큰 현악기 하나(상표·글자 없음), 위에 걸린 등. 골목 끝은 막힌 벽과 닫힌 나무 문.
  - **갤러리 셋**: 불 켜진 쇼윈도와 빈 액자 한두 개, 문.
  - **미술관**: 앞마당, 돌 계단 다섯 단, 높은 창, 기둥 넷과 박공, 입구 양옆의 등, 닫힌 큰 문.
  - **하늘**: `SKY` 의 천정 색을 짙은 남보라, 지평선을 장밋빛으로.
- [ ] **Step 4:** `--no-bake --preview` 로 구역마다 한 장씩 미리 보고 모양을 고친 뒤 `npm run assets:artstreet`(전체 굽기, 20분쯤 걸릴 수 있다).
- [ ] **Step 5:** 재고 적는다(원장에): `du -sh public/artstreet`, 보통·낮음의 들어설 때 받는 양, 삼각형 수, 구운 빛 UV 채움 비율, 범위를 넘는 밝기 비율, 구역 a1 의 구운 빛 평균 밝기(8.1 의 ±10%). 한도를 넘으면 이 순서로 줄인다: 높음의 구운 빛 4k 를 광장만 남기고 2k 로 → 보통의 법선·ORM 그림 크기 → 건물 뒷면·지붕의 빛 밀도.
- [ ] **Step 6:** `npm test` 통과(예산 테스트 포함).

### Task 6: 박물관 지구 쪽 입구

**Files:**
- Create: `src/world/passagePlan.ts`, `src/world/passagePlan.test.ts`
- Modify: `src/world/districtPlan.ts`, `src/world/district.ts`, `src/world/types.ts`(없음이면 건드리지 않는다)

**Interfaces — Produces:**

```ts
/** 지구 좌표의 통로 */
export const PASSAGE = { x0: 92, x1: 104, z0: 32, z1: 37, height: 4.5, swapX: 98, building: [92, 23, 104, 45] as Rect, buildingHeight: 16 };
export const STREET_OFFSET: [number, number, number] = [104, 0, 34.5];
export const toStreet = (x: number, z: number): [number, number] => [x - 104, z - 34.5];
export const toDistrict = (x: number, z: number): [number, number] => [x + 104, z + 34.5];
/** 입구에서 30m 안이면 에셋을 받기 시작한다 */
export function nearPassage(x: number, z: number): boolean
/** 면을 넘었는가: 지난 프레임과 이번 프레임의 x 로 본다. 'east' 는 지구→거리, 'west' 는 거리→지구 */
export function crossing(prevX: number, x: number, swapX: number): 'east' | 'west' | null
```

`DistrictPlan` 에 `passage: { gate: Box }`(닫힌 철문의 충돌 상자, x 97.6~98)를 더한다. `district.ts` 의 뷰에 `setGate(open: boolean): void` 를 더한다(문 모양과 충돌을 함께 바꾼다. 처음에는 닫혀 있다).

- [ ] **Step 1: 실패하는 테스트**

```ts
it('면을 넘는 프레임에만 방향을 알린다', () => {
  expect(crossing(97.9, 98.1, 98)).toBe('east');
  expect(crossing(98.1, 97.9, 98)).toBe('west');
  expect(crossing(98.1, 98.3, 98)).toBeNull();
  expect(crossing(98, 98, 98)).toBeNull();
});
it('거리 좌표와 지구 좌표를 오간다', () => expect(toDistrict(...toStreet(98, 34.5))).toEqual([98, 34.5]));
it('입구 30m 안에서만 가깝다', () => { expect(nearPassage(63, 34)).toBe(true); expect(nearPassage(60, 34)).toBe(false); expect(nearPassage(0, 21)).toBe(false); });
// districtPlan.test.ts
it('차도 동쪽 끝에서 통로 안 철문 앞까지 걸어 들어갈 수 있다', () => { for (const x of [90, 93, 97]) expect(standAt(plan.walkable, x, 34.5)).not.toBeNull(); });
it('철문이 닫혀 있으면 면을 넘지 못하고, 통로 옆 벽은 막혀 있다', () => { expect(standAt(plan.walkable, 98.5, 34.5)).toBeNull(); expect(standAt(plan.walkable, 95, 30)).toBeNull(); });
```

- [ ] **Step 2:** FAIL 확인.
- [ ] **Step 3:** `districtPlan.ts`: 동쪽 끝의 화단 셋을 빼고(서쪽 끝은 그대로), 동쪽 경계 벽을 z 32~37 에서 끊고, 통로 양 벽·천장 위 건물·철문의 충돌을 더한다. x > 98 은 지구에서 걷지 못하게 막는다.
- [ ] **Step 4:** `district.ts`: 지구의 방식으로 입구를 짓는다. `Batcher` 와 `kit.ts` 의 `stucco`·`ashlar`·`roof`·`metal` 재질로 낡은 4층 건물(x 92~104, z 23~45, 높이 16), 반원 아치(쐐기돌 상자를 둘러 만든다), 아치 위 `raisedText('예술의 거리')`, 양옆의 벽등(`glow`, 밤에만 켜진다 → `setDusk` 를 따른다), 통로 안 x 92~98 의 벽과 둥근 천장, 살 모양의 철문 두 짝. 낮과 밤 둘 다 본다. 기관 이름·로고 없음.
- [ ] **Step 5:** 테스트 통과. 낮·밤 스크린샷: `passage-day=85,0,34.5,-1.571,0.1`, 같은 자리 dark.

### Task 7: 받기, 띠, 미리 보기, 장소 바꾸기, 안내 바

**Files:**
- Create: `src/artStreetGate.ts`, `src/artStreetGate.test.ts`
- Modify: `src/main.ts`, `src/ui/hud.ts`, `src/style.css`, `src/world/portal.ts`(필요할 때만)

**Interfaces — Produces:**

```ts
export type GateState = 'idle' | 'loading' | 'ready' | 'failed';
export interface Gate {
  readonly state: GateState;
  /** 0~1 */ readonly progress: number;
  /** 가까이 왔거나 안내 바에서 눌렀다. idle·failed 일 때만 받기를 시작한다 */
  want(): void;
  /** 받은 뒤에 한 번 부른다 */
  whenReady(): Promise<boolean>;
}
export function createGate(load: (onProgress: (done: number, total: number) => void) => Promise<void>, onChange: (gate: Gate) => void): Gate
// hud.ts
setLoading(label: string | null, fraction?: number): void   // 화면 아래 가운데의 띠. null 이면 숨긴다
```

화면 문구(그대로): 받는 중 `예술의 거리를 준비하는 중 · NN%`, 실패 `지금은 예술의 거리에 들어갈 수 없습니다`, 안내 바 항목 `예술의 거리`, 장소 이름 `예술의 거리`.

- [ ] **Step 1: 실패하는 테스트**

```ts
it('want 를 여러 번 불러도 한 번만 받는다', async () => { /* load 호출 횟수 1 */ });
it('받는 동안 진행률이 0→1 로 오르고 끝나면 ready', async () => { /* onProgress(1,4)… → progress 0.25, 끝에 state 'ready' */ });
it('실패하면 failed 가 되고 whenReady 는 false, 다시 want 하면 다시 받는다', async () => { /* load 가 한 번 던지고 두 번째는 성공 */ });
```

- [ ] **Step 2:** FAIL 확인 → `createGate` 구현 → 통과.
- [ ] **Step 3:** `main.ts`:
  - 프레임마다 지구에서 `nearPassage` 면 `gate.want()`. `load` 는 지금의 동적 import + `loadArtStreet(renderer, quality, onProgress)`.
  - `ready` 가 되면 `district.setGate(true)`; 통로 안(x ≥ 92)에 있는데 `loading` 이면 `hud.setLoading(…)`; `failed` 면 문은 닫힌 채 실패 문구를 `hud.showRoom` 으로 한 번 보인다.
  - **미리 보기**: 보통·높음에서 방문자가 통로에서 20m 안에 있고 `ready` 면, 면(x = 98 / 거리 x = −6)에 `createPortal(false)` 의 재질을 입힌 평면을 두고 건너편 장소를 그 환경(`ART_STREET_ENV` 또는 지구의 지금 환경)으로 그린다. 지금의 `beyond` 그리기 루프를 "건너편을 보이게/숨기게 하는 함수 한 쌍 + 환경"을 받도록 일반화해 박물관 문과 같이 쓴다. 낮음에서는 평면을 그리지 않고 장소를 바꿀 때 `hud.fade` 200ms 를 쓴다.
  - **바꾸기**: `crossing` 이 `'east'` 면 `enterArtStreet()`, `'west'` 면 `leaveArtStreet()`. 둘 다 위치를 `toStreet`/`toDistrict` 로 옮기고(보는 방향·속도 그대로) `scene` 의 보이는 무리, `controls.setWorld`, 환경, `audio.setPlace`, `showPlace()` 를 바꾼다. 거리 에셋은 한 번 받으면 지구로 돌아와도 버리지 않는다.
  - **안내 바**: `.hud-nav` 끝에 `예술의 거리` 단추. 누르면 `gate.want()` → 띠 → `transit` 으로 `plan.arrival` 에 선다(박물관 안이면 먼저 나온다). 거리 안에서 `.hud-street`("거리")와 박물관 항목은 지구로 `transit` 한 뒤 지금처럼 움직인다. `travel`·`travelTo`·`enterMuseum` 의 "거리에서는 안 한다" 막음을 이 동작으로 바꾼다.
  - `body.is-artstreet` 가 숨기던 것 가운데 `.hud-nav`, `.hud-street`, `.hud-place` 를 다시 보인다(도슨트·전시 안내는 계속 숨긴다).
  - `?artstreet=1` 은 남긴다(바로 `arrival` 에 선다). `__museum.artstreet()`, `__museum.district()` 디버그 훅을 더한다.
- [ ] **Step 4:** Review Focus 3 의 조합을 디버그 훅으로 차례로 돌려 `state().place`, `busy === false`, 콘솔 오류 0 을 확인한다: 지구→거리(걷기), 거리→지구(걷기), 지구→거리(단추), 거리→박물관 입장(단추), 박물관 안→거리(단추), 받기 실패(개발 서버에서 `public/artstreet/load.json` 요청을 막고) 뒤 다시 시도.
- [ ] **Step 5:** `npm test`, `tsc`, `build` → 0. `npm run build` 뒤 `dist` 의 첫 화면 청크에 `artStreet` 모듈이 없다는 것을 확인한다(8.1 과 같은 방법).

### Task 8: 지도

**Files:**
- Create: `src/ui/streetMap.ts`, `src/ui/streetMap.test.ts`
- Modify: `src/main.ts`, `src/ui/menu.ts`, `src/ui/minimap.ts`, `src/world/district.ts`(`mapTexture`)

**Interfaces — Produces:**

```ts
export interface StreetMapData { floors: Rect[]; footprints: Rect[]; fountain: { x: number; z: number; r: number }; labels: { text: string; x: number; z: number }[] }
export function streetMapData(plan: ArtStreetPlan): StreetMapData   // labels: 광장, 카페, 음악 골목, 회화관(준비 중), 박물관 지구 ←
export function createStreetMap(data: StreetMapData, options: { size: number; onSpot?(x: number, z: number): void }): { element: SVGSVGElement; update(x: number, z: number, yaw: number): void }
```

- [ ] **Step 1: 실패하는 테스트** — `streetMapData(buildArtStreetPlan())` 의 `labels` 에 다섯 이름이 모두 있고, 각 label 의 자리가 `floors` 가운데 하나 안이며, `floors` 가 x −12~83, z −46~69 를 넘지 않는다.
- [ ] **Step 2:** FAIL → 구현 → 통과.
- [ ] **Step 3:** 거리 안에서는 미니맵 자리에 `createStreetMap`(작은 것)을, 메뉴의 지도 탭에 큰 것을 보인다. 지구의 미니맵·메뉴 지도·표지판 지도(`mapTexture`)에는 차도 동쪽 끝에 `예술의 거리 →` 표시를 더하고, 미니맵·메뉴 지도에서 그 표시를 누르면 안내 바의 단추와 같이 움직인다. 지도에서 자리를 눌러 걸어가기(`onSpot`)는 거리에서도 `controls.walkTo` 로 된다.
- [ ] **Step 4:** `npm test`, `tsc` → 0. 메뉴 지도 스크린샷 두 장(지구, 거리).

### Task 9: 소리

**Files:**
- Modify: `src/audio/audio.ts`, `src/audio/music.ts`, `src/main.ts`
- Test: `src/audio/music.test.ts`(있는 파일에 더한다), `src/audio/alley.test.ts`

**Interfaces — Produces:**

```ts
export type Place = 'street' | 'indoor' | 'artstreet';
/** 골목 음악의 크기(0~1): 3m 안에서 1, 멀수록 작아져 60m 밖은 0. 큰길에서는 희미하다 */
export function alleyLevel(distance: number): number
/** 왼쪽 −1 ~ 오른쪽 1 */
export function alleyPan(listener: { x: number; z: number; yaw: number }, source: { x: number; z: number }): number
export const ALLEY_SCORE: Score   // 느린 3박자, 단조에서 장조로 풀리는 여덟 마디. 직접 지은 선율
// Audio 에 더한다
setListener(x: number, z: number, yaw: number): void
setSource(source: { x: number; z: number } | null): void
```

- [ ] **Step 1: 실패하는 테스트**

```ts
it('가까울수록 크고 60m 밖에서는 들리지 않는다', () => {
  expect(alleyLevel(2)).toBe(1);
  expect(alleyLevel(10)).toBeGreaterThan(alleyLevel(30));
  expect(alleyLevel(45)).toBeGreaterThan(0);   // 큰길 A 의 동쪽 끝에서 희미하게
  expect(alleyLevel(45)).toBeLessThan(0.12);
  expect(alleyLevel(61)).toBe(0);
});
it('음악이 오른쪽에 있으면 오른쪽에서 들린다', () => {
  expect(alleyPan({ x: 71, z: 0, yaw: yawToward(-1, 0) }, { x: 71, z: -44 })).toBeGreaterThan(0.5);
});
it('ALLEY_SCORE 는 다른 박물관의 악보와 같은 모양이다', () => { /* degreeHz(ALLEY_SCORE, 0) > 0 */ });
```

- [ ] **Step 2:** FAIL → 구현 → 통과.
- [ ] **Step 3:** `audio.ts`: `artstreet` 의 배경은 지구보다 조용한 저녁(낮은 바람 한 겹 + 먼 웅성임 없는 잔잔한 소음 한 겹 + 분수 가까이에서만 들리는 물소리는 넣지 않는다. YAGNI). 발소리는 돌바닥(더 낮고 짧은 두 번의 딱 소리). 골목 음악은 `ALLEY_SCORE` 를 뜯는 현 소리로 연주해 `GainNode(alleyLevel)` → `StereoPannerNode(alleyPan)` → 마스터로 보낸다. 마스터를 지나므로 환경음 크기·음소거·메뉴 줄임을 그대로 따른다. `main.ts` 는 거리에서 프레임마다 `setListener` 를 부르고, 들어설 때 `setSource(layout.music)`, 나올 때 `setSource(null)`.
- [ ] **Step 4:** 손 점검: 큰길 A 끝, 광장, 골목 입구, 악기 자리에서 크기와 방향; 환경음 크기 0; 메뉴 열기.

### Task 10: 문서, 한도, 고정 자리 스크린샷

**Files:**
- Modify: `README.md`, `CLAUDE.md`, `scripts/gen-credits-lib.mjs`(문구가 "시험 토막"을 말하면), `CREDITS.md`(`npm run credits`), `scripts/shoot.mjs`(자리 목록이 있으면)

- [ ] **Step 1:** README: "시험 토막" 설명을 "예술의 거리(그림은 아직 걸리지 않았고 갤러리와 회화관은 준비 중)"로 고친다. 재질 파일 주소는 싣지 않는다. 모델 형식은 바뀌지 않았으므로 "변경 사항"은 그대로다.
- [ ] **Step 2:** `CLAUDE.md` 의 "예술의 거리(시험 토막, `public/artstreet/`)" 한 구절을 "예술의 거리(`public/artstreet/`)"로 고친다. 규칙의 내용은 바꾸지 않는다. **프로젝트 규칙 파일이므로 고친 구절을 사용자에게 따로 알린다.**
- [ ] **Step 3:** `npm run credits` → `CREDITS.md` 와 `/credits/` 의 "거리에 쓴 공개 자료"가 그대로 여섯 가지인지, 유물 출처와 비공식 안내 문구가 그대로인지 `npm test` 로 확인한다.
- [ ] **Step 4:** 재서 적는다: 보통 품질에서 지구와 거리의 프레임 시간·그리기 호출·삼각형(`__museum.state()`), `du -sh public/artstreet public/street`, 들어설 때 받는 양.
- [ ] **Step 5:** 고정 자리 스크린샷(보통 품질): 통로 끝에서 본 큰길 `?debug=1&artstreet=1&shot=-5,0,0,-1.571,0`, 광장 `58,0,-3,-1.571,0`, 카페 테라스에 앉아서(디버그 훅으로 앉은 뒤), 골목 입구 `71,0,-9,0,0`, 미술관 앞 `71,0,52,3.1416,0.1`, 지구 쪽 입구 낮·밤.
- [ ] **Step 6:** `npm test`, `npx tsc --noEmit`, `npm run validate`, `npm run build` → 모두 0. 스크린샷과 잰 값을 사용자에게 보이고 커밋 메시지를 제안한다(커밋은 하지 않는다).

---

## 이 계획에서 하지 않는 것

- 그림, 그림 수집, 갤러리·미술관의 실내, 안내 바의 여섯 번째 박물관(8.3, 8.4).
- 8.1 의 미룬 점 가운데: 가게 안의 범위를 넘는 밝기 3%, `credits-page.ts` 의 정적 import, 품질 전환의 화면 테스트. (사용자가 원하면 따로 한다.)
