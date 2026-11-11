# 박물관 실내의 마감 부품(조명 기구, 문틀, 전시대 밑 띠), 한국관 안마당의 부품(처마, 난간, 주춧돌, 석등, 돌),
# 관마다 다른 현판(문 위 이름판)과 안내판 틀을 만든다.
# 외부 모델이나 이미지는 쓰지 않는다.
#
#   blender -b -P scripts/blender/interior_kit.py -- public/street
#
# 결과: interior.glb. 재질은 이름(body)만 담는다 (색과 텍스처는 사이트가 방마다 입힌다).
# 치수는 미터, 좌표는 three.js 기준(y 가 위)으로 적고 T 로 Blender 좌표로 옮긴다.
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector, noise

OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'public/street')
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

WALL_T = 0.3  # src/world/plan.ts 의 WALL_T 와 같아야 한다.


def T(p):
    return (p[0], -p[2], p[1])


def grain_uv(pts, axis=None):
    """면의 UV (m 단위). u 는 나뭇결이 흐르는 축(axis)의 좌표다. axis 가 없으면 면의 긴 쪽을 결로 본다."""
    ext = [max(p[i] for p in pts) - min(p[i] for p in pts) for i in range(3)]
    n = ext.index(min(ext))
    if axis is None or axis == n:
        a, b = [i for i in range(3) if i != n]
        if axis is None and ext[b] > ext[a]:
            a, b = b, a
    else:
        a, b = axis, 3 - axis - n
    return [(p[a], p[b]) for p in pts]


class Part:
    """three 좌표의 면을 모았다가 메시 하나로 만든다. 닫힌 덩어리만 넣는다 (면의 앞뒤는 build 가 맞춘다).
    xf 를 두면 그 뒤에 넣는 면의 점을 옮긴다 (기운 처마처럼). UV 는 옮기기 전의 좌표로 셈한다."""

    def __init__(self):
        self.v, self.f, self.uv = [], [], []
        self.xf = None

    def face(self, pts, uv=None, grain=None):
        i = len(self.v)
        self.uv.append(uv or grain_uv(pts, grain))
        if self.xf:
            pts = [self.xf(p) for p in pts]
        self.v += [T(p) for p in pts]
        self.f.append(tuple(range(i, i + len(pts))))

    def lathe(self, profile, sides, phase=0.0):
        """(반지름, 높이) 단면을 y 축 둘레로 돌린다. 단면의 양 끝은 축(반지름 0) 위에 있어야 한다."""
        rings = [[(r * math.cos((j + phase) / sides * math.tau), y, r * math.sin((j + phase) / sides * math.tau)) for j in range(sides)] for r, y in profile]
        for (a, (ra, ya)), (b, (rb, yb)) in zip(zip(rings, profile), zip(rings[1:], profile[1:])):
            around = math.tau * max(ra, rb) / sides
            for j in range(sides):
                k = (j + 1) % sides
                self.face([a[j], b[j], b[k], a[k]], uv=[(ya, j * around), (yb, j * around), (yb, (j + 1) * around), (ya, (j + 1) * around)])

    def box(self, x0, y0, z0, x1, y1, z1):
        c = [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), (x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)]
        size = [abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)]
        grain = size.index(max(size))
        for q in [(3, 2, 6, 7), (1, 0, 4, 5), (2, 1, 5, 6), (0, 3, 7, 4), (7, 6, 5, 4), (0, 1, 2, 3)]:
            self.face([c[i] for i in q], grain=grain)

    def prism(self, loop, x0, x1):
        """닫힌 단면 (z, y) 을 x 방향으로 밀고 양 끝을 막는다."""
        n = len(loop)
        for i in range(n):
            (z0, y0), (z1, y1) = loop[i], loop[(i + 1) % n]
            self.face([(x0, y0, z0), (x1, y0, z0), (x1, y1, z1), (x0, y1, z1)], grain=0)
        self.face([(x0, y, z) for z, y in loop])
        self.face([(x1, y, z) for z, y in reversed(loop)])

    def rod(self, p0, p1, r, sides=8):
        """p0 에서 p1 까지 뻗은 둥근 막대. 결은 길이 방향이다."""
        a, b = Vector(p0), Vector(p1)
        d = (b - a).normalized()
        side = d.cross(Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((1, 0, 0))).normalized()
        up = side.cross(d)
        ring = [side * (r * math.cos(j / sides * math.tau)) + up * (r * math.sin(j / sides * math.tau)) for j in range(sides)]
        length, around = (b - a).length, math.tau * r / sides
        for j in range(sides):
            k = (j + 1) % sides
            self.face([tuple(a + ring[j]), tuple(b + ring[j]), tuple(b + ring[k]), tuple(a + ring[k])],
                      uv=[(0, j * around), (length, j * around), (length, (j + 1) * around), (0, (j + 1) * around)])
        self.face([tuple(a + q) for q in ring], uv=[(q.dot(side), q.dot(up)) for q in ring])
        self.face([tuple(b + q) for q in reversed(ring)], uv=[(q.dot(side), q.dot(up)) for q in reversed(ring)])

    def ridge(self, cx, y, z0, z1, r, seg=5):
        """z 방향으로 누운 반원통 (수키와). 밑은 y 에 놓인다."""
        arc = [(cx + r * math.cos(math.pi * k / seg), y + r * math.sin(math.pi * k / seg)) for k in range(seg + 1)]
        for a, b in zip(arc, arc[1:]):
            self.face([(a[0], a[1], z0), (a[0], a[1], z1), (b[0], b[1], z1), (b[0], b[1], z0)], grain=2)
        self.face([(cx + r, y, z0), (cx - r, y, z0), (cx - r, y, z1), (cx + r, y, z1)], grain=2)
        self.face([(x, yy, z0) for x, yy in arc])
        self.face([(x, yy, z1) for x, yy in reversed(arc)])

    def build(self, name, sharp=35):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', [c for face in self.uv for pt in face for c in pt])
        me.materials.append(bpy.data.materials.get('body') or bpy.data.materials.new('body'))
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        bm.to_mesh(me)
        bm.free()
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.update()
        me.set_sharp_from_angle(angle=math.radians(sharp))
        ob = bpy.data.objects.new(name, me)
        scene.collection.objects.link(ob)
        print('PART', name, 'tris', len(me.polygons))
        return ob


def downlight():
    """천장에 묻는 조명의 테두리. 원점은 천장면 가운데, 아래로 12 mm 내려온다. 가운데는 사이트가 빛나는 원판으로 채운다."""
    p = Part()
    # 바깥 반지름 0.095, 안쪽 구멍 0.064. 안쪽은 위로 비스듬히 파인다.
    p.lathe([(0.0, 0.0), (0.095, 0.0), (0.095, -0.006), (0.088, -0.012), (0.07, -0.012), (0.064, -0.004), (0.0, -0.004)], 28)
    return p.build('downlight')


def track_head():
    """레일에 매다는 조명. 원점은 매다는 자리(천장 쪽), 아래로 0.24 m. 빛은 곧게 아래를 본다."""
    p = Part()
    p.box(-0.03, -0.022, -0.065, 0.03, 0.0, 0.065)                       # 레일에 물리는 받침
    p.lathe([(0.0, -0.02), (0.013, -0.02), (0.013, -0.062), (0.0, -0.062)], 10)   # 목
    # 몸통: 위는 둥글게 좁아지고, 가운데에 식히는 홈 둘, 아래는 테두리가 조금 벌어진다.
    body = [(0.0, -0.06), (0.03, -0.06), (0.05, -0.068), (0.06, -0.085), (0.06, -0.108), (0.056, -0.111), (0.056, -0.117), (0.06, -0.12),
            (0.06, -0.128), (0.056, -0.131), (0.056, -0.137), (0.06, -0.14), (0.06, -0.215), (0.07, -0.222), (0.07, -0.24),
            (0.062, -0.24), (0.058, -0.232), (0.0, -0.232)]
    p.lathe(body, 20)
    return p.build('track_head')


def door_frame():
    """문틀 한 토막 (길이 1 m, x 방향). 문 구멍의 아랫변에 놓는 모양이라 구멍 쪽 면이 y = 0.012, 벽 속으로 0.1 m 들어간다.
    벽 두께를 감싸고 양쪽 벽면에 몰딩(문선)이 선다. 길이만큼 늘이고 z 축으로 굴려 세 변에 쓴다."""
    p = Part()
    h = WALL_T / 2
    side = [(h + 0.055, -0.1), (h + 0.055, -0.085), (h + 0.045, -0.07), (h + 0.035, -0.012), (h + 0.02, -0.005), (h + 0.02, 0.012)]
    loop = side + [(-z, y) for z, y in reversed(side)]
    p.prism(loop, -0.5, 0.5)
    return p.build('door_frame')


def plinth_edge():
    """전시대 밑을 두르는 띠 한 토막 (길이 1 m, x 방향). 원점은 전시대 면의 바닥 가운데, 앞은 +z."""
    p = Part()
    p.prism([(-0.01, 0.0), (0.014, 0.0), (0.014, 0.034), (0.006, 0.045), (-0.01, 0.045)], -0.5, 0.5)
    return p.build('plinth_edge')


# ── 한국관 안마당 ───────────────────────────────────────────────────────────
# 처마·난간은 x 방향 1.2 m 토막이고 +z 가 마당 쪽이다. 나무 부품은 결을 따라 UV(m 단위)를 담는다.
# 아래 치수는 src/world/courtyard.ts 의 값과 같아야 한다.
MODULE = 1.2
EAVE_SLOPE = 0.35    # 처마가 마당 쪽으로 내려가는 기울기 (높이 / 수평 거리)
EAVE_OUT = 1.2       # 벽 선에서 처마 끝까지의 수평 거리
EAVE_BACK = 2.6      # 벽 선에서 용마루까지의 수평 거리
EAVE_TILE = 0.25     # 기운 면에서 기와 바닥까지의 높이


def slope_frame(p):
    """원점을 지나고 x 축을 축으로 기운 면. 그 뒤에 넣는 점의 z 는 벽 선에서 마당 쪽으로 내려가는 길이, y 는 면에서 뜬 높이다."""
    a = math.atan(EAVE_SLOPE)
    c, s = math.cos(a), math.sin(a)
    p.xf = lambda q: (q[0], q[1] * c - q[2] * s, q[2] * c + q[1] * s)
    return EAVE_OUT / c, -EAVE_BACK / c


def eave_wood():
    """처마의 나무: 서까래 셋, 그 위의 널(개판), 처마 끝의 평고대. 원점은 벽 선 위, 서까래가 얹히는 높이."""
    p = Part()
    tip, _ = slope_frame(p)
    h = MODULE / 2
    for x in (-0.4, 0.0, 0.4):
        p.rod((x, 0.07, -0.5), (x, 0.07, tip - 0.06), 0.062, 10)
    p.box(-h, 0.13, -0.5, h, 0.155, tip)
    p.box(-h, 0.155, tip - 0.1, h, 0.215, tip + 0.005)
    return p.build('eave_wood')


def eave_tile():
    """처마의 기와: 바닥 기와 면과 그 위의 수키와 넷. 용마루에서 처마 끝까지 한 토막이다."""
    p = Part()
    tip, back = slope_frame(p)
    h = MODULE / 2
    p.box(-h, 0.215, back, h, EAVE_TILE, tip + 0.05)
    for x in (-0.45, -0.15, 0.15, 0.45):
        p.ridge(x, EAVE_TILE, back, tip + 0.07, 0.075)
    return p.build('eave_tile')


def railing():
    """난간 한 토막: 아래위 가로대와 살 여섯, 그 위의 둥근 손잡이(돌란대). 원점은 마루 윗면, 난간 선 가운데."""
    p = Part()
    h = MODULE / 2
    p.box(-h, 0.08, -0.03, h, 0.13, 0.03)
    p.box(-h, 0.6, -0.03, h, 0.65, 0.03)
    for x in (-0.5, -0.3, -0.1, 0.1, 0.3, 0.5):
        p.box(x - 0.013, 0.13, -0.012, x + 0.013, 0.6, 0.012)
    p.rod((-h, 0.92, 0.0), (h, 0.92, 0.0), 0.04, 10)
    return p.build('railing')


def rail_post():
    """난간 기둥(동자기둥)과 손잡이를 받치는 받침."""
    p = Part()
    p.box(-0.05, 0.0, -0.05, 0.05, 0.74, 0.05)
    p.box(-0.065, 0.74, -0.065, 0.065, 0.78, 0.065)
    p.box(-0.03, 0.78, -0.035, 0.03, 0.89, 0.035)
    return p.build('rail_post')


def column_base():
    """주춧돌: 네모난 받침 위에 둥글게 다듬은 자리. 원점은 바닥 가운데, 높이 0.34 m."""
    p = Part()
    p.box(-0.36, 0.0, -0.36, 0.36, 0.1, 0.36)
    p.lathe([(0.0, 0.1), (0.31, 0.1), (0.31, 0.17), (0.27, 0.3), (0.23, 0.34), (0.0, 0.34)], 24)
    return p.build('column_base')


def stone_lantern():
    """석등 (팔각). 불 켜는 방(화사석)은 높이 1.22..1.56 m 이고, 창의 불빛은 사이트가 채운다."""
    p = Part()
    profile = [(0.0, 0.0), (0.44, 0.0), (0.44, 0.12), (0.36, 0.14), (0.38, 0.2), (0.32, 0.3), (0.15, 0.36),   # 아래 받침돌 (하대석)
               (0.125, 0.38), (0.125, 1.0),                                                                    # 기둥돌 (간주석)
               (0.2, 1.06), (0.31, 1.15), (0.31, 1.22), (0.2, 1.22), (0.2, 1.56),                              # 위 받침돌과 화사석
               (0.26, 1.56), (0.54, 1.6), (0.52, 1.66), (0.22, 1.87), (0.09, 1.93),                            # 지붕돌 (옥개석)
               (0.065, 1.95), (0.115, 2.01), (0.105, 2.09), (0.045, 2.15), (0.0, 2.17)]                        # 꼭대기 (보주)
    p.lathe(profile, 8, 0.5)
    return p.build('stone_lantern', 20)


def rock(name, seed, size, clamp=(-0.3, 9.0), detail=3):
    """울퉁불퉁한 돌. size 는 three 기준 (x, y 높이, z) 의 반지름이다. 밑을 잘라 바닥(y = 0)에 앉힌다."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1.0)
    off = Vector((seed * 7.13, seed * 3.31, seed * 1.77))
    for v in bm.verts:
        d = v.co.normalized()
        bump = noise.fractal(d * 1.1 + off, 1.0, 2.0, 4) * 0.3 + noise.noise(d * 3.7 + off) * 0.08
        q = d * (1.0 + bump)
        z = min(max(q.z, clamp[0]), clamp[1])
        v.co = Vector((q.x * size[0], q.y * size[2], (z - clamp[0]) * size[1]))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.uv_layers.new(name='UVMap')
    me.materials.append(bpy.data.materials.get('body') or bpy.data.materials.new('body'))
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.update()
    me.set_sharp_from_angle(angle=math.radians(50))
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    print('PART', name, 'tris', len(me.polygons))
    return ob


def bench_seat():
    """의자의 앉는 판: 긴 널 다섯 장과 그 밑의 띠장 둘. 길이 2 m (x), 깊이 0.48 m, 윗면 높이 0.46 m. 원점은 바닥 가운데."""
    p = Part()
    w, gap = 0.086, 0.0125
    for i in range(5):
        z = -0.24 + i * (w + gap)
        p.box(-1.0, 0.415, z, 1.0, 0.46, z + w)
    for x in (-0.8, 0.8):
        p.box(x - 0.04, 0.385, -0.225, x + 0.04, 0.4155, 0.225)
    return p.build('bench_seat')


def bench_legs():
    """의자의 다리: 납작한 쇠띠를 네모로 접은 틀 둘."""
    p = Part()
    for x in (-0.8, 0.8):
        p.box(x - 0.03, 0.0, -0.21, x + 0.03, 0.385, -0.19)
        p.box(x - 0.03, 0.0, 0.19, x + 0.03, 0.385, 0.21)
        p.box(x - 0.03, 0.365, -0.19, x + 0.03, 0.385, 0.19)
        p.box(x - 0.03, 0.0, -0.19, x + 0.03, 0.02, 0.19)
    return p.build('bench_legs')


def square(profile):
    """네모 기둥용 단면: (반너비, 높이) 를 네 면짜리 lathe 의 (반지름, 높이) 로 바꾼다."""
    return [(w * math.sqrt(2), y) for w, y in profile]


def pier_base():
    """네모 돌기둥(한 변 0.6 m)의 밑동: 받침돌 위에 둥근 쇠시리와 오목한 쇠시리. 원점은 바닥 가운데, 높이 0.4 m."""
    p = Part()
    p.lathe(square([(0.0, 0.0), (0.42, 0.0), (0.42, 0.14), (0.395, 0.15), (0.405, 0.19), (0.395, 0.23), (0.37, 0.245),
                    (0.36, 0.27), (0.335, 0.31), (0.33, 0.35), (0.31, 0.37), (0.31, 0.4), (0.0, 0.4)]), 4, 0.5)
    return p.build('pier_base', 50)


def pier_cap():
    """네모 돌기둥의 머리: 목 띠, 오목하게 벌어지는 쇠시리, 판돌. 원점은 윗면 가운데, 높이 0.44 m."""
    p = Part()
    p.lathe(square([(0.0, -0.44), (0.31, -0.44), (0.31, -0.42), (0.33, -0.405), (0.33, -0.37), (0.315, -0.355), (0.32, -0.3),
                    (0.345, -0.22), (0.39, -0.16), (0.4, -0.13), (0.43, -0.12), (0.43, 0.0), (0.0, 0.0)]), 4, 0.5)
    return p.build('pier_cap', 50)


def wainscot():
    """징두리 널 한 토막 (너비 1.2 m): 울거미 속에 세로 널 둘, 위에 두겁대. 원점은 바닥의 벽면, +z 가 방 쪽.
    걸레받이(0.14 m) 위에서 1.16 m 까지 덮는다."""
    p = Part()
    h = MODULE / 2
    p.box(-h, 0.14, 0.0, h, 0.3, 0.034)                      # 밑막이
    p.box(-h, 0.98, 0.0, h, 1.1, 0.034)                      # 윗막이
    for x0, x1 in ((-h, -h + 0.05), (-0.05, 0.05), (h - 0.05, h)):
        p.box(x0, 0.3, 0.0, x1, 0.98, 0.034)                 # 선대
    for x0, x1 in ((-h + 0.05, -0.05), (0.05, h - 0.05)):
        p.box(x0, 0.3, 0.0, x1, 0.98, 0.012)                 # 바탕 널
        p.box(x0 + 0.045, 0.345, 0.012, x1 - 0.045, 0.935, 0.026)   # 도드라진 널
    p.prism([(0.0, 1.1), (0.05, 1.1), (0.066, 1.118), (0.066, 1.148), (0.056, 1.16), (0.0, 1.16)], -h, h)   # 두겁대
    return p.build('wainscot')


def cornice():
    """천장 돌림띠 한 토막 (너비 1.2 m). 원점은 천장의 벽면, +z 가 방 쪽. 아래로 0.3 m, 방 쪽으로 0.24 m."""
    p = Part()
    h = MODULE / 2
    p.prism([(0.0, 0.0), (0.24, 0.0), (0.24, -0.05), (0.215, -0.06), (0.2, -0.1), (0.14, -0.15), (0.095, -0.17),
             (0.085, -0.21), (0.055, -0.225), (0.045, -0.3), (0.0, -0.3)], -h, h)
    return p.build('cornice', 50)


def stone_dado():
    """벽 아래의 돌 띠 한 토막 (너비 1.2 m): 모를 접은 돌 두 장. 원점은 바닥의 벽면, +z 가 방 쪽. 0.14 m 위에서 0.62 m 까지."""
    p = Part()
    h = MODULE / 2
    p.box(-h, 0.14, 0.0, h, 0.6, 0.03)
    for x0, x1 in ((-h, 0.0), (0.0, h)):
        a, b = x0 + 0.006, x1 - 0.006
        p.prism([(0.03, 0.146), (0.05, 0.16), (0.05, 0.57), (0.03, 0.584)], a + 0.014, b - 0.014)
        for xa, xb, xc in ((a, a + 0.014, 0), (b - 0.014, b, 1)):
            # 세로 모서리의 접은 면
            lo, hi = (0.03, 0.05) if xc == 0 else (0.05, 0.03)
            p.face([(xa, 0.146, 0.03), (xa, 0.584, 0.03), (xb, 0.584, 0.03), (xb, 0.146, 0.03)][::-1])
            p.face([(xa, 0.146 + (lo - 0.03) * 0.7, lo), (xb, 0.146 + (hi - 0.03) * 0.7, hi), (xb, 0.584 - (hi - 0.03) * 0.7, hi), (xa, 0.584 - (lo - 0.03) * 0.7, lo)])
            p.face([(xa, 0.146, 0.03), (xb, 0.146, 0.03), (xb, 0.146 + (hi - 0.03) * 0.7, hi), (xa, 0.146 + (lo - 0.03) * 0.7, lo)])
            p.face([(xa, 0.584, 0.03), (xa, 0.584 - (lo - 0.03) * 0.7, lo), (xb, 0.584 - (hi - 0.03) * 0.7, hi), (xb, 0.584, 0.03)])
    p.prism([(0.0, 0.6), (0.058, 0.6), (0.058, 0.612), (0.05, 0.622), (0.0, 0.622)], -h, h)   # 얇은 덮개돌
    return p.build('stone_dado', 50)


def metal_dado():
    """금속 벽판 한 토막 (너비 1.2 m): 골을 낸 판, 위아래의 띠, 네 귀의 볼트. 원점은 바닥의 벽면, +z 가 방 쪽. 0.26 m 위에서 1.12 m 까지."""
    p = Part()
    h = MODULE / 2
    p.box(-h + 0.004, 0.3, 0.0, h - 0.004, 1.08, 0.012)
    p.box(-h, 0.26, 0.0, h, 0.32, 0.03)
    p.box(-h, 1.06, 0.0, h, 1.12, 0.03)
    for i in range(5):
        x = -h + 0.2 + i * 0.2
        p.prism([(0.012, 0.36), (0.026, 0.38), (0.026, 1.0), (0.012, 1.02)], x - 0.045, x + 0.045)
    for x in (-h + 0.06, h - 0.06):
        for y in (0.29, 1.09):
            p.rod((x, y, 0.03), (x, y, 0.04), 0.016, 6)
    return p.build('metal_dado', 50)


def laylight():
    """천창(빛나는 천장 판)의 틀: 한 변 2.6 m 의 둘레 틀과 열십자 살. 원점은 천장면 가운데, 아래로 7 cm 내려온다."""
    p = Part()
    a, b = 1.3, 1.37
    p.box(-b, -0.07, -b, b, 0.0, -a)
    p.box(-b, -0.07, a, b, 0.0, b)
    p.box(-b, -0.07, -a, -a, 0.0, a)
    p.box(a, -0.07, -a, b, 0.0, a)
    p.box(-a, -0.045, -0.018, a, -0.012, 0.018)
    p.box(-0.018, -0.0451, -a, 0.018, -0.0119, -0.018)
    p.box(-0.018, -0.0451, 0.018, 0.018, -0.0119, a)
    return p.build('laylight')


def brace():
    """나무 기둥머리의 버팀목: 네 방향으로 뻗은 받침장과 빗버팀. 원점은 기둥 윗면(천장) 가운데."""
    p = Part()
    for k in range(4):
        c, s = round(math.cos(k * math.pi / 2)), round(math.sin(k * math.pi / 2))
        p.xf = lambda q, c=c, s=s: (q[0] * c + q[2] * s, q[1], -q[0] * s + q[2] * c)
        p.prism([(0.16, -0.16), (1.05, -0.16), (1.05, -0.06), (0.98, 0.0), (0.16, 0.0)], -0.085, 0.085)        # 받침장
        p.prism([(0.17, -1.15), (0.92, -0.16), (0.72, -0.16), (0.17, -0.9)], -0.06, 0.06)                     # 빗버팀
    p.xf = None
    p.lathe([(0.0, -1.24), (0.3, -1.24), (0.31, -1.2), (0.31, -1.16), (0.29, -1.14), (0.0, -1.14)], 20)      # 버팀목이 앉는 띠
    return p.build('brace')


def steel_base():
    """강철 기둥(반지름 0.3 m)의 밑동: 볼트로 조인 바닥 판과 굵은 띠. 원점은 바닥 가운데."""
    p = Part()
    p.lathe([(0.0, 0.0), (0.52, 0.0), (0.52, 0.03), (0.5, 0.04), (0.37, 0.04), (0.36, 0.05), (0.36, 0.3), (0.345, 0.32), (0.33, 0.32),
             (0.33, 0.36), (0.0, 0.36)], 24)
    for j in range(8):
        a = (j + 0.5) / 8 * math.tau
        x, z = 0.44 * math.cos(a), 0.44 * math.sin(a)
        p.rod((x, 0.035, z), (x, 0.075, z), 0.028, 6)
    return p.build('steel_base')


def steel_collar():
    """강철 기둥의 머리: 띠와 천장에 닿는 판. 원점은 윗면 가운데."""
    p = Part()
    p.lathe([(0.0, -0.34), (0.33, -0.34), (0.33, -0.3), (0.345, -0.3), (0.36, -0.28), (0.36, -0.06), (0.37, -0.04), (0.5, -0.04),
             (0.5, 0.0), (0.0, 0.0)], 24)
    return p.build('steel_collar')


# ── 현판과 안내판 ───────────────────────────────────────────────────────────
# 아래 치수는 src/world/signs.ts 의 값과 같아야 한다.
SIGN_TILT = 0.14  # 편액이 앞으로 숙은 각 (rad)


def ring(p, profile, w, h, z0=0.0):
    """닫힌 단면 (판 가장자리에서 바깥으로 나간 거리 d, 벽에서 나온 깊이 z) 을 w × h 네모 둘레로 돌린다. 모서리는 연귀로 맞는다.
    가운데가 원점이고 +z 가 방 쪽이다."""
    n = len(profile)

    def corner(d, z):
        x, y = w / 2 + d, h / 2 + d
        return [(-x, -y, z0 + z), (x, -y, z0 + z), (x, y, z0 + z), (-x, y, z0 + z)]

    loops = [corner(d, z) for d, z in profile]
    for i in range(n):
        a, b = loops[i], loops[(i + 1) % n]
        for k in range(4):
            j = (k + 1) % 4
            p.face([a[k], a[j], b[j], b[k]], grain=k % 2)


def tilted(h):
    """아랫변의 벽 쪽 모서리를 축으로 윗변이 방 쪽으로 숙는다. 원점은 판의 가운데."""
    c, s = math.cos(SIGN_TILT), math.sin(SIGN_TILT)

    def xf(q):
        y = q[1] + h / 2
        return (q[0], y * c - q[2] * s - h / 2, y * s + q[2] * c)

    return xf


def pyeonaek(name, w, h, flare):
    """편액: 글씨를 새기는 널(_board)과, 바깥으로 벌어진 테두리 널(_frame). 널의 크기가 w × h 이고 원점은 널 가운데의 벽면.
    윗변이 앞으로 숙어 있다. 테두리의 위아래 널은 양옆으로 귀가 나오고, 뒤에는 벽에 거는 띠쇠 둘이 있다."""
    xf = tilted(h)
    board = Part()
    board.xf = xf
    board.box(-w / 2, -h / 2, 0.012, w / 2, h / 2, 0.042)
    # 글씨 자리를 두르는 가는 턱
    ring(board, [(-0.05, 0.042), (-0.05, 0.047), (-0.034, 0.047), (-0.03, 0.042)], w, h)
    board.build(name + '_board')

    frame = Part()
    frame.xf = xf
    t = flare * 0.3
    ring(frame, [(-0.012, 0.0), (-0.012, 0.05), (0.0, 0.058), (flare * 0.82, 0.058 + flare * 0.62), (flare, 0.05 + flare * 0.5),
                 (flare * 0.98, 0.03 + flare * 0.4), (t, 0.03), (t, 0.0)], w, h)
    # 위아래 테두리 널의 귀: 끝이 비스듬히 잘린 토막이 양옆으로 나온다.
    ear = flare * 1.25
    for sy in (-1, 1):
        y0, y1 = sy * (h / 2 + flare * 0.28), sy * (h / 2 + flare * 0.94)
        for sx in (-1, 1):
            x0, x1 = sx * (w / 2 + flare * 0.9), sx * (w / 2 + flare + ear)
            za, zb = 0.05 + flare * 0.2, 0.05 + flare * 0.56
            frame.face([(x0, y0, za), (x1, y0 + (y1 - y0) * 0.35, za), (x1, y1, za), (x0, y1, za)], grain=0)
            frame.face([(x0, y0, zb), (x1, y0 + (y1 - y0) * 0.35, zb), (x1, y1, zb), (x0, y1, zb)], grain=0)
            frame.face([(x0, y0, za), (x1, y0 + (y1 - y0) * 0.35, za), (x1, y0 + (y1 - y0) * 0.35, zb), (x0, y0, zb)], grain=0)
            frame.face([(x0, y1, za), (x1, y1, za), (x1, y1, zb), (x0, y1, zb)], grain=0)
            frame.face([(x1, y0 + (y1 - y0) * 0.35, za), (x1, y1, za), (x1, y1, zb), (x1, y0 + (y1 - y0) * 0.35, zb)], grain=1)
            frame.face([(x0, y0, za), (x0, y1, za), (x0, y1, zb), (x0, y0, zb)], grain=1)
    frame.build(name + '_frame')

    # 띠쇠: 숙은 널의 윗변 뒤에서 벽까지 (숙지 않는다).
    iron = Part()
    top = xf((0.0, h / 2, 0.0))
    for sx in (-1, 1):
        x = sx * w * 0.32
        iron.box(x - 0.018, top[1] - 0.05, -0.002, x + 0.018, top[1] + 0.012, top[2] + 0.004)
        iron.box(x - 0.03, top[1] + 0.012, -0.002, x + 0.03, top[1] + 0.09, 0.008)
    iron.build(name + '_iron')


def wall_board(name, w, h):
    """벽에 거는 안내판의 나무 틀: 바탕 널과 쇠시리를 두른 울거미. 종이가 놓이는 자리가 w × h 이고 원점은 그 가운데의 벽면.
    울거미의 위아래 널은 양옆으로 조금 더 나온다 (액자가 아니라 짠 틀로 보이게)."""
    p = Part()
    p.box(-w / 2 - 0.01, -h / 2 - 0.01, 0.0, w / 2 + 0.01, h / 2 + 0.01, 0.016)
    ring(p, [(-0.004, 0.0), (-0.004, 0.022), (0.006, 0.034), (0.018, 0.034), (0.024, 0.046), (0.066, 0.046), (0.074, 0.038), (0.074, 0.0)], w, h)
    for sy in (-1, 1):
        y0, y1 = sorted((sy * (h / 2 + 0.012), sy * (h / 2 + 0.074)))
        for sx in (-1, 1):
            x0, x1 = sorted((sx * (w / 2 + 0.07), sx * (w / 2 + 0.15)))
            p.box(x0, y0, 0.004, x1, y1, 0.04)
    return p.build(name)


downlight()
cornice()
stone_dado()
metal_dado()
laylight()
brace()
steel_base()
steel_collar()
track_head()
door_frame()
plinth_edge()
eave_wood()
eave_tile()
railing()
rail_post()
column_base()
bench_seat()
bench_legs()
pier_base()
pier_cap()
wainscot()
stone_lantern()
rock('rock_a', 1, (1.0, 0.75, 0.8))
rock('rock_b', 2, (0.9, 0.95, 0.7))
rock('step_stone_a', 3, (0.6, 0.3, 0.46), (-0.12, 0.14), 2)
rock('step_stone_b', 4, (0.52, 0.3, 0.5), (-0.12, 0.14), 2)
pyeonaek('pyeonaek_s', 1.2, 0.36, 0.07)
pyeonaek('pyeonaek_m', 2.5, 0.46, 0.09)
pyeonaek('pyeonaek_l', 4.2, 0.64, 0.1)
wall_board('board_room', 2.4, 1.5)
wall_board('board_directory', 2.2, 1.5)
wall_board('board_name', 2.6, 1.1)


# ── 나머지 네 관의 현판 ─────────────────────────────────────────────────────
# 문 위 이름판은 <이름>_board (글씨가 놓이는 면), _frame (바탕과 테두리), _iron (고정쇠), _glow (빛나는 선) 로 나뉜다.
# 안내판은 <이름> (틀과 바탕) 과 <이름>_fix (고정쇠) 다. 원점은 글씨 면 가운데의 벽면이고 +z 가 방 쪽이다.
def corners(w, h, inset):
    return [(sx * (w / 2 - inset), sy * (h / 2 - inset)) for sx in (-1, 1) for sy in (-1, 1)]


def standoffs(p, w, h, inset, back, front, r=0.013):
    """판을 벽에서 띄워 잡는 고정쇠: 벽에서 판까지의 가는 몸통과, 판 앞으로 나온 둥근 머리."""
    for x, y in corners(w, h, inset):
        p.rod((x, y, 0.0), (x, y, back), r * 0.6, sides=5)
        p.rod((x, y, front), (x, y, front + 0.007), r, sides=10)


def plate(name, w, h):
    """미술관: 벽에서 띄운 얇은 판."""
    board = Part()
    board.box(-w / 2, -h / 2, 0.024, w / 2, h / 2, 0.032)
    board.build(name + '_board')
    iron = Part()
    standoffs(iron, w, h, min(0.06, h * 0.17), 0.024, 0.032, 0.012)
    iron.build(name + '_iron')


def panel(name, w, h):
    """미술관: 벽에서 띄운 두꺼운 흰 판. 글 면은 벽에서 0.036 나온다."""
    p = Part()
    p.box(-w / 2 - 0.012, -h / 2 - 0.012, 0.02, w / 2 + 0.012, h / 2 + 0.012, 0.034)
    p.build(name)
    fix = Part()
    standoffs(fix, w, h, 0.07, 0.02, 0.036, 0.016)
    fix.build(name + '_fix')


def plaque(name, w, h):
    """기록관: 쇠시리를 두른 나무 바탕(_frame)에 황동 명판(_board)을 나사(_iron)로 박았다."""
    frame = Part()
    frame.box(-w / 2, -h / 2, 0.0, w / 2, h / 2, 0.02)
    ring(frame, [(0.0, 0.0), (0.0, 0.026), (0.012, 0.034), (0.03, 0.034), (0.04, 0.026), (0.055, 0.022), (0.065, 0.012), (0.065, 0.0)], w, h)
    frame.build(name + '_frame')
    board = Part()
    board.box(-w / 2 + 0.012, -h / 2 + 0.012, 0.02, w / 2 - 0.012, h / 2 - 0.012, 0.027)
    board.build(name + '_board')
    iron = Part()
    for x, y in corners(w, h, 0.045):
        iron.rod((x, y, 0.027), (x, y, 0.0315), 0.011, sides=8)
    iron.build(name + '_iron')


def card(name, w, h):
    """기록관: 쇠시리가 깊은 나무 액자. 위에 벽에 박는 황동 걸쇠 둘 (_fix)."""
    p = Part()
    p.box(-w / 2 - 0.01, -h / 2 - 0.01, 0.0, w / 2 + 0.01, h / 2 + 0.01, 0.016)
    ring(p, [(-0.004, 0.0), (-0.004, 0.02), (0.004, 0.03), (0.02, 0.03), (0.03, 0.05), (0.05, 0.056), (0.075, 0.05), (0.09, 0.03), (0.09, 0.0)], w, h)
    p.build(name)
    fix = Part()
    for sx in (-1, 1):
        x = sx * w * 0.3
        fix.box(x - 0.028, h / 2 + 0.082, 0.0, x + 0.028, h / 2 + 0.14, 0.006)
        fix.rod((x, h / 2 + 0.118, 0.006), (x, h / 2 + 0.118, 0.011), 0.009, sides=10)
    fix.build(name + '_fix')


def plank(name, w, h):
    """자연사관: 모서리를 접은 두꺼운 널(_board)을 띠쇠 둘(_iron)이 위아래로 감아 잡는다."""
    board = Part()
    board.box(-w / 2, -h / 2, 0.012, w / 2, h / 2, 0.05)
    ring(board, [(-0.001, 0.012), (-0.001, 0.05), (0.018, 0.036), (0.018, 0.012)], w, h)
    board.build(name + '_board')
    iron = Part()
    for sx in (-1, 1):
        x = sx * (w / 2 - 0.09)
        iron.box(x - 0.02, -h / 2 - 0.026, 0.05, x + 0.02, h / 2 + 0.026, 0.057)
        for sy in (-1, 1):
            y0, y1 = sorted((sy * (h / 2 + 0.018), sy * (h / 2 + 0.026)))
            iron.box(x - 0.02, y0, 0.0, x + 0.02, y1, 0.057)
            iron.rod((x, sy * h * 0.27, 0.057), (x, sy * h * 0.27, 0.065), 0.012, sides=6)
    iron.build(name + '_iron')


def enamel(name, w, h):
    """자연사관: 나무 기둥 둘과 위아래 가로대로 짠 틀. 기둥과 가로대가 만나는 자리에 볼트 머리 (_fix)."""
    p = Part()
    p.box(-w / 2 - 0.01, -h / 2 - 0.01, 0.0, w / 2 + 0.01, h / 2 + 0.01, 0.016)
    for sx in (-1, 1):
        x0, x1 = sorted((sx * (w / 2 + 0.005), sx * (w / 2 + 0.085)))
        p.box(x0, -h / 2 - 0.13, 0.0, x1, h / 2 + 0.13, 0.07)
    for sy in (-1, 1):
        y0, y1 = sorted((sy * (h / 2 + 0.002), sy * (h / 2 + 0.068)))
        p.box(-w / 2 - 0.01, y0, 0.008, w / 2 + 0.01, y1, 0.054)
    p.build(name)
    fix = Part()
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = sx * (w / 2 + 0.045), sy * (h / 2 + 0.035)
            fix.rod((x, y, 0.07), (x, y, 0.079), 0.015, sides=6)
    fix.build(name + '_fix')


def lightbox(name, w, h):
    """우주관: 금속 함(_frame) 앞에 어두운 판(_board), 함 아래에 빛나는 선(_glow), 테 모서리에 볼트(_iron)."""
    rim = 0.03
    frame = Part()
    frame.box(-w / 2 - rim, -h / 2 - rim, 0.0, w / 2 + rim, h / 2 + rim, 0.06)
    ring(frame, [(0.0, 0.06), (0.0, 0.072), (rim, 0.072), (rim, 0.06)], w, h)
    frame.build(name + '_frame')
    board = Part()
    board.box(-w / 2, -h / 2, 0.06, w / 2, h / 2, 0.064)
    board.build(name + '_board')
    glow = Part()
    glow.box(-w / 2, -h / 2 - rim - 0.014, 0.012, w / 2, -h / 2 - rim, 0.034)
    glow.build(name + '_glow')
    iron = Part()
    for x, y in corners(w + rim * 2, h + rim * 2, rim / 2):
        iron.rod((x, y, 0.072), (x, y, 0.077), 0.008, sides=6)
    iron.build(name + '_iron')


def screen(name, w, h):
    """우주관: 화면을 두른 금속 테. 테 둘레에 볼트 (_fix)."""
    rim = 0.05
    p = Part()
    p.box(-w / 2 - rim, -h / 2 - rim, 0.0, w / 2 + rim, h / 2 + rim, 0.03)
    ring(p, [(0.0, 0.03), (0.0, 0.046), (rim, 0.046), (rim, 0.03)], w, h)
    p.build(name)
    fix = Part()
    for sx in (-1, 0, 1):
        for sy in (-1, 1):
            fix.rod((sx * (w / 2 + rim / 2), sy * (h / 2 + rim / 2), 0.046), (sx * (w / 2 + rim / 2), sy * (h / 2 + rim / 2), 0.052), 0.011, sides=6)
    fix.build(name + '_fix')


BOARD_SIZES = {'room': (2.4, 1.5), 'directory': (2.2, 1.5), 'name': (2.6, 1.1)}
for door, board, sizes in (
    (plate, panel, {'s': (1.2, 0.34), 'm': (2.6, 0.46), 'l': (3.6, 0.56)}),
    (plaque, card, {'s': (1.1, 0.3), 'm': (2.2, 0.38), 'l': (3.4, 0.52)}),
    (plank, enamel, {'s': (1.2, 0.34), 'm': (2.4, 0.44), 'l': (3.8, 0.6)}),
    (lightbox, screen, {'s': (1.2, 0.3), 'm': (2.4, 0.4), 'l': (4.0, 0.56)}),
):
    for size, (w, h) in sizes.items():
        door(f'{door.__name__}_{size}', w, h)
    for kind, (w, h) in BOARD_SIZES.items():
        board(f'{board.__name__}_{kind}', w, h)

path = os.path.join(OUT, 'interior.glb')
bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=True, export_yup=True, export_materials='EXPORT',
                          export_cameras=False, export_lights=False, export_animations=False)
print('DONE', os.path.getsize(path) // 1024, 'KB')
