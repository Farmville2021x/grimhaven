# Realistic town meshes for the Grimhaven style test.
# Model units match the existing kit: about 1 metre, origin at the base, exported Y-up.
# blender --background --python tools/art/real_town.py
import math
import os
import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "client", "models", "env")
ATLAS = os.path.join(OUT, "kit_atlas_town.jpg")

# Atlas cells, row-major. glTF V follows the image top, and Blender's exporter flips V.
WOOD, STONE, SLATE, CLOTH, IRON = 0, 5, 4, 13, 11


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def atlas_mat():
    mat = bpy.data.materials.get("kit_atlas")
    if mat:
        return mat
    mat = bpy.data.materials.new("kit_atlas")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(ATLAS)
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.82
    bsdf.inputs["Metallic"].default_value = 0.04
    return mat


def paint(obj, cell, tint=(1, 1, 1)):
    obj.data.materials.clear()
    obj.data.materials.append(atlas_mat())
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.cube_project(cube_size=1.6)
    bpy.ops.object.mode_set(mode="OBJECT")
    uv = obj.data.uv_layers.active
    col, row = cell % 4, cell // 4
    for loop in uv.data:
        u = loop.uv.x - math.floor(loop.uv.x)
        v = loop.uv.y - math.floor(loop.uv.y)
        loop.uv.x = (col + 0.04 + u * 0.92) / 4.0
        loop.uv.y = 1.0 - ((row + 0.04 + (1.0 - v) * 0.92) / 4.0)
    if tint != (1, 1, 1):
        mesh = obj.data
        color = mesh.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
        for item in color.data:
            item.color = (*tint, 1.0)
    return obj


def cube(name, loc, size, cell, tint=(1, 1, 1), rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bevel = obj.modifiers.new("bevel", "BEVEL")
    bevel.width = min(size) * 0.04
    bevel.segments = 1
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    return paint(obj, cell, tint)


def cyl(name, loc, radius, depth, cell, verts=16, rot=(0, 0, 0), tint=(1, 1, 1)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    return paint(obj, cell, tint)


def cloth(name, loc, size, sag=0.28):
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=14, y_subdivisions=10, size=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (size[0], size[1], 1.0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for v in obj.data.vertices:
        nx = v.co.x / max(0.01, size[0] * 0.5)
        ny = v.co.y / max(0.01, size[1] * 0.5)
        edge = max(abs(nx), abs(ny))
        v.co.z -= sag * (1.0 - edge * edge) * 1.15
        v.co.z += math.sin(v.co.x * 3.2 + v.co.y * 2.1) * 0.025
        if edge > 0.92 and math.sin(v.co.x * 17.0 + v.co.y * 9.0) > 0.35:
            v.co.z -= 0.04
    obj.data.update()
    solid = obj.modifiers.new("solid", "SOLIDIFY")
    solid.thickness = 0.025
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=solid.name)
    return paint(obj, CLOTH, (1.15, 1.02, 0.86))


def join_export(name):
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    body = bpy.context.active_object
    body.name = name
    path = os.path.join(OUT, f"{name}.glb")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_vertex_color="ACTIVE",
        export_image_format="AUTO",
    )
    print("wrote", path, os.path.getsize(path))


def roof(width, depth, z, rise=1.15):
    # Solid gable: two thick slabs, fully opaque from above.
    cube("roof_l", (0, -depth * 0.24, z + rise * 0.42), (width, depth * 0.58, 0.16), SLATE, (0.72, 0.73, 0.76), rot=(0.62, 0, 0))
    cube("roof_r", (0, depth * 0.24, z + rise * 0.42), (width, depth * 0.58, 0.16), SLATE, (0.68, 0.69, 0.72), rot=(-0.62, 0, 0))
    cube("ridge", (0, 0, z + rise * 0.78), (width * 1.02, 0.16, 0.12), SLATE, (0.62, 0.63, 0.66))


def house(name, w, d, h, stone_h=1.35):
    reset()
    cube("base", (0, 0, stone_h * 0.5), (w, d, stone_h), STONE, (0.78, 0.76, 0.72))
    cube("timber", (0, 0, stone_h + (h - stone_h) * 0.5), (w * 0.96, d * 0.96, h - stone_h), WOOD, (0.86, 0.8, 0.72))
    cube("door", (0, -d * 0.5 - 0.02, 0.85), (0.7, 0.08, 1.7), WOOD, (0.55, 0.42, 0.32))
    for x in (-w * 0.28, w * 0.28):
        cube("window", (x, -d * 0.5 - 0.02, stone_h + 0.7), (0.55, 0.06, 0.7), WOOD, (0.25, 0.28, 0.32))
    roof(w * 1.08, d * 1.08, h, 1.05)
    join_export(name)


def chapel():
    reset()
    cube("nave", (0, 0.6, 2.1), (6.6, 11.2, 4.2), STONE, (0.74, 0.73, 0.7))
    cube("door", (0, -5.05, 1.3), (1.1, 0.1, 2.6), WOOD, (0.5, 0.38, 0.28))
    roof(7.1, 11.6, 4.2, 1.35)
    # Short stone bell cote, not a crooked steeple.
    cube("cote", (0, 4.6, 5.3), (1.6, 1.6, 2.2), STONE, (0.7, 0.7, 0.68))
    cube("cote_roof", (0, 4.6, 6.55), (1.9, 1.9, 0.18), SLATE, (0.4, 0.41, 0.44))
    join_export("chapel")


def wall():
    reset()
    cube("run", (0, 0, 1.55), (8.4, 1.15, 3.1), STONE, (0.72, 0.71, 0.68))
    for i, x in enumerate((-3.2, -1.1, 1.0, 3.1)):
        cube(f"cap{i}", (x, 0, 3.25), (1.5, 1.28, 0.28), STONE, (0.66, 0.65, 0.62))
    join_export("town_wall")


def gate():
    reset()
    for x in (-3.4, 3.4):
        cyl("tower", (x, 0, 2.3), 1.35, 4.6, STONE, verts=14, tint=(0.7, 0.69, 0.66))
        cube("tower_cap", (x, 0, 4.75), (2.5, 2.5, 0.28), STONE, (0.62, 0.61, 0.58))
    cube("lintel", (0, 0, 3.55), (4.4, 1.1, 0.7), STONE, (0.68, 0.67, 0.64))
    cube("door_l", (-0.85, 0, 1.45), (1.5, 0.12, 2.9), WOOD, (0.5, 0.4, 0.3))
    cube("door_r", (0.85, 0, 1.45), (1.5, 0.12, 2.9), WOOD, (0.48, 0.38, 0.28))
    join_export("town_gate")


def well():
    reset()
    cyl("ring", (0, 0, 0.55), 1.25, 1.1, STONE, verts=18, tint=(0.72, 0.71, 0.68))
    cyl("water", (0, 0, 0.42), 0.95, 0.08, STONE, verts=16, tint=(0.25, 0.32, 0.38))
    for x in (-1.05, 1.05):
        cube("post", (x, 0, 1.7), (0.16, 0.16, 2.2), WOOD)
    cube("beam", (0, 0, 2.75), (2.4, 0.16, 0.16), WOOD)
    cube("well_roof", (0, 0, 3.05), (2.7, 1.5, 0.1), SLATE, (0.42, 0.43, 0.45))
    join_export("well")


def stall():
    reset()
    for x, y in ((-1.7, -1.05), (1.7, -1.05), (-1.7, 1.05), (1.7, 1.05)):
        cyl("pole", (x, y, 1.15), 0.07, 2.3, WOOD, verts=8)
    cube("counter", (0, -0.85, 0.55), (3.3, 0.55, 1.1), WOOD, (0.8, 0.72, 0.6))
    cloth("tarp", (0, 0, 2.25), (3.7, 2.5), sag=0.48)
    cube("sack", (-1.1, 0.35, 0.28), (0.45, 0.35, 0.5), CLOTH, (0.62, 0.52, 0.38))
    join_export("market_stall")


def brazier(name):
    reset()
    for i in range(3):
        ang = i * math.tau / 3.0
        cyl(
            f"leg{i}",
            (math.cos(ang) * 0.28, math.sin(ang) * 0.28, 0.7),
            0.045,
            1.45,
            IRON,
            verts=8,
            rot=(0.28, 0, ang),
            tint=(0.45, 0.42, 0.4),
        )
    cyl("basket", (0, 0, 1.35), 0.38, 0.28, IRON, verts=12, tint=(0.4, 0.36, 0.32))
    cyl("ember", (0, 0, 1.48), 0.26, 0.08, IRON, verts=10, tint=(1.0, 0.45, 0.16))
    join_export(name)


def barrel():
    reset()
    cyl("body", (0, 0, 0.52), 0.38, 1.04, WOOD, verts=14, tint=(0.78, 0.68, 0.55))
    for z in (0.18, 0.52, 0.86):
        cyl("hoop", (0, 0, z), 0.4, 0.05, IRON, verts=14, tint=(0.4, 0.38, 0.36))
    join_export("town_barrel")


def crate():
    reset()
    cube("box", (0, 0, 0.38), (0.85, 0.7, 0.76), WOOD, (0.8, 0.72, 0.6))
    cube("band", (0, 0, 0.38), (0.88, 0.08, 0.78), WOOD, (0.55, 0.45, 0.34))
    join_export("town_crate")


def banner():
    reset()
    cyl("pole", (0, 0, 1.7), 0.05, 3.4, WOOD, verts=8)
    cloth("flag", (0.55, 0, 2.7), (1.1, 0.7), sag=0.08)
    join_export("town_banner")


def notice():
    reset()
    for x in (-0.7, 0.7):
        cube("post", (x, 0, 1.05), (0.12, 0.12, 2.1), WOOD)
    cube("board", (0, 0, 1.45), (1.7, 0.08, 1.15), WOOD, (0.72, 0.62, 0.48))
    cube("paper", (-0.25, -0.05, 1.5), (0.38, 0.02, 0.48), CLOTH, (0.82, 0.76, 0.62))
    cube("paper2", (0.28, -0.05, 1.38), (0.32, 0.02, 0.4), CLOTH, (0.78, 0.72, 0.58))
    join_export("town_notice")


def main():
    house("house_a", 6.6, 5.6, 3.6)
    house("house_b", 6.2, 5.8, 3.4, 1.2)
    house("inn", 10.4, 6.2, 4.1, 1.5)
    chapel()
    wall()
    gate()
    well()
    stall()
    brazier("town_brazier")
    brazier("town_torch")
    barrel()
    crate()
    notice()
    banner()


if __name__ == "__main__":
    main()
