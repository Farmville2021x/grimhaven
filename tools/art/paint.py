# Grimhaven kit - hand-painted tileable texture generator (numpy + PIL, no outside assets)
# Every texture wraps seamlessly because all noise/blur is done with periodic FFT maths.
import numpy as np
from PIL import Image, ImageFilter
import os, sys

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'textures')

def rng(seed):
    return np.random.default_rng(seed)

def blur(img, sx, sy=None, angle=0.0):
    """Periodic gaussian blur (wraps). sx/sy in pixels; angle rotates the kernel (radians)."""
    if sy is None: sy = sx
    h, w = img.shape[:2]
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.fftfreq(w)[None, :]
    ca, sa = np.cos(angle), np.sin(angle)
    u = fx * ca + fy * sa
    v = -fx * sa + fy * ca
    k = np.exp(-2 * (np.pi ** 2) * ((u * sx) ** 2 + (v * sy) ** 2))
    if img.ndim == 2:
        return np.real(np.fft.ifft2(np.fft.fft2(img) * k))
    return np.stack([np.real(np.fft.ifft2(np.fft.fft2(img[..., c]) * k)) for c in range(img.shape[2])], -1)

def norm(a):
    a = a - a.min()
    return a / max(a.max(), 1e-9)

def noise(n, sigma, seed, sy=None, angle=0.0):
    return norm(blur(rng(seed).standard_normal((n, n)), sigma, sy, angle))

def fbm(n, base, seed, octaves=4, gain=0.5):
    acc = np.zeros((n, n)); amp = 1.0; tot = 0
    for o in range(octaves):
        acc += amp * (noise(n, base / (2 ** o), seed + o * 17) - 0.5)
        tot += amp; amp *= gain
    return norm(acc)

def ramp(t, stops):
    """stops: list of (pos, (r,g,b)) 0..255"""
    t = np.clip(t, 0, 1)
    ps = np.array([s[0] for s in stops]); cs = np.array([s[1] for s in stops], float)
    out = np.zeros(t.shape + (3,))
    for c in range(3):
        out[..., c] = np.interp(t, ps, cs[:, c])
    return out

def hexc(h):
    h = h.lstrip('#'); return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

def light(height, strength=1.0, dx=-1, dy=-1):
    """Painted top-left light from a height field (wraps)."""
    gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0))
    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1))
    l = -(gx * dx + gy * dy)
    return l * strength

def posterize_soft(rgb, levels=14, mix=0.35):
    q = np.round(rgb / 255 * levels) / levels * 255
    return rgb * (1 - mix) + q * mix

def strokes(n, seed, count, length, width, angle_jitter=0.6, base_angle=0.0):
    """Painterly dab layer: oriented soft streaks (periodic)."""
    r = rng(seed)
    img = np.zeros((n, n))
    ys = r.integers(0, n, count); xs = r.integers(0, n, count)
    img[ys, xs] = r.uniform(-1, 1, count)
    a = base_angle + r.uniform(-angle_jitter, angle_jitter)
    return blur(img, length, width, a) * (length * width)

def voronoi(n, cells, seed, jitter=0.85, aspect=1.0):
    """Periodic Voronoi: returns F1, F2, id. cells per side (x), rows scaled by aspect."""
    r = rng(seed)
    cy = max(1, int(round(cells * aspect)))
    gx, gy = np.meshgrid(np.arange(cells), np.arange(cy))
    px = (gx + 0.5 + r.uniform(-jitter, jitter, gx.shape) * 0.5) / cells * n
    py = (gy + 0.5 + r.uniform(-jitter, jitter, gy.shape) * 0.5) / cy * n
    if aspect != 1.0:
        px = px + (gy % 2) * (n / cells * 0.5)
    px = px.ravel() % n; py = py.ravel() % n
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    F1 = np.full((n, n), 1e9, np.float32); F2 = np.full((n, n), 1e9, np.float32); ID = np.zeros((n, n), np.int32)
    for i in range(len(px)):
        dx = np.abs(xx - px[i]); dx = np.minimum(dx, n - dx)
        dy = np.abs(yy - py[i]); dy = np.minimum(dy, n - dy)
        d = np.sqrt(dx * dx + (dy * dy) * (1.0 if aspect == 1.0 else 1.0))
        closer = d < F1
        F2 = np.where(closer, F1, np.minimum(F2, d))
        ID = np.where(closer, i, ID)
        F1 = np.where(closer, d, F1)
    return F1, F2, ID

def finish(rgb, lo=14, hi=236):
    rgb = np.clip(rgb, lo, hi)  # no pure black / pure white
    return rgb.astype(np.uint8)

def save(name, rgb, size=None):
    os.makedirs(OUT, exist_ok=True)
    im = Image.fromarray(finish(rgb))
    if size: im = im.resize((size, size), Image.LANCZOS)
    p = os.path.join(OUT, name); im.save(p, optimize=True)
    return p

# ---------------------------------------------------------------- materials
def stone_blocks(n, seed, cells, stops, mortar_col, mortar=0.12, bevel=1.0, aspect=1.0, moss=0.0, cracks=0.3):
    F1, F2, ID = voronoi(n, cells, seed, 0.9, aspect)
    cell = n / cells
    edge = (F2 - F1) / cell
    r = rng(seed + 1)
    per = r.uniform(0, 1, ID.max() + 1)[ID]
    dome = np.clip(edge / 0.35, 0, 1) ** 0.6
    h = dome + 0.25 * fbm(n, n / 10, seed + 3)
    t = 0.30 + 0.45 * per + 0.25 * (fbm(n, n / 14, seed + 5) - 0.5) + 0.25 * light(blur(h, 1.5), 6.0 * bevel)
    t += 0.2 * (dome - 0.5)
    rgb = ramp(t, stops)
    m = np.clip((edge - mortar * 0.5) / (mortar * 0.6), 0, 1)
    mort = np.array(mortar_col, float) * (0.85 + 0.3 * fbm(n, n / 20, seed + 9))[..., None]
    rgb = rgb * m[..., None] + mort * (1 - m[..., None])
    # warm/cool: crevices shift cooler, tops warmer
    rgb += ((dome - 0.5) * 18)[..., None] * np.array([1.0, 0.6, -0.4])
    if cracks:
        c = np.abs(noise(n, n / 30, seed + 11) - 0.5) < 0.012
        rgb[c & (m > 0.5)] *= (1 - cracks)
    if moss:
        mm = np.clip((fbm(n, n / 8, seed + 13) - (1 - moss)) * 4, 0, 1) * (1 - m * 0.7)
        rgb = rgb * (1 - mm[..., None]) + np.array(hexc('4f6436'), float) * (0.8 + 0.4 * noise(n, 2, seed + 14))[..., None] * mm[..., None]
    rgb += strokes(n, seed + 20, n * 3, n / 40, n / 160, 3.2)[..., None] * 10
    return posterize_soft(blur(rgb, 0.7))

def planks(n, seed, rows, stops, gap_col, vertical=False):
    r = rng(seed)
    yy, xx = np.mgrid[0:n, 0:n].astype(float)
    rowh = n / rows
    ri = np.floor(yy / rowh).astype(int)
    v = (yy % rowh) / rowh
    off = r.uniform(0, n, rows + 1)[ri]
    plen = r.uniform(0.5, 1.0, rows + 1)[ri] * n
    seg = np.floor(((xx + off) % n) / (n / 2)).astype(int)
    pid = ri * 7 + seg
    tone = r.uniform(0, 1, pid.max() + 1)[pid]
    grain = noise(n, 1.0, seed + 2, sy=0.0001 + 0.0, angle=0.0)
    grain = norm(blur(r.standard_normal((n, n)), n / 3, 0.7))
    knots = noise(n, n / 30, seed + 4)
    t = 0.3 + 0.35 * tone + 0.35 * (grain - 0.5) + 0.25 * (knots > 0.8) * (knots - 0.8) * -4
    edge = np.minimum(v, 1 - v)
    bevel = np.clip(edge * rows * 1.4, 0, 1)
    t += 0.18 * (1 - v) - 0.09
    rgb = ramp(t, stops)
    endgap = (((xx + off) % (n / 2)) < 2.0)
    gap = (bevel < 0.12) | endgap
    rgb = rgb * (0.55 + 0.45 * bevel)[..., None]
    rgb[gap] = np.array(gap_col, float)
    rgb += strokes(n, seed + 9, n * 2, n / 18, n / 220, 0.08)[..., None] * 9
    rgb = posterize_soft(blur(rgb, 0.6))
    if vertical: rgb = np.transpose(rgb, (1, 0, 2))
    return rgb

def turf(n, seed, stops, clump=10, blade=1.0):
    base = fbm(n, n / 5, seed, 4)
    clumps = fbm(n, n / clump, seed + 1, 3)
    bl = np.zeros((n, n))
    for i, ang in enumerate([-1.9, -1.4, -1.2, -1.7]):
        bl += strokes(n, seed + 30 + i, n * 6, n / 50 * blade, n / 300, 0.5, ang)
    bl = bl / (np.abs(bl).max() + 1e-6)
    t = 0.3 + 0.3 * base + 0.12 * (clumps - 0.5) + 0.3 * bl
    rgb = ramp(t, stops)
    rgb += (0.5 - clumps)[..., None] * np.array([6, -4, -10])   # warm/cool shift in the clumps
    return posterize_soft(blur(rgb, 0.5), 18, 0.3)

def graveyard_soil(n, seed=82):
    """Dark seamless graveyard earth. Overlapping soft strokes and a little
    moss. No pebbles and no round patches. Large waves are flattened so
    the tile does not stamp a square when it repeats.
    """
    stops = [
        (0.0, hexc('1a1714')),
        (0.22, hexc('2a241e')),
        (0.5, hexc('3a3128')),
        (0.78, hexc('4a3f34')),
        (1.0, hexc('564a3c')),
    ]
    soil = fbm(n, n / 12, seed, 4, 0.5)
    low = blur(soil, n / 6)
    soil = norm(soil - low + float(low.mean()))
    grain = noise(n, 1.7, seed + 2)
    paint = np.zeros((n, n))
    for i, ang in enumerate((0.25, 0.95, 1.7, 2.35)):
        paint += strokes(n, seed + 12 + i * 5, n * 8, n / 11, n / 200, 0.22, ang)
    paint = paint / (np.abs(paint).max() + 1e-6)
    t = np.clip(0.42 + 0.20 * (soil - 0.5) + 0.05 * (grain - 0.5) + 0.06 * paint, 0, 1)
    rgb = ramp(t, stops)
    moss = strokes(n, seed + 48, n * 7, n / 7, n / 160, 0.12, 0.72)
    moss = moss / (np.abs(moss).max() + 1e-6)
    moss = np.clip(moss * 0.35 + 0.08, 0, 0.28)
    moss_col = np.array(hexc('313828'), float)
    rgb = rgb * (1 - moss[..., None] * 0.16) + moss_col * (moss[..., None] * 0.1)
    slate = strokes(n, seed + 61, n * 5, n / 9, n / 170, 0.18, 2.05)
    slate = slate / (np.abs(slate).max() + 1e-6)
    slate = np.clip(slate * 0.3 + 0.05, 0, 0.22)
    slate_col = np.array(hexc('34383c'), float)
    rgb = rgb * (1 - slate[..., None] * 0.12) + slate_col * (slate[..., None] * 0.08)
    lowc = blur(rgb, n / 7)
    rgb = rgb - lowc * 0.65 + lowc.mean(axis=(0, 1))[None, None, :] * 0.65
    return posterize_soft(blur(rgb, 0.7), 12, 0.2)

def earth(n, seed, stops, pebble_col, pebbles=0.6, wet=0.0, ruts=False):
    base = fbm(n, n / 4, seed, 5)
    t = 0.2 + 0.6 * base
    h = fbm(n, n / 16, seed + 2, 3)
    t += light(blur(h, 2), 4.0) * 0.6
    if ruts:
        yy = np.mgrid[0:n, 0:n][0].astype(float)
        wob = blur(rng(seed + 5).standard_normal((n, n)), n / 4) * 6
        rut = np.exp(-(((yy + wob * n / 8) % (n / 2) - n / 4) / (n / 22)) ** 2)
        t -= 0.06 * rut * fbm(n, n / 6, seed + 6)
    rgb = ramp(t, stops)
    # pebbles: small soft lit dots
    F1, F2, ID = voronoi(n, max(4, n // 24), seed + 7, 1.0)
    r = rng(seed + 8)
    keep = r.uniform(0, 1, ID.max() + 1)[ID] < pebbles
    size = r.uniform(1.8, 4.8, ID.max() + 1)[ID] * n / 256
    peb = np.clip(1 - F1 / size, 0, 1) * keep
    ph = blur(peb, 0.8)
    pc = np.array(pebble_col, float)[None, None, :] * (0.7 + 0.35 * light(ph, 5.0) + 0.15 * ph)[..., None]
    a = np.clip(ph * 3, 0, 1)[..., None]
    rgb = rgb * (1 - a) + pc * a
    rgb *= (1 - 0.25 * np.clip(blur(peb, 2.5) * 2 - a[..., 0], 0, 1))[..., None]
    if wet:
        pud = np.clip((fbm(n, n / 6, seed + 12, 3) - (1 - wet)) * 6, 0, 1)
        sheen = np.array(hexc('4a5a66'), float)
        rgb = rgb * (1 - 0.3 * pud[..., None]) + sheen * 0.22 * pud[..., None]
        rgb += (blur(pud, 1.5) - pud)[..., None] * -30
    rgb += strokes(n, seed + 40, n * 3, n / 30, n / 120, 3.2)[..., None] * 8
    return posterize_soft(blur(rgb, 0.6))

def rock(n, seed, stops):
    # chunky strata + facets, lit from the top
    F1, F2, ID = voronoi(n, 3, seed, 1.0)
    r = rng(seed + 1)
    per = r.uniform(0, 1, ID.max() + 1)[ID]
    yy = np.mgrid[0:n, 0:n][0].astype(float)
    strata = np.sin((yy / n) * 2 * np.pi * 7 + blur(r.standard_normal((n, n)), n / 6) * 60) * 0.5 + 0.5
    strata = np.clip((strata - 0.5) * 1.4 + 0.5, 0, 1)
    facet = (F2 - F1) / (n / 3)
    h = np.clip(facet * 3, 0, 1) + 0.3 * strata + 0.3 * fbm(n, n / 12, seed + 3)
    h = h + 0.25 * strata
    t = 0.35 + 0.2 * (per - 0.5) + 0.3 * light(blur(h, 1.5), 6) + 0.08 * (strata - 0.5) + 0.15 * (fbm(n, n / 6, seed + 4) - 0.5)
    crev = np.clip(1 - facet * 20, 0, 1)
    t -= 0.35 * crev
    rgb = ramp(t, stops)
    rgb += (crev * 20)[..., None] * np.array([-0.6, -0.2, 0.7])  # cool crevices
    rgb += strokes(n, seed + 20, n * 3, n / 25, n / 140, 3.2)[..., None] * 10
    return posterize_soft(blur(rgb, 0.6))

def cloth(n, seed, col, dark):
    t = 0.5 + 0.3 * (fbm(n, n / 5, seed) - 0.5)
    weave = (np.sin(np.mgrid[0:n, 0:n][1] * np.pi * 2 / 3) * 0.5 + 0.5) * 0.06
    rgb = ramp(t + weave, [(0, dark), (1, col)])
    rgb += strokes(n, seed + 5, n * 2, n / 12, n / 100, 0.3, 1.57)[..., None] * 10
    return posterize_soft(blur(rgb, 0.6))

def metal(n, seed, stops, rivets=False):
    t = 0.45 + 0.35 * (fbm(n, n / 4, seed) - 0.5) + 0.2 * (noise(n, n / 40, seed + 1) - 0.5)
    rgb = ramp(t, stops)
    rgb += strokes(n, seed + 3, n * 2, n / 10, n / 120, 0.3, 0.0)[..., None] * 12
    rust = np.clip((fbm(n, n / 10, seed + 5) - 0.68) * 5, 0, 1)
    rgb = rgb * (1 - rust[..., None] * 0.5) + np.array(hexc('6a3c24'), float) * rust[..., None] * 0.5
    return posterize_soft(blur(rgb, 0.6))

def foliage(n, seed, stops):
    F1, F2, ID = voronoi(n, max(3, n // 18), seed, 1.0)
    r = rng(seed + 1)
    leaf = np.clip(1 - F1 / (n / max(3, n // 18) * 0.75), 0, 1)
    per = r.uniform(0, 1, ID.max() + 1)[ID]
    h = blur(leaf, 1.0)
    t = 0.25 + 0.3 * per + 0.5 * light(h, 6) + 0.35 * leaf + 0.15 * (fbm(n, n / 4, seed + 2) - 0.5)
    rgb = ramp(t, stops)
    rgb += (leaf - 0.5)[..., None] * np.array([8, 4, -8])
    return posterize_soft(blur(rgb, 0.6))

def plaster(n, seed, stops):
    t = 0.45 + 0.35 * (fbm(n, n / 3, seed) - 0.5)
    rgb = ramp(t, stops)
    chips = np.clip((fbm(n, n / 14, seed + 2) - 0.78) * 8, 0, 1)
    rgb = rgb * (1 - chips[..., None] * 0.35)
    rgb += strokes(n, seed + 4, n * 3, n / 14, n / 60, 3.2)[..., None] * 9
    return posterize_soft(blur(rgb, 0.8))

def shingles(n, seed, stops, rows=6, gap_col=(40, 30, 32)):
    r = rng(seed)
    yy, xx = np.mgrid[0:n, 0:n].astype(float)
    rowh = n / rows
    ri = np.floor(yy / rowh).astype(int)
    v = (yy % rowh) / rowh
    w = n / 8
    off = (ri % 2) * w / 2
    ci = np.floor((xx + off) / w).astype(int) % 8
    u = ((xx + off) % w) / w
    pid = ri * 9 + ci
    tone = r.uniform(0, 1, pid.max() + 1)[pid]
    rounded = 1 - np.clip((np.abs(u - 0.5) * 2) ** 3 * (v ** 2) * 1.4, 0, 1)
    shade = 0.35 + 0.65 * (1 - v) ** 0.6
    t = 0.25 + 0.35 * tone + 0.35 * shade + 0.15 * (fbm(n, n / 6, seed + 3) - 0.5)
    rgb = ramp(t, stops) * (0.55 + 0.45 * rounded)[..., None]
    edge = (u < 0.04) | (u > 0.96)
    rgb[edge] = rgb[edge] * 0.6 + np.array(gap_col) * 0.4
    rgb += strokes(n, seed + 7, n * 2, n / 16, n / 200, 0.2, 1.57)[..., None] * 9
    return posterize_soft(blur(rgb, 0.6))

def thatch(n, seed, stops):
    t = 0.4 + 0.5 * (norm(blur(rng(seed).standard_normal((n, n)), 0.6, n / 6)) - 0.5) * 1.5
    rows = (np.mgrid[0:n, 0:n][0] % (n / 5)) / (n / 5)
    t += 0.25 * (1 - rows) - 0.12
    return posterize_soft(blur(ramp(t, stops), 0.5))

# -------------------------------------------------------------- palettes
P = {
 'grass':  [(0, hexc('1e2a1a')), (0.35, hexc('2f4225')), (0.65, hexc('46592e')), (0.9, hexc('66733c')), (1, hexc('7c8446'))],
 'dirt':   [(0, hexc('2c2119')), (0.4, hexc('4a3624')), (0.7, hexc('634a32')), (1, hexc('7d6345'))],
 'mud':    [(0, hexc('201914')), (0.45, hexc('35281d')), (0.8, hexc('4c3a29')), (1, hexc('5c4a36'))],
 'cobble': [(0, hexc('33302b')), (0.35, hexc('4f4a42')), (0.65, hexc('686052')), (0.9, hexc('7f735f')), (1, hexc('8e8068'))],
 'crypt':  [(0, hexc('241f2e')), (0.35, hexc('393246')), (0.65, hexc('4e4459')), (0.9, hexc('66596c')), (1, hexc('76687a'))],
 'wood':   [(0, hexc('2a1c14')), (0.4, hexc('4a3221')), (0.75, hexc('684730')), (1, hexc('84603f'))],
 'moss':   [(0, hexc('1f2b18')), (0.5, hexc('3d5228')), (0.85, hexc('5d7036')), (1, hexc('728244'))],
 'gyard':  [(0, hexc('221d1b')), (0.4, hexc('39312b')), (0.75, hexc('4d443a')), (1, hexc('5f5649'))],
 'cliff':  [(0, hexc('2b2f38')), (0.35, hexc('474d58')), (0.65, hexc('646a72')), (0.88, hexc('848a8c')), (1, hexc('9aa09c'))],
}

def crypt_floor(n, seed):
    """Dark flagstone for the crypt. Joints are soft, stones are irregular, and nothing repeats as a pale grid."""
    r = rng(seed)
    cells, cy = 8, 7
    gx, gy = np.meshgrid(np.arange(cells), np.arange(cy))
    px = (gx + 0.5 + r.uniform(-0.92, 0.92, gx.shape) * 0.5) / cells * n
    py = (gy + 0.5 + r.uniform(-0.92, 0.92, gy.shape) * 0.5) / cy * n
    px = (px + (gy % 2) * (n / cells * 0.42)).ravel() % n
    py = py.ravel() % n
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    wx = (fbm(n, n / 5.5, seed + 4) - 0.5) * 36
    wy = (fbm(n, n / 5.5, seed + 6) - 0.5) * 36
    sx = (xx + wx) % n
    sy = (yy + wy) % n
    F1 = np.full((n, n), 1e9, np.float32)
    F2 = np.full((n, n), 1e9, np.float32)
    ID = np.zeros((n, n), np.int32)
    for i in range(len(px)):
        dx = np.abs(sx - px[i]); dx = np.minimum(dx, n - dx)
        dy = np.abs(sy - py[i]); dy = np.minimum(dy, n - dy)
        d = np.sqrt(dx * dx + dy * dy)
        closer = d < F1
        F2 = np.where(closer, F1, np.minimum(F2, d))
        ID = np.where(closer, i, ID)
        F1 = np.where(closer, d, F1)
    cell = n / cells
    edge = np.clip((F2 - F1) / (cell * 0.2), 0, 1)
    edge = blur(edge, 2.1)
    tone = r.uniform(0.28, 0.62, int(ID.max()) + 1)[ID]
    fine = fbm(n, n / 16, seed + 8)
    t = 0.16 + 0.5 * tone * (0.62 + 0.38 * edge) + 0.1 * (fine - 0.5)
    t = np.clip(t + 0.06 * light(blur(edge, 1.4), 1.1), 0, 1)
    stops = [
        (0, hexc('16141e')),
        (0.4, hexc('262433')),
        (0.7, hexc('343246')),
        (0.88, hexc('403e52')),
        (1, hexc('4a4658')),
    ]
    rgb = ramp(t, stops)
    moss_amt = np.clip((1 - edge) * (0.35 + 0.65 * fbm(n, n / 10, seed + 11)) * 0.72, 0, 0.48)
    moss_col = ramp(fbm(n, n / 12, seed + 13), [(0, hexc('1c2820')), (1, hexc('314232'))])
    rgb = rgb * (1 - moss_amt[..., None]) + moss_col * moss_amt[..., None]
    low = blur(rgb, n / 9)
    rgb = rgb - low * 0.65 + low.mean(axis=(0, 1)) * 0.65
    rgb *= 0.9
    return posterize_soft(np.clip(rgb, 0, 255), 12, 0.22)


def ground_set(n=512):
    out = {}
    gr = turf(n, 11, P['grass'])
    # remove large-scale blotches inside the tile: low frequencies repeat every tile and read as a grid.
    # Big soft colour drift belongs in the ground shader (see notes), not in the tile.
    low = blur(gr, n / 10)
    gr = gr - low + low.mean(axis=(0, 1))[None, None, :] * 0.6 + low * 0.4
    out['grass.png'] = gr
    out['dirt.png'] = earth(n, 21, P['dirt'], hexc('6e604e'), 0.16, 0.0, ruts=True)
    out['mud.png'] = earth(n, 31, P['mud'], hexc('544a40'), 0.1, 0.5)
    out['cobble.png'] = stone_blocks(n, 41, 7, P['cobble'], hexc('2e2820'), 0.16, 1.0, moss=0.12)
    out['crypt.png'] = stone_blocks(n, 51, 4, P['crypt'], hexc('1c1822'), 0.08, 0.9, moss=0.06, cracks=0.0)
    out['crypt_floor.png'] = crypt_floor(n, 151)
    out['wood.png'] = planks(n, 61, 5, P['wood'], hexc('1c130e'))
    out['moss.png'] = turf(n, 71, P['moss'], clump=6, blade=0.5)
    out['graveyard_earth.png'] = graveyard_soil(n, 82)
    out['cliff.png'] = rock(n, 91, P['cliff'])
    return out

if __name__ == '__main__' and len(sys.argv) == 1:
    for name, img in ground_set().items():
        print(save(name, img))


# -------------------------------------------------------------- kit atlas (4x4 cells of 128 px, each cell seamless)
ATLAS_ORDER = ['planks', 'timber', 'plaster', 'roof', 'slate', 'stone', 'rock', 'crypt',
               'turf', 'leaf', 'pine', 'iron', 'brass', 'cloth', 'canvas', 'earth']

def atlas_cells(n=256):
    c = {}
    c['planks'] = planks(n, 101, 4, [(0, hexc('4a3424')), (0.5, hexc('7a5a3c')), (1, hexc('a07a52'))], hexc('2a1c14'))
    c['timber'] = norm_rgb_grain(n, 102, [(0, hexc('2e2018')), (0.5, hexc('4c3626')), (1, hexc('6a4c34'))])
    c['plaster'] = plaster(n, 103, [(0, hexc('a89878')), (0.5, hexc('c8b892')), (1, hexc('dccca6'))])
    c['roof'] = thatch(n, 104, [(0, hexc('4a3a24')), (0.45, hexc('86704a')), (0.8, hexc('a89064')), (1, hexc('bca878'))])
    mm = np.clip((fbm(n, n / 5, 1041) - 0.55) * 4, 0, 1)[..., None]
    c['roof'] = c['roof'] * (1 - 0.45 * mm) + np.array(hexc('5e6e3c'), float) * 0.45 * mm
    c['slate'] = shingles(n, 105, [(0, hexc('5a6270')), (0.5, hexc('7c8694')), (1, hexc('a8b2be'))], 6, (48, 54, 64))
    lich = np.clip((fbm(n, n / 6, 1051) - 0.6) * 4, 0, 1)[..., None]
    c['slate'] = c['slate'] * (1 - 0.35 * lich) + np.array(hexc('6a7448'), float) * 0.35 * lich
    c['stone'] = stone_blocks(n, 106, 4, [(0, hexc('6a6052')), (0.5, hexc('9a8e78')), (1, hexc('c0b092'))], hexc('4a4236'), 0.12, 1.0, aspect=0.6, moss=0.08, cracks=0.0)
    c['rock'] = rock(n, 107, [(0, hexc('4c525e')), (0.4, hexc('6c737e')), (0.75, hexc('8a9098')), (1, hexc('a0a6a8'))])
    c['crypt'] = stone_blocks(n, 108, 3, [(0, hexc('4a4058')), (0.5, hexc('6c5e78')), (1, hexc('8e7e96'))], hexc('2c2434'), 0.1, 1.0, aspect=0.6, moss=0.05, cracks=0.0)
    c['turf'] = turf(n, 109, [(0, hexc('3a5228')), (0.5, hexc('5c7a36')), (1, hexc('8a9e4e'))])
    c['leaf'] = foliage(n, 110, [(0, hexc('283e22')), (0.5, hexc('4c6a32')), (1, hexc('7e9450'))])
    c['pine'] = foliage(n, 111, [(0, hexc('1c3428')), (0.5, hexc('2e5038')), (1, hexc('547a4c'))])
    c['iron'] = metal(n, 112, [(0, hexc('34343c')), (0.5, hexc('545862')), (1, hexc('7c828a'))])
    c['brass'] = metal(n, 113, [(0, hexc('6a4e22')), (0.5, hexc('a07c3a')), (1, hexc('d2ac5e'))])
    c['cloth'] = cloth(n, 114, hexc('a63a34'), hexc('5a1c20'))
    c['canvas'] = cloth(n, 115, hexc('e0d2b0'), hexc('a49478'))
    c['earth'] = earth(n, 116, [(0, hexc('3a2c20')), (0.5, hexc('5e4632')), (1, hexc('7e6248'))], hexc('8a7c68'), 0.15)
    return c

def norm_rgb_grain(n, seed, stops):
    r = rng(seed)
    grain = norm(blur(r.standard_normal((n, n)), 0.8, n / 4))
    big = fbm(n, n / 3, seed + 1)
    t = 0.25 + 0.5 * grain * 0.8 + 0.3 * (big - 0.5) + 0.2
    rgb = ramp(t, stops)
    rgb += strokes(n, seed + 3, n * 3, n / 10, n / 200, 0.05, 1.57)[..., None] * 10
    return posterize_soft(blur(rgb, 0.5))

def atlas(path, n=256, cell=128):
    cells = atlas_cells(n)
    A = Image.new('RGB', (cell * 4, cell * 4))
    for i, k in enumerate(ATLAS_ORDER):
        im = Image.fromarray(finish(cells[k])).resize((cell, cell), Image.LANCZOS)
        A.paste(im, ((i % 4) * cell, (i // 4) * cell))
    A.save(path, quality=90, subsampling=0)
    A.save(path.replace('.jpg', '_preview.png'))
    return path

if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'atlas':
    print(atlas(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'models', 'kit_atlas.jpg')))
