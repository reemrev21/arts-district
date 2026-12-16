// 도슨트 대본: 박물관마다 코스(처음 인사, 정류장들, 마무리)와 그 검사.
import { ALL_MUSEUMS, type MuseumId } from '../data/museums';
import type { Artifact } from '../data/types';
import { lang, type Lang } from '../i18n/lang';

export interface DocentStop {
  id: string;
  lines: string[];
}
export interface DocentCourse {
  intro: string[];
  stops: DocentStop[];
  outro: string[];
}
export type DocentScript = Record<MuseumId, DocentCourse>;

/** 한 문장의 글자 수 한도(목표는 80자 안팎) */
export const MAX_LINE = 90;
/** 영어 대본의 한 문장 글자 수 한도. 같은 말이 한국어보다 두 배쯤 길다 */
export const MAX_LINE_EN = 180;
export const MIN_STOPS = 4;
export const MAX_STOPS = 14;
/** 코스 예상 시간 한도(1배속, 초) */
export const MAX_SECONDS = 300;
/** 공백을 뺀 글자 기준 */
export const CHARS_PER_SECOND = 6.5;
/** 영어 대본의 읽는 속도(공백을 뺀 글자 기준) */
export const CHARS_PER_SECOND_EN = 14;

/** 대본 언어마다 다른 문장 길이 한도와 읽는 속도 */
export interface DocentPacing {
  maxLine: number;
  charsPerSecond: number;
}
export const PACING: Record<Lang, DocentPacing> = {
  ko: { maxLine: MAX_LINE, charsPerSecond: CHARS_PER_SECOND },
  en: { maxLine: MAX_LINE_EN, charsPerSecond: CHARS_PER_SECOND_EN },
};
/** 문장 사이 쉼(초) */
export const LINE_GAP = 0.35;
/** 정류장 마지막 문장 뒤 쉼(초) */
export const STOP_PAUSE = 1;
/** 정류장 하나의 이동·다가가기 예상 시간(초) */
export const MOVE_SECONDS = 6;

/** 한 문장을 읽는 시간(초). 최소 1.2초. pace 를 주지 않으면 이 페이지의 언어로 잰다 */
export function lineSeconds(text: string, rate = 1, pace: DocentPacing = PACING[lang]): number {
  const chars = text.replace(/\s/g, '').length;
  return Math.max(1.2, chars / pace.charsPerSecond / rate);
}

/** 코스 전체 예상 시간(초, 1배속): 모든 문장 + 문장 사이 쉼 + 정류장마다 MOVE_SECONDS + STOP_PAUSE */
export function courseSeconds(course: DocentCourse, pace: DocentPacing = PACING[lang]): number {
  const lines = [...course.intro, ...course.stops.flatMap((s) => s.lines), ...course.outro];
  const reading = lines.reduce((sum, line) => sum + lineSeconds(line, 1, pace), 0);
  const gaps = Math.max(0, lines.length - 1) * LINE_GAP;
  return reading + gaps + course.stops.length * (MOVE_SECONDS + STOP_PAUSE);
}

/** 처음 안내에 보여 줄 분(반올림, 최소 1) */
export function courseMinutes(course: DocentCourse, pace: DocentPacing = PACING[lang]): number {
  return Math.max(1, Math.round(courseSeconds(course, pace) / 60));
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** 문장 배열을 검사해 오류를 errors 에 더한다. 문자열만 걸러 돌려준다. */
function checkLines(lines: unknown, where: string, errors: string[], needOne: boolean, maxLine: number): string[] {
  if (!Array.isArray(lines)) {
    errors.push(`${where}: 문장 목록이 배열이 아닙니다`);
    return [];
  }
  if (needOne && lines.length === 0) errors.push(`${where}: 문장이 한 개 이상 있어야 합니다`);
  const ok: string[] = [];
  lines.forEach((line, i) => {
    if (typeof line !== 'string') errors.push(`${where}: ${i + 1}번째 문장이 문자열이 아닙니다`);
    else if (line.trim() === '') errors.push(`${where}: ${i + 1}번째 문장이 비어 있습니다`);
    else if (line.length > maxLine) errors.push(`${where}: ${i + 1}번째 문장이 ${maxLine}자를 넘습니다 (${line.length}자)`);
    else ok.push(line);
  });
  return ok;
}

/**
 * 번역한 대본(other)이 원래 대본(base)과 같은 정류장을 같은 차례로 도는지 본다. 오류 메시지 목록, 빈 배열이면 통과.
 * 번역 대본에는 원래 대본에 없는 유물이 들어갈 수 없다.
 */
export function sameCourses(base: unknown, other: unknown): string[] {
  if (!isObject(base) || !isObject(other)) return ['도슨트 대본이 객체가 아닙니다'];
  const errors: string[] = [];
  const ids = (course: unknown) =>
    isObject(course) && Array.isArray(course.stops) ? course.stops.map((stop: unknown) => (isObject(stop) ? String(stop.id) : '')) : null;
  for (const key of new Set([...Object.keys(base), ...Object.keys(other)])) {
    const a = ids(base[key]);
    const b = ids(other[key]);
    if (!a || !b) errors.push(`${key}: 한쪽 대본에만 있는 코스입니다`);
    else if (a.join('\n') !== b.join('\n')) errors.push(`${key}: 정류장이 원래 대본과 다릅니다 (${a.length}점 / ${b.length}점)`);
  }
  return errors;
}

/** 도슨트 검사에 쓰는 그림의 칸 */
export interface DocentPainting {
  id: string;
  place: string;
  description?: string;
  facts?: [string, string][];
}

/**
 * 오류 메시지 목록. 빈 배열이면 통과.
 * paintings: 그림 목록. 주면 회화관(그림을 거는 박물관)의 코스도 검사한다. 그 정류장은 그림 목록에 있고 그 박물관의 방에 걸린 그림이어야 한다.
 * 주지 않으면(그림을 모으지 않은 저장소) 회화관은 보지 않는다.
 * pace: 대본 언어의 문장 길이 한도와 읽는 속도. 기본은 한국어 대본의 값이다.
 */
export function validateDocent(
  script: unknown,
  manifest: Pick<Artifact, 'id' | 'floor' | 'description' | 'facts'>[],
  paintings?: DocentPainting[],
  pace: DocentPacing = PACING.ko,
): string[] {
  const errors: string[] = [];
  if (!isObject(script)) return ['도슨트 대본이 객체가 아닙니다'];
  const byId = new Map(manifest.map((a) => [a.id, a]));
  const paintingById = new Map((paintings ?? []).map((one) => [one.id, one]));

  for (const museum of ALL_MUSEUMS) {
    if (museum.paintings && !paintings) continue;
    const places = new Set(museum.floors.flatMap((floor) => floor.rooms.map((room) => room.place)));
    const course = script[museum.id];
    if (!isObject(course)) {
      errors.push(`${museum.id}: 코스가 없습니다`);
      continue;
    }
    const intro = checkLines(course.intro, `${museum.id} › intro`, errors, true, pace.maxLine);
    const outro = checkLines(course.outro, `${museum.id} › outro`, errors, true, pace.maxLine);

    if (!Array.isArray(course.stops)) {
      errors.push(`${museum.id}: stops 가 배열이 아닙니다`);
      continue;
    }
    const n = course.stops.length;
    if (n < MIN_STOPS || n > MAX_STOPS) errors.push(`${museum.id}: 정류장은 ${MIN_STOPS}~${MAX_STOPS}점이어야 합니다 (${n}점)`);

    const seen = new Set<string>();
    const stops: DocentStop[] = [];
    course.stops.forEach((stop: unknown, i: number) => {
      if (!isObject(stop) || typeof stop.id !== 'string') {
        errors.push(`${museum.id} › ${i + 1}번째 정류장: id 가 없습니다`);
        return;
      }
      const id = stop.id;
      const where = `${museum.id} › ${id}`;
      const item = byId.get(id);
      if (museum.paintings) {
        const picture = paintingById.get(id);
        if (!picture) errors.push(`${where}: 그림 목록에 없는 그림입니다`);
        else {
          if (!places.has(picture.place)) errors.push(`${where}: 회화관에 걸린 그림이 아닙니다`);
          const described = typeof picture.description === 'string' && picture.description.trim() !== '';
          if (!described && !(Array.isArray(picture.facts) && picture.facts.length > 0)) errors.push(`${where}: 설명도 facts 도 없는 그림입니다`);
        }
      } else if (!item) errors.push(`${where}: 매니페스트에 없는 유물입니다`);
      else {
        if (item.floor !== museum.source) errors.push(`${where}: 이 박물관의 유물이 아닙니다`);
        const hasDescription = typeof item.description === 'string' && item.description.trim() !== '';
        if (!hasDescription && !(Array.isArray(item.facts) && item.facts.length > 0)) {
          errors.push(`${where}: 설명도 facts 도 없는 유물입니다`);
        }
      }
      if (seen.has(id)) errors.push(`${where}: 같은 유물이 두 번 나옵니다`);
      seen.add(id);
      const lines = checkLines(stop.lines, where, errors, true, pace.maxLine);
      stops.push({ id, lines });
    });

    const seconds = courseSeconds({ intro, stops, outro }, pace);
    if (seconds > MAX_SECONDS) {
      errors.push(`${museum.id}: 예상 시간이 ${MAX_SECONDS}초를 넘습니다 (${Math.round(seconds)}초)`);
    }
  }
  return errors;
}
