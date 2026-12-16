// vercel.json 의 보안 헤더가 사이트가 실제로 쓰는 것과 맞는지 본다.
// 헤더는 Vercel 이 붙이므로 로컬 개발 서버에는 없다. 여기서 어긋나면 배포된 사이트에서만 화면이 깨진다.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const PAGES = ['index.html', 'credits/index.html'];

const config = JSON.parse(read('vercel.json'));
const rule = config.headers.find((one) => one.source === '/(.*)');
const header = (key) => rule?.headers.find((one) => one.key.toLowerCase() === key.toLowerCase())?.value;

/** "이름 값 값; 이름 값" 꼴의 정책을 { 이름: [값] } 으로 읽는다. */
const policy = Object.fromEntries(
  (header('Content-Security-Policy') ?? '')
    .split(';')
    .map((part) => part.trim().split(/\s+/))
    .filter(([name]) => name)
    .map(([name, ...values]) => [name, values]),
);

/** 페이지에 직접 적힌(src 가 없는) 스크립트의 본문들 */
const inlineScripts = (html) => [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
const sha256 = (text) => `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`;

describe('보안 헤더 (vercel.json)', () => {
  it('모든 경로에 붙는 규칙이 있다', () => {
    expect(rule).toBeTruthy();
  });

  it('페이지에 직접 적힌 스크립트는 모두 정책에 해시가 있다 (스크립트를 고치면 해시도 바꾼다)', () => {
    const bodies = PAGES.flatMap((page) => inlineScripts(read(page)));
    expect(bodies.length).toBeGreaterThan(0);
    for (const body of bodies) expect(policy['script-src']).toContain(sha256(body));
  });

  it('정책에 적힌 해시는 모두 페이지에 있는 스크립트의 것이다 (쓰지 않는 해시를 남기지 않는다)', () => {
    const known = PAGES.flatMap((page) => inlineScripts(read(page))).map(sha256);
    for (const value of policy['script-src'].filter((one) => one.startsWith("'sha256-"))) expect(known).toContain(value);
  });

  it('페이지에 style 속성, <style>, on… 속성, javascript: 주소를 쓰지 않는다 (정책이 막으므로 써도 동작하지 않는다)', () => {
    for (const page of PAGES) {
      const html = read(page).replace(/<!--[\s\S]*?-->/g, '').replace(/<script[\s\S]*?<\/script>/g, '');
      expect(html, page).not.toMatch(/<[^>]+\sstyle\s*=/i);
      expect(html, page).not.toMatch(/<style[\s>]/i);
      expect(html, page).not.toMatch(/<[^>]+\son[a-z]+\s*=/i);
      expect(html, page).not.toMatch(/javascript:/i);
    }
  });

  it("스크립트와 스타일에 'unsafe-inline', 'unsafe-eval', 와일드카드, 바깥 주소를 허용하지 않는다", () => {
    for (const name of ['default-src', 'script-src', 'style-src']) {
      for (const value of policy[name]) {
        expect(["'self'", "'wasm-unsafe-eval'"].includes(value) || value.startsWith("'sha256-"), `${name} ${value}`).toBe(true);
      }
    }
  });

  it('바깥에서 받는 것은 모델·그림 저장소(Vercel Blob)의 이미지와 파일뿐이다', () => {
    const outside = Object.entries(policy).flatMap(([name, values]) => values.filter((value) => /^[a-z]+:\/\//i.test(value) || value === '*').map((value) => `${name} ${value}`));
    expect(outside.sort()).toEqual(['connect-src https://*.public.blob.vercel-storage.com', 'img-src https://*.public.blob.vercel-storage.com']);
  });

  it('Draco 디코더(WebAssembly, blob 워커)와 모델 속 텍스처(blob 주소)가 동작할 만큼은 허용한다', () => {
    expect(policy['script-src']).toContain("'wasm-unsafe-eval'");
    expect(policy['worker-src']).toEqual(expect.arrayContaining(["'self'", 'blob:']));
    expect(policy['connect-src']).toEqual(expect.arrayContaining(["'self'", 'blob:']));
    expect(policy['img-src']).toEqual(expect.arrayContaining(["'self'", 'blob:', 'data:']));
  });

  it('다른 사이트가 이 사이트를 틀 안에 넣거나, 이 사이트가 플러그인·틀·폼 전송·base 를 쓰지 못한다', () => {
    expect(policy['frame-ancestors']).toEqual(["'none'"]);
    expect(policy['object-src']).toEqual(["'none'"]);
    expect(policy['frame-src']).toEqual(["'none'"]);
    expect(policy['form-action']).toEqual(["'none'"]);
    expect(policy['base-uri']).toEqual(["'none'"]);
    expect(policy).toHaveProperty('upgrade-insecure-requests');
    expect(header('X-Frame-Options')).toBe('DENY');
  });

  it('그 밖의 보안 헤더가 있다', () => {
    expect(header('X-Content-Type-Options')).toBe('nosniff');
    expect(header('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(header('Cross-Origin-Opener-Policy')).toBe('same-origin');
    const off = header('Permissions-Policy');
    for (const feature of ['camera', 'microphone', 'geolocation', 'payment']) expect(off).toContain(`${feature}=()`);
    // 전체 화면 보기는 쓰는 기능이라 끄지 않는다.
    expect(off).not.toContain('fullscreen=()');
  });
});
