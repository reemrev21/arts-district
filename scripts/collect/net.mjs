// 수집 스크립트가 바깥에서 받아 올 때 쓰는 도우미.
// 받는 곳이 정해 둔 기관의 주소인지, 넘어가는 주소까지 하나씩 확인하고, 시간과 크기에 상한을 둔다.
// (API 응답에 든 주소를 그대로 받기 때문에, 응답이 잘못되었거나 바뀌었을 때 엉뚱한 곳에서 받지 않게 한다.)
import { createWriteStream } from 'node:fs';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const MAX_REDIRECTS = 5;
const DEFAULT_TIMEOUT_MS = 120_000;
const DEFAULT_MAX_BYTES = 64 * 1024 * 1024;
/** 다른 출처로 넘어갈 때도 보내는 머리말. 그 밖의 것(API 키 등)은 처음 받는 곳에만 보낸다. */
const CARRIED_HEADERS = new Set(['user-agent', 'accept']);

/** 정해 둔 크기를 넘는 응답. 다시 시도해도 같으므로 받는 쪽에서 따로 다룰 수 있게 구분한다. */
export class TooLargeError extends Error {
  constructor(limit) {
    super(`파일이 너무 큼 (상한 ${Math.round(limit / 1e6)}MB)`);
    this.name = 'TooLargeError';
  }
}

/**
 * 받아도 되는 주소인지 본다: https, 기본 포트, 계정 정보 없음, 호스트가 목록에 있음.
 * @param {string} url
 * @param {string[]} hosts 허용하는 호스트 이름(정확히 일치)
 * @returns {URL | null}
 */
export function allowedUrl(url, hosts) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port) return null;
  return hosts.includes(parsed.hostname) ? parsed : null;
}

/** 오류 문구에는 호스트까지만 적는다(쿼리에 든 값이 기록에 남지 않게). */
const hostOf = (url) => {
  try {
    return new URL(url).host;
  } catch {
    return '주소 아님';
  }
};

/**
 * 주소를 받는다. 넘어가는 주소도 hosts 에 있어야 하고, 그 밖의 응답(2xx 아님)은 오류다.
 * @param {string} url
 * @param {{hosts: string[], headers?: Record<string, string>, timeoutMs?: number, signal?: AbortSignal, fetchImpl?: typeof fetch}} options
 * @returns {Promise<Response>}
 */
export async function fetchChecked(url, options) {
  const { hosts, headers = {}, timeoutMs = DEFAULT_TIMEOUT_MS, fetchImpl = fetch } = options;
  const signal = options.signal ?? AbortSignal.timeout(timeoutMs);
  let current = allowedUrl(url, hosts);
  if (!current) throw new Error(`허용하지 않는 주소: ${hostOf(url)}`);
  let sending = headers;
  for (let hop = 0; ; hop++) {
    const response = await fetchImpl(current.href, { headers: sending, redirect: 'manual', signal });
    if (!REDIRECTS.has(response.status)) {
      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        throw new Error(`HTTP ${response.status}`);
      }
      return response;
    }
    await response.body?.cancel().catch(() => {});
    if (hop >= MAX_REDIRECTS) throw new Error('너무 여러 번 넘어감');
    const location = response.headers.get('location');
    const next = location ? allowedUrl(new URL(location, current).href, hosts) : null;
    if (!next) throw new Error(`다른 주소로 넘어감: ${location ? hostOf(new URL(location, current).href) : '주소 없음'}`);
    if (next.origin !== current.origin) {
      sending = Object.fromEntries(Object.entries(sending).filter(([name]) => CARRIED_HEADERS.has(name.toLowerCase())));
    }
    current = next;
  }
}

/** 응답 본문을 maxBytes 까지만 읽는다. 넘으면 그 자리에서 끊고 TooLargeError. */
async function readLimited(response, maxBytes) {
  if (Number(response.headers.get('content-length') ?? 0) > maxBytes) {
    await response.body?.cancel().catch(() => {});
    throw new TooLargeError(maxBytes);
  }
  if (!response.body) return Buffer.alloc(0);
  const chunks = [];
  let total = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new TooLargeError(maxBytes);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, total);
}

/**
 * 주소의 내용을 메모리로 받는다.
 * @param {string} url
 * @param {Parameters<typeof fetchChecked>[1] & {maxBytes?: number}} options
 * @returns {Promise<Buffer>}
 */
export async function fetchBytes(url, options) {
  const signal = options.signal ?? AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const response = await fetchChecked(url, { ...options, signal });
  return readLimited(response, options.maxBytes ?? DEFAULT_MAX_BYTES);
}

export const fetchText = async (url, options) => (await fetchBytes(url, options)).toString('utf8');
export const fetchJson = async (url, options) => JSON.parse(await fetchText(url, options));

/**
 * 주소의 내용을 파일로 받는다(큰 파일을 메모리에 다 올리지 않는다). 상한을 넘으면 TooLargeError 이고,
 * 그때까지 쓴 파일은 부르는 쪽에서 지운다.
 * @param {string} url
 * @param {string} path
 * @param {Parameters<typeof fetchChecked>[1] & {maxBytes?: number}} options
 * @returns {Promise<number>} 받은 바이트 수
 */
export async function fetchFile(url, path, options) {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const signal = options.signal ?? AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const response = await fetchChecked(url, { ...options, signal });
  if (Number(response.headers.get('content-length') ?? 0) > maxBytes) {
    await response.body?.cancel().catch(() => {});
    throw new TooLargeError(maxBytes);
  }
  let total = 0;
  const limit = new Transform({
    transform(chunk, _encoding, done) {
      total += chunk.length;
      done(total > maxBytes ? new TooLargeError(maxBytes) : null, chunk);
    },
  });
  await pipeline(response.body ? Readable.fromWeb(response.body) : Readable.from([]), limit, createWriteStream(path), { signal });
  return total;
}
