# Pack CC0 2K photo-scanned Grimhaven Town PBR maps.
# Sources stay outside the repo. Run after the maps are in /tmp/cc0-town/ph2k.
import os
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.environ.get("PHOTO_SRC", "/tmp/cc0-town/ph2k")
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


def write_set(name, albedo, normal, rough, ao, height):
    save_jpg(os.path.join(TEX, f"{name}_albedo.jpg"), albedo, 86)
    save_jpg(os.path.join(TEX, f"{name}_normal.jpg"), normal, 88)
    save_png(os.path.join(TEX, f"{name}_rough.png"), rough[:, :, 0] if rough.ndim == 3 else rough, "L")
    save_png(os.path.join(TEX, f"{name}_ao.png"), ao[:, :, 0] if ao.ndim == 3 else ao, "L")
    save_png(os.path.join(TEX, f"{name}_height.png"), height[:, :, 0] if height.ndim == 3 else height, "L")


def maps(stem, size):
    return (
        load(os.path.join(SRC, f"{stem}_diff_2k.jpg"), size),
        load(os.path.join(SRC, f"{stem}_nor_gl_2k.jpg"), size),
        load(os.path.join(SRC, f"{stem}_rough_2k.jpg"), size),
        load(os.path.join(SRC, f"{stem}_ao_2k.jpg"), size),
        load(os.path.join(SRC, f"{stem}_disp_2k.jpg"), size),
    )


def main():
    cobble_a = maps("cobblestone_floor_03", 1024)
    cobble_b = maps("mossy_cobblestone", 1024)
    cobble_c = maps("medieval_blocks_06", 1024)
    cobble = grade(cobble_a[0] * 0.52 + cobble_b[0] * 0.30 + cobble_c[0] * 0.18, np.array([0.58, 0.60, 0.56]), -8)
    cobble_n = cobble_a[1] * 0.55 + cobble_b[1] * 0.45
    cobble_r = np.clip(cobble_a[2] * 0.62 + cobble_b[2] * 0.38, 28, 220)
    cobble_ao = np.clip(cobble_a[3] * 0.58 + cobble_b[3] * 0.42, 16, 255)
    cobble_h = cobble_a[4] * 0.6 + cobble_b[4] * 0.4

    dirt_a = maps("muddy_tracks", 1024)
    dirt_b = maps("stony_dirt_path", 1024)
    dirt_c = maps("brown_mud_02", 1024)
    dirt = grade(dirt_a[0] * 0.48 + dirt_b[0] * 0.32 + dirt_c[0] * 0.20, np.array([0.70, 0.58, 0.44]), -4)
    dirt_n = dirt_a[1] * 0.55 + dirt_b[1] * 0.45
    dirt_r = np.clip(dirt_a[2] * 0.5 + dirt_b[2] * 0.3 + dirt_c[2] * 0.2, 22, 210)
    dirt_ao = np.clip(dirt_a[3] * 0.55 + dirt_b[3] * 0.45, 16, 255)
    dirt_h = dirt_a[4] * 0.55 + dirt_b[4] * 0.45

    earth_a = maps("brown_mud_leaves_01", 1024)
    earth_b = maps("forest_ground_04", 1024)
    earth_c = maps("grassy_cobblestone", 1024)
    earth = grade(earth_a[0] * 0.46 + earth_b[0] * 0.34 + earth_c[0] * 0.20, np.array([0.50, 0.54, 0.42]), -10)
    earth_n = earth_a[1] * 0.55 + earth_b[1] * 0.45
    earth_r = np.clip(earth_a[2] * 0.58 + earth_b[2] * 0.42, 28, 220)
    earth_ao = np.clip(earth_a[3] * 0.55 + earth_b[3] * 0.45, 16, 255)
    earth_h = earth_a[4] * 0.55 + earth_b[4] * 0.45

    cobble_hi = maps("cobblestone_floor_03", 2048)
    dirt_hi = maps("muddy_tracks", 2048)
    earth_hi = maps("brown_mud_leaves_01", 2048)
    write_set("town_cobble", grade(cobble_hi[0], np.array([0.58, 0.60, 0.56]), -8), cobble_hi[1], cobble_r, cobble_ao, cobble_h)
    write_set("town_dirt", grade(dirt_hi[0], np.array([0.70, 0.58, 0.44]), -4), dirt_hi[1], dirt_r, dirt_ao, dirt_h)
    write_set("town_earth", grade(earth_hi[0], np.array([0.50, 0.54, 0.42]), -10), earth_hi[1], earth_r, earth_ao, earth_h)
    # Keep the older mud filenames pointed at the packed dirt maps.
    write_set("town_mud", grade(dirt_hi[0], np.array([0.70, 0.58, 0.44]), -4), dirt_hi[1], dirt_r, dirt_ao, dirt_h)
    print("wrote 2K photo town ground maps")


if __name__ == "__main__":
    main()
