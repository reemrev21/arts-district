# 박물관 실내의 마감 부품(조명 기구, 문틀, 전시대 밑 띠)을 만든다. 외부 모델이나 이미지는 쓰지 않는다.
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

OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'public/street')
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

WALL_T = 0.3  # src/world/plan.ts 의 WALL_T 와 같아야 한다.


def T(p):
    return (p[0], -p[2], p[1])


class Part:
    """three 좌표의 면을 모았다가 메시 하나로 만든다. 닫힌 덩어리만 넣는다 (면의 앞뒤는 build 가 맞춘다)."""

    def __init__(self):
        self.v, self.f = [], []

    def face(self, pts):
        i = len(self.v)
        self.v += [T(p) for p in pts]
        self.f.append(tuple(range(i, i + len(pts))))

    def lathe(self, profile, sides):
        """(반지름, 높이) 단면을 y 축 둘레로 돌린다. 단면의 양 끝은 축(반지름 0) 위에 있어야 한다."""
        rings = [[(r * math.cos(j / sides * math.tau), y, r * math.sin(j / sides * math.tau)) for j in range(sides)] for r, y in profile]
        for a, b in zip(rings, rings[1:]):
            for j in range(sides):
                k = (j + 1) % sides
                self.face([a[j], b[j], b[k], a[k]])

    def box(self, x0, y0, z0, x1, y1, z1):
        c = [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), (x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)]
        for q in [(3, 2, 6, 7), (1, 0, 4, 5), (2, 1, 5, 6), (0, 3, 7, 4), (7, 6, 5, 4), (0, 1, 2, 3)]:
            self.face([c[i] for i in q])

    def prism(self, loop, x0, x1):
        """닫힌 단면 (z, y) 을 x 방향으로 밀고 양 끝을 막는다."""
        n = len(loop)
        for i in range(n):
            (z0, y0), (z1, y1) = loop[i], loop[(i + 1) % n]
            self.face([(x0, y0, z0), (x1, y0, z0), (x1, y1, z1), (x0, y1, z1)])
        self.face([(x0, y, z) for z, y in loop])
        self.face([(x1, y, z) for z, y in reversed(loop)])

    def build(self, name, sharp=35):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        me.uv_layers.new(name='UVMap')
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


downlight()
track_head()
door_frame()
plinth_edge()

path = os.path.join(OUT, 'interior.glb')
bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=True, export_yup=True, export_materials='EXPORT',
                          export_cameras=False, export_lights=False, export_animations=False)
print('DONE', os.path.getsize(path) // 1024, 'KB')
