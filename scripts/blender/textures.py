# 거리와 실내가 쓰는 이어 붙는 재질 텍스처(색·노멀·AO/거칠기)를 만든다.
# 외부 이미지를 쓰지 않고 높이 지도를 직접 계산해 거기서 노멀과 AO 를 뽑는다.
#
#   blender -b -P scripts/blender/textures.py -- public/street/tex
#
# 결과: <이름>_c.webp (색, sRGB), <이름>_n.webp (노멀), <이름>_orm.webp (R=AO, G=거칠기, B=금속)
import os
import sys

import bpy
import numpy as np

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'public/street/tex'
ONLY = sys.argv[sys.argv.index('--') + 2:] if '--' in sys.argv else []
N = 1024


# ── 도구 ─────────────────────────────────────────────────────────────────────
def grid(n=N):
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    return x + 0.5, y + 0.5


def norm01(a, lo=1.0, hi=99.0):
    p0, p1 = np.percentile(a, [lo, hi])
    return np.clip((a - p0) / (p1 - p0 + 1e-9), 0, 1).astype(np.float32)


def fbm(seed, beta=2.0, n=N, lo=1, hi=None, stretch=(1.0, 1.0)):
    """이어 붙는 프랙탈 잡음 (0..1). stretch=(sx, sy) 로 한쪽으로 길게 늘인다."""
    white = np.random.default_rng(seed).standard_normal((n, n))
    f = np.fft.fft2(white)
    fr = np.fft.fftfreq(n) * n
    k = np.sqrt((fr[None, :] * stretch[0]) ** 2 + (fr[:, None] * stretch[1]) ** 2)
    k[0, 0] = 1
    amp = k ** (-beta / 2)
    amp[k < lo] = 0
    if hi:
        amp[k > hi] = 0
    amp[0, 0] = 0
    return norm01(np.real(np.fft.ifft2(f * amp)))


def blur(a, sigma):
    n = a.shape[0]
    fr = np.fft.fftfreq(n)
    g = np.exp(-2 * (np.pi * sigma) ** 2 * (fr[None, :] ** 2 + fr[:, None] ** 2))
    return np.real(np.fft.ifft2(np.fft.fft2(a) * g)).astype(np.float32)


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def bricks(rows, cols, shifts, n=N):
    """줄마다 shifts[row] 칸만큼 밀린 벽돌 배치. (벽돌 번호, 가장자리까지 px, 벽돌 안 좌표) 를 돌려준다."""
    x, y = grid(n)
    bh, bw = n / rows, n / cols
    row = np.floor(y / bh).astype(int)
    xs = x + np.asarray(shifts)[row] * bw
    col = np.floor(xs / bw).astype(int) % cols
    lx = xs / bw - np.floor(xs / bw)
    ly = y / bh - row
    dist = np.minimum(np.minimum(lx, 1 - lx) * bw, np.minimum(ly, 1 - ly) * bh)
    return row * cols + col, dist, lx, ly


def per(bid, seed, lo=0.0, hi=1.0):
    table = np.random.default_rng(seed).random(int(bid.max()) + 1) * (hi - lo) + lo
    return table[bid].astype(np.float32)


def normal_map(height_m, tile_m, strength=1.0):
    px = tile_m / height_m.shape[0]
    dx = (np.roll(height_m, -1, 1) - np.roll(height_m, 1, 1)) / (2 * px) * strength
    dy = (np.roll(height_m, -1, 0) - np.roll(height_m, 1, 0)) / (2 * px) * strength
    inv = 1 / np.sqrt(dx * dx + dy * dy + 1)
    return np.stack([-dx * inv * 0.5 + 0.5, -dy * inv * 0.5 + 0.5, inv * 0.5 + 0.5], -1)


def cavity_ao(height_m, depth_m, sigmas=(2, 6, 16)):
    """둘레보다 낮은 곳을 어둡게 (틈, 줄눈)."""
    ao = np.ones_like(height_m)
    for s in sigmas:
        ao -= np.clip(blur(height_m, s) - height_m, 0, None) / depth_m / len(sigmas)
    return np.clip(ao, 0.25, 1)


def tint(lum, warm):
    """밝기(lum)에 따뜻함(warm: -1 차갑게 … 1 따뜻하게)을 살짝 입힌다."""
    w = np.asarray(warm, dtype=np.float32)[..., None] if np.ndim(warm) else warm
    return np.clip(lum[..., None] * (1 + w * np.array([0.02, 0.0, -0.028], dtype=np.float32)), 0, 1)


def save(name, rgb):
    rgb = np.clip(rgb, 0, 1).astype(np.float32)
    n = rgb.shape[0]
    rgba = np.concatenate([rgb, np.ones((n, n, 1), np.float32)], -1)
    image = bpy.data.images.new(name, n, n, alpha=False)
    image.pixels.foreach_set(rgba.ravel())
    image.file_format = 'WEBP'
    image.filepath_raw = os.path.abspath(os.path.join(OUT, f'{name}.webp'))
    image.save(quality=90)
    bpy.data.images.remove(image)


def emit(name, color, height_m, tile_m, rough, ao=None, metal=0.0, strength=1.0, n_out=None):
    os.makedirs(OUT, exist_ok=True)
    save(f'{name}_c', color)
    save(f'{name}_n', normal_map(height_m, tile_m, strength))
    ones = np.ones_like(height_m)
    save(f'{name}_orm', np.stack([ones if ao is None else ao, np.clip(rough, 0, 1), ones * metal], -1))
    print('TEX', name, 'mean', np.round(color.reshape(-1, 3).mean(0), 3))


def wander_lines(seed, count, steps, n=N, width=1.2):
    """갈라진 금: 이어 붙는 무작위 걸음을 흐리게 그린다 (0..1)."""
    r = np.random.default_rng(seed)
    out = np.zeros((n, n), np.float32)
    for _ in range(count):
        p = r.random(2) * n
        a = r.random() * np.pi * 2
        for _ in range(steps):
            a += r.normal(0, 0.11)
            p = p + np.array([np.cos(a), np.sin(a)])
            out[int(p[1]) % n, int(p[0]) % n] = 1
    return np.clip(blur(out, width) * width * 3.2, 0, 1)


# ── 재질 ─────────────────────────────────────────────────────────────────────
def pavers():
    tile = 2.4
    rows, cols = 12, 6
    bid, dist, lx, ly = bricks(rows, cols, [0.5 * (r % 2) for r in range(rows)])
    face = smooth(1.3, 4.6, dist)  # 줄눈에서 벽돌 윗면으로 올라오는 모따기
    grain = fbm(1, 1.2, lo=24)
    h = face * 0.007 + face * (per(bid, 2, -0.0016, 0.0016) + (lx - 0.5) * per(bid, 3, -0.002, 0.002) + (ly - 0.5) * per(bid, 4, -0.002, 0.002))
    h += (grain - 0.5) * 0.0011 * face + (fbm(5, 0.6, lo=60) - 0.5) * 0.0012 * (1 - face)
    chips = smooth(0.74, 0.8, fbm(6, 1.6, lo=10)) * (1 - smooth(2, 14, dist))  # 모서리 이 빠짐
    h -= chips * 0.003
    lum = 0.84 + per(bid, 7, -0.1, 0.07) + (fbm(8, 2.4) - 0.5) * 0.09 + (grain - 0.5) * 0.07
    lum -= (1 - smooth(1.5, 12, dist)) * 0.07  # 가장자리에 낀 때
    lum = lum * face + (0.5 + (fbm(9, 0.8, lo=40) - 0.5) * 0.12) * (1 - face)
    lum -= chips * 0.08
    color = tint(lum, per(bid, 10, -1, 1) * face)
    rough = 0.9 + (grain - 0.5) * 0.1 + (1 - face) * 0.1 - (fbm(11, 2.2) - 0.5) * 0.08
    emit('pavers', color, h, tile, rough, cavity_ao(h, 0.006, (1.5, 4, 9)))


def stone():
    tile = 3.2
    rows, cols = 8, 4
    bid, dist, lx, ly = bricks(rows, cols, [0.5 * (r % 2) for r in range(rows)])
    face = smooth(0.7, 2.6, dist)
    veins = fbm(21, 2.6)
    cloud = fbm(22, 1.8, lo=6)
    pits = smooth(0.8, 0.9, fbm(23, 0.9, lo=50)) * smooth(0.45, 0.7, cloud)
    h = face * 0.004 + face * per(bid, 24, -0.0007, 0.0007) + (cloud - 0.5) * 0.0005 - pits * 0.0012 * face
    # 판마다 무늬 자리를 달리해 같은 무늬가 이어져 보이지 않게 한다.
    x, y = grid()
    ox = per(bid, 25, 0, N).astype(int)
    oy = per(bid, 26, 0, N).astype(int)
    v2 = veins[(y.astype(int) + oy) % N, (x.astype(int) + ox) % N]
    band = np.abs(v2 - 0.5) * 2
    lum = 0.875 + per(bid, 27, -0.045, 0.035) + (v2 - 0.5) * 0.07 - (1 - smooth(0.0, 0.07, band)) * 0.035 + (cloud - 0.5) * 0.04
    lum -= pits * 0.1
    lum = lum * face + 0.52 * (1 - face)
    lum -= (1 - smooth(1, 9, dist)) * 0.035
    color = tint(lum, per(bid, 28, -0.6, 0.9) * face + (v2 - 0.5) * 0.8)
    rough = 0.86 + (cloud - 0.5) * 0.16 + pits * 0.1 + (1 - face) * 0.14
    emit('stone', color, h, tile, rough, cavity_ao(h, 0.004, (1.2, 3, 7)))


def ashlar():
    """큰 마름돌 (0.6 m × 1.2 m). 줄눈을 V 자로 깊게 파고 판마다 빛깔 차이는 작게 둔다."""
    tile = 4.8
    rows, cols = 8, 4
    bid, dist, lx, ly = bricks(rows, cols, [0.5 * (r % 2) for r in range(rows)])
    face = smooth(0.5, 5.5, dist)
    veins = fbm(61, 3.0)
    cloud = fbm(62, 2.0, lo=5)
    fine = fbm(63, 0.8, lo=40)
    x, y = grid()
    ox = per(bid, 64, 0, N).astype(int)
    oy = per(bid, 65, 0, N).astype(int)
    v2 = veins[(y.astype(int) + oy) % N, (x.astype(int) + ox) % N]
    h = face * 0.012 + (cloud - 0.5) * 0.0008 + (fine - 0.5) * 0.0006
    lum = 0.88 + per(bid, 66, -0.022, 0.018) + (v2 - 0.5) * 0.05 + (cloud - 0.5) * 0.04 + (fine - 0.5) * 0.02
    lum = lum * (0.86 + 0.14 * face) - (1 - smooth(0.3, 1.6, dist)) * 0.08
    # 줄눈 아래로 흐른 물때
    lum -= smooth(0.75, 1.0, ly) * 0.02 * face
    color = tint(lum, per(bid, 67, -0.3, 0.45) * face + (v2 - 0.5) * 0.5)
    rough = 0.88 + (cloud - 0.5) * 0.12 + (1 - face) * 0.1
    emit('ashlar', color, h, tile, rough, cavity_ao(h, 0.012, (2, 5, 10)))


def concrete():
    tile = 4.8
    x, y = grid()
    stains = fbm(31, 2.6)
    mottle = fbm(32, 1.6, lo=5)
    fine = fbm(33, 0.7, lo=40)
    half = N / 2
    gx = np.minimum(np.abs((x % half) - 0), half - (x % half))
    gy = np.minimum(np.abs((y % half) - 0), half - (y % half))
    groove = 1 - smooth(0.6, 2.2, np.minimum(gx, gy))
    holes = np.zeros((N, N), np.float32)
    for cx in (0.125, 0.375, 0.625, 0.875):
        for cy in (0.125, 0.375, 0.625, 0.875):
            d = np.hypot(x - cx * N, y - cy * N)
            holes = np.maximum(holes, 1 - smooth(1.6, 4.4, d))
    pores = smooth(0.86, 0.93, fbm(34, 0.5, lo=70)) * smooth(0.35, 0.65, mottle)
    h = (mottle - 0.5) * 0.0012 + (fine - 0.5) * 0.0005 - groove * 0.003 - holes * 0.006 - pores * 0.0016
    # 판 경계와 폼타이 둘레에 번진 물때
    seep = blur(np.maximum(groove, holes), 5) * 2.2
    lum = 0.845 + (stains - 0.5) * 0.11 + (mottle - 0.5) * 0.07 + (fine - 0.5) * 0.045 - groove * 0.16 - holes * 0.3 - pores * 0.16 - np.clip(seep, 0, 1) * 0.05
    color = tint(lum, (stains - 0.5) * 1.2 + 0.1)
    rough = 0.9 + (mottle - 0.5) * 0.14 - (stains - 0.5) * 0.1 + pores * 0.1
    emit('concrete', color, h, tile, rough, cavity_ao(h, 0.004, (1.5, 4, 10)))


def panel():
    """프리캐스트 콘크리트 패널 (2.4 m × 1.6 m). 줄눈을 곧게 맞춰 쌓고, 패널마다 폼타이 자국 넷."""
    tile = 4.8
    pid, lx, ly, cw, ch = cells(2, 3)
    dist = np.minimum(np.minimum(lx, 1 - lx) * cw, np.minimum(ly, 1 - ly) * ch)
    face = smooth(0.8, 3.2, dist)
    stains = fbm(81, 2.6)
    mottle = fbm(82, 1.6, lo=5)
    fine = fbm(83, 0.7, lo=40)
    holes = np.zeros((N, N), np.float32)
    for cx in (0.2, 0.8):
        for cy in (0.22, 0.78):
            holes = np.maximum(holes, 1 - smooth(1.4, 3.6, np.hypot((lx - cx) * cw, (ly - cy) * ch)))
    # 가로 줄눈 아래로 흘러내린 물때
    streak = smooth(0.3, 0.0, ly) * (fbm(84, 1.6, stretch=(10, 0.3)) - 0.3).clip(0) * 0.16
    h = face * 0.012 + (mottle - 0.5) * 0.0012 + (fine - 0.5) * 0.0005 - holes * 0.005
    lum = 0.86 + per(pid, 85, -0.035, 0.03) + (stains - 0.5) * 0.08 + (mottle - 0.5) * 0.05 + (fine - 0.5) * 0.035
    lum = lum - (1 - face) * 0.2 - holes * 0.25 - streak
    color = tint(lum, (stains - 0.5) * 1.0 + per(pid, 86, -0.2, 0.3))
    rough = 0.86 + (mottle - 0.5) * 0.14 + (1 - face) * 0.1
    emit('panel', color, h, tile, rough, cavity_ao(h, 0.012, (2, 5, 10)))


def plaster():
    """미장 벽. 흙손 자국과 얼룩이 아주 옅다."""
    tile = 4.0
    cloud = fbm(91, 2.4)
    sweep = fbm(92, 1.8, lo=3, stretch=(3.0, 0.6))
    fine = fbm(93, 0.6, lo=50)
    h = (sweep - 0.5) * 0.0011 + (fine - 0.5) * 0.00035
    lum = 0.9 + (cloud - 0.5) * 0.05 + (sweep - 0.5) * 0.03 + (fine - 0.5) * 0.018
    rough = 0.93 + (sweep - 0.5) * 0.08
    emit('plaster', tint(lum, (cloud - 0.5) * 0.5), h, tile, rough, cavity_ao(h, 0.0011, (2, 6)))


def roof():
    """기와. u 방향으로 수키와(둥근 등)와 암키와(골)가 번갈아 놓이고, v 방향(지붕 경사)으로 0.4 m 씩 겹친다."""
    tile = 1.6
    cid, lx, ly, cw, ch = cells(5, 4)
    d = np.abs(lx - 0.5)
    ridge = np.sqrt(np.clip(1 - (d / 0.23) ** 2, 0, 1))          # 수키와
    on_ridge = smooth(0.25, 0.21, d)
    valley = (1 - np.cos((np.clip(d, 0.23, 0.5) - 0.23) / 0.27 * np.pi)) * 0.5   # 암키와: 골 가운데(칸 경계)가 가장 낮다
    step = ly                                                      # 아래 장 위에 겹쳐 올라온 턱
    lap = 1 - smooth(0.0, 0.07, ly)
    h = ridge * 0.055 - valley * 0.03 * (1 - on_ridge) + step * 0.014 - lap * 0.008
    cloud = fbm(101, 2.2)
    fine = fbm(102, 0.7, lo=40)
    wear = fbm(103, 1.4, lo=6)
    lum = 0.66 + per(cid, 104, -0.07, 0.07) + (cloud - 0.5) * 0.1 + (fine - 0.5) * 0.06
    lum += on_ridge * ridge * 0.1 + smooth(0.55, 0.8, wear) * on_ridge * 0.08        # 등은 닳아 밝다
    lum -= (1 - on_ridge) * valley * 0.2 + lap * 0.22                                 # 골과 겹친 자리는 어둡다
    color = tint(lum, (cloud - 0.5) * 0.4 - 0.35)
    rough = 0.78 + (wear - 0.5) * 0.2 + (1 - on_ridge) * 0.1
    emit('roof', color, h, tile, rough, cavity_ao(h, 0.04, (2, 5, 12)), strength=1.0)


def asphalt():
    tile = 6.0
    agg = blur(np.random.default_rng(41).standard_normal((N, N)).astype(np.float32), 0.85)
    agg = norm01(agg)
    stones = smooth(0.7, 0.86, agg)
    patches = fbm(42, 2.4)
    wear = fbm(43, 2.0, stretch=(6.0, 1.0))  # 차가 다니는 방향(u)으로 길게 닳은 자국
    # 덧씌운 자리: 가장자리가 흐릿한 넓은 얼룩 (갈라진 금은 낙서처럼 보여 넣지 않는다)
    patch = smooth(0.56, 0.6, fbm(44, 3.2, hi=5))
    h = (agg - 0.5) * 0.004 + (patches - 0.5) * 0.002 + patch * 0.0012
    lum = 0.575 + (agg - 0.5) * 0.16 + stones * 0.1 + (patches - 0.5) * 0.1 + (wear - 0.5) * 0.07 - patch * 0.045
    color = tint(lum, (patches - 0.5) * 0.8 - 0.1)
    rough = 0.94 - stones * 0.12 - (wear - 0.5) * 0.12 + patch * 0.03
    emit('asphalt', color, h, tile, rough, cavity_ao(h, 0.005, (1.2, 3, 6)))


def grass():
    tile = 5.0
    r = np.random.default_rng(51)
    count, steps = 90000, 11
    px = r.random(count) * N
    py = r.random(count) * N
    ang = r.normal(np.pi / 2, 0.75, count)
    tone = r.normal(0, 1, count).astype(np.float32)
    layer = np.zeros((N, N), np.float32)
    weight = np.zeros((N, N), np.float32)
    tip = np.zeros((N, N), np.float32)
    for s in range(steps):
        xi = (px + np.cos(ang) * s).astype(int) % N
        yi = (py + np.sin(ang) * s).astype(int) % N
        np.add.at(layer, (yi, xi), tone)
        np.add.at(weight, (yi, xi), 1)
        np.add.at(tip, (yi, xi), s / steps)
    blades = norm01(layer / np.maximum(weight, 1))
    height = norm01(blur(tip / np.maximum(weight, 1), 0.7))
    clumps = fbm(52, 2.2)
    dry = smooth(0.66, 0.95, fbm(53, 2.6)) * 0.45
    h = height * 0.02 + (clumps - 0.5) * 0.03
    lum = 0.66 + (blades - 0.5) * 0.3 + (height - 0.5) * 0.16 + (clumps - 0.5) * 0.16
    rgb = lum[..., None] * (np.array([0.93, 1.0, 0.86]) + dry[..., None] * np.array([0.2, 0.03, -0.14]) + (clumps[..., None] - 0.5) * np.array([-0.12, 0.0, 0.05]))
    rough = 0.96 - (blades - 0.5) * 0.12
    emit('grass', rgb, h, tile, rough, cavity_ao(h, 0.03, (1.2, 3, 8)), strength=0.5)


def wood():
    tile = 3.0
    rows, cols = 16, 2
    r = np.random.default_rng(61)
    bid, dist, lx, ly = bricks(rows, cols, r.random(rows))
    x, y = grid()
    base = fbm(62, 2.0, stretch=(14.0, 1.0))  # 결을 따라(u) 길게 이어지는 무늬
    ox = per(bid, 63, 0, N).astype(int)
    oy = per(bid, 64, 0, N).astype(int)
    g = base[(y.astype(int) + oy) % N, (x.astype(int) + ox) % N]
    rings = 0.5 + 0.5 * np.sin(g * (26 + per(bid, 65, 0, 22)) * np.pi)
    pore = fbm(66, 0.8, lo=30, stretch=(9.0, 1.0))
    face = smooth(0.5, 2.2, dist)
    h = face * 0.0016 + face * per(bid, 67, -0.0004, 0.0004) + (rings - 0.5) * 0.00025 * face - smooth(0.7, 0.9, pore) * 0.0002
    lum = 0.86 + per(bid, 68, -0.09, 0.06) - rings * 0.085 + (g - 0.5) * 0.08 - smooth(0.72, 0.92, pore) * 0.05
    lum = lum * face + 0.42 * (1 - face)
    color = tint(lum, per(bid, 69, -0.5, 1.0) * face + (rings - 0.5) * 0.5)
    rough = 0.82 + (rings - 0.5) * 0.12 + (1 - face) * 0.15 + per(bid, 70, -0.05, 0.05)
    emit('wood', color, h, tile, rough, cavity_ao(h, 0.0016, (1.2, 3)))


def bark():
    """나무줄기 껍질. 색이 이미 들어 있다 (재질 색으로 물들이지 않는다). 한 장이 둘레 1 m × 높이 1 m."""
    global N
    keep, N = N, 512
    furrow = fbm(71, 1.9, n=N, lo=5, stretch=(0.16, 1.0))  # 세로(v)로 길게 갈라진 골
    ridge = 1 - np.abs(furrow - 0.5) * 2
    plates = smooth(0.25, 0.8, ridge)
    fine = fbm(72, 1.0, n=N, lo=20)
    lichen = smooth(0.7, 0.92, fbm(73, 2.4, n=N))
    h = plates * 0.012 + (fine - 0.5) * 0.003
    lum = 0.2 + plates * 0.2 + (fine - 0.5) * 0.09
    rgb = lum[..., None] * np.array([1.0, 0.88, 0.74]) + lichen[..., None] * plates[..., None] * np.array([0.03, 0.07, 0.02])
    emit('bark', rgb, h, 1.0, 0.92 + (fine - 0.5) * 0.1, cavity_ao(h, 0.012, (1.5, 4)))
    N = keep


# ── 둘레 건물의 외벽 ─────────────────────────────────────────────────────────
# 한 장이 24 m × 24 m (3 m 층 8개). 배열의 0번 줄이 땅 쪽이다.
# 창은 벽면에서 0.25 m 들어가 있고, 유리는 매끈한 반금속이라 하늘이 비친다.
# <이름>_e 는 해질녘에 켜지는 창 (전체의 38%, 창마다 밝기와 색온도가 다르다).
TOWER_TILE = 24.0


def cells(cols, rows):
    """벽을 cols × rows 칸으로 나눈다. (칸 번호, 칸 안 좌표 lx·ly, 칸 크기 px)"""
    x, y = grid()
    cw, ch = N / cols, N / rows
    col, row = np.floor(x / cw).astype(int), np.floor(y / ch).astype(int)
    return row * cols + col, x / cw - col, y / ch - row, cw, ch


def inside(lx, ly, cw, ch, x0, x1, y0, y1):
    """칸 안의 사각형 (x0..x1, y0..y1) 안쪽으로 들어온 거리 (px, 밖이면 음수)"""
    return np.minimum(np.minimum(lx - x0, x1 - lx) * cw, np.minimum(ly - y0, y1 - ly) * ch)


def half(a):
    """절반 크기로 줄인다 (2×2 평균)."""
    return (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4


def tower(name, wall, wall_h, wall_rough, glass, cid, ly_glass, frame=None, spandrel=None, seed=0):
    """벽(색·높이·거칠기)에 유리(glass: 0..1 마스크)를 뚫어 한 벌을 낸다. cid 는 창 번호, ly_glass 는 창 안의 높이(0 아래 … 1 위)."""
    r = np.random.default_rng(900 + seed)
    count = int(cid.max()) + 1
    tone = (r.random(count) * 0.35 + 0.8)[cid].astype(np.float32)
    # 블라인드: 창의 셋에 하나는 위에서부터 얼마쯤 내려와 있다.
    drop = np.where(r.random(count) < 0.34, r.random(count) * 0.7 + 0.15, 0.0)[cid].astype(np.float32)
    blind = (ly_glass > 1 - drop).astype(np.float32)
    pane = np.array([0.24, 0.3, 0.38], np.float32) * (tone * (0.85 + ly_glass * 0.3))[..., None]
    pane = pane * (1 - blind[..., None]) + np.array([0.6, 0.6, 0.58], np.float32) * (tone * blind)[..., None]
    g = glass[..., None]
    color = wall * (1 - g) + pane * g
    h = wall_h * (1 - glass) - glass * 0.25
    rough = wall_rough * (1 - glass) + (0.1 + blind * 0.5) * glass
    metal = glass * (1 - blind) * 0.5
    if spandrel is not None:  # 층 사이를 가리는 불투명 유리 띠
        sp = spandrel[..., None]
        color = color * (1 - sp) + np.array([0.36, 0.4, 0.45], np.float32) * sp
        rough = rough * (1 - spandrel) + 0.3 * spandrel
        metal = metal * (1 - spandrel) + 0.35 * spandrel
        h = h * (1 - spandrel) - 0.03 * spandrel
    if frame is not None:  # 창틀·멀리언
        f = frame[..., None]
        color = color * (1 - f) + np.array([0.2, 0.21, 0.22], np.float32) * f
        h = h * (1 - frame) + (h + 0.06) * frame
        rough = rough * (1 - frame) + 0.45 * frame
        metal = metal * (1 - frame) + 0.6 * frame
    h = blur(h, 0.8)
    ao = np.maximum(cavity_ao(h, 0.25, (3, 8, 18)), 0.5)
    os.makedirs(OUT, exist_ok=True)
    save(f'{name}_c', color)
    save(f'{name}_n', normal_map(h, TOWER_TILE, 0.6))
    save(f'{name}_orm', np.stack([ao, np.clip(rough, 0, 1), np.clip(metal, 0, 1)], -1))
    # 켜진 창
    lit = r.random(count) < 0.38
    level = np.where(lit, r.random(count) * 0.45 + 0.55, 0.0)
    cool = r.random(count) < 0.12
    lamp = np.where(cool[:, None], np.array([0.86, 0.93, 1.0]), np.stack([np.ones(count), r.random(count) * 0.12 + 0.76, r.random(count) * 0.25 + 0.48], -1))
    glow = (glass * level[cid] * (0.7 + 0.3 * (1 - ly_glass)) * (1 - blind * 0.35))[..., None] * lamp[cid]
    if frame is not None:
        glow = glow * (1 - frame[..., None])
    save(f'{name}_e', half(glow.astype(np.float32)))
    print('TEX', name, 'mean', np.round(color.reshape(-1, 3).mean(0), 3))


def tower_stone():
    cid, lx, ly, cw, ch = cells(8, 8)
    win = (0.27, 0.73, 0.22, 0.85)
    d = inside(lx, ly, cw, ch, *win)
    glass = smooth(0, 1.5, d)
    surround = smooth(-7, -5.5, d) * (1 - smooth(-1, 0.5, d))
    sill = smooth(0, 1.5, inside(lx, ly, cw, ch, 0.2, 0.8, 0.165, 0.22))
    bid, dist, _, _ = bricks(16, 8, [0.5 * (r % 2) for r in range(16)])
    joint = 1 - smooth(0.6, 2.2, dist)
    x, y = grid()
    course = smooth(0, 1.5, np.minimum(y % (N / 2), 10 - y % (N / 2)))  # 네 층마다 도는 돌림띠
    cloud = fbm(701, 2.2)
    lum = 0.84 + per(bid, 702, -0.03, 0.03) + (cloud - 0.5) * 0.07 - joint * 0.1 + surround * 0.05 + sill * 0.06 + course * 0.05
    # 창턱 아래로 흘러내린 물때
    streak = smooth(0.25, 0.0, np.abs(lx - 0.5) - 0.2) * smooth(0.165, 0.0, ly) * (0.5 + fbm(703, 1.5, stretch=(6, 0.4)) * 0.5)
    lum -= streak * 0.06
    h = -joint * 0.006 + surround * 0.05 + sill * 0.09 + course * 0.05
    ly_g = np.clip((ly - win[2]) / (win[3] - win[2]), 0, 1)
    frame = glass * (1 - smooth(2.5, 3.5, d)) + glass * (1 - smooth(0.8, 1.6, np.abs(lx - 0.5) * cw))
    tower('tower_stone', tint(lum, (cloud - 0.5) * 0.8), h, 0.88 + (cloud - 0.5) * 0.1, glass, cid, ly_g, np.clip(frame, 0, 1), seed=0)


def tower_brick():
    cid, lx, ly, cw, ch = cells(8, 8)
    win = (0.3, 0.7, 0.2, 0.8)
    d = inside(lx, ly, cw, ch, *win)
    glass = smooth(0, 1.5, d)
    lintel = smooth(0, 1.5, inside(lx, ly, cw, ch, 0.25, 0.75, 0.8, 0.875))
    sill = smooth(0, 1.5, inside(lx, ly, cw, ch, 0.26, 0.74, 0.15, 0.2))
    trim = np.clip(lintel + sill, 0, 1)
    bid, dist, _, _ = bricks(96, 32, [0.5 * (r % 2) for r in range(96)])
    face = smooth(0.5, 1.8, dist)
    cloud = fbm(711, 2.4)
    lum = (0.6 + per(bid, 712, -0.13, 0.1) + (cloud - 0.5) * 0.1) * face + 0.74 * (1 - face)
    brick = lum[..., None] * np.array([1.0, 0.8, 0.7], np.float32) * (1 + (per(bid, 713, -1, 1) * face)[..., None] * np.array([0.03, 0.0, -0.04], np.float32))
    wall = brick * (1 - trim[..., None]) + (0.8 + (cloud - 0.5) * 0.06)[..., None] * trim[..., None]
    h = (face * 0.006 + face * per(bid, 714, -0.0015, 0.0015)) * (1 - trim) + trim * 0.035
    ly_g = np.clip((ly - win[2]) / (win[3] - win[2]), 0, 1)
    cross = 1 - smooth(0.8, 1.6, np.minimum(np.abs(lx - 0.5) * cw, np.abs(ly - 0.56) * ch))
    frame = glass * np.clip((1 - smooth(2.5, 3.5, d)) + cross, 0, 1)
    tower('tower_brick', wall, h, 0.92 - trim * 0.08, glass, cid, ly_g, frame, seed=1)


def tower_panel():
    cid, lx, ly, cw, ch = cells(8, 8)
    win = (0.0, 1.0, 0.36, 0.86)  # 층마다 가로로 이어진 띠창
    d = (np.minimum(ly - win[2], win[3] - ly)) * ch
    glass = smooth(0, 1.5, d)
    x, y = grid()
    seam_v = 1 - smooth(0.6, 1.8, np.minimum(lx, 1 - lx) * cw)  # 패널 줄눈 (3 m 마다)
    seam_h = 1 - smooth(0.6, 1.8, np.minimum(ly, 1 - ly) * ch)
    seam = np.clip(seam_v + seam_h, 0, 1) * (1 - glass)
    pid, _, _, _, _ = cells(8, 8)
    cloud = fbm(721, 2.0)
    lum = 0.86 + per(pid, 722, -0.025, 0.025) + (cloud - 0.5) * 0.05 - seam * 0.2
    streak = smooth(0.36, 0.1, ly) * (fbm(723, 1.6, stretch=(8, 0.3)) - 0.35).clip(0) * 0.12  # 띠창 아래 물때
    lum -= streak
    h = -seam * 0.012
    ly_g = np.clip((ly - win[2]) / (win[3] - win[2]), 0, 1)
    mull = 1 - smooth(0.8, 1.8, np.minimum(np.minimum(lx, 1 - lx), np.abs(lx - 0.5)) * cw)  # 1.5 m 마다 멀리언
    frame = glass * np.clip(mull + (1 - smooth(2.0, 3.0, d)), 0, 1)
    # 띠창은 1.5 m 칸마다 따로 켜진다.
    bay, _, _, _, _ = cells(16, 8)
    tower('tower_panel', tint(lum, (cloud - 0.5) * 0.5), h, 0.7 + (cloud - 0.5) * 0.1, glass, bay, ly_g, frame, seed=2)


def tower_glass():
    cid, lx, ly, cw, ch = cells(16, 8)  # 1.5 m × 3 m 유리 칸
    d = inside(lx, ly, cw, ch, 0.0, 1.0, 0.0, 1.0)
    frame = 1 - smooth(1.2, 2.4, d)
    vision = smooth(0.29, 0.31, ly)  # 아래 0.9 m 는 층 사이를 가리는 불투명 띠
    glass = np.ones_like(lx) * vision
    spandrel = (1 - vision) * (1 - frame)
    wall = np.full((N, N, 3), 0.5, np.float32)
    ly_g = np.clip((ly - 0.3) / 0.7, 0, 1)
    tower('tower_glass', wall, np.zeros((N, N), np.float32) - 0.25, np.full((N, N), 0.4, np.float32), glass, cid, ly_g, frame, spandrel, seed=3)



def tile():
    """바닥 타일. 1.6 m 에 4×4 장(0.4 m)이 줄눈을 맞춰 놓인다. 색은 중립이라 방마다의 색이 색조를 정한다."""
    size = 1.6
    cid, lx, ly, cw, ch = cells(4, 4)
    dist = np.minimum(np.minimum(lx, 1 - lx) * cw, np.minimum(ly, 1 - ly) * ch)
    face = smooth(1.2, 4.0, dist)
    cloud = fbm(111, 2.2)
    fine = fbm(112, 0.7, lo=40)
    vein = smooth(0.6, 0.95, fbm(113, 1.6, lo=4, stretch=(1.0, 2.2)))
    h = face * 0.0022 + face * per(cid, 114, -0.0003, 0.0003) + (fine - 0.5) * 0.00012 * face
    lum = 0.88 + per(cid, 115, -0.035, 0.035) + (cloud - 0.5) * 0.05 + (fine - 0.5) * 0.02 - vein * 0.03
    lum = lum * face + 0.55 * (1 - face)
    rough = 0.72 + (cloud - 0.5) * 0.1 + (1 - face) * 0.25 + per(cid, 116, -0.04, 0.04)
    emit('tile', tint(lum, per(cid, 117, -0.4, 0.4) * face), h, size, rough, cavity_ao(h, 0.0022, (1.5, 4)))


def metal():
    """헤어라인 금속. u 방향으로 가는 결이 이어진다."""
    size = 2.0
    line = fbm(121, 0.3, lo=2, stretch=(0.012, 1.0))
    line2 = fbm(122, 0.6, lo=20, stretch=(0.03, 1.0))
    cloud = fbm(123, 2.4)
    h = (line - 0.5) * 0.0005 + (line2 - 0.5) * 0.00025
    lum = 0.82 + (line - 0.5) * 0.07 + (line2 - 0.5) * 0.04 + (cloud - 0.5) * 0.04
    rough = 0.86 + (line - 0.5) * 0.18 + (cloud - 0.5) * 0.08
    emit('metal', tint(lum, (cloud - 0.5) * 0.2 - 0.1), h, size, rough, metal=1.0)


def gravel():
    """잔자갈. 둥근 알갱이가 겹쳐 깔린다."""
    size = 3.0
    r = np.random.default_rng(131)
    height = np.zeros((N, N), np.float32)
    tone = np.zeros((N, N), np.float32)
    for _ in range(26000):
        cx, cy = r.random(2) * N
        ra, rb = 3.5 + r.random() * 5.5, 3.0 + r.random() * 4.0
        a = r.random() * np.pi
        top = 0.45 + r.random() * 0.55
        shade = r.normal(0, 1)
        m = int(max(ra, rb)) + 2
        ys, xs = np.mgrid[-m:m + 1, -m:m + 1].astype(np.float32)
        px, py = xs + (int(cx) - cx), ys + (int(cy) - cy)
        u = (px * np.cos(a) + py * np.sin(a)) / ra
        v = (-px * np.sin(a) + py * np.cos(a)) / rb
        dome = np.sqrt(np.clip(1 - u * u - v * v, 0, 1)) * top
        yi = (int(cy) + ys.astype(int)) % N
        xi = (int(cx) + xs.astype(int)) % N
        old = height[yi, xi]
        win = dome > old
        height[yi, xi] = np.where(win, dome, old)
        tone[yi, xi] = np.where(win, shade, tone[yi, xi])
    fine = fbm(132, 0.6, lo=60)
    cloud = fbm(133, 2.2)
    h = height * 0.012
    lum = 0.74 + tone * 0.07 + (height - 0.5) * 0.2 + (fine - 0.5) * 0.05 + (cloud - 0.5) * 0.06
    rough = 0.92 + (fine - 0.5) * 0.1
    emit('gravel', tint(lum, tone * 0.5 + (cloud - 0.5) * 0.4), h, size, rough, cavity_ao(h, 0.012, (1.5, 4, 10)), strength=0.8)


def timber():
    """기둥·보·창살에 쓰는 통나무 결. 마루널(wood)과 달리 이음매가 없고, 결이 u 방향으로 끊기지 않고 이어진다."""
    tile = 2.0
    base = fbm(141, 2.0, stretch=(10.0, 1.0))
    rings = 0.5 + 0.5 * np.sin(base * 30 * np.pi)
    pore = fbm(142, 0.8, lo=30, stretch=(9.0, 1.0))
    cloud = fbm(143, 2.4, stretch=(3.0, 1.0))
    crack = smooth(0.8, 0.9, fbm(144, 1.6, lo=6, stretch=(24.0, 1.0)))  # 결을 따라 마르며 난 가는 틈
    h = (rings - 0.5) * 0.0004 - smooth(0.7, 0.9, pore) * 0.0003 - crack * 0.0012
    lum = 0.86 - rings * 0.1 + (base - 0.5) * 0.1 + (cloud - 0.5) * 0.08 - smooth(0.72, 0.92, pore) * 0.05 - crack * 0.16
    color = tint(lum, (rings - 0.5) * 0.5 + (cloud - 0.5) * 0.6)
    rough = 0.8 + (rings - 0.5) * 0.12 + crack * 0.1
    emit('timber', color, h, tile, rough, cavity_ao(h, 0.0012, (1.2, 3)))


def granite():
    """정으로 다듬은 화강석 (주춧돌, 석등, 디딤돌, 댓돌). 줄눈이 없다."""
    tile = 2.0
    fine = fbm(151, 0.4, lo=40)
    mid = fbm(152, 1.2, lo=8)
    cloud = fbm(153, 2.4)
    dark = smooth(0.74, 0.88, fbm(154, 0.3, lo=50))   # 검은 알갱이
    light = smooth(0.78, 0.92, fbm(155, 0.3, lo=50))  # 흰 알갱이
    h = (mid - 0.5) * 0.004 + (fine - 0.5) * 0.0015
    lum = 0.8 + (cloud - 0.5) * 0.1 + (mid - 0.5) * 0.08 - dark * 0.2 + light * 0.1
    emit('granite', tint(lum, (cloud - 0.5) * 0.5), h, tile, 0.9 + (fine - 0.5) * 0.12, cavity_ao(h, 0.004, (1.5, 4)))


def stucco():
    """칠한 회벽 (전시실의 흰 벽). 흙손 자국 없이, 롤러로 칠한 잔 오돌토돌함과 아주 옅은 얼룩만 있다."""
    tile = 3.0
    cloud = fbm(161, 2.6)
    mid = fbm(162, 0.9, lo=10)
    fine = fbm(163, 0.35, lo=60)
    h = (fine - 0.5) * 0.0005 + (mid - 0.5) * 0.0002
    lum = 0.92 + (cloud - 0.5) * 0.025 + (mid - 0.5) * 0.012 + (fine - 0.5) * 0.012
    emit('stucco', tint(lum, (cloud - 0.5) * 0.3), h, tile, 0.94 + (fine - 0.5) * 0.05, cavity_ao(h, 0.0005, (2, 5)))


ALL = {'pavers': pavers, 'stone': stone, 'ashlar': ashlar, 'concrete': concrete, 'panel': panel, 'plaster': plaster, 'roof': roof, 'asphalt': asphalt, 'grass': grass, 'wood': wood, 'bark': bark, 'tile': tile, 'metal': metal, 'gravel': gravel, 'timber': timber, 'granite': granite, 'stucco': stucco,
       'tower_stone': tower_stone, 'tower_brick': tower_brick, 'tower_panel': tower_panel, 'tower_glass': tower_glass}
for key, make in ALL.items():
    if not ONLY or key in ONLY:
        make()
print('DONE')
