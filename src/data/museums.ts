// 박물관 지구의 구성: 박물관 → 층 → 전시실. 건물과 화면은 모두 이 자료에서 만들어진다.
// 유물은 매니페스트의 분류(floor)와 소장처(room), 제목으로 전시실에 나뉜다. 여기에 유물을 지어내지 않는다.
import { t } from '../i18n/lang';
import type { FloorNo } from './types';

/** 박물관 지구에 부지가 있는 박물관 */
export type DistrictId = 'cosmos' | 'natura' | 'atelier' | 'archive' | 'heritage';
/** 실내가 있는 모든 박물관. salon(회화관)은 예술의 거리 끝에 있고 지구에는 부지가 없다. */
export type MuseumId = DistrictId | 'salon';
/** 전시 방식: mixed 는 벽면 전시와 독립 받침대·유리 진열장을 섞는다. large 는 대형 유물용 낮은 단. hung 은 벽에 거는 그림. */
export type DisplayMode = 'mixed' | 'vitrine' | 'large' | 'hung';

export interface RoomMatch {
  /** 매니페스트의 room 값 */
  rooms?: string[];
  /** 원문 제목에 대한 정규식 */
  title?: string;
}
export interface RoomDef {
  /** 평면 틀에서 이 전시실이 차지하는 자리 */
  slot: string;
  title: string;
  subtitle?: string;
  /** 없으면 유물을 두지 않는 방 (홀, 쉼터). 같은 조건을 가진 방끼리는 유물을 고르게 나눈다. */
  match?: RoomMatch;
  /** 어느 조건에도 맞지 않은 유물을 받는다 */
  rest?: boolean;
  display?: DisplayMode;
  /** 그림 방: 그림 목록(data/paintings.json)의 place 값. 이 자리의 그림을 벽에 건다. */
  place?: string;
  /** 유물이 없는 방에 붙이는 안내문 */
  note?: string;
}
export interface FloorDef {
  title: string;
  rooms: RoomDef[];
  /** 아래층에서 뚫려 올라온 자리 (바닥이 없다) */
  voids?: string[];
}
export interface MuseumDef {
  id: MuseumId;
  no: string;
  name: string;
  /** 주제를 적은 이름 (화면 언어) */
  title: string;
  /** 주제 한 줄 */
  theme: string;
  /** 건축 설명 */
  architecture: string;
  /** 매니페스트의 분류 번호 (이전 단일 건물의 층). 그림만 거는 박물관에는 없다. */
  source?: FloorNo;
  /** 유물 대신 그림 목록의 그림을 거는 박물관 */
  paintings?: boolean;
  floors: FloorDef[];
}

const NMNH = (dept: string) => `NMNH - ${dept}`;
const PALEO: RoomMatch = { rooms: [NMNH('Paleobiology Dept.')] };
const INVERT: RoomMatch = { rooms: [NMNH('Invertebrate Zoology Dept.')] };
const DRESS: RoomMatch = { title: 'apron|dress|gym|shirtwaist|skirt' };

/** 지구의 박물관: 부지와 유물 분류가 있다 */
export type DistrictMuseum = MuseumDef & { id: DistrictId; source: FloorNo };

export const MUSEUMS: DistrictMuseum[] = [
  {
    id: 'heritage',
    no: '01',
    name: 'HERITAGE',
    title: t('한국 국가유산관', 'Korean Heritage'),
    theme: t('궁궐과 제례 건축의 실측 모델', 'Measured models of palace and ritual architecture'),
    architecture: t('한옥의 현대적 재해석 · 목재, 석재', 'A modern take on the hanok · wood, stone'),
    source: 1,
    floors: [
      {
        title: t('궁궐', 'Palaces'),
        rooms: [
          { slot: 'hall', title: t('마루', 'Maru Hall'), subtitle: t('안마당을 내다보는 곳', 'Looking out on the courtyard') },
          { slot: 'court', title: t('안마당', 'Courtyard'), subtitle: t('하늘이 열린 뜰', 'A yard open to the sky') },
          { slot: 'gW', title: t('경복궁과 창덕궁', 'Gyeongbokgung and Changdeokgung'), subtitle: t('국가유산청 실측 모델', 'Measured models from the Korea Heritage Service'), match: { rooms: ['경복궁', '창덕궁'] }, display: 'large' },
          { slot: 'gE', title: t('창경궁', 'Changgyeonggung'), subtitle: t('국가유산청 실측 모델', 'Measured models from the Korea Heritage Service'), match: { rooms: ['창경궁'] }, display: 'large' },
          { slot: 'gN', title: t('뒤뜰 마루', 'Back Garden Hall'), subtitle: t('쉬어 가는 곳', 'A place to rest'), note: t('안마당을 바라보며 쉬어 가는 자리입니다.', 'A place to rest with a view of the courtyard.') },
        ],
      },
      {
        title: t('제례와 배움, 도성', 'Rites, Learning and the Capital'),
        voids: ['court'],
        rooms: [
          { slot: 'hall', title: t('윗마루', 'Upper Maru Hall'), subtitle: t('안마당을 내려다보는 곳', 'Looking down on the courtyard') },
          { slot: 'gW', title: t('종묘와 사직단', 'Jongmyo and Sajikdan'), subtitle: t('국가유산청 실측 모델', 'Measured models from the Korea Heritage Service'), match: { rooms: ['종묘', '사직단'] }, display: 'large' },
          { slot: 'gE', title: t('성균관', 'Seonggyungwan'), subtitle: t('국가유산청 실측 모델', 'Measured models from the Korea Heritage Service'), match: { rooms: ['성균관'] }, display: 'large' },
          { slot: 'gN', title: t('도성과 사찰', 'The Capital and a Temple'), subtitle: t('흥인지문, 불국사', 'Heunginjimun, Bulguksa'), rest: true, display: 'large' },
        ],
      },
    ],
  },
  {
    id: 'atelier',
    no: '02',
    name: 'ATELIER',
    title: t('세계 예술관', 'World Art'),
    theme: t('아시아·아프리카 미술, 디자인, 초상과 조각', 'Asian and African art, design, portraits and sculpture'),
    architecture: t('미니멀 현대 미술관 · 밝은 석재, 콘크리트', 'A minimal modern gallery · pale stone, concrete'),
    source: 3,
    floors: [
      {
        title: t('세계의 미술과 디자인', 'World Art and Design'),
        rooms: [
          { slot: 'corridor', title: t('긴 회랑', 'Long Corridor'), subtitle: t('전시실을 잇는 길', 'The way between the galleries') },
          { slot: 'gA', title: t('아시아 미술', 'Asian Art'), subtitle: t('국립아시아미술관', 'National Museum of Asian Art'), match: { rooms: ['National Museum of Asian Art'] } },
          { slot: 'gB', title: t('디자인', 'Design'), subtitle: t('쿠퍼 휴잇 디자인박물관', 'Cooper Hewitt, Smithsonian Design Museum'), match: { rooms: ['Cooper Hewitt, Smithsonian Design Museum'] } },
          { slot: 'gC', title: t('아프리카 미술', 'African Art'), subtitle: t('국립아프리카미술관', 'National Museum of African Art'), match: { rooms: ['National Museum of African Art'] } },
        ],
      },
      {
        title: t('초상과 조각', 'Portraits and Sculpture'),
        rooms: [
          { slot: 'corridor', title: t('긴 회랑', 'Long Corridor'), subtitle: t('전시실을 잇는 길', 'The way between the galleries') },
          { slot: 'gA', title: t('초상', 'Portraits'), subtitle: t('국립초상화미술관', 'National Portrait Gallery'), match: { rooms: ['National Portrait Gallery'] } },
          { slot: 'gB', title: t('미국 미술', 'American Art'), subtitle: t('스미스소니언 미국미술관', 'Smithsonian American Art Museum'), rest: true },
        ],
      },
    ],
  },
  {
    id: 'archive',
    no: '03',
    name: 'ARCHIVE',
    title: t('미국 역사관', 'American History'),
    theme: t('발명과 산업, 일상의 옷, 스포츠와 기억', 'Invention and industry, everyday clothing, sports and memory'),
    architecture: t('현대적 고전주의 · 석재, 기둥', 'Modern classicism · stone, columns'),
    source: 2,
    floors: [
      {
        title: t('발명과 일상', 'Invention and Everyday Life'),
        rooms: [
          { slot: 'hall', title: t('중앙 홀', 'Central Hall'), subtitle: t('기둥이 늘어선 가운데 길', 'A central aisle lined with columns') },
          {
            slot: 'gW',
            title: t('발명과 산업', 'Invention and Industry'),
            subtitle: t('전신, 전기, 농기구', 'Telegraphy, electricity, farm tools'),
            match: { title: 'telegraph|motor|battery|induction|galvanometer|plow|knife' },
          },
          { slot: 'gE', title: t('일상의 옷 Ⅰ', 'Everyday Clothing Ⅰ'), subtitle: t('입고 일하고 배우던 옷', 'Clothes worn for work and school'), match: DRESS },
          { slot: 'gR', title: t('나라의 기억', 'Memory of a Nation'), subtitle: t('사람과 사건이 남긴 물건', 'Objects left by people and events'), rest: true },
        ],
      },
      {
        title: t('스포츠와 문화', 'Sports and Culture'),
        rooms: [
          { slot: 'hall', title: t('윗층 홀', 'Upper Hall'), subtitle: t('기둥이 늘어선 가운데 길', 'A central aisle lined with columns') },
          { slot: 'gW', title: t('스포츠와 문화', 'Sports and Culture'), subtitle: t('야구, 스케이트보드, 음악', 'Baseball, skateboarding, music'), match: { title: 'baseball|jersey|skateboard|cowbell' } },
          { slot: 'gE', title: t('일상의 옷 Ⅱ', 'Everyday Clothing Ⅱ'), subtitle: t('입고 일하고 배우던 옷', 'Clothes worn for work and school'), match: DRESS },
        ],
      },
    ],
  },
  {
    id: 'natura',
    no: '04',
    name: 'NATURA',
    title: t('자연사관', 'Natural History'),
    theme: t('화석, 바다 생물, 식물과 동물 표본', 'Fossils, sea life, plant and animal specimens'),
    architecture: t('유기적 건축 · 석재, 목재', 'Organic architecture · stone, wood'),
    source: 4,
    floors: [
      {
        title: t('고생물', 'Paleobiology'),
        rooms: [
          { slot: 'nave', title: t('생명의 긴 복도', 'The Long Hall of Life'), subtitle: t('지질 시대를 걷는 길', 'A walk through geologic time') },
          { slot: 'bW1', title: t('고생물 Ⅰ', 'Paleobiology Ⅰ'), subtitle: t('화석 표본', 'Fossil specimens'), match: PALEO },
          { slot: 'bE1', title: t('고생물 Ⅱ', 'Paleobiology Ⅱ'), subtitle: t('화석 표본', 'Fossil specimens'), match: PALEO },
          { slot: 'bW2', title: t('고생물 Ⅲ', 'Paleobiology Ⅲ'), subtitle: t('화석 표본', 'Fossil specimens'), match: PALEO },
          { slot: 'bE2', title: t('고생물 Ⅳ', 'Paleobiology Ⅳ'), subtitle: t('화석 표본', 'Fossil specimens'), match: PALEO },
        ],
      },
      {
        title: t('바다의 무척추동물', 'Marine Invertebrates'),
        voids: ['nave'],
        rooms: [
          { slot: 'bW1', title: t('무척추동물 Ⅰ', 'Invertebrates Ⅰ'), subtitle: t('산호, 조개, 갑각류', 'Corals, shells, crustaceans'), match: INVERT, display: 'vitrine' },
          { slot: 'bE1', title: t('무척추동물 Ⅱ', 'Invertebrates Ⅱ'), subtitle: t('산호, 조개, 갑각류', 'Corals, shells, crustaceans'), match: INVERT, display: 'vitrine' },
          { slot: 'bW2', title: t('무척추동물 Ⅲ', 'Invertebrates Ⅲ'), subtitle: t('산호, 조개, 갑각류', 'Corals, shells, crustaceans'), match: INVERT, display: 'vitrine' },
          { slot: 'bE2', title: t('무척추동물 Ⅳ', 'Invertebrates Ⅳ'), subtitle: t('산호, 조개, 갑각류', 'Corals, shells, crustaceans'), match: INVERT, display: 'vitrine' },
        ],
      },
      {
        title: t('식물과 동물', 'Plants and Animals'),
        voids: ['nave'],
        rooms: [
          { slot: 'bW1', title: t('식물', 'Plants'), subtitle: t('식물학부 표본', 'Specimens from the Botany Dept.'), match: { rooms: [NMNH('Botany Dept.')] } },
          { slot: 'bW2', title: t('곤충', 'Insects'), subtitle: t('곤충학부 표본', 'Specimens from the Entomology Dept.'), match: { rooms: [NMNH('Entomology Dept.')] }, display: 'vitrine' },
          {
            slot: 'bE1',
            title: t('척추동물', 'Vertebrates'),
            subtitle: t('어류, 양서파충류, 포유류', 'Fishes, amphibians and reptiles, mammals'),
            match: {
              rooms: [
                NMNH('Vertebrate Zoology - Fishes Division'),
                NMNH('Vertebrate Zoology - Herpetology Division'),
                NMNH('Vertebrate Zoology - Mammals Division'),
              ],
            },
          },
          { slot: 'bE2', title: t('교육 표본', 'Education Specimens'), subtitle: t('교육·대외협력 자료', 'Education and outreach collections'), rest: true },
        ],
      },
    ],
  },
  {
    id: 'cosmos',
    no: '05',
    name: 'COSMOS',
    title: t('우주·과학관', 'Space & Science'),
    theme: t('우주 탐사와 엑스선으로 본 우주', 'Space exploration and the universe in X-rays'),
    architecture: t('곡선형 미래 건축 · 콘크리트, 금속, 유리', 'Curved futuristic architecture · concrete, metal, glass'),
    source: 5,
    floors: [
      {
        title: t('우주 탐사', 'Space Exploration'),
        rooms: [
          {
            slot: 'hall',
            title: t('우주 탐사', 'Space Exploration'),
            subtitle: t('달에 다녀온 사령선과 우주왕복선', 'A command module that went to the Moon, and a space shuttle'),
            match: { rooms: ['National Air and Space Museum'] },
            display: 'large',
          },
        ],
      },
      {
        title: t('엑스선으로 본 우주', 'The Universe in X-rays'),
        voids: ['hall'],
        rooms: [
          {
            slot: 'gW',
            title: t('초신성의 잔해', 'Supernova Remnants'),
            subtitle: t('별이 폭발한 자리', 'Where stars exploded'),
            match: { title: 'Supernova|Nebula|IC 443|Pulsar' },
          },
          { slot: 'gE', title: t('별과 관측선', 'Stars and the Observatory'), subtitle: t('찬드라 엑스선 관측선이 본 별', 'Stars seen by the Chandra X-ray Observatory'), rest: true },
          {
            slot: 'gN',
            title: t('관측 라운지', 'Observation Lounge'),
            subtitle: t('쉬어 가는 곳', 'A place to rest'),
            note: t('새 전시를 준비하고 있습니다. 이용조건이 확인된 공개 3D 자료만 더합니다.', 'A new exhibition is in preparation. Only open 3D data with confirmed terms of use will be added.'),
          },
        ],
      },
    ],
  },
];

/**
 * 예술의 거리 끝의 회화관. 이름은 가상의 이름이다.
 * 방은 그림의 제작 연도와 갈래로 나눈다 (수집 스크립트가 data/painting-rooms.json 대로 자리 m1~m6 을 붙인다).
 */
export const SALON: MuseumDef = {
  id: 'salon',
  no: '06',
  name: 'SALON',
  title: t('회화관', 'Paintings'),
  theme: t('풍경과 정물, 벽에 건 그림', 'Landscapes and still lifes, hung on the walls'),
  architecture: t('살롱풍 전시실 · 짙은 벽, 나무 바닥', 'Salon-style rooms · dark walls, wooden floors'),
  paintings: true,
  floors: [
    {
      title: t('19세기의 풍경', '19th-Century Landscapes'),
      rooms: [
        { slot: 'hall', title: t('가운데 홀', 'Central Hall'), subtitle: t('전시실을 잇는 길', 'The way between the galleries') },
        { slot: 'gW', title: t('1870년 이전의 풍경', 'Landscapes before 1870'), subtitle: t('제작 연도 1869년까지', 'Made up to 1869'), place: 'm1', display: 'hung' },
        { slot: 'gE', title: t('1870~1889년의 풍경', 'Landscapes, 1870–1889'), subtitle: t('제작 연도 1870~1889년', 'Made 1870–1889'), place: 'm2', display: 'hung' },
        { slot: 'gN', title: t('1890년대의 풍경', 'Landscapes of the 1890s'), subtitle: t('제작 연도 1890~1899년', 'Made 1890–1899'), place: 'm3', display: 'hung' },
      ],
    },
    {
      title: t('20세기의 풍경과 정물', '20th-Century Landscapes and Still Lifes'),
      rooms: [
        { slot: 'hall', title: t('윗층 홀', 'Upper Hall'), subtitle: t('전시실을 잇는 길', 'The way between the galleries') },
        { slot: 'gW', title: t('1900년대의 풍경', 'Landscapes of the 1900s'), subtitle: t('제작 연도 1900~1909년', 'Made 1900–1909'), place: 'm4', display: 'hung' },
        { slot: 'gE', title: t('1910년 이후의 풍경', 'Landscapes from 1910 on'), subtitle: t('제작 연도 1910년부터', 'Made from 1910'), place: 'm5', display: 'hung' },
        { slot: 'gN', title: t('정물과 물가', 'Still Lifes and Waterside Views'), subtitle: t('정물, 바다와 강', 'Still lifes, seas and rivers'), place: 'm6', display: 'hung' },
      ],
    },
  ],
};

/** 실내가 있는 박물관 모두 (지구의 다섯 + 회화관) */
export const ALL_MUSEUMS: MuseumDef[] = [...MUSEUMS, SALON];

/** 회화관에 거는 그림 수: 방 나눔(`data/painting-rooms.json`)에서 회화관 방의 수만 더한다. 그림 목록을 받지 않고도 안내에 적을 수 있다 */
export function salonCount(rooms: { place: string; count: number }[]): number {
  const places = new Set(SALON.floors.flatMap((floor) => floor.rooms.map((room) => room.place)));
  return rooms.reduce((sum, one) => sum + (places.has(one.place) ? one.count : 0), 0);
}
/** 수를 적는 글: '유물 12점', '그림 3점' (영어 화면에서는 '12 artifacts', '1 painting') */
export const itemCount = (count: number, paintings = false): string =>
  t(`${paintings ? '그림' : '유물'} ${count}점`, `${count} ${paintings ? 'painting' : 'artifact'}${count === 1 ? '' : 's'}`);
/** 무엇인지 적지 않고 수만: '12점' (영어 화면에서는 '12 items') */
export const pieceCount = (count: number): string => t(`${count}점`, `${count} ${count === 1 ? 'item' : 'items'}`);
/** 층수: '2개 층' (영어 화면에서는 '2 floors') */
export const floorCount = (count: number): string => t(`${count}개 층`, `${count} ${count === 1 ? 'floor' : 'floors'}`);
/** 안내에 적는 수: 회화관은 그림, 나머지는 유물 */
export const countLabel = (museum: MuseumDef, count: number): string => itemCount(count, !!museum.paintings);

export const museumById = (id: string): MuseumDef | undefined => ALL_MUSEUMS.find((museum) => museum.id === id);
export const museumOf = (source: FloorNo): DistrictMuseum => MUSEUMS.find((museum) => museum.source === source)!;
/** 층 표시: 0 → '1F' */
export const floorLabel = (index: number): string => `${index + 1}F`;
export const roomKey = (floor: number, slot: string): string => `${floor}:${slot}`;

export interface AssignItem {
  id: string;
  floor: FloorNo;
  room: string;
  title: string;
}

/**
 * 한 박물관의 유물을 전시실에 나눈다. 돌려주는 Map 의 키는 roomKey(층, slot).
 * 모든 유물은 정확히 한 전시실에 들어간다: 조건에 맞는 방 → rest 방 → 유물이 있는 마지막 방.
 */
export function assignArtifacts(museum: MuseumDef, items: AssignItem[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const rooms = museum.floors.flatMap((floor, index) => floor.rooms.map((room) => ({ key: roomKey(index, room.slot), room })));
  for (const { key } of rooms) out.set(key, []);
  // 같은 조건을 가진 방을 한 묶음으로 본다.
  const groups = new Map<string, { match: RoomMatch; keys: string[]; ids: string[] }>();
  for (const { key, room } of rooms) {
    if (!room.match) continue;
    const id = JSON.stringify(room.match);
    if (!groups.has(id)) groups.set(id, { match: room.match, keys: [], ids: [] });
    groups.get(id)!.keys.push(key);
  }
  const matches = (match: RoomMatch, item: AssignItem) =>
    (!match.rooms || match.rooms.includes(item.room)) && (!match.title || new RegExp(match.title, 'i').test(item.title));
  const rest: string[] = [];
  for (const item of items) {
    if (item.floor !== museum.source) continue;
    const group = [...groups.values()].find((one) => matches(one.match, item));
    if (group) group.ids.push(item.id);
    else rest.push(item.id);
  }
  for (const group of groups.values()) {
    const per = Math.ceil(group.ids.length / group.keys.length);
    group.keys.forEach((key, index) => out.get(key)!.push(...group.ids.slice(index * per, (index + 1) * per)));
  }
  if (rest.length) {
    const target = rooms.find(({ room }) => room.rest) ?? [...rooms].reverse().find(({ room }) => room.match) ?? rooms[rooms.length - 1];
    out.get(target.key)!.push(...rest);
  }
  return out;
}

/** 그림 방에 그림을 나눈다: 방의 place 와 같은 자리의 그림을 목록 차례대로. 키는 roomKey(층, slot). */
export function assignPaintings(museum: MuseumDef, items: { id: string; place: string }[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  museum.floors.forEach((floor, index) => {
    for (const room of floor.rooms) {
      out.set(roomKey(index, room.slot), room.place ? items.filter((item) => item.place === room.place).map((item) => item.id) : []);
    }
  });
  return out;
}
