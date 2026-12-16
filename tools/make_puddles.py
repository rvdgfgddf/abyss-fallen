# 產生積水圖片（assets/map/puddle*.webp）。用 Blender 內建的 Python 執行（需要 numpy 和 ffmpeg）：
#   <blender>/4.2/python/bin/python.exe tools/make_puddles.py [輸出資料夾]
# 積水 = 地面起伏中比較低的地方：大起伏決定水在哪裡，小顆粒決定破碎的邊緣
# puddleNw：水（深褐色，透明度 = 水有多深）；puddleNg：水邊零星的反光點，被火光照到才會亮
import subprocess
import sys
import numpy as np

W, H, COUNT = 720, 360, 6


def value_noise(x, y, rng):
    n = 64
    v = rng.random((n, n))
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    u, w = x - i, y - j
    u, w = u * u * u * (u * (u * 6 - 15) + 10), w * w * w * (w * (w * 6 - 15) + 10)
    at = lambda a, b: v[b % n, a % n]
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w


def fbm(x, y, rng, octaves, gain=0.5):
    out, amp, total = 0, 1, 0
    for o in range(octaves):
        a = rng.random() * 6.28  # 每一層轉個角度，才不會出現格子紋
        c, s = np.cos(a), np.sin(a)
        k = 2.03 ** o
        out = out + amp * value_noise((x * c + y * s) * k + 17 * o, (y * c - x * s) * k + 31 * o, rng)
        total += amp
        amp *= gain
    return out / total


def smooth(a, b, t):
    t = np.clip((t - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def puddle(seed):
    rng = np.random.default_rng(seed)
    px, py = np.meshgrid((np.arange(W) + 0.5) / W * 2 - 1, (np.arange(H) + 0.5) / H * 2 - 1)
    gx, gy = px + py, py - px                     # 地面座標（地面是斜 45 度看的）
    # 先把座標扭一下，水才會沿著彎曲的低窪處流
    wx, wy = fbm(gx * 1.6, gy * 1.6, rng, 4) - 0.5, fbm(gx * 1.6 + 9, gy * 1.6 + 5, rng, 4) - 0.5
    x, y = gx + wx * 0.9, gy + wy * 0.9
    low = fbm(x * 1.9, y * 1.9, rng, 3)           # 低窪的地方
    grain = fbm(gx * 7, gy * 7, rng, 5, 0.62)     # 泥土的疙瘩和碎石
    a = rng.random() * 3.14
    u, v = gx * np.cos(a) + gy * np.sin(a), (gy * np.cos(a) - gx * np.sin(a)) * 1.5
    away = np.sqrt(u * u + v * v)
    f = (low - 0.5) * 1.5 + (grain - 0.5) * 1.4 + 0.16 - smooth(0.4, 1.45, away) * 0.75
    f = np.minimum(f, 0.1 + (fbm(gx * 5 + 7, gy * 5, rng, 4) - 0.36) * 1.1)  # 水中間露出來的泥土
    edge = smooth(1, 0.82, np.maximum(abs(px), abs(py)))
    f = f - (1 - edge) * 2
    water = smooth(0.0, 0.05, f) * (0.56 + 0.26 * smooth(0.02, 0.2, f))
    damp = smooth(-0.22, 0.02, f) * 0.16          # 水邊的土稍微濕一點，沒有界線
    alpha = 1 - (1 - water) * (1 - damp)
    # 反光點：只在水邊，零零星星
    rim = smooth(-0.01, 0.02, f) * (1 - smooth(0.03, 0.09, f))
    speck = smooth(0.66, 0.8, fbm(gx * 34, gy * 34, rng, 2)) * smooth(0.45, 0.65, fbm(gx * 4 + 3, gy * 4, rng, 2))
    glint = rim * speck
    return alpha, np.clip(glint, 0, 1), water


def save(path, rgb, alpha, quality):
    img = np.zeros((H, W, 4), np.uint8)
    img[..., :3] = rgb
    img[..., 3] = np.round(alpha * 255)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', f'{W}x{H}', '-i', '-',
                    '-c:v', 'libwebp', '-quality', str(quality), '-compression_level', '6', path], input=img.tobytes(), check=True)


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'assets/map'
    for i in range(COUNT):
        alpha, glint, water = puddle(100 + i)
        save(f'{out}/puddle{i}w.webp', (20, 13, 8), alpha, 80)
        save(f'{out}/puddle{i}g.webp', (255, 236, 205), glint, 80)
        print(i, 'water %.0f%%' % ((water > 0.3).mean() * 100))
