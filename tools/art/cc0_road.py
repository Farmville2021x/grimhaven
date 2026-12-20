# Normalize CC0 North Road models for Grimhaven.
# blender --background --python tools/art/cc0_road.py
#
# Sources:
#   /tmp/cc0-road/unpacked/*.glb   tevy.dev roadside models, already unpacked
#   /tmp/cc0-road/ph2k/*.jpg       Poly Haven 2K photo maps for the built pieces
#   /tmp/cc0-road/phmodels/*       Poly Haven 2K photo-scanned models
# Writes plain GLBs to /tmp/cc0-road/export for meshopt packing.

import math
import os
import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
UNPACKED = "/tmp/cc0-road/unpacked"
PH = "/tmp/cc0-road/ph2k"
PHM = "/tmp/cc0-road/phmodels"
OUT = "/tmp/cc0-road/export"
os.makedirs(OUT, exist_ok=True)

# 8 tiles long, 4 tiles wide. 1 tile = 32/21 metres.
BRIDGE_LEN = (8 * 32) / 21.0
BRIDGE_WID = (4 * 32) / 21.0
DECK_WID = (2 * 32) / 21.0


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def meshes():
    return [o for o in bpy.data.objects if o.type == "MESH"]


def import_any(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before]


def world_bounds(objs=None):
    objs = objs or meshes()
    mins = Vector((1e9, 1e9, 1e9))
    maxs = Vector((-1e9, -1e9, -1e9))
    for obj in objs:
        for corner in obj.bound_box:
            w = obj.matrix_world @ Vector(corner)
            mins.x, mins.y, mins.z = min(mins.x, w.x), min(mins.y, w.y), min(mins.z, w.z)
            maxs.x, maxs.y, maxs.z = max(maxs.x, w.x), max(maxs.y, w.y), max(maxs.z, w.z)
    return mins, maxs


def apply_objects(objs):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        if obj.name not in bpy.data.objects:
            continue
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        obj.select_set(False)


def apply_all():
    apply_objects(list(bpy.data.objects))


def delete_non_mesh():
    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and obj.parent:
            world = obj.matrix_world.copy()
            obj.parent = None
            obj.matrix_world = world
    for obj in list(bpy.data.objects):
        if obj.type != "MESH":
            bpy.data.objects.remove(obj, do_unlink=True)


def join_named(name, objs=None):
    objs = [o for o in (objs or meshes()) if o.name in bpy.data.objects]
    if not objs:
        raise RuntimeError("no meshes to join for " + name)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    body = bpy.context.active_object
    body.name = name
    return body


def ground_and_center():
    apply_all()
    mins, maxs = world_bounds()
    cx = (mins.x + maxs.x) * 0.5
    cy = (mins.y + maxs.y) * 0.5
    for obj in meshes():
        obj.location.x -= cx
        obj.location.y -= cy
        obj.location.z -= mins.z
    apply_all()


def scale_to(max_x=None, max_y=None, max_z=None, prefer="fit"):
    mins, maxs = world_bounds()
    size = maxs - mins
    scales = []
    if max_x:
        scales.append(max_x / max(size.x, 1e-4))
    if max_y:
        scales.append(max_y / max(size.y, 1e-4))
    if max_z:
        scales.append(max_z / max(size.z, 1e-4))
    if not scales:
        return
    factor = min(scales) if prefer == "fit" else max(scales)
    for obj in meshes():
        obj.scale *= factor
    apply_all()
    ground_and_center()


def rotate_z(degrees):
    rad = math.radians(degrees)
    for obj in meshes():
        obj.rotation_euler.z += rad
    apply_all()
    ground_and_center()


def shade_smooth():
    for obj in meshes():
        mesh = obj.data
        if hasattr(mesh, "use_auto_smooth"):
            mesh.use_auto_smooth = True
        for poly in mesh.polygons:
            poly.use_smooth = True


def make_opaque(keep_clip=False):
    for mat in bpy.data.materials:
        if not mat:
            continue
        name = (mat.name or "").lower()
        leafy = keep_clip and any(token in name for token in ("leaf", "leaves", "grass", "bush", "needle", "frond", "reed", "fern"))
        if leafy:
            mat.blend_method = "CLIP"
            if hasattr(mat, "shadow_method"):
                mat.shadow_method = "CLIP"
            mat.use_backface_culling = False
            continue
        mat.blend_method = "OPAQUE"
        if hasattr(mat, "shadow_method"):
            mat.shadow_method = "OPAQUE"
        mat.use_backface_culling = False
        if mat.use_nodes and mat.node_tree:
            bsdf = mat.node_tree.nodes.get("Principled BSDF")
            if bsdf:
                if "Alpha" in bsdf.inputs:
                    bsdf.inputs["Alpha"].default_value = 1.0
                if "Transmission Weight" in bsdf.inputs:
                    bsdf.inputs["Transmission Weight"].default_value = 0.0
                elif "Transmission" in bsdf.inputs:
                    bsdf.inputs["Transmission"].default_value = 0.0


def shrink_images(limit=1024):
    for image in list(bpy.data.images):
        w, h = image.size
        if w <= 0 or h <= 0:
            continue
        longest = max(w, h)
        if longest > limit:
            scale = limit / float(longest)
            image.scale(max(1, int(w * scale)), max(1, int(h * scale)))
        if image.has_data and not image.packed_file:
            try:
                image.pack()
            except Exception:
                pass


def decimate_if_heavy(limit_tris):
    total = sum(len(o.data.polygons) for o in meshes())
    if total <= limit_tris:
        return
    ratio = max(0.08, limit_tris / float(total))
    for obj in meshes():
        mod = obj.modifiers.new("dec", "DECIMATE")
        mod.ratio = ratio
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)


def export_glb(name, keep_clip=False):
    make_opaque(keep_clip=keep_clip)
    shrink_images(1024)
    shade_smooth()
    path = os.path.join(OUT, f"{name}.glb")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="JPEG",
        export_jpeg_quality=82,
    )
    mins, maxs = world_bounds()
    size = maxs - mins
    print(
        "wrote",
        path,
        os.path.getsize(path),
        "tris",
        sum(len(o.data.polygons) for o in meshes()),
        "size",
        tuple(round(v, 3) for v in size),
        "z0",
        round(mins.z, 3),
        "z1",
        round(maxs.z, 3),
    )


def load_unpacked(slug, ground=True):
    reset()
    import_any(os.path.join(UNPACKED, f"{slug}.glb"))
    delete_non_mesh()
    apply_all()
    if ground:
        ground_and_center()


def load_ph(slug, ground=True):
    reset()
    import_any(os.path.join(PHM, slug, f"{slug}_2k.gltf"))
    delete_non_mesh()
    apply_all()
    if ground:
        ground_and_center()


def keep_largest():
    objs = meshes()
    if len(objs) <= 1:
        return
    best = None
    best_vol = -1
    for obj in objs:
        size = obj.dimensions
        vol = size.x * size.y * size.z
        if vol > best_vol:
            best_vol = vol
            best = obj
    for obj in objs:
        if obj != best:
            bpy.data.objects.remove(obj, do_unlink=True)
    ground_and_center()


def darken_bark():
    for mat in bpy.data.materials:
        if not mat or not mat.use_nodes:
            continue
        name = (mat.name or "").lower()
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if not bsdf or "Base Color" not in bsdf.inputs:
            continue
        leafy = any(token in name for token in ("leaf", "leaves", "needle", "card"))
        if leafy:
            continue
        col = bsdf.inputs["Base Color"].default_value
        bsdf.inputs["Base Color"].default_value = (col[0] * 0.38, col[1] * 0.34, col[2] * 0.28, 1)
        link = bsdf.inputs["Base Color"].links[0] if bsdf.inputs["Base Color"].links else None
        if link:
            mix = mat.node_tree.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MULTIPLY"
            mix.inputs["Factor"].default_value = 1.0
            mix.inputs[7].default_value = (0.38, 0.34, 0.28, 1)
            mat.node_tree.links.new(link.from_socket, mix.inputs[6])
            mat.node_tree.links.new(mix.outputs[2], bsdf.inputs["Base Color"])


def finish_prop(name, max_x=None, max_y=None, max_z=None, tris=4000, keep_clip=False, yaw=0):
    if yaw:
        rotate_z(yaw)
    if max_x or max_y or max_z:
        scale_to(max_x=max_x, max_y=max_y, max_z=max_z, prefer="fit")
    else:
        ground_and_center()
    decimate_if_heavy(tris)
    join_named(name)
    export_glb(name, keep_clip=keep_clip)


def image_mat(name, diff, nor=None, rough=None, color=(0.4, 0.4, 0.4, 1), roughness=0.86):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Base Color"].default_value = color
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    if diff and os.path.exists(diff):
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(diff)
        links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if nor and os.path.exists(nor):
        ntex = nodes.new("ShaderNodeTexImage")
        ntex.image = bpy.data.images.load(nor)
        ntex.image.colorspace_settings.name = "Non-Color"
        nmap = nodes.new("ShaderNodeNormalMap")
        links.new(ntex.outputs["Color"], nmap.inputs["Color"])
        links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    if rough and os.path.exists(rough):
        rtex = nodes.new("ShaderNodeTexImage")
        rtex.image = bpy.data.images.load(rough)
        rtex.image.colorspace_settings.name = "Non-Color"
        links.new(rtex.outputs["Color"], bsdf.inputs["Roughness"])
    return mat


def add_cube(name, loc, scale, mat):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    return obj


def paint_uv(obj, scale=0.55):
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uv = mesh.uv_layers.active.data
    for poly in mesh.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop_index in poly.loop_indices:
            vert = mesh.vertices[mesh.loops[loop_index].vertex_index].co
            if az >= ax and az >= ay:
                uv[loop_index].uv = (vert.x * scale, vert.y * scale)
            elif ax >= ay:
                uv[loop_index].uv = (vert.y * scale, vert.z * scale)
            else:
                uv[loop_index].uv = (vert.x * scale, vert.z * scale)


def add_arch_ring(name, span, rise, depth, loc, mat, thick=0.28):
    # Semicircular masonry ring. The opening stays empty so the river shows through.
    hw = span * 0.5
    steps = 48
    verts = []
    faces = []
    outer = []
    inner = []
    for i in range(steps + 1):
        t = i / steps
        ang = math.pi * (1.0 - t)
        x = math.cos(ang) * hw
        z = math.sin(ang) * rise
        outer.append((x, z))
        inner.append((math.cos(ang) * max(0.08, hw - thick), math.sin(ang) * max(0.08, rise - thick)))
    # Caller places the springing. Keep the crown below the deck.
    hd = depth * 0.5

    def ring(y):
        start = len(verts)
        for x, z in outer:
            verts.append((x, y, z))
        for x, z in reversed(inner):
            verts.append((x, y, z))
        return start

    front = ring(-hd)
    back = ring(hd)
    n = len(outer) + len(inner)
    for i in range(n):
        a = front + i
        b = front + (i + 1) % n
        c = back + (i + 1) % n
        d = back + i
        faces.append((a, b, c, d))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    obj.data.materials.append(mat)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bevel_mesh(obj, 0.025, 3)
    bpy.ops.object.shade_smooth()
    paint_uv(obj, 0.62)
    return obj


def stone_mats():
    ashlar = image_mat(
        "road_ashlar",
        os.path.join(PH, "mossy_cobblestone_diff_2k.jpg"),
        os.path.join(PH, "mossy_cobblestone_nor_gl_2k.jpg"),
        os.path.join(PH, "mossy_cobblestone_rough_2k.jpg"),
        color=(0.13, 0.135, 0.12, 1),
        roughness=0.9,
    )
    moss = image_mat(
        "road_moss_stone",
        os.path.join(PH, "mossy_rock_diff_2k.jpg"),
        os.path.join(PH, "mossy_rock_nor_gl_2k.jpg"),
        os.path.join(PH, "mossy_rock_rough_2k.jpg"),
        color=(0.22, 0.24, 0.20, 1),
        roughness=0.92,
    )
    mud = image_mat(
        "road_deck_mud",
        os.path.join(PH, "mud_forest_diff_2k.jpg"),
        os.path.join(PH, "mud_forest_nor_gl_2k.jpg"),
        os.path.join(PH, "mud_forest_rough_2k.jpg"),
        color=(0.24, 0.18, 0.12, 1),
        roughness=0.7,
    )
    return ashlar, moss, mud


def bevel_mesh(obj, width=0.035, segments=2):
    mod = obj.modifiers.new("bev", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def add_block(name, loc, scale, mat, yaw=0.0, bevel=0.03):
    obj = add_cube(name, loc, scale, mat)
    if yaw:
        obj.rotation_euler.z = yaw
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    bevel_mesh(obj, bevel, 2)
    paint_uv(obj, 0.85)
    return obj


def build_bridge():
    reset()
    ashlar, moss, mud = stone_mats()
    half = BRIDGE_LEN * 0.5
    # One continuous deck. Top stays on the road plane.
    deck = add_cube("bridge_deck", (0, 0, -0.05), (BRIDGE_LEN, DECK_WID, 0.10), ashlar)
    bevel_mesh(deck, 0.02, 2)
    paint_uv(deck, 0.42)
    # Straight chamfered parapets, not a displaced ribbon.
    for side in (-1, 1):
        y = side * (DECK_WID * 0.5 + 0.22)
        wall = add_cube("bridge_parapet", (0, y, 0.38), (BRIDGE_LEN - 0.35, 0.32, 0.72), ashlar)
        bevel_mesh(wall, 0.035, 2)
        paint_uv(wall, 0.55)
        cope = add_cube("bridge_cope", (0, y, 0.78), (BRIDGE_LEN - 0.2, 0.40, 0.10), moss)
        bevel_mesh(cope, 0.02, 2)
        paint_uv(cope, 0.55)
        for x in (-half + 0.28, half - 0.28):
            post = add_cube("bridge_endpost", (x, y, 0.52), (0.42, 0.42, 1.04), ashlar)
            bevel_mesh(post, 0.03, 2)
            paint_uv(post, 0.6)
    # Two clean arches and piers drop into the open river.
    for x in (-BRIDGE_LEN * 0.22, BRIDGE_LEN * 0.22):
        # Crown stays below the deck so no arch hump breaks the road plane.
        # One continuous arch ring. Separate wedge blocks read as saw teeth.
        # Span reaches into the pier and abutment so the ring ends stay buried.
        add_arch_ring("bridge_arch", 5.3, 2.15, DECK_WID, (x, 0, -2.42), ashlar, thick=0.32)
    pier = add_cube("bridge_pier", (0, 0, -1.45), (0.7, DECK_WID + 0.4, 2.7), ashlar)
    bevel_mesh(pier, 0.04, 2)
    paint_uv(pier, 0.55)
    for end in (-1, 1):
        abut = add_cube("bridge_abutment", (end * (half - 0.45), 0, -1.25), (0.9, DECK_WID + 0.5, 2.4), ashlar)
        bevel_mesh(abut, 0.04, 2)
        paint_uv(abut, 0.55)
        wing = add_cube("bridge_wing", (end * (half + 0.55), 0, -0.85), (1.1, DECK_WID + 1.3, 1.6), moss)
        bevel_mesh(wing, 0.04, 2)
        paint_uv(wing, 0.55)

    apply_all()
    join_named("bridge_stone")
    mins, maxs = world_bounds()
    for obj in meshes():
        obj.location.x -= (mins.x + maxs.x) * 0.5
        obj.location.y -= (mins.y + maxs.y) * 0.5
    apply_all()
    export_glb("bridge_stone")


def build_gnarled_tree(name, height, seed):
    reset()
    bark = image_mat(
        name + "_bark",
        os.path.join(PH, "bark_willow_02_diff_2k.jpg"),
        os.path.join(PH, "bark_willow_02_nor_gl_2k.jpg"),
        os.path.join(PH, "bark_willow_02_rough_2k.jpg"),
        color=(0.16, 0.13, 0.10, 1),
        roughness=0.9,
    )
    # One solid trunk. Root buttresses are the same rings, flared and tapered into the soil.
    rings = 22
    segs = 18
    verts = []
    faces = []
    for i in range(rings):
        t = i / (rings - 1)
        z = height * t
        rad = 0.32 * (1.0 - 0.58 * t)
        cx = math.sin(seed + z * 0.33) * 0.045 * z
        cy = math.cos(seed * 0.7 + z * 0.27) * 0.035 * z
        for s in range(segs):
            ang = math.tau * s / segs
            flare = 0.0
            if t < 0.18:
                lobe = 0.0
                for k in range(5):
                    root_ang = seed + k * (math.tau / 5.0)
                    delta = abs((ang - root_ang + math.pi) % math.tau - math.pi)
                    lobe = max(lobe, max(0.0, math.cos(min(delta, 1.15) / 1.15 * math.pi * 0.5)) ** 1.2)
                flare = lobe * ((1.0 - t / 0.18) ** 1.15) * 0.62
            r = rad + flare
            zz = max(0.0, z - flare * 0.22)
            verts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r, zz))
    for i in range(rings - 1):
        for s in range(segs):
            a = i * segs + s
            b = i * segs + (s + 1) % segs
            c = (i + 1) * segs + (s + 1) % segs
            d = (i + 1) * segs + s
            faces.append((a, b, c, d))
    bottom = len(verts)
    verts.append((0.0, 0.0, 0.0))
    top = len(verts)
    tip_z = height
    verts.append((math.sin(seed + tip_z * 0.33) * 0.045 * tip_z, math.cos(seed * 0.7 + tip_z * 0.27) * 0.035 * tip_z, tip_z))
    for s in range(segs):
        faces.append((bottom, (s + 1) % segs, s))
        a = (rings - 1) * segs + s
        b = (rings - 1) * segs + (s + 1) % segs
        faces.append((top, a, b))
    mesh = bpy.data.meshes.new(name + "_trunk")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    trunk = bpy.data.objects.new(name + "_trunk", mesh)
    bpy.context.scene.collection.objects.link(trunk)
    trunk.data.materials.append(bark)
    bpy.context.view_layer.objects.active = trunk
    trunk.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    sub = trunk.modifiers.new("smooth", "SUBSURF")
    sub.levels = 1
    sub.render_levels = 1
    bpy.ops.object.modifier_apply(modifier=sub.name)
    bark_tex = bpy.data.textures.new(name + "_bark_disp", "CLOUDS")
    bark_tex.noise_scale = 0.28
    disp = trunk.modifiers.new("bark", "DISPLACE")
    disp.texture = bark_tex
    disp.strength = 0.012
    disp.mid_level = 0.5
    bpy.ops.object.modifier_apply(modifier=disp.name)
    paint_uv(trunk, 0.65)
    bpy.ops.object.shade_smooth()
    for i in range(8):
        ang = seed + i * 0.78
        bz = height * (0.22 + (i % 4) * 0.10)
        length = 2.6 + (i % 3) * 0.4
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.14, radius2=0.04, depth=length, location=(math.cos(ang) * 0.18, math.sin(ang) * 0.18, bz))
        branch = bpy.context.active_object
        branch.name = name + "_branch"
        branch.rotation_euler.x = math.radians(74)
        branch.rotation_euler.z = ang
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        branch.data.materials.append(bark)
        paint_uv(branch, 0.65)
    join_named(name)
    joined = bpy.context.active_object
    bpy.context.view_layer.objects.active = joined
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    ground_and_center()
    export_glb(name)


def build_fern_clump(name, seed):
    reset()
    leaf = image_mat(name + "_leaf", None, None, None, color=(0.09, 0.13, 0.07, 1), roughness=0.9)
    for i in range(9):
        ang = seed + i * 0.7
        bpy.ops.mesh.primitive_plane_add(size=1.0, location=(math.cos(ang) * 0.18, math.sin(ang) * 0.18, 0.28))
        frond = bpy.context.active_object
        frond.scale = (0.12, 0.55, 1.0)
        frond.rotation_euler.x = math.radians(62)
        frond.rotation_euler.z = ang
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        frond.data.materials.append(leaf)
    join_named(name)
    ground_and_center()
    export_glb(name)


def build_grass_tuft(name, pale=False):
    reset()
    blade = image_mat(name + "_blade", None, None, None, color=(0.10, 0.13, 0.07, 1) if not pale else (0.16, 0.15, 0.08, 1), roughness=0.88)
    for i in range(14):
        ang = i * 0.45
        bpy.ops.mesh.primitive_cone_add(vertices=5, radius1=0.025, radius2=0.004, depth=0.55 + (i % 4) * 0.08, location=(math.cos(ang) * 0.12, math.sin(ang) * 0.12, 0.28))
        tuft = bpy.context.active_object
        tuft.rotation_euler.x = math.sin(ang) * 0.35
        tuft.rotation_euler.y = math.cos(ang) * 0.28
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        tuft.data.materials.append(blade)
    join_named(name)
    ground_and_center()
    export_glb(name)


def build_rock(name, sx, sy, sz, yaw):
    reset()
    stone = image_mat(
        name + "_stone",
        os.path.join(PH, "mossy_rock_diff_2k.jpg"),
        os.path.join(PH, "mossy_rock_nor_gl_2k.jpg"),
        os.path.join(PH, "mossy_rock_rough_2k.jpg"),
        color=(0.28, 0.30, 0.26, 1),
        roughness=0.88,
    )
    if stone.use_nodes:
        bsdf = stone.node_tree.nodes.get("Principled BSDF")
        if bsdf and "Metallic" in bsdf.inputs:
            bsdf.inputs["Metallic"].default_value = 0.0
        if bsdf and "Roughness" in bsdf.inputs:
            bsdf.inputs["Roughness"].default_value = 0.88
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, sz * 0.42))
    rock = bpy.context.active_object
    rock.name = name
    rock.scale = (sx, sy, sz)
    rock.rotation_euler.z = yaw
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bevel_mesh(rock, min(sx, sy, sz) * 0.18, 2)
    # Cut a couple of flat faces so the silhouette reads as broken stone, not a capsule.
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.subdivide(number_cuts=1)
    bpy.ops.object.mode_set(mode="OBJECT")
    for vert in rock.data.vertices:
        vert.co.x += math.sin(vert.co.y * 3.1 + yaw) * 0.04
        vert.co.y += math.cos(vert.co.x * 2.7 + yaw) * 0.03
        if vert.co.z < sz * 0.15:
            vert.co.z = min(vert.co.z, 0.02)
    rock.data.materials.append(stone)
    paint_uv(rock, 0.7)
    join_named(name)
    ground_and_center()
    # Seat the stone slightly into the ground.
    for obj in meshes():
        obj.location.z -= 0.06
    apply_all()
    export_glb(name)


def build_lantern():
    reset()
    iron = image_mat("road_lantern_iron", None, None, None, color=(0.15, 0.16, 0.17, 1), roughness=0.45)
    if iron.use_nodes:
        iron_bsdf = iron.node_tree.nodes.get("Principled BSDF")
        if iron_bsdf and "Metallic" in iron_bsdf.inputs:
            iron_bsdf.inputs["Metallic"].default_value = 0.7
    stone = image_mat(
        "road_lantern_stone",
        os.path.join(PH, "mossy_cobblestone_diff_2k.jpg"),
        os.path.join(PH, "mossy_cobblestone_nor_gl_2k.jpg"),
        os.path.join(PH, "mossy_cobblestone_rough_2k.jpg"),
        color=(0.22, 0.22, 0.20, 1),
        roughness=0.9,
    )
    glass = image_mat("road_lantern_glass", None, None, None, color=(0.72, 0.38, 0.12, 1), roughness=0.28)
    if glass.use_nodes:
        bsdf = glass.node_tree.nodes.get("Principled BSDF")
        if bsdf and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (1.0, 0.48, 0.14, 1)
            bsdf.inputs["Emission Strength"].default_value = 4.5
    bpy.ops.mesh.primitive_cone_add(radius1=0.28, radius2=0.16, depth=0.72, location=(0, 0, 0.36))
    plinth = bpy.context.active_object
    plinth.name = "lantern_bollard"
    plinth.data.materials.append(stone)
    paint_uv(plinth, 0.8)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.12, depth=0.12, location=(0, 0, 0.76))
    collar = bpy.context.active_object
    collar.name = "lantern_collar"
    collar.data.materials.append(iron)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.055, depth=2.15, location=(0, 0, 1.82))
    shaft = bpy.context.active_object
    shaft.name = "lantern_shaft"
    shaft.data.materials.append(iron)
    arm_pts = [(0.0, 2.88), (0.24, 3.00), (0.48, 2.94), (0.66, 2.72), (0.76, 2.48)]
    for i in range(len(arm_pts) - 1):
        x0, z0 = arm_pts[i]
        x1, z1 = arm_pts[i + 1]
        mx, mz = (x0 + x1) * 0.5, (z0 + z1) * 0.5
        length = math.hypot(x1 - x0, z1 - z0)
        bpy.ops.mesh.primitive_cylinder_add(radius=0.042, depth=length, location=(mx, 0, mz))
        seg = bpy.context.active_object
        seg.name = "lantern_arm"
        seg.rotation_euler.y = math.atan2(x1 - x0, z1 - z0)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        seg.data.materials.append(iron)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.018, depth=0.18, location=(0.76, 0, 2.36))
    hook = bpy.context.active_object
    hook.name = "lantern_hook"
    hook.data.materials.append(iron)
    cage_z = 2.02
    add_cube("lantern_bowl_top", (0.76, 0, cage_z + 0.24), (0.36, 0.36, 0.05), iron)
    add_cube("lantern_bowl_base", (0.76, 0, cage_z - 0.24), (0.32, 0.32, 0.05), iron)
    for sx, sy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        add_cube("lantern_bowl_bar", (0.76 + sx * 0.15, sy * 0.15, cage_z), (0.04, 0.04, 0.46), iron)
    add_cube("lantern_glass", (0.76, 0, cage_z), (0.28, 0.28, 0.42), glass)
    apply_all()
    join_named("road_lantern")
    ground_and_center()
    export_glb("road_lantern")


def name_embers():
    for obj in meshes():
        low = obj.name.lower()
        if "ember" in low or "flame" in low or "fire" in low:
            obj.name = "brazier_ember"
        elif "brazier" in low or "bowl" in low:
            obj.name = "brazier_bowl"


def build_brazier():
    load_unpacked("standing-iron-brazier")
    for obj in list(meshes()):
        if "ember" in obj.name.lower():
            bpy.data.objects.remove(obj, do_unlink=True)
    char = image_mat("road_brazier_char", None, None, None, color=(0.05, 0.035, 0.025, 1), roughness=0.92)
    coal = image_mat("brazier_ember", None, None, None, color=(0.55, 0.16, 0.04, 1), roughness=0.55)
    if coal.use_nodes:
        bsdf = coal.node_tree.nodes.get("Principled BSDF")
        if bsdf and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (1.0, 0.32, 0.06, 1)
            bsdf.inputs["Emission Strength"].default_value = 6.0
    mins, maxs = world_bounds()
    bowl_z = mins.z + (maxs.z - mins.z) * 0.72
    for i, yaw in enumerate((0.2, 1.3, 2.4, 3.5)):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.035, depth=0.28, location=(math.cos(yaw) * 0.06, math.sin(yaw) * 0.06, bowl_z))
        log = bpy.context.active_object
        log.name = "brazier_log"
        log.rotation_euler.x = math.radians(78)
        log.rotation_euler.z = yaw
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        log.data.materials.append(char)
    for i in range(7):
        ang = i * 0.9
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.035, location=(math.cos(ang) * 0.08, math.sin(ang) * 0.08, bowl_z + 0.02))
        bit = bpy.context.active_object
        bit.name = "brazier_ember"
        bit.data.materials.append(coal)
    name_embers()
    apply_all()
    finish_prop("road_brazier", max_x=0.95, max_y=0.95, max_z=1.25, tris=2200)


def build_tent():
    reset()
    canvas = image_mat(
        "road_tent_canvas",
        os.path.join(PH, "brown_mud_leaves_01_diff_2k.jpg"),
        os.path.join(PH, "brown_mud_leaves_01_nor_gl_2k.jpg"),
        os.path.join(PH, "brown_mud_leaves_01_rough_2k.jpg"),
        color=(0.28, 0.22, 0.16, 1),
        roughness=0.9,
    )
    oak = image_mat(
        "road_tent_oak",
        os.path.join(PH, "oak_wood_planks_diff_2k.jpg"),
        os.path.join(PH, "oak_wood_planks_nor_gl_2k.jpg"),
        os.path.join(PH, "oak_wood_planks_rough_2k.jpg"),
        color=(0.18, 0.12, 0.08, 1),
        roughness=0.86,
    )
    # Ridge tent with a solid opaque canvas roof. No open gable from the camera.
    add_cube("tent_floor", (0, 0, 0.03), (3.4, 2.3, 0.06), oak)
    left = add_cube("tent_roof_l", (-0.55, 0, 1.05), (1.85, 2.45, 0.08), canvas)
    left.rotation_euler.y = math.radians(38)
    right = add_cube("tent_roof_r", (0.55, 0, 1.05), (1.85, 2.45, 0.08), canvas)
    right.rotation_euler.y = math.radians(-38)
    add_cube("tent_ridge", (0, 0, 1.62), (0.12, 2.5, 0.12), oak)
    add_cube("tent_back", (0, 1.12, 0.78), (2.5, 0.08, 1.5), canvas)
    add_cube("tent_front_l", (-0.85, -1.12, 0.72), (0.9, 0.08, 1.4), canvas)
    add_cube("tent_front_r", (0.85, -1.12, 0.72), (0.9, 0.08, 1.4), canvas)
    add_cube("tent_door", (0, -1.10, 0.62), (0.72, 0.05, 1.2), oak)
    for x, y in ((-1.55, -1.05), (1.55, -1.05), (-1.55, 1.05), (1.55, 1.05)):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.045, depth=1.7, location=(x, y, 0.85))
        pole = bpy.context.active_object
        pole.name = "tent_pole"
        pole.data.materials.append(oak)
    apply_all()
    for obj in meshes():
        paint_uv(obj, 0.55)
    join_named("road_tent")
    ground_and_center()
    export_glb("road_tent")


def add_spoked_wheel(name, loc, oak, iron, fallen=False):
    bpy.ops.mesh.primitive_torus_add(major_radius=0.58, minor_radius=0.055, location=loc, major_segments=32, minor_segments=12)
    rim = bpy.context.active_object
    rim.name = name + "_rim"
    rim.rotation_euler.x = math.radians(78 if fallen else 90)
    rim.rotation_euler.z = math.radians(22 if fallen else 0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    rim.data.materials.append(oak)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.60, minor_radius=0.028, location=loc, major_segments=32, minor_segments=8)
    tire = bpy.context.active_object
    tire.name = name + "_tire"
    tire.rotation_euler.x = math.radians(78 if fallen else 90)
    tire.rotation_euler.z = math.radians(22 if fallen else 0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    tire.data.materials.append(iron)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.09, depth=0.16, location=loc)
    hub = bpy.context.active_object
    hub.name = name + "_hub"
    hub.rotation_euler.x = math.radians(78 if fallen else 90)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    hub.data.materials.append(iron)
    for i in range(12):
        ang = i * math.pi / 6
        bpy.ops.mesh.primitive_cone_add(radius1=0.028, radius2=0.016, depth=1.02, location=loc)
        spoke = bpy.context.active_object
        spoke.name = name + "_spoke"
        spoke.rotation_euler.x = math.radians(78 if fallen else 90)
        spoke.rotation_euler.z = ang
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        spoke.data.materials.append(oak)


def build_cart():
    reset()
    oak = image_mat(
        "road_cart_oak",
        os.path.join(PH, "wood_planks_dirt_diff_2k.jpg"),
        os.path.join(PH, "wood_planks_dirt_nor_gl_2k.jpg"),
        os.path.join(PH, "wood_planks_dirt_rough_2k.jpg"),
        color=(0.22, 0.15, 0.09, 1),
        roughness=0.84,
    )
    iron = image_mat("road_cart_iron", None, None, None, color=(0.10, 0.09, 0.08, 1), roughness=0.38)
    bed = add_cube("cart_bed", (0, 0, 0.68), (2.7, 1.38, 0.10), oak)
    bed.rotation_euler.z = math.radians(7)
    bed.rotation_euler.y = math.radians(-9)
    bevel_mesh(bed, 0.02, 2)
    for i in range(5):
        plank = add_cube("cart_plank", (-1.05 + i * 0.52, 0.0, 0.76), (0.48, 1.28, 0.05), oak)
        bevel_mesh(plank, 0.012, 1)
    add_cube("cart_side_l", (0.04, 0.66, 0.98), (2.5, 0.07, 0.52), oak)
    add_cube("cart_side_r", (-0.08, -0.62, 0.86), (2.3, 0.07, 0.46), oak)
    add_cube("cart_front", (1.28, 0.02, 0.94), (0.08, 1.22, 0.52), oak)
    add_spoked_wheel("cart_wheel", (-0.72, 0.82, 0.58), oak, iron, False)
    add_spoked_wheel("cart_wheel_fallen", (0.92, -0.98, 0.22), oak, iron, True)
    add_cube("cart_axle", (0.08, 0.06, 0.46), (0.12, 1.62, 0.12), iron)
    add_cube("cart_shaft", (1.78, 0.12, 0.40), (1.35, 0.08, 0.08), oak)
    apply_all()
    for obj in meshes():
        paint_uv(obj, 0.85)
    join_named("road_cart")
    ground_and_center()
    export_glb("road_cart")


def build_milestone():
    reset()
    stone = image_mat(
        "road_mile_stone",
        os.path.join(PH, "mossy_cobblestone_diff_2k.jpg"),
        os.path.join(PH, "mossy_cobblestone_nor_gl_2k.jpg"),
        os.path.join(PH, "mossy_cobblestone_rough_2k.jpg"),
        color=(0.30, 0.30, 0.28, 1),
        roughness=0.9,
    )
    moss = image_mat(
        "road_mile_moss",
        os.path.join(PH, "mossy_rock_diff_2k.jpg"),
        os.path.join(PH, "mossy_rock_nor_gl_2k.jpg"),
        os.path.join(PH, "mossy_rock_rough_2k.jpg"),
        color=(0.22, 0.24, 0.18, 1),
        roughness=0.92,
    )
    post = add_cube("mile_post", (0, 0, 0.72), (0.38, 0.28, 1.44), stone)
    paint_uv(post, 0.85)
    cap = add_cube("mile_cap", (0.02, 0, 1.48), (0.44, 0.34, 0.14), moss)
    paint_uv(cap, 0.85)
    base = add_cube("mile_base", (0, 0, 0.08), (0.58, 0.46, 0.16), moss)
    paint_uv(base, 0.8)
    apply_all()
    join_named("road_milestone")
    ground_and_center()
    export_glb("road_milestone")


def build_pillar():
    reset()
    stone = image_mat(
        "road_pillar_stone",
        os.path.join(PH, "mossy_cobblestone_diff_2k.jpg"),
        os.path.join(PH, "mossy_cobblestone_nor_gl_2k.jpg"),
        os.path.join(PH, "mossy_cobblestone_rough_2k.jpg"),
        color=(0.28, 0.28, 0.26, 1),
        roughness=0.9,
    )
    moss = image_mat(
        "road_pillar_moss",
        os.path.join(PH, "mossy_rock_diff_2k.jpg"),
        os.path.join(PH, "mossy_rock_nor_gl_2k.jpg"),
        os.path.join(PH, "mossy_rock_rough_2k.jpg"),
        color=(0.20, 0.22, 0.18, 1),
        roughness=0.92,
    )
    shaft = add_cube("gate_pillar", (0, 0, 1.15), (0.72, 0.72, 2.3), stone)
    paint_uv(shaft, 0.7)
    cap = add_cube("gate_cap", (0, 0, 2.38), (0.86, 0.86, 0.18), moss)
    paint_uv(cap, 0.7)
    base = add_cube("gate_base", (0, 0, 0.12), (0.92, 0.92, 0.24), moss)
    paint_uv(base, 0.7)
    apply_all()
    join_named("road_pillar")
    ground_and_center()
    export_glb("road_pillar")


def scale_xyz(sx, sy, sz):
    for obj in meshes():
        obj.scale.x *= sx
        obj.scale.y *= sy
        obj.scale.z *= sz
    apply_all()
    ground_and_center()


def fit_wall(name, length, depth, height, yaw=0):
    if yaw:
        rotate_z(yaw)
    mins, maxs = world_bounds()
    size = maxs - mins
    scale_xyz(length / max(size.x, 1e-4), depth / max(size.y, 1e-4), height / max(size.z, 1e-4))
    decimate_if_heavy(1600)
    join_named(name)
    export_glb(name)


def build_walls():
    load_unpacked("castle-curtain-wall-straight")
    fit_wall("road_cliff_a", 7.4, 2.4, 4.4)
    load_unpacked("castle-curtain-wall-straight")
    fit_wall("road_cliff_b", 7.2, 2.3, 4.1, yaw=8)
    load_unpacked("castle-curtain-wall-end-cap")
    fit_wall("road_cliff_end", 4.6, 2.4, 4.2)
    load_unpacked("stone-wall")
    finish_prop("road_outcrop", max_x=5.6, max_y=2.4, max_z=1.8, tris=5200)
    load_unpacked("rock-outcrop")
    finish_prop("road_outcrop_b", max_x=5.4, max_y=3.2, max_z=2.1, tris=4200)


def prep_watchtower():
    load_unpacked("wooden-palisade-watchtower")
    # Sink the earth bank so the posts meet the road plane, then keep the roof opaque.
    mins, maxs = world_bounds()
    for obj in meshes():
        obj.location.z -= mins.z
    apply_all()
    finish_prop("road_watchtower", max_x=4.4, max_y=4.4, max_z=8.4, tris=4200)


def main():
    build_gnarled_tree("road_dead", 8.2, 0.4)
    build_gnarled_tree("road_dead_b", 7.4, 1.7)
    build_gnarled_tree("road_snag", 9.0, 2.4)
    build_gnarled_tree("road_alder", 8.8, 0.9)
    build_gnarled_tree("road_beech", 9.6, 3.1)
    load_ph("rock_moss_set_01")
    keep_largest()
    finish_prop("road_rock_a", max_x=2.2, max_y=1.7, tris=14000)
    load_ph("boulder_01")
    finish_prop("road_rock_b", max_x=1.8, max_y=1.4, tris=12000, yaw=34)
    load_ph("namaqualand_boulder_02")
    finish_prop("road_rock_c", max_x=1.5, max_y=1.2, tris=12000, yaw=18)
    load_ph("dead_tree_trunk_02")
    finish_prop("road_log", max_x=3.8, max_y=0.85, max_z=0.7, tris=5000)
    load_ph("fern_02")
    finish_prop("road_bush_a", max_x=1.55, max_y=1.4, tris=9000, keep_clip=True)
    load_ph("fern_02")
    finish_prop("road_bush_b", max_x=1.4, max_y=1.3, tris=9000, keep_clip=True, yaw=48)
    load_ph("fern_02")
    finish_prop("road_fern", max_x=1.7, max_y=1.55, tris=9000, keep_clip=True)
    load_ph("fern_02")
    finish_prop("road_fern_b", max_x=1.5, max_y=1.35, tris=9000, keep_clip=True, yaw=36)
    load_unpacked("common-reed")
    finish_prop("road_reed", max_x=1.6, max_y=1.4, max_z=2.1, tris=1800, keep_clip=True)
    build_grass_tuft("road_grass")
    load_unpacked("moss-tufts")
    finish_prop("road_moss", max_x=0.9, max_y=0.9, tris=600, keep_clip=True)
    load_unpacked("roundpole-fence")
    finish_prop("road_fence", max_x=3.1, max_z=1.35, tris=2200)
    load_unpacked("wooden-gate")
    finish_prop("road_gate", max_x=3.3, max_z=1.55, tris=800)
    load_unpacked("wooden-palisade-straight")
    finish_prop("road_palisade", max_x=4.1, max_z=3.3, tris=1800)
    load_ph("wooden_crate_01")
    mins, maxs = world_bounds()
    size = maxs - mins
    if size.z <= size.x and size.z <= size.y:
        for obj in meshes():
            obj.rotation_euler.x += math.radians(90)
        apply_all()
        ground_and_center()
    finish_prop("road_crate", max_x=0.70, max_y=0.70, max_z=0.62, tris=2500)
    load_ph("wine_barrel_01")
    finish_prop("road_barrel", max_x=0.8, max_y=0.8, max_z=0.98, tris=3500)
    load_unpacked("laden-wooden-handcart")
    finish_prop("road_handcart", max_x=2.4, max_y=1.4, tris=1800)
    reset()
    oak = image_mat("road_wheel_oak", os.path.join(PH, "wood_planks_dirt_diff_2k.jpg"), os.path.join(PH, "wood_planks_dirt_nor_gl_2k.jpg"), os.path.join(PH, "wood_planks_dirt_rough_2k.jpg"), color=(0.22, 0.15, 0.09, 1), roughness=0.84)
    iron = image_mat("road_wheel_iron", None, None, None, color=(0.08, 0.07, 0.06, 1), roughness=0.42)
    add_spoked_wheel("road_wheel", (0, 0, 0.62), oak, iron, False)
    apply_all()
    join_named("road_wheel")
    ground_and_center()
    export_glb("road_wheel")
    build_brazier()
    build_lantern()
    build_bridge()
    build_tent()
    build_cart()
    build_milestone()
    build_pillar()
    build_walls()
    prep_watchtower()
    print("north road export done")


if __name__ == "__main__":
    main()
