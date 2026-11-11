// 도슨트 대본: 박물관마다 코스(처음 인사, 정류장들, 마무리)와 그 검사.
import { MUSEUMS, type MuseumId } from '../data/museums';
import type { Artifact } from '../data/types';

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
export const MIN_STOPS = 4;
export const MAX_STOPS = 14;
/** 코스 예상 시간 한도(1배속, 초) */
export const MAX_SECONDS = 300;
/** 공백을 뺀 글자 기준 */
export const CHARS_PER_SECOND = 6.5;
/** 문장 사이 쉼(초) */
export const LINE_GAP = 0.35;
/** 정류장 마지막 문장 뒤 쉼(초) */
export const STOP_PAUSE = 1;
/** 정류장 하나의 이동·다가가기 예상 시간(초) */
export const MOVE_SECONDS = 6;

/** 한 문장을 읽는 시간(초). 최소 1.2초 */
export function lineSeconds(text: string, rate = 1): number {
  const chars = text.replace(/\s/g, '').length;
  return Math.max(1.2, chars / CHARS_PER_SECOND / rate);
}

/** 코스 전체 예상 시간(초, 1배속): 모든 문장 + 문장 사이 쉼 + 정류장마다 MOVE_SECONDS + STOP_PAUSE */
export function courseSeconds(course: DocentCourse): number {
  const lines = [...course.intro, ...course.stops.flatMap((s) => s.lines), ...course.outro];
  const reading = lines.reduce((sum, line) => sum + lineSeconds(line), 0);
  const gaps = Math.max(0, lines.length - 1) * LINE_GAP;
  return reading + gaps + course.stops.length * (MOVE_SECONDS + STOP_PAUSE);
}

/** 처음 안내에 보여 줄 분(반올림, 최소 1) */
export function courseMinutes(course: DocentCourse): number {
  return Math.max(1, Math.round(courseSeconds(course) / 60));
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** 문장 배열을 검사해 오류를 errors 에 더한다. 문자열만 걸러 돌려준다. */
function checkLines(lines: unknown, where: string, errors: string[], needOne: boolean): string[] {
  if (!Array.isArray(lines)) {
    errors.push(`${where}: 문장 목록이 배열이 아닙니다`);
    return [];
  }
  if (needOne && lines.length === 0) errors.push(`${where}: 문장이 한 개 이상 있어야 합니다`);
  const ok: string[] = [];
  lines.forEach((line, i) => {
    if (typeof line !== 'string') errors.push(`${where}: ${i + 1}번째 문장이 문자열이 아닙니다`);
    else if (line.trim() === '') errors.push(`${where}: ${i + 1}번째 문장이 비어 있습니다`);
    else if (line.length > MAX_LINE) errors.push(`${where}: ${i + 1}번째 문장이 ${MAX_LINE}자를 넘습니다 (${line.length}자)`);
    else ok.push(line);
  });
  return ok;
}

/** 오류 메시지 목록. 빈 배열이면 통과 */
export function validateDocent(
  script: unknown,
  manifest: Pick<Artifact, 'id' | 'floor' | 'description' | 'facts'>[],
): string[] {
  const errors: string[] = [];
  if (!isObject(script)) return ['도슨트 대본이 객체가 아닙니다'];
  const byId = new Map(manifest.map((a) => [a.id, a]));

  for (const museum of MUSEUMS) {
    const course = script[museum.id];
    if (!isObject(course)) {
      errors.push(`${museum.id}: 코스가 없습니다`);
      continue;
    }
    const intro = checkLines(course.intro, `${museum.id} › intro`, errors, true);
    const outro = checkLines(course.outro, `${museum.id} › outro`, errors, true);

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
      if (!item) errors.push(`${where}: 매니페스트에 없는 유물입니다`);
      else {
        if (item.floor !== museum.source) errors.push(`${where}: 이 박물관의 유물이 아닙니다`);
        const hasDescription = typeof item.description === 'string' && item.description.trim() !== '';
        if (!hasDescription && !(Array.isArray(item.facts) && item.facts.length > 0)) {
          errors.push(`${where}: 설명도 facts 도 없는 유물입니다`);
        }
      }
      if (seen.has(id)) errors.push(`${where}: 같은 유물이 두 번 나옵니다`);
      seen.add(id);
      const lines = checkLines(stop.lines, where, errors, true);
      stops.push({ id, lines });
    });

    const seconds = courseSeconds({ intro, stops, outro });
    if (seconds > MAX_SECONDS) {
      errors.push(`${museum.id}: 예상 시간이 ${MAX_SECONDS}초를 넘습니다 (${Math.round(seconds)}초)`);
    }
  }
  return errors;
}
