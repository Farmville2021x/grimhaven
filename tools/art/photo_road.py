# Downscale CC0 photo-scanned North Road maps to 512.
# Sources stay outside the repo. Run after the maps are in /tmp/cc0-road/ph.
import os
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.environ.get("PHOTO_SRC", "/tmp/cc0-road/ph")
TEX = os.path.join(ROOT, "client", "textures")


def load(path, size=512):
    img = Image.open(path).convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
    return np.asarray(img).astype(np.float64)


def save_jpg(path, rgb, quality=82):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB").save(path, quality=quality, optimize=True)


def save_png(path, arr, mode="RGB"):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode).save(path, optimize=True)


def grade(rgb, mul, add=0):
    return np.clip(rgb * mul + add, 0, 255)


def write_set(name, diff, nor, rough):
    save_jpg(os.path.join(TEX, f"{name}_albedo.jpg"), diff)
    save_png(os.path.join(TEX, f"{name}_normal.png"), nor)
    save_png(os.path.join(TEX, f"{name}_rough.png"), rough[:, :, 0] if rough.ndim == 3 else rough, "L")


def main():
    grass = load(os.path.join(SRC, "grass_diff.jpg"))
    leafy = load(os.path.join(SRC, "leafy_diff.jpg"))
    earth = load(os.path.join(SRC, "earth_diff.jpg"))
    grass_n = load(os.path.join(SRC, "grass_nor_gl.jpg"))
    grass_r = load(os.path.join(SRC, "grass_rough.jpg"))
    # Dark rain-soaked roadside grass, mixed with leaf litter so it does not
    # read as a repeating lawn tile.
    grass_g = grade(grass * 0.28 + leafy * 0.52 + earth * 0.20, np.array([0.48, 0.62, 0.42]), -10)
    grass_r = np.clip(grass_r * 0.72, 42, 220)

    mud = load(os.path.join(SRC, "mud_diff.jpg"))
    mud_n = load(os.path.join(SRC, "mud_nor_gl.jpg"))
    mud_r = load(os.path.join(SRC, "mud_rough.jpg"))
    brown = load(os.path.join(SRC, "brownmud_diff.jpg"))
    mud_g = grade(mud * 0.70 + brown * 0.30, np.array([0.78, 0.58, 0.40]), -4)
    mud_r = np.clip(mud_r * 0.58, 28, 200)

    bank = load(os.path.join(SRC, "mossrock_diff.jpg"))
    bank_n = load(os.path.join(SRC, "mossrock_nor_gl.jpg"))
    bank_r = load(os.path.join(SRC, "mossrock_rough.jpg"))
    aerial = load(os.path.join(SRC, "aerial_diff.jpg"))
    bank_g = grade(bank * 0.62 + aerial * 0.38, np.array([0.58, 0.62, 0.56]), -10)
    bank_r = np.clip(bank_r * 0.70, 36, 210)

    stone = load(os.path.join(SRC, "stone_diff.jpg"))
    stone_n = load(os.path.join(SRC, "stone_nor_gl.jpg"))
    stone_r = load(os.path.join(SRC, "stone_rough.jpg"))
    stone_g = grade(stone, np.array([0.58, 0.60, 0.56]), -8)
    stone_r = np.clip(stone_r * 0.78, 34, 220)

    write_set("road_grass", grass_g, grass_n, grass_r)
    write_set("road_mud", mud_g, mud_n, mud_r)
    write_set("road_bank", bank_g, bank_n, bank_r)
    write_set("road_stone", stone_g, stone_n, stone_r)
    print("wrote photo north road maps")


if __name__ == "__main__":
    main()
