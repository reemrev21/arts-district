import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { TooLargeError, allowedUrl, fetchBytes, fetchChecked, fetchFile, fetchJson } from './net.mjs';

const HOSTS = ['api.example.org', 'files.example.org'];

/** 주소마다 정해 둔 응답을 돌려주는 가짜 fetch. 부른 기록을 calls 에 남긴다. */
function fake(routes) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, headers: init.headers, redirect: init.redirect });
    const make = routes[url];
    if (!make) throw new Error(`정해 두지 않은 주소: ${url}`);
    return make();
  };
  return { fetchImpl, calls };
}
const redirect = (location, status = 302) => () => new Response(null, { status, headers: { location } });
const ok = (body, headers = {}) => () => new Response(body, { status: 200, headers });
/** content-length 없이 조각으로 흘려보내는 응답 */
const streamed = (chunks) => () =>
  new Response(
    new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(chunk);
        controller.close();
      },
    }),
  );

describe('allowedUrl', () => {
  it('https 이고 목록에 있는 호스트만 받아들인다', () => {
    expect(allowedUrl('https://api.example.org/a?b=1', HOSTS)?.href).toBe('https://api.example.org/a?b=1');
  });

  it.each([
    ['http 주소', 'http://api.example.org/a'],
    ['목록에 없는 호스트', 'https://example.org/a'],
    ['이름 뒤에 덧붙인 호스트', 'https://api.example.org.evil.test/a'],
    ['이름 앞에 덧붙인 호스트', 'https://evilapi.example.org/a'],
    ['계정 정보로 꾸민 주소', 'https://api.example.org@evil.test/a'],
    ['계정 정보가 든 주소', 'https://user:pw@api.example.org/a'],
    ['다른 포트', 'https://api.example.org:8443/a'],
    ['파일 주소', 'file:///etc/passwd'],
    ['주소가 아닌 글', 'api.example.org/a'],
  ])('%s 는 거부한다', (_label, url) => {
    expect(allowedUrl(url, HOSTS)).toBeNull();
  });
});

describe('fetchChecked', () => {
  it('허용하지 않는 주소는 요청을 보내지 않고 거부한다', async () => {
    const { fetchImpl, calls } = fake({});
    await expect(fetchChecked('https://evil.test/a', { hosts: HOSTS, fetchImpl })).rejects.toThrow('허용하지 않는 주소: evil.test');
    expect(calls).toHaveLength(0);
  });

  it('넘어가는 주소를 직접 따라가며, 허용한 호스트면 받는다', async () => {
    const { fetchImpl, calls } = fake({
      'https://api.example.org/a': redirect('https://files.example.org/b'),
      'https://files.example.org/b': ok('done'),
    });
    const response = await fetchChecked('https://api.example.org/a', { hosts: HOSTS, fetchImpl });
    expect(await response.text()).toBe('done');
    expect(calls.map((call) => call.redirect)).toEqual(['manual', 'manual']);
  });

  it('상대 주소로 넘어가면 지금 주소를 기준으로 읽는다', async () => {
    const { fetchImpl } = fake({
      'https://api.example.org/a/b': redirect('../c'),
      'https://api.example.org/c': ok('done'),
    });
    expect(await (await fetchChecked('https://api.example.org/a/b', { hosts: HOSTS, fetchImpl })).text()).toBe('done');
  });

  it.each([
    ['다른 호스트', 'https://evil.test/b', 'evil.test'],
    ['http', 'http://files.example.org/b', 'files.example.org'],
    ['사설 주소', 'https://169.254.169.254/latest/meta-data', '169.254.169.254'],
  ])('%s 로 넘어가면 따라가지 않는다', async (_label, location, host) => {
    const { fetchImpl, calls } = fake({ 'https://api.example.org/a': redirect(location) });
    await expect(fetchChecked('https://api.example.org/a', { hosts: HOSTS, fetchImpl })).rejects.toThrow(`다른 주소로 넘어감: ${host}`);
    expect(calls).toHaveLength(1);
  });

  it('넘어갈 주소가 없으면 오류다', async () => {
    const { fetchImpl } = fake({ 'https://api.example.org/a': () => new Response(null, { status: 302 }) });
    await expect(fetchChecked('https://api.example.org/a', { hosts: HOSTS, fetchImpl })).rejects.toThrow('다른 주소로 넘어감: 주소 없음');
  });

  it('다른 출처로 넘어갈 때는 API 키 같은 머리말을 보내지 않는다', async () => {
    const { fetchImpl, calls } = fake({
      'https://api.example.org/a': redirect('https://files.example.org/b'),
      'https://files.example.org/b': ok('done'),
    });
    await fetchChecked('https://api.example.org/a', { hosts: HOSTS, headers: { 'X-Api-Key': 'secret', 'User-Agent': 'collector' }, fetchImpl });
    expect(calls[0].headers).toEqual({ 'X-Api-Key': 'secret', 'User-Agent': 'collector' });
    expect(calls[1].headers).toEqual({ 'User-Agent': 'collector' });
  });

  it('같은 출처 안에서 넘어갈 때는 머리말을 그대로 보낸다', async () => {
    const { fetchImpl, calls } = fake({
      'https://api.example.org/a': redirect('/b', 307),
      'https://api.example.org/b': ok('done'),
    });
    await fetchChecked('https://api.example.org/a', { hosts: HOSTS, headers: { 'X-Api-Key': 'secret' }, fetchImpl });
    expect(calls[1].headers).toEqual({ 'X-Api-Key': 'secret' });
  });

  it('끝없이 넘어가면 멈춘다', async () => {
    const { fetchImpl, calls } = fake({ 'https://api.example.org/a': redirect('https://api.example.org/a') });
    await expect(fetchChecked('https://api.example.org/a', { hosts: HOSTS, fetchImpl })).rejects.toThrow('너무 여러 번 넘어감');
    expect(calls.length).toBeLessThanOrEqual(6);
  });

  it('실패 응답은 오류이고, 문구에 주소의 쿼리를 싣지 않는다', async () => {
    const { fetchImpl } = fake({ 'https://api.example.org/a?api_key=secret': () => new Response('no', { status: 403 }) });
    const error = await fetchChecked('https://api.example.org/a?api_key=secret', { hosts: HOSTS, fetchImpl }).catch((caught) => caught);
    expect(error.message).toBe('HTTP 403');
  });
});

describe('fetchBytes', () => {
  it('상한 안의 내용을 받는다', async () => {
    const { fetchImpl } = fake({ 'https://api.example.org/a': ok('{"rows":[1,2]}') });
    expect(await fetchJson('https://api.example.org/a', { hosts: HOSTS, fetchImpl })).toEqual({ rows: [1, 2] });
  });

  it('응답이 밝힌 크기가 상한을 넘으면 받지 않는다', async () => {
    const { fetchImpl } = fake({ 'https://api.example.org/a': ok('x', { 'content-length': '5000' }) });
    await expect(fetchBytes('https://api.example.org/a', { hosts: HOSTS, maxBytes: 100, fetchImpl })).rejects.toBeInstanceOf(TooLargeError);
  });

  it('크기를 밝히지 않고 상한을 넘겨 보내면 중간에 끊는다', async () => {
    const chunk = new Uint8Array(60);
    const { fetchImpl } = fake({ 'https://api.example.org/a': streamed([chunk, chunk, chunk]) });
    await expect(fetchBytes('https://api.example.org/a', { hosts: HOSTS, maxBytes: 100, fetchImpl })).rejects.toBeInstanceOf(TooLargeError);
  });

  it('상한과 꼭 같은 크기는 받는다', async () => {
    const { fetchImpl } = fake({ 'https://api.example.org/a': streamed([new Uint8Array(60), new Uint8Array(40)]) });
    expect((await fetchBytes('https://api.example.org/a', { hosts: HOSTS, maxBytes: 100, fetchImpl })).length).toBe(100);
  });
});

describe('fetchFile', () => {
  const dir = mkdtempSync(join(tmpdir(), 'net-test-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('내용을 파일로 쓰고 바이트 수를 돌려준다', async () => {
    const { fetchImpl } = fake({ 'https://files.example.org/a.bin': streamed([new Uint8Array([1, 2, 3]), new Uint8Array([4, 5])]) });
    const path = join(dir, 'a.bin');
    expect(await fetchFile('https://files.example.org/a.bin', path, { hosts: HOSTS, fetchImpl })).toBe(5);
    expect([...readFileSync(path)]).toEqual([1, 2, 3, 4, 5]);
  });

  it('상한을 넘겨 보내면 TooLargeError 로 멈춘다', async () => {
    const chunk = new Uint8Array(60);
    const { fetchImpl } = fake({ 'https://files.example.org/b.bin': streamed([chunk, chunk, chunk]) });
    await expect(fetchFile('https://files.example.org/b.bin', join(dir, 'b.bin'), { hosts: HOSTS, maxBytes: 100, fetchImpl })).rejects.toBeInstanceOf(TooLargeError);
  });

  it('허용하지 않는 주소로 넘어가면 파일을 받지 않는다', async () => {
    const { fetchImpl } = fake({ 'https://files.example.org/c.bin': redirect('https://evil.test/c.bin') });
    await expect(fetchFile('https://files.example.org/c.bin', join(dir, 'c.bin'), { hosts: HOSTS, fetchImpl })).rejects.toThrow('다른 주소로 넘어감');
  });
});
