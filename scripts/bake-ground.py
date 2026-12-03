"""Makes the ground of the Pakistan view: one satellite picture and one height picture. Run once:
     python3 scripts/bake-ground.py
   Picture: Sentinel-2 cloudless 2016 by EOX (CC BY 4.0). Heights: Mapzen/AWS Terrain Tiles (open data).
   Pakistan keeps its real colours. Everything outside is made pale, and fades into the page colour."""
import io, json, math, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
CACHE = os.path.join(ROOT, '.cache', 'ground'); os.makedirs(CACHE, exist_ok=True)
W, E, S, N = 58.0, 80.0, 21.5, 40.6            # keep the same as src/world/ground.js
PAGE = np.array([232, 237, 236], float)         # the colour of the page (src/app/style.css --page)
SIZE, HSIZE = 4096, 1024
merc = lambda lat: math.degrees(math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)))
UA = {'User-Agent': 'paknet-course-project'}

def tile(kind, z, x, y):
    f = os.path.join(CACHE, f'{kind}-{z}-{x}-{y}')
    if not os.path.exists(f):
        url = (f'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg' if kind == 'eox'
               else f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png')
        for t in range(4):
            try: data = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30).read(); break
            except Exception as e:
                if t == 3: raise
        open(f, 'wb').write(data)
    return Image.open(f).convert('RGB')

def stitch(kind, z, size):
    n = 2 ** z; px = lambda lon: (lon + 180) / 360 * n * 256; py = lambda lat: (180 - merc(lat)) / 360 * n * 256
    x0, x1, y0, y1 = px(W), px(E), py(N), py(S)
    xs, ys = range(int(x0 // 256), int(x1 // 256) + 1), range(int(y0 // 256), int(y1 // 256) + 1)
    jobs = [(x, y) for x in xs for y in ys]; print(kind, z, len(jobs), 'tiles'); big = Image.new('RGB', (len(xs) * 256, len(ys) * 256))
    with ThreadPoolExecutor(6) as ex:
        for (x, y), im in zip(jobs, ex.map(lambda j: tile(kind, z, *j), jobs)): big.paste(im, ((x - xs[0]) * 256, (y - ys[0]) * 256))
    box = (x0 - xs[0] * 256, y0 - ys[0] * 256, x1 - xs[0] * 256, y1 - ys[0] * 256)
    h = round(size * (y1 - y0) / (x1 - x0))
    if kind == 'eox': return np.asarray(big.resize((size, h), Image.LANCZOS, box=box), float)
    a = np.asarray(big, float); m = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    return np.asarray(Image.fromarray(m.astype('float32'), 'F').resize((size, h), Image.BILINEAR, box=box))

pic = stitch('eox', 9, SIZE); H, _ = pic.shape[:2]
high = stitch('terr', 7, 2048)

# Pakistan's shape, drawn big and shrunk so its edge is smooth
rings = [p[0] for p in json.load(open(os.path.join(ROOT, 'src/data/borders.json')))['PAK']]
kashmir = json.load(open(os.path.join(ROOT, 'src/data/kashmir.json'))); rings += kashmir['region']   # shown as disputed; src/world/country.js draws the Line of Control
to = lambda lon, lat, w, h: ((lon - W) / (E - W) * w, (merc(N) - merc(lat)) / (merc(N) - merc(S)) * h)
def mask(w, h, k=2):
    im = Image.new('L', (w * k, h * k), 0); d = ImageDraw.Draw(im)
    for r in rings: d.polygon([to(x, y, w * k, h * k) for x, y in r], fill=255)
    d.line([to(x, y, w * k, h * k) for x, y in kashmir['line']], fill=255, width=round(w * k / 500))   # no gap between the two shapes
    return im.resize((w, h), Image.LANCZOS)
inside = mask(SIZE, H); m = np.asarray(inside, float)[..., None] / 255

# light from the north-west on the real heights, so the mountains can be read
km = (E - W) * 111.32 * math.cos(math.radians(30)) / 2048; gy, gx = np.gradient(high, km * 1000)
k = 6.0; nx, ny, nz = -gx * k, gy * k, np.ones_like(gx); L = np.sqrt(nx * nx + ny * ny + nz * nz); sun = np.array([-0.55, 0.55, 0.63])
shade = (nx * sun[0] + ny * sun[1] + nz * sun[2]) / L / sun[2]
shade = np.asarray(Image.fromarray(np.clip(shade, 0.35, 1.5).astype('float32'), 'F').resize((SIZE, H), Image.BICUBIC))[..., None]

# the country: real colours, with the bright deserts calmed down so white lines can be seen on them
g = pic.mean(axis=2, keepdims=True); rich = np.clip(g + (pic - g) * 1.02, 0, 255) * np.array([0.96, 1.0, 1.07]); home = 255 * (np.clip(rich, 0, 255) / 255) ** 0.88; home = home - np.clip(home - 170, 0, 90) * 0.42
home = np.clip(home * (0.62 + 0.38 * shade) * 1.03, 0, 255)
# the rest: pale land, pale sea
low = np.asarray(Image.fromarray((high <= 0.5).astype('uint8') * 255).resize((SIZE, H), Image.LANCZOS), float)[..., None] / 255
sea_like = np.clip((pic[..., 2:3] - pic[..., 0:1] + 6) / 22, 0, 1) * np.clip((90 - g) / 40, 0, 1)
sea = np.clip(low * 0.9 + low * sea_like, 0, 1)
land = PAGE * 0.80 + (255 * (g / 255) ** 0.7) * 0.06 + PAGE * 0.115 * (0.55 + 0.45 * shade)
away = land * (1 - sea) + np.array([196, 216, 224], float) * sea
# a soft shadow round the country, as if it stood a little higher than the paper
drop = np.asarray(inside.filter(ImageFilter.GaussianBlur(26)).transform(inside.size, Image.AFFINE, (1, 0, -10, 0, 1, -16)), float)[..., None] / 255
away = away * (1 - 0.34 * drop)
edge = np.asarray(inside.filter(ImageFilter.GaussianBlur(2.2)), float)[..., None] / 255; line = np.clip(1 - np.abs(edge - 0.5) * 2.6, 0, 1)
out = away * (1 - m) + home * m; out = out * (1 - line * 0.9) + 255 * line * 0.9
# fade into the page at the edges
yy, xx = np.mgrid[0:H, 0:SIZE]; u, v = xx / SIZE * 2 - 1, yy / H * 2 - 1; r = np.maximum(np.abs(u), np.abs(v)); f = np.clip((r - 0.80) / 0.19, 0, 1)[..., None]; f = f * f * (3 - 2 * f) * (1 - m)
out = out * (1 - f) + PAGE * f
os.makedirs(os.path.join(ROOT, 'assets/world'), exist_ok=True)
Image.fromarray(np.clip(out, 0, 255).astype('uint8')).save(os.path.join(ROOT, 'assets/world/pakistan.jpg'), quality=86, optimize=True, progressive=True)

hh = np.asarray(Image.fromarray(high.astype('float32'), 'F').resize((HSIZE, round(HSIZE * H / SIZE)), Image.BILINEAR)); mm = np.asarray(mask(HSIZE, hh.shape[0]).filter(ImageFilter.GaussianBlur(1.5)), float) / 255
hh = np.clip(hh, 0, 8000) * (0.35 + 0.65 * mm); hh = np.sqrt(hh / 8000) * 255
Image.fromarray(hh.astype('uint8'), 'L').save(os.path.join(ROOT, 'assets/world/pakistan-height.png'), optimize=True)
for f in ('pakistan.jpg', 'pakistan-height.png'): print(f, round(os.path.getsize(os.path.join(ROOT, 'assets/world', f)) / 1e6, 2), 'MB', Image.open(os.path.join(ROOT, 'assets/world', f)).size)
