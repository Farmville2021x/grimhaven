# Pack CC0 2K photo-scanned Drowned Mill PBR maps.
# Sources stay outside the repo. Run after the maps are in /tmp/cc0-mill/ph2k.
import os
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.environ.get("PHOTO_SRC", "/tmp/cc0-mill/ph2k")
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
    mud_a = maps("brown_mud_02", 2048)
    mud_b = maps("mud_forest", 2048)
    mud_c = maps("muddy_tracks", 2048)
    mud = grade(blend([mud_a[0], mud_b[0], mud_c[0]], [0.46, 0.32, 0.22]), np.array([0.62, 0.52, 0.40]), -6)
    mud_n = blend([mud_a[1], mud_b[1], mud_c[1]], [0.48, 0.30, 0.22])
    mud_r = np.clip(blend([mud_a[2], mud_b[2], mud_c[2]], [0.42, 0.34, 0.24]), 12, 170)
    mud_ao = np.clip(blend([mud_a[3], mud_b[3], mud_c[3]], [0.46, 0.32, 0.22]), 12, 255)
    mud_h = blend([mud_a[4], mud_b[4], mud_c[4]], [0.46, 0.32, 0.22])

    moss_a = maps("mossy_rock", 2048)
    moss_b = maps("forest_ground_04", 2048)
    moss_c = maps("brown_mud_leaves_01", 2048)
    moss = grade(blend([moss_a[0], moss_b[0], moss_c[0]], [0.48, 0.30, 0.22]), np.array([0.46, 0.52, 0.40]), -8)
    moss_n = blend([moss_a[1], moss_b[1], moss_c[1]], [0.50, 0.28, 0.22])
    moss_r = np.clip(blend([moss_a[2], moss_b[2], moss_c[2]], [0.46, 0.30, 0.24]), 18, 210)
    moss_ao = np.clip(blend([moss_a[3], moss_b[3], moss_c[3]], [0.48, 0.30, 0.22]), 12, 255)
    moss_h = blend([moss_a[4], moss_b[4], moss_c[4]], [0.48, 0.30, 0.22])

    plank_a = maps("wood_planks_dirt", 2048)
    plank_b = maps("weathered_plank_siding", 2048)
    plank = grade(blend([plank_a[0], plank_b[0]], [0.62, 0.38]), np.array([0.58, 0.48, 0.36]), -8)
    plank_n = blend([plank_a[1], plank_b[1]], [0.64, 0.36])
    plank_r = np.clip(blend([plank_a[2], plank_b[2]], [0.58, 0.42]), 22, 200)
    plank_ao = np.clip(blend([plank_a[3], plank_b[3]], [0.60, 0.40]), 12, 255)
    plank_h = blend([plank_a[4], plank_b[4]], [0.62, 0.38])

    water_src = maps("mossy_rock", 2048)
    water = grade(water_src[0], np.array([0.10, 0.16, 0.18]), 8)
    water_n = water_src[1]
    water_r = np.clip(water_src[2] * 0.18, 6, 48)
    water_ao = np.clip(water_src[3] * 0.55 + 40, 20, 180)
    water_h = water_src[4] * 0.35

    write_set("mill_mud", mud, mud_n, mud_r, mud_ao, mud_h)
    write_set("mill_moss", moss, moss_n, moss_r, moss_ao, moss_h)
    write_set("mill_plank", plank, plank_n, plank_r, plank_ao, plank_h)
    write_set("mill_water", water, water_n, water_r, water_ao, water_h)
    print("wrote 2K photo mill maps")


if __name__ == "__main__":
    main()
