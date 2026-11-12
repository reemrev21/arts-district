# 예술의 거리 시험 토막(저녁 거리 30m)을 짓고 내보낸다. 모델은 모두 이 스크립트가 만들고,
# 재질 그림만 CC0 자료(data/raw/street, 출처는 data/street-sources.json)를 쓴다.
#
#   blender -b -P scripts/blender/artstreet_slice.py -- public/artstreet [--no-bake] [--preview 그림.png [--eye x,y,z,x,y,z]]
#   (--eye 는 미리 보기의 눈 자리와 바라보는 점. 없으면 출발 자리에서 길을 따라 본다.)
#
# 결과: slice.glb (Draco, 재질은 이름만), tex/<쓰임새>_{c,n,orm}.webp
# 배치 수치는 data/artstreet-layout.json 에서 읽는다. 사이트 좌표(+x 동, +z 남, y 가 위)로 짓고
# P() 에서 Blender 좌표로 바꾼다. 사람·간판 글자·실재하는 상표는 넣지 않는다.
# 줄조명·차양·꽃 상자·카페 테이블·화분·발코니·덩굴·벽등·걸이 간판(글자 없는 판)도 모두 이 스크립트가 만든 모양이고 색만 칠한 재질을 쓴다.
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
        self.target, self.density, self.lit = target, density, lit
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


GLASS = Part('window_glass', lit=False)
GLOW = Part('glow', lit=False)
G = LAYOUT['ground']
HALF, KERB = G['half'], G['kerb']
ROAD = HALF - KERB
# 건물마다 다른 회벽 색(재질 그림에 곱한다)과 칠한 문틀·덧문의 색. 사이트의 ART_TINTS, PLAIN 과 맞춘다.
TINTS = {'butter': 0xffe2a6, 'rose': 0xf6c3b6, 'sky': 0xc3d6e6, 'cream': 0xfff2d6}
PAINTS = {'n1': ('butter', 'paint_navy'), 'n2': ('rose', 'paint_cream'), 's1': ('sky', 'paint_burgundy'), 's2': ('cream', 'paint_grey')}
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

def easel_and_frame(F, cu, floor_v, fr):
    """쇼윈도 안의 이젤과 금빛 액자, 빈 화면. 이 화면에 뒤 단계에서 그림이 걸린다."""
    part = Part('frame', density=2.0)
    w, h, cy = fr['width'], fr['height'], fr['centerY']
    u0, u1, v0, v1 = cu - w / 2, cu + w / 2, cy - h / 2, cy + h / 2
    b = 0.09
    for a, c, d, e in [(u0, u1, v0, v0 + b), (u0, u1, v1 - b, v1), (u0, u0 + b, v0 + b, v1 - b), (u1 - b, u1, v0 + b, v1 - b)]:
        part.fbox(F, a, c, d, e, 0, 0.05, 'frame_gilt', skip=())
    part.poly([F.p(u0 + b, v0 + b, 0.02), F.p(u1 - b, v0 + b, 0.02), F.p(u1 - b, v1 - b, 0.02), F.p(u0 + b, v1 - b, 0.02)], 'canvas_blank', F.n)
    # 이젤: 앞다리 둘, 받침대, 뒷다리
    for ul in (cu - 0.38, cu + 0.38):
        part.fbox(F, ul - 0.025, ul + 0.025, floor_v, v1 + 0.3, -0.05, 0, 'wood', skip=('bottom',))
    part.fbox(F, cu - 0.5, cu + 0.5, v0 - 0.04, v0, -0.05, 0.07, 'wood', skip=())
    part.fbox(F, cu - 0.025, cu + 0.025, floor_v, v1 + 0.3, -0.42, -0.37, 'wood', skip=('bottom',))
    part.fbox(F, cu - 0.025, cu + 0.025, v1 + 0.2, v1 + 0.25, -0.37, -0.05, 'wood', skip=())


def blob(part, x, y, z, r, mat, sides=6):
    """둥근 덩어리(잎 뭉치, 꽃). (x, y, z) 는 가운데."""
    part.lathe(x, z, [(0.0, y - r * 0.8), (r * 0.85, y - r * 0.35), (r, y + r * 0.2), (r * 0.6, y + r * 0.75), (0.0, y + r)], sides, mat, rng2.random() * math.tau)


def plants(part, x0, x1, y, z, flower):
    """x0–x1 에 잎 뭉치와 꽃을 심는다. y 는 흙 높이."""
    count = max(2, round((x1 - x0) / 0.24))
    for i in range(count):
        x = x0 + (i + 0.5) * (x1 - x0) / count
        blob(part, x, y + 0.07 + rng2.random() * 0.05, z + (rng2.random() - 0.5) * 0.05, 0.13 + rng2.random() * 0.04, 'leaf')
        for _ in range(2):
            blob(part, x + (rng2.random() - 0.5) * 0.2, y + 0.2 + rng2.random() * 0.06, z + (rng2.random() - 0.5) * 0.16, 0.045, flower, 5)


def flower_box(part, F, u0, u1, v, d=0.14):
    """난간 밖에 건 꽃 상자. d 는 벽에서 상자 안쪽 면까지."""
    part.fbox(F, u0, u1, v, v + 0.2, d, d + 0.22, PAINT['wood'], skip=())
    plants(part, u0 + 0.05, u1 - 0.05, v + 0.2, F.z + F.out * (d + 0.11), rng2.choice(FLOWERS))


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


def hanging_sign(part, F, u, v):
    """벽에서 뻗은 주철 팔에 건 판. 글자도 그림도 없다."""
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
            part.lathe(fu, F.z + F.out * (0.27 + rng2.random() * 0.06), [(0.0, top - length), (r * 0.6, top - length * 0.7), (r, top - 0.08), (0.0, top)], 5, 'flower_purple', rng2.random() * math.tau)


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
    """불 켜진 가게의 뒷벽에 건 금빛 액자와 빈 화면(B 는 뒷벽의 좌표)."""
    count = 2 if u1 - u0 > 2.4 else 1
    for i in range(count):
        cu = u0 + (i + 0.5) * (u1 - u0) / count
        w, h = 0.55 + rng2.random() * 0.4, 0.6 + rng2.random() * 0.5
        cy = (sill + top) / 2 + 0.15
        a, c, d, e, b = cu - w / 2, cu + w / 2, cy - h / 2, cy + h / 2, 0.06
        for fa, fc, fd, fe in [(a, c, d, d + b), (a, c, e - b, e), (a, a + b, d + b, e - b), (c - b, c, d + b, e - b)]:
            part.fbox(B, fa, fc, fd, fe, 0, 0.04, 'frame_gilt')
        part.poly([B.p(a + b, d + b, 0.015), B.p(c - b, d + b, 0.015), B.p(c - b, e - b, 0.015), B.p(a + b, e - b, 0.015)], 'canvas_blank', B.n)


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


def building(b):
    out = 1 if b['side'] == 'n' else -1
    F = Facade(-out * (HALF + b['setback']), out)
    x0, x1, fh, floors, depth = b['x0'], b['x1'], b['floorHeight'], b['floors'], b['depth']
    name = f"building_{b['id']}"
    main = Part(name)
    far = Part(name, density=0.5)  # 지붕·옆벽처럼 길에서 멀리 보이는 면
    gh = fh + 0.4
    H = gh + (floors - 1) * fh
    win = LAYOUT['window'] if LAYOUT['window']['building'] == b['id'] else None
    TOP, SILL = 3.0, 0.6
    wall_colour, joinery = PAINTS[b['id']]
    PAINT.update(plaster=f'plaster@{wall_colour}', wood=joinery)
    PL, grand = PAINT['plaster'], b['roof'] == 'mansard'  # grand: 발코니가 있는 큰 건물

    # 1층: 가게 앞
    def bays(a, c):
        n = max(1, round((c - a) / 3.4))
        w = (c - a) / n
        return [(a + i * w + 0.35, a + (i + 1) * w - 0.35) for i in range(n)]

    spans = bays(x0, win['x0'] - 0.3) + bays(win['x1'] + 0.3, x1) if win else bays(x0, x1)
    door = rng.randrange(len(spans))
    awning_colour = rng2.choice(['awning_red', 'awning_cream', 'awning_blue'])
    holes = []
    for i, (a, c) in enumerate(spans):
        if i == door:
            m = (a + c) / 2
            holes.append((m - 0.7, m + 0.7, 0, 2.75))
            door_bay(main, F, m - 0.7, m + 0.7, 2.75)
            wall_lantern(main, F, m - 1.0, 2.05)
            hanging_sign(main, F, m + 1.05, 3.02)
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
    main.wall(F, x0, x1, 0, gh, holes, 'stone')
    main.fbox(F, x0, x1, 0, 0.35, 0, 0.04, 'stone', skip=('back', 'bottom'))
    main.fbox(F, x0, x1, gh - 0.24, gh, 0, 0.2, 'stone')
    main.fbox(F, x0, x1, gh - 0.34, gh - 0.24, 0, 0.1, 'stone')

    # 위층: 회벽, 세로로 긴 창, 돌림띠
    cols = max(2, round((x1 - x0) / 2.7))
    centres = [x0 + (i + 0.5) * (x1 - x0) / cols for i in range(cols)]
    for f in range(1, floors):
        base = gh + (f - 1) * fh
        v0, v1 = base + (0.35 if f == 1 else 0.75), base + fh - 0.6
        holes = [(c - 0.56, c + 0.56, v0, v1) for c in centres]
        main.wall(F, x0, x1, base, base + fh, holes, PL)
        for hole in holes:
            lit_window = rng.random() < 0.5
            rng.random()  # 예전에는 덧문을 창마다 골랐다. 다른 배치가 바뀌지 않게 순서만 지킨다.
            # 큰 건물은 2층에 발코니, 나머지는 창마다 덧문과 난간
            upper_window(main, F, hole, lit_window, not grand, f == 1 and not grand)
            if f == 1 and rng2.random() < 0.7:
                if grand:
                    flower_box(main, F, hole[0] - 0.1, hole[1] + 0.1, hole[2] + 0.3, 0.66)
                else:
                    flower_box(main, F, hole[0], hole[1], hole[2] + 0.1)
            if f == 1 and not grand:
                pediment(main, F, hole[0] - 0.24, hole[1] + 0.24, hole[3] + 0.2)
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
            climber(main, F, c['x'], c['direction'], gh, x0, x1)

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


# ── 바닥 ─────────────────────────────────────────────────────────────────────
PUDDLES = [(6.0, 1.2, 1.3, 0.7), (12.5, -1.5, 0.9, 0.6), (19.2, -1.3, 1.5, 0.8), (25.0, 0.9, 1.1, 0.7)]  # x, z, 반지름 x, 반지름 z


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
    for a in (x0 - 8, x1):
        road(lambda *_: far, [a + i for i in range(9)])
        for s in (-1, 1):
            walk(far, a, a + 8, s, HALF + 0.8)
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
    for p in LAYOUT.get('planters', []):
        x, z = p['x'], p['z']
        part.box((x - 0.26, Y, z - 0.26), (x + 0.26, Y + 0.5, z + 0.26), 'stone', skip=('-y',))
        flower = rng2.choice(FLOWERS)
        blob(part, x, Y + 0.78, z, 0.36, 'leaf', 8)
        for k in range(7):
            a = k / 7 * math.tau + rng2.random()
            blob(part, x + 0.27 * math.cos(a), Y + 0.75 + rng2.random() * 0.25, z + 0.27 * math.sin(a), 0.055, flower, 5)


strings()
props()


# ── 양 끝: 길을 막는 어두운 건물 실루엣 ──────────────────────────────────────
def ends():
    part = Part('ends', lit=False)
    for side, inner in ((-1, G['x0']), (1, G['x1'])):
        outer = inner + side * 8
        mid = inner + side * (3.5 + rng.random())
        for s in (-1, 1):
            for a, b in ((inner, mid), (mid, outer)):
                h = 11 + rng.random() * 4.5
                part.box((min(a, b), 0, min(s * (HALF + 0.3), s * 14)), (max(a, b), h, max(s * (HALF + 0.3), s * 14)), 'silhouette', skip=('-y',))
        cuts = [-(HALF + 0.3), -1.4 + rng.random(), 1.0 + rng.random(), HALF + 0.3]
        for c, d in zip(cuts, cuts[1:]):
            h = 10 + rng.random() * 6
            part.box((min(outer, outer + side * 4), 0, c), (max(outer, outer + side * 4), h, d), 'silhouette', skip=('-y',))
            n = max(1, round((d - c) / 1.7))
            for row in range(int((h - 4.6) // 3.2)):
                for i in range(n):
                    if rng.random() > 0.3:
                        continue
                    wz, wy = c + (i + 0.5) * (d - c) / n, 4.6 + row * 3.2
                    xw = outer - side * 0.02
                    GLOW.poly([(xw, wy, wz - 0.4), (xw, wy, wz + 0.4), (xw, wy + 1.5, wz + 0.4), (xw, wy + 1.5, wz - 0.4)], 'glow_warm', (-side, 0, 0))


ends()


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
             'awning_cream': ((0.78, 0.7, 0.52), 0.85, 0.0), 'awning_blue': ((0.07, 0.14, 0.33), 0.85, 0.0),
             'leaf': ((0.07, 0.2, 0.05), 0.8, 0.0), 'flower_red': ((0.75, 0.06, 0.1), 0.7, 0.0),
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
LAMP_WATTS = 500.0
SHOP_WATTS = 40.0
STRING_WATTS = 60.0  # 줄조명 한 줄에 셋
CANDLE_WATTS = 2.0
SKY_STRENGTH = 2.0
SUN_ELEVATION = -3.0  # 도. 지평선 아래
LIGHT_QUALITY = 90
LIGHT_RANGE = 4.0  # 구운 빛 그림의 1.0 이 뜻하는 빛의 양
BLEED = 16  # 섬 가장자리를 번지게 하는 픽셀 수(4k 기준)


WALL_WATTS = 25.0  # 문 옆 벽등
POINTS = {'lamp': (LAMP_WATTS, 2200), 'string': (STRING_WATTS, 2700), 'candle': (CANDLE_WATTS, 2000), 'wall': (WALL_WATTS, 2400)}  # 와트, 색온도


def setup_lights():
    # 해가 막 진 뒤의 하늘: 짙푸르고, 길 끝(+x) 지평선에 옅은 주황빛이 남는다.
    world = bpy.data.worlds.new('evening')
    world.use_nodes = True
    sky = world.node_tree.nodes.new('ShaderNodeTexSky')
    sky.sky_type = 'MULTIPLE_SCATTERING'
    sky.sun_elevation, sky.sun_rotation, sky.sun_disc = math.radians(SUN_ELEVATION), math.radians(90), False
    back = world.node_tree.nodes['Background']
    world.node_tree.links.new(sky.outputs[0], back.inputs['Color'])
    back.inputs['Strength'].default_value = SKY_STRENGTH
    scene.world = world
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
    sky[:half] = sky[half][None] * 0.25  # 지평선 아래는 어두운 지평선 색으로 채운다(셰이더는 검게 둔다).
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
