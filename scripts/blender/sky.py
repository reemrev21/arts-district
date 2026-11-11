# 거리의 하늘을 만든다: 하늘 돔에 입힐 그림(sRGB WebP)과 유리·금속·물에 비칠 환경(Radiance HDR).
# 외부 사진을 쓰지 않고, 하늘 색·해 둘레의 빛·구름을 방향마다 직접 계산한다.
#
#   blender -b -P scripts/blender/sky.py -- public/street
#
# 결과: sky_light.webp, sky_dark.webp (2048×1024), sky_light.hdr, sky_dark.hdr (512×256)
# 그림의 방위: u = atan2(z, x) / 2π + 0.5, 위쪽 줄이 하늘 꼭대기 (three.js 의 등장방형 환경과 같다).
import math
import os
import sys

import bpy
import numpy as np

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'public/street'

# 해 방향: src/world/district.ts 의 ENV.light.sunDir, ENV.dark.sunDir 와 같아야 한다 (그쪽을 바꾸면 여기도 바꾼다).
SUN = {'light': (-0.5, 0.78, 0.48), 'dark': (-0.82, 0.3, 0.42)}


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


def mix(a, b, t):
    return a + (b - a) * t[..., None]


def fbm(seed, beta, n=1024, lo=2):
    """이어 붙는 프랙탈 잡음 (0..1)"""
    white = np.random.default_rng(seed).standard_normal((n, n))
    fr = np.fft.fftfreq(n) * n
    k = np.sqrt(fr[None, :] ** 2 + fr[:, None] ** 2)
    k[0, 0] = 1
    amp = k ** (-beta / 2)
    amp[k < lo] = 0
    a = np.real(np.fft.ifft2(np.fft.fft2(white) * amp))
    p0, p1 = np.percentile(a, [1, 99])
    return np.clip((a - p0) / (p1 - p0), 0, 1).astype(np.float32)


def sample(tile, x, y):
    """이어 붙는 잡음을 (x, y) 에서 부드럽게 읽는다 (한 바퀴가 1)."""
    n = tile.shape[0]
    fx, fy = x * n, y * n
    x0, y0 = np.floor(fx).astype(int), np.floor(fy).astype(int)
    tx, ty = fx - x0, fy - y0
    g = lambda ix, iy: tile[iy % n, ix % n]
    return (g(x0, y0) * (1 - tx) + g(x0 + 1, y0) * tx) * (1 - ty) + (g(x0, y0 + 1) * (1 - tx) + g(x0 + 1, y0 + 1) * tx) * ty


def directions(w, h):
    u = (np.arange(w, dtype=np.float32) + 0.5) / w
    v = 1 - (np.arange(h, dtype=np.float32) + 0.5) / h  # 위쪽 줄이 v = 1
    az = (u[None, :] - 0.5) * math.tau
    el = (v[:, None] - 0.5) * math.pi
    return np.cos(el) * np.cos(az), np.sin(el) * np.ones_like(az), np.cos(el) * np.sin(az)


def clouds(dx, dy, dz, seed, cover, scale=0.07):
    """머리 위의 얇은 구름층을 올려다본 밀도 (0..1). 지평선으로 갈수록 눕고 옅어진다."""
    up = np.maximum(dy, 0) + 0.06
    px, pz = dx / up * scale, dz / up * scale
    big = sample(fbm(seed, 3.1), px + 0.31, pz + 0.17)
    fine = sample(fbm(seed + 1, 2.3, lo=6), px * 3.1, pz * 3.1)
    density = smooth(1 - cover, 1 - cover + 0.3, big * 0.78 + fine * 0.22)
    return density * smooth(0.015, 0.2, dy), fine


def sky(theme, w, h):
    dx, dy, dz = directions(w, h)
    s = np.array(SUN[theme], np.float32)
    s /= np.linalg.norm(s)
    toward = np.clip(dx * s[0] + dy * s[1] + dz * s[2], -1, 1)
    # 해와 같은 방위인 정도 (지평선의 빛 띠를 해 쪽으로 몰아 준다)
    flat = math.hypot(s[0], s[2])
    side = (dx * s[0] + dz * s[2]) / (np.sqrt(dx * dx + dz * dz) * flat + 1e-6)
    up = np.clip(dy, 0, 1)
    if theme == 'light':
        horizon = lin('#c6d6e4')
        rgb = mix(lin('#3f77bf'), lin('#8fb4dd'), 1 - up ** 0.6)
        rgb = mix(rgb, horizon, (1 - up) ** 6)
        # 해 둘레의 뿌연 빛과 해
        rgb += lin('#fff3dc') * (np.maximum(toward, 0) ** 24 * 0.35 + np.maximum(toward, 0) ** 300 * 1.2)[..., None]
        sun = lin('#fff6e6') * 9.0
        rgb = mix(rgb, np.broadcast_to(sun, rgb.shape), smooth(0.9992, 0.9997, toward))
        density, fine = clouds(dx, dy, dz, 5, cover=0.5)
        lit = mix(np.broadcast_to(lin('#c3ccd8'), rgb.shape), np.broadcast_to(lin('#ffffff') * 1.15, rgb.shape), 1 - density * (0.35 + fine * 0.4))
        rgb = mix(rgb, lit, density * 0.85)
        ground = lin('#c6d6e4')
    else:
        horizon = lin('#2b3048')
        rgb = mix(lin('#0f1730'), lin('#263055'), smooth(0.75, 0.2, up))
        rgb = mix(rgb, lin('#6a5a78'), smooth(0.3, 0.03, up) * (0.45 + 0.55 * smooth(-0.6, 1, side)))
        glow = smooth(0.13, 0.0, up) * (0.25 + 0.75 * smooth(-0.2, 1, side) ** 2)
        rgb = mix(rgb, lin('#e39a6c') * 1.25, glow)
        density, fine = clouds(dx, dy, dz, 9, cover=0.46)
        # 구름: 위쪽은 짙은 남보라, 해 쪽 아래는 주황이 물든다.
        warm = smooth(0.45, 0.0, up) * smooth(-0.1, 1, side)
        tint = mix(np.broadcast_to(lin('#2a2f4d'), rgb.shape), np.broadcast_to(lin('#d98a68'), rgb.shape), warm * (0.5 + fine * 0.5))
        rgb = mix(rgb, tint, density * 0.8)
        # 별: 하늘 높은 곳에만 드문드문
        rng = np.random.default_rng(3)
        stars = (rng.random((h, w)) > 0.9992) * rng.random((h, w)) * smooth(0.25, 0.7, up) * (1 - density) * (w / 2048) ** 2
        rgb += (stars * 0.9)[..., None]
        ground = lin('#2b3048')
    # 지평선 아래는 안개 색으로 채운다 (돔 아래쪽은 땅과 안개에 가려진다).
    rgb = mix(rgb, np.broadcast_to(ground, rgb.shape), smooth(0.0, -0.03, dy))
    return rgb.astype(np.float32)


def save(name, rgb, hdr):
    h, w = rgb.shape[:2]
    rgba = np.concatenate([rgb if hdr else srgb(rgb), np.ones((h, w, 1), np.float32)], -1)[::-1]  # Blender 는 아래 줄부터
    image = bpy.data.images.new(name, w, h, alpha=False, float_buffer=hdr)
    image.pixels.foreach_set(np.ascontiguousarray(rgba).ravel())
    image.file_format = 'HDR' if hdr else 'WEBP'
    image.filepath_raw = os.path.abspath(os.path.join(OUT, name + ('.hdr' if hdr else '.webp')))
    if hdr:
        image.save()
    else:
        image.save(quality=88)
    bpy.data.images.remove(image)
    print('SKY', name, os.path.getsize(os.path.join(OUT, name + ('.hdr' if hdr else '.webp'))) // 1024, 'KB', 'mean', np.round(rgb.mean((0, 1)), 3))


os.makedirs(OUT, exist_ok=True)
for theme in ('light', 'dark'):
    save(f'sky_{theme}', sky(theme, 2048, 1024), False)
    save(f'sky_{theme}', sky(theme, 512, 256), True)
print('DONE')
