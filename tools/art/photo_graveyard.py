# Downscale CC0 photo-scanned graveyard maps to 512.
# Sources stay outside the repo. Run after the maps are in /tmp/cc0-yard/ph.
import os
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.environ.get("PHOTO_SRC", "/tmp/cc0-yard/ph")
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
    earth = load(os.path.join(SRC, "earth_diff.jpg"))
    earth_n = load(os.path.join(SRC, "earth_nor.jpg"))
    earth_r = load(os.path.join(SRC, "earth_rough.jpg"))
    grass = load(os.path.join(SRC, "grass_diff.jpg"))
    # Mix damp leaf-mud with forest floor so the yard reads as wet cemetery earth,
    # not a fine repeating grain.
    earth_g = grade(earth * 0.62 + grass * 0.38, np.array([0.70, 0.68, 0.60]), -4)
    earth_r = np.clip(earth_r * 0.78, 48, 230)

    path = load(os.path.join(SRC, "path_diff.jpg"))
    path_n = load(os.path.join(SRC, "path_nor.jpg"))
    path_r = load(os.path.join(SRC, "path_rough.jpg"))
    path_g = grade(path, np.array([0.74, 0.64, 0.52]))
    path_r = np.clip(path_r * 0.70, 36, 220)

    stone = load(os.path.join(SRC, "stone_diff.jpg"))
    stone_n = load(os.path.join(SRC, "stone_nor.jpg"))
    stone_r = load(os.path.join(SRC, "stone_rough.jpg"))
    stone_g = grade(stone, np.array([0.62, 0.64, 0.60]), -6)
    stone_r = np.clip(stone_r * 0.82, 40, 230)

    write_set("yard_earth", earth_g, earth_n, earth_r)
    write_set("yard_path", path_g, path_n, path_r)
    write_set("yard_stone", stone_g, stone_n, stone_r)
    print("wrote photo graveyard maps")


if __name__ == "__main__":
    main()
