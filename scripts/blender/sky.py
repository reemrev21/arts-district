# 거리의 하늘을 만든다: 하늘 돔에 입힐 그림(sRGB WebP)과 유리·금속·물에 비칠 환경(Radiance HDR).
# 외부 사진을 쓰지 않는다. Cycles 로 대기 산란 하늘(Sky Texture)과 볼륨 구름을 렌더하고, 별·먼 구름의 흐려짐·지평선 안개는 직접 계산해 얹는다.
#
#   blender -b -P scripts/blender/sky.py -- public/street            (M4 Pro 에서 15분쯤)
#   blender -b -P scripts/blender/sky.py -- <폴더> --scale 4 --only dark   (미리 보기: 1/4 크기, 한 가지만)
#   blender -b -P scripts/blender/sky.py -- <폴더> --only light --crop 0.58,0.78,0.41,0.77   (본 크기로 한 조각만: 왼쪽,오른쪽,아래,위 를 0~1 로)
#
# 결과 (theme = light | dark):
#   sky_<theme>_8k.webp 8192×2560, sky_<theme>_4k.webp 4096×1280: 하늘 돔. 고도 -22.5°(아래 줄) ~ 90°(위 줄)만 담는다.
#   sky_<theme>.hdr 512×256: 반사 환경. 온 방향(-90° ~ 90°)을 담는다.
# 그림의 방위: u = atan2(z, x) / 2π + 0.5 (three.js 의 등장방형 환경과 같다).
# 돔 그림의 고도 범위(LAT_MIN)는 src/world/sky.ts 의 DOME_LAT_MIN 과 같아야 한다.
import math
import os
import sys
import tempfile

import bpy
import numpy as np

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = ARGS[0] if ARGS and not ARGS[0].startswith('--') else 'public/street'
SCALE = int(ARGS[ARGS.index('--scale') + 1]) if '--scale' in ARGS else 1
ONLY = ARGS[ARGS.index('--only') + 1] if '--only' in ARGS else None
CROP = [float(v) for v in ARGS[ARGS.index('--crop') + 1].split(',')] if '--crop' in ARGS else None

W, H = 8192 // SCALE, 2560 // SCALE
LAT_MIN = -22.5  # 돔 그림의 아래 끝 (도). 그 아래는 땅과 안개에 가려진다.

# 해 방향 (three.js 좌표, y 가 위): src/world/district.ts 의 ENV.light.sunDir, ENV.dark.sunDir 와 같아야 한다 (그쪽을 바꾸면 여기도 바꾼다).
SUN = {'light': (-0.5, 0.78, 0.48), 'dark': (-0.82, 0.3, 0.42)}

THEME = {
    'light': dict(
        sun_elevation=None,  # 조명의 해 방향 그대로
        fog='#c6d6e4',  # district.ts 의 ENV.light.fog
        exposure=0.082,  # 렌더 밝기 → 화면 밝기
        contrast=1.0,
        haze_deg=3.2,  # 지평선 안개가 걷히는 고도
        aerial_km=38.0,  # 먼 구름이 하늘빛에 묻히는 거리
        cover=0.58, seed=3.0, density=17.0, samples=64,
        lift=0.32,  # 구름 그늘에 더하는 하늘빛 (땅과 둘레 구름에서 되비치는 빛)
        env_luma=0.57,  # 반사 환경의 하늘 평균 밝기 (거리의 조명 세기가 여기에 맞춰져 있다)
        stars=0,
    ),
    'dark': dict(
        sun_elevation=-1.1,  # 해는 막 넘어갔다. 방위만 조명의 해 방향을 따른다.
        fog='#2b3048',  # district.ts 의 ENV.dark.fog
        exposure=0.6,
        contrast=1.5,  # 노을은 그대로 두고 머리 위를 밤하늘로 가라앉힌다
        haze_deg=0.9,
        aerial_km=30.0,
        cover=0.44, seed=11.0, density=20.0, samples=96,
        lift=0.0,
        env_luma=0.152,
        stars=5200,
    ),
}

# 구름층 (단위 km)
CLOUD_BASE, CLOUD_THICK, CLOUD_HALF = 1.7, 1.5, 55.0


def lin(hex_color):
    """'#rrggbb' (sRGB) → 선형 RGB"""
    c = np.array([int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)


def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055).astype(np.float32)


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def shoulder(x, knee=0.72):
    """밝은 곳을 1 아래로 부드럽게 눌러, 구름의 흰 부분이 한 덩어리로 날아가지 않게 한다."""
    over = np.maximum(x - knee, 0) / (1 - knee)
    return np.where(x <= knee, x, knee + (1 - knee) * (1 - np.exp(-over)))


# ── 장면 ─────────────────────────────────────────────────────────────────────


def setup(theme):
    cfg = THEME[theme]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'METAL' if sys.platform == 'darwin' else 'OPTIX'
        prefs.get_devices()
        for device in prefs.devices:
            device.use = device.type != 'CPU'
        scene.cycles.device = 'GPU'
    except TypeError:
        scene.cycles.device = 'CPU'
    scene.render.engine = 'CYCLES'
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = W, H, 100
    scene.render.image_settings.file_format = 'OPEN_EXR'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.color_depth = '32'
    scene.view_settings.view_transform = 'Raw'
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.max_bounces = 24
    scene.cycles.volume_bounces = 20
    scene.cycles.transparent_max_bounces = 8
    scene.cycles.sample_clamp_indirect = 0
    if CROP:
        scene.render.use_border = True
        scene.render.border_min_x, scene.render.border_max_x, scene.render.border_min_y, scene.render.border_max_y = CROP

    # 카메라: 가운데가 three.js 의 +x, 오른쪽으로 갈수록 +z 쪽 (three (x, y, z) = Blender (x, -z, y))
    cam = bpy.data.cameras.new('pano')
    cam.type = 'PANO'
    cam.panorama_type = 'EQUIRECTANGULAR'
    cam.latitude_min, cam.latitude_max = math.radians(LAT_MIN), math.radians(90)
    cam.clip_end = 1000
    eye = bpy.data.objects.new('pano', cam)
    eye.rotation_euler = (math.pi / 2, 0, -math.pi / 2)
    scene.collection.objects.link(eye)
    scene.camera = eye

    # 하늘: 다중 산란 대기 모델. 해의 방위는 조명과 맞춘다.
    sx, sy, sz = SUN[theme]
    world = bpy.data.worlds.new('sky')
    scene.world = world
    world.use_nodes = True
    nodes, links = world.node_tree.nodes, world.node_tree.links
    sky = nodes.new('ShaderNodeTexSky')
    sky.sky_type = 'MULTIPLE_SCATTERING'
    elevation = cfg['sun_elevation']
    sky.sun_elevation = math.asin(sy / math.sqrt(sx * sx + sy * sy + sz * sz)) if elevation is None else math.radians(elevation)
    sky.sun_rotation = math.atan2(sx, -sz)
    sky.sun_disc = True
    sky.altitude = 60
    sky.aerosol_density = 1.0 if theme == 'light' else 2.0
    sky.ozone_density = 1.0 if theme == 'light' else 1.6
    links.new(sky.outputs[0], nodes['Background'].inputs['Color'])
    return scene


def cloud_layer(scene, cfg):
    """머리 위의 뭉게구름층: 프랙탈 잡음으로 자리와 높이를 정하고, 잔 잡음으로 가장자리를 깎는다."""
    bpy.ops.mesh.primitive_cube_add(size=2, location=(0, 0, CLOUD_BASE + CLOUD_THICK / 2), scale=(CLOUD_HALF, CLOUD_HALF, CLOUD_THICK / 2))
    box = bpy.context.object
    mat = bpy.data.materials.new('cloud')
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.clear()

    def node(kind, **props):
        n = nodes.new(kind)
        for key, value in props.items():
            setattr(n, key, value)
        return n

    def math_(op, a, b=None, c=None):
        n = node('ShaderNodeMath', operation=op)
        for socket, value in zip(n.inputs, (a, b, c)):
            if value is None:
                continue
            if isinstance(value, (int, float)):
                socket.default_value = value
            else:
                links.new(value, socket)
        return n.outputs[0]

    def remap(value, lo, hi, kind='SMOOTHSTEP'):
        n = node('ShaderNodeMapRange', interpolation_type=kind)
        for name, v in (('Value', value), ('From Min', lo), ('From Max', hi)):
            if isinstance(v, (int, float)):
                n.inputs[name].default_value = v
            else:
                links.new(v, n.inputs[name])
        return n.outputs['Result']

    def noise(scale, detail, rough, squash, offset):
        mapping = node('ShaderNodeMapping')
        mapping.inputs['Location'].default_value = (offset, offset * 0.7, offset * 0.3)
        mapping.inputs['Scale'].default_value = (1, 1, squash)
        links.new(position, mapping.inputs['Vector'])
        n = node('ShaderNodeTexNoise', noise_dimensions='3D')
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = rough
        links.new(mapping.outputs[0], n.inputs['Vector'])
        return n.outputs['Fac'] if 'Fac' in n.outputs else n.outputs[0]

    position = node('ShaderNodeNewGeometry').outputs['Position']
    split = node('ShaderNodeSeparateXYZ')
    links.new(position, split.inputs[0])
    height = remap(split.outputs['Z'], CLOUD_BASE, CLOUD_BASE + CLOUD_THICK, 'LINEAR')

    seed = cfg['seed']
    # 자리: 큰 무리(수십 km) × 구름 한 덩이(몇 km)
    field = math_('ADD', math_('MULTIPLY', noise(0.045, 2, 0.5, 0.0, seed), 0.45), math_('MULTIPLY', noise(0.22, 4, 0.52, 0.25, seed + 40), 0.55))
    edge = 0.5 + (0.5 - cfg['cover']) * 0.42
    cover = remap(field, edge, edge + 0.13)
    # 높이: 바닥은 평평하고, 속이 찬 곳일수록 높이 솟는다.
    top = math_('ADD', math_('MULTIPLY', math_('POWER', cover, 0.7), 0.85), 0.12)
    profile = math_('MULTIPLY', remap(height, 0.0, 0.07), math_('SUBTRACT', 1.0, remap(height, math_('MULTIPLY', top, 0.35), top)))
    shape = math_('MULTIPLY', cover, profile)
    # 가장자리: 위로 갈수록 더 깊이 깎여 꽃양배추처럼 부푼다.
    billow = noise(1.1, 2, 0.5, 1.0, seed + 80)
    wisps = noise(4.2, 5, 0.62, 1.0, seed + 120)
    fine = noise(15.0, 4, 0.6, 1.0, seed + 160)  # 수십 m 크기의 잔 결: 가까운 구름의 가장자리가 뭉개져 보이지 않게 한다
    erosion = math_('ADD', math_('ADD', math_('MULTIPLY', billow, 0.9), math_('MULTIPLY', wisps, 0.8)), math_('SUBTRACT', math_('MULTIPLY', fine, 0.7), 0.65))
    carved = math_('SUBTRACT', shape, math_('MULTIPLY', erosion, math_('ADD', 0.4, math_('MULTIPLY', height, 0.5))))
    density = math_('MULTIPLY', remap(carved, 0.0, 0.07, 'LINEAR'), cfg['density'])

    scatter = node('ShaderNodeVolumeScatter')
    scatter.inputs['Color'].default_value = (1, 1, 1, 1)
    scatter.inputs['Anisotropy'].default_value = 0.72
    links.new(density, scatter.inputs['Density'])
    links.new(scatter.outputs[0], node('ShaderNodeOutputMaterial').inputs['Volume'])
    box.data.materials.append(mat)
    return box


def render(scene, tag, samples, denoise):
    scene.cycles.samples = samples
    scene.cycles.use_denoising = denoise
    scene.render.filepath = os.path.join(TMP, tag + '.exr')
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(scene.render.filepath)
    flat = np.empty(W * H * 4, np.float32)
    image.pixels.foreach_get(flat)
    bpy.data.images.remove(image)
    return flat.reshape(H, W, 4)[::-1].copy()  # 위쪽 줄이 먼저 오게


# ── 직접 계산해 얹는 것 ──────────────────────────────────────────────────────


def star_field(count, elevation):
    """별: 밝은 별은 드물고 어두운 별이 많다. 꼭대기로 갈수록 그림이 옆으로 늘어나므로 별도 그만큼 옆으로 늘여 찍는다."""
    rng = np.random.default_rng(7)
    out = np.zeros((H, W, 3), np.float32)
    sin_el = rng.uniform(math.sin(math.radians(1.0)), 1, count)
    el = np.degrees(np.arcsin(sin_el))
    x = rng.uniform(0, W, count)
    y = (90 - el) / (90 - LAT_MIN) * H
    magnitude = 6.3 - rng.exponential(1.25, count)  # 6.3등급에서 밝은 쪽으로 드물어진다
    flux = 10 ** (-0.4 * (magnitude - 2.0))
    warmth = rng.normal(0, 1, count)
    tint = np.stack([1 + 0.22 * warmth, np.ones(count), 1 - 0.3 * warmth], -1).clip(0.55, 1.5)
    sigma = 0.62 * W / 8192 + 0.12
    for i in range(count):
        sx = sigma / max(math.cos(math.radians(el[i])), 0.05)
        rx, ry = int(math.ceil(sx * 3)) + 1, int(math.ceil(sigma * 3)) + 1
        cx, cy = int(x[i]), int(y[i])
        ys = np.arange(cy - ry, cy + ry + 1)
        ys = ys[(ys >= 0) & (ys < H)]
        xs = np.arange(cx - rx, cx + rx + 1)
        spot = np.exp(-0.5 * (((ys[:, None] + 0.5 - y[i]) / sigma) ** 2 + ((xs[None, :] + 0.5 - x[i]) / sx) ** 2))
        # 점 하나의 빛의 양이 크기와 상관없이 같도록 나눈다 (4K 로 줄여도 밝기가 같다).
        out[np.ix_(ys, xs % W)] += (spot / (2 * math.pi * sigma * sigma) * flux[i])[..., None] * tint[i]
    # 지평선 가까이는 두꺼운 대기에 묻힌다.
    return out * smooth(2.0, 28.0, elevation)[:, None, None]


def compose(theme, sky, cloud):
    """하늘 위에 구름을 얹는다. 먼 구름은 하늘빛에 묻히고, 지평선은 거리의 안개 색으로 이어진다."""
    cfg = THEME[theme]
    elevation = 90 - (np.arange(H, dtype=np.float32) + 0.5) / H * (90 - LAT_MIN)  # 줄마다의 고도 (도)
    rgb = sky[..., :3].copy()
    alpha = np.clip(cloud[..., 3:4], 0, 1)
    # 구름 바닥까지의 거리 → 그 사이 공기가 덧씌우는 하늘빛
    distance = CLOUD_BASE / np.sin(np.radians(np.maximum(elevation, 0.5)))
    veil = (1 - np.exp(-distance / cfg['aerial_km']))[:, None, None]
    ambient = sky[H // 4, :, :3].mean(0) * cfg['lift']
    lit = (cloud[..., :3] + alpha * ambient) * (1 - veil) + sky[..., :3] * alpha * veil
    rgb = (rgb * (1 - alpha) + lit) * cfg['exposure']
    if cfg['contrast'] != 1:
        # 밝기 0.5 를 축으로 어두운 쪽을 더 어둡게 (색은 그대로 두고 밝기만)
        luma = np.maximum(rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32), 1e-6)[..., None]
        rgb = rgb * np.where(luma < 0.5, (luma / 0.5) ** (cfg['contrast'] - 1), 1)
    if cfg['stars']:
        rgb += star_field(cfg['stars'], elevation) * STAR_GAIN * (1 - alpha)
    return rgb, elevation


STAR_GAIN = 0.06


def dome_picture(theme, linear, elevation):
    cfg = THEME[theme]
    fog = lin(cfg['fog'])
    rgb = shoulder(linear)
    # 지평선: 고도 0° 아래는 안개 색 그대로, 위로는 haze_deg 만큼에 걸쳐 걷힌다 (먼 건물이 안개 색으로 사라지는 것과 이어진다).
    haze = np.exp(-np.maximum(elevation, 0) / cfg['haze_deg'])[:, None, None]
    return rgb * (1 - haze) + fog * haze


def environment(theme, linear, elevation):
    """반사 환경: 돔과 같은 하늘을 512×256 으로 줄이고, 지평선 아래는 안개 색으로 채운다."""
    cfg = THEME[theme]
    w, h = 512, 256
    fog = lin(cfg['fog'])
    haze = np.exp(-np.maximum(elevation, 0) / cfg['haze_deg'])[:, None, None]
    # 해는 조명(DirectionalLight)이 따로 맡으므로, 반사에 박히는 해의 밝기는 눌러 둔다.
    src = np.minimum(linear, 12.0) * (1 - haze) + fog * haze
    rows = int(round(H * 90 / (90 - LAT_MIN)))  # 고도 0° 까지의 줄
    fy, fx = rows // (h // 2), W // w
    top = src[:fy * (h // 2), :fx * w].reshape(h // 2, fy, w, fx, 3).mean((1, 3))
    top *= cfg['env_luma'] / float((top @ np.array([0.2126, 0.7152, 0.0722], np.float32)).mean())
    return np.concatenate([top, np.broadcast_to(fog, (h // 2, w, 3))], 0).astype(np.float32)


def save(name, rgb, hdr, quality=90):
    h, w = rgb.shape[:2]
    if not hdr:
        # 8비트로 내리기 전에 아주 옅은 잡음을 섞어, 넓은 하늘에 색 띠가 생기지 않게 한다.
        rgb = srgb(rgb) + (np.random.default_rng(1).random((h, w, 1), np.float32) - 0.5) / 255
    rgba = np.concatenate([rgb, np.ones((h, w, 1), np.float32)], -1)[::-1]  # Blender 는 아래 줄부터
    image = bpy.data.images.new(name, w, h, alpha=False, float_buffer=hdr)
    image.pixels.foreach_set(np.ascontiguousarray(rgba, np.float32).ravel())
    path = os.path.abspath(os.path.join(OUT, name + ('.hdr' if hdr else '.webp')))
    image.file_format = 'HDR' if hdr else 'WEBP'
    image.filepath_raw = path
    if hdr:
        image.save()
    else:
        image.save(quality=quality)
    bpy.data.images.remove(image)
    print('SKY', name, f'{w}x{h}', os.path.getsize(path) // 1024, 'KB', 'mean', np.round(rgb.reshape(-1, 3).mean(0), 3))


def half(rgb):
    h, w = rgb.shape[:2]
    return rgb.reshape(h // 2, 2, w // 2, 2, 3).mean((1, 3))


def check_sun(sky):
    """낮 하늘의 해가 조명의 해 방향에 그려졌는지 확인한다 (카메라·하늘 노드의 방위 규칙이 바뀌면 여기서 멈춘다)."""
    sx, sy, sz = SUN['light']
    y, x = np.unravel_index(np.argmax(sky[..., :3].sum(-1)), (H, W))
    u = math.atan2(sz, sx) / math.tau + 0.5
    el = math.degrees(math.asin(sy / math.sqrt(sx * sx + sy * sy + sz * sz)))
    du = abs((x + 0.5) / W - u)
    off = (min(du, 1 - du) * 360, abs(90 - (y + 0.5) / H * (90 - LAT_MIN) - el))
    assert off[0] < 1.5 and off[1] < 1.5, f'해가 조명 방향과 다른 곳에 그려졌습니다: {off}'


os.makedirs(OUT, exist_ok=True)
TMP = tempfile.mkdtemp(prefix='museum-sky-')
for theme in ('light', 'dark'):
    if ONLY and theme != ONLY:
        continue
    cfg = THEME[theme]
    scene = setup(theme)
    sky = render(scene, f'{theme}-sky', 24, False)
    if theme == 'light' and not CROP:
        check_sun(sky)
    cloud_layer(scene, cfg)
    scene.render.film_transparent = True
    cloud = render(scene, f'{theme}-cloud', max(cfg['samples'] // (2 if SCALE > 1 else 1), 16), True)
    linear, elevation = compose(theme, sky, cloud)
    picture = dome_picture(theme, linear, elevation)
    if CROP:
        x0, x1, y0, y1 = int(CROP[0] * W), int(CROP[1] * W), int((1 - CROP[3]) * H), int((1 - CROP[2]) * H)
        save(f'sky_{theme}_crop', picture[y0:y1, x0:x1], False)
        continue
    if SCALE == 1:
        save(f'sky_{theme}_8k', picture, False)
        save(f'sky_{theme}_4k', half(picture), False)
    else:
        save(f'sky_{theme}_preview', picture, False)
    save(f'sky_{theme}', environment(theme, linear, elevation), True)
print('DONE')
