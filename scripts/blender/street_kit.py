# 거리의 나무·관목·의자·가로등·안내판·이름 기둥 모델과 잎 텍스처를 만든다. 외부 모델이나 이미지는 쓰지 않는다.
#
#   blender -b -P scripts/blender/street_kit.py -- public/street
#
# 결과: kit.glb (재질은 이름만 담는다. 텍스처는 사이트가 입힌다), leaves.webp (잎 뭉치 4칸, 투명 배경)
# 모델은 three.js 좌표(y 가 위)로 나간다. 의자는 +z 를 보고, 모든 모델의 바닥 가운데가 원점이다.
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'public/street')
os.makedirs(OUT, exist_ok=True)
TMP = os.path.join(bpy.app.tempdir or '/tmp', 'street_kit')
os.makedirs(TMP, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(name):
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)


class MeshB:
    """꼭짓점·면·UV 를 모았다가 메시 하나로 만든다."""

    def __init__(self):
        self.v, self.f, self.uv, self.mi, self.smooth = [], [], [], [], []

    def face(self, pts, uvs, mat=0, smooth=False):
        i = len(self.v)
        self.v += [tuple(p) for p in pts]
        self.f.append(tuple(range(i, i + len(pts))))
        self.uv.append(uvs)
        self.mi.append(mat)
        self.smooth.append(smooth)

    def tube(self, pts, radii, sides, mat=0, u_tiles=1, v0=0.0):
        """점들을 따라가는 관. 고리끼리 꼭짓점을 함께 써서 매끈하게 보인다."""
        frames = []
        prev_n = None
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            if prev_n is None:
                ref = Vector((1, 0, 0)) if abs(t.x) < 0.9 else Vector((0, 1, 0))
                n = t.cross(ref).normalized()
            else:
                n = (prev_n - t * prev_n.dot(t)).normalized()
            prev_n = n
            frames.append((n, t.cross(n)))
        base = len(self.v)
        dist = v0
        vs = []
        for i, p in enumerate(pts):
            if i:
                dist += (p - pts[i - 1]).length
            vs.append(dist)
            n, b = frames[i]
            for j in range(sides):
                a = j / sides * math.tau
                self.v.append(tuple(p + (n * math.cos(a) + b * math.sin(a)) * radii[i]))
        for i in range(len(pts) - 1):
            for j in range(sides):
                k = (j + 1) % sides
                self.f.append((base + i * sides + j, base + i * sides + k, base + (i + 1) * sides + k, base + (i + 1) * sides + j))
                u0, u1 = j / sides * u_tiles, (j + 1) / sides * u_tiles
                self.uv.append([(u0, vs[i]), (u1, vs[i]), (u1, vs[i + 1]), (u0, vs[i + 1])])
                self.mi.append(mat)
                self.smooth.append(True)

    def lathe(self, profile, sides, mat=0):
        """(반지름, 높이) 단면을 z 축 둘레로 돌린다."""
        base = len(self.v)
        for r, z in profile:
            for j in range(sides):
                a = j / sides * math.tau
                self.v.append((r * math.cos(a), r * math.sin(a), z))
        for i in range(len(profile) - 1):
            for j in range(sides):
                k = (j + 1) % sides
                self.f.append((base + i * sides + j, base + i * sides + k, base + (i + 1) * sides + k, base + (i + 1) * sides + j))
                self.uv.append([(0, 0), (1, 0), (1, 1), (0, 1)])
                self.mi.append(mat)
                self.smooth.append(True)

    def box(self, lo, hi, mat=0, bevel=0.006, matrix=None):
        """모서리를 살짝 깎은 상자."""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        size = Vector(hi) - Vector(lo)
        centre = (Vector(hi) + Vector(lo)) / 2
        for v in bm.verts:
            v.co = Vector((v.co.x * size.x, v.co.y * size.y, v.co.z * size.z)) + centre
        if bevel:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size) * 0.3), segments=1, affect='EDGES')
        for f in bm.faces:
            pts = [(matrix @ v.co) if matrix else v.co.copy() for v in f.verts]
            self.face(pts, [(0, 0)] * len(pts), mat)
        bm.free()

    def build(self, name, materials, sharp=math.radians(40)):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        layer = me.uv_layers.new(name='UVMap')
        for poly, uvs in zip(me.polygons, self.uv):
            for li, uv in zip(poly.loop_indices, uvs):
                layer.data[li].uv = uv
        me.polygons.foreach_set('material_index', self.mi)
        me.polygons.foreach_set('use_smooth', self.smooth)
        for m in materials:
            me.materials.append(material(m))
        # 같은 자리에 겹친 꼭짓점을 합쳐야 매끈한 면의 법선이 이어진다.
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
        bm.to_mesh(me)
        bm.free()
        me.update()
        try:
            me.set_sharp_from_angle(angle=sharp)
        except Exception as error:  # noqa: BLE001
            print('WARN sharp', error)
        ob = bpy.data.objects.new(name, me)
        scene.collection.objects.link(ob)
        return ob


# ── 잎 뭉치 그림 ─────────────────────────────────────────────────────────────
def srgb(r, g, b):
    lin = lambda c: ((c / 255 + 0.055) / 1.055) ** 2.4 if c / 255 > 0.04045 else c / 255 / 12.92
    return (lin(r), lin(g), lin(b), 1.0)


def mix(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(4))


def leaf_sprig(seed, leaf_len, leaf_wid, greens, spacing, twig_gap, shape=0.8, needle=False, cluster=0):
    """잎이 달린 가지를 xy 평면의 1×1 칸에 꽉 차게 만든다.
    cluster 가 0 이면 가지 하나(+y 가 가지 끝), 아니면 가운데에서 그 수만큼 가지가 사방으로 뻗은 둥근 뭉치."""
    rnd = random.Random(seed)
    mb = MeshB()
    cols = []
    bark_col = srgb(74, 58, 44)

    def leaf(p, ang, scale=1.0):
        d = Vector((math.cos(ang), math.sin(ang), 0))
        s = Vector((-d.y, d.x, 0))
        roll = rnd.gauss(0, 0.35)
        pitch = rnd.gauss(0.05, 0.3)
        col = mix(greens[0], greens[1], rnd.random())
        if rnd.random() < 0.08:
            col = mix(col, greens[2], 0.6)
        n = 2 if needle else 6
        length = leaf_len * scale * rnd.uniform(0.8, 1.15)
        width = leaf_wid * scale * rnd.uniform(0.85, 1.15)
        rows = []
        for i in range(n + 1):
            t = i / n
            w = width * (1 - t * 0.6 if needle else (math.sin(math.pi * min(1, t ** shape * 0.97 + 0.03)) ** 0.75))
            c = p + d * (length * t) + Vector((0, 0, math.sin(pitch) * length * t - 0.004))
            off = s * w * math.cos(roll)
            lift = Vector((0, 0, w * 0.45 + math.sin(roll) * w))
            lift2 = Vector((0, 0, w * 0.45 - math.sin(roll) * w))
            rows.append((c - off + lift2, c, c + off + lift))
        for i in range(n):
            a, b = rows[i], rows[i + 1]
            shade = 1 - 0.12 * (i / n)
            for q in ((a[0], a[1], b[1], b[0]), (a[1], a[2], b[2], b[1])):
                mb.face(q, [(0, 0)] * 4)
                cols.append(tuple(c * shade for c in col[:3]) + (1,))

    def twig(p0, ang, length, width, depth):
        steps = max(2, int(length / spacing))
        p = p0.copy()
        pts = [p.copy()]
        a = ang
        for i in range(steps):
            a += rnd.gauss(0, 0.06)
            p = p + Vector((math.cos(a), math.sin(a), 0)) * (length / steps)
            pts.append(p.copy())
            side = 1 if i % 2 else -1
            if depth == 0 and i >= 1 and (i % twig_gap == 0):
                t = i / steps
                twig(p, a + side * rnd.uniform(0.7, 1.0) * (1 if (i // twig_gap) % 2 else -1) * side, length * 0.5 * (1 - t * 0.55) + 0.06, width * 0.6, 1)
            if needle:
                for sgn in (-1, 1):
                    leaf(p, a + sgn * rnd.uniform(0.75, 1.15))
            else:
                leaf(p, a + side * rnd.uniform(0.6, 1.1), 1 - 0.25 * (i / steps))
                if rnd.random() < 0.5:
                    leaf(p, a - side * rnd.uniform(0.6, 1.1), 0.8)
        leaf(p, a)
        for i in range(len(pts) - 1):
            d = (pts[i + 1] - pts[i]).normalized()
            s = Vector((-d.y, d.x, 0)) * width
            z = Vector((0, 0, -0.012))
            mb.face((pts[i] - s + z, pts[i] + s + z, pts[i + 1] + s * 0.8 + z, pts[i + 1] - s * 0.8 + z), [(0, 0)] * 4)
            cols.append(bark_col)

    if cluster:
        centre = Vector((0, 0.5, 0))
        for k in range(cluster):
            a = (k + rnd.uniform(-0.3, 0.3)) / cluster * math.tau
            twig(centre, a, rnd.uniform(0.19, 0.31), 0.006, 0)
        # 가운데가 비지 않게 짧은 가지를 더 넣는다.
        for k in range(cluster):
            a = rnd.random() * math.tau
            start = centre + Vector((math.cos(a + 2.4), math.sin(a + 2.4), 0)) * rnd.uniform(0.02, 0.1)
            twig(start, a, rnd.uniform(0.12, 0.2), 0.005, 1)
    else:
        twig(Vector((0, 0.02, 0)), math.pi / 2, 0.86, 0.008, 0)
    ob = mb.build(f'sprig{seed}', ['sprig'])
    attr = ob.data.color_attributes.new('Col', 'FLOAT_COLOR', 'FACE') if hasattr(ob.data, 'color_attributes') else None
    for i, c in enumerate(cols):
        attr.data[i].color = c
    return ob


def render_atlas():
    m = material('sprig')
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    bsdf = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
    attr = nodes.new('ShaderNodeAttribute')
    attr.attribute_name = 'Col'
    links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.9

    cam_data = bpy.data.cameras.new('cam')
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = 1.0
    cam = bpy.data.objects.new('cam', cam_data)
    cam.location = (0, 0.5, 3)
    scene.collection.objects.link(cam)
    scene.camera = cam
    sun_data = bpy.data.lights.new('sun', 'SUN')
    sun_data.energy = 3.4
    sun_data.angle = math.radians(8)
    sun = bpy.data.objects.new('sun', sun_data)
    sun.rotation_euler = (math.radians(24), math.radians(-18), 0)
    scene.collection.objects.link(sun)
    world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.5
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (1, 1, 1, 1)
    scene.world = world

    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 48
    scene.cycles.use_denoising = False
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = 512
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.view_settings.view_transform = 'Standard'
    try:
        scene.view_settings.look = 'None'
    except Exception:  # noqa: BLE001
        pass

    cells = [
        # 느티나무: 작고 갸름한 잎
        dict(seed=1, leaf_len=0.085, leaf_wid=0.021, greens=(srgb(40, 78, 28), srgb(82, 122, 42), srgb(138, 146, 52)), spacing=0.034, twig_gap=2, cluster=9),
        # 키 큰 나무: 넓고 밝은 잎
        dict(seed=2, leaf_len=0.08, leaf_wid=0.03, greens=(srgb(58, 98, 32), srgb(106, 140, 48), srgb(164, 160, 60)), spacing=0.04, twig_gap=2, shape=0.55, cluster=8),
        # 침엽수: 바늘잎
        dict(seed=3, leaf_len=0.05, leaf_wid=0.0035, greens=(srgb(26, 50, 24), srgb(52, 82, 36), srgb(88, 104, 44)), spacing=0.0075, twig_gap=9, needle=True),
        # 회양목: 둥글고 촘촘한 잎
        dict(seed=4, leaf_len=0.05, leaf_wid=0.022, greens=(srgb(34, 70, 28), srgb(70, 110, 42), srgb(112, 138, 54)), spacing=0.024, twig_gap=2, shape=1.0, cluster=10),
    ]
    atlas = np.zeros((1024, 1024, 4), np.float32)
    for index, cell in enumerate(cells):
        ob = leaf_sprig(**cell)
        scene.render.filepath = os.path.join(TMP, f'cell{index}.png')
        bpy.ops.render.render(write_still=True)
        image = bpy.data.images.load(scene.render.filepath)
        px = np.empty(512 * 512 * 4, np.float32)
        image.pixels.foreach_get(px)
        bpy.data.images.remove(image)
        cx, cy = index % 2, index // 2
        atlas[cy * 512:(cy + 1) * 512, cx * 512:(cx + 1) * 512] = px.reshape(512, 512, 4)
        bpy.data.objects.remove(ob)
        print('CELL', index, 'coverage', round(float((px.reshape(-1, 4)[:, 3] > 0.5).mean()), 3))
    bpy.data.objects.remove(cam)
    bpy.data.objects.remove(sun)

    # 투명한 곳에 둘레 잎 색을 번지게 해, 멀리서 볼 때 가장자리가 검게 뜨지 않게 한다.
    alpha = atlas[..., 3]
    rgb = atlas[..., :3] / np.maximum(alpha[..., None], 1e-4) * (alpha[..., None] > 0.02)
    filled = (alpha > 0.5).astype(np.float32)
    for _ in range(48):
        acc = np.zeros_like(rgb)
        cnt = np.zeros_like(filled)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            acc += np.roll(rgb * filled[..., None], (dy, dx), (0, 1))
            cnt += np.roll(filled, (dy, dx), (0, 1))
        grow = (filled == 0) & (cnt > 0)
        rgb[grow] = acc[grow] / cnt[grow][..., None]
        filled[grow] = 1
    for cy in range(2):
        for cx in range(2):
            block = (slice(cy * 512, (cy + 1) * 512), slice(cx * 512, (cx + 1) * 512))
            mean = (rgb[block] * filled[block][..., None]).sum((0, 1)) / max(filled[block].sum(), 1)
            hole = filled[block] == 0
            rgb[block][hole] = mean
    out = np.concatenate([np.clip(rgb, 0, 1), np.clip(alpha * 1.25, 0, 1)[..., None]], -1)
    image = bpy.data.images.new('leaves', 1024, 1024, alpha=True)
    image.alpha_mode = 'STRAIGHT'
    image.pixels.foreach_set(out.ravel())
    image.file_format = 'WEBP'
    image.filepath_raw = os.path.join(OUT, 'leaves.webp')
    image.save(quality=90)
    bpy.data.images.remove(image)


# ── 나무 ─────────────────────────────────────────────────────────────────────
def cell_uv(cell):
    x0, y0 = (cell % 2) * 0.5, (cell // 2) * 0.5
    e = 0.004
    return [(x0 + e, y0 + e), (x0 + 0.5 - e, y0 + e), (x0 + 0.5 - e, y0 + 0.5 - e), (x0 + e, y0 + 0.5 - e)]


def card(mb, rnd, anchor, out, size, cell, flat=0.0, mat=1):
    """잎 뭉치 판 한 장. 판이 out(수관 바깥쪽)을 마주 보게 놓아, 밖에서 볼 때 판의 옆 날이 아니라 둥근 뭉치가 보이게 한다.
    flat 은 판이 바깥을 얼마나 곧게 마주 보는지 (0 이면 제멋대로, 1 이면 정면)."""
    noise = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))) * (0.75 * (1 - flat) + 0.2)
    normal = (out.normalized() + noise).normalized()
    ref = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1)))
    u = normal.cross(ref)
    if u.length < 1e-3:
        u = normal.cross(Vector((1, 0, 0)))
    u = u.normalized() * (size / 2)
    v = normal.cross(u).normalized() * (size / 2)
    mb.face((anchor - u - v, anchor + u - v, anchor + u + v, anchor - u + v), cell_uv(cell), mat)


LITE = False


def limb(mb, rnd, tips, start, direction, length, radius, depth, spec):
    segs = max(3, int(length / 0.3))
    d = direction.normalized()
    p = start.copy()
    pts, radii, dirs = [p.copy()], [radius], [d.copy()]
    for i in range(segs):
        t = (i + 1) / segs
        d = (d + Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))) * spec['wobble'] + Vector((0, 0, spec['lift']))).normalized()
        p = p + d * (length / segs)
        pts.append(p.copy())
        dirs.append(d.copy())
        radii.append(max(0.008, radius * (1 - t * spec['taper'][min(depth, len(spec['taper']) - 1)])))
    sides = ((6, 4, 3, 3) if LITE else (9, 6, 5, 4))[min(depth, 3)]
    if radius > (0.045 if LITE else 0.02):
        mb.tube(pts, radii, sides, 0, u_tiles=max(1, round(math.tau * radius)), v0=rnd.random())
    if depth >= spec['depth']:
        for i in range(len(pts) // 2, len(pts)):
            tips.append((pts[i], dirs[i]))
        return
    tips.append((pts[-1], dirs[-1]))
    count = spec['children'][depth]
    for c in range(count):
        t = spec['from'][depth] + (1 - spec['from'][depth]) * (c + rnd.random() * 0.8) / count
        i = min(len(pts) - 1, max(1, round(t * segs)))
        axis = dirs[i]
        ref = Vector((0, 0, 1)) if abs(axis.z) < 0.95 else Vector((1, 0, 0))
        perp = axis.cross(ref).normalized()
        perp = Matrix.Rotation(c * 2.39996 + rnd.random() * 0.6 + depth, 3, axis) @ perp
        angle = math.radians(rnd.uniform(*spec['angle'][depth]))
        child = axis * math.cos(angle) + perp * math.sin(angle)
        limb(mb, rnd, tips, pts[i], child, length * spec['ratio'][depth] * (1 - 0.35 * t) * rnd.uniform(0.85, 1.15), radii[i] * 0.62, depth + 1, spec)


def trunk(mb, rnd, height, radius, top_radius, lean=0.02):
    segs = max(4, int(height / (0.7 if LITE else 0.3)))
    pts, radii = [], []
    p = Vector((0, 0, -0.05))
    d = Vector((0, 0, 1))
    for i in range(segs + 1):
        z = height * i / segs
        flare = 1 + 0.75 * math.exp(-z / 0.16)
        pts.append(p.copy())
        radii.append((radius + (top_radius - radius) * i / segs) * flare)
        d = (d + Vector((rnd.gauss(0, lean), rnd.gauss(0, lean), 0))).normalized()
        p = p + d * (height / segs + (0.05 if i == 0 else 0))
    mb.tube(pts, radii, 6 if LITE else 10, 0, u_tiles=1)
    return pts[-1], d, radii[-1]


def broadleaf(name, seed, cell, trunk_h, crown_c, crown_r, spec, cards_per_tip, fill, size, lite=False, lobe_count=10, lobe_r=1.05):
    """lite 는 낮은 품질용: 가는 가지를 빼고 잎 판을 크고 적게 쓴다 (같은 씨앗이라 수형은 같다)."""
    global LITE
    LITE = lite
    if lite:
        name, cards_per_tip, fill, size = name + '_lite', 0, int(fill * 0.3), size * 1.7
    rnd = random.Random(seed)
    mb = MeshB()
    tips = []
    top, d, r = trunk(mb, rnd, trunk_h, spec['radius'], spec['radius'] * 0.8)
    if spec.get('leader'):
        limb(mb, rnd, tips, top, d, spec['leader'], r, 0, spec)
    else:
        n = spec['limbs']
        for c in range(n):
            a = c / n * math.tau + rnd.random() * 0.5
            tilt = math.radians(rnd.uniform(*spec['spread']))
            direction = Vector((math.cos(a) * math.sin(tilt), math.sin(a) * math.sin(tilt), math.cos(tilt)))
            limb(mb, rnd, tips, top - Vector((0, 0, rnd.random() * 0.3)), direction, spec['limb_len'] * rnd.uniform(0.85, 1.15), r * 0.7, 1, spec)
    centre = Vector(crown_c)
    radii = Vector(crown_r)

    def inside(p, grow=1.0):
        q = p - centre
        return (q.x / radii.x) ** 2 + (q.y / radii.y) ** 2 + (q.z / radii.z) ** 2 <= grow * grow

    used = 0
    for p, d in tips:
        if not inside(p, 1.12) or p.z < centre.z - radii.z:
            continue
        for _ in range(cards_per_tip):
            out = (d * 0.5 + (p - centre).normalized() * 0.8 + Vector((rnd.gauss(0, 0.35), rnd.gauss(0, 0.35), rnd.gauss(0, 0.35)))).normalized()
            card(mb, rnd, p, out, size * rnd.uniform(0.75, 1.2), cell, flat=0.45)
            used += 1
    # 잎 덩이: 가지 끝 가운데 서로 먼 것들을 골라, 그 둘레에 잎 판을 모은다.
    # 수관이 타원 한 덩어리가 아니라 덩이진 윤곽이 되고, 덩이 사이로 가지와 하늘이 비친다.
    ends = [p for p, _ in tips if inside(p, 1.05) and p.z > centre.z - radii.z * 0.8]
    lobes = [max(ends, key=lambda p: p.z)]
    while len(lobes) < min(lobe_count, len(ends)):
        lobes.append(max(ends, key=lambda p: min((p - q).length for q in lobes)))
    lobes = [(p, lobe_r * rnd.uniform(0.8, 1.25)) for p in lobes]
    for k in range(fill):
        lobe, r = lobes[k % len(lobes)]
        away = (lobe - centre).normalized()
        for _ in range(8):
            v = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized()
            # 수관 속을 보는 쪽과 덩이 밑은 드물게만 채운다.
            if v.dot(away) > -0.25 and v.z > -0.45:
                break
        shell = rnd.uniform(0.55, 1.0) if rnd.random() < 0.85 else rnd.uniform(0.15, 0.55)
        p = lobe + Vector((v.x, v.y, v.z * 0.72)) * (r * shell)
        out = (v + away * 0.35 + Vector((rnd.gauss(0, 0.3), rnd.gauss(0, 0.3), rnd.gauss(0, 0.3)))).normalized()
        card(mb, rnd, p, out, size * rnd.uniform(0.75, 1.25), cell, flat=0.6)
        used += 1
    print('TREE', name, 'cards', used, 'tris', used * 4 + (len(mb.f) - used) * 2)
    return mb.build(name, ['bark', 'leaves'])


def conifer(name, seed, height=6.4, base=1.3, reach=2.0, lite=False):
    global LITE
    LITE = lite
    if lite:
        name += '_lite'
    rnd = random.Random(seed)
    mb = MeshB()
    trunk(mb, rnd, height - 0.3, 0.15, 0.02, lean=0.004)
    z = base
    whorl = 0
    while z < height - 0.25:
        t = (z - base) / (height - base)
        length = reach * (1 - t) ** 0.85 + 0.22
        count = (4 if lite else 6) if t < 0.6 else (3 if lite else 5)
        for c in range(count):
            a = (c + 0.5 * (whorl % 2) + rnd.uniform(-0.15, 0.15)) / count * math.tau
            droop = math.radians(rnd.uniform(-16, -4) + 26 * t)
            d = Vector((math.cos(a) * math.cos(droop), math.sin(a) * math.cos(droop), math.sin(droop)))
            start = Vector((0, 0, z + rnd.uniform(-0.08, 0.08)))
            if length > 0.9 and not lite:
                mid = start + d * (length * 0.5) + Vector((0, 0, -0.04 * length))
                end = start + d * (length * 0.92) + Vector((0, 0, 0.05 * length))
                mb.tube([start, mid, end], [0.035 * (1 - t) + 0.012, 0.02 * (1 - t) + 0.008, 0.006], 4, 0)
            side = Vector((0, 0, 1)).cross(d).normalized()
            for roll in (rnd.uniform(-0.25, 0.25), rnd.uniform(0.7, 1.1) * rnd.choice((-1, 1)))[:1 if lite else 2]:
                s = (side * math.cos(roll) + Vector((0, 0, 1)) * math.sin(roll)) * (length * 0.5 + 0.14)
                b0 = start - d * 0.05
                tip = start + d * (length * 1.08) + Vector((0, 0, -0.1 * length * (1 - t)))
                mb.face((b0 - s, b0 + s, tip + s, tip - s), cell_uv(2), 1)
        z += (0.62 if lite else 0.4) * (1 - t * 0.35)
        whorl += 1
    for c in range(4):
        a = c / 4 * math.tau
        s = Vector((math.cos(a), math.sin(a), 0)) * 0.22
        b0 = Vector((0, 0, height - 0.75))
        tip = Vector((0, 0, height + 0.05))
        mb.face((b0 - s, b0 + s, tip + s, tip - s), cell_uv(2), 1)
    print('TREE', name, 'faces', len(mb.f))  # 잎 판은 사이트에서 앞뒤 두 벌이 된다
    return mb.build(name, ['bark', 'leaves'])


def garden_tree(name, seed, lite=False):
    """안마당 가운데에 한 그루 서는 느티나무. 실제 크기(키 약 10 m)로 만들어 그대로 세운다.
    - 줄기는 곧은 기둥이 아니라 굽으며 올라가고, 밑동이 벌어져 뿌리가 이끼 둔덕 위로 드러난다.
    - 큰 가지는 한 높이에서 한꺼번에 나지 않고 줄기를 따라 어긋나게 나서 위로 휘어 오른다.
    - 잔가지는 좌우로 어긋나게 나서 옆으로 펼쳐지고 끝이 조금 처진다. 잎은 그 잔가지를 따라 작은 판으로 층층이 붙는다.
    lite 는 낮은 품질용: 가는 가지를 빼고 잎 판을 크고 적게 쓴다 (같은 씨앗이라 수형은 같다)."""
    if lite:
        name += '_lite'
    rnd = random.Random(seed)
    mb = MeshB()
    up = Vector((0, 0, 1))
    # 나무가 선 이끼 둔덕의 높이 (src/world/courtyard.ts 의 mounds 마지막 것: 반지름 1.9, 높이는 그 0.2 배)
    mound = lambda r: 0.38 * math.sqrt(max(0.0, 1 - (r / 1.9) ** 2))
    foot = mound(0)
    G = dict(
        children=(9, 6, 4), start=(0.24, 0.25, 0.22), angle=((38, 66), (36, 62), (40, 68)), ratio=(0.64, 0.52, 0.5),
        taper=(0.84, 0.8, 0.82, 0.85), wobble=(0.045, 0.06, 0.08, 0.1), lift=(0.03, 0.075, 0.03, 0.0), droop=(0.0, 0.03, 0.05, 0.09),
        sides=((7, 5, 3, 3) if lite else (14, 8, 5, 3)), step=((0.5, 0.45, 0.4, 0.3) if lite else (0.22, 0.3, 0.3, 0.24)),
    )
    sprays = []  # (자리, 가지 방향): 잎이 붙을 곳
    tubes = 0

    def bough(start, direction, length, radius, depth, phase):
        nonlocal tubes
        segs = max(3, int(length / G['step'][depth]))
        d = direction.normalized()
        p = start.copy()
        pts, radii, dirs = [p.copy()], [radius], [d.copy()]
        for i in range(segs):
            t = (i + 1) / segs
            bend = Vector((math.sin(t * 5.2 + phase) * 0.06, math.cos(t * 4.1 + phase * 1.7) * 0.05, 0)) if depth == 0 else Vector((0, 0, 0))
            noise = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))) * G['wobble'][depth]
            d = (d + noise + bend + up * (G['lift'][depth] * (1 - t) - G['droop'][depth] * t * t)).normalized()
            p = p + d * (length / segs)
            pts.append(p.copy())
            dirs.append(d.copy())
            r = radius * (1 - t * G['taper'][depth])
            if depth == 0:
                # 밑동이 둔덕 위에서 벌어진다.
                r *= 1 + 0.7 * math.exp(-max(0.0, p.z - foot) / 0.3)
            radii.append(max(0.007, r))
        if depth == 0:
            radii[0] = radii[1] * 1.05
        if not (lite and depth >= 2):
            mb.tube(pts, radii, G['sides'][depth], 0, u_tiles=max(1, round(math.tau * radius)), v0=rnd.random() * 3)
            tubes += 1
        if depth == 3:
            for i in range(max(1, round(segs * 0.3)), segs + 1):
                sprays.append((pts[i], dirs[i]))
            return
        sprays.append((pts[-1], dirs[-1]))
        count = G['children'][depth]
        turn = rnd.random() * math.tau
        for c in range(count):
            t = G['start'][depth] + (0.96 - G['start'][depth]) * (c + rnd.uniform(0.1, 0.9)) / count
            i = min(segs, max(1, round(t * segs)))
            axis = dirs[i]
            if depth == 0:
                # 줄기에서는 돌아가며 난다 (황금각).
                perp = axis.cross(Vector((1, 0, 0))).normalized()
                perp = Matrix.Rotation(turn + c * 2.39996 + rnd.uniform(-0.25, 0.25), 3, axis) @ perp
            else:
                # 가지에서는 좌우로 어긋나게 나서 옆으로 펼쳐진다.
                side = axis.cross(up)
                side = side.normalized() if side.length > 0.05 else Vector((1, 0, 0))
                perp = Matrix.Rotation(rnd.gauss(0, 0.45), 3, axis) @ (side * (1 if c % 2 else -1))
            lo, hi = G['angle'][depth]
            # 아래쪽 가지일수록 더 벌어진다.
            angle = math.radians(hi - (hi - lo) * t + rnd.uniform(-6, 6))
            child = axis * math.cos(angle) + perp * math.sin(angle)
            grow = length * G['ratio'][depth] * (1 - 0.42 * t if depth == 0 else 1 - 0.4 * t) * rnd.uniform(0.85, 1.15)
            # 가지가 난 자리에서 줄기 속으로 조금 들어가 이음매가 뜨지 않게 한다.
            bough(pts[i] - child * radii[i] * 0.4, child, grow, radii[i] * (0.56 if depth == 0 else 0.6), depth + 1, 0)

    lean = Vector((rnd.uniform(-0.07, 0.07), rnd.uniform(-0.07, 0.07), 1))
    bough(Vector((0, 0, -0.08)), lean, 8.4, 0.3, 0, rnd.random() * math.tau)

    # 드러난 뿌리: 밑동에서 둔덕을 타고 내려가 흙에 묻힌다.
    roots = 5 if lite else 7
    for k in range(roots):
        a = k / roots * math.tau + rnd.uniform(-0.3, 0.3)
        reach = rnd.uniform(0.85, 1.55)
        size = rnd.uniform(0.075, 0.12)
        pts, radii = [], []
        steps = 4 if lite else 8
        for i in range(steps + 1):
            t = i / steps
            r = 0.14 + reach * t
            a2 = a + math.sin(t * 3.1 + k * 1.9) * 0.22
            rad = size * (1 - t) ** 0.8 + 0.015
            z = mound(r) + 0.42 * math.exp(-r / 0.24) - rad * 0.45 * min(1, t * 3) - 0.16 * t ** 3
            pts.append(Vector((math.cos(a2) * r, math.sin(a2) * r, z)))
            radii.append(rad)
        mb.tube(pts, radii, 5 if lite else 8, 0, u_tiles=1, v0=rnd.random() * 3)

    bark_faces = len(mb.f)
    # 잎: 잔가지를 따라 좌우로 번갈아 붙인다. 위를 보는 판과 바깥을 보는 판을 섞어, 밑에서 올려다봐도 옆에서 봐도 판의 날이 아니라 잎이 보이게 한다.
    centre = Vector((0, 0, 6.2))
    size = 1.25 if lite else 0.7
    for index, (p, d) in enumerate(sprays):
        if lite and index % 3:
            continue
        side = d.cross(up)
        side = side.normalized() if side.length > 0.05 else Vector((1, 0, 0))
        away = (p - centre).normalized()
        for k in range(1 if lite else 4):
            sign = 1 if (index + k) % 2 else -1
            at = p + side * (sign * rnd.uniform(0.08, 0.42)) + d * rnd.uniform(-0.12, 0.2) + up * rnd.uniform(-0.14, 0.1)
            if k == 0:
                out = up * 0.9 + away * 0.35
            elif k == 1:
                out = away + up * 0.25
            else:
                out = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 0.6) + 0.3))
            card(mb, rnd, at, out, size * rnd.uniform(0.72, 1.2), 0, flat=0.5)
    cards = len(mb.f) - bark_faces
    print('TREE', name, 'tubes', tubes, 'cards', cards, 'tris', bark_faces * 2 + cards * 4)
    return mb.build(name, ['bark', 'leaves'])


def shrub():
    """반지름 1 의 둥근 관목 (놓을 때 크기를 맞춘다). 속은 어두운 덩어리로 채워 비쳐 보이지 않게 한다."""
    rnd = random.Random(9)
    mb = MeshB()
    for _ in range(70):
        v = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), abs(rnd.gauss(0, 1)) * 0.9 + 0.05)).normalized()
        p = Vector((v.x * 0.62, v.y * 0.62, v.z * 0.5))
        out = (v + Vector((rnd.gauss(0, 0.3), rnd.gauss(0, 0.3), rnd.gauss(0, 0.3)))).normalized()
        card(mb, rnd, p, out, rnd.uniform(0.6, 0.85), 3, flat=0.55, mat=0)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1)
    for f in bm.faces:
        pts = [Vector((v.co.x * 0.78, v.co.y * 0.78, max(0.0, v.co.z * 0.62 + 0.12))) for v in f.verts]
        mb.face(pts, [(0, 0)] * len(pts), 1, smooth=True)
    bm.free()
    return mb.build('shrub', ['leaves', 'shrub_core'], sharp=math.radians(180))


def tuft():
    """풀 포기: 끝이 뾰족하고 바깥으로 휘는 풀잎 9장. 높이 약 0.25 m. 색은 사이트가 높이에 따라 칠한다."""
    rnd = random.Random(21)
    mb = MeshB()
    for k in range(14):
        a = k / 14 * math.tau * 2.3 + rnd.uniform(-0.3, 0.3)
        out = Vector((math.cos(a), math.sin(a), 0))
        side = Vector((-out.y, out.x, 0))
        h = rnd.uniform(0.1, 0.25)
        lean = rnd.uniform(0.25, 0.7)
        w = rnd.uniform(0.012, 0.018)
        base = out * rnd.uniform(0.0, 0.09)
        pts = []
        for i in range(4):
            t = i / 3
            pts.append((base + out * (lean * h * t * t) + Vector((0, 0, h * t)), w * (1 - t) ** 0.7))
        for i in range(3):
            (p0, w0), (p1, w1) = pts[i], pts[i + 1]
            if i == 2:
                mb.face((p0 - side * w0, p0 + side * w0, p1), [(0, 0)] * 3)
            else:
                mb.face((p0 - side * w0, p0 + side * w0, p1 + side * w1, p1 - side * w1), [(0, 0)] * 4)
    return mb.build('tuft', ['blade'])


# ── 의자와 가로등 (three.js 좌표로 적고 T 로 옮긴다) ─────────────────────────
def T(x, y, z):
    return Vector((x, -z, y))


def tbox(mb, x0, y0, z0, x1, y1, z1, mat, bevel=0.006, pivot=None, tilt=0.0):
    """three 좌표의 상자. tilt 는 pivot(y, z) 을 지나는 x 축 둘레로 뒤로 젖히는 각."""
    lo = Vector((min(x0, x1), min(-z0, -z1), min(y0, y1)))
    hi = Vector((max(x0, x1), max(-z0, -z1), max(y0, y1)))
    matrix = None
    if tilt and pivot:
        centre = Vector((0, -pivot[1], pivot[0]))
        matrix = Matrix.Translation(centre) @ Matrix.Rotation(tilt, 4, 'X') @ Matrix.Translation(-centre)
    mb.box(lo, hi, mat, bevel, matrix)


def bench():
    mb = MeshB()
    WOOD, METAL = 0, 1
    lean = math.radians(13)
    # 앉는 널 (앞쪽이 살짝 낮게 둥글다)
    for i, z in enumerate((-0.155, -0.06, 0.035, 0.13, 0.215)):
        dip = 0.012 * ((z - 0.0) / 0.2) ** 2 + (0.014 if i == 4 else 0)
        tbox(mb, -0.93, 0.425 - dip, z - 0.04, 0.93, 0.46 - dip, z + 0.04, WOOD, 0.007, pivot=(0.44, z), tilt=(-0.09 if i == 4 else 0.0))
    # 등받이 널 (뒤로 젖혀진다)
    for y in (0.58, 0.69, 0.8):
        tbox(mb, -0.93, y, -0.245, 0.93, y + 0.085, -0.215, WOOD, 0.007, pivot=(0.46, -0.23), tilt=lean)
    for x in (-0.8, 0.8):
        w = 0.024
        tbox(mb, x - w, 0.0, 0.17, x + w, 0.425, 0.215, METAL, 0.008, pivot=(0.42, 0.2), tilt=-0.07)  # 앞다리
        tbox(mb, x - w, 0.0, -0.25, x + w, 0.93, -0.2, METAL, 0.008, pivot=(0.46, -0.225), tilt=lean)  # 뒷다리와 등받이 기둥
        tbox(mb, x - w, 0.385, -0.23, x + w, 0.425, 0.22, METAL, 0.006)  # 앉는 널 받침
        tbox(mb, x - 0.03, 0.635, -0.27, x + 0.03, 0.665, 0.25, METAL, 0.01)  # 팔걸이
        tbox(mb, x - w, 0.425, 0.185, x + w, 0.64, 0.22, METAL, 0.006)  # 팔걸이 기둥
        tbox(mb, x - 0.04, 0.0, 0.14, x + 0.04, 0.012, 0.25, METAL, 0.003)  # 발판
        tbox(mb, x - 0.04, 0.0, -0.3, x + 0.04, 0.012, -0.17, METAL, 0.003)
    tbox(mb, -0.8, 0.36, -0.02, 0.8, 0.385, 0.02, METAL, 0.005)  # 가운데 가로대
    return mb.build('bench', ['wood', 'metal'])


def lamp():
    mb = MeshB()
    METAL, GLOW = 0, 1
    # 받침과 기둥
    mb.lathe([(0.0, 0.0), (0.2, 0.0), (0.2, 0.03), (0.125, 0.045), (0.115, 0.42), (0.13, 0.44), (0.13, 0.5), (0.075, 0.54), (0.062, 1.6), (0.05, 3.86),
              (0.072, 3.88), (0.072, 3.93), (0.05, 3.95), (0.2, 3.97), (0.2, 4.0), (0.0, 4.0)], 16, METAL)
    # 불빛이 나오는 통
    mb.lathe([(0.0, 4.0), (0.135, 4.0), (0.15, 4.34), (0.0, 4.34)], 16, GLOW)
    # 갓과 꼭지
    mb.lathe([(0.0, 4.33), (0.37, 4.33), (0.38, 4.35), (0.2, 4.45), (0.06, 4.5), (0.04, 4.56), (0.055, 4.59), (0.0, 4.62)], 20, METAL)
    # 통을 감싼 살 네 개
    for i in range(4):
        a = i / 4 * math.tau + math.pi / 4
        x, y = math.cos(a) * 0.185, math.sin(a) * 0.185
        mb.box((x - 0.009, y - 0.009, 3.99), (x + 0.009, y + 0.009, 4.34), METAL, 0.0)
    # 받침의 볼트
    for i in range(4):
        a = i / 4 * math.tau + math.pi / 4
        x, y = math.cos(a) * 0.16, math.sin(a) * 0.16
        mb.box((x - 0.014, y - 0.014, 0.03), (x + 0.014, y + 0.014, 0.05), METAL, 0.003)
    return mb.build('lamp', ['metal', 'glow'])


def map_sign():
    """지구 지도 안내판. 원점은 바닥 가운데, 앞은 +z. 지도 그림(1.6 x 1.1 m, 가운데 높이 1.4 m)은 사이트가 z = 0.06 에 붙인다."""
    mb = MeshB()
    METAL, GLOW = 0, 1
    for x in (-0.865, 0.865):
        tbox(mb, x - 0.035, 0.0, -0.03, x + 0.035, 2.13, 0.03, METAL, 0.008)       # 기둥
        tbox(mb, x - 0.1, 0.0, -0.085, x + 0.1, 0.016, 0.085, METAL, 0.004)        # 바닥판
        for bx in (-0.07, 0.07):
            for bz in (-0.058, 0.058):
                tbox(mb, x + bx - 0.012, 0.016, bz - 0.012, x + bx + 0.012, 0.03, bz + 0.012, METAL, 0.003)  # 볼트
    tbox(mb, -0.83, 0.8, -0.028, 0.83, 2.0, 0.045, METAL, 0.006)                   # 지도 뒤의 판
    # 지도를 두르는 테 (지도보다 15 mm 앞으로 나온다)
    tbox(mb, -0.84, 1.95, 0.02, 0.84, 2.005, 0.075, METAL, 0.005)
    tbox(mb, -0.84, 0.795, 0.02, 0.84, 0.85, 0.075, METAL, 0.005)
    for x in (-1, 1):
        tbox(mb, x * 0.8, 0.85, 0.02, x * 0.84, 1.95, 0.075, METAL, 0.005)
    # 차양과 그 밑의 불빛 띠
    tbox(mb, -0.92, 2.03, -0.06, 0.92, 2.075, 0.2, METAL, 0.01, pivot=(2.05, 0.0), tilt=0.1)
    tbox(mb, -0.78, 2.006, 0.09, 0.78, 2.026, 0.15, GLOW, 0.003)
    tbox(mb, -0.83, 2.0, -0.02, 0.83, 2.035, 0.02, METAL, 0.004)                   # 차양 받침
    # 뒷면의 보강대와 아래 가로대
    for y in (1.1, 1.7):
        tbox(mb, -0.83, y - 0.02, -0.045, 0.83, y + 0.02, -0.028, METAL, 0.004)
    tbox(mb, -0.83, 0.5, -0.014, 0.83, 0.535, 0.014, METAL, 0.005)
    return mb.build('map_sign', ['metal', 'glow'])


def totem():
    """박물관 이름 기둥. 원점은 바닥 가운데, 앞은 +z. 이름과 문양은 사이트가 z = 0.15 에 붙인다 (이름 0.7~2.2 m, 문양 2.44~3.06 m)."""
    mb = MeshB()
    METAL, STONE, GLOW = 0, 1, 2
    tbox(mb, -0.66, 0.0, -0.2, 0.66, 0.15, 0.2, STONE, 0.018)                      # 돌 받침
    tbox(mb, -0.57, 0.15, -0.105, 0.57, 0.19, 0.105, METAL, 0.0)                   # 받침과 몸통 사이의 틈
    tbox(mb, -0.6, 0.19, -0.13, 0.6, 3.36, 0.13, METAL, 0.012)                     # 몸통
    for z in (1, -1):
        # 앞뒤 면을 두르는 테: 가운데가 12 mm 들어가 보인다.
        for x in (-1, 1):
            tbox(mb, x * 0.565, 0.19, z * 0.125, x * 0.6, 3.36, z * 0.143, METAL, 0.004)
        tbox(mb, -0.565, 3.3, z * 0.125, 0.565, 3.36, z * 0.143, METAL, 0.004)
        tbox(mb, -0.565, 0.19, z * 0.125, 0.565, 0.25, z * 0.143, METAL, 0.004)
    tbox(mb, -0.565, 2.28, 0.125, 0.565, 2.295, 0.139, METAL, 0.003)               # 문양과 이름을 가르는 줄
    tbox(mb, -0.565, 0.6, 0.125, 0.565, 0.612, 0.139, METAL, 0.003)                # 이름 아래의 줄
    # 뒷면: 점검문과 바람구멍 살
    tbox(mb, -0.22, 0.4, -0.139, 0.22, 1.05, -0.125, METAL, 0.004)
    tbox(mb, 0.16, 0.7, -0.146, 0.185, 0.76, -0.139, METAL, 0.003)
    for i in range(6):
        y = 2.5 + i * 0.07
        tbox(mb, -0.3, y, -0.14, 0.3, y + 0.03, -0.125, METAL, 0.003, pivot=(y, -0.13), tilt=-0.35)
    # 옆면의 불빛 틈과 꼭대기의 불빛 띠, 덮개
    for x in (-1, 1):
        tbox(mb, x * 0.596, 0.32, -0.018, x * 0.604, 3.24, 0.018, GLOW, 0.0)
    tbox(mb, -0.575, 3.36, -0.105, 0.575, 3.385, 0.105, GLOW, 0.0)
    tbox(mb, -0.61, 3.385, -0.14, 0.61, 3.425, 0.14, METAL, 0.01)
    return mb.build('totem', ['metal', 'stone', 'glow'])


render_atlas()

ROUND = dict(radius=0.2, limbs=5, spread=(22, 44), limb_len=2.5, depth=3, children=(0, 4, 3), **{'from': (0, 0.3, 0.3)},
             angle=((0, 0), (32, 58), (30, 62)), ratio=(1, 0.62, 0.6), taper=(0.3, 0.55, 0.7, 0.85), wobble=0.07, lift=0.035)
TALL = dict(radius=0.19, leader=6.4, depth=2, children=(22, 3), **{'from': (0.06, 0.25)}, angle=((24, 40), (25, 50)), ratio=(0.27, 0.55),
            taper=(0.85, 0.75, 0.85), wobble=0.03, lift=0.05)
for lite in (False, True):
    broadleaf('tree_round_a', 11, 0, 2.5, (0, 0, 4.45), (2.5, 2.5, 1.95), ROUND, 1, 420, 0.82, lite)
    broadleaf('tree_round_b', 12, 0, 2.7, (0.15, -0.1, 4.5), (2.35, 2.55, 2.0), dict(ROUND, limbs=4, spread=(26, 50)), 1, 430, 0.82, lite)
    broadleaf('tree_tall', 13, 1, 2.7, (0, 0, 6.0), (1.7, 1.7, 3.5), TALL, 1, 420, 0.78, lite, lobe_count=13, lobe_r=0.8)
    conifer('tree_pine', 14, lite=lite)
    garden_tree('tree_garden', 31, lite)
LITE = False
tuft()
shrub()
bench()
lamp()
map_sign()
totem()

bpy.ops.export_scene.gltf(
    filepath=os.path.join(OUT, 'kit.glb'),
    export_format='GLB',
    export_apply=True,
    export_yup=True,
    export_materials='EXPORT',
    export_cameras=False,
    export_lights=False,
    export_animations=False,
)
print('DONE', os.path.getsize(os.path.join(OUT, 'kit.glb')) // 1024, 'KB')
