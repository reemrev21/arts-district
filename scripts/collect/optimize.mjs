// GLB 용량 줄이기: 질감을 2048px WebP 로, 형상을 Draco 로 압축한다. 폴리곤 수는 줄이지 않는다.
import { execFile } from 'node:child_process';
import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { glbGenerator } from './lib.mjs';

const GLTF_TRANSFORM = fileURLToPath(new URL('../../node_modules/.bin/gltf-transform', import.meta.url));
const run = promisify(execFile);

/** 이미 이 과정을 거친 파일인지 (glTF-Transform 이 만든 파일인지) */
export function isOptimized(path) {
  const fd = openSync(path, 'r');
  try {
    const head = Buffer.alloc(20);
    if (readSync(fd, head, 0, 20, 0) < 20) return false;
    // 머리말에 적힌 길이는 믿지 않는다: 파일에 실제로 있는 만큼만 읽는다.
    const length = head.readUInt32LE(12);
    if (length > fstatSync(fd).size - 20) return false;
    const json = Buffer.alloc(length);
    readSync(fd, json, 0, json.length, 20);
    return glbGenerator(Buffer.concat([head, json])).startsWith('glTF-Transform');
  } finally {
    closeSync(fd);
  }
}

/** source 를 압축해 target 에 쓴다. 두 경로 모두 .glb 로 끝나야 한다. */
export async function optimizeGlb(source, target) {
  await run(
    GLTF_TRANSFORM,
    ['optimize', source, target, '--texture-size', '2048', '--texture-compress', 'webp', '--compress', 'draco', '--simplify', 'false'],
    { maxBuffer: 1 << 26 },
  );
}
