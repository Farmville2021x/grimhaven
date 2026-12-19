# Compact procedural PBR maps for the Grimhaven town style test and the Crypt Warden.
# Albedo is sRGB. Normal, roughness, and metalness stay linear. Sizes stay 256 or 512.
import math
import os
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
TEX = os.path.join(ROOT, "client", "textures")
ENV = os.path.join(ROOT, "client", "models", "env")
WARDEN = os.path.join(ROOT, "client", "models")


def fade(t):
    return t * t * (3.0 - 2.0 * t)


def hash2(ix, iy, seed):
    n = np.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453
    return n - np.floor(n)


def value_noise(h, w, scale, seed):
    ys = np.linspace(0, scale, h, endpoint=False)
    xs = np.linspace(0, scale, w, endpoint=False)
    x, y = np.meshgrid(xs, ys)
    x0 = np.floor(x).astype(np.int32)
    y0 = np.floor(y).astype(np.int32)
    fx = fade(x - x0)
    fy = fade(y - y0)
    n00 = hash2(x0, y0, seed)
    n10 = hash2(x0 + 1, y0, seed)
    n01 = hash2(x0, y0 + 1, seed)
    n11 = hash2(x0 + 1, y0 + 1, seed)
    nx0 = n00 * (1 - fx) + n10 * fx
    nx1 = n01 * (1 - fx) + n11 * fx
    return nx0 * (1 - fy) + nx1 * fy


def fbm(h, w, seed, octaves=5, scale=4.0):
    total = np.zeros((h, w), dtype=np.float64)
    amp = 1.0
    norm = 0.0
    s = scale
    for i in range(octaves):
        total += value_noise(h, w, s, seed + i * 19) * amp
        norm += amp
        amp *= 0.5
        s *= 2.03
    return total / norm


def wrap_normal(height, strength=4.0):
    dx = np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)
    dy = np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)
    nx = -dx * strength
    ny = -dy * strength
    nz = np.ones_like(height)
    length = np.sqrt(nx * nx + ny * ny + nz * nz)
    rgb = np.stack([(nx / length) * 0.5 + 0.5, (ny / length) * 0.5 + 0.5, (nz / length) * 0.5 + 0.5], axis=-1)
    return np.clip(rgb * 255.0, 0, 255).astype(np.uint8)


def save_rgb(path, rgb):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB").save(path, optimize=True)


def save_gray(path, gray):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    Image.fromarray(np.clip(gray, 0, 255).astype(np.uint8), "L").save(path, optimize=True)


def lerp(a, b, t):
    return a * (1.0 - t) + b * t


def worley(n, cells, seed):
    rng = np.random.default_rng(seed)
    pts = rng.random((cells, cells, 2))
    yy, xx = np.mgrid[0:n, 0:n]
    fx = xx / n * cells
    fy = yy / n * cells
    ix = np.floor(fx).astype(np.int32)
    iy = np.floor(fy).astype(np.int32)
    d1 = np.full((n, n), 1e9)
    d2 = np.full((n, n), 1e9)
    sid = np.zeros((n, n), dtype=np.int32)
    for oy in (-1, 0, 1):
        for ox in (-1, 0, 1):
            cx = (ix + ox) % cells
            cy = (iy + oy) % cells
            px = (ix + ox) + pts[cy, cx, 0]
            py = (iy + oy) + pts[cy, cx, 1]
            dist = np.sqrt((fx - px) ** 2 + (fy - py) ** 2)
            closer = dist < d1
            d2 = np.where(closer, d1, np.minimum(d2, dist))
            sid = np.where(closer, cy * cells + cx, sid)
            d1 = np.where(closer, dist, d1)
    return d1, d2, sid


def cobble_maps(n=512, seed=11):
    # Irregular worn setts from two warped Voronoi fields so the repeat is harder to read.
    warp = (fbm(n, n, seed, 4, 3.4) - 0.5) * 0.08
    d1, d2, sid = worley(n, 9, seed)
    e1, e2, sid2 = worley(n, 14, seed + 17)
    edge = np.clip((d2 - d1) * 6.4, 0.0, 1.0)
    edge2 = np.clip((e2 - e1) * 8.0, 0.0, 1.0)
    mix_mask = fbm(n, n, seed + 19, 3, 2.6)
    edge = np.where(mix_mask > 0.52, edge, edge2)
    sid = np.where(mix_mask > 0.52, sid, sid2 + 80)
    joint = 1.0 - edge
    tone = hash2(sid, sid * 3 + 2, seed)
    grit = fbm(n, n, seed + 21, 5, 16.0)
    crack = np.clip((fbm(n, n, seed + 30, 4, 8.0) - 0.64) * 4.2, 0.0, 1.0)
    wet = np.clip((fbm(n, n, seed + 40, 4, 3.2) - 0.46) * 2.2, 0.0, 1.0)
    mud = np.clip((fbm(n, n, seed + 50, 4, 4.4) - 0.52) * 2.4, 0.0, 1.0)
    wear = np.clip((fbm(n, n, seed + 55, 3, 2.2) - 0.4) * 1.4, 0.0, 1.0)
    base = np.stack(
        [
            62 + tone * 26 + grit * 18 + wear * 8,
            60 + tone * 22 + grit * 15 + wear * 6,
            56 + tone * 18 + grit * 13,
        ],
        axis=-1,
    )
    mortar = np.stack([30 + grit * 10 + warp * 40, 26 + grit * 8, 20 + grit * 6], axis=-1)
    albedo = lerp(base, mortar, np.clip(joint * 1.15, 0, 1)[..., None])
    albedo = lerp(albedo, albedo * 0.52, crack[..., None] * 0.5)
    mud_col = np.stack([46 + grit * 12, 34 + grit * 8, 22 + grit * 6], axis=-1)
    albedo = lerp(albedo, mud_col, (mud * (0.45 + joint * 0.7))[..., None] * 0.82)
    grit_patch = np.clip((fbm(n, n, seed + 61, 4, 7.0) - 0.58) * 2.2, 0, 1)
    albedo = lerp(albedo, albedo * np.array([0.82, 0.78, 0.72]), grit_patch[..., None] * 0.35)
    albedo = lerp(albedo, albedo * np.array([0.7, 0.76, 0.82]), wet[..., None] * 0.4)
    height = edge * 0.78 + grit * 0.16 - crack * 0.2 - mud * 0.1
    rough = 0.58 + joint * 0.24 + grit * 0.12 + mud * 0.1 - wet * 0.3
    return albedo, height, np.clip(rough, 0.26, 0.96)


def mud_maps(n=512, seed=21):
    grit = fbm(n, n, seed, 6, 8.0)
    wet = fbm(n, n, seed + 4, 4, 3.0)
    rut = fbm(n, n, seed + 8, 4, 6.0)
    pebble = np.clip((fbm(n, n, seed + 12, 3, 22.0) - 0.72) * 5.0, 0.0, 1.0)
    albedo = np.stack(
        [
            38 + grit * 22 + rut * 8,
            28 + grit * 14 + rut * 5,
            18 + grit * 10,
        ],
        axis=-1,
    )
    wet_col = albedo * np.array([0.62, 0.68, 0.74])
    albedo = lerp(albedo, wet_col, np.clip((wet - 0.42) * 1.8, 0, 1)[..., None])
    stone = np.stack([70 + grit * 18, 68 + grit * 16, 64 + grit * 14], axis=-1)
    albedo = lerp(albedo, stone, pebble[..., None] * 0.7)
    height = grit * 0.45 + pebble * 0.4 - wet * 0.12
    rough = 0.78 + grit * 0.12 - wet * 0.34 + pebble * 0.05
    return albedo, height, np.clip(rough, 0.32, 0.97)


def stone_maps(n=256, seed=31):
    grit = fbm(n, n, seed, 6, 7.0)
    blot = fbm(n, n, seed + 2, 4, 3.0)
    crack = np.clip((fbm(n, n, seed + 6, 4, 10.0) - 0.64) * 4.5, 0, 1)
    soot = np.clip((fbm(n, n, seed + 9, 3, 2.4) - 0.5) * 1.6, 0, 1)
    d1, d2, sid = worley(n, 7, seed + 4)
    face = np.clip((d2 - d1) * 6.0, 0, 1)
    tone = hash2(sid, sid + 1, seed)
    albedo = np.stack(
        [
            64 + grit * 22 + blot * 10 + tone * 18 * face,
            60 + grit * 18 + blot * 8 + tone * 14 * face,
            54 + grit * 16 + blot * 6 + tone * 12 * face,
        ],
        axis=-1,
    )
    albedo = lerp(albedo, albedo * 0.55, (1.0 - face)[..., None] * 0.55)
    albedo = lerp(albedo, albedo * 0.45, crack[..., None] * 0.7)
    albedo = lerp(albedo, np.stack([36 + grit * 8, 34 + grit * 7, 32 + grit * 6], -1), soot[..., None] * 0.4)
    height = grit * 0.55 + blot * 0.2 - crack * 0.35
    rough = 0.74 + grit * 0.16 + crack * 0.08 - blot * 0.05
    return albedo, height, np.clip(rough, 0.55, 0.96)


def oak_maps(n=256, seed=41):
    yy, xx = np.mgrid[0:n, 0:n]
    grain = np.sin((xx * 0.085) + fbm(n, n, seed, 4, 4.0) * 7.0)
    fine = fbm(n, n, seed + 3, 5, 16.0)
    split = np.clip((fbm(n, n, seed + 7, 3, 5.0) - 0.7) * 5.0, 0, 1)
    albedo = np.stack(
        [
            52 + grain * 10 + fine * 14,
            36 + grain * 7 + fine * 10,
            22 + grain * 4 + fine * 6,
        ],
        axis=-1,
    )
    albedo = lerp(albedo, albedo * 0.5, split[..., None] * 0.65)
    height = grain * 0.18 + fine * 0.35 - split * 0.3
    rough = 0.7 + fine * 0.16 + split * 0.1
    return albedo, height, np.clip(rough, 0.52, 0.95)


def slate_maps(n=256, seed=51):
    yy, xx = np.mgrid[0:n, 0:n]
    warp = (fbm(n, n, seed, 3, 4.0) - 0.5) * 6.0
    row_h = 16.0 + (hash2(np.floor((yy + warp) / 16.0), 0, seed) * 5.0)
    row = np.floor((yy + warp) / 17.5)
    shift = hash2(row, 1, seed + 2) * 18.0
    width = 26.0 + hash2(row, 2, seed + 3) * 10.0
    col = np.floor((xx + shift + warp) / width)
    tone = hash2(col, row, seed)
    local_y = ((yy + warp) % 17.5) / 17.5
    local_x = ((xx + shift + warp) % width) / width
    joint = np.clip(1.0 - np.minimum(np.minimum(local_x, 1 - local_x), np.minimum(local_y, 1 - local_y)) * 7.0, 0, 1)
    grit = fbm(n, n, seed + 2, 5, 14.0)
    moss = np.clip((fbm(n, n, seed + 5, 3, 4.0) - 0.62) * 3.0, 0, 1)
    chip = np.clip((fbm(n, n, seed + 8, 4, 11.0) - 0.7) * 4.0, 0, 1)
    albedo = np.stack(
        [
            32 + tone * 12 + grit * 8,
            34 + tone * 12 + grit * 8,
            38 + tone * 12 + grit * 8,
        ],
        axis=-1,
    )
    albedo = lerp(albedo, np.stack([20 + grit * 6, 22 + grit * 6, 24 + grit * 6], -1), joint[..., None] * 0.8)
    albedo = lerp(albedo, np.stack([36 + grit * 8, 46 + grit * 8, 30 + grit * 6], -1), moss[..., None] * 0.32)
    albedo = lerp(albedo, albedo * 0.7, chip[..., None] * 0.4)
    height = (1.0 - joint) * 0.72 + grit * 0.14 - chip * 0.12 + row_h * 0.0
    rough = 0.56 + grit * 0.18 + joint * 0.16 + moss * 0.1
    return albedo, height, np.clip(rough, 0.42, 0.92)


def thatch_maps(n=256, seed=61):
    yy, xx = np.mgrid[0:n, 0:n]
    straw = np.sin(xx * 0.55 + fbm(n, n, seed, 3, 6.0) * 4.0)
    layer = np.sin(yy * 0.22)
    grit = fbm(n, n, seed + 2, 5, 12.0)
    albedo = np.stack(
        [
            78 + straw * 12 + grit * 16 + layer * 6,
            62 + straw * 8 + grit * 12,
            34 + straw * 4 + grit * 8,
        ],
        axis=-1,
    )
    height = straw * 0.2 + grit * 0.4 + layer * 0.1
    rough = 0.82 + grit * 0.12
    return albedo, height, np.clip(rough, 0.7, 0.97)


def iron_maps(n=256, seed=71):
    # Pitted wrought iron. No regular hatch or sine-wave scratches.
    grit = fbm(n, n, seed, 6, 10.0)
    pit = np.clip((fbm(n, n, seed + 3, 4, 16.0) - 0.58) * 3.5, 0, 1)
    rust = np.clip((fbm(n, n, seed + 6, 4, 4.5) - 0.52) * 2.6, 0, 1)
    scratch = np.clip((fbm(n, n, seed + 11, 4, 18.0) - 0.7) * 2.4, 0, 1)
    hammer = np.clip((fbm(n, n, seed + 14, 4, 11.0) - 0.42) * 1.8, 0, 1)
    albedo = np.stack(
        [
            58 + grit * 18 + hammer * 10 + scratch * 16,
            60 + grit * 16 + hammer * 9 + scratch * 14,
            64 + grit * 16 + hammer * 8 + scratch * 12,
        ],
        axis=-1,
    )
    rust_col = np.stack([92 + grit * 20, 48 + grit * 10, 26 + grit * 6], -1)
    albedo = lerp(albedo, rust_col, rust[..., None] * 0.55)
    albedo = lerp(albedo, albedo * 0.62, pit[..., None] * 0.45)
    height = grit * 0.22 + hammer * 0.18 - pit * 0.42 + scratch * 0.08 - rust * 0.06
    rough = 0.42 + grit * 0.16 + pit * 0.3 + rust * 0.28 - scratch * 0.1 - hammer * 0.08
    metal = 0.9 - rust * 0.4 - pit * 0.12
    return albedo, height, np.clip(rough, 0.25, 0.88), np.clip(metal, 0.35, 0.96)


def steel_maps(n=512, seed=191):
    grit = fbm(n, n, seed, 6, 12.0)
    hammer = fbm(n, n, seed + 2, 4, 7.0)
    pit = np.clip((fbm(n, n, seed + 4, 5, 18.0) - 0.6) * 3.2, 0, 1)
    rust = np.clip((fbm(n, n, seed + 7, 4, 5.0) - 0.58) * 2.4, 0, 1)
    scratch = np.clip((fbm(n, n, seed + 9, 3, 26.0) - 0.76) * 5.0, 0, 1)
    # Grounded forged iron, not pitch black. Worn ridges sit lighter so highlights read.
    base = 62 + hammer * 28 + grit * 14 + scratch * 18
    albedo = np.stack([base, base + 2, base + 6], axis=-1)
    albedo = lerp(albedo, np.stack([88 + grit * 10, 52 + grit * 8, 30 + grit * 6], -1), rust[..., None] * 0.45)
    albedo = lerp(albedo, albedo * 0.7, pit[..., None] * 0.4)
    height = hammer * 0.35 + grit * 0.15 - pit * 0.4 + scratch * 0.1
    # Worn edges and ridges stay smoother so steel catches a highlight; pits stay rough.
    rough = 0.72 - hammer * 0.38 + pit * 0.22 + rust * 0.12 - scratch * 0.08
    metal = 0.86 + hammer * 0.04 - rust * 0.28 - pit * 0.08
    write_set("warden_iron", albedo, height, np.clip(rough, 0.25, 0.85), np.clip(metal, 0.55, 0.92), folder=os.path.join(TEX, "warden"))
    return albedo, height, rough, metal


def mail_maps(n=512, seed=211):
    yy, xx = np.mgrid[0:n, 0:n]
    ring = np.sin(xx * 0.55) * np.sin(yy * 0.55 + (xx // 12) * 0.4)
    ring = np.clip(ring, 0, 1)
    grit = fbm(n, n, seed, 5, 14.0)
    rust = np.clip((fbm(n, n, seed + 3, 3, 4.0) - 0.5) * 1.8, 0, 1)
    albedo = np.stack(
        [
            54 + ring * 22 + grit * 10,
            56 + ring * 20 + grit * 9,
            60 + ring * 18 + grit * 8,
        ],
        axis=-1,
    )
    albedo = lerp(albedo, np.stack([86 + grit * 8, 48 + grit * 6, 28 + grit * 4], -1), rust[..., None] * 0.4)
    height = ring * 0.55 + grit * 0.12
    rough = 0.48 + (1.0 - ring) * 0.22 + rust * 0.15
    metal = 0.8 - rust * 0.25
    write_set("warden_mail", albedo, height, np.clip(rough, 0.35, 0.85), np.clip(metal, 0.45, 0.9), folder=os.path.join(TEX, "warden"))


def leather_maps(n=512, seed=221):
    grit = fbm(n, n, seed, 5, 9.0)
    crack = np.clip((fbm(n, n, seed + 2, 4, 11.0) - 0.66) * 4.0, 0, 1)
    albedo = np.stack(
        [
            58 + grit * 16,
            40 + grit * 12,
            26 + grit * 8,
        ],
        axis=-1,
    )
    albedo = lerp(albedo, albedo * 0.55, crack[..., None] * 0.6)
    height = grit * 0.3 - crack * 0.25
    rough = 0.7 + grit * 0.16
    write_set("warden_leather", albedo, height, np.clip(rough, 0.62, 0.94), folder=os.path.join(TEX, "warden"))


def linen_maps(n=256, seed=81):
    yy, xx = np.mgrid[0:n, 0:n]
    weave = (np.sin(xx * 0.9) * np.sin(yy * 0.9)) * 0.5 + 0.5
    grit = fbm(n, n, seed, 5, 8.0)
    stain = np.clip((fbm(n, n, seed + 4, 3, 3.0) - 0.45) * 1.8, 0, 1)
    albedo = np.stack(
        [
            46 + weave * 8 + grit * 10,
            40 + weave * 6 + grit * 8,
            34 + weave * 5 + grit * 6,
        ],
        axis=-1,
    )
    albedo = lerp(albedo, np.stack([32 + grit * 8, 24 + grit * 6, 16 + grit * 4], -1), stain[..., None] * 0.55)
    height = weave * 0.25 + grit * 0.2
    rough = 0.84 + grit * 0.1
    return albedo, height, np.clip(rough, 0.72, 0.97)


def plaster_maps(n=256, seed=91):
    grit = fbm(n, n, seed, 5, 6.0)
    crack = np.clip((fbm(n, n, seed + 3, 4, 9.0) - 0.66) * 4.0, 0, 1)
    soot = np.clip((fbm(n, n, seed + 6, 3, 2.2) - 0.48) * 1.7, 0, 1)
    albedo = np.stack(
        [
            62 + grit * 12,
            54 + grit * 10,
            44 + grit * 8,
        ],
        axis=-1,
    )
    albedo = lerp(albedo, albedo * 0.4, crack[..., None] * 0.7)
    albedo = lerp(albedo, np.stack([40 + grit * 8, 36 + grit * 6, 30 + grit * 5], -1), soot[..., None] * 0.45)
    height = grit * 0.3 - crack * 0.35
    rough = 0.8 + grit * 0.12
    return albedo, height, np.clip(rough, 0.68, 0.96)


def write_set(prefix, albedo, height, rough, metal=None, folder=TEX):
    save_rgb(os.path.join(folder, f"{prefix}_albedo.png"), albedo)
    save_rgb(os.path.join(folder, f"{prefix}_normal.png"), wrap_normal(height, 5.2))
    save_gray(os.path.join(folder, f"{prefix}_rough.png"), rough * 255.0)
    if metal is not None:
        save_gray(os.path.join(folder, f"{prefix}_metal.png"), metal * 255.0)


def town_atlas(n=512):
    # Same 4x4 layout as kit_atlas.jpg so shared town props keep their UVs.
    cell = n // 4
    order = [
        ("planks", oak_maps),
        ("timber", oak_maps),
        ("plaster", plaster_maps),
        ("roof", thatch_maps),
        ("slate", slate_maps),
        ("stone", stone_maps),
        ("rock", stone_maps),
        ("crypt", stone_maps),
        ("turf", mud_maps),
        ("leaf", None),
        ("pine", None),
        ("iron", iron_maps),
        ("brass", iron_maps),
        ("cloth", linen_maps),
        ("canvas", linen_maps),
        ("earth", mud_maps),
    ]
    atlas = np.zeros((n, n, 3), dtype=np.float64)
    normal = np.zeros((n, n, 3), dtype=np.float64)
    rough = np.zeros((n, n), dtype=np.float64)
    for i, (name, fn) in enumerate(order):
        r, c = divmod(i, 4)
        y0, x0 = r * cell, c * cell
        if name in ("leaf", "pine"):
            grit = fbm(cell, cell, 100 + i, 5, 8.0)
            albedo = np.stack([28 + grit * 16, 36 + grit * 18, 22 + grit * 10], -1)
            height = grit
            rg = np.full((cell, cell), 0.88)
        elif name == "iron" or name == "brass":
            albedo, height, rg, _metal = iron_maps(cell, 70 + i)
            if name == "brass":
                albedo = albedo * np.array([1.15, 0.95, 0.55])
        else:
            albedo, height, rg = fn(cell, 20 + i * 3)
        atlas[y0 : y0 + cell, x0 : x0 + cell] = albedo
        normal[y0 : y0 + cell, x0 : x0 + cell] = wrap_normal(height, 4.6)
        rough[y0 : y0 + cell, x0 : x0 + cell] = rg
    save_rgb(os.path.join(ENV, "kit_atlas_town.jpg"), atlas)
    save_rgb(os.path.join(ENV, "kit_atlas_town_n.png"), normal)
    save_gray(os.path.join(ENV, "kit_atlas_town_r.png"), rough * 255.0)


def main():
    os.makedirs(TEX, exist_ok=True)
    albedo, height, rough = cobble_maps()
    write_set("town_cobble", albedo, height, rough)
    albedo, height, rough = mud_maps()
    write_set("town_mud", albedo, height, rough)
    albedo, height, rough = stone_maps()
    write_set("town_stone", albedo, height, rough)
    albedo, height, rough = oak_maps()
    write_set("town_oak", albedo, height, rough)
    albedo, height, rough = slate_maps()
    write_set("town_slate", albedo, height, rough)
    albedo, height, rough = thatch_maps()
    write_set("town_thatch", albedo, height, rough)
    albedo, height, rough, metal = iron_maps()
    write_set("town_iron", albedo, height, rough, metal)
    albedo, height, rough = linen_maps()
    write_set("town_linen", albedo, height, rough)
    albedo, height, rough = plaster_maps()
    write_set("town_plaster", albedo, height, rough)
    steel_maps(512)
    mail_maps(512)
    albedo, height, rough = linen_maps(512, 181)
    # Mud and soot gather toward the lower hem of the cloth maps.
    yy = np.linspace(0, 1, albedo.shape[0])[:, None]
    hem = np.clip((yy - 0.55) * 1.8, 0, 1)
    albedo = lerp(albedo, albedo * np.array([0.72, 0.66, 0.58]), hem[..., None] * 0.55)
    write_set("warden_linen", albedo, height, rough, folder=os.path.join(TEX, "warden"))
    leather_maps(512)
    town_atlas()
    print("wrote gritty PBR maps")


if __name__ == "__main__":
    main()
