# Pack CC0 2K photo-scanned North Road PBR maps.
# Sources stay outside the repo. Run after the maps are in /tmp/cc0-road/ph2k.
import os
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.environ.get("PHOTO_SRC", "/tmp/cc0-road/ph2k")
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
    leaves = maps("forest_leaves_04", 1024)
    litter = maps("brown_mud_leaves_01", 1024)
    floor = maps("forest_ground_05", 1024)
    grass = grade(leaves[0] * 0.46 + litter[0] * 0.34 + floor[0] * 0.20, np.array([0.52, 0.58, 0.46]), -8)
    grass_n = leaves[1] * 0.55 + litter[1] * 0.45
    grass_r = np.clip(leaves[2] * 0.62 + litter[2] * 0.38, 36, 230)
    grass_ao = np.clip(leaves[3] * 0.55 + litter[3] * 0.45, 20, 255)
    grass_h = leaves[4] * 0.55 + litter[4] * 0.45

    mud_a = maps("mud_forest", 1024)
    mud_b = maps("brown_mud_02", 1024)
    mud = grade(mud_a[0] * 0.68 + mud_b[0] * 0.32, np.array([0.70, 0.58, 0.44]), -4)
    mud_n = mud_a[1] * 0.7 + mud_b[1] * 0.3
    mud_r = np.clip(mud_a[2] * 0.55 + mud_b[2] * 0.45, 22, 210)
    mud_ao = np.clip(mud_a[3] * 0.6 + mud_b[3] * 0.4, 16, 255)
    mud_h = mud_a[4] * 0.7 + mud_b[4] * 0.3

    moss = maps("mossy_rock", 1024)
    river = maps("river_small_rocks", 1024)
    bank = grade(moss[0] * 0.58 + river[0] * 0.42, np.array([0.50, 0.54, 0.48]), -10)
    bank_n = moss[1] * 0.6 + river[1] * 0.4
    bank_r = np.clip(moss[2] * 0.6 + river[2] * 0.4, 28, 220)
    bank_ao = np.clip(moss[3] * 0.55 + river[3] * 0.45, 16, 255)
    bank_h = moss[4] * 0.6 + river[4] * 0.4

    cobble = maps("mossy_cobblestone", 1024)
    blocks = maps("medieval_blocks_06", 1024)
    stone = grade(cobble[0] * 0.62 + blocks[0] * 0.38, np.array([0.56, 0.58, 0.54]), -8)
    stone_n = cobble[1] * 0.6 + blocks[1] * 0.4
    stone_r = np.clip(cobble[2] * 0.7 + blocks[2] * 0.3, 28, 220)
    stone_ao = np.clip(cobble[3] * 0.6 + blocks[3] * 0.4, 16, 255)
    stone_h = cobble[4] * 0.6 + blocks[4] * 0.4

    grass_hi = maps("forest_leaves_04", 2048)
    mud_hi = maps("mud_forest", 2048)
    bank_hi = maps("mossy_rock", 2048)
    stone_hi = maps("mossy_cobblestone", 2048)
    write_set("road_grass", grass, grass_n, grass_r, grass_ao, grass_h, grade(grass_hi[0], np.array([0.52, 0.58, 0.46]), -8), grass_hi[1])
    write_set("road_mud", mud, mud_n, mud_r, mud_ao, mud_h, grade(mud_hi[0], np.array([0.70, 0.58, 0.44]), -4), mud_hi[1])
    write_set("road_bank", bank, bank_n, bank_r, bank_ao, bank_h, grade(bank_hi[0], np.array([0.50, 0.54, 0.48]), -10), bank_hi[1])
    write_set("road_stone", stone, stone_n, stone_r, stone_ao, stone_h, grade(stone_hi[0], np.array([0.56, 0.58, 0.54]), -8), stone_hi[1])

    water_n = maps("river_small_rocks", 2048)[1]
    save_jpg(os.path.join(TEX, "road_water_normal.jpg"), water_n, 88)
    print("wrote 2K photo north road maps")


if __name__ == "__main__":
    main()
