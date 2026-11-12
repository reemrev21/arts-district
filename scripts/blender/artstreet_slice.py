# 예술의 거리 시험 토막(해 질 녘 금빛 햇살의 거리 30m)을 짓고 내보낸다. 모델은 모두 이 스크립트가 만들고,
# 재질 그림만 CC0 자료(data/raw/street, 출처는 data/street-sources.json)를 쓴다.
#
#   blender -b -P scripts/blender/artstreet_slice.py -- public/artstreet [--no-bake] [--preview 그림.png [--eye x,y,z,x,y,z]]
#   (--eye 는 미리 보기의 눈 자리와 바라보는 점. 없으면 출발 자리에서 길을 따라 본다.)
#
# 결과: slice.glb (Draco, 재질은 이름만), tex/<쓰임새>_{c,n,orm}.webp
# 배치 수치는 data/artstreet-layout.json 에서 읽는다. 사이트 좌표(+x 동, +z 남, y 가 위)로 짓고
# P() 에서 Blender 좌표로 바꾼다. 사람·간판 글자·실재하는 상표는 넣지 않는다.
# 줄조명·차양·꽃 상자·카페 테이블·화분·발코니·덩굴·벽등·걸이 간판(글자 없는 판)도 모두 이 스크립트가 만든 모양이고 색만 칠한 재질을 쓴다.
# 길에 세운 이젤·안내판·토분·조형물, 걷는 구간 밖의 배경(서쪽 난간과 아랫마을, 동쪽 작은 광장)도 이 스크립트가 만든 모양이다.
# 액자와 이젤의 화면은 이 스크립트가 색 면 몇 개로 그린 습작이고, 어디서 가져온 그림이 아니다.
# 회벽은 건물마다 색이 달라, 재질 이름을 "plaster@색" 으로 내보내고 사이트가 그 색을 그림에 곱한다(TINTS).
import json
import math
import os
import random
import sys
import tempfile
import time

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = ARGS[ARGS.index('--preview') + 1] if '--preview' in ARGS else None
NO_BAKE = '--no-bake' in ARGS
EYE = [float(n) for n in ARGS[ARGS.index('--eye') + 1].split(',')] if '--eye' in ARGS else None
PLAIN = [a for i, a in enumerate(ARGS) if not a.startswith('--') and (i == 0 or ARGS[i - 1] not in ('--preview', '--eye'))]
OUT = os.path.abspath(PLAIN[0] if PLAIN else 'public/artstreet')
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RAW = os.path.join(ROOT, 'data', 'raw', 'street')
os.makedirs(os.path.join(OUT, 'tex'), exist_ok=True)

with open(os.path.join(ROOT, 'data', 'artstreet-layout.json'), encoding='utf8') as fh:
    LAYOUT = json.load(fh)
with open(os.path.join(ROOT, 'scripts', 'street-sources', 'wanted.json'), encoding='utf8') as fh:
    WANTED = json.load(fh)

SEED = 20261112
TEX_SIZE = 2048
LIGHT_SIZE = 4096
# 재질 그림 한 장이 덮는 길이(m)
TILE = {'cobble': 2.0, 'paving': 2.0, 'plaster': 2.5, 'stone': 2.0, 'wood': 1.5, 'roof': 2.0}

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
rng = random.Random(SEED)
rng2 = random.Random(SEED + 1)  # 꾸밈(차양·화분·액자)용. 건물 배치의 난수 순서를 건드리지 않는다.


def P(x, y, z):
    """사이트 좌표 → Blender 좌표(z 가 위)."""
    return Vector((x, -z, y))


def material(name):
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)


class Facade:
    """건물 앞면의 좌표: u = x, v = 높이, d = 길 쪽으로 나온 거리(음수면 건물 안쪽)."""

    def __init__(self, z, out):
        self.z, self.out = z, out
        self.n = (0, 0, out)

    def p(self, u, v, d=0.0):
        return (u, v, self.z + self.out * d)

    def shifted(self, d):
        return Facade(self.z + self.out * d, self.out)


PARTS = []
XF = [None]  # 지금 짓는 것을 돌려 놓는 변환 (점, 방향). 없으면 그대로.
SCALE = [1.0]  # 지금 짓는 것의 빛 그림 촘촘함 배율(배경은 낮춘다)


def turned(tx, tz):
    """북쪽 줄 건물(+z 를 봄)을 서쪽(-x)을 보게 돌려 (tx, tz) 로 옮긴다."""
    return (lambda p: (tx - p[2], p[1], tz + p[0])), (lambda n: (-n[2], n[1], n[0]))


def turned_east(tx, tz):
    """같은 것을 동쪽(+x)을 보게 돌려 (tx, tz) 로 옮긴다."""
    return (lambda p: (tx + p[2], p[1], tz - p[0])), (lambda n: (n[2], n[1], -n[0]))


def flat(normal):
    """면을 그 면의 평면에 그대로 펴는 함수(길이를 지킨다)."""
    n = Vector(normal).normalized()
    t1 = Vector((1, 0, 0)) if abs(n.y) > 0.9 else Vector((0, 1, 0)).cross(n).normalized()
    t2 = n.cross(t1)
    return lambda p: (Vector(p).dot(t1), Vector(p).dot(t2))


class Part:
    """면을 모았다가 메시 하나로 만든다. target 이 같은 것끼리 나중에 합친다.
    density 는 구운 빛 그림에서 차지하는 촘촘함(1 = 보통).
    빛 그림용 UV 는 면을 '섬'으로 묶어 길이 그대로(m) 펴 두었다가 pack_light() 가 한 장에 놓는다."""

    def __init__(self, target, density=1.0, lit=True):
        self.target, self.density, self.lit = target, density * SCALE[0], lit
        self.v, self.f, self.uv, self.mi, self.smooth, self.mats = [], [], [], [], [], []
        self.luv, self.islands = [], []
        self.ob = None
        PARTS.append(self)

    def island(self):
        self.islands.append([])
        return self.islands[-1]

    def poly(self, pts, mat, normal, smooth=False, island=None, luv=None):
        """luv 는 섬 안에서의 자리(m). 없으면 면을 제 평면에 편다. island 가 없으면 이 면 혼자 섬이 된다."""
        pts = [Vector(p) for p in pts]
        n = Vector(normal)
        if XF[0]:
            pts, n = [Vector(XF[0][0](q)) for q in pts], Vector(XF[0][1](n))
        if luv is None:
            proj = flat(n)
            luv = [proj(p) for p in pts]
        luv = list(luv)
        if (pts[1] - pts[0]).cross(pts[2] - pts[0]).dot(n) < 0:
            pts.reverse()
            luv.reverse()
        axis = max(range(3), key=lambda i: abs(n[i]))
        tile = TILE.get(mat.split('@')[0], 1.0)
        if axis == 1:
            uvs = [(p.x / tile, p.z / tile) for p in pts]
        elif axis == 2:
            uvs = [(p.x / tile, p.y / tile) for p in pts]
        else:
            uvs = [(p.z / tile, p.y / tile) for p in pts]
        if mat not in self.mats:
            self.mats.append(mat)
        i = len(self.v)
        self.v += [P(*p) for p in pts]
        (self.island() if island is None else island).append(len(self.f))
        self.f.append(tuple(range(i, i + len(pts))))
        self.uv.append(uvs)
        self.luv.append(luv)
        self.mi.append(self.mats.index(mat))
        self.smooth.append(smooth)

    def box(self, lo, hi, mat, skip=(), front='+y'):
        """상자. 빛 그림에서는 front 면을 가운데 두고 옆면을 바깥으로 펼친 한 섬이 된다(맞은편 면은 따로)."""
        (x0, y0, z0), (x1, y1, z1) = lo, hi
        faces = {
            '-x': ([(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], (-1, 0, 0)),
            '+x': ([(x1, y0, z0), (x1, y0, z1), (x1, y1, z1), (x1, y1, z0)], (1, 0, 0)),
            '-y': ([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0)),
            '+y': ([(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], (0, 1, 0)),
            '-z': ([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], (0, 0, -1)),
            '+z': ([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1)),
        }
        fa = 'xyz'.index(front[1])
        plane = (hi if front[0] == '+' else lo)[fa]
        others = [a for a in range(3) if a != fa]
        island = self.island()
        for key, (pts, normal) in faces.items():
            if key in skip:
                continue
            a = 'xyz'.index(key[1])
            if a == fa and key != front:
                self.poly(pts, mat, normal)
                continue

            def unfold(p):
                coords = list(p)
                if a != fa:  # 옆면: 앞면에서 멀어진 만큼 바깥으로 편다
                    coords[a] += abs(p[fa] - plane) * (1 if key[0] == '+' else -1)
                return (coords[others[0]], coords[others[1]])

            self.poly(pts, mat, normal, island=island, luv=[unfold(q) for q in pts])

    def fbox(self, F, u0, u1, v0, v1, d0, d1, mat, skip=('back',)):
        """앞면 좌표로 쓴 상자. 벽에 붙는 쪽(back)은 기본으로 뺀다."""
        za, zb = F.z + F.out * d0, F.z + F.out * d1
        names = {'left': '-x', 'right': '+x', 'bottom': '-y', 'top': '+y',
                 'back': '-z' if za < zb else '+z', 'front': '+z' if za < zb else '-z'}
        self.box((u0, v0, min(za, zb)), (u1, v1, max(za, zb)), mat, [names[s] for s in skip], names['front'])

    def wall(self, F, u0, u1, v0, v1, holes, mat):
        """구멍(u0, u1, v0, v1)이 뚫린 벽. 통째로 한 섬이다."""
        us = sorted({u0, u1, *[c for h in holes for c in h[:2] if u0 < c < u1]})
        vs = sorted({v0, v1, *[c for h in holes for c in h[2:] if v0 < c < v1]})
        island = self.island()
        for a, b in zip(us, us[1:]):
            for c, d in zip(vs, vs[1:]):
                cu, cv = (a + b) / 2, (c + d) / 2
                if any(h[0] < cu < h[1] and h[2] < cv < h[3] for h in holes):
                    continue
                self.poly([F.p(a, c), F.p(b, c), F.p(b, d), F.p(a, d)], mat, F.n, island=island, luv=[(a, c), (b, c), (b, d), (a, d)])

    def reveal(self, F, hole, depth, mat, bottom=True):
        """구멍 안쪽 옆면. 빛 그림에서는 둘레를 따라 편 띠 하나다."""
        u0, u1, v0, v1 = hole
        w, h = u1 - u0, v1 - v0
        island = self.island()
        self.poly([F.p(u0, v0), F.p(u0, v1), F.p(u0, v1, -depth), F.p(u0, v0, -depth)], mat, (1, 0, 0),
                  island=island, luv=[(0, 0), (h, 0), (h, depth), (0, depth)])
        self.poly([F.p(u0, v1), F.p(u1, v1), F.p(u1, v1, -depth), F.p(u0, v1, -depth)], mat, (0, -1, 0),
                  island=island, luv=[(h, 0), (h + w, 0), (h + w, depth), (h, depth)])
        self.poly([F.p(u1, v1), F.p(u1, v0), F.p(u1, v0, -depth), F.p(u1, v1, -depth)], mat, (-1, 0, 0),
                  island=island, luv=[(h + w, 0), (2 * h + w, 0), (2 * h + w, depth), (h + w, depth)])
        if bottom:
            self.poly([F.p(u1, v0), F.p(u0, v0), F.p(u0, v0, -depth), F.p(u1, v0, -depth)], mat, (0, 1, 0),
                      island=island, luv=[(2 * h + w, 0), (2 * h + 2 * w, 0), (2 * h + 2 * w, depth), (2 * h + w, depth)])

    def lathe(self, cx, cz, profile, sides, mat, phase=0.0, smooth=True):
        """(반지름, 높이) 단면을 세로축 둘레로 돌린다. 빛 그림에서는 둘레를 펴서 한 섬이 된다."""
        ring = lambda r, y: [(cx + r * math.cos(phase + j / sides * math.tau), y, cz + r * math.sin(phase + j / sides * math.tau)) for j in range(sides)]
        step = max(r for r, _ in profile) * math.tau / sides
        island = self.island()
        run = 0.0
        for (r0, y0), (r1, y1) in zip(profile, profile[1:]):
            a, b = ring(r0, y0), ring(r1, y1)
            t0, run = run, run + math.hypot(r1 - r0, y1 - y0)
            for j in range(sides):
                k = (j + 1) % sides
                mid = (Vector(a[j]) + Vector(a[k]) + Vector(b[j]) + Vector(b[k])) / 4
                slope = (r0 - r1) / max(abs(y1 - y0), 1e-4)
                normal = Vector((mid.x - cx, 0, mid.z - cz)).normalized() + Vector((0, slope, 0))
                s0, s1 = j * step, (j + 1) * step
                if r0 < 1e-6:
                    self.poly([a[j], b[k], b[j]], mat, normal, smooth, island, [((s0 + s1) / 2, t0), (s1, run), (s0, run)])
                elif r1 < 1e-6:
                    self.poly([a[j], a[k], b[j]], mat, normal, smooth, island, [(s0, t0), (s1, t0), ((s0 + s1) / 2, run)])
                else:
                    self.poly([a[j], a[k], b[k], b[j]], mat, normal, smooth, island, [(s0, t0), (s1, t0), (s1, run), (s0, run)])

    def build(self):
        name = f'{self.target}.{len([p for p in PARTS if p.ob is not None])}'
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        layers = [(me.uv_layers.new(name='UVMap'), self.uv)] + ([(me.uv_layers.new(name='Light'), self.luv)] if self.lit else [])
        for layer, values in layers:
            for poly, uvs in zip(me.polygons, values):
                for li, uv in zip(poly.loop_indices, uvs):
                    layer.data[li].uv = uv
        me.uv_layers.active = me.uv_layers['UVMap']
        me.polygons.foreach_set('material_index', self.mi)
        me.polygons.foreach_set('use_smooth', self.smooth)
        for m in self.mats:
            me.materials.append(material(m))
        # 같은 자리에 겹친 꼭짓점을 합쳐야 매끈한 면의 법선이 이어진다.
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
        bm.to_mesh(me)
        bm.free()
        me.update()
        self.ob = bpy.data.objects.new(name, me)
        scene.collection.objects.link(self.ob)
        return self.ob


SHARED = {}
GHOST = [None]


def shared(target, like):
    """여러 건물에 흩어진 같은 종류의 면(꽃과 잎, 습작 화면)을 한 메시로 모은다. 건물마다 재질이 늘면 그리기 호출이 늘기 때문이다."""
    if GHOST[0]:
        return GHOST[0]
    key = (target, like.density)
    if key not in SHARED:
        SHARED[key] = Part(target)
        SHARED[key].density = like.density
    return SHARED[key]


def ghost(fn, *args):
    """대표 식물로 바꾼 자리에서, 예전 식물이 쓰던 만큼 난수를 쓰고 모양은 버린다. 다른 꾸밈(차양·꽃 색)의 배치가 바뀌지 않게 하려는 것이다."""
    GHOST[0] = Part('ghost')
    PARTS.remove(GHOST[0])
    try:
        fn(*args)
    finally:
        GHOST[0] = None


GLASS = Part('window_glass', lit=False)
GLOW = Part('glow', lit=False)
G = LAYOUT['ground']
HALF, KERB = G['half'], G['kerb']
ROAD = HALF - KERB
# 건물마다 다른 회벽 색(재질 그림에 곱한다). 사이트의 ART_TINTS 와 맞춘다. 건물의 벽 색·문틀 색·차양 색은 배치 수치에 있다.
TINTS = {'ivory': 0xfff3dc, 'sand': 0xecd6b0, 'terracotta': 0xdd9c78, 'cream': 0xfff2d6, 'ochre': 0xf0cf8e, 'rose': 0xf2c4b0}
PAINT = {'plaster': 'plaster', 'wood': 'wood'}  # 지금 짓는 건물의 벽과 문틀 재질
FLOWERS = ['flower_red', 'flower_yellow', 'flower_pink', 'flower_white']
LIGHTS = []  # (종류, 자리) — 굽거나 미리 볼 때 Blender 조명으로 놓는다.


# ── 건물 ─────────────────────────────────────────────────────────────────────
def pane(F, u0, u1, v0, v1, d, lit):
    """창 유리 한 장. 불 켜진 창은 빛나는 면, 꺼진 창은 어두운 유리와 그 뒤 가림막."""
    quad = lambda dd: [F.p(u0, v0, dd), F.p(u1, v0, dd), F.p(u1, v1, dd), F.p(u0, v1, dd)]
    if lit:
        GLOW.poly(quad(d), 'glow_warm', F.n)
    else:
        GLASS.poly(quad(d), 'glass', F.n)
        GLASS.poly(quad(d - 0.04), 'silhouette', F.n)


def upper_window(part, F, hole, lit, shutters, railing):
    u0, u1, v0, v1 = hole
    part.reveal(F, hole, 0.2, PAINT['plaster'])
    # 석재 창틀: 옆, 위(상인방), 아래(창대)
    part.fbox(F, u0 - 0.13, u0, v0, v1, 0, 0.05, 'stone')
    part.fbox(F, u1, u1 + 0.13, v0, v1, 0, 0.05, 'stone')
    part.fbox(F, u0 - 0.2, u1 + 0.2, v1, v1 + 0.2, 0, 0.08, 'stone')
    part.fbox(F, u0 - 0.2, u1 + 0.2, v0 - 0.1, v0, 0, 0.14, 'stone')
    # 목재 창살: 유리 칸만 뚫린 판 하나
    um = (u0 + u1) / 2
    rows = [(v0 + 0.07 + (v1 - v0 - 0.13) * k / 3 + 0.015, v0 + 0.07 + (v1 - v0 - 0.13) * (k + 1) / 3 - 0.015) for k in range(3)]
    part.wall(F.shifted(-0.12), u0, u1, v0, v1, [(a, b, c, d) for a, b in ((u0 + 0.06, um - 0.035), (um + 0.035, u1 - 0.06)) for c, d in rows], PAINT['wood'])
    pane(F, u0, u1, v0, v1, -0.135, lit)
    if shutters:
        w = (u1 - u0) / 2
        part.fbox(F, u0 - 0.13 - w, u0 - 0.13, v0, v1, 0, 0.045, PAINT['wood'])
        part.fbox(F, u1 + 0.13, u1 + 0.13 + w, v0, v1, 0, 0.045, PAINT['wood'])
    if railing:
        # 주철 난간: 살 사이만 뚫린 판 하나
        count = round((u1 - u0) / 0.14)
        at = [u0 + (u1 - u0) * i / count for i in range(count + 1)]
        part.wall(F.shifted(0.12), u0 - 0.04, u1 + 0.04, v0 + 0.06, v0 + 0.9,
                  [(a + 0.011, b - 0.011, v0 + 0.095, v0 + 0.865) for a, b in zip(at, at[1:])], 'iron')

ART = ['art_sky', 'art_ochre', 'art_rose', 'art_teal', 'art_ink', 'art_cream']


def study(part, F, u0, u1, v0, v1, d):
    """화면에 그린 습작: 가로 띠 서너 개와 둥근 색 면 하나. 이 스크립트가 고른 색 면일 뿐, 가져온 그림이 아니다."""
    part = shared('frame', part)
    quad = lambda a, b, c, e, dd: [F.p(a, c, dd), F.p(b, c, dd), F.p(b, e, dd), F.p(a, e, dd)]
    colours = rng2.sample(ART, 4)
    cuts = [v0] + sorted(v0 + (v1 - v0) * (0.2 + 0.6 * rng2.random()) for _ in range(2)) + [v1]
    for (a, b), colour in zip(zip(cuts, cuts[1:]), colours):
        if b - a > 1e-3:
            part.poly(quad(u0, u1, a, b, d), colour, F.n)
    r = min(u1 - u0, v1 - v0) * (0.12 + 0.1 * rng2.random())
    cu, cv = u0 + r * 1.3 + (u1 - u0 - r * 2.6) * rng2.random(), v0 + r * 1.3 + (v1 - v0 - r * 2.6) * rng2.random()
    part.poly([F.p(cu + r * math.cos(k / 10 * math.tau), cv + r * math.sin(k / 10 * math.tau), d + 0.004) for k in range(10)], colours[3], F.n)


def easel_and_frame(F, cu, floor_v, fr):
    """쇼윈도 안의 이젤과 금빛 액자, 습작 화면. 뒤 단계에서 이 자리에 그림이 걸린다."""
    part = Part('frame', density=2.0)
    w, h, cy = fr['width'], fr['height'], fr['centerY']
    u0, u1, v0, v1 = cu - w / 2, cu + w / 2, cy - h / 2, cy + h / 2
    b = 0.09
    for a, c, d, e in [(u0, u1, v0, v0 + b), (u0, u1, v1 - b, v1), (u0, u0 + b, v0 + b, v1 - b), (u1 - b, u1, v0 + b, v1 - b)]:
        part.fbox(F, a, c, d, e, 0, 0.05, 'frame_gilt', skip=())
    study(part, F, u0 + b, u1 - b, v0 + b, v1 - b, 0.02)
    # 이젤: 앞다리 둘, 받침대, 뒷다리
    for ul in (cu - 0.38, cu + 0.38):
        part.fbox(F, ul - 0.025, ul + 0.025, floor_v, v1 + 0.3, -0.05, 0, 'wood', skip=('bottom',))
    part.fbox(F, cu - 0.5, cu + 0.5, v0 - 0.04, v0, -0.05, 0.07, 'wood', skip=())
    part.fbox(F, cu - 0.025, cu + 0.025, floor_v, v1 + 0.3, -0.42, -0.37, 'wood', skip=('bottom',))
    part.fbox(F, cu - 0.025, cu + 0.025, v1 + 0.2, v1 + 0.25, -0.37, -0.05, 'wood', skip=())


CELL = 0.08  # 잎 한 장이 구운 빛 그림에서 차지하는 칸(m). 잎마다 따로 밝기를 받는다.
LEAVES = ['leaf', 'leaf', 'leaf_light', 'leaf_dark']


def speck(part, pts, mat, normal):
    """잎이나 꽃잎처럼 아주 작은 면. 하나하나를 섬으로 두면 빛 그림이 섬 수만 개로 쪼개지므로, 400장씩 한 섬의 바둑판 칸에 나눠 놓는다."""
    state = getattr(part, 'cells', None)
    if state is None or state[1] >= 400:
        state = part.cells = [part.island(), 0]
    k, n = state[1], len(pts)
    state[1] += 1
    cx, cy = (k % 20 + 0.5) * CELL, (k // 20 + 0.5) * CELL
    luv = [(cx + CELL * 0.44 * math.cos(i / n * math.tau), cy + CELL * 0.44 * math.sin(i / n * math.tau)) for i in range(n)]
    part.poly(pts, mat, normal, False, state[0], luv)


def unit():
    """아무 방향의 길이 1 벡터."""
    while True:
        v = Vector((rng2.random() * 2 - 1, rng2.random() * 2 - 1, rng2.random() * 2 - 1))
        if 0.05 < v.length < 1:
            return v.normalized()


def clump(part, x, y, z, r, leaf=None, most=64):
    """잎 무더기. 어두운 속 덩어리 둘레에 끝이 뾰족한 잎을 여러 장, 밖으로 비스듬히 늘어지게 붙인다. 잎은 밝기가 다른 세 가지 초록이다."""
    part = shared('props', part)
    leaf = leaf or max(0.05, min(0.15, r * 0.6))
    c = Vector((x, y, z))
    k = 0.55 if most > 64 else 1.0  # 큰 나무는 속 덩어리를 작게 해 잎 사이로 덜 보이게 한다.
    part.lathe(x, z, [(0.0, y - r * 0.5 * k), (r * 0.5 * k, y - r * 0.2 * k), (r * 0.55 * k, y + r * 0.2 * k), (0.0, y + r * 0.56 * k)], 7, 'leaf_dark', rng2.random() * math.tau)
    count = int(max(8, min(most, 4 * math.pi * r * r / (leaf * leaf * 0.45))) * (1.0 if SCALE[0] >= 1 else 0.4))
    for i in range(count):
        d = unit()
        if d.y < -0.4:
            d.y = -d.y * 0.5
            d.normalize()
        t = unit()
        t = t - d * t.dot(d)
        if t.length < 0.1:
            continue
        axis = (d * 0.55 + t.normalized() * 0.85 + Vector((0, -0.35, 0))).normalized()
        side = axis.cross(d)
        if side.length < 0.05:
            continue
        side.normalize()
        normal = side.cross(axis)
        if normal.dot(d) < 0:
            normal = -normal
        root = c + d * r * ((0.3 if most > 64 else 0.5) + rng2.random() * (0.8 if most > 64 else 0.55))
        length = leaf * (0.75 + rng2.random() * 0.55)
        half = length * 0.24
        mat = rng2.choice(LEAVES)
        if i % 5 > 1:  # 잎은 다섯 중 둘만 놓는다(용량). 난수는 그대로 써서 다른 꾸밈의 배치가 바뀌지 않는다.
            continue
        speck(part, [root, root + axis * length * 0.42 + side * half, root + axis * length, root + axis * length * 0.42 - side * half], mat, normal)


def bloom(part, x, y, z, r, mat):
    """꽃 한 송이: 가운데에서 비스듬히 벌어진 꽃잎 다섯 장과 꽃술."""
    part = shared('props', part)
    c = Vector((x, y, z))
    lean = Vector(((rng2.random() - 0.5) * 0.7, 1, (rng2.random() - 0.5) * 0.7)).normalized()
    a0 = lean.cross(Vector((1, 0, 0.3))).normalized()
    b0 = lean.cross(a0)
    phase = rng2.random() * math.tau
    for k in range(5):
        a = phase + k / 5 * math.tau
        out = a0 * math.cos(a) + b0 * math.sin(a)
        side = b0 * math.cos(a) - a0 * math.sin(a)
        d = (out + lean * 0.45).normalized()
        normal = side.cross(d)
        if normal.dot(lean) < 0:
            normal = -normal
        speck(part, [c, c + d * r * 0.6 + side * r * 0.46, c + d * r * 1.25, c + d * r * 0.6 - side * r * 0.46], mat, normal)
    core = 'terracotta' if mat == 'flower_yellow' else 'flower_yellow'
    top = c + lean * r * 0.22
    speck(part, [top + (a0 * math.cos(q) + b0 * math.sin(q)) * r * 0.3 for q in (0, math.tau / 4, math.tau / 2, math.tau * 3 / 4)], core, lean)


def blob(part, x, y, z, r, mat, sides=6):
    """잎이면 잎 무더기, 아니면 꽃 한 송이. (x, y, z) 는 가운데."""
    if mat == 'leaf':
        clump(part, x, y, z, r)
    else:
        bloom(part, x, y, z, r * 1.1, mat)


def limb(part, a, b, r0, r1, mat='wood', sides=5):
    """a 에서 b 로 가늘어지는 줄기나 가지."""
    a, b = Vector(a), Vector(b)
    axis = (b - a).normalized()
    u = axis.cross(Vector((0.3, 0.1, 1))).normalized()
    v = axis.cross(u)
    island, length = part.island(), (b - a).length
    step = r0 * math.tau / sides
    for j in range(sides):
        q0, q1 = j / sides * math.tau, (j + 1) / sides * math.tau
        n0, n1 = u * math.cos(q0) + v * math.sin(q0), u * math.cos(q1) + v * math.sin(q1)
        part.poly([a + n0 * r0, a + n1 * r0, b + n1 * r1, b + n0 * r1], mat, n0 + n1, True, island,
                  [(j * step, 0), ((j + 1) * step, 0), ((j + 1) * step, length), (j * step, length)])


def tree(part, x, y, z, height, crown, leaf, big=False):
    """줄기가 살짝 휜 나무. 가지 끝마다 잎 무더기가 달려 수관을 이룬다. 특정 나무를 본뜬 것이 아니다."""
    wood = shared('props', part)
    girth = height * 0.032
    fork = Vector((x + (rng2.random() - 0.5) * height * 0.08, y + height * 0.5, z + (rng2.random() - 0.5) * height * 0.08))
    mid = (Vector((x, y, z)) + fork) / 2 + Vector(((rng2.random() - 0.5) * height * 0.05, 0, (rng2.random() - 0.5) * height * 0.05))
    limb(wood, (x, y, z), mid, girth, girth * 0.8)
    limb(wood, mid, fork, girth * 0.8, girth * 0.62)
    centre = Vector((x, y + height * 0.76, z))
    for k in range(6):
        a = k / 6 * math.tau + rng2.random() * 0.6
        tip = centre + Vector((math.cos(a) * crown * 0.62, (rng2.random() - 0.35) * height * 0.22, math.sin(a) * crown * 0.62))
        limb(wood, fork, tip, girth * 0.45, girth * 0.16)
        clump(part, tip.x, tip.y, tip.z, crown * ((0.24 if big else 0.42) + rng2.random() * 0.14), leaf, 190 if big else 64)
    if not big:
        for _ in range(7):
            d = unit()
            clump(part, centre.x + d.x * crown * 0.5, centre.y + abs(d.y) * height * 0.2 + crown * 0.1, centre.z + d.z * crown * 0.5, crown * (0.4 + rng2.random() * 0.16), leaf)
        return
    # 큰 나무는 작은 잎 무더기를 수관 가득 채운다. 큰 덩어리 몇 개로는 덩어리가 그대로 보인다.
    for _ in range(46):
        d = unit() * (0.35 + rng2.random() * 0.65)
        clump(part, centre.x + d.x * crown, centre.y + d.y * height * 0.24 + crown * 0.08, centre.z + d.z * crown, crown * (0.2 + rng2.random() * 0.08), leaf, 190)


# ── 종마다 제 구조로 자라는 식물 ─────────────────────────────────────────────
# 덩어리에 잎을 붙이지 않는다. 줄기에서 마디가 나고, 마디에서 잎자루와 잎이 나며, 가지는 자라는 방향(빛·중력·벽)을 따른다.
rng3 = random.Random(SEED + 2)
UP = Vector((0, 1, 0))
# 잎의 오른쪽 반 윤곽: 잎 길이를 1 로 본 (잎맥을 따라 앞으로, 옆으로). 처음과 끝은 잎맥 위에 있다.
GERANIUM_LEAF = [(0.14, 0), (0.10, 0.19), (0.35, 0.36), (0.60, 0.47), (0.81, 0.29), (0.97, 0.12), (0.93, 0)]  # 둥글고 가장자리가 물결진 잎
IVY_LEAF = [(0.06, 0), (-0.07, 0.30), (0.19, 0.29), (0.38, 0.47), (0.62, 0.27), (1.0, 0)]  # 다섯 갈래로 갈라진 잎
OLIVE_LEAF = [(0, 0), (0.45, 0.14), (1.0, 0)]  # 좁고 긴 잎
WISTERIA_LEAF = [(0, 0), (0.35, 0.2), (1.0, 0)]  # 끝이 뾰족한 달걀꼴 작은 잎
COUNT = {}  # 종별 잎·꽃 수(기록용)


def grow(seed, fn, *args, **kw):
    """대표 식물 셋의 모양(rng3 의 순서)은 그대로 두고, 나머지 식물은 자리마다 따로 씨앗을 준 난수로 기른다. 그래서 포기마다 모양이 다르다."""
    global rng3
    keep, rng3 = rng3, random.Random(f'{SEED}:{seed}')
    try:
        fn(*args, **kw)
    finally:
        rng3 = keep


def frame(d):
    """d 에 수직인 두 방향."""
    u = d.cross(UP)
    if u.length < 0.05:
        u = d.cross(Vector((1, 0, 0)))
    u.normalize()
    return u, u.cross(d)


def wisp(part, a, b, w, mat, facing):
    """아주 가는 풀줄기: facing 을 보는 띠 한 장(잎 재질은 앞뒤가 다 보인다)."""
    a, b = Vector(a), Vector(b)
    side = (b - a).cross(facing)
    if side.length < 1e-6:
        return
    side = side.normalized() * w
    speck(part, [a - side, a + side, b + side * 0.7, b - side * 0.7], mat, facing)


def needle(part, base, axis, normal, length, width, mat):
    """바늘처럼 좁은 잎 한 장(세모)."""
    side = normal.cross(axis)
    if side.length < 0.05:
        return
    side = side.normalized() * width
    speck(part, [base - side, base + side, base + axis * length], mat, normal)


def jit(k):
    return Vector(((rng3.random() - 0.5) * 2 * k, (rng3.random() - 0.5) * 2 * k, (rng3.random() - 0.5) * 2 * k))


def stalk(part, a, b, r0, r1, mat, sides=3):
    """가는 줄기 한 마디. 대롱의 면을 잎과 같은 칸에 놓는다(섬을 늘리지 않는다)."""
    a, b = Vector(a), Vector(b)
    axis = b - a
    if axis.length < 1e-5:
        return
    axis.normalize()
    u = axis.cross(Vector((0.31, 0.17, 0.93)))
    if u.length < 0.05:
        u = axis.cross(Vector((1, 0, 0)))
    u.normalize()
    v = axis.cross(u)
    ring = [u * math.cos(k / sides * math.tau) + v * math.sin(k / sides * math.tau) for k in range(sides)]
    for k in range(sides):
        n0, n1 = ring[k], ring[(k + 1) % sides]
        speck(part, [a + n0 * r0, a + n1 * r0, b + n1 * r1, b + n0 * r1], mat, n0 + n1)


def blade(part, base, axis, normal, length, outline, mat, fold=0.0, droop=0.0):
    """잎 한 장. fold 가 있으면 가운데 잎맥에서 접힌 두 쪽으로 만들어 잎맥이 빛으로 드러나고, droop 만큼 끝이 처진다."""
    axis = axis.normalized()
    side = normal.cross(axis)
    if side.length < 0.05:
        return
    side.normalize()
    normal = axis.cross(side)
    c, sn = math.cos(fold), math.sin(fold)

    def at(a, w, sign):
        return base + axis * (a * length) + side * (sign * w * length * c) + normal * (w * length * sn - droop * a * a * length)

    if not fold:
        right = [at(a, w, 1) for a, w in outline]
        left = [at(a, w, -1) for a, w in outline[-2:0:-1]]
        speck(part, right + left, mat, normal)
        return
    for sign in (1, -1):
        speck(part, [at(a, w, sign) for a, w in outline], mat, normal * c - side * (sign * sn))


def floret(part, c, n, r, mat):
    """작은 꽃 한 송이: 꽃잎 다섯 장이 별 모양으로 벌어진 면."""
    u = n.cross(Vector((0.3, 0.9, 0.2)))
    if u.length < 0.05:
        u = n.cross(Vector((1, 0, 0)))
    u.normalize()
    v = n.cross(u)
    phase = rng3.random() * math.tau
    pts = []
    for k in range(10):
        q, rr = phase + k / 10 * math.tau, r * (1.0 if k % 2 == 0 else 0.5)
        pts.append(c + (u * math.cos(q) + v * math.sin(q)) * rr - n * (r * 0.25 if k % 2 == 0 else 0))
    speck(part, pts, mat, n)


def geranium(part, x, y, z, light, flower, size=1.0, bloom_rate=0.75, detail=1.0):
    """제라늄 한 포기. 밑동에서 굵은 줄기 몇 대가 빛 쪽으로 기울어 오르고, 마디마다 긴 잎자루 끝에 둥근 잎이 돌려 난다.
    줄기 끝에서 꽃대가 잎 위로 솟아 작은 꽃이 공처럼 모여 핀다."""
    part = shared('props', part)
    base = Vector((x, y, z))
    stems = max(3, round(rng3.randint(5, 7) * detail))  # detail: 멀리서 보는 자리는 줄기·잎·꽃 수를 줄이고 잎을 조금 키운다
    big = 1.0 if detail >= 1 else 1.0 / math.sqrt(max(detail, 0.3))
    a0 = rng3.random() * math.tau
    for s in range(stems):
        a = a0 + s / stems * math.tau + (rng3.random() - 0.5) * 0.9
        lean = (Vector((math.cos(a), 0, math.sin(a))) * (0.35 + rng3.random() * 0.45) + UP + light * 0.35).normalized()
        h = (0.08 + rng3.random() * 0.1) * size
        mid = base + lean * h * 0.55 + jit(0.012)
        tip = mid + (lean + UP * 0.5).normalized() * h * 0.45
        stalk(part, base, mid, 0.008, 0.007, 'leaf')
        stalk(part, mid, tip, 0.007, 0.005, 'leaf')
        n = max(4, round(rng3.randint(6, 9) * detail))
        for k in range(n):
            t = (k + 0.5) / n
            node = base.lerp(mid, t * 2) if t < 0.5 else mid.lerp(tip, t * 2 - 1)
            q = a + k * 2.4 + rng3.random() * 0.5  # 잎은 줄기를 돌며 난다
            out = Vector((math.cos(q), 0, math.sin(q)))
            reach = (out * (0.95 - 0.35 * t) + UP * (0.2 + 0.65 * t) + light * 0.3).normalized()
            end = node + reach * (0.05 + rng3.random() * 0.06) * size * (1 - 0.3 * t)
            stalk(part, node, end, 0.003, 0.0022, 'leaf_light')
            length = (0.075 + rng3.random() * 0.04) * size * (1 - 0.4 * t) * big
            axis = (out + light * 0.25 + Vector((0, -0.1 - 0.45 * rng3.random() * (1 - t), 0))).normalized()  # 아래쪽 묵은 잎은 처진다
            normal = (UP + light * 0.55 + out * 0.2 + jit(0.28)).normalized()  # 잎 앞면은 빛을 본다
            mat = 'leaf_light' if t > 0.8 and rng3.random() < 0.6 else rng3.choice(['leaf', 'leaf', 'leaf_dark'])
            blade(part, end - axis * 0.14 * length, axis, normal, length, GERANIUM_LEAF, mat, 0.2 + rng3.random() * 0.22, 0.08 + rng3.random() * 0.22)
            COUNT['geranium leaf'] = COUNT.get('geranium leaf', 0) + 1
        if rng3.random() > bloom_rate:
            continue
        way = (lean * 0.4 + UP + light * 0.35 + jit(0.2)).normalized()
        top = tip + way * (0.1 + rng3.random() * 0.08) * size
        stalk(part, tip, top, 0.004, 0.0032, 'leaf_light')
        opening = rng3.random() < 0.25  # 덜 핀 꽃송이는 작고 성기다
        radius = (0.02 if opening else 0.036 + rng3.random() * 0.012) * size
        for _ in range(round((rng3.randint(5, 7) if opening else rng3.randint(16, 24)) * (1.0 if detail >= 1 else max(0.5, detail)))):
            d = (way * 0.75 + jit(1.0)).normalized()
            if d.dot(way) < -0.15:
                d = -d
            floret(part, top + d * radius * (0.75 + rng3.random() * 0.35), d, (0.014 + rng3.random() * 0.004) * size * big, flower)
            COUNT['geranium floret'] = COUNT.get('geranium floret', 0) + 1


def ivy(part, at, d, steps, steer, face, size=0.05, branch=0.1, depth=0, woody=True):
    """아이비 한 줄기. steer 가 자라는 방향(벽을 타거나 아래로 늘어짐)을 정하고, 마디마다 잎이 좌우로 번갈아 난다.
    잎은 face 가 알려 주는 바깥(빛) 쪽을 보고 끝이 아래로 처지며, 줄기 끝의 어린 잎은 작고 밝다."""
    part = shared('props', part)
    turn = 1 if rng3.random() < 0.5 else -1
    thick = (0.0048 if depth == 0 else 0.003) * (1.0 if woody else 0.6)
    for i in range(steps):
        d, nxt = steer(at, d)
        age = i / max(1, steps - 1)
        stalk(part, at, nxt, thick * (1 - 0.4 * age), thick * (1 - 0.4 * age), 'bark' if woody and depth == 0 and age < 0.6 else 'leaf_dark')
        n = face(nxt)
        lateral = d.cross(n)
        if lateral.length < 0.05:
            at = nxt
            continue
        lateral = lateral.normalized() * turn
        turn = -turn
        if rng3.random() > 0.1:  # 잎이 빠진 마디도 있다
            reach = (lateral * 0.8 + d * 0.35 + n * 0.4).normalized()
            end = nxt + reach * (0.016 + rng3.random() * 0.022)
            speck(part, [nxt - d * 0.0018, nxt + d * 0.0018, end + d * 0.0015, end - d * 0.0015], 'leaf', n)
            length = size * (0.7 + rng3.random() * 0.55) * (1 - 0.5 * age * age)
            axis = reach * 0.55 + Vector((0, -1, 0)) * (0.3 + rng3.random() * 0.55) + jit(0.25)
            axis = axis - n * axis.dot(n) * 0.75
            if axis.length > 0.05:
                axis.normalize()
                mat = 'leaf_light' if age > 0.86 else rng3.choice(['leaf_dark', 'leaf_dark', 'leaf_dark', 'leaf', 'leaf_olive'])
                blade(part, end - axis * 0.08 * length, axis, (n + jit(0.4)).normalized(), length, IVY_LEAF, mat, 0.1 + rng3.random() * 0.22, rng3.random() * 0.18)
                COUNT['ivy leaf'] = COUNT.get('ivy leaf', 0) + 1
        if depth < 2 and steps - i > 7 and rng3.random() < branch:
            ivy(part, nxt, (d * 0.45 + lateral + jit(0.2)).normalized(), int((steps - i) * (0.35 + rng3.random() * 0.4)), steer, face, size * 0.93, branch * 0.8, depth + 1, woody)
        at = nxt


def olive(part, x, y, z, height=1.5, lush=1.0):
    """화분에 심은 작은 올리브나무. 뒤틀린 회갈색 줄기에서 굵은 가지가 고르지 않게 갈라지고, 가지에서 잔가지가, 잔가지에는 좁고 긴 잎이 마주 난다.
    잎은 짙은 올리브빛이고 은빛 뒷면이 드문드문 보인다. 수관은 한쪽이 더 긴 고르지 않은 모양이다."""
    wood = leaves = shared('props', part)
    k = height / 1.5

    def twig(a, d):
        """잔가지: 끝으로 갈수록 처지고, 잎이 두 장씩 마주 난다."""
        length, at, roll = (0.17 + rng3.random() * 0.16) * k, a, rng3.random() * math.tau
        segs, done = 3, 0.0
        for sgi in range(segs):
            d = (d + Vector((0, -0.16, 0)) + jit(0.12)).normalized()
            nxt = at + d * length / segs
            stalk(wood, at, nxt, 0.0026, 0.002, 'bark')
            side = d.cross(UP)
            if side.length < 0.05:
                side = d.cross(Vector((1, 0, 0)))
            side.normalize()
            lift = side.cross(d)
            t = 0.35 if sgi == 0 else 0.0
            while t < 1.0:
                q = at.lerp(nxt, t)
                roll += math.pi / 2 + (rng3.random() - 0.5) * 0.5  # 마주 난 잎은 마디마다 직각으로 돌아간다
                across = side * math.cos(roll) + lift * math.sin(roll)
                for sign in (1, -1):
                    axis = (d * 0.72 + across * sign * 0.7 + jit(0.12)).normalized()
                    normal = (UP * 0.8 + jit(0.5)).normalized()
                    mat = 'leaf_sage' if rng3.random() < 0.3 else ('leaf_dark' if rng3.random() < 0.12 else 'leaf_olive')
                    blade(leaves, q, axis, normal, (0.05 + rng3.random() * 0.025) * k, OLIVE_LEAF, mat)
                    COUNT['olive leaf'] = COUNT.get('olive leaf', 0) + 1
                t += (0.024 + rng3.random() * 0.008) * k / (length / segs)
            at = nxt
        blade(leaves, at, d, (UP + jit(0.4)).normalized(), 0.05 * k, OLIVE_LEAF, 'leaf_olive')

    def bough(a, d, length, r, level):
        """가지: 휘어 오르며 자라고, 길이를 따라 다음 가지를 낸다."""
        bend = (d + UP * 0.35 + jit(0.18)).normalized()
        mid = a + d * length * 0.5
        end = mid + bend * length * 0.5
        if level == 0:
            limb(wood, a, mid, r, r * 0.75, 'bark', 5)
            limb(wood, mid, end, r * 0.75, r * 0.5, 'bark', 5)
        else:
            stalk(wood, a, mid, r, r * 0.8, 'bark', 4)
            stalk(wood, mid, end, r * 0.8, r * 0.55, 'bark', 4)
        children = rng3.randint(3, 4) if level == 0 else max(3, round(rng3.randint(5, 7) * lush))  # lush: 잔가지가 얼마나 많이 났는가
        turn = rng3.random() * math.tau
        for c in range(children):
            t = 0.3 + 0.7 * (c + rng3.random() * 0.6) / children
            at, along = (a.lerp(mid, t * 2), d) if t < 0.5 else (mid.lerp(end, min(1.0, t * 2 - 1)), bend)
            turn += 2.2 + rng3.random()
            u = along.cross(UP)
            if u.length < 0.05:
                u = along.cross(Vector((1, 0, 0)))
            u.normalize()
            w = u.cross(along)
            away = (along * 0.55 + (u * math.cos(turn) + w * math.sin(turn)) * 0.9 + UP * 0.15).normalized()
            if level == 0:
                bough(at, away, length * (0.45 + rng3.random() * 0.25), r * 0.42, 1)
            else:
                twig(at, away)
        if level == 0:
            bough(end, bend, length * 0.5, r * 0.45, 1)
        else:
            twig(end, bend)

    # 줄기: 조금씩 꺾이며 오르는 뒤틀린 줄기
    at, r = Vector((x, y, z)), 0.056 * k
    lean = Vector(((rng3.random() - 0.5) * 0.3, 1, (rng3.random() - 0.5) * 0.3)).normalized()
    joints = [at]
    for sgi in range(5):
        nxt = at + (lean + Vector(((rng3.random() - 0.5) * 0.6, 0, (rng3.random() - 0.5) * 0.6))).normalized() * 0.15 * k
        limb(wood, at, nxt, r * (1 - 0.09 * sgi), r * (1 - 0.09 * (sgi + 1)), 'bark', 6)
        joints.append(nxt)
        at = nxt
    turn = rng3.random() * math.tau
    for b, joint in enumerate((3, 4, 4, 5, 5)):
        turn += 1.1 + rng3.random() * 1.0  # 가지 사이가 고르지 않아 수관 한쪽이 빈다
        d = (Vector((math.cos(turn), 0, math.sin(turn))) * (0.6 + rng3.random() * 0.45) + UP * (0.7 + rng3.random() * 0.45)).normalized()
        bough(joints[joint], d, (0.42 + rng3.random() * 0.3) * k, r * 0.42, 0)


def lavender(part, x, y, z, size=1.0):
    """라벤더 한 포기. 밑동에서 가는 줄기 수십 대가 부챗살처럼 올라온다. 아래쪽에는 좁은 회녹색 잎이 마주 나고,
    잎 위로 곧게 솟은 맨 꽃대 끝에 보라색 꽃이 층층이 돌려 핀다. 꽃이 없는 어린 줄기도 섞여 있다."""
    part = shared('props', part)
    base = Vector((x, y, z))
    for s in range(rng3.randint(26, 34)):
        a = rng3.random() * math.tau
        spread = rng3.random() ** 0.7  # 가운데 줄기는 곧고, 가장자리 줄기는 밖으로 눕는다
        out = Vector((math.cos(a), 0, math.sin(a)))
        root = base + out * 0.05 * size * spread
        d = (out * (0.2 + 0.75 * spread) + UP * (1.0 - 0.3 * spread)).normalized()
        flowering = rng3.random() < 0.66
        mid = root + d * (0.09 + rng3.random() * 0.08) * size + jit(0.008)
        wisp(part, root, mid, 0.0028, 'leaf_olive', (out + UP * 0.3).normalized())
        u, w = frame(d)
        roll = rng3.random() * math.tau
        pairs = rng3.randint(3, 5)
        for k in range(pairs):
            q = root.lerp(mid, 0.2 + 0.8 * (k + rng3.random() * 0.5) / pairs)
            roll += math.pi / 2 + (rng3.random() - 0.5) * 0.5
            across = u * math.cos(roll) + w * math.sin(roll)
            for sign in (1, -1):
                axis = (d * 0.85 + across * sign * 0.55 + jit(0.12)).normalized()
                mat = 'leaf_sage' if rng3.random() < 0.6 else 'leaf_olive'
                needle(part, q, axis, (out * 0.4 + UP + jit(0.5)).normalized(), (0.034 + rng3.random() * 0.022) * size, 0.0032 * size, mat)
        COUNT['lavender stem'] = COUNT.get('lavender stem', 0) + 1
        if not flowering:
            continue
        up = (d * 0.55 + UP * 0.7 + jit(0.1)).normalized()  # 꽃대는 해를 향해 곧게 선다
        top = mid + up * (0.11 + rng3.random() * 0.13) * size
        spike = (0.05 + rng3.random() * 0.035) * size
        wisp(part, mid, top + up * spike, 0.0016, 'leaf_sage', (out + UP * 0.3).normalized())
        u, w = frame(up)
        whorls = rng3.randint(4, 6)
        for k in range(whorls):
            t = k / whorls
            c = top + up * spike * (t ** 0.8)  # 아래 층은 사이가 뜨고 위로 갈수록 촘촘하다
            r = 0.0085 * size * (1 - 0.4 * t)
            phase = rng3.random() * math.tau
            for j in range(3):
                q = phase + j * math.tau / 3
                o = u * math.cos(q) + w * math.sin(q)
                cross = up.cross(o)
                speck(part, [c + cross * r * 0.8, c - cross * r * 0.8, c + o * r * 1.3 + up * r * 1.9], 'flower_purple' if rng3.random() < 0.85 else 'flower_white', o)
        COUNT['lavender spike'] = COUNT.get('lavender spike', 0) + 1


def rosemary(part, x, y, z, size=1.0):
    """로즈메리 한 포기. 나무처럼 굳은 가지가 제멋대로 위로 뻗고 더러는 밖으로 휘어 늘어진다.
    가지를 따라 바늘 같은 짙은 잎이 빽빽이 돌려 나며, 잎 뒷면의 옅은 빛이 드문드문 섞인다."""
    part = shared('props', part)
    base = Vector((x, y, z))

    def shoot(at, d, length, depth):
        segs = 4 if depth == 0 else 2
        droop = -0.05 if rng3.random() < 0.7 else 0.3  # 몇 가지는 밖으로 휘어 처진다
        turn = rng3.random() * math.tau
        for sgi in range(segs):
            d = (d + Vector((0, -droop, 0)) + jit(0.14)).normalized()
            nxt = at + d * length / segs
            age = sgi / segs
            stalk(part, at, nxt, 0.0034 * (1 - 0.5 * age), 0.0034 * (1 - 0.5 * (age + 1 / segs)), 'bark' if depth == 0 and age < 0.5 else 'leaf_dark')
            u, w = frame(d)
            t = 0.0
            while t < 1.0:
                q = at.lerp(nxt, t)
                turn += 2.4 + (rng3.random() - 0.5) * 0.6
                for sign in (1, -1):
                    across = (u * math.cos(turn) + w * math.sin(turn)) * sign
                    axis = (d * 0.75 + across * 0.7 + jit(0.15)).normalized()
                    mat = 'leaf_sage' if rng3.random() < 0.14 else rng3.choice(['leaf_dark', 'leaf_dark', 'leaf_olive', 'leaf'])
                    needle(part, q, axis, (across + UP * 0.6 + jit(0.4)).normalized(), (0.026 + rng3.random() * 0.014) * size, 0.0032 * size, mat)
                    COUNT['rosemary leaf'] = COUNT.get('rosemary leaf', 0) + 1
                t += (0.0095 + rng3.random() * 0.004) / (length / segs)
            if depth == 0 and sgi >= 1 and rng3.random() < 0.55:
                shoot(nxt, (d * 0.6 + (u * math.cos(turn) + w * math.sin(turn)) * 0.8 + UP * 0.4).normalized(), length * (0.3 + rng3.random() * 0.25), 1)
            at = nxt

    for s in range(rng3.randint(14, 18)):
        a = rng3.random() * math.tau
        out = Vector((math.cos(a), 0, math.sin(a)))
        lean = rng3.random() ** 0.6
        shoot(base + out * 0.03 * size * lean, (out * (0.15 + 0.7 * lean) + UP).normalized(), (0.3 + rng3.random() * 0.28) * size * (1 - 0.25 * lean), 0)


def raceme(part, top, length, r):
    """등나무 꽃송이: 가는 꽃대에 작은 꽃이 돌려 달려 아래로 갈수록 가늘어지며 늘어진다."""
    wisp(part, top + UP * 0.05, top - UP * length, 0.0018, 'leaf_light', Vector((0, 0, 1)))
    for n in range(17):
        t = n / 16
        w = r * (1.0 - 0.72 * t) + 0.012
        f = w * 0.55  # 꽃 한 송이의 크기
        for _ in range(3 if t < 0.7 else 2):
            q = rng3.random() * math.tau
            out = Vector((math.cos(q), 0, math.sin(q)))
            across = Vector((-math.sin(q), 0, math.cos(q)))
            mid = top + out * w * 0.7 - UP * (t * length)
            colour = 'flower_purple' if rng3.random() > 0.22 else 'flower_white'
            speck(part, [mid + UP * f * 0.9, mid + across * f * 0.7 + out * f * 0.5, mid - UP * f * 0.9, mid - across * f * 0.7 + out * f * 0.5], colour, out)


def wisteria(part, F, u, direction, gh, x0, x1):
    """등나무. 뒤틀린 굵은 줄기가 화분에서 벽을 타고 올라 돌림띠 위를 따라 옆으로 뻗는다.
    마디마다 작은 잎이 깃처럼 마주 달린 겹잎이 나와 밖으로 휘어 처지고, 돌림띠 아래로 꽃송이가 늘어진다."""
    part = shared('props', part)
    z = lambda d: F.z + F.out * d
    at = Vector((u, 0.5, z(0.07)))
    while at.y < gh + 0.04:
        y = min(at.y + 0.26 + rng3.random() * 0.2, gh + 0.06)
        nxt = Vector((min(max(u + (rng3.random() - 0.5) * 0.18, x0 + 0.05), x1 - 0.05), y, z(proud(gh, y) + 0.028)))
        limb(part, at, nxt, 0.026, 0.024, 'bark', 5)
        at = nxt
    reach = min(4.2, (x1 - 0.3 - u) if direction > 0 else (u - x0 - 0.3))
    nodes = int(reach / 0.17)
    for i in range(nodes):
        age = i / nodes
        nxt = Vector((at.x + direction * (0.15 + rng3.random() * 0.04), gh + 0.05 + rng3.random() * 0.05, z(0.1 + rng3.random() * 0.09)))
        r = 0.02 * (1 - 0.7 * age)
        stalk(part, at, nxt, r, r * 0.92, 'bark', 4)
        # 깃꼴 겹잎: 잎줄기가 밖으로 나와 처지고, 작은 잎이 마주 달린다.
        for _ in range(1 if rng3.random() < 0.45 else 2):
            d = Vector((direction * (rng3.random() - 0.3) * 0.9, 0.25 + rng3.random() * 0.5, F.out * (0.6 + rng3.random() * 0.4))).normalized()
            q, length = Vector(nxt), 0.17 + rng3.random() * 0.1
            pairs = rng3.randint(4, 5)
            young = age > 0.8 or rng3.random() < 0.15
            for k in range(pairs + 1):
                d = (d + Vector((0, -0.28, 0)) + jit(0.06)).normalized()
                nq = q + d * length / (pairs + 1)
                wisp(part, q, nq, 0.0016, 'leaf_light', (UP + Vector((0, 0, F.out))).normalized())
                side, lift = frame(d)
                size = (0.05 + rng3.random() * 0.018) * (0.75 if young else 1.0)
                mat = 'leaf_light' if young else rng3.choice(['leaf', 'leaf', 'leaf_light', 'leaf_dark'])
                if k == pairs:
                    blade(part, nq, d, (lift + jit(0.3)).normalized(), size, WISTERIA_LEAF, mat, 0.0, 0.25)
                else:
                    for sign in (1, -1):
                        axis = (d * 0.45 + side * sign + Vector((0, -0.3 - rng3.random() * 0.4, 0))).normalized()
                        blade(part, nq, axis, (lift + side * sign * 0.3 + jit(0.3)).normalized(), size, WISTERIA_LEAF, mat, 0.0, 0.2)
                COUNT['wisteria leaflet'] = COUNT.get('wisteria leaflet', 0) + (1 if k == pairs else 2)
                q = nq
        # 꽃송이: 꽃대가 돌림띠 앞턱을 넘어 아래로 늘어진다.
        if rng3.random() < 0.62:
            edge = Vector((nxt.x + (rng3.random() - 0.5) * 0.12, gh + 0.03, z(0.25 + rng3.random() * 0.05)))
            wisp(part, nxt, edge, 0.0018, 'leaf_light', UP)
            raceme(part, Vector((edge.x, gh - 0.02 - rng3.random() * 0.1, edge.z + F.out * 0.01)), 0.24 + rng3.random() * 0.2, 0.05 + rng3.random() * 0.02)
            COUNT['wisteria raceme'] = COUNT.get('wisteria raceme', 0) + 1
        at = nxt


def proud(gh, y):
    """벽에서 띄울 거리: 돌림띠와 문머리 띠는 벽보다 튀어나와 있다."""
    if gh - 0.24 <= y <= gh + 0.02:
        return 0.225
    if gh - 0.34 <= y < gh - 0.24:
        return 0.125
    return 0.06 if y < 0.37 else 0.022


def hanging_ivy(part, F, cu, soil, v, d, steps):
    """꽃 상자에 심은 아이비 한 줄기: 상자 앞턱을 넘어 아래로 늘어진다."""
    front = d + 0.22

    def steer(at, way):
        way = (way + Vector((0, -0.55, 0)) + jit(0.22)).normalized()
        nxt = at + way * (0.03 + rng3.random() * 0.01)
        need = front + 0.012 if nxt.y > v - 0.01 else 0.06
        if (nxt.z - F.z) * F.out < need:
            nxt.z = F.z + F.out * need
        return way, nxt

    face = lambda at: Vector((0, 0.35, F.out)).normalized()
    ivy(part, Vector((cu, soil + 0.01, F.z + F.out * (d + 0.18))), Vector(((rng3.random() - 0.5) * 0.6, 0.25, F.out)).normalized(), steps, steer, face, 0.05, 0.14, woody=False)


def planted_box(part, F, u0, u1, v, d, detail):
    """꽃 상자 하나를 심는다. 상자마다 꽃 색, 포기 수와 크기, 아이비가 있고 없음과 늘어진 길이가 다르다."""
    soil, cz, w = v + 0.19, F.z + F.out * (d + 0.11), u1 - u0
    light = Vector((-0.25, 0.2, F.out)).normalized()
    flower = rng3.choice(['flower_red', 'flower_red', 'flower_pink', 'flower_white', 'flower_pink'])
    style = rng3.random()  # 0.18 아래: 아이비만 무성한 상자, 0.6 아래: 제라늄과 아이비, 그 위: 제라늄만
    if style >= 0.18 or detail < 0.5:
        n = max(2, round(w / 0.42))
        for i in range(n):
            if rng3.random() < 0.14:
                continue  # 빈 자리
            cu = min(max(u0 + w * (i + 0.5) / n + (rng3.random() - 0.5) * 0.12, u0 + 0.12), u1 - 0.12)
            geranium(part, cu, soil, cz + (rng3.random() - 0.5) * 0.04, light, flower, 0.8 + rng3.random() * 0.45, 0.4 + rng3.random() * 0.45, detail)
    if style >= 0.6 or detail < 0.5:
        return
    if style < 0.18:
        spots = [u0 + 0.06 + (w - 0.12) * (k + rng3.random() * 0.8) / 7 for k in range(7)]
    else:
        end, run = (u1 - 0.05, -1) if rng3.random() < 0.5 else (u0 + 0.05, 1)
        spots = [end + run * k * (0.05 + rng3.random() * 0.04) for k in range(rng3.randint(3, 5))]
    for cu in spots:
        hanging_ivy(part, F, cu, soil, v, d, rng3.randint(6, 26))


def plants(part, x0, x1, y, z, flower):
    """x0–x1 에 잎 뭉치와 꽃을 심는다. y 는 흙 높이."""
    count = max(2, round((x1 - x0) / 0.24))
    for i in range(count):
        x = x0 + (i + 0.5) * (x1 - x0) / count
        blob(part, x, y + 0.07 + rng2.random() * 0.05, z + (rng2.random() - 0.5) * 0.05, 0.13 + rng2.random() * 0.04, 'leaf')
        for _ in range(2):
            blob(part, x + (rng2.random() - 0.5) * 0.2, y + 0.2 + rng2.random() * 0.06, z + (rng2.random() - 0.5) * 0.16, 0.045, flower, 5)


def flower_box(part, F, u0, u1, v, d=0.14, species=None, seed='', detail=0.6):
    """난간 밖에 건 꽃 상자. d 는 벽에서 상자 안쪽 면까지. species 가 있으면 그 자리는 대표 식물(제라늄과 늘어진 아이비)이고,
    나머지 상자는 자리마다 다르게 심는다. 예전의 잎 뭉치는 난수만 쓰고 버린다."""
    part.fbox(F, u0, u1, v, v + 0.2, d, d + 0.22, PAINT['wood'], skip=())
    if species != 'geranium':
        ghost(plants, part, u0 + 0.05, u1 - 0.05, v + 0.2, F.z + F.out * (d + 0.11), rng2.choice(FLOWERS))
        grow(f'box:{seed}', planted_box, part, F, u0, u1, v, d, detail)
        return
    ghost(plants, part, u0 + 0.05, u1 - 0.05, v + 0.2, F.z + F.out * (d + 0.11), rng2.choice(FLOWERS))
    soil, cz = v + 0.19, F.z + F.out * (d + 0.11)
    light = Vector((-0.25, 0.2, F.out)).normalized()  # 길 쪽, 해가 드는 쪽으로 자란다
    w = u1 - u0
    for cu, size, rate in ((u0 + w * 0.2, 1.05, 0.85), (u0 + w * 0.47, 1.2, 0.8), (u0 + w * 0.7, 0.85, 0.45)):
        geranium(part, cu + (rng3.random() - 0.5) * 0.05, soil, cz + (rng3.random() - 0.5) * 0.04, light, 'flower_red', size, rate)
    # 상자 한쪽 끝에 심은 아이비: 상자 앞턱을 넘어 아래로 늘어진다.
    front = d + 0.22

    def steer(at, way):
        way = (way + Vector((0, -0.55, 0)) + jit(0.22)).normalized()
        nxt = at + way * (0.03 + rng3.random() * 0.01)
        need = front + 0.012 if nxt.y > v - 0.01 else 0.06
        if (nxt.z - F.z) * F.out < need:
            nxt.z = F.z + F.out * need
        return way, nxt

    face = lambda at: Vector((0, 0.35, F.out)).normalized()
    for cu, steps in ((u1 - 0.05, 30), (u1 - 0.11, 17), (u1 - 0.18, 24), (u1 - 0.26, 11), (u1 - 0.33, 16), (u0 + 0.07, 13), (u0 + 0.13, 7)):
        ivy(part, Vector((cu, soil + 0.01, F.z + F.out * (d + 0.18))), Vector(((rng3.random() - 0.5) * 0.6, 0.25, F.out)).normalized(), steps, steer, face, 0.05, 0.14, woody=False)


def balcony(part, F, u0, u1, v, reach=0.7):
    """길게 이어진 돌 발코니: 바닥판, 까치발, 주철 난간."""
    part.fbox(F, u0, u1, v - 0.14, v, 0, reach, 'stone', skip=('back',))
    part.fbox(F, u0 + 0.04, u1 - 0.04, v - 0.2, v - 0.14, 0, reach - 0.06, 'stone', skip=('back', 'top'))
    n = max(2, round((u1 - u0) / 2.7))
    for i in range(n + 1):
        cu = u0 + 0.3 + (u1 - u0 - 0.6) * i / n
        part.fbox(F, cu - 0.09, cu + 0.09, v - 0.58, v - 0.2, 0, 0.26, 'stone', skip=('back', 'top'))
        part.fbox(F, cu - 0.09, cu + 0.09, v - 0.38, v - 0.2, 0.26, 0.52, 'stone', skip=('back', 'top'))
    # 난간: 살 사이만 뚫린 판 하나와 손잡이, 양옆
    count = round((u1 - u0) / 0.14)
    at = [u0 + (u1 - u0) * i / count for i in range(count + 1)]
    part.wall(F.shifted(reach - 0.05), u0, u1, v, v + 0.92, [(a + 0.011, b - 0.011, v + 0.07, v + 0.86) for a, b in zip(at, at[1:])], 'iron')
    part.fbox(F, u0 - 0.02, u1 + 0.02, v + 0.92, v + 0.96, reach - 0.09, reach - 0.01, 'iron', skip=())
    for u in (u0, u1 - 0.025):
        part.fbox(F, u, u + 0.025, v + 0.86, v + 0.92, 0, reach - 0.05, 'iron', skip=('back',))
        for k in range(1, 5):
            d = (reach - 0.05) * k / 5
            part.fbox(F, u, u + 0.025, v, v + 0.86, d - 0.011, d + 0.011, 'iron', skip=('top', 'bottom'))


def pediment(part, F, u0, u1, v):
    """창 위의 세모 박공."""
    um, top = (u0 + u1) / 2, v + 0.34
    part.poly([F.p(u0, v, 0.08), F.p(u1, v, 0.08), F.p(um, top, 0.08)], 'stone', F.n)
    for a, n in ((u0, (-(top - v), um - u0, 0)), (u1, (top - v, u1 - um, 0))):
        part.poly([F.p(a, v), F.p(a, v, 0.08), F.p(um, top, 0.08), F.p(um, top)], 'stone', n)


def arch_head(part, F, u0, u1, v):
    """창 위의 낮은 반원 머리돌."""
    um, r, n = (u0 + u1) / 2, (u1 - u0) / 2, 8
    at = [(um + r * math.cos(k / n * math.pi), v + r * 0.6 * math.sin(k / n * math.pi)) for k in range(n + 1)]
    part.poly([F.p(a, b, 0.07) for a, b in at], 'stone', F.n)
    for (a, b), (c, e) in zip(at, at[1:]):
        part.poly([F.p(a, b), F.p(c, e), F.p(c, e, 0.07), F.p(a, b, 0.07)], 'stone', ((a + c) / 2 - um, (b + e) / 2 - v + 0.1, 0))


def hanging_sign(part, F, u, v, emblem=None):
    """벽에서 뻗은 주철 팔에 건 판. 글자는 없고, 갤러리마다 다른 금빛 무늬(동그라미·마름모·네모) 하나만 있다."""
    z = lambda d: F.z + F.out * d
    span = lambda a, b: (min(z(a), z(b)), max(z(a), z(b)))
    lo, hi = span(0.0, 0.86)
    part.box((u - 0.015, v, lo), (u + 0.015, v + 0.03, hi), 'iron')
    part.lathe(u, z(0.88), [(0.0, v - 0.03), (0.04, v + 0.015), (0.0, v + 0.06)], 6, 'iron')
    for d in (0.34, 0.74):
        lo, hi = span(d - 0.008, d + 0.008)
        part.box((u - 0.008, v - 0.09, lo), (u + 0.008, v, hi), 'iron', skip=('+y', '-y'))
    lo, hi = span(0.26, 0.82)
    part.box((u - 0.02, v - 0.5, lo), (u + 0.02, v - 0.12, hi), PAINT['wood'], front='+x')
    for y in (v - 0.53, v - 0.12):
        part.box((u - 0.028, y, lo - 0.03), (u + 0.028, y + 0.03, hi + 0.03), 'frame_gilt', front='+x')
    if emblem:
        cy, cz, r = v - 0.31, (lo + hi) / 2, 0.11
        sides, phase = {'disc': (12, 0.0), 'diamond': (4, 0.0), 'square': (4, math.pi / 4)}[emblem]
        for x, nx in ((u + 0.024, 1), (u - 0.024, -1)):
            part.poly([(x, cy + r * math.sin(phase + k / sides * math.tau), cz + r * math.cos(phase + k / sides * math.tau)) for k in range(sides)], 'frame_gilt', (nx, 0, 0))


def wall_lantern(part, F, u, v):
    """문 옆의 벽등."""
    cz = F.z + F.out * 0.24
    part.fbox(F, u - 0.015, u + 0.015, v + 0.3, v + 0.33, 0, 0.26, 'iron', skip=('back',))
    part.lathe(u, cz, [(0.0, v + 0.31), (0.115, v + 0.215), (0.1, v + 0.2)], 6, 'iron', smooth=False)
    part.lathe(u, cz, [(0.0, v - 0.05), (0.07, v - 0.01), (0.075, v)], 6, 'iron', smooth=False)
    GLOW.box((u - 0.05, v, cz - 0.05), (u + 0.05, v + 0.2, cz + 0.05), 'glow_warm')
    LIGHTS.append(('wall', (u, v + 0.08, cz + F.out * 0.14), 0.04))


def climber(part, F, u, direction, gh, x0, x1):
    """화분에서 벽을 타고 올라 돌림띠 위로 뻗은 덩굴과, 아래로 늘어진 보라색 꽃송이. 잎은 그 건물의 x0–x1 을 넘지 않는다."""
    z = lambda: F.z + F.out * (0.08 + rng2.random() * 0.1)
    inside = lambda cu, r: min(max(cu, x0 + r), x1 - r)
    stem, at = shared('props', part), Vector((u, 0.5, F.z + F.out * 0.07))
    while at.y < gh:
        nxt = Vector((inside(u + (rng2.random() - 0.5) * 0.14, 0.03), at.y + 0.45, F.z + F.out * (0.05 + rng2.random() * 0.04)))
        limb(stem, at, nxt, 0.022, 0.02, sides=4)
        at = nxt
    limb(stem, at, (inside(u + direction * 3.9, 0.03), gh + 0.12, F.z + F.out * 0.1), 0.02, 0.008, sides=4)
    v = 0.95
    while v < gh + 0.1:
        # 줄기 둘레에 작은 잎 뭉치를 흩어 놓는다. 위로 갈수록 넓게 퍼진다.
        spread = 0.22 + 0.3 * v / gh
        for _ in range(6):  # 작은 잎을 많이: 덩어리가 아니라 잎 무더기로 보이게
            cu, r = u + (rng2.random() - 0.5) * 2 * spread, 0.05 + rng2.random() * 0.05
            blob(part, inside(cu, r), v + (rng2.random() - 0.5) * 0.16, z(), r, 'leaf', 6)
        v += 0.15
    for k in range(26):
        cu = u + direction * (0.1 + k * 0.15)
        for _ in range(3):
            r = 0.05 + rng2.random() * 0.05
            blob(part, inside(cu + (rng2.random() - 0.5) * 0.16, r), gh + 0.04 + rng2.random() * 0.24, z() + F.out * 0.06, r, 'leaf', 6)
        if k % 2:
            continue
        for _ in range(2):
            fu, top, r = cu + (rng2.random() - 0.5) * 0.3, gh - 0.27 - rng2.random() * 0.08, 0.05 + rng2.random() * 0.02
            length = 0.26 + rng2.random() * 0.16
            cz, flowers = F.z + F.out * (0.27 + rng2.random() * 0.06), shared('props', part)
            for n in range(11):
                t = n / 10
                w = r * (1.0 - 0.72 * t) + 0.012
                for _ in range(3 if t < 0.6 else 2):
                    q = rng2.random() * math.tau
                    mid = Vector((fu + math.cos(q) * w * 0.7, top - 0.05 - t * length, cz + math.sin(q) * w * 0.7))
                    out = Vector((math.cos(q), 0, math.sin(q)))
                    across = Vector((-math.sin(q), 0, math.cos(q)))
                    colour = 'flower_purple' if rng2.random() > 0.22 else 'flower_white'
                    speck(flowers, [mid + Vector((0, w * 0.9, 0)), mid + across * w * 0.7 + out * w * 0.5, mid - Vector((0, w * 0.9, 0)), mid - across * w * 0.7 + out * w * 0.5], colour, out)


def wall_ivy(part, F, u, gh, x0, stems=((-0.24, 92), (-0.12, 70), (0.02, 44), (0.16, 30)), rise=1.25):
    """화분에서 벽을 타고 오르는 아이비. 줄기 몇 대가 벽에 붙어 구불구불 오르며 가지를 치고, 돌림띠를 넘어 위층 벽 한쪽까지 번진다."""
    lo = max(x0 + 0.04, u - 0.31)
    top = gh + rise
    off = lambda y: proud(gh, y)

    def steer(at, way):
        way = way + Vector(((rng3.random() - 0.5) * 0.75, 0.1 + (rng3.random() - 0.5) * 0.45, 0))
        way.z = 0
        way.normalize()
        nxt = at + way * (0.042 + rng3.random() * 0.014)
        hi = u + (0.36 if nxt.y < 1.8 else 0.06 if nxt.y < gh else 0.3)  # 벽등 높이에서는 좁게 지나간다
        if nxt.x < lo or nxt.x > hi:
            way.x = -way.x
            nxt = at + way * 0.045
            nxt.x = min(max(nxt.x, lo), hi)
        if nxt.y > top + (rng3.random() - 0.5) * 0.3 or nxt.y < 0.45:
            way.y = -way.y * 0.4
            way.normalize()
            nxt = at + way * 0.045
        nxt.z = F.z + F.out * (off(nxt.y) + rng3.random() * 0.012)
        return way, nxt

    face = lambda at: Vector((0, 0.12, F.out)).normalized()
    for du, steps in stems:
        cu = u + du
        ivy(part, Vector((cu, 0.5, F.z + F.out * 0.03)), Vector(((rng3.random() - 0.5) * 0.4, 1, 0)).normalized(), steps, steer, face, 0.06, 0.15)


def awning(part, F, u0, u1, v, mat, reach=0.95, drop=0.45, valance=0.2):
    """천 차양: 비스듬한 천 한 장과 앞에 늘어진 자락. 얇아서 위·아래 면을 따로 둔다."""
    root, edge = (v, 0.07), (v - drop, 0.07 + reach)
    up = (0, reach, F.out * drop)
    down = (0, -reach, -F.out * drop)
    part.poly([F.p(u0, *root), F.p(u1, *root), F.p(u1, *edge), F.p(u0, *edge)], mat, up)
    part.poly([F.p(u0, root[0] - 0.012, root[1]), F.p(u1, root[0] - 0.012, root[1]), F.p(u1, edge[0] - 0.012, edge[1]), F.p(u0, edge[0] - 0.012, edge[1])], mat, down)
    low = edge[0] - valance
    for d, n in ((edge[1], F.n), (edge[1] - 0.012, tuple(-c for c in F.n))):
        part.poly([F.p(u0, low, d), F.p(u1, low, d), F.p(u1, edge[0], d), F.p(u0, edge[0], d)], mat, n)
    # 옆 자락(세모)
    for u, n in ((u0, (-1, 0, 0)), (u1, (1, 0, 0))):
        part.poly([F.p(u, root[0], root[1]), F.p(u, edge[0], edge[1]), F.p(u, low, edge[1])], mat, n)
        part.poly([F.p(u + (0.012 if u == u0 else -0.012), root[0], root[1]), F.p(u + (0.012 if u == u0 else -0.012), edge[0], edge[1]),
                   F.p(u + (0.012 if u == u0 else -0.012), low, edge[1])], mat, tuple(-c for c in n))


def pictures(part, B, u0, u1, sill, top):
    """불 켜진 가게의 뒷벽에 건 금빛 액자와 습작 화면(B 는 뒷벽의 좌표)."""
    count = 2 if u1 - u0 > 2.4 else 1
    for i in range(count):
        cu = u0 + (i + 0.5) * (u1 - u0) / count
        w, h = 0.55 + rng2.random() * 0.4, 0.6 + rng2.random() * 0.5
        cy = (sill + top) / 2 + 0.15
        a, c, d, e, b = cu - w / 2, cu + w / 2, cy - h / 2, cy + h / 2, 0.06
        for fa, fc, fd, fe in [(a, c, d, d + b), (a, c, e - b, e), (a, a + b, d + b, e - b), (c - b, c, d + b, e - b)]:
            part.fbox(B, fa, fc, fd, fe, 0, 0.04, 'frame_gilt')
        study(part, B, a + b, c - b, d + b, e - b, 0.015)


def shop_bay(main, F, u0, u1, sill, top, depth, lit, mullion, density_part=None):
    """가게 진열창: 목재 틀, 큰 유리, 안쪽의 얕은 진열 공간."""
    inner = density_part or main
    main.reveal(F, (u0, u1, 0, top), 0.14, 'stone', bottom=False)
    main.fbox(F, u0, u1, 0, sill, -0.3, -0.03, PAINT['wood'], skip=('back', 'bottom', 'left', 'right'))
    # 목재 틀: 유리 칸만 뚫린 판 하나
    cols = [(u0 + 0.08, (u0 + u1) / 2 - 0.03), ((u0 + u1) / 2 + 0.03, u1 - 0.08)] if mullion else [(u0 + 0.08, u1 - 0.08)]
    main.wall(F.shifted(-0.07), u0, u1, sill, top, [(a, b, c, d) for a, b in cols for c, d in ((sill + 0.06, top - 0.55), (top - 0.5, top - 0.08))], PAINT['wood'])
    GLASS.poly([F.p(u0, sill, -0.1), F.p(u1, sill, -0.1), F.p(u1, top, -0.1), F.p(u0, top, -0.1)], 'glass', F.n)
    # 진열 공간
    a, b = -0.14, -depth
    w, h, dd = u1 - u0, top - sill, depth - 0.14
    room = inner.island()
    inner.poly([F.p(u0, sill, b), F.p(u1, sill, b), F.p(u1, top, b), F.p(u0, top, b)], 'plaster', F.n, island=room, luv=[(0, 0), (w, 0), (w, h), (0, h)])
    inner.poly([F.p(u0, sill, b), F.p(u1, sill, b), F.p(u1, sill, a), F.p(u0, sill, a)], 'wood', (0, 1, 0), island=room, luv=[(0, 0), (w, 0), (w, -dd), (0, -dd)])
    inner.poly([F.p(u0, top, b), F.p(u1, top, b), F.p(u1, top, a), F.p(u0, top, a)], 'plaster', (0, -1, 0), island=room, luv=[(0, h), (w, h), (w, h + dd), (0, h + dd)])
    inner.poly([F.p(u0, sill, b), F.p(u0, top, b), F.p(u0, top, a), F.p(u0, sill, a)], 'plaster', (1, 0, 0), island=room, luv=[(0, 0), (0, h), (-dd, h), (-dd, 0)])
    inner.poly([F.p(u1, sill, b), F.p(u1, top, b), F.p(u1, top, a), F.p(u1, sill, a)], 'plaster', (-1, 0, 0), island=room, luv=[(w, 0), (w, h), (w + dd, h), (w + dd, 0)])
    if lit:
        y = top - 0.012
        GLOW.poly([F.p(u0 + 0.3, y, -0.22), F.p(u1 - 0.3, y, -0.22), F.p(u1 - 0.3, y, -0.42), F.p(u0 + 0.3, y, -0.42)], 'glow_warm', (0, -1, 0))
        LIGHTS.append(('shop', F.p((u0 + u1) / 2, top - 0.08, -0.32), u1 - u0 - 0.6))


def door_bay(main, F, u0, u1, top):
    main.reveal(F, (u0, u1, 0, top), 0.3, 'stone', bottom=False)
    D = F.shifted(-0.3)
    hole = (u0 + 0.22, u1 - 0.22, 1.05, top - 0.3)
    main.wall(D, u0, u1, 0, top, [hole], PAINT['wood'])
    main.reveal(D, hole, 0.04, PAINT['wood'])
    pane(D, *hole, -0.04, False)
    main.fbox(D, u1 - 0.2, u1 - 0.16, 1.0, 1.18, 0, 0.05, 'iron')


def building(b, target=None):
    out = 1 if b['side'] == 'n' else -1
    F = Facade(-out * (HALF + b['setback']), out)
    x0, x1, fh, floors, depth = b['x0'], b['x1'], b['floorHeight'], b['floors'], b['depth']
    name = target or f"building_{b['id']}"
    main = Part(name)
    far = Part(name, density=0.5)  # 지붕·옆벽처럼 길에서 멀리 보이는 면
    gh = fh + 0.4
    H = gh + (floors - 1) * fh
    win = LAYOUT['window'] if LAYOUT['window']['building'] == b['id'] else None
    TOP, SILL = 3.0, 0.6
    PAINT.update(plaster=f"plaster@{b['wall']}", wood=b['joinery'])
    PL, grand = PAINT['plaster'], b['roof'] == 'mansard'  # grand: 발코니가 있는 큰 건물
    BASE = 'stone' if b.get('base', 'stone') == 'stone' else PL  # 1층 벽: 오래된 돌이거나 밝은 회벽
    head, half = b.get('head', 'pediment'), b.get('windowWidth', 1.12) / 2
    shutters = b.get('shutters', not grand)
    # 대표 식물을 심을 꽃 상자(배치 수치의 specimens)
    spec = LAYOUT.get('specimens', {}).get('geranium', {})
    specimen, spot = ('geranium', spec['x']) if spec.get('building') == b['id'] and not target else (None, 1e9)

    # 1층: 가게 앞
    def bays(a, c):
        n = max(1, round((c - a) / 3.4))
        w = (c - a) / n
        return [(a + i * w + 0.35, a + (i + 1) * w - 0.35) for i in range(n)]

    spans = bays(x0, win['x0'] - 0.3) + bays(win['x1'] + 0.3, x1) if win else bays(x0, x1)
    door = rng.randrange(len(spans))
    rng2.random()  # 예전에는 차양 색을 여기서 골랐다. 지금은 배치 수치에 있다.
    awning_colour = b['awning']
    holes = []
    for i, (a, c) in enumerate(spans):
        if i == door:
            # 문이 건물 끝에 붙으면 문머리와 간판이 옆 건물 앞으로 넘어가므로 안쪽으로 당긴다.
            m = min(max((a + c) / 2, b['x0'] + 1.25), b['x1'] - 1.25)
            holes.append((m - 0.7, m + 0.7, 0, 2.75))
            door_bay(main, F, m - 0.7, m + 0.7, 2.75)
            wall_lantern(main, F, m - 1.0, 2.05)
            hanging_sign(main, F, m + 1.05, 3.02, b.get('emblem'))
        else:
            holes.append((a, c, 0, TOP))
            lit = rng.random() < 0.85
            shop_bay(main, F, a, c, SILL, TOP, 1.0, lit, c - a > 2.4)
            if lit:
                pictures(main, F.shifted(-1.0), a, c, SILL, TOP)
            if rng2.random() < 0.65:
                awning(main, F, a - 0.1, c + 0.1, TOP + 0.3, awning_colour)
        main.fbox(F, a - 0.15, c + 0.15, TOP + 0.12, gh - 0.34, 0, 0.06, PAINT['wood'])
    if win:
        holes.append((win['x0'], win['x1'], 0, win['top']))
        show = Part(name, density=2.0)
        shop_bay(main, F, win['x0'], win['x1'], win['sill'], win['top'], 1.2, True, False, show)
        main.fbox(F, win['x0'] - 0.15, win['x1'] + 0.15, win['top'] + 0.12, gh - 0.34, 0, 0.06, PAINT['wood'])
        easel_and_frame(F.shifted(-1.2 + win['frame']['inset']), (win['x0'] + win['x1']) / 2, win['sill'], win['frame'])
    main.wall(F, x0, x1, 0, gh, holes, BASE)
    main.fbox(F, x0, x1, 0, 0.35, 0, 0.04, 'stone', skip=('back', 'bottom'))
    main.fbox(F, x0, x1, gh - 0.24, gh, 0, 0.2, 'stone')
    main.fbox(F, x0, x1, gh - 0.34, gh - 0.24, 0, 0.1, 'stone')

    # 위층: 회벽, 세로로 긴 창, 돌림띠
    cols = max(2, round((x1 - x0) / 2.7))
    centres = [x0 + (i + 0.5) * (x1 - x0) / cols for i in range(cols)]
    for f in range(1, floors):
        base = gh + (f - 1) * fh
        v0, v1 = base + (0.35 if f == 1 else 0.75), base + fh - 0.6
        holes = [(c - half, c + half, v0, v1) for c in centres]
        main.wall(F, x0, x1, base, base + fh, holes, PL)
        for hole in holes:
            lit_window = rng.random() < 0.12  # 해가 아직 있어 불 켠 창은 드물다.
            rng.random()  # 예전에는 덧문을 창마다 골랐다. 다른 배치가 바뀌지 않게 순서만 지킨다.
            # 큰 건물은 2층에 발코니, 나머지는 창마다 덧문(건물에 따라)과 난간
            upper_window(main, F, hole, lit_window, shutters, f == 1 and not grand)
            if f == 1 and rng2.random() < 0.7:
                if grand:
                    flower_box(main, F, hole[0] - 0.1, hole[1] + 0.1, hole[2] + 0.3, 0.66, seed=f"{b['id']}:{hole[0]:.2f}", detail=0.3 if target else 0.6)
                else:
                    flower_box(main, F, hole[0], hole[1], hole[2] + 0.1, species=specimen if abs((hole[0] + hole[1]) / 2 - spot) < 0.3 else None, seed=f"{b['id']}:{hole[0]:.2f}", detail=0.3 if target else 0.6)
            if not grand and head == 'pediment' and f == 1:
                pediment(main, F, hole[0] - 0.24, hole[1] + 0.24, hole[3] + 0.2)
            if not grand and head == 'arch':
                arch_head(main, F, hole[0] - 0.2, hole[1] + 0.2, hole[3] + 0.2)
        if f == 1 and grand:
            balcony(main, F, x0 + 0.5, x1 - 0.5, base + 0.35)
        if f > 1:
            main.fbox(F, x0, x1, base - 0.09, base + 0.09, 0, 0.07, 'stone')
    main.fbox(F, x0, x1, H - 0.3, H, 0, 0.3, 'stone')
    main.fbox(F, x0, x1, H - 0.48, H - 0.3, 0, 0.14, 'stone')
    if grand:
        # 모서리의 돌 기둥띠
        for u in (x0, x1 - 0.3):
            main.fbox(F, u, u + 0.3, gh, H - 0.48, 0, 0.05, 'stone', skip=('back', 'top', 'bottom'))
    for c in LAYOUT.get('climbers', []):
        if c['building'] == b['id']:
            ghost(climber, main, F, c['x'], c['direction'], gh, x0, x1)
            if c['building'] == LAYOUT['specimens']['ivy']:
                wall_ivy(main, F, c['x'], gh, x0)  # 대표 식물
            elif c['kind'] == 'ivy':
                # 덜 자란 아이비: 돌림띠 아래까지만 오르고 줄기도 적다.
                grow(f"ivy:{b['id']}", wall_ivy, main, F, c['x'], gh, x0, ((-0.2, 58), (-0.04, 34), (0.14, 20)), -0.45)
            else:
                grow(f"wisteria:{b['id']}", wisteria, main, F, c['x'], c['direction'], gh, x0, x1)

    # 지붕과 옆벽
    back = -depth / 2
    if b['roof'] == 'mansard':
        profile = [(0.25, H), (-0.9, H + 2.6), (back, H + 3.3)]
        for i, c in enumerate(centres):
            if i % 2 == rng.randrange(2):
                continue
            d0, d1 = H + 0.45, H + 1.95
            hole = (c - 0.4, c + 0.4, d0 + 0.3, d1 - 0.25)
            far.wall(F, c - 0.65, c + 0.65, d0, d1, [hole], PL)
            far.reveal(F, hole, 0.06, PL)
            pane(F, *hole, -0.06, rng.random() < 0.5)
            far.poly([F.p(c - 0.65, d0), F.p(c - 0.65, d1), F.p(c - 0.65, d1, -0.9), F.p(c - 0.65, d0, -0.9)], PL, (-1, 0, 0))
            far.poly([F.p(c + 0.65, d0), F.p(c + 0.65, d1), F.p(c + 0.65, d1, -0.9), F.p(c + 0.65, d0, -0.9)], PL, (1, 0, 0))
            far.fbox(F, c - 0.75, c + 0.75, d1, d1 + 0.1, -0.95, 0.1, 'roof', skip=('back',))
    else:
        profile = [(0.3, H), (back, H + 3.2)]
    for (da, va), (db, vb) in zip(profile, profile[1:]):
        far.poly([F.p(x0, va, da), F.p(x1, va, da), F.p(x1, vb, db), F.p(x0, vb, db)], 'roof', (0, da - db, out * (vb - va)))
    side = [(0, 0), (0, H)] + [(min(d, 0), v) for d, v in profile[1:]] + [(back, 0)]
    far.poly([F.p(x0, v, d) for d, v in side], PL, (-1, 0, 0))
    far.poly([F.p(x1, v, d) for d, v in side], PL, (1, 0, 0))
    # 굴뚝: 옆벽 가까이, 길에서 보이도록 앞쪽에
    for u in (x0 + 0.25, x1 - 1.2):
        top = H + 3.6 + rng.random() * 1.2
        far.fbox(F, u, u + 0.95, H, top, -1.7, -0.75, PL, skip=('bottom',))
        far.fbox(F, u - 0.06, u + 1.01, top, top + 0.12, -1.76, -0.69, 'stone', skip=())
        for k in range(2):
            cu, cz = u + 0.28 + k * 0.4, F.z + F.out * -1.22
            far.lathe(cu, cz, [(0.1, top + 0.12), (0.085, top + 0.5), (0.0, top + 0.5)], 8, 'stone')
    PAINT.update(plaster='plaster', wood='wood')


for one in LAYOUT['buildings']:
    building(one)
# 걷는 구간 밖의 배경 건물: 서쪽으로 이어지는 길, 동쪽 작은 광장을 두른 집들. 멀리 보이므로 빛 그림을 성기게 쓴다.
SCALE[0] = 0.4
for one in LAYOUT.get('scenery', []):
    before = len(LIGHTS)
    XF[0] = turned(*one['turn']) if 'turn' in one else None
    building(one, 'backdrop')
    if XF[0]:
        LIGHTS[before:] = [(kind, XF[0][0](at), size) for kind, at, size in LIGHTS[before:]]
    XF[0] = None
SCALE[0] = 1.0


# ── 바닥 ─────────────────────────────────────────────────────────────────────
PUDDLES = []  # x, z, 반지름 x, 반지름 z. 마른 길이라 물 고인 자리가 없다.


def road_height(x, z):
    h = 0.04 * (1 - (z / ROAD) ** 2)
    for px, pz, rx, rz in PUDDLES:
        h -= 0.035 * math.exp(-(((x - px) / rx) ** 2 + ((z - pz) / rz) ** 2) * 2)
    return max(h, -0.012) if abs(z) < ROAD - 1e-6 else 0.0


def ground():
    x0, x1 = G['x0'], G['x1']
    # 걷는 구간은 세 조각으로 나눈다. 한 조각이 너무 길면 빛 그림 한 장에 촘촘하게 들어가지 않는다.
    pieces = 3
    nears, far = [Part('ground', density=2.0) for _ in range(pieces)], Part('ground', density=0.5)
    near = lambda a, b: nears[min(pieces - 1, int(((a + b) / 2 - x0) / (x1 - x0) * pieces))]
    zs = [-ROAD + i * (2 * ROAD) / 20 for i in range(21)]

    roads = {}

    def road(pick, xs):
        for a, b in zip(xs, xs[1:]):
            part = pick(a, b)
            island = roads.setdefault((id(part), xs[0]), None) or roads.__setitem__((id(part), xs[0]), part.island()) or roads[(id(part), xs[0])]
            for c, d in zip(zs, zs[1:]):
                part.poly([(a, road_height(a, c), c), (b, road_height(b, c), c), (b, road_height(b, d), d), (a, road_height(a, d), d)],
                          'cobble', (0, 1, 0), smooth=True, island=island, luv=[(a, c), (b, c), (b, d), (a, d)])

    def walk(part, a, b, s, reach):
        part.poly([(a, 0.03, s * ROAD), (b, 0.03, s * ROAD), (b, 0.03, s * reach), (a, 0.03, s * reach)], 'paving', (0, 1, 0))
        part.poly([(a, 0, s * ROAD), (b, 0, s * ROAD), (b, 0.03, s * ROAD), (a, 0.03, s * ROAD)], 'paving', (0, 0, -s))

    road(near, [x0 + i * 0.25 for i in range(round((x1 - x0) / 0.25) + 1)])
    # 서쪽: 길이 난간까지 이어진다.
    west = LAYOUT['terrace']['x']
    road(lambda *_: far, [west + i for i in range(round(x0 - west) + 1)])
    for s in (-1, 1):
        walk(far, west, x0, s, HALF + 0.8)
    # 동쪽: 작은 광장. 돌바닥이 넓게 펴진다.
    sq = LAYOUT['square']
    far.poly([(x1, 0, sq['z0']), (sq['x1'], 0, sq['z0']), (sq['x1'], 0, sq['z1']), (x1, 0, sq['z1'])], 'cobble', (0, 1, 0))
    far.poly([(sq['x1'], 0, -3), (sq['x1'] + 14, 0, -3), (sq['x1'] + 14, 0, 5.5), (sq['x1'], 0, 5.5)], 'cobble', (0, 1, 0))  # 광장에서 더 이어지는 골목
    # 보도는 건물 앞선까지만 깐다(건물 밑은 보이지 않는다).
    cuts = sorted({*[x0 + (x1 - x0) * i / pieces for i in range(pieces + 1)],
                   *[b['x0'] for b in LAYOUT['buildings']], *[b['x1'] for b in LAYOUT['buildings']]})
    for a, b in zip(cuts, cuts[1:]):
        for s, key in ((-1, 'n'), (1, 's')):
            setback = max(o['setback'] for o in LAYOUT['buildings'] if o['side'] == key and o['x0'] < b and o['x1'] > a)
            walk(near(a, b), a, b, s, HALF + setback + 0.05)


ground()


# ── 가로등 ───────────────────────────────────────────────────────────────────
def lamps():
    part = Part('lamps')
    for lamp in LAYOUT['lamps']:
        x, z, h = lamp['x'], lamp['z'], lamp['height']
        # 유럽 옛 거리의 주철 가로등: 여덟모 받침, 마디가 있는 기둥, 사다리 걸이 가로대, 여섯모 등갓과 꼭대기 장식
        part.lathe(x, z, [(0.2, 0.03), (0.2, 0.2), (0.155, 0.27), (0.135, 0.74), (0.165, 0.8), (0.165, 0.86)], 8, 'iron', math.pi / 8, smooth=False)
        part.lathe(x, z, [(0.165, 0.86), (0.09, 0.96), (0.075, 1.3), (0.1, 1.34), (0.1, 1.4), (0.062, 1.47), (0.047, h - 0.95),
                          (0.07, h - 0.92), (0.07, h - 0.88), (0.045, h - 0.84), (0.04, h - 0.62),
                          (0.08, h - 0.58), (0.08, h - 0.54), (0.035, h - 0.48), (0.035, h - 0.4)], 12, 'iron')
        part.box((x - 0.36, h - 0.815, z - 0.014), (x + 0.36, h - 0.785, z + 0.014), 'iron')
        for ex in (x - 0.36, x + 0.36):
            part.lathe(ex, z, [(0.0, h - 0.84), (0.032, h - 0.8), (0.0, h - 0.76)], 6, 'iron')
        part.lathe(x, z, [(0.035, h - 0.4), (0.075, h - 0.385), (0.12, h - 0.34), (0.12, h - 0.31)], 6, 'iron', smooth=False)
        part.lathe(x, z, [(0.235, h + 0.12), (0.235, h + 0.15), (0.17, h + 0.235), (0.085, h + 0.32), (0.045, h + 0.37),
                          (0.06, h + 0.42), (0.03, h + 0.46), (0.0, h + 0.53)], 6, 'iron', smooth=False)
        GLASS.lathe(x, z, [(0.115, h - 0.31), (0.2, h + 0.12)], 6, 'glass', smooth=False)
        for k in range(6):
            a = k * math.tau / 6
            c, s = math.cos(a), math.sin(a)
            lo, hi = Vector((x + 0.118 * c, h - 0.31, z + 0.118 * s)), Vector((x + 0.203 * c, h + 0.12, z + 0.203 * s))
            t = Vector((-s, 0, c)) * 0.012
            part.poly([lo - t, lo + t, hi + t, hi - t], 'iron', (c, 0, s))
        GLOW.box((x - 0.035, h - 0.24, z - 0.035), (x + 0.035, h - 0.04, z + 0.035), 'glow_warm')
        LIGHTS.append(('lamp', (x, h - 0.12, z), 0.06))


lamps()


# ── 줄조명, 카페 테이블, 화분 ────────────────────────────────────────────────
def front_z(side, x):
    b = next(o for o in LAYOUT['buildings'] if o['side'] == side and o['x0'] <= x <= o['x1'])
    return (-1 if side == 'n' else 1) * (HALF + b['setback'])


def strings():
    """길을 가로질러 지그재그로 건 줄조명. 전구는 빛나는 작은 덩어리, 줄은 어두운 띠 두 장을 엇갈려 놓는다."""
    wires = Part('wires', lit=False)
    for one in LAYOUT.get('strings', []):
        a = Vector((one['xn'], one['height'], front_z('n', one['xn']) + 0.1))
        b = Vector((one['xs'], one['height'], front_z('s', one['xs']) - 0.1))
        at = lambda t: a.lerp(b, t) - Vector((0, 0.5 * 4 * t * (1 - t), 0))
        side = Vector((-(b.z - a.z), 0, b.x - a.x)).normalized()
        steps = 16
        for i in range(steps):
            p, q = at(i / steps), at((i + 1) / steps)
            for off, n in ((Vector((0, 0.009, 0)), side), (side * 0.009, (0, 1, 0))):
                wires.poly([p - off, q - off, q + off, p + off], 'silhouette', n)
        count = round((b - a).length / 0.55)
        for i in range(count):
            p = at((i + 0.5) / count)
            GLOW.lathe(p.x, p.z, [(0.0, p.y - 0.13), (0.04, p.y - 0.085), (0.0, p.y - 0.03)], 4, 'glow_warm', smooth=False)
        for t in (0.2, 0.5, 0.8):
            p = at(t)
            LIGHTS.append(('string', (p.x, p.y - 0.15, p.z), 0.1))


def props():
    part = Part('props')
    small = Part('props', density=0.6)  # 의자처럼 자잘한 면
    Y = 0.03
    for t in LAYOUT.get('tables', []):
        x, z = t['x'], t['z']
        part.lathe(x, z, [(0.21, Y), (0.21, Y + 0.025), (0.03, Y + 0.06), (0.03, Y + 0.7)], 8, 'iron')
        part.lathe(x, z, [(0.0, Y + 0.7), (0.34, Y + 0.7), (0.34, Y + 0.73), (0.0, Y + 0.73)], 12, 'marble', smooth=False)
        GLOW.box((x - 0.022, Y + 0.75, z - 0.022), (x + 0.022, Y + 0.84, z + 0.022), 'glow_warm')
        LIGHTS.append(('candle', (x, Y + 0.98, z), 0.03))
        for s in (-1, 1):
            cx = x + s * 0.6
            back = cx + s * 0.19  # 등받이는 테이블 반대쪽
            small.box((cx - 0.19, Y + 0.44, z - 0.19), (cx + 0.19, Y + 0.47, z + 0.19), 'wood')
            for lx in (cx - 0.17, cx + 0.145):
                for lz in (z - 0.17, z + 0.145):
                    top = Y + 0.88 if abs(lx + 0.0125 - back) < 0.05 else Y + 0.44
                    small.box((lx, Y, lz), (lx + 0.025, top, lz + 0.025), 'iron', skip=('-y',))
            bx = min(back, back - s * 0.025)
            for y0, y1 in ((Y + 0.62, Y + 0.68), (Y + 0.78, Y + 0.88)):
                small.box((bx, y0, z - 0.17), (bx + 0.025, y1, z + 0.17), 'wood', front='+x' if s < 0 else '-x')
    for i, p in enumerate(LAYOUT.get('planters', [])):
        x, z, kind, plant = p['x'], p['z'], p.get('kind'), p['plant']
        if kind in ('tree', 'olive'):
            # 오래된 큰 토분에 심은 올리브나무. kind 가 olive 인 것이 대표 식물이다.
            r = 0.3
            pot(part, x, z, r, Y, 1.85)
            ghost(tree, part, x, Y + r * 1.7, z, 1.75, 0.5, 0.075)
            for _ in range(12):
                rng2.random()
            if kind == 'olive':
                olive(part, x, Y + r * 1.72, z, 1.5)
            else:
                grow(f'olive:{i}', olive, part, x, Y + r * 1.72, z, 1.35, 0.55)
            continue
        if kind == 'pot':
            r = 0.2 + rng2.random() * 0.06
            pot(part, x, z, r, Y, 2.0)
            ghost(old_pot_plants, part, x, z, r, Y)
            soil = Y + r * 1.86
            if plant == 'rosemary':
                grow(f'rosemary:{i}', rosemary, part, x, soil, z, 1.25)
            else:
                grow(f'lavender:{i}', lavender, part, x, soil, z, 1.3)
            continue
        # 돌 화분: 덩굴의 밑동 둘레에 라벤더 몇 포기
        part.box((x - 0.26, Y, z - 0.26), (x + 0.26, Y + 0.5, z + 0.26), 'stone', skip=('-y',))
        part.poly([(x - 0.21, Y + 0.502, z - 0.21), (x + 0.21, Y + 0.502, z - 0.21), (x + 0.21, Y + 0.502, z + 0.21), (x - 0.21, Y + 0.502, z + 0.21)], 'bark', (0, 1, 0))
        ghost(old_box_plants, part, x, z, Y)
        grow(f'lavender:{i}', stone_box_plants, part, x, z, Y + 0.5)


def pot(part, x, z, r, Y, tall):
    """오래된 토분: 아래가 좁고, 두툼한 테두리가 있으며, 안에는 흙이 차 있다."""
    h = r * tall
    part.lathe(x, z, [(r * 0.6, Y), (r * 0.66, Y + r * 0.08), (r * 0.98, Y + h - r * 0.26), (r * 1.1, Y + h - r * 0.26), (r * 1.12, Y + h - r * 0.04), (r * 1.06, Y + h), (r * 0.92, Y + h), (r * 0.9, Y + h - r * 0.13)], 14, 'terracotta_old')
    part.lathe(x, z, [(r * 0.9, Y + h - r * 0.13), (0.0, Y + h - r * 0.1)], 14, 'bark')


def old_pot_plants(part, x, z, r, Y):
    """예전 토분의 잎 뭉치와 꽃(난수만 쓰고 버린다)."""
    flower = rng2.choice(FLOWERS)
    for k in range(6):
        a = k / 6 * math.tau + rng2.random()
        blob(part, x + r * 0.55 * math.cos(a), Y + r * 2.3 + rng2.random() * r * 0.9, z + r * 0.55 * math.sin(a), r * (0.6 + rng2.random() * 0.25), 'leaf', 6)
    for k in range(5):
        a = k / 5 * math.tau + rng2.random()
        blob(part, x + r * 1.05 * math.cos(a), Y + r * 2.6 + rng2.random() * r, z + r * 1.05 * math.sin(a), 0.05, flower, 5)


def old_box_plants(part, x, z, Y):
    """예전 돌 화분의 잎 뭉치와 꽃(난수만 쓰고 버린다)."""
    flower = rng2.choice(FLOWERS)
    blob(part, x, Y + 0.78, z, 0.36, 'leaf', 8)
    for k in range(7):
        a = k / 7 * math.tau + rng2.random()
        blob(part, x + 0.27 * math.cos(a), Y + 0.75 + rng2.random() * 0.25, z + 0.27 * math.sin(a), 0.055, flower, 5)


def stone_box_plants(part, x, z, soil):
    """돌 화분에 라벤더 두세 포기를 고르지 않게 심는다."""
    a = rng3.random() * math.tau
    for k in range(rng3.randint(2, 3)):
        q = a + k * 2.2 + rng3.random() * 0.6
        lavender(part, x + 0.11 * math.cos(q), soil, z + 0.11 * math.sin(q), 0.8 + rng3.random() * 0.3)


def stands():
    """길에 세운 이젤과 안내판. 화면은 색 면으로 그린 습작이다."""
    part = Part('props', density=1.5)
    Y = 0.03
    for e in LAYOUT.get('easels', []):
        F = Facade(e['z'], e['faces'])
        u, w, h, v0 = e['x'], 0.62, 0.8, Y + 0.72
        part.fbox(F, u - w / 2, u + w / 2, v0, v0 + h, 0, 0.025, 'canvas_blank', skip=())
        study(part, F, u - w / 2 + 0.02, u + w / 2 - 0.02, v0 + 0.02, v0 + h - 0.02, 0.03)
        for ul in (u - 0.27, u + 0.27):
            part.fbox(F, ul - 0.02, ul + 0.02, Y, v0 + h + 0.25, -0.045, 0, 'wood', skip=('bottom',))
        part.fbox(F, u - 0.36, u + 0.36, v0 - 0.035, v0, -0.045, 0.06, 'wood', skip=())
        part.fbox(F, u - 0.02, u + 0.02, Y, v0 + h + 0.25, -0.5, -0.46, 'wood', skip=('bottom',))
        part.fbox(F, u - 0.02, u + 0.02, v0 + h + 0.15, v0 + h + 0.19, -0.46, -0.045, 'wood', skip=())
    for b in LAYOUT.get('boards', []):
        # 길을 따라 걷는 사람이 보도록 동쪽과 서쪽을 본다.
        for turn in (turned, turned_east):
            XF[0] = turn(b['x'], b['z'])
            F = Facade(0, 1)
            part.fbox(F, -0.3, 0.3, Y + 0.12, Y + 1.02, 0.03, 0.06, PAINT_BOARD, skip=('back',))
            study(part, F, -0.25, 0.25, Y + 0.2, Y + 0.97, 0.065)
            for ul in (-0.3, 0.26):
                part.fbox(F, ul, ul + 0.04, Y, Y + 0.12, 0.03, 0.06, PAINT_BOARD, skip=('bottom', 'top'))
            XF[0] = None
        part.box((b['x'] - 0.03, Y + 1.02, b['z'] - 0.3), (b['x'] + 0.03, Y + 1.05, b['z'] + 0.3), PAINT_BOARD)


PAINT_BOARD = 'paint_navy'
strings()
props()
stands()


# ── 길 끝의 배경: 서쪽 난간과 그 아래 마을의 지붕, 동쪽 작은 광장의 조형물 ──────
def scenery():
    rail = Part('backdrop', density=0.6)
    x, reach = LAYOUT['terrace']['x'], HALF + 0.8
    # 돌난간: 받침, 병 모양 난간동자, 손잡이 돌
    rail.box((x - 0.19, 0, -reach), (x + 0.19, 0.2, reach), 'stone', skip=('-y',), front='+x')
    count = round(2 * reach / 0.34)
    for i in range(count):
        z = -reach + (i + 0.5) * 2 * reach / count
        rail.lathe(x, z, [(0.085, 0.2), (0.085, 0.26), (0.05, 0.3), (0.1, 0.48), (0.045, 0.74), (0.08, 0.78), (0.08, 0.84)], 6, 'stone')
    rail.box((x - 0.17, 0.84, -reach), (x + 0.17, 0.97, reach), 'stone', front='+x')
    for z in (-reach + 0.2, 0, reach - 0.2):  # 굵은 기둥
        rail.box((x - 0.22, 0, z - 0.2), (x + 0.22, 1.08, z + 0.2), 'stone', skip=('-y',), front='+x')
    # 난간 너머: 낮은 땅과 아랫마을의 지붕들. 특정한 곳을 옮긴 것이 아니라 박공지붕 집을 흩어 놓았을 뿐이다.
    town = Part('backdrop', density=0.12)
    town.poly([(x - 150, -9, -110), (x - 1, -9, -110), (x - 1, -9, 110), (x - 150, -9, 110)], 'stone', (0, 1, 0))
    town.poly([(x - 0.19, -9, -reach - 9), (x - 0.19, -9, reach + 9), (x - 0.19, 0, reach + 9), (x - 0.19, 0, -reach - 9)], 'stone', (-1, 0, 0))  # 난간 아래 축대
    walls = sorted(TINTS)
    for i in range(22):
        d = 7 + i * 3.6 + rng2.random() * 2  # 난간에서 떨어진 거리
        hx, hz = x - d, (rng2.random() - 0.5) * (14 + d * 0.9)
        w, l = 5 + rng2.random() * 4, 6 + rng2.random() * 5
        eave = -3.6 + d * 0.045 + rng2.random() * 1.4  # 멀수록 조금씩 높아져 지붕이 겹쳐 보인다.
        ridge = eave + w * 0.32
        wall = f'plaster@{rng2.choice(walls)}'
        town.box((hx - l / 2, -9, hz - w / 2), (hx + l / 2, eave, hz + w / 2), wall, skip=('-y', '+y'), front='+x')
        for s_ in (-1, 1):
            run = math.hypot(w / 2, ridge - eave)
            town.poly([(hx - l / 2 - 0.2, eave - 0.1, hz + s_ * (w / 2 + 0.25)), (hx + l / 2 + 0.2, eave - 0.1, hz + s_ * (w / 2 + 0.25)),
                       (hx + l / 2 + 0.2, ridge, hz), (hx - l / 2 - 0.2, ridge, hz)], 'roof', (0, w / 2 / run, s_ * (ridge - eave) / run))
        for e_ in (-1, 1):
            town.poly([(hx + e_ * l / 2, eave, hz - w / 2), (hx + e_ * l / 2, eave, hz + w / 2), (hx + e_ * l / 2, ridge, hz)], wall, (e_, 0, 0))
    # 광장 한가운데: 돌 받침 위의 조형물. 사람이나 동물의 모습이 아니라 물레로 돌린 듯한 추상 형태다.
    sq = LAYOUT['square']['statue']
    art = Part('backdrop', density=1.0)
    art.lathe(sq['x'], sq['z'], [(1.5, 0), (1.5, 0.18), (1.2, 0.18), (1.2, 0.36), (0.72, 0.36), (0.66, 1.25), (0.8, 1.3), (0.8, 1.42), (0.0, 1.42)], 8, 'stone', math.pi / 8, smooth=False)
    art.lathe(sq['x'], sq['z'], [(0.3, 1.42), (0.36, 1.5), (0.16, 1.72), (0.42, 2.15), (0.52, 2.5), (0.3, 2.9), (0.1, 3.05), (0.24, 3.3), (0.2, 3.5), (0.0, 3.62)], 14, 'bronze')

    for t in LAYOUT.get('trees', []):
        tree(art, t['x'], 0.0, t['z'], t['height'], t['crown'], 0.24, True)


scenery()


# ── 메시 만들기, 빛 그림용 UV, 합치기 ────────────────────────────────────────
def select(objects):
    bpy.ops.object.select_all(action='DESELECT')
    for ob in objects:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def pack_light(parts, cell=8):
    """빛을 받는 면의 섬을 한 장에 놓는다. 섬의 크기는 실제 길이 × 촘촘함에 비례하고, 섬 사이는 8픽셀(4k 기준) 띈다."""
    grid = LIGHT_SIZE // cell
    islands = []
    for part in parts:
        for faces in part.islands:
            pts = np.array([uv for f in faces for uv in part.luv[f]], np.float64) * part.density
            lo, size = pts.min(0), pts.max(0) - pts.min(0)
            islands.append((part, faces, lo, size, size[1] > size[0]))  # 세로로 긴 섬은 눕힌다
    islands.sort(key=lambda one: -min(one[3]))

    def place(scale):
        """왼쪽 아래부터 가장 낮은 자리에 놓는다. 다 들어가면 자리 목록을, 넘치면 None 을 준다."""
        sky = np.zeros(grid, np.int32)
        spots = []
        for _, _, _, size, turn in islands:
            w, h = (math.ceil(max(v, 1e-6) * scale / cell) + 1 for v in (size[::-1] if turn else size))
            if w > grid:
                return None
            tops = np.lib.stride_tricks.sliding_window_view(sky, w).max(1)
            x = int(tops.argmin())
            y = int(tops[x])
            if y + h > grid:
                return None
            sky[x:x + w] = y + h
            spots.append((x, y))
        return spots

    lo, hi = 1.0, 2000.0
    for _ in range(18):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if place(mid) else (lo, mid)
    spots = place(lo)
    for (part, faces, origin, _, turn), (x, y) in zip(islands, spots):
        for f in faces:
            out = []
            for uv in part.luv[f]:
                s, t = (np.array(uv) * part.density - origin) * lo
                if turn:
                    s, t = t, s
                out.append(((x * cell + cell / 2 + s) / LIGHT_SIZE, (y * cell + cell / 2 + t) / LIGHT_SIZE))
            part.luv[f] = out
    print(f'OK 빛 그림 — 섬 {len(islands):,}개, 4k 에서 1m 가 {lo:.0f}픽셀(바닥과 쇼윈도는 그 두 배)')


def check_light_uv(parts, size=2048):
    """빛 그림용 UV 가 0–1 안에 있고 서로 겹치지 않는지 본다. 겹치면 구운 빛이 엉뚱한 면에 묻는다."""
    count = np.zeros((size, size), np.uint8)
    for part in parts:
        me = part.ob.data
        uv = np.empty(len(me.loops) * 2, np.float32)
        me.uv_layers['Light'].data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2)
        if uv.min() < -1e-4 or uv.max() > 1 + 1e-4:
            raise SystemExit('빛 그림용 UV 가 0–1 을 벗어났다')
        for poly in me.polygons:
            pts = uv[poly.loop_start:poly.loop_start + poly.loop_total] * size
            for k in range(1, len(pts) - 1):
                a, b, c = pts[0], pts[k], pts[k + 1]
                lo = np.floor(np.minimum(np.minimum(a, b), c)).astype(int).clip(0, size - 1)
                hi = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int).clip(1, size)
                ys, xs = np.mgrid[lo[1]:hi[1], lo[0]:hi[0]]
                px, py = xs + 0.5, ys + 0.5
                e = lambda p, q: (q[0] - p[0]) * (py - p[1]) - (q[1] - p[1]) * (px - p[0])
                w0, w1, w2 = e(a, b), e(b, c), e(c, a)
                inside = ((w0 > 0) & (w1 > 0) & (w2 > 0)) | ((w0 < 0) & (w1 < 0) & (w2 < 0))
                count[lo[1]:hi[1], lo[0]:hi[0]] += inside.astype(np.uint8)
    used, over = (count > 0).mean(), (count > 1).mean()
    if os.environ.get('ARTSTREET_UV_DEBUG'):  # 펼친 모양을 눈으로 볼 때
        np.save(os.environ['ARTSTREET_UV_DEBUG'], count)
    print(f'OK 빛 그림 UV — 채움 {used:.1%}, 겹침 {over:.3%}')
    if over > 0.002:
        raise SystemExit('빛 그림용 UV 가 겹친다')


pack_light([one for one in PARTS if one.lit])
for one in PARTS:
    one.build()
check_light_uv([one for one in PARTS if one.lit])
OBJECTS = {}
for target in dict.fromkeys(one.target for one in PARTS):
    group = [one.ob for one in PARTS if one.target == target]
    if len(group) > 1:
        select(group)
        bpy.ops.object.join()
    group[0].name = group[0].data.name = target
    OBJECTS[target] = group[0]


# ── 재질 ─────────────────────────────────────────────────────────────────────
def kelvin(k):
    """색온도 → 선형 RGB (대략)."""
    t = k / 100
    r = 255 if t <= 66 else 329.7 * (t - 60) ** -0.1332
    g = 99.47 * math.log(t) - 161.12 if t <= 66 else 288.12 * (t - 60) ** -0.0755
    b = 255 if t >= 66 else (0 if t <= 19 else 138.52 * math.log(t - 10) - 305.04)
    return tuple(((min(max(c, 0), 255) / 255) ** 2.2) for c in (r, g, b))


def setup_materials():
    """Blender 안에서 굽고 미리 보기 위한 재질. GLB 에는 이름만 나간다."""
    lin = lambda h: tuple((((h >> k) & 255) / 255) ** 2.2 for k in (16, 8, 0))
    # 회벽은 건물마다 그림에 색을 곱한 재질을 따로 둔다.
    textured = [(use, source, None) for use, source in WANTED.items()] + [(f'plaster@{c}', WANTED['plaster'], v) for c, v in TINTS.items()]
    for use, source, tint in textured:
        mat = material(use)
        mat.use_nodes = True
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        bsdf = nodes['Principled BSDF']

        def image(kind, colour):
            node = nodes.new('ShaderNodeTexImage')
            node.image = bpy.data.images.load(os.path.join(RAW, source, f'{kind}.jpg'), check_existing=True)
            if not colour:
                node.image.colorspace_settings.name = 'Non-Color'
            return node

        colour = image('diffuse', True).outputs['Color']
        if tint is not None:
            mix = nodes.new('ShaderNodeMix')
            mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
            # 색 섞기의 소켓은 이름이 겹쳐(숫자·벡터·색) 번호로 고른다: 0 = 세기, 6·7 = 색 A·B, 출력 2 = 색
            mix.inputs[0].default_value = 1.0
            links.new(colour, mix.inputs[6])
            mix.inputs[7].default_value = (*lin(tint), 1)
            colour = mix.outputs[2]
        links.new(colour, bsdf.inputs['Base Color'])
        split = nodes.new('ShaderNodeSeparateColor')
        links.new(image('arm', False).outputs['Color'], split.inputs['Color'])
        links.new(split.outputs['Green'], bsdf.inputs['Roughness'])
        bump = nodes.new('ShaderNodeNormalMap')
        links.new(image('normal', False).outputs['Color'], bump.inputs['Color'])
        links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    plain = {'iron': ((0.03, 0.03, 0.035), 0.45, 1.0), 'frame_gilt': ((0.83, 0.6, 0.22), 0.35, 1.0),
             'canvas_blank': ((0.82, 0.81, 0.77), 0.9, 0.0), 'silhouette': ((0.012, 0.014, 0.022), 1.0, 0.0),
             'awning_red': ((0.45, 0.06, 0.05), 0.85, 0.0),
             'awning_cream': ((0.78, 0.7, 0.52), 0.85, 0.0), 'awning_ochre': (lin(0xc98a2b), 0.85, 0.0), 'awning_burgundy': (lin(0x6e2233), 0.85, 0.0),
             'paint_sage': (lin(0x8a9a7b), 0.55, 0.0), 'terracotta': (lin(0xb5653f), 0.85, 0.0), 'bronze': (lin(0x6b5a3c), 0.4, 1.0),
             'art_sky': (lin(0x7fa8c9), 0.8, 0.0), 'art_ochre': (lin(0xd9a441), 0.8, 0.0), 'art_rose': (lin(0xc9736b), 0.8, 0.0),
             'art_teal': (lin(0x2f6f6a), 0.8, 0.0), 'art_ink': (lin(0x2b2f4a), 0.8, 0.0), 'art_cream': (lin(0xf1e6cf), 0.8, 0.0),
             'leaf': ((0.07, 0.2, 0.05), 0.8, 0.0), 'leaf_dark': ((0.035, 0.11, 0.035), 0.85, 0.0), 'leaf_light': ((0.17, 0.33, 0.07), 0.75, 0.0),
             'leaf_olive': (lin(0x5a6b3c), 0.85, 0.0), 'leaf_sage': (lin(0x9aa68a), 0.9, 0.0), 'bark': (lin(0x6e665a), 0.95, 0.0), 'terracotta_old': (lin(0x9a7560), 0.95, 0.0), 'flower_red': ((0.75, 0.06, 0.1), 0.7, 0.0),
             'flower_yellow': ((0.9, 0.62, 0.08), 0.7, 0.0), 'marble': ((0.8, 0.78, 0.74), 0.3, 0.0),
             'flower_pink': (lin(0xf08fb0), 0.7, 0.0), 'flower_purple': (lin(0xa98be0), 0.7, 0.0), 'flower_white': (lin(0xf3efe2), 0.7, 0.0),
             'paint_navy': (lin(0x2c4672), 0.55, 0.0), 'paint_cream': (lin(0xe9e2d0), 0.55, 0.0),
             'paint_burgundy': (lin(0x451a23), 0.55, 0.0), 'paint_grey': (lin(0x7388a0), 0.55, 0.0)}
    for name, (colour, rough, metal) in plain.items():
        mat = material(name)
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes['Principled BSDF']
        bsdf.inputs['Base Color'].default_value = (*colour, 1)
        bsdf.inputs['Roughness'].default_value = rough
        bsdf.inputs['Metallic'].default_value = metal
    # 유리: 빛이 그대로 지나가고 살짝 비친다.
    mat = material('glass')
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.remove(nodes['Principled BSDF'])
    mix, clear, gloss = nodes.new('ShaderNodeMixShader'), nodes.new('ShaderNodeBsdfTransparent'), nodes.new('ShaderNodeBsdfGlossy')
    gloss.inputs['Roughness'].default_value = 0.02
    mix.inputs['Fac'].default_value = 0.12
    links.new(clear.outputs['BSDF'], mix.inputs[1])
    links.new(gloss.outputs['BSDF'], mix.inputs[2])
    links.new(mix.outputs['Shader'], nodes['Material Output'].inputs['Surface'])
    mat = material('glow_warm')
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.remove(nodes['Principled BSDF'])
    glow = nodes.new('ShaderNodeEmission')
    glow.inputs['Color'].default_value = (*kelvin(2700), 1)
    glow.inputs['Strength'].default_value = GLOW_STRENGTH
    links.new(glow.outputs['Emission'], nodes['Material Output'].inputs['Surface'])


# ── 빛 ───────────────────────────────────────────────────────────────────────
GLOW_STRENGTH = 3.0
# 해가 아직 떠 있어 등불은 약하게만 보탠다.
LAMP_WATTS = 45.0
SHOP_WATTS = 20.0
STRING_WATTS = 12.0  # 줄조명 한 줄에 셋
CANDLE_WATTS = 2.0
SKY_STRENGTH = float(os.environ.get('SKY', 0.25))
SUN_ELEVATION = 16.0  # 도. 해 지기 한 시간쯤 전의 낮은 해
SUN_SKEW = float(os.environ.get('SKEW', 6.0))  # 도. 해는 길이 뻗은 서쪽(-x)에서 남쪽(+z)으로 이만큼 비켜 있어, 북쪽 줄의 앞면을 비스듬히 쓸고 길 위에 길게 든다.
SUN_STRENGTH = float(os.environ.get('SUN', 2.8))  # W/m²
SUN_KELVIN = 3400
LIGHT_QUALITY = 90
LIGHT_RANGE = 4.0  # 구운 빛 그림의 1.0 이 뜻하는 빛의 양
BLEED = 16  # 섬 가장자리를 번지게 하는 픽셀 수(4k 기준)


WALL_WATTS = 6.0  # 문 옆 벽등
POINTS = {'lamp': (LAMP_WATTS, 2200), 'string': (STRING_WATTS, 2700), 'candle': (CANDLE_WATTS, 2000), 'wall': (WALL_WATTS, 2400)}  # 와트, 색온도


def setup_lights():
    # 해 질 녘의 하늘: 서쪽(-x) 낮은 곳에 해가 있다. 하늘은 중립에 가까운 간접광을, 따로 둔 해가 따뜻한 직사광을 준다.
    world = bpy.data.worlds.new('golden')
    world.use_nodes = True
    sky = world.node_tree.nodes.new('ShaderNodeTexSky')
    sky.sky_type = 'MULTIPLE_SCATTERING'
    sky.sun_elevation, sky.sun_rotation, sky.sun_disc = math.radians(SUN_ELEVATION), math.radians(270 - SUN_SKEW), False
    back = world.node_tree.nodes['Background']
    world.node_tree.links.new(sky.outputs[0], back.inputs['Color'])
    back.inputs['Strength'].default_value = SKY_STRENGTH
    scene.world = world
    el, skew = math.radians(SUN_ELEVATION), math.radians(SUN_SKEW)
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy, sun.color, sun.angle = SUN_STRENGTH, kelvin(SUN_KELVIN), math.radians(1.5)
    ob = bpy.data.objects.new('sun', sun)
    ob.rotation_euler = P(math.cos(el) * math.cos(skew), -math.sin(el), -math.cos(el) * math.sin(skew)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(ob)
    for kind, at, size in LIGHTS:
        if kind in POINTS:
            data = bpy.data.lights.new(kind, 'POINT')
            data.energy, data.color, data.shadow_soft_size = POINTS[kind][0], kelvin(POINTS[kind][1]), size
        else:
            data = bpy.data.lights.new('shop', 'AREA')
            data.shape, data.size, data.size_y = 'RECTANGLE', size, 0.2
            data.energy, data.color = SHOP_WATTS, kelvin(2700)
        ob = bpy.data.objects.new(data.name, data)
        ob.location = P(*at)
        scene.collection.objects.link(ob)


def setup_cycles(samples):
    scene.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for device in prefs.devices:
            device.use = True
        scene.cycles.device = 'GPU'
    except Exception as error:  # noqa: BLE001
        print('WARN GPU 를 쓸 수 없어 CPU 로 그린다:', error)
        scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True


def preview(path):
    """출발 자리 눈높이에서 길을 따라 본 그림 한 장."""
    setup_cycles(64)
    cam = bpy.data.objects.new('eye', bpy.data.cameras.new('eye'))
    cam.data.lens_unit, cam.data.angle = 'FOV', math.radians(75)
    eye = EYE or [G['x0'] + 1.5, 1.6, 0, G['x0'] + 2.5, 1.6, 0]
    cam.location = P(*eye[:3])
    cam.rotation_euler = (P(*eye[3:]) - P(*eye[:3])).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = 1280, 720
    for name in ('AgX', 'Filmic', 'Standard'):
        try:
            scene.view_settings.view_transform = name
            break
        except TypeError:
            continue
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = os.path.abspath(path)
    bpy.ops.render.render(write_still=True)


# ── 빛 굽기, 반사용 환경, 하늘 ───────────────────────────────────────────────
def srgb(linear):
    linear = np.clip(linear, 0, 1)
    return np.where(linear <= 0.0031308, linear * 12.92, 1.055 * linear ** (1 / 2.4) - 0.055)


def save_webp(name, rgb, quality):
    """rgb: (높이, 너비, 3) 선형 값, 0행이 아래. sRGB 로 바꿔 WebP 로 쓴다."""
    h, w = rgb.shape[:2]
    out = bpy.data.images.new(name, w, h, alpha=False)
    out.pixels.foreach_set(np.dstack([srgb(rgb), np.ones((h, w, 1))]).astype(np.float32).ravel())
    out.file_format = 'WEBP'
    out.filepath_raw = os.path.join(OUT, name)
    out.save(quality=quality)
    bpy.data.images.remove(out)


def pixels_of(image):
    w, h = image.size
    data = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(data)
    return data.reshape(h, w, 4)


def render_views():
    """probe.hdr(길 가운데에서 본 장면)와 sky.webp(건물 없는 하늘). three.js 의 등장방형 방향에 맞춰 +x 를 가운데에 둔다."""
    cam = bpy.data.objects.new('around', bpy.data.cameras.new('around'))
    cam.data.type = 'PANO'
    cam.data.panorama_type = 'EQUIRECTANGULAR'
    cam.location = P(*LAYOUT.get('probe', [(G['x0'] + G['x1']) / 2, 1.6, 0]))
    cam.rotation_euler = Vector((1, 0, 0)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam
    setup_cycles(128)
    scene.render.resolution_x, scene.render.resolution_y = 1024, 512
    scene.render.image_settings.file_format = 'HDR'
    scene.render.filepath = os.path.join(OUT, 'probe.hdr')
    bpy.ops.render.render(write_still=True)
    # 하늘만: 물체를 모두 숨기고 그린다. 값은 장면의 빛 그대로(1.0 에서 잘림).
    hidden = [ob for ob in scene.objects if ob.type in ('MESH', 'LIGHT')]
    for ob in hidden:
        ob.hide_render = True
    scene.cycles.samples, scene.cycles.use_denoising = 4, False
    scene.render.resolution_x, scene.render.resolution_y = 4096, 2048
    scene.render.image_settings.file_format = 'OPEN_EXR'
    with tempfile.TemporaryDirectory() as tmp:
        scene.render.filepath = os.path.join(tmp, 'sky.exr')
        bpy.ops.render.render(write_still=True)
        image = bpy.data.images.load(scene.render.filepath)
        sky = pixels_of(image)[..., :3].copy()
        bpy.data.images.remove(image)
    half = sky.shape[0] // 2
    sky[:half] = sky[half][None] * 0.8  # 지평선 아래는 지평선 색으로 채운다(셰이더는 검게 둔다).
    save_webp('sky.webp', sky, 90)
    for ob in hidden:
        ob.hide_render = False
    bpy.data.objects.remove(cam)


def bake_light():
    """빛을 받는 면에 닿는 빛(직접 + 간접, 재질 색은 뺌)을 두 번째 UV 에 굽는다."""
    lit = [OBJECTS[t] for t in dict.fromkeys(one.target for one in PARTS if one.lit)]
    image = bpy.data.images.new('light', LIGHT_SIZE, LIGHT_SIZE, alpha=True, float_buffer=True)
    image.colorspace_settings.name = 'Non-Color'
    image.generated_color = (0, 0, 0, 0)
    for ob in lit:
        ob.data.uv_layers.active = ob.data.uv_layers['Light']
        for slot in ob.material_slots:
            tree = slot.material.node_tree
            if 'bake' not in tree.nodes:
                node = tree.nodes.new('ShaderNodeTexImage')
                node.name, node.image = 'bake', image
                # 굽는 값은 면의 모양으로만 정한다: 법선 그림을 떼고, 색 그림은 평균색으로 바꾸고(무늬가 빛에 찍히지 않게),
                # 금속도 빛을 받게 한다.
                bsdf = tree.nodes['Principled BSDF']
                for link in list(bsdf.inputs['Normal'].links) + list(bsdf.inputs['Roughness'].links):
                    tree.links.remove(link)
                bsdf.inputs['Roughness'].default_value = 1.0
                for link in list(bsdf.inputs['Base Color'].links):
                    source, tint = link.from_node, np.ones(3)
                    if source.bl_idname == 'ShaderNodeMix':  # 색을 곱한 회벽: 그림의 평균색에 그 색을 곱한다.
                        tint = np.array(source.inputs[7].default_value[:3])
                        source = source.inputs[6].links[0].from_node
                    mean = pixels_of(source.image)[::8, ::8, :3].mean((0, 1))
                    bsdf.inputs['Base Color'].default_value = (*(((mean + 0.055) / 1.055) ** 2.4 * tint), 1)
                    tree.links.remove(link)
                bsdf.inputs['Metallic'].default_value = 0.0
            tree.nodes.active = tree.nodes['bake']
    setup_cycles(256)
    scene.cycles.bake_type = 'DIFFUSE'
    scene.render.bake.use_pass_direct, scene.render.bake.use_pass_indirect, scene.render.bake.use_pass_color = True, True, False
    scene.render.bake.margin = 0
    scene.render.bake.use_clear = False
    for ob in lit:  # 한 번에 한 물체씩 같은 그림에 굽는다.
        bpy.ops.object.select_all(action='DESELECT')
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, uv_layer='Light', margin=0, use_clear=False)
    baked = pixels_of(image)
    # Cycles 의 확산광(색 뺌)은 면에서 나가는 빛(= 닿는 빛 ÷ π)이다. three.js 는 닿는 빛을 받으므로 π 를 곱한다.
    light, cover = baked[..., :3] * math.pi, baked[..., 3] > 0.5
    over = float((light[cover].max(1) > LIGHT_RANGE).mean())
    dark = float((light[cover].max(1) < 1e-4).mean())
    print(f'OK 구운 빛 — 덮인 픽셀 {cover.mean():.1%}, 가장 밝은 값 {light[cover].max():.2f}, 중간값 {np.median(light[cover].max(1)):.3f}, 범위 넘음 {over:.2%}, 빛 없음 {dark:.2%}')
    if over > 0.005:
        print(f'WARN 구운 빛이 LIGHT_RANGE({LIGHT_RANGE}) 를 넘는 픽셀이 {over:.2%} 다. 밝은 곳이 하얗게 잘린다.')
    # 섬 가장자리를 바깥으로 번지게 한다(이웃 섬과는 가운데에서 만난다).
    for _ in range(BLEED):
        grown, count = np.zeros_like(light), np.zeros(cover.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            grown += np.roll(light * cover[..., None], (dy, dx), (0, 1))
            count += np.roll(cover, (dy, dx), (0, 1))
        fill = ~cover & (count > 0)
        light[fill] = grown[fill] / count[fill][:, None]
        cover = cover | fill
    light = light / LIGHT_RANGE
    for size, name in ((4096, 'light_4k.webp'), (2048, 'light_2k.webp'), (1024, 'light_1k.webp')):
        k = LIGHT_SIZE // size
        save_webp(name, light.reshape(size, k, size, k, 3).mean((1, 3)), LIGHT_QUALITY)
    bpy.data.images.remove(image)


def write_load():
    plan = {
        'lightRange': int(LIGHT_RANGE),
        'common': ['slice.glb', 'probe.hdr', 'sky.webp'],
        'low': {'light': 'light_1k.webp', 'maps': ['c']},
        'medium': {'light': 'light_2k.webp', 'maps': ['c', 'n', 'orm']},
        'high': {'light': 'light_4k.webp', 'maps': ['c', 'n', 'orm']},
        'materials': list(WANTED),
        # 이 굽기가 어느 GLB 의 것인지(바이트 수). 굽기가 중간에 실패하면 지난 값이 남아 검사에서 걸린다.
        'sceneBytes': os.path.getsize(os.path.join(OUT, 'slice.glb')),
    }
    with open(os.path.join(OUT, 'load.json'), 'w', encoding='utf8') as file:
        json.dump(plan, file, ensure_ascii=False, indent=2)
        file.write('\n')


# ── 재질 그림과 GLB 내보내기 ─────────────────────────────────────────────────
def export_textures():
    for use, source in WANTED.items():
        for kind, suffix in (('diffuse', 'c'), ('normal', 'n'), ('arm', 'orm')):
            src = bpy.data.images.load(os.path.join(RAW, source, f'{kind}.jpg'))
            if tuple(src.size) != (TEX_SIZE, TEX_SIZE):
                src.scale(TEX_SIZE, TEX_SIZE)
            pixels = np.empty(TEX_SIZE * TEX_SIZE * 4, np.float32)
            src.pixels.foreach_get(pixels)
            out = bpy.data.images.new(f'{use}_{suffix}', TEX_SIZE, TEX_SIZE, alpha=False)
            out.pixels.foreach_set(pixels)
            out.file_format = 'WEBP'
            out.filepath_raw = os.path.join(OUT, 'tex', f'{use}_{suffix}.webp')
            out.save(quality=85)
            bpy.data.images.remove(out)
            bpy.data.images.remove(src)


def export_glb():
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(OUT, 'slice.glb'),
        export_format='GLB',
        export_apply=True,
        export_yup=True,
        export_materials='EXPORT',
        export_image_format='NONE',
        export_cameras=False,
        export_lights=False,
        export_animations=False,
        export_draco_mesh_compression_enable=True,
        export_draco_position_quantization=14,
        export_draco_texcoord_quantization=14,
    )


export_textures()
export_glb()  # 재질에 그림을 잇기 전에 내보내 GLB 에 이름만 남긴다.
triangles = sum(len(p.vertices) - 2 for ob in OBJECTS.values() for p in ob.data.polygons)
print(f'OK slice.glb — 메시 {len(OBJECTS)}개, 삼각형 {triangles:,}개')
print('OK 대표 식물 —', ', '.join(f'{name} {n}' for name, n in COUNT.items()))
if PREVIEW or not NO_BAKE:
    setup_materials()
    setup_lights()
if PREVIEW:
    preview(PREVIEW)
if not NO_BAKE:
    started = time.time()
    render_views()
    bake_light()
    write_load()
    print(f'OK 굽기 끝 — {time.time() - started:.0f}초')
