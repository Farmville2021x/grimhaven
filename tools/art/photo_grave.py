# Downscale CC0 photo-scanned graveyard maps to 512.
# Sources stay outside the repo. Run after the maps are in /tmp/ph-grave.
import os
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.environ.get("PHOTO_SRC", "/tmp/ph-grave")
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


def write_set(name, diff, nor, rough, grade_mul=1.0, add=0):
    save_jpg(os.path.join(TEX, f"{name}_albedo.jpg"), grade(diff, grade_mul, add))
    save_png(os.path.join(TEX, f"{name}_normal.png"), nor)
    save_png(os.path.join(TEX, f"{name}_rough.png"), rough[:, :, 0] if rough.ndim == 3 else rough, "L")


def main():
    earth = load(os.path.join(SRC, "earth_diff.jpg"))
    earth_n = load(os.path.join(SRC, "earth_nor.jpg"))
    earth_r = load(os.path.join(SRC, "earth_rough.jpg"))
    grass = load(os.path.join(SRC, "grass_diff.jpg"))
    mud = load(os.path.join(SRC, "mud_diff.jpg"))
    mud_n = load(os.path.join(SRC, "mud_nor.jpg"))
    mud_r = load(os.path.join(SRC, "mud_rough.jpg"))
    path = load(os.path.join(SRC, "path_diff.jpg"))
    path_n = load(os.path.join(SRC, "path_nor.jpg"))
    path_r = load(os.path.join(SRC, "path_rough.jpg"))
    moss = load(os.path.join(SRC, "moss_diff.jpg"))

    # Damp cemetery earth: mud-forest scan pulled toward wet slate soil, with a
    # little forest-floor colour so the yard is not a flat brown sheet.
    # Mud forest is a night-dark scan. Mix in forest floor so damp cemetery
    # earth still reads at player scale under the slate dusk light.
    earth_mix = earth * 0.38 + grass * 0.48 + moss * 0.14
    earth_g = grade(earth_mix, np.array([0.78, 0.76, 0.72]), 8)
    earth_r = np.clip(earth_r * 0.78, 36, 220)

    mud_g = grade(mud, np.array([0.86, 0.76, 0.64]), 6)
    mud_r = np.clip(mud_r * 0.70, 32, 210)

    path_g = grade(path, np.array([0.78, 0.78, 0.80]), 4)
    path_r = np.clip(path_r * 0.82, 40, 230)

    write_set("grave_earth", earth_g, earth_n, earth_r)
    write_set("grave_mud", mud_g, mud_n, mud_r)
    write_set("grave_path", path_g, path_n, path_r)
    print("wrote grave_earth, grave_mud, grave_path")


if __name__ == "__main__":
    main()
