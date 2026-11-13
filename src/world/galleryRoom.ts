// 작은 갤러리의 방을 짓는다: 바닥, 천장과 천창, 색을 칠한 네 벽, 긴 의자.
// 모두 이 파일이 그린 모양과 색이다. 받아 오는 자료는 없고, 글자도 없다. 그림은 artStreetPictures 가 벽 자리에 건다.
// 방은 빛을 계산하지 않는 재질로 짓는다. 벽과 바닥의 밝고 어두움은 그려 넣는다.
import { BoxGeometry, CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { BENCH, type GalleryRoom } from './galleryPlan';

export interface GalleryRoomsView {
  group: Group;
  /** id 의 방만 보인다. null 이면 모두 숨긴다 */
  show(id: string | null): void;
  dispose(): void;
}

/** 1m 를 그리는 화소 수 */
const PX = 96;
const DOOR = { width: 1.2, height: 2.3 };

const paint = (width: number, height: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * PX);
  canvas.height = Math.round(height * PX);
  draw(canvas.getContext('2d')!, canvas.width, canvas.height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};

/** 벽 한 면: 벽 색, 위아래의 옅은 그늘, 그림 자리마다 위에서 내려오는 빛, 걸레받이. door 면 문을 그린다. */
function wallTexture(room: GalleryRoom, length: number, lights: number[], door: boolean): CanvasTexture {
  return paint(length, room.height, (ctx, w, h) => {
    ctx.fillStyle = room.wall;
    ctx.fillRect(0, 0, w, h);
    const shade = ctx.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, 'rgba(0,0,0,0.30)');
    shade.addColorStop(0.3, 'rgba(0,0,0,0.04)');
    shade.addColorStop(0.8, 'rgba(0,0,0,0.10)');
    shade.addColorStop(1, 'rgba(0,0,0,0.32)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
    // 구석의 그늘
    for (const [from, to] of [[0, 0.9 * PX], [w, w - 0.9 * PX]]) {
      const corner = ctx.createLinearGradient(from, 0, to, 0);
      corner.addColorStop(0, 'rgba(0,0,0,0.26)');
      corner.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = corner;
      ctx.fillRect(Math.min(from, to), 0, 0.9 * PX, h);
    }
    // 그림 위의 조명: 천장 쪽에서 퍼져 내려오는 빛
    for (const u of lights) {
      const x = u * w;
      const y = h - 1.75 * PX;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, 1.25);
      const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.25 * PX);
      pool.addColorStop(0, 'rgba(255,238,205,0.30)');
      pool.addColorStop(0.6, 'rgba(255,238,205,0.12)');
      pool.addColorStop(1, 'rgba(255,238,205,0)');
      ctx.fillStyle = pool;
      ctx.fillRect(-1.3 * PX, -1.3 * PX, 2.6 * PX, 2.6 * PX);
      ctx.restore();
    }
    if (door) {
      const dw = DOOR.width * PX;
      const dh = DOOR.height * PX;
      const x = (w - dw) / 2;
      ctx.fillStyle = '#2c2019';
      ctx.fillRect(x - 0.09 * PX, h - dh - 0.09 * PX, dw + 0.18 * PX, dh + 0.09 * PX);
      ctx.fillStyle = '#4b3526';
      ctx.fillRect(x, h - dh, dw, dh);
      ctx.strokeStyle = 'rgba(0,0,0,0.38)';
      ctx.lineWidth = 0.02 * PX;
      for (const [px, py, pw, ph] of [[0.12, 0.12, 0.42, 0.95], [0.66, 0.12, 0.42, 0.95], [0.12, 1.2, 0.42, 0.95], [0.66, 1.2, 0.42, 0.95]])
        ctx.strokeRect(x + px * PX, h - dh + py * PX, pw * PX, ph * PX);
      ctx.fillStyle = '#b79a5a';
      ctx.beginPath();
      ctx.arc(x + dw - 0.11 * PX, h - 1.05 * PX, 0.035 * PX, 0, Math.PI * 2);
      ctx.fill();
    }
    // 걸레받이
    ctx.fillStyle = 'rgba(28,22,18,0.72)';
    ctx.fillRect(0, h - 0.14 * PX, door ? (w - DOOR.width * PX) / 2 - 0.09 * PX : w, 0.14 * PX);
    if (door) ctx.fillRect((w + DOOR.width * PX) / 2 + 0.09 * PX, h - 0.14 * PX, w, 0.14 * PX);
  });
}

/** 마룻바닥: 널, 벽 쪽의 그늘, 가운데의 밝은 자리, 긴 의자 밑의 그늘 */
function floorTexture(width: number, depth: number): CanvasTexture {
  return paint(width, depth, (ctx, w, h) => {
    const plank = 0.16 * PX;
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let y = 0, row = 0; y < h; y += plank, row++) {
      let x = -random() * 1.6 * PX;
      while (x < w) {
        const length = (1.1 + random() * 1.3) * PX;
        const tone = 0.86 + random() * 0.2;
        ctx.fillStyle = `rgb(${Math.round(116 * tone)},${Math.round(84 * tone)},${Math.round(56 * tone)})`;
        ctx.fillRect(x, y, length, plank);
        ctx.fillStyle = 'rgba(30,18,10,0.5)';
        ctx.fillRect(x, y, 1.5, plank);
        x += length;
      }
      ctx.fillStyle = 'rgba(30,18,10,0.42)';
      ctx.fillRect(0, y, w, 1.5);
    }
    const glow = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.62);
    glow.addColorStop(0, 'rgba(255,236,205,0.16)');
    glow.addColorStop(0.55, 'rgba(0,0,0,0.02)');
    glow.addColorStop(1, 'rgba(0,0,0,0.46)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    // 긴 의자 밑
    const bw = (BENCH.width + 0.5) * PX;
    const bd = (BENCH.depth + 0.5) * PX;
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(1, bd / bw);
    const under = ctx.createRadialGradient(0, 0, 0, 0, 0, bw / 2);
    under.addColorStop(0, 'rgba(0,0,0,0.5)');
    under.addColorStop(0.7, 'rgba(0,0,0,0.3)');
    under.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = under;
    ctx.fillRect(-bw / 2, -bw / 2, bw, bw);
    ctx.restore();
  });
}

/** 천장: 회반죽과 가운데의 천창(젖빛 유리와 살) */
function ceilingTexture(width: number, depth: number): CanvasTexture {
  return paint(width, depth, (ctx, w, h) => {
    ctx.fillStyle = '#8d8578';
    ctx.fillRect(0, 0, w, h);
    const edge = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.6);
    edge.addColorStop(0, 'rgba(255,240,215,0.2)');
    edge.addColorStop(1, 'rgba(0,0,0,0.38)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, w, h);
    const sw = 5.6 * PX;
    const sh = 2.6 * PX;
    const x = (w - sw) / 2;
    const y = (h - sh) / 2;
    ctx.fillStyle = '#3a342d';
    ctx.fillRect(x - 0.1 * PX, y - 0.1 * PX, sw + 0.2 * PX, sh + 0.2 * PX);
    ctx.fillStyle = '#d9cfba';
    ctx.fillRect(x, y, sw, sh);
    ctx.fillStyle = '#3a342d';
    for (let i = 1; i < 4; i++) ctx.fillRect(x + (sw * i) / 4 - 0.02 * PX, y, 0.04 * PX, sh);
    ctx.fillRect(x, y + sh / 2 - 0.02 * PX, sw, 0.04 * PX);
  });
}

export function buildGalleryRoomsView(rooms: GalleryRoom[]): GalleryRoomsView {
  const group = new Group();
  group.name = 'gallery-rooms';
  group.visible = false;
  const owned: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(one: T): T => (owned.push(one), one);
  const flat = (map: CanvasTexture) => keep(new MeshBasicMaterial({ map: keep(map), fog: false }));
  const tint = (color: number) => keep(new MeshBasicMaterial({ color, fog: false }));
  const parts = new Map<string, Group>();

  for (const room of rooms) {
    const [x0, z0, x1, z1] = room.rect;
    const width = x1 - x0;
    const depth = z1 - z0;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const one = new Group();
    one.name = `gallery-room-${room.id}`;
    one.visible = false;

    const floor = new Mesh(keep(new PlaneGeometry(width, depth).rotateX(-Math.PI / 2)), flat(floorTexture(width, depth)));
    floor.position.set(cx, 0, cz);
    const ceiling = new Mesh(keep(new PlaneGeometry(width, depth).rotateX(Math.PI / 2)), flat(ceilingTexture(width, depth)));
    ceiling.position.set(cx, room.height, cz);
    one.add(floor, ceiling);

    // 벽 넷: 안쪽을 보는 면. 그림 자리가 벽의 어디인지는 면의 오른쪽(+x) 방향으로 잰다.
    const walls: { face: [number, number]; at: [number, number]; length: number; door: boolean }[] = [
      { face: [1, 0], at: [x0, cz], length: depth, door: false },
      { face: [0, 1], at: [cx, z0], length: width, door: false },
      { face: [-1, 0], at: [x1, cz], length: depth, door: false },
      { face: [0, -1], at: [cx, z1], length: width, door: true },
    ];
    for (const wall of walls) {
      const yaw = Math.atan2(wall.face[0], wall.face[1]);
      const right: [number, number] = [Math.cos(yaw), -Math.sin(yaw)];
      const lights = room.slots
        .filter((slot) => slot.face[0] === wall.face[0] && slot.face[1] === wall.face[1])
        .map((slot) => ((slot.position[0] - wall.at[0]) * right[0] + (slot.position[2] - wall.at[1]) * right[1]) / wall.length + 0.5);
      const mesh = new Mesh(keep(new PlaneGeometry(wall.length, room.height)), flat(wallTexture(room, wall.length, lights, wall.door)));
      mesh.position.set(wall.at[0], room.height / 2, wall.at[1]);
      mesh.rotation.y = yaw;
      one.add(mesh);
    }

    // 긴 의자: 앉는 널과 두 다리
    const [bx, , bz] = room.bench.position;
    const seat = new Mesh(keep(new BoxGeometry(BENCH.width, 0.07, BENCH.depth)), tint(0x5c4330));
    seat.position.set(bx, BENCH.height - 0.035, bz);
    one.add(seat);
    for (const side of [-1, 1]) {
      const leg = new Mesh(keep(new BoxGeometry(0.08, BENCH.height - 0.07, BENCH.depth - 0.08)), tint(0x2f241b));
      leg.position.set(bx + side * (BENCH.width / 2 - 0.2), (BENCH.height - 0.07) / 2, bz);
      one.add(leg);
    }
    parts.set(room.id, one);
    group.add(one);
  }

  return {
    group,
    show(id) {
      group.visible = id !== null;
      for (const [key, one] of parts) one.visible = key === id;
    },
    dispose() {
      group.removeFromParent();
      for (const one of owned) one.dispose();
    },
  };
}
