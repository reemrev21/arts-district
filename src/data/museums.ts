// 박물관 지구의 구성: 박물관 → 층 → 전시실. 건물과 화면은 모두 이 자료에서 만들어진다.
// 유물은 매니페스트의 분류(floor)와 소장처(room), 제목으로 전시실에 나뉜다. 여기에 유물을 지어내지 않는다.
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
  /** 한국어 이름 */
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
    title: '한국 국가유산관',
    theme: '궁궐과 제례 건축의 실측 모델',
    architecture: '한옥의 현대적 재해석 · 목재, 석재',
    source: 1,
    floors: [
      {
        title: '궁궐',
        rooms: [
          { slot: 'hall', title: '마루', subtitle: '안마당을 내다보는 곳' },
          { slot: 'court', title: '안마당', subtitle: '하늘이 열린 뜰' },
          { slot: 'gW', title: '경복궁과 창덕궁', subtitle: '국가유산청 실측 모델', match: { rooms: ['경복궁', '창덕궁'] }, display: 'large' },
          { slot: 'gE', title: '창경궁', subtitle: '국가유산청 실측 모델', match: { rooms: ['창경궁'] }, display: 'large' },
          { slot: 'gN', title: '뒤뜰 마루', subtitle: '쉬어 가는 곳', note: '안마당을 바라보며 쉬어 가는 자리입니다.' },
        ],
      },
      {
        title: '제례와 배움, 도성',
        voids: ['court'],
        rooms: [
          { slot: 'hall', title: '윗마루', subtitle: '안마당을 내려다보는 곳' },
          { slot: 'gW', title: '종묘와 사직단', subtitle: '국가유산청 실측 모델', match: { rooms: ['종묘', '사직단'] }, display: 'large' },
          { slot: 'gE', title: '성균관', subtitle: '국가유산청 실측 모델', match: { rooms: ['성균관'] }, display: 'large' },
          { slot: 'gN', title: '도성과 사찰', subtitle: '흥인지문, 불국사', rest: true, display: 'large' },
        ],
      },
    ],
  },
  {
    id: 'atelier',
    no: '02',
    name: 'ATELIER',
    title: '세계 예술관',
    theme: '아시아·아프리카 미술, 디자인, 초상과 조각',
    architecture: '미니멀 현대 미술관 · 밝은 석재, 콘크리트',
    source: 3,
    floors: [
      {
        title: '세계의 미술과 디자인',
        rooms: [
          { slot: 'corridor', title: '긴 회랑', subtitle: '전시실을 잇는 길' },
          { slot: 'gA', title: '아시아 미술', subtitle: '국립아시아미술관', match: { rooms: ['National Museum of Asian Art'] } },
          { slot: 'gB', title: '디자인', subtitle: '쿠퍼 휴잇 디자인박물관', match: { rooms: ['Cooper Hewitt, Smithsonian Design Museum'] } },
          { slot: 'gC', title: '아프리카 미술', subtitle: '국립아프리카미술관', match: { rooms: ['National Museum of African Art'] } },
        ],
      },
      {
        title: '초상과 조각',
        rooms: [
          { slot: 'corridor', title: '긴 회랑', subtitle: '전시실을 잇는 길' },
          { slot: 'gA', title: '초상', subtitle: '국립초상화미술관', match: { rooms: ['National Portrait Gallery'] } },
          { slot: 'gB', title: '미국 미술', subtitle: '스미스소니언 미국미술관', rest: true },
        ],
      },
    ],
  },
  {
    id: 'archive',
    no: '03',
    name: 'ARCHIVE',
    title: '미국 역사관',
    theme: '발명과 산업, 일상의 옷, 스포츠와 기억',
    architecture: '현대적 고전주의 · 석재, 기둥',
    source: 2,
    floors: [
      {
        title: '발명과 일상',
        rooms: [
          { slot: 'hall', title: '중앙 홀', subtitle: '기둥이 늘어선 가운데 길' },
          {
            slot: 'gW',
            title: '발명과 산업',
            subtitle: '전신, 전기, 농기구',
            match: { title: 'telegraph|motor|battery|induction|galvanometer|plow|knife' },
          },
          { slot: 'gE', title: '일상의 옷 Ⅰ', subtitle: '입고 일하고 배우던 옷', match: DRESS },
          { slot: 'gR', title: '나라의 기억', subtitle: '사람과 사건이 남긴 물건', rest: true },
        ],
      },
      {
        title: '스포츠와 문화',
        rooms: [
          { slot: 'hall', title: '윗층 홀', subtitle: '기둥이 늘어선 가운데 길' },
          { slot: 'gW', title: '스포츠와 문화', subtitle: '야구, 스케이트보드, 음악', match: { title: 'baseball|jersey|skateboard|cowbell' } },
          { slot: 'gE', title: '일상의 옷 Ⅱ', subtitle: '입고 일하고 배우던 옷', match: DRESS },
        ],
      },
    ],
  },
  {
    id: 'natura',
    no: '04',
    name: 'NATURA',
    title: '자연사관',
    theme: '화석, 바다 생물, 식물과 동물 표본',
    architecture: '유기적 건축 · 석재, 목재',
    source: 4,
    floors: [
      {
        title: '고생물',
        rooms: [
          { slot: 'nave', title: '생명의 긴 복도', subtitle: '지질 시대를 걷는 길' },
          { slot: 'bW1', title: '고생물 Ⅰ', subtitle: '화석 표본', match: PALEO },
          { slot: 'bE1', title: '고생물 Ⅱ', subtitle: '화석 표본', match: PALEO },
          { slot: 'bW2', title: '고생물 Ⅲ', subtitle: '화석 표본', match: PALEO },
          { slot: 'bE2', title: '고생물 Ⅳ', subtitle: '화석 표본', match: PALEO },
        ],
      },
      {
        title: '바다의 무척추동물',
        voids: ['nave'],
        rooms: [
          { slot: 'bW1', title: '무척추동물 Ⅰ', subtitle: '산호, 조개, 갑각류', match: INVERT, display: 'vitrine' },
          { slot: 'bE1', title: '무척추동물 Ⅱ', subtitle: '산호, 조개, 갑각류', match: INVERT, display: 'vitrine' },
          { slot: 'bW2', title: '무척추동물 Ⅲ', subtitle: '산호, 조개, 갑각류', match: INVERT, display: 'vitrine' },
          { slot: 'bE2', title: '무척추동물 Ⅳ', subtitle: '산호, 조개, 갑각류', match: INVERT, display: 'vitrine' },
        ],
      },
      {
        title: '식물과 동물',
        voids: ['nave'],
        rooms: [
          { slot: 'bW1', title: '식물', subtitle: '식물학부 표본', match: { rooms: [NMNH('Botany Dept.')] } },
          { slot: 'bW2', title: '곤충', subtitle: '곤충학부 표본', match: { rooms: [NMNH('Entomology Dept.')] }, display: 'vitrine' },
          {
            slot: 'bE1',
            title: '척추동물',
            subtitle: '어류, 양서파충류, 포유류',
            match: {
              rooms: [
                NMNH('Vertebrate Zoology - Fishes Division'),
                NMNH('Vertebrate Zoology - Herpetology Division'),
                NMNH('Vertebrate Zoology - Mammals Division'),
              ],
            },
          },
          { slot: 'bE2', title: '교육 표본', subtitle: '교육·대외협력 자료', rest: true },
        ],
      },
    ],
  },
  {
    id: 'cosmos',
    no: '05',
    name: 'COSMOS',
    title: '우주·과학관',
    theme: '우주 탐사와 엑스선으로 본 우주',
    architecture: '곡선형 미래 건축 · 콘크리트, 금속, 유리',
    source: 5,
    floors: [
      {
        title: '우주 탐사',
        rooms: [
          {
            slot: 'hall',
            title: '우주 탐사',
            subtitle: '달에 다녀온 사령선과 우주왕복선',
            match: { rooms: ['National Air and Space Museum'] },
            display: 'large',
          },
        ],
      },
      {
        title: '엑스선으로 본 우주',
        voids: ['hall'],
        rooms: [
          {
            slot: 'gW',
            title: '초신성의 잔해',
            subtitle: '별이 폭발한 자리',
            match: { title: 'Supernova|Nebula|IC 443|Pulsar' },
          },
          { slot: 'gE', title: '별과 관측선', subtitle: '찬드라 엑스선 관측선이 본 별', rest: true },
          {
            slot: 'gN',
            title: '관측 라운지',
            subtitle: '쉬어 가는 곳',
            note: '새 전시를 준비하고 있습니다. 이용조건이 확인된 공개 3D 자료만 더합니다.',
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
  title: '회화관',
  theme: '풍경과 정물, 벽에 건 그림',
  architecture: '살롱풍 전시실 · 짙은 벽, 나무 바닥',
  paintings: true,
  floors: [
    {
      title: '19세기의 풍경',
      rooms: [
        { slot: 'hall', title: '가운데 홀', subtitle: '전시실을 잇는 길' },
        { slot: 'gW', title: '1870년 이전의 풍경', subtitle: '제작 연도 1869년까지', place: 'm1', display: 'hung' },
        { slot: 'gE', title: '1870~1889년의 풍경', subtitle: '제작 연도 1870~1889년', place: 'm2', display: 'hung' },
        { slot: 'gN', title: '1890년대의 풍경', subtitle: '제작 연도 1890~1899년', place: 'm3', display: 'hung' },
      ],
    },
    {
      title: '20세기의 풍경과 정물',
      rooms: [
        { slot: 'hall', title: '윗층 홀', subtitle: '전시실을 잇는 길' },
        { slot: 'gW', title: '1900년대의 풍경', subtitle: '제작 연도 1900~1909년', place: 'm4', display: 'hung' },
        { slot: 'gE', title: '1910년 이후의 풍경', subtitle: '제작 연도 1910년부터', place: 'm5', display: 'hung' },
        { slot: 'gN', title: '정물과 물가', subtitle: '정물, 바다와 강', place: 'm6', display: 'hung' },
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
/** 안내에 적는 수: 회화관은 그림, 나머지는 유물 */
export const countLabel = (museum: MuseumDef, count: number): string => `${museum.paintings ? '그림' : '유물'} ${count}점`;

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
