# 박물관 외관에 얹는 부품(기둥머리, 주춧돌, 홈이 파인 기둥, 돌림띠 …)을 만든다. 외부 모델이나 이미지는 쓰지 않는다.
#
#   blender -b -P scripts/blender/facade_kit.py -- public/street
#
# 결과: facades.glb. 모델 이름은 <박물관>_<부품>, 재질은 이름만 담는다 (텍스처는 사이트가 입힌다).
# 치수는 미터, 좌표는 three.js 기준(y 가 위, +z 가 건물의 앞)으로 적고 T 로 Blender 좌표로 옮긴다.
# 원점은 부품의 밑면 가운데 (벽에 붙는 부품은 벽면 위).
import math
import os
import sys

import bmesh
import bpy

OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'public/street')
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def T(p):
    return (p[0], -p[2], p[1])


class Part:
    """three 좌표의 면을 모았다가 메시 하나로 만든다."""

    def __init__(self):
        self.v, self.f = [], []

    def face(self, pts):
        i = len(self.v)
        self.v += [T(p) for p in pts]
        self.f.append(tuple(range(i, i + len(pts))))

    def lathe(self, profile, sides, radius_at=None):
        """(반지름, 높이) 단면을 y 축 둘레로 돌린다. radius_at(각, 반지름) 으로 둘레 모양을 바꿀 수 있다."""
        ring = lambda r, y: [((radius_at(j / sides * math.tau, r) if radius_at else r) * math.cos(j / sides * math.tau), y,
                              (radius_at(j / sides * math.tau, r) if radius_at else r) * math.sin(j / sides * math.tau)) for j in range(sides)]
        rings = [ring(r, y) for r, y in profile]
        for a, b in zip(rings, rings[1:]):
            for j in range(sides):
                k = (j + 1) % sides
                self.face([a[j], b[j], b[k], a[k]])

    def box(self, x0, y0, z0, x1, y1, z1, bottom=True, top=True):
        c = [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), (x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)]
        quads = [(3, 2, 6, 7), (1, 0, 4, 5), (2, 1, 5, 6), (0, 3, 7, 4)]
        if top:
            quads.append((7, 6, 5, 4))
        if bottom:
            quads.append((0, 1, 2, 3))
        for q in quads:
            self.face([c[i] for i in q])

    def wrap(self, profile, x0, x1, depth, y=0.0):
        """벽에서 depth 만큼 나온 네모 기둥(x0..x1)의 앞과 두 옆을 단면 (나온 길이, 높이) 으로 두른다. 모서리는 45° 로 만난다."""
        def loop(o, u):
            return [(x0 - o, y + u, 0), (x0 - o, y + u, depth + o), (x1 + o, y + u, depth + o), (x1 + o, y + u, 0)]
        loops = [loop(o, u) for o, u in profile]
        for a, b in zip(loops, loops[1:]):
            for j in range(3):
                self.face([a[j], a[j + 1], b[j + 1], b[j]])

    def sweep(self, profile, x0, x1):
        """단면 (나온 길이, 높이) 을 x 방향으로 민다. 벽면은 z = 0, 앞은 +z."""
        for (o0, u0), (o1, u1) in zip(profile, profile[1:]):
            self.face([(x0, u0, o0), (x1, u0, o0), (x1, u1, o1), (x0, u1, o1)])

    def corner(self, profile):
        """바깥 모서리. 벽 모서리가 원점이고, 앞(+z)을 보는 변은 x < 0 쪽에, 옆(+x)을 보는 변은 z < 0 쪽에 이어진다."""
        for (o0, u0), (o1, u1) in zip(profile, profile[1:]):
            self.face([(0, u0, o0), (o0, u0, o0), (o1, u1, o1), (0, u1, o1)])
            self.face([(o0, u0, o0), (o0, u0, 0), (o1, u1, 0), (o1, u1, o1)])

    def build(self, name, sharp=35):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        me.uv_layers.new(name='UVMap')
        me.materials.append(bpy.data.materials.get('stone') or bpy.data.materials.new('stone'))
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
        # 넓이가 없는 면 (단면의 시작점이 축 위에 있을 때) 을 지운다.
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=1e-5)
        bm.to_mesh(me)
        bm.free()
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.update()
        me.set_sharp_from_angle(angle=math.radians(sharp))
        ob = bpy.data.objects.new(name, me)
        scene.collection.objects.link(ob)
        print('PART', name, 'tris', sum(len(p.vertices) - 2 for p in me.polygons))
        return ob


def arc(cx, cy, r, a0, a1, steps):
    """(나온 길이, 높이) 평면의 원호. 각은 도."""
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / steps)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / steps))) for i in range(steps + 1)]


# ── ARCHIVE: 로마 도리아식 기둥과 돌림띠 ─────────────────────────────────────
# 기둥은 주춧돌 0.75 m + 몸통 8.95 m + 기둥머리 0.95 m = 10.65 m. 몸통 반지름은 아래 0.74 m, 위 0.63 m.
SHAFT_H, SHAFT_R0, SHAFT_R1 = 8.95, 0.74, 0.63
FLUTES = 24


def archive_base():
    p = Part()
    p.box(-0.98, 0, -0.98, 0.98, 0.24, 0.98)
    profile = [(0.0, 0.24), (0.95, 0.24)]
    profile += arc(0.83, 0.37, 0.13, -90, 90, 6)[1:]           # 아래 둥근 띠
    profile += [(0.8, 0.5), (0.8, 0.53)]
    profile += [(0.8 - 0.07 * math.sin(math.radians(a)), 0.53 + 0.05 * (1 - math.cos(math.radians(a)))) for a in (30, 60, 90)]  # 오목한 띠
    profile += [(0.8, 0.63), (0.8, 0.65)]
    profile += arc(0.775, 0.7, 0.05, -90, 90, 4)[1:]           # 위 둥근 띠
    profile += [(SHAFT_R0 + 0.01, 0.75), (0.0, 0.75)]
    p.lathe(profile, 40)
    return p.build('archive_base')


def archive_flute():
    """세로 홈 24줄. 위로 갈수록 가늘어지되 아래 1/3 은 거의 곧다 (배흘림)."""
    p = Part()
    steps = (0.0, 0.14, 0.3, 0.57, 0.84)
    sides = FLUTES * len(steps)

    def radius(angle, r):
        t = (angle / math.tau * FLUTES) % 1
        if t < 0.14:
            return r
        return r - 0.062 * r * math.sin(math.pi * (t - 0.14) / 0.86) ** 0.7

    # 둘레의 점이 홈의 모양을 따르도록 각을 고르게가 아니라 홈 안쪽에 맞춰 놓는다.
    angles = [(i + s) / FLUTES * math.tau for i in range(FLUTES) for s in steps]
    levels = [0, 0.33, 0.5, 0.66, 0.82, 1.0]
    rings = []
    for t in levels:
        r = SHAFT_R0 - (SHAFT_R0 - SHAFT_R1) * (max(0.0, t - 0.2) / 0.8) ** 1.6
        rings.append([(radius(a, r) * math.cos(a), t * SHAFT_H, radius(a, r) * math.sin(a)) for a in angles])
    for a, b in zip(rings, rings[1:]):
        for j in range(sides):
            k = (j + 1) % sides
            p.face([a[j], b[j], b[k], a[k]])
    return p.build('archive_flute', sharp=28)


def archive_capital():
    p = Part()
    r = SHAFT_R1
    profile = [(0.0, 0.0), (r + 0.01, 0.0)]
    profile += arc(r + 0.01, 0.045, 0.045, -90, 90, 4)[1:]     # 목 아래 구슬 띠
    profile += [(r, 0.1), (r, 0.36)]                           # 목
    for i in range(3):                                         # 가는 띠 셋
        y = 0.36 + i * 0.035
        profile += [(r + 0.02 + i * 0.02, y), (r + 0.02 + i * 0.02, y + 0.025)]
    profile += [(r + 0.07 + 0.2 * math.sin(math.radians(a)), 0.465 + 0.2 * (1 - math.cos(math.radians(a)))) for a in (0, 18, 36, 54, 72, 90)]  # 접시 모양
    profile += [(0.0, 0.665)]
    p.lathe(profile, 40)
    # 네모 판과 그 위의 턱
    p.box(-0.92, 0.665, -0.92, 0.92, 0.87, 0.92)
    p.box(-0.97, 0.87, -0.97, 0.97, 0.95, 0.97)
    return p.build('archive_capital')


# 돌림띠 단면 (나온 길이, 높이): 높이 0.9 m, 0.7 m 나온다.
CORNICE = ([(0.0, 0.0), (0.05, 0.0), (0.05, 0.05)]
           + [(0.05 + 0.09 * (1 - math.cos(math.radians(a))), 0.05 + 0.09 * math.sin(math.radians(a))) for a in (30, 60, 90)]
           + [(0.14, 0.4), (0.3, 0.4), (0.3, 0.44), (0.58, 0.46), (0.58, 0.68)]
           + [(0.58 + 0.1 * math.sin(math.radians(a)), 0.68 + 0.14 * (1 - math.cos(math.radians(a)))) for a in (30, 60, 90)]
           + [(0.7, 0.82), (0.7, 0.9), (0.0, 0.9)])
SECTION = 1.12  # src/world/facadeDetails.ts 의 SECTION 과 같아야 한다.


def archive_cornice():
    """1.12 m 한 토막. 아래에 이빨 모양 띠(덴틸) 넷이 달린다."""
    p = Part()
    p.sweep(CORNICE, -SECTION / 2, SECTION / 2)
    pitch = SECTION / 4
    for i in range(4):
        x = -SECTION / 2 + pitch * (i + 0.5)
        p.box(x - 0.08, 0.17, 0.13, x + 0.08, 0.385, 0.27, top=False)
    return p.build('archive_cornice')


def archive_cornice_corner():
    p = Part()
    p.corner(CORNICE)
    return p.build('archive_cornice_corner')


# 벽기둥 (너비 0.9 m, 벽에서 0.36 m 나옴) 의 머리와 받침
def archive_pilaster_cap():
    p = Part()
    profile = [(0.0, 0.0), (0.03, 0.0), (0.03, 0.06), (0.0, 0.06), (0.0, 0.3), (0.025, 0.3), (0.025, 0.33), (0.045, 0.33), (0.045, 0.36)]
    profile += [(0.045 + 0.1 * math.sin(math.radians(a)), 0.36 + 0.12 * (1 - math.cos(math.radians(a)))) for a in (30, 60, 90)]
    profile += [(0.16, 0.48), (0.16, 0.62), (0.19, 0.62), (0.19, 0.7), (-0.45, 0.7)]
    p.wrap(profile, -0.45, 0.45, 0.36)
    return p.build('archive_pilaster_cap')


def archive_pilaster_base():
    p = Part()
    profile = [(0.1, 0.0), (0.1, 0.2)]
    profile += [(0.045 + 0.055 * math.cos(math.radians(a)), 0.26 + 0.06 * math.sin(math.radians(a))) for a in (-60, -30, 0, 30, 60, 90)]
    profile += [(0.03, 0.34), (0.03, 0.38), (0.0, 0.42), (-0.45, 0.42)]
    p.wrap(profile, -0.45, 0.45, 0.36)
    return p.build('archive_pilaster_base')


archive_base()
archive_flute()
archive_capital()
archive_cornice()
archive_cornice_corner()
archive_pilaster_cap()
archive_pilaster_base()


# ── COSMOS: 돔의 리브와 유리 띠의 멀리언 ─────────────────────────────────────
DOME_R, DOME_H = 15.5, 7.75  # src/world/facades.ts 의 돔 (반지름 15.5 m 의 반구를 높이 절반으로 누른 것)


def cosmos_rib():
    """돔 밑동에서 꼭대기 쪽으로 오르는 리브 한 줄. 원점은 돔 밑면의 가운데, +z 쪽으로 놓인다."""
    p = Part()
    half, proud, steps = 0.09, 0.14, 18
    rows = []
    for i in range(steps + 1):
        t = math.radians(2 + 80 * i / steps)
        z, y = DOME_R * math.cos(t), DOME_H * math.sin(t)
        nz, ny = math.cos(t) / DOME_R, math.sin(t) / DOME_H
        n = math.hypot(nz, ny)
        nz, ny = nz / n, ny / n
        w = half * (1 - 0.45 * i / steps)  # 위로 갈수록 가늘다
        rows.append(((-w, y - ny * 0.03, z - nz * 0.03), (-w * 0.7, y + ny * proud, z + nz * proud),
                     (w * 0.7, y + ny * proud, z + nz * proud), (w, y - ny * 0.03, z - nz * 0.03)))
    for a, b in zip(rows, rows[1:]):
        for j in range(3):
            p.face([a[j], a[j + 1], b[j + 1], b[j]])
    p.face(list(reversed(rows[0])))
    p.face(list(rows[-1]))
    return p.build('cosmos_rib')


def cosmos_mullion():
    """유리 앞에 서는 멀리언. 높이 1 m (세워서 늘려 쓴다), 벽면은 z = 0."""
    p = Part()
    p.box(-0.03, 0, 0, 0.03, 1, 0.2, bottom=False, top=False)
    p.box(-0.07, 0, 0.2, 0.07, 1, 0.235, bottom=False, top=False)
    return p.build('cosmos_mullion')


# ── NATURA: 모서리가 둥근 나무 살 ────────────────────────────────────────────
def natura_fin():
    """너비 0.14 m, 깊이 0.45 m, 높이 1 m (세워서 늘려 쓴다). 벽 쪽이 z = 0, 앞 모서리가 둥글다."""
    p = Part()
    r, w, d = 0.05, 0.07, 0.45
    outline = [(w, 0.0)] + [(w - r + r * math.cos(math.radians(a)), d - r + r * math.sin(math.radians(a))) for a in (0, 22.5, 45, 67.5, 90)]
    outline += [(-x, z) for x, z in reversed(outline)]
    for (x0, z0), (x1, z1) in zip(outline, outline[1:]):
        p.face([(x0, 0, z0), (x0, 1, z0), (x1, 1, z1), (x1, 0, z1)])
    p.face([(x, 1, z) for x, z in outline])
    return p.build('natura_fin')


# ── ATELIER: 벽에서 내민 얇은 금속 창틀 ──────────────────────────────────────
def atelier_frame():
    """창 아래 변에 놓는 1 m 토막 (x 로 늘려 쓰고, z 축으로 돌려 나머지 변에 쓴다). 유리 가장자리가 y = 0, 벽면이 z = 0."""
    p = Part()
    p.box(-0.5, -0.045, 0, 0.5, 0, 0.34)          # 바깥으로 내민 얇은 판
    p.box(-0.5, 0, 0.0, 0.5, 0.05, 0.09)          # 유리를 잡는 안쪽 틀
    p.box(-0.5, -0.07, 0, 0.5, -0.045, 0.05)      # 벽과 만나는 턱
    return p.build('atelier_frame')


# ── HERITAGE: 서까래와 띠살창 ────────────────────────────────────────────────
def heritage_rafter():
    """처마 밑에 줄지어 놓는 둥근 서까래. 원점은 바깥 끝의 가운데, 안쪽(-z)으로 1.9 m 들어가며 0.06 m/m 로 올라간다."""
    p = Part()
    sides, length, rise = 8, 1.9, 0.06
    def ring(z, r):
        return [(r * math.cos(j / sides * math.tau), r * math.sin(j / sides * math.tau) - z * rise, z) for j in range(sides)]
    tip, mid, root = ring(0.0, 0.07), ring(-0.25, 0.085), ring(-length, 0.09)
    for a, b in ((tip, mid), (mid, root)):
        for j in range(sides):
            k = (j + 1) % sides
            p.face([a[j], a[k], b[k], b[j]])
    p.face(list(reversed(tip)))
    return p.build('heritage_rafter', sharp=50)


def heritage_lattice():
    """띠살창 한 칸 (너비 2.4 m, 높이 2.3 m). 원점은 아랫변 가운데, 벽면이 z = 0. 가는 세로 살에 가로 살 셋씩 세 묶음."""
    p = Part()
    w, h = 1.2, 2.3
    for x0, x1 in ((-w, -w + 0.06), (w - 0.06, w)):
        p.box(x0, 0, 0.02, x1, h, 0.09, bottom=False, top=False)
    for y0, y1 in ((0, 0.06), (h - 0.06, h)):
        p.box(-w, y0, 0.02, w, y1, 0.09)
    count = 15
    for i in range(count):
        x = -w + 0.06 + (2 * w - 0.12) * (i + 1) / (count + 1)
        p.box(x - 0.011, 0.06, 0.02, x + 0.011, h - 0.06, 0.05, bottom=False, top=False)
    for centre in (0.42, h / 2, h - 0.42):
        for dy in (-0.1, 0, 0.1):
            y = centre + dy
            p.box(-w + 0.06, y - 0.011, 0.02, w - 0.06, y + 0.011, 0.062)
    return p.build('heritage_lattice')


cosmos_rib()
cosmos_mullion()
natura_fin()
atelier_frame()
heritage_rafter()
heritage_lattice()

path = os.path.join(OUT, 'facades.glb')
bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=True, export_yup=True, export_materials='EXPORT',
                          export_cameras=False, export_lights=False, export_animations=False)
print('DONE', os.path.getsize(path) // 1024, 'KB')
