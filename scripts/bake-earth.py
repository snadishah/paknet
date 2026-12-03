"""Makes the globe's picture from NASA's Blue Marble: a lighter sea, quiet land, and Pakistan in full colour.
     python3 scripts/bake-earth.py"""
import json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
src = Image.open(os.path.join(ROOT, 'assets/textures/earth-day-4k.jpg')).convert('RGB'); W, H = src.size; a = np.asarray(src, float)
g = a.mean(axis=2, keepdims=True); sea = np.clip((a[..., 2:3] - a[..., 0:1] * 1.15 - 6) / 26, 0, 1) * np.clip((105 - g) / 50, 0, 1)
deep = np.array([104, 152, 176], float) + (g - 30) * 0.55
land = 255 * (np.clip(g + (a - g) * 0.8, 0, 255) / 255) ** 0.66; land = land * 0.72 + np.array([226, 230, 224], float) * 0.28
k = 3; im = Image.new('L', (W, H), 0); rings = [p[0] for p in json.load(open(os.path.join(ROOT, 'src/data/borders.json')))['PAK']] + json.load(open(os.path.join(ROOT, 'src/data/kashmir.json')))['region']
box = (55, 20, 82, 41); bx = lambda lon: (lon + 180) / 360 * W; by = lambda lat: (90 - lat) / 180 * H; x0, y0, x1, y1 = int(bx(box[0])), int(by(box[3])), int(bx(box[2])), int(by(box[1]))
big = Image.new('L', ((x1 - x0) * k * 2, (y1 - y0) * k * 2), 0); d = ImageDraw.Draw(big)
for r in rings: d.polygon([((bx(x) - x0) * k * 2, (by(y) - y0) * k * 2) for x, y in r], fill=255)
im.paste(big.resize((x1 - x0, y1 - y0), Image.LANCZOS), (x0, y0)); m = np.asarray(im, float)[..., None] / 255
e = np.asarray(im.filter(ImageFilter.GaussianBlur(1.3)), float)[..., None] / 255; line = np.clip(1 - np.abs(e - 0.45) * 2.4, 0, 1)
home = 255 * (np.clip(g + (a - g) * 1.3, 0, 255) / 255) ** 0.72 * np.array([0.86, 1.04, 0.88]); home = home * 0.8 + np.array([46, 130, 84], float) * 0.2
out = deep * sea + land * (1 - sea); out = out * (1 - m) + home * m; out = out * (1 - line) + 255 * line
os.makedirs(os.path.join(ROOT, 'assets/world'), exist_ok=True); f = os.path.join(ROOT, 'assets/world/earth.jpg'); Image.fromarray(np.clip(out, 0, 255).astype('uint8')).save(f, quality=84, optimize=True, progressive=True); print(round(os.path.getsize(f) / 1e6, 2), 'MB', (W, H))
