# Pack CC0 2K photo-scanned Graveyard PBR maps.
# Sources stay outside the repo. Run after the maps are in /tmp/cc0-yard/ph2k.
import os
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.environ.get("PHOTO_SRC", "/tmp/cc0-yard/ph2k")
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


def write_set(name, diff, nor, rough, ao, height, albedo, normal):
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
    floor = maps("forest_ground_04", 1024)
    litter = maps("brown_mud_leaves_01", 1024)
    moss_src = maps("mossy_rock", 1024)
    earth = grade(floor[0] * 0.42 + litter[0] * 0.33 + moss_src[0] * 0.25, np.array([0.62, 0.66, 0.56]), -2)
    earth_n = floor[1] * 0.45 + litter[1] * 0.30 + moss_src[1] * 0.25
    earth_r = np.clip(floor[2] * 0.50 + litter[2] * 0.28 + moss_src[2] * 0.22, 28, 220)
    earth_ao = np.clip(floor[3] * 0.50 + litter[3] * 0.28 + moss_src[3] * 0.22, 16, 255)
    earth_h = floor[4] * 0.45 + litter[4] * 0.30 + moss_src[4] * 0.25

    mud_a = maps("mud_forest", 1024)
    mud_b = maps("brown_mud_02", 1024)
    path = grade(mud_a[0] * 0.68 + mud_b[0] * 0.32, np.array([0.78, 0.66, 0.50]), -2)
    path_n = mud_a[1] * 0.7 + mud_b[1] * 0.3
    path_r = np.clip(mud_a[2] * 0.55 + mud_b[2] * 0.45, 18, 200)
    path_ao = np.clip(mud_a[3] * 0.6 + mud_b[3] * 0.4, 16, 255)
    path_h = mud_a[4] * 0.7 + mud_b[4] * 0.3

    moss = grade(moss_src[0] * 0.62 + floor[0] * 0.38, np.array([0.56, 0.62, 0.50]), -4)
    moss_n = moss_src[1] * 0.62 + floor[1] * 0.38
    moss_r = np.clip(moss_src[2] * 0.6 + floor[2] * 0.4, 24, 220)
    moss_ao = np.clip(moss_src[3] * 0.55 + floor[3] * 0.45, 16, 255)
    moss_h = moss_src[4] * 0.62 + floor[4] * 0.38

    flags = maps("grassy_cobblestone", 1024)
    cobble = maps("mossy_cobblestone", 1024)
    stone = grade(flags[0] * 0.55 + cobble[0] * 0.45, np.array([0.68, 0.70, 0.64]), -3)
    stone_n = flags[1] * 0.55 + cobble[1] * 0.45
    stone_r = np.clip(flags[2] * 0.55 + cobble[2] * 0.45, 26, 220)
    stone_ao = np.clip(flags[3] * 0.55 + cobble[3] * 0.45, 16, 255)
    stone_h = flags[4] * 0.55 + cobble[4] * 0.45

    earth_hi = maps("forest_ground_04", 2048)
    litter_hi = maps("brown_mud_leaves_01", 2048)
    moss_hi = maps("mossy_rock", 2048)
    path_hi = maps("mud_forest", 2048)
    stone_hi = maps("grassy_cobblestone", 2048)
    write_set(
        "yard_earth",
        earth,
        earth_n,
        earth_r,
        earth_ao,
        earth_h,
        grade(earth_hi[0] * 0.42 + litter_hi[0] * 0.33 + moss_hi[0] * 0.25, np.array([0.62, 0.66, 0.56]), -2),
        earth_hi[1] * 0.45 + litter_hi[1] * 0.30 + moss_hi[1] * 0.25,
    )
    write_set("yard_path", path, path_n, path_r, path_ao, path_h, grade(path_hi[0], np.array([0.78, 0.66, 0.50]), -2), path_hi[1])
    write_set(
        "yard_moss",
        moss,
        moss_n,
        moss_r,
        moss_ao,
        moss_h,
        grade(moss_hi[0] * 0.62 + earth_hi[0] * 0.38, np.array([0.56, 0.62, 0.50]), -4),
        moss_hi[1] * 0.62 + earth_hi[1] * 0.38,
    )
    write_set("yard_stone", stone, stone_n, stone_r, stone_ao, stone_h, grade(stone_hi[0] * 0.55 + maps("mossy_cobblestone", 2048)[0] * 0.45, np.array([0.68, 0.70, 0.64]), -3), stone_hi[1] * 0.55 + maps("mossy_cobblestone", 2048)[1] * 0.45)
    print("wrote 2K photo graveyard maps")


if __name__ == "__main__":
    main()
