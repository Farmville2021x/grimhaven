# Downscale CC0 photo-scanned maps to 512 and rebuild the town style-test atlas.
# Sources stay outside the repo. Run after the maps are in /tmp/ph.
import os
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.environ.get("PHOTO_SRC", "/tmp/ph")
TEX = os.path.join(ROOT, "client", "textures")
ENV = os.path.join(ROOT, "client", "models", "env")
WARDEN = os.path.join(TEX, "warden")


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


def write_set(folder, name, diff, nor, rough, metal=None, grade_mul=1.0):
    save_jpg(os.path.join(folder, f"{name}_albedo.jpg"), grade(diff, grade_mul))
    save_png(os.path.join(folder, f"{name}_normal.png"), nor)
    save_png(os.path.join(folder, f"{name}_rough.png"), rough[:, :, 0], "L")
    if metal is not None:
        save_png(os.path.join(folder, f"{name}_metal.png"), metal[:, :, 0] if metal.ndim == 3 else metal, "L")


def cell(img, n=128):
    return np.asarray(Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).resize((n, n), Image.Resampling.LANCZOS)).astype(np.float64)


def main():
    flag = load(os.path.join(SRC, "flag_diff.jpg"))
    flag_n = load(os.path.join(SRC, "flag_nor.jpg"))
    flag_r = load(os.path.join(SRC, "flag_rough.jpg"))
    # Wet slate grade: keep the scanned seams, pull the daylight stone toward rain-dark flagstone.
    flag_g = grade(flag, np.array([0.62, 0.64, 0.68]), -6)
    mud = load(os.path.join(SRC, "mud_diff.jpg"))
    mud_n = load(os.path.join(SRC, "mud_nor.jpg"))
    mud_r = load(os.path.join(SRC, "mud_rough.jpg"))
    mud_g = grade(mud, np.array([0.72, 0.62, 0.52]))
    # Damp patches read smoother so firelight can catch them.
    mud_r = np.clip(mud_r * 0.72, 40, 230)
    blocks = load(os.path.join(SRC, "blocks_diff.jpg"))
    blocks_n = load(os.path.join(SRC, "blocks_nor.jpg"))
    blocks_r = load(os.path.join(SRC, "blocks_rough.jpg"))
    blocks_g = grade(blocks, np.array([0.55, 0.56, 0.58]), -4)
    wood = load(os.path.join(SRC, "wood_diff.jpg"))
    wood_n = load(os.path.join(SRC, "wood_nor.jpg"))
    wood_r = load(os.path.join(SRC, "wood_rough.jpg"))
    cloth = load(os.path.join(SRC, "fabric", "Fabric030_1K-JPG_Color.jpg"))
    cloth_n = load(os.path.join(SRC, "fabric", "Fabric030_1K-JPG_NormalGL.jpg"))
    cloth_r = load(os.path.join(SRC, "fabric", "Fabric030_1K-JPG_Roughness.jpg"))
    cloth_g = grade(cloth, np.array([0.55, 0.48, 0.40]))
    rust = load(os.path.join(SRC, "rust_diff.jpg"))
    rust_n = load(os.path.join(SRC, "rust_nor.jpg"))
    rust_r = load(os.path.join(SRC, "rust_rough.jpg"))
    rust_g = grade(rust, np.array([0.42, 0.40, 0.38]))
    mail = load(os.path.join(SRC, "mail", "Chainmail004_1K-JPG_Color.jpg"))
    mail_n = load(os.path.join(SRC, "mail", "Chainmail004_1K-JPG_NormalGL.jpg"))
    mail_r = load(os.path.join(SRC, "mail", "Chainmail004_1K-JPG_Roughness.jpg"))
    mail_m = load(os.path.join(SRC, "mail", "Chainmail004_1K-JPG_Metalness.jpg"))

    write_set(TEX, "town_cobble", flag_g, flag_n, flag_r)
    write_set(TEX, "town_mud", mud_g, mud_n, mud_r)
    write_set(TEX, "town_stone", blocks_g, blocks_n, blocks_r)
    write_set(TEX, "town_oak", wood, wood_n, wood_r)
    write_set(TEX, "town_iron", rust_g, rust_n, rust_r, np.full(rust_r.shape, 210))
    write_set(TEX, "town_linen", cloth_g, cloth_n, cloth_r)
    write_set(WARDEN, "warden_iron", grade(rust, np.array([0.55, 0.56, 0.58])), rust_n, np.clip(rust_r * 0.7, 50, 200), np.full(rust_r.shape, 220))
    write_set(WARDEN, "warden_mail", grade(mail, 0.7), mail_n, mail_r, mail_m)
    write_set(WARDEN, "warden_linen", cloth_g, cloth_n, cloth_r)
    write_set(WARDEN, "warden_leather", grade(wood, np.array([0.7, 0.55, 0.4])), wood_n, wood_r)

    # Atlas order matches the town kit UVs: 4 by 4 cells.
    plaster = grade(blocks, np.array([0.62, 0.60, 0.56]), -8)
    roof = grade(wood, np.array([0.45, 0.42, 0.40]))
    order = [
        wood, wood, plaster, roof,
        blocks_g, blocks_g, blocks_g, blocks_g,
        mud_g, grade(mud_g, 0.7), grade(mud_g, 0.55), rust_g,
        rust_g, cloth_g, cloth_g, mud_g,
    ]
    normals = [
        wood_n, wood_n, blocks_n, wood_n,
        blocks_n, blocks_n, blocks_n, blocks_n,
        mud_n, mud_n, mud_n, rust_n,
        rust_n, cloth_n, cloth_n, mud_n,
    ]
    roughs = [
        wood_r, wood_r, blocks_r, wood_r,
        blocks_r, blocks_r, blocks_r, blocks_r,
        mud_r, mud_r, mud_r, rust_r,
        rust_r, cloth_r, cloth_r, mud_r,
    ]
    atlas = np.zeros((512, 512, 3))
    normal = np.zeros((512, 512, 3))
    rough = np.zeros((512, 512))
    for i in range(16):
        r, c = divmod(i, 4)
        y0, x0 = r * 128, c * 128
        atlas[y0:y0 + 128, x0:x0 + 128] = cell(order[i])
        normal[y0:y0 + 128, x0:x0 + 128] = cell(normals[i])
        rough[y0:y0 + 128, x0:x0 + 128] = cell(roughs[i])[:, :, 0]
    save_jpg(os.path.join(ENV, "kit_atlas_town.jpg"), atlas, 84)
    save_png(os.path.join(ENV, "kit_atlas_town_n.png"), normal)
    save_png(os.path.join(ENV, "kit_atlas_town_r.png"), rough, "L")
    print("wrote photo town maps")


if __name__ == "__main__":
    main()
