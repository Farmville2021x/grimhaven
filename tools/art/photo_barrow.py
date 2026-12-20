# Pack CC0 2K photo-scanned Barrow Downs PBR maps.
# Sources stay outside the repo. Run after the maps are in /tmp/cc0-barrow/ph2k.
import os
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.environ.get("PHOTO_SRC", "/tmp/cc0-barrow/ph2k")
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


def write_set(name, rough, ao, height, albedo, normal):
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
    heath = maps("forest_ground_05", 1024)
    litter = maps("brown_mud_leaves_01", 1024)
    moss_src = maps("mossy_rock", 1024)
    earth = grade(heath[0] * 0.46 + litter[0] * 0.30 + moss_src[0] * 0.24, np.array([0.52, 0.56, 0.48]), -4)
    earth_n = heath[1] * 0.48 + litter[1] * 0.28 + moss_src[1] * 0.24
    earth_r = np.clip(heath[2] * 0.48 + litter[2] * 0.28 + moss_src[2] * 0.24, 28, 220)
    earth_ao = np.clip(heath[3] * 0.48 + litter[3] * 0.28 + moss_src[3] * 0.24, 16, 255)
    earth_h = heath[4] * 0.46 + litter[4] * 0.30 + moss_src[4] * 0.24

    mud_a = maps("mud_forest", 1024)
    mud_b = maps("brown_mud_02", 1024)
    path = grade(mud_a[0] * 0.62 + mud_b[0] * 0.38, np.array([0.70, 0.58, 0.44]), -4)
    path_n = mud_a[1] * 0.62 + mud_b[1] * 0.38
    path_r = np.clip(mud_a[2] * 0.50 + mud_b[2] * 0.50, 16, 190)
    path_ao = np.clip(mud_a[3] * 0.55 + mud_b[3] * 0.45, 16, 255)
    path_h = mud_a[4] * 0.62 + mud_b[4] * 0.38

    moss = grade(moss_src[0] * 0.68 + heath[0] * 0.32, np.array([0.48, 0.54, 0.44]), -6)
    moss_n = moss_src[1] * 0.68 + heath[1] * 0.32
    moss_r = np.clip(moss_src[2] * 0.64 + heath[2] * 0.36, 24, 220)
    moss_ao = np.clip(moss_src[3] * 0.60 + heath[3] * 0.40, 16, 255)
    moss_h = moss_src[4] * 0.68 + heath[4] * 0.32

    flags = maps("mossy_cobblestone", 1024)
    blocks = maps("medieval_blocks_06", 1024)
    rock = maps("rocky_terrain_02", 1024)
    stone = grade(flags[0] * 0.42 + blocks[0] * 0.34 + rock[0] * 0.24, np.array([0.58, 0.60, 0.56]), -6)
    stone_n = flags[1] * 0.42 + blocks[1] * 0.34 + rock[1] * 0.24
    stone_r = np.clip(flags[2] * 0.42 + blocks[2] * 0.34 + rock[2] * 0.24, 26, 220)
    stone_ao = np.clip(flags[3] * 0.42 + blocks[3] * 0.34 + rock[3] * 0.24, 16, 255)
    stone_h = flags[4] * 0.42 + blocks[4] * 0.34 + rock[4] * 0.24

    earth_hi = maps("forest_ground_05", 2048)
    litter_hi = maps("brown_mud_leaves_01", 2048)
    moss_hi = maps("mossy_rock", 2048)
    path_hi = maps("mud_forest", 2048)
    mud_hi = maps("brown_mud_02", 2048)
    flags_hi = maps("mossy_cobblestone", 2048)
    blocks_hi = maps("medieval_blocks_06", 2048)
    rock_hi = maps("rocky_terrain_02", 2048)
    write_set(
        "barrow_earth",
        earth_r,
        earth_ao,
        earth_h,
        grade(earth_hi[0] * 0.46 + litter_hi[0] * 0.30 + moss_hi[0] * 0.24, np.array([0.52, 0.56, 0.48]), -4),
        earth_hi[1] * 0.48 + litter_hi[1] * 0.28 + moss_hi[1] * 0.24,
    )
    write_set(
        "barrow_path",
        path_r,
        path_ao,
        path_h,
        grade(path_hi[0] * 0.62 + mud_hi[0] * 0.38, np.array([0.70, 0.58, 0.44]), -4),
        path_hi[1] * 0.62 + mud_hi[1] * 0.38,
    )
    write_set(
        "barrow_moss",
        moss_r,
        moss_ao,
        moss_h,
        grade(moss_hi[0] * 0.68 + earth_hi[0] * 0.32, np.array([0.48, 0.54, 0.44]), -6),
        moss_hi[1] * 0.68 + earth_hi[1] * 0.32,
    )
    write_set(
        "barrow_stone",
        stone_r,
        stone_ao,
        stone_h,
        grade(flags_hi[0] * 0.42 + blocks_hi[0] * 0.34 + rock_hi[0] * 0.24, np.array([0.58, 0.60, 0.56]), -6),
        flags_hi[1] * 0.42 + blocks_hi[1] * 0.34 + rock_hi[1] * 0.24,
    )
    print("wrote 2K photo barrow maps")


if __name__ == "__main__":
    main()
