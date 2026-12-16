// 유물 정보 패널. 외부에서 온 문자열은 모두 글자(textContent·텍스트 노드)로만 넣는다. 줄바꿈만 <br> 요소로 만든다.
import type { ExhibitInfo } from '../data/catalog';
import { EXTERNAL_REL, externalUrl } from '../data/links';
import type { PaintingInfo } from '../data/paintings';
import { t } from '../i18n/lang';
import { factLabel } from '../i18n/words';

const SOURCE_NAMES: Record<ExhibitInfo['source'], string> = {
  smithsonian: 'Smithsonian Open Access',
  khs: t('국가유산청 (공공데이터포털)', 'Korea Heritage Service (Public Data Portal)'),
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * 원문에 남은 줄바꿈 표시를 실제 줄바꿈으로 바꾼다: <br>, 이스케이프된 &lt;br&gt;, </p>, \r\n, 글자로 적힌 "\n".
 * 다른 태그는 건드리지 않고 글자 그대로 보여 준다(요소로 만들지 않는다).
 */
export function normalizeBreaks(text: string): string {
  return text
    .replace(/(?:<|&lt;)\s*br\s*\/?\s*(?:>|&gt;)/gi, '\n')
    .replace(/(?:<|&lt;)\s*\/p\s*(?:>|&gt;)\s*(?:(?:<|&lt;)\s*p\s*(?:>|&gt;))?/gi, '\n\n')
    .replace(/^\s*(?:<|&lt;)\s*p\s*(?:>|&gt;)/i, '')
    .replace(/\\r\\n|\\n|\r\n?/g, '\n')
    .replace(/&nbsp;|\u00a0/gi, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .trim();
}

// 그림 이모지: 색 이모지로 그려지는 글자, U+1F000 이후의 그림 글자(🛠·🏛 처럼 글자 모양이 기본인 것 포함), 이모지 선택자가 붙은 기호.
// ©·™·↔ 같은 낮은 영역의 기호는 선택자가 없으면 글자로 본다.
const EMOJI = String.raw`(?:\p{Emoji_Presentation}|(?=\p{Extended_Pictographic})[\u{1F000}-\u{1FAFF}]|\p{Extended_Pictographic}\uFE0F)`;
const BEFORE_EMOJI = new RegExp(String.raw`([^\n])[ \t]*(?=${EMOJI})`, 'gu');
const EMOJI_PART = /\p{Extended_Pictographic}|\p{Emoji_Presentation}|[\u200d\uFE0F]/u;

/**
 * 줄 중간에 나오는 이모지 앞에서 줄을 바꾼다. 이모지가 소제목·글머리 구실을 하는 설명을 읽기 쉽게 한다.
 * 이모지가 잇달아 나오면(사이 공백 포함) 첫 이모지 앞에서만 바꾼다.
 */
export function breakBeforeEmoji(text: string): string {
  return text.replace(BEFORE_EMOJI, (match, prev: string) => (EMOJI_PART.test(prev) ? match : `${prev}\n`));
}

/** 빈 줄로 나뉜 덩어리는 문단으로, 한 번의 줄바꿈은 문단 안의 줄바꿈으로 넣는다. */
function appendText(parent: HTMLElement, text: string) {
  for (const paragraph of breakBeforeEmoji(normalizeBreaks(text)).split(/\n{2,}/)) {
    if (!paragraph) continue;
    const p = el('p');
    paragraph.split('\n').forEach((line, index) => {
      if (index) p.append(document.createElement('br'));
      p.append(line);
    });
    parent.append(p);
  }
}

const oneLine = (text: string) => normalizeBreaks(text).replace(/\n+/g, ' ');

/** 원본 페이지로 가는 링크. 주소가 http(s) 가 아니면 링크로 만들지 않고 글자만 보인다. */
function link(url: string, label: string): HTMLElement {
  const href = externalUrl(url);
  if (!href) return el('span', undefined, label);
  const anchor = el('a', undefined, label);
  anchor.href = href;
  anchor.target = '_blank';
  anchor.rel = EXTERNAL_REL;
  return anchor;
}

function row(list: HTMLElement, term: string, ...content: (string | HTMLElement)[]) {
  list.append(el('dt', undefined, term));
  const dd = el('dd');
  for (const part of content) dd.append(typeof part === 'string' ? el('span', undefined, normalizeBreaks(part).replace(/\n+/g, ' · ')) : part);
  list.append(dd);
}

export function renderInfoPanel(info: ExhibitInfo): HTMLElement {
  const panel = el('article', 'info-panel');

  panel.append(el('h2', 'info-title', oneLine(info.titleLocal)));
  if (info.title && info.title !== info.titleLocal) panel.append(el('p', 'info-original', oneLine(info.title)));

  const holder = el('p', 'info-holder', info.holderLocal);
  if (info.holder !== info.holderLocal) holder.append(el('span', 'info-holder-original', info.holder));
  panel.append(holder);

  if (info.descriptionLocal || info.description) {
    const description = el('div', 'info-description');
    appendText(description, info.descriptionLocal || info.description);
    panel.append(description);
    if (info.descriptionLocal && info.description) {
      const details = el('details', 'info-source-text');
      details.append(el('summary', undefined, t('원문 보기', 'Show original text')));
      appendText(details, info.description);
      panel.append(details);
    }
  }

  if (info.facts.length) {
    const facts = el('dl', 'info-facts');
    for (const [label, value] of info.facts) row(facts, factLabel(label), value);
    panel.append(facts);
  }

  // 출처와 이용조건: 유물마다 반드시 보여 준다.
  const rights = el('dl', 'info-rights');
  row(rights, t('데이터 출처', 'Data source'), SOURCE_NAMES[info.source] ?? info.source);
  row(rights, t('이용조건', 'License'), link(info.licenseEvidenceUrl, info.licenseLabel));
  row(rights, t('출처표시', 'Attribution'), info.attribution);
  row(rights, t('원본', 'Original'), link(info.sourceUrl, t('원본 페이지 열기', 'Open the original page')));
  row(rights, t('확인일', 'Verified'), info.verifiedAt);
  panel.append(rights);

  return panel;
}

const PAINTING_SOURCE_NAMES: Record<PaintingInfo['source'], string> = {
  smithsonian: 'Smithsonian Open Access',
  met: 'The Metropolitan Museum of Art Open Access',
};

const cm = (value: number) => String(Math.round(value * 10) / 10);

/** 그림 정보 패널. 유물 패널과 같은 모양에 작가·연도·크기 줄이 더 있다. 번역은 제목과 소장처뿐이고 설명은 출처 원문이다. */
export function renderPaintingPanel(info: PaintingInfo): HTMLElement {
  const panel = el('article', 'info-panel');

  panel.append(el('h2', 'info-title', oneLine(info.titleLocal)));
  if (info.title && info.title !== info.titleLocal) panel.append(el('p', 'info-original', oneLine(info.title)));

  panel.append(el('p', 'info-artist', [oneLine(info.artist) || t('작가 미상', 'Artist unknown'), oneLine(info.date)].filter(Boolean).join(', ')));
  if (info.heightCm && info.widthCm) panel.append(el('p', 'info-size', `${cm(info.heightCm)} × ${cm(info.widthCm)} cm`));

  const holder = el('p', 'info-holder', info.holderLocal);
  if (info.holder !== info.holderLocal) holder.append(el('span', 'info-holder-original', info.holder));
  panel.append(holder);

  if (info.description) {
    const description = el('div', 'info-description');
    appendText(description, info.description);
    panel.append(description);
  }

  if (info.facts.length) {
    const facts = el('dl', 'info-facts');
    for (const [label, value] of info.facts) row(facts, factLabel(label), value);
    panel.append(facts);
  }

  // 출처와 이용조건: 그림마다 반드시 보여 준다.
  const rights = el('dl', 'info-rights');
  row(rights, t('데이터 출처', 'Data source'), PAINTING_SOURCE_NAMES[info.source] ?? info.source);
  row(rights, t('이용조건', 'License'), link(info.licenseEvidenceUrl, info.licenseLabel));
  row(rights, t('출처표시', 'Attribution'), info.attribution);
  row(rights, t('원본', 'Original'), link(info.sourceUrl, t('원본 페이지 열기', 'Open the original page')));
  row(rights, t('확인일', 'Verified'), info.verifiedAt);
  panel.append(rights);

  return panel;
}
