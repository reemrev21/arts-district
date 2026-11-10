// 유물 정보 패널. 외부에서 온 문자열은 모두 textContent 로만 넣는다.
import type { ExhibitInfo } from '../data/catalog';

const SOURCE_NAMES: Record<ExhibitInfo['source'], string> = {
  smithsonian: 'Smithsonian Open Access',
  khs: '국가유산청 (공공데이터포털)',
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function link(url: string, label: string): HTMLElement {
  if (!/^https?:\/\//i.test(url)) return el('span', undefined, label);
  const anchor = el('a', undefined, label);
  anchor.href = url;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  return anchor;
}

function row(list: HTMLElement, term: string, ...content: (string | HTMLElement)[]) {
  list.append(el('dt', undefined, term));
  const dd = el('dd');
  for (const part of content) dd.append(typeof part === 'string' ? el('span', undefined, part) : part);
  list.append(dd);
}

export function renderInfoPanel(info: ExhibitInfo): HTMLElement {
  const panel = el('article', 'info-panel');

  panel.append(el('h2', 'info-title', info.titleKo));
  if (info.title && info.title !== info.titleKo) panel.append(el('p', 'info-original', info.title));

  const holder = el('p', 'info-holder', info.holderKo);
  if (info.holder !== info.holderKo) holder.append(el('span', 'info-holder-original', info.holder));
  panel.append(holder);

  if (info.descriptionKo || info.description) {
    const description = el('div', 'info-description');
    for (const paragraph of (info.descriptionKo || info.description).split(/\n{2,}/)) description.append(el('p', undefined, paragraph));
    panel.append(description);
    if (info.descriptionKo && info.description) {
      const details = el('details', 'info-source-text');
      details.append(el('summary', undefined, '원문 보기'));
      for (const paragraph of info.description.split(/\n{2,}/)) details.append(el('p', undefined, paragraph));
      panel.append(details);
    }
  }

  if (info.facts.length) {
    const facts = el('dl', 'info-facts');
    for (const [label, value] of info.facts) row(facts, label, value);
    panel.append(facts);
  }

  // 출처와 이용조건: 유물마다 반드시 보여 준다.
  const rights = el('dl', 'info-rights');
  row(rights, '데이터 출처', SOURCE_NAMES[info.source] ?? info.source);
  row(rights, '이용조건', link(info.licenseEvidenceUrl, info.licenseLabel));
  row(rights, '출처표시', info.attribution);
  row(rights, '원본', link(info.sourceUrl, '원본 페이지 열기'));
  row(rights, '확인일', info.verifiedAt);
  panel.append(rights);

  return panel;
}
