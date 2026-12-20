# Pack CC0 2K photo-scanned Crypt of the Warden PBR maps.
# Sources stay outside the repo. Run after the maps are in /tmp/cc0-crypt/ph2k.
import os
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.environ.get("PHOTO_SRC", "/tmp/cc0-crypt/ph2k")
TEX = os.path.join(ROOT, "client", "textures")


def load(path, size):
    img = Image.open(path).convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
    return np.asarray(img).astype(np.float64)


def save_jpg(path, rgb, quality=86):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB").save(path, quality=quality, optimize=True)


def save_png(path, arr, mode="RGB"):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode).save(path, optimize=True)


def grade(rgb, mul, add=0):
    return np.clip(rgb * mul + add, 0, 255)


def write_set(name, albedo, normal, rough, ao, height, albedo_size=2048, aux_size=1024):
    if albedo.shape[0] != albedo_size:
        albedo = np.asarray(Image.fromarray(np.clip(albedo, 0, 255).astype(np.uint8)).resize((albedo_size, albedo_size), Image.Resampling.LANCZOS)).astype(np.float64)
    if normal.shape[0] != albedo_size:
        normal = np.asarray(Image.fromarray(np.clip(normal, 0, 255).astype(np.uint8)).resize((albedo_size, albedo_size), Image.Resampling.LANCZOS)).astype(np.float64)
    save_jpg(os.path.join(TEX, f"{name}_albedo.jpg"), albedo, 86)
    save_jpg(os.path.join(TEX, f"{name}_normal.jpg"), normal, 88)
    for suffix, data, mode in (
        ("rough", rough, "L"),
        ("ao", ao, "L"),
        ("height", height, "L"),
    ):
        plane = data[:, :, 0] if data.ndim == 3 else data
        if plane.shape[0] != aux_size:
            plane = np.asarray(Image.fromarray(np.clip(plane, 0, 255).astype(np.uint8), "L").resize((aux_size, aux_size), Image.Resampling.LANCZOS)).astype(np.float64)
        save_png(os.path.join(TEX, f"{name}_{suffix}.png"), plane, mode)


def maps(stem, size):
    return (
        load(os.path.join(SRC, f"{stem}_diff_2k.jpg"), size),
        load(os.path.join(SRC, f"{stem}_nor_gl_2k.jpg"), size),
        load(os.path.join(SRC, f"{stem}_rough_2k.jpg"), size),
        load(os.path.join(SRC, f"{stem}_ao_2k.jpg"), size),
        load(os.path.join(SRC, f"{stem}_disp_2k.jpg"), size),
    )


def blend(parts, weights):
    acc = None
    for part, weight in zip(parts, weights):
        acc = part * weight if acc is None else acc + part * weight
    return acc


def main():
    flag_a = maps("rock_tile_floor_02", 2048)
    flag_b = maps("stone_floor", 2048)
    flag_c = maps("monastery_stone_floor", 2048)
    flag_d = maps("mossy_cobblestone", 2048)
    flag = grade(blend([flag_a[0], flag_b[0], flag_c[0], flag_d[0]], [0.38, 0.28, 0.22, 0.12]), np.array([0.78, 0.80, 0.82]), -2)
    flag_n = blend([flag_a[1], flag_b[1], flag_c[1]], [0.46, 0.32, 0.22])
    flag_r = np.clip(blend([flag_a[2], flag_b[2], flag_d[2]], [0.42, 0.34, 0.24]), 18, 230)
    flag_ao = np.clip(blend([flag_a[3], flag_b[3], flag_c[3]], [0.40, 0.34, 0.26]), 12, 255)
    flag_h = blend([flag_a[4], flag_b[4], flag_c[4]], [0.42, 0.34, 0.24])

    mortar_a = maps("brown_mud_02", 2048)
    mortar_b = maps("mossy_cobblestone", 2048)
    mortar = grade(blend([mortar_a[0], mortar_b[0]], [0.62, 0.38]), np.array([0.58, 0.60, 0.56]), -2)
    mortar_n = blend([mortar_a[1], mortar_b[1]], [0.58, 0.42])
    mortar_r = np.clip(blend([mortar_a[2], mortar_b[2]], [0.55, 0.45]), 22, 240)
    mortar_ao = np.clip(blend([mortar_a[3], mortar_b[3]], [0.52, 0.48]), 10, 255)
    mortar_h = blend([mortar_a[4], mortar_b[4]], [0.55, 0.45])

    wall_a = maps("stone_wall", 2048)
    wall_b = maps("medieval_blocks_05", 2048)
    wall = grade(blend([wall_a[0], wall_b[0]], [0.58, 0.42]), np.array([0.56, 0.60, 0.66]), -8)
    lum = wall.mean(axis=2, keepdims=True)
    wall = np.clip(lum * 0.55 + wall * 0.45, 0, 255)
    wall_n = blend([wall_a[1], wall_b[1]], [0.58, 0.42])
    wall_r = np.clip(blend([wall_a[2], wall_b[2]], [0.55, 0.45]), 20, 230)
    wall_ao = np.clip(blend([wall_a[3], wall_b[3]], [0.55, 0.45]), 10, 255)
    wall_h = blend([wall_a[4], wall_b[4]], [0.55, 0.45])

    moss_a = maps("mossy_cobblestone", 2048)
    moss_b = maps("stone_wall", 2048)
    moss = grade(blend([moss_a[0], moss_b[0]], [0.62, 0.38]), np.array([0.52, 0.56, 0.48]), -6)
    moss_lum = moss.mean(axis=2, keepdims=True)
    moss = np.clip(moss_lum * 0.4 + moss * 0.6, 0, 255)
    moss_n = blend([moss_a[1], moss_b[1]], [0.62, 0.38])
    moss_r = np.clip(blend([moss_a[2], moss_b[2]], [0.58, 0.42]), 24, 240)
    moss_ao = np.clip(blend([moss_a[3], moss_b[3]], [0.58, 0.42]), 8, 255)
    moss_h = blend([moss_a[4], moss_b[4]], [0.60, 0.40])

    write_set("crypt_flag", flag, flag_n, flag_r, flag_ao, flag_h)
    write_set("crypt_mortar", mortar, mortar_n, mortar_r, mortar_ao, mortar_h)
    write_set("crypt_wall", wall, wall_n, wall_r, wall_ao, wall_h)
    write_set("crypt_moss", moss, moss_n, moss_r, moss_ao, moss_h)
    print("wrote 2K photo crypt ground and wall maps")


if __name__ == "__main__":
    main()
