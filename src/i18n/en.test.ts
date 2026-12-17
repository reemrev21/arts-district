// @vitest-environment jsdom
// 영어 화면: 언어를 'en' 으로 저장한 뒤 모듈을 불러온다(test-setup 이 넣은 'ko' 를 덮는다).
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => localStorage.setItem('museum.lang', 'en'));

import docentEn from '../../data/docent.en.json';
import docentKo from '../../data/docent.ko.json';
import manifest from '../../data/manifest.json';
import paintings from '../../data/paintings.json';
import { catalog } from '../data/catalog';
import { ALL_MUSEUMS, type MuseumId } from '../data/museums';
import type { Artifact } from '../data/types';
import { PACING, courseSeconds, sameCourses, validateDocent, type DocentPainting, type DocentScript } from '../docent/script';
import { UNOFFICIAL_NOTE, createDocentUi } from '../docent/ui';
import { DISCLAIMER, DOCENT_NOTE, renderCreditsPage } from '../ui/credits';
import { createHud } from '../ui/hud';
import { createStart } from '../ui/start';
import { LANG_NAMES, LANG_SWITCH_LABEL, lang } from './lang';

const HANGUL = /[ㄱ-ㆎ가-힣]/;

/** 화면에 보이거나 낭독기가 읽는 글: 글자, aria-label, title, placeholder */
function readable(root: Element): string[] {
  const out: string[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) if (node.textContent?.trim()) out.push(node.textContent.trim());
  for (const element of [root, ...root.querySelectorAll('*')]) {
    for (const name of ['aria-label', 'title', 'placeholder']) {
      const value = element.getAttribute(name);
      if (value) out.push(value);
    }
  }
  return out;
}
/** 한글이 든 글. 언어 고르기의 '한국어' 처럼 일부러 둔 글은 allow 로 뺀다 */
const korean = (root: Element, allow: string[] = []) => readable(root).filter((text) => HANGUL.test(text) && !allow.includes(text));

afterEach(() => document.body.replaceChildren());

describe('영어 화면', () => {
  it('저장한 언어를 따라 영어로 열린다', () => expect(lang).toBe('en'));

  it('시작 화면에는 언어 고르기("한국어" 버튼과 두 언어로 적은 이름표) 말고는 한글이 없다', () => {
    const counts = Object.fromEntries(ALL_MUSEUMS.map((museum) => [museum.id, 3])) as Record<MuseumId, number>;
    createStart({ counts, webgl: true, onEnter: () => {} }).show();
    const root = document.querySelector('.start')!;
    expect(korean(root, [LANG_NAMES.ko, LANG_SWITCH_LABEL])).toEqual([]);
    expect(root.textContent).toContain(DISCLAIMER);
    expect(DISCLAIMER).toContain('not an official service');
  });

  it('상단 바와 안내에는 언어 버튼("한국어" 풍선과 두 언어로 적은 이름표) 말고는 한글이 없다', () => {
    const counts = Object.fromEntries(ALL_MUSEUMS.map((museum) => [museum.id, 3])) as Record<MuseumId, number>;
    const noop = () => {};
    const hud = createHud({
      theme: 'dark', onTheme: noop, sound: true, onSound: noop, onMenu: noop, onMap: noop, onGuide: noop, onInteract: noop,
      counts, onEnter: noop, onTravel: noop, onExit: noop, onDocent: noop, onArtStreet: noop, onLang: noop,
    });
    hud.setPlace(null);
    expect(korean(document.body, [LANG_NAMES.ko, `${LANG_SWITCH_LABEL}: ${LANG_NAMES.ko}`])).toEqual([]);
  });

  it('도슨트 화면에는 한글이 없고, 공식 해설이 아니라는 문구는 출처 페이지와 같다', () => {
    const noop = () => {};
    const ui = createDocentUi({ onJoin: noop, onSolo: noop, onToggle: noop, onPrev: noop, onNext: noop, onRate: noop, onInspect: noop, onListen: noop, onEnd: noop, onSource: noop });
    document.body.append(ui.root);
    ui.showInvite(7, 4);
    expect(korean(ui.root)).toEqual([]);
    expect(UNOFFICIAL_NOTE).toBe(DOCENT_NOTE);
    expect(UNOFFICIAL_NOTE).toContain('not the official commentary');
    ui.hideInvite();
  });

  it('박물관·층·전시실 이름에는 한글이 없다', () => {
    const names = ALL_MUSEUMS.flatMap((museum) => [
      museum.title,
      ...museum.floors.flatMap((floor) => [floor.title, ...floor.rooms.flatMap((room) => [room.title, room.subtitle ?? ''])]),
    ]);
    expect(names.filter((name) => HANGUL.test(name))).toEqual([]);
  });

  it('유물의 제목·소장처·전시실·설명은 모두 영어로 보인다', () => {
    const left = catalog.filter((info) => [info.titleLocal, info.holderLocal, info.roomLocal, info.descriptionLocal ?? ''].some((text) => HANGUL.test(text)));
    expect(left.map((info) => info.id)).toEqual([]);
  });

  it('출처 페이지는 영어로 보이되, 국가유산청 유물의 출처 표시와 원래 이름은 원문 그대로 둔다', () => {
    const page = renderCreditsPage(catalog);
    document.body.append(page);
    expect(page.textContent).toContain(DISCLAIMER);
    const khs = catalog.filter((one) => one.source === 'khs');
    for (const info of khs) {
      expect(page.textContent).toContain(info.attribution);
      expect(page.textContent).toContain(info.title);
    }
    const originals = catalog.flatMap((info) => [info.attribution, info.title]);
    expect(korean(page, [...originals, LANG_NAMES.ko, LANG_SWITCH_LABEL])).toEqual([]);
  });
});

describe('영어 도슨트 대본', () => {
  const items = manifest as unknown as Artifact[];
  const pictures = paintings as unknown as DocentPainting[];

  it('영어의 문장 길이·읽는 속도 기준으로 검사를 통과한다', () => {
    expect(validateDocent(docentEn, items, pictures, PACING.en)).toEqual([]);
  });

  it('한국어 대본과 같은 정류장을 같은 차례로 돈다', () => {
    expect(sameCourses(docentKo, docentEn)).toEqual([]);
  });

  it('정류장이 다르면 sameCourses 가 알린다', () => {
    const changed = structuredClone(docentEn) as DocentScript;
    changed.cosmos.stops.reverse();
    expect(sameCourses(docentKo, changed)).toContainEqual(expect.stringContaining('cosmos'));
  });

  it('영어 기준으로는 한국어의 문장 길이 한도를 쓰지 않는다', () => {
    // 영어 대본을 한국어 기준으로 재면 걸린다: 언어마다 기준이 따로 쓰인다는 뜻이다
    expect(validateDocent(docentEn, items, pictures, PACING.ko).length).toBeGreaterThan(0);
  });

  it('영어 대본에는 한글이 없고, 모든 코스가 5분 안이다', () => {
    const script = docentEn as DocentScript;
    for (const course of Object.values(script)) {
      const lines = [...course.intro, ...course.stops.flatMap((stop) => stop.lines), ...course.outro];
      expect(lines.filter((line) => HANGUL.test(line))).toEqual([]);
      expect(courseSeconds(course, PACING.en)).toBeLessThanOrEqual(300);
    }
  });
});
