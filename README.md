# Museum District

공개된 3D 스캔 유물을 걸어 다니며 볼 수 있는 가상 박물관 지구입니다. 광장과 거리를 따라 선 다섯 박물관에 걸어 들어가 층과 전시실을 둘러보고, 유물을 고르면 설명과 함께 돌려 보고 확대·축소할 수 있습니다.

이 사이트는 공개 3D 데이터를 활용한 비공식 가상 박물관이며, 스미스소니언 협회나 국가유산청의 공식 서비스가 아닙니다.

| 박물관 | 전시 | 건물 | 출처 |
| --- | --- | --- | --- |
| 01 HERITAGE | 한국 국가유산 | 한옥을 현대적으로 풀어낸 건물과 안마당 | 국가유산청 공공데이터 (공공누리 제1유형) |
| 02 ATELIER | 세계의 예술 | 흰 벽의 미니멀한 미술관 | Smithsonian Open Access (CC0) |
| 03 ARCHIVE | 미국의 역사 | 석재와 기둥의 현대적 고전주의 | Smithsonian Open Access (CC0) |
| 04 NATURA | 자연사 | 석재와 목재, 옥상 정원이 있는 단 구조 | Smithsonian Open Access (CC0) |
| 05 COSMOS | 우주·과학 | 곡선형 건물, 어두운 실내와 푸른 간접조명 | Smithsonian Open Access (CC0) |

박물관 이름은 이 가상 지구를 위해 지은 것으로 실제 기관과 관계가 없습니다. 거리와 건물, 바닥·벽의 질감, 상징 무늬, 환경음은 모두 코드로 직접 만들며 외부 이미지·음원·건축 모델을 쓰지 않습니다.

## 실행

Node 22 이상이 필요합니다.

```bash
npm install
npm run collect   # 3D 모델 내려받기 (처음 한 번, 시간이 걸립니다)
npm run dev       # 안내되는 주소를 브라우저로 엽니다
```

3D 모델 파일은 용량이 커서 저장소에 넣지 않습니다(`public/models/`, `data/raw/`). `npm run collect` 는 중간에 멈춰도 받은 파일부터 이어서 진행합니다. 받은 모델은 질감을 2048px WebP 로, 형상을 Draco 로 압축해 둡니다(전체 약 300MB).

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
| Esc | 메뉴 (지도, 전시 안내, 설정, 조작법), 살펴보기 닫기 |

화면 위 안내 바에서 박물관 이름을 누르면 그 박물관으로 바로 들어갑니다. 이름에 마우스를 올리면 주제와 유물 수가 보이고 "문 앞으로"를 골라 거리의 문 앞으로 갈 수도 있습니다. 지금 있는 박물관의 이름을 누르면 전시 안내가 열립니다.

오른쪽 위 미니맵은 거리에서는 박물관 지구를, 박물관 안에서는 지금 층의 평면도(전시실, 문, 계단, 엘리베이터, 출구, 유물 자리)를 보여 줍니다. 어느 쪽이든 누른 곳으로 이동하고, 평면도 위의 층 버튼으로 다른 층에 갑니다.

살펴보기 화면에서는 끌어서 돌리고 휠이나 두 손가락으로 확대·축소합니다. 지도에서는 다섯 박물관의 문 앞으로 바로 가거나 입장할 수 있고, 전시 안내에서는 층과 전시실을 골라 이동합니다. 설정에서 그래픽 품질(낮음·보통·높음), 환경음 크기, 둘러보기 감도, 이동 방식을 바꿉니다.

## 구조

- `src/data/museums.ts`: 박물관·층·전시실 정의. 층이나 전시실을 더하려면 이 자료만 고칩니다(박물관을 새로 더할 때는 `districtPlan.ts` 의 부지와 `facades.ts` 의 외관도 필요합니다). 유물은 `data/manifest.json` 에 있는 것만 배치하며, 유물이 없는 방은 준비 중으로 표시합니다.
- `src/world/districtPlan.ts`, `plan.ts`: 거리와 실내의 배치·충돌·상호작용 지점을 계산합니다(화면 없이 테스트 가능).
- `src/world/district.ts`, `facades.ts`, `interior.ts`, `kit.ts`: 계획을 3D 화면으로 만듭니다. 실내는 들어간 박물관만 만들고, 유물 모델은 가까운 것부터 불러옵니다.
- `src/ui/`: 시작 화면, HUD, 메뉴(지도·전시 안내·설정), 살펴보기, 출처와 라이선스 페이지(`credits/index.html`, `src/credits-page.ts`).

## 명령

| 명령 | 하는 일 |
| --- | --- |
| `npm run dev` | 개발 서버 |
| `npm run build` | 매니페스트 검증, 타입 검사, 빌드 |
| `npm test` | 테스트 |
| `npm run collect` | 스미스소니언·국가유산청 모델을 받고 `data/manifest.json` 을 씁니다 |
| `npm run optimize` | 압축 전에 받아 둔 스미스소니언 모델을 압축합니다(원본은 `data/raw/si-original/` 로 옮깁니다) |
| `npm run upload` | 모델을 Vercel Blob 저장소에 올립니다(`BLOB_READ_WRITE_TOKEN` 필요) |
| `npm run validate` | 모든 유물에 라이선스와 출처 표기가 있는지 검사합니다 |
| `npm run credits` | `data/manifest.json` 으로 `CREDITS.md` 를 다시 만듭니다 |
| `npm run assets` | 거리·건물·조경 에셋(`public/street/`)을 Blender 로 다시 만듭니다(Blender 5.2 필요) |
| `npm run shots` | 고정된 자리에서 화면을 찍어 `shots/` 에 둡니다(에셋을 바꾸기 전후 비교용, 개발 서버와 Chrome 필요) |

## 거리·건물·조경 에셋

거리의 바닥·벽 재질, 나무와 풀, 하늘, 둘레 건물의 외벽, 박물관 외관의 기둥·처마 같은 부품, 실내의 조명 기구·문틀은 `public/street/` 에 있습니다. 모두 이 저장소의 Blender 스크립트(`scripts/blender/`)가 계산해서 만든 것이고, 외부 사진·텍스처·모델은 쓰지 않았습니다. 유물 모델과 달리 이용조건이 붙지 않습니다.

- 다시 만들기: `npm run assets`. Blender 5.2 가 `blender` 명령으로 실행되어야 합니다. 하늘은 Cycles 로 대기와 볼륨 구름을 8K 로 렌더하므로 그 단계만 20분쯤 걸립니다(하늘만 다시 만들려면 `blender -b -P scripts/blender/sky.py -- public/street`). 결과가 바뀌면 `npm test` 가 용량 한도(폴더 25MB, 텍스처 한 장 1.5MB)를 검사합니다.
- `public/street/` 는 git 에 들어가고 사이트와 함께 배포됩니다(약 13MB). Vercel Blob 에는 올리지 않습니다. Blob 은 유물 모델 전용입니다.
- 에셋을 받지 못하면 콘솔에 경고를 남기고 코드로 그린 단순한 모습으로 보입니다. 사이트는 그대로 동작합니다.
- 화면 부담은 거리에서 보통 품질 기준 그리기 호출 180회, 삼각형 120만 개 이하로 맞췄습니다. 부품을 더할 때는 `npm run shots` 가 출력하는 수치로 확인합니다.

## 유물 데이터 저장과 배포

유물 데이터는 "목록"과 "모델 파일"로 나누어 서로 다른 곳에 둡니다. 목록은 용량이 작고 라이선스 검사의 대상이라 git 에 넣고, 모델 파일은 용량이 커서(전체 약 300MB) git 밖의 파일 저장소에 둡니다.

| 무엇 | 어디에 있나 | git | 배포되는 곳 |
| --- | --- | --- | --- |
| 유물 목록 `data/manifest.json` | 저장소 | 포함 | 빌드할 때 사이트 코드에 묶여 Vercel 로 나갑니다 |
| 한국어 번역 `data/translations.ko.json` | 저장소 | 포함 | 위와 같음 |
| 출처 목록 `CREDITS.md` | 저장소 | 포함 | 저장소 문서(`npm run credits` 로 생성) |
| 모델 파일 `public/models/` | 로컬 | 제외 | Vercel Blob 저장소 `museum-models` |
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

스미스소니언 유물의 한국어 제목·설명과 소장처 이름은 `data/translations.ko.json` 에 따로 두고, 화면에 낼 때 목록과 합칩니다(`src/data/catalog.ts`).

### 모델 파일

모델은 모두 GLB 이고, 수집 단계에서 질감을 2048px WebP 로, 형상을 Draco 로 압축한 것만 씁니다. 로컬에서는 `public/models/si/`, `public/models/khs/` 에 놓이며 목록의 `model` 경로와 그대로 대응합니다. `data/raw/` 에는 출처 API 응답 캐시와 압축 전 원본이 남는데, 다시 받을 수 있는 중간 산출물입니다.

### 배포

```
출처 (스미스소니언 Open Access, 공공데이터포털)
   │  npm run collect  (이용조건 판정, 내려받기, 압축)
   ├─ data/manifest.json ── git push ──▶ GitHub main ──▶ Vercel 프로젝트 3d-museum (사이트)
   └─ public/models/*.glb ── npm run upload ──▶ Vercel Blob 저장소 museum-models (모델)
```

- **사이트**: Vercel 프로젝트 `3d-museum` 에 있습니다. GitHub `main` 에 push 하면 프로덕션으로 배포되고, 빌드는 `npm run validate` 를 먼저 거치므로 라이선스·출처 정보가 빠진 유물이 있으면 배포되지 않습니다.
- **모델**: Vercel Blob 저장소 `museum-models` 에 공개 접근으로 올립니다. `npm run upload` 는 목록에 있는 모델만, 로컬과 같은 `models/...` 경로로 올리고, 이미 올라가 있고 크기가 같은 파일은 건너뜁니다(`--all` 로 전부 다시 올림). `BLOB_READ_WRITE_TOKEN` 이 필요하며 `.env.local` 에 두고 커밋하지 않습니다.
- **둘을 잇는 값**: 사이트는 환경 변수 `VITE_MODEL_BASE_URL` 뒤에 목록의 `model` 경로를 붙여 모델을 불러옵니다(`src/data/modelUrl.ts`). Vercel 프로젝트에는 Blob 저장소 주소를 넣어 두었고, 비워 두면 같은 사이트의 `public/models/` 를 쓰므로 로컬 개발에서는 설정이 필요 없습니다. 이 값은 빌드할 때 들어가므로 바꾸면 다시 배포해야 합니다.
- **유물이 바뀌었을 때**: `npm run collect` → `npm run credits` → `npm run upload` 를 실행한 뒤 `data/manifest.json` 과 `CREDITS.md` 를 push 합니다. 모델을 먼저 올려야 새 목록이 배포됐을 때 파일이 없는 유물이 생기지 않습니다.
- **지울 때**: `npm run upload` 는 올리기만 합니다. 목록에서 빠진 유물의 모델은 Blob 저장소에서 직접 지워야 합니다.
- **한도**: Vercel Hobby 요금제는 Blob 저장 1GB, 월 전송 10GB 까지입니다. 넘으면 과금되지 않고 30일간 Blob 을 쓸 수 없게 되므로 압축을 거치지 않은 모델은 올리지 않습니다.
- Blob 저장소의 파일 주소는 문서에 싣거나 따로 공유하지 않습니다(아래 "공개 중에 지킬 것").

## 저작권과 출처 표기

- **싣는 기준**: 3D 파일의 이용조건이 CC0 로 표시된 스미스소니언 자료와, 공공데이터포털에 공공누리 제1유형(출처표시)으로 개방된 국가유산청 자료만 싣습니다. 이용조건이 없거나 권리 표기에 제한이 있는 자료는 수집 단계에서 뺍니다.
- **표기 위치**: 유물마다 살펴보기 화면에 소장처·출처·라이선스·원본 링크가 나오고, 전체 목록은 사이트의 "출처와 라이선스" 페이지(`/credits/`)와 [CREDITS.md](CREDITS.md) 에 있습니다.
- **검사**: `npm run validate` 가 라이선스·출처 표기·근거가 빠진 유물이 하나라도 있으면 실패하며, 빌드 전에 항상 실행됩니다.
- **변경 사항**: 국가유산청 모델은 화면에 맞게 형식(GLB)과 용량을 바꿨고, 스미스소니언 모델은 질감 크기와 압축 방식만 바꿔 용량을 줄였습니다. 유물 설명의 한국어는 원문을 옮긴 것이며, 원문 제목을 함께 보여 줍니다.
- **공개 중에 지킬 것**: 이 사이트는 외부에서 열 수 있는 주소로 배포되어 있습니다.
  - 유물별 출처·라이선스·원본 링크와 "공식 서비스가 아니다"라는 안내 문구를 지우지 않습니다. 공공누리 제1유형은 출처 표시가 이용 조건이고, 두 출처 모두 기관이 후원·보증하는 것처럼 보이게 하는 것을 금지합니다.
  - 모델 파일 주소(Vercel Blob)만 따로 공유하지 않고 사이트 주소를 공유합니다. 파일 주소를 직접 열면 출처 표시 없이 파일만 받게 됩니다.
  - 광고·판매 같은 상업적 이용으로 바꾸려면 먼저 다시 검토합니다. CC0 는 저작권만 포기한 것이라 실존 인물 유물의 초상 관련 권리와 상표권은 별개입니다.
- **이용조건 다시 확인하기**: 출처에서 조건을 바꾸거나 자료를 내릴 수 있습니다. `npm run collect` 는 받아 둔 응답을 재사용하므로, 다시 확인하려면 `node scripts/collect/smithsonian.mjs --refresh && node scripts/collect/khs.mjs --refresh` 를 실행한 뒤 `npm run credits` 로 목록을 갱신합니다. 유물마다 표시되는 확인일은 이용조건을 실제로 조회한 날짜입니다.
- AI 도구가 따를 규칙은 [CLAUDE.md](CLAUDE.md) 에 같은 내용으로 적어 두었습니다.

소프트웨어는 [three.js](https://threejs.org) (MIT) 를 씁니다.
