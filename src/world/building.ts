// 박물관 건물(바닥·벽·기둥·계단·난간·천창·현판)을 만든다. 치수는 모두 layout.ts 에서 온다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FloorNo } from '../data/types';
import { PALETTES, type Theme } from '../ui/theme';
import {
  A,
  COLUMNS,
  COLUMN_RADIUS,
  DOOR_CENTER,
  DOOR_WIDTH,
  FLOOR_COUNT,
  FLOOR_HEIGHT,
  FLOOR_NAMES,
  HALF,
  INNER,
  RAIL_HEIGHT,
  STAIRS,
  WINGS,
  type Layout,
} from './layout';

const TILE = 6; // 재질 무늬 한 장이 덮는 길이(m)
const SLAB = 0.5;
const DOOR_HEIGHT = 4.6;

const FLOORS: FloorNo[] = [1, 2, 3, 4, 5];
const PLASTER = '#f4f2ee'; // 색은 재질 색으로 입힌다 (화면 모드에 따라 바뀐다)

export type Building = THREE.Group & { setTheme(theme: Theme): void };

/** 결정적 난수 (같은 무늬가 매번 나오게) */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** 흙벽 같은 무광 질감: 결이나 무늬 없이 고운 입자와 옅은 얼룩만 둔다. */
function plasterTexture(base: string, seed: number): THREE.Texture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const random = seeded(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  // 손으로 바른 듯한 옅은 얼룩
  for (let i = 0; i < 60; i++) {
    const radius = 60 + random() * 140;
    const x = random() * size;
    const y = random() * size;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, random() > 0.5 ? 'rgba(255,250,240,0.02)' : 'rgba(0,0,0,0.014)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    // 이음매가 보이지 않게 가장자리를 넘는 얼룩은 반대편에도 그린다.
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) ctx.fillRect(x + ox - radius, y + oy - radius, radius * 2, radius * 2);
  }
  // 고운 입자
  const image = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < image.data.length; i += 4) {
    const grain = (random() - 0.5) * 7;
    image.data[i] += grain;
    image.data[i + 1] += grain;
    image.data[i + 2] += grain;
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** 면 크기에 맞춰 무늬가 늘어나지 않게 UV 를 잡은 상자 */
function boxGeometry(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): THREE.BufferGeometry {
  const [w, h, d] = [x1 - x0, y1 - y0, z1 - z0];
  const geometry = new THREE.BoxGeometry(w, h, d);
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
  const faces: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let face = 0; face < 6; face++) {
    for (let i = face * 4; i < face * 4 + 4; i++) {
      uv.setXY(i, (uv.getX(i) * faces[face][0]) / TILE, (uv.getY(i) * faces[face][1]) / TILE);
    }
  }
  geometry.translate(x0 + w / 2, y0 + h / 2, z0 + d / 2);
  return geometry;
}

/** 장식 없는 가는 원기둥 */
function plainColumn(radius: number, height: number): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(radius, radius, height, 40, 1, true);
}

function signTexture(title: string, lines: string[]): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#2b2a28';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f3f1ec';
  ctx.font = '300 72px "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.fillText(title, canvas.width / 2, lines.length ? 104 : 160);
  ctx.fillStyle = '#b3afa8';
  const shown = lines.slice(0, 3);
  if (lines.length > 3) shown[2] = `${shown[2]} 외`;
  const fontSize = shown.length > 2 ? 34 : 40;
  ctx.font = `400 ${fontSize}px "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;
  shown.forEach((line, index) => {
    let text = line;
    while (ctx.measureText(text).width > canvas.width - 90 && text.length > 4) text = `${text.slice(0, -2)}…`;
    ctx.fillText(text, canvas.width / 2, 186 + index * (fontSize + 8));
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createBuilding(layout: Layout): Building {
  const group = new THREE.Group();
  group.name = 'building';
  const top = FLOOR_COUNT * FLOOR_HEIGHT;

  // 공간은 물러나고 유물만 남게: 무늬·광택·금속 장식 없이 무광 면만 쓴다.
  const floorMaterial = new THREE.MeshStandardMaterial({ map: plasterTexture(PLASTER, 7), roughness: 0.9 });
  const stoneMaterial = new THREE.MeshStandardMaterial({ map: plasterTexture(PLASTER, 21), roughness: 0.95 });
  const darkMaterial = new THREE.MeshStandardMaterial({ map: plasterTexture(PLASTER, 33), roughness: 0.9 });
  const brassMaterial = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const wallTexture = plasterTexture(PLASTER, 49);
  const wallMaterials = Object.fromEntries(
    FLOORS.map((floor) => [floor, new THREE.MeshStandardMaterial({ map: wallTexture, roughness: 1 })]),
  ) as Record<string, THREE.MeshStandardMaterial>;

  const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const add = (material: THREE.Material, geometry: THREE.BufferGeometry) => {
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material)!.push(geometry);
  };
  const addBox = (material: THREE.Material, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) =>
    add(material, boxGeometry(Math.min(x0, x1), y0, Math.min(z0, z1), Math.max(x0, x1), y1, Math.max(z0, z1)));

  // 1층 바닥과 지붕
  addBox(floorMaterial, -HALF, -SLAB, -HALF, HALF, 0, HALF);
  for (const [x0, z0, x1, z1] of [
    [-HALF, -HALF, HALF, -INNER],
    [-HALF, INNER, HALF, HALF],
    [-HALF, -INNER, -INNER, INNER],
    [INNER, -INNER, HALF, INNER],
  ]) {
    addBox(stoneMaterial, x0, top, z0, x1, top + SLAB, z1);
  }

  for (let floor = 1; floor <= FLOOR_COUNT; floor++) {
    const y = (floor - 1) * FLOOR_HEIGHT;
    const wall = wallMaterials[String(floor)];

    // 위층 바닥판 (아래층의 천장을 겸한다)
    if (floor > 1) {
      for (const wing of WINGS) addBox(floorMaterial, wing.rect[0], y - SLAB, wing.rect[1], wing.rect[2], y, wing.rect[3]);
      addBox(floorMaterial, -A, y - SLAB, -A, -INNER, y, A);
      addBox(floorMaterial, INNER, y - SLAB, -A, A, y, A);
      const arriving = STAIRS[floor - 2];
      for (const [z0, z1] of [
        [-A, -INNER],
        [INNER, A],
      ]) {
        if (arriving.z0 === z0) continue; // 아래층 계단이 올라오는 자리는 뚫어 둔다
        addBox(floorMaterial, -INNER, y - SLAB, z0, INNER, y, z1);
      }
      // 바닥판 가장자리의 금색 띠
      for (const side of [-1, 1]) addBox(brassMaterial, side * INNER - 0.04, y - SLAB, -INNER, side * INNER + 0.04, y - SLAB + 0.12, INNER);
    }

    // 외벽
    addBox(wall, -HALF - 1, y, -HALF - 1, HALF + 1, y + FLOOR_HEIGHT, -HALF);
    addBox(wall, -HALF - 1, y, HALF, HALF + 1, y + FLOOR_HEIGHT, HALF + 1);
    addBox(wall, -HALF - 1, y, -HALF, -HALF, y + FLOOR_HEIGHT, HALF);
    addBox(wall, HALF, y, -HALF, HALF + 1, y + FLOOR_HEIGHT, HALF);
    // 굽도리
    addBox(darkMaterial, -HALF, y, -HALF, HALF, y + 0.35, -HALF + 0.12);
    addBox(darkMaterial, -HALF, y, HALF - 0.12, HALF, y + 0.35, HALF);
    addBox(darkMaterial, -HALF, y, -HALF, -HALF + 0.12, y + 0.35, HALF);
    addBox(darkMaterial, HALF - 0.12, y, -HALF, HALF, y + 0.35, HALF);

    // 날개 사이 벽과 출입구
    const doorMin = DOOR_CENTER - DOOR_WIDTH / 2;
    const doorMax = DOOR_CENTER + DOOR_WIDTH / 2;
    for (const z of [-A, A]) {
      for (const side of [-1, 1]) {
        addBox(wall, side * A, y, z - 0.3, side * doorMin, y + FLOOR_HEIGHT - SLAB, z + 0.3);
        addBox(wall, side * doorMax, y, z - 0.3, side * HALF, y + FLOOR_HEIGHT - SLAB, z + 0.3);
        addBox(wall, side * doorMin, y + DOOR_HEIGHT, z - 0.3, side * doorMax, y + FLOOR_HEIGHT - SLAB, z + 0.3);
        // 문틀
        addBox(brassMaterial, side * doorMin, y + DOOR_HEIGHT - 0.08, z - 0.34, side * doorMax, y + DOOR_HEIGHT, z + 0.34);
      }
    }

    // 위층 가운데 뚫린 공간의 난간
    if (floor > 1) {
      const rail = (x0: number, z0: number, x1: number, z1: number) => {
        addBox(darkMaterial, x0, y, z0, x1, y + RAIL_HEIGHT - 0.08, z1);
        addBox(brassMaterial, x0 - 0.03, y + RAIL_HEIGHT - 0.08, z0 - 0.03, x1 + 0.03, y + RAIL_HEIGHT, z1 + 0.03);
      };
      rail(-INNER - 0.1, -INNER, -INNER + 0.1, INNER);
      rail(INNER - 0.1, -INNER, INNER + 0.1, INNER);
      for (const z of [-INNER, INNER]) {
        const used = STAIRS.some((stair) => (stair.from === floor || stair.from === floor - 1) && (z < 0 ? stair.z0 < 0 : stair.z0 > 0));
        if (!used) rail(-INNER, z - 0.1, INNER, z + 0.1);
      }
    }
  }

  // 계단
  const STEPS = 36;
  for (const stair of STAIRS) {
    const direction = Math.sign(stair.xTop - stair.xBottom);
    const run = Math.abs(stair.xTop - stair.xBottom) / STEPS;
    const rise = FLOOR_HEIGHT / STEPS;
    const upper = stair.baseY + FLOOR_HEIGHT;
    for (let i = 0; i < STEPS; i++) {
      const x0 = stair.xBottom + direction * run * i;
      // 디딤판 윗면이 경사로(충돌 계산) 위로 튀어나오지 않게 반 단 낮춘다.
      addBox(i % 2 ? stoneMaterial : floorMaterial, x0, stair.baseY, stair.z0 + 0.2, x0 + direction * run, stair.baseY + rise * (i + 0.5), stair.z1 - 0.2);
    }
    for (const z of [stair.z0, stair.z1 - 0.2]) {
      // 계단 옆면: 아래는 막힌 벽, 위는 경사를 따라가는 난간
      const length = Math.hypot(stair.xTop - stair.xBottom, FLOOR_HEIGHT);
      const side = new THREE.BoxGeometry(length, RAIL_HEIGHT, 0.2);
      const handrail = new THREE.BoxGeometry(length, 0.08, 0.26);
      const angle = Math.atan2(FLOOR_HEIGHT, stair.xTop - stair.xBottom);
      for (const [geometry, lift, material] of [
        [side, RAIL_HEIGHT / 2, darkMaterial],
        [handrail, RAIL_HEIGHT + 0.04, brassMaterial],
      ] as const) {
        geometry.rotateZ(angle);
        geometry.translate(0, stair.baseY + FLOOR_HEIGHT / 2 + lift, z + 0.1);
        add(material, geometry);
      }
      // 경사 아래를 채우는 삼각 벽
      const shape = new THREE.Shape();
      shape.moveTo(stair.xBottom, stair.baseY);
      shape.lineTo(stair.xTop, stair.baseY);
      shape.lineTo(stair.xTop, upper);
      shape.closePath();
      const fill = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: false });
      const uv = fill.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / TILE, uv.getY(i) / TILE);
      fill.translate(0, 0, z);
      add(stoneMaterial, fill);
      // 위층에서 뚫린 자리의 난간
      addBox(darkMaterial, -INNER, upper, z, INNER, upper + RAIL_HEIGHT - 0.08, z + 0.2);
      addBox(brassMaterial, -INNER, upper + RAIL_HEIGHT - 0.08, z - 0.03, INNER, upper + RAIL_HEIGHT, z + 0.23);
    }
    const back = stair.xTop > 0 ? stair.xTop - 0.2 : stair.xTop;
    addBox(stoneMaterial, back, stair.baseY, stair.z0, back + 0.2, upper - SLAB, stair.z1);
    const low = stair.xBottom > 0 ? stair.xBottom : stair.xBottom - 0.2;
    addBox(darkMaterial, low, upper, stair.z0, low + 0.2, upper + RAIL_HEIGHT, stair.z1);
  }

  for (const [material, geometries] of batches) {
    const normalized = geometries.map((geometry) => (geometry.index ? geometry.toNonIndexed() : geometry));
    const mesh = new THREE.Mesh(mergeGeometries(normalized, false), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    for (const geometry of geometries) geometry.dispose();
  }

  // 기둥 몸통 (건물 전체 높이로 뻗는다)
  const columns = new THREE.InstancedMesh(plainColumn(COLUMN_RADIUS * 0.7, top), stoneMaterial, COLUMNS.length);
  const matrix = new THREE.Matrix4();
  COLUMNS.forEach(([x, z], index) => columns.setMatrixAt(index, matrix.makeTranslation(x, top / 2, z)));
  columns.castShadow = true;
  columns.receiveShadow = true;
  group.add(columns);

  // 천창: 빛나는 유리판과 창살
  const glassMaterial = new THREE.MeshBasicMaterial({ toneMapped: false });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(INNER * 2, INNER * 2), glassMaterial);
  glass.rotation.x = Math.PI / 2;
  glass.position.y = top + SLAB - 0.05;
  group.add(glass);
  const bars: THREE.BufferGeometry[] = [];
  for (let v = -INNER; v <= INNER; v += 3) {
    bars.push(boxGeometry(v - 0.09, top, -INNER, v + 0.09, top + 0.3, INNER), boxGeometry(-INNER, top, v - 0.09, INNER, top + 0.3, v + 0.09));
  }
  const barMaterial = new THREE.MeshBasicMaterial();
  group.add(new THREE.Mesh(mergeGeometries(bars.map((bar) => (bar.index ? bar.toNonIndexed() : bar)), false), barMaterial));

  // 천창에서 내려오는 빛기둥
  const shaftCanvas = document.createElement('canvas');
  shaftCanvas.width = 4;
  shaftCanvas.height = 256;
  const shaftCtx = shaftCanvas.getContext('2d')!;
  const fade = shaftCtx.createLinearGradient(0, 0, 0, 256);
  fade.addColorStop(0, 'rgba(255,236,200,0.5)');
  fade.addColorStop(1, 'rgba(255,236,200,0)');
  shaftCtx.fillStyle = fade;
  shaftCtx.fillRect(0, 0, 4, 256);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(INNER * 0.95, INNER * 1.1, top, 4, 1, true),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(shaftCanvas),
      transparent: true,
      opacity: 0.02,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    }),
  );
  shaft.rotation.y = Math.PI / 4;
  shaft.position.y = top / 2;
  group.add(shaft);

  // 1층 남쪽 입구: 밖의 빛이 드는 닫힌 문
  const doorMaterial = new THREE.MeshBasicMaterial({ toneMapped: false });
  const door = new THREE.Mesh(new THREE.PlaneGeometry(5, 6.4), doorMaterial);
  door.position.set(0, 3.2, HALF - 0.02);
  door.rotation.y = Math.PI;
  group.add(door);
  const frame = new THREE.Mesh(
    mergeGeometries(
      [
        boxGeometry(-2.9, 0, HALF - 0.3, -2.5, 6.8, HALF),
        boxGeometry(2.5, 0, HALF - 0.3, 2.9, 6.8, HALF),
        boxGeometry(-2.9, 6.4, HALF - 0.3, 2.9, 6.8, HALF),
        boxGeometry(-0.08, 0, HALF - 0.12, 0.08, 6.4, HALF),
      ].map((geometry) => (geometry.index ? geometry.toNonIndexed() : geometry)),
      false,
    ),
    brassMaterial,
  );
  group.add(frame);

  // 전시실 현판: 아트리움 쪽을 향해 날개 입구 위, 기둥 사이에 건다 (기둥은 6m 간격)
  const signGeometry = new THREE.PlaneGeometry(4.2, 1.31);
  for (const room of layout.rooms) {
    const wing = WINGS.find((candidate) => room.id.endsWith(`-${candidate.key}`))!;
    const lines = room.label ? room.label.split(' · ') : [];
    const sign = new THREE.Mesh(signGeometry, new THREE.MeshBasicMaterial({ map: signTexture(`${room.floor}층 ${wing.name}`, lines) }));
    const y = (room.floor - 1) * FLOOR_HEIGHT + 6.6;
    const offset = A + 0.35;
    if (wing.key === 'N') sign.position.set(3, y, -offset);
    if (wing.key === 'S') {
      sign.position.set(-3, y, offset);
      sign.rotation.y = Math.PI;
    }
    if (wing.key === 'E') {
      sign.position.set(offset, y, 3);
      sign.rotation.y = -Math.PI / 2;
    }
    if (wing.key === 'W') {
      sign.position.set(-offset, y, -3);
      sign.rotation.y = Math.PI / 2;
    }
    group.add(sign);
  }

  // 층 안내: 계단 옆벽에 건다
  const floorSign = new THREE.PlaneGeometry(4.2, 1.3);
  for (const stair of STAIRS) {
    const next = (stair.from + 1) as FloorNo;
    const sign = new THREE.Mesh(floorSign, new THREE.MeshBasicMaterial({ map: signTexture(`${next}층`, [FLOOR_NAMES[next]]) }));
    const z = stair.z0 < 0 ? -INNER + 0.25 : INNER - 0.25;
    sign.position.set(stair.xTop * 0.5, stair.baseY + 4.2, z);
    sign.rotation.y = stair.z0 < 0 ? 0 : Math.PI;
    group.add(sign);
  }

  return Object.assign(group, {
    setTheme(theme: Theme) {
      const palette = PALETTES[theme];
      floorMaterial.color.set(palette.floor);
      stoneMaterial.color.set(palette.stone);
      darkMaterial.color.set(palette.trim);
      brassMaterial.color.set(palette.rail);
      for (const floor of FLOORS) wallMaterials[String(floor)].color.set(palette.walls[floor]);
      glassMaterial.color.set(palette.glass);
      barMaterial.color.set(palette.bars);
      doorMaterial.color.set(palette.door);
    },
  });
}
