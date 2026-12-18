# Contact-sheet / scene renderer. blender -b -P preview.py -- out.png name1 name2 ... [--cols N] [--labels]
import bpy, sys, os, math
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kitlib import KIT, ATLAS
argv = sys.argv[sys.argv.index('--') + 1:]
out = argv[0]; opts = [a for a in argv[1:] if a.startswith('--')]; names = [a for a in argv[1:] if not a.startswith('--')]
cols = int(next((o.split('=')[1] for o in opts if o.startswith('--cols=')), 0) or 0)
res = next((o.split('=')[1] for o in opts if o.startswith('--res=')), '1600x1000').split('x')
mood = next((o.split('=')[1] for o in opts if o.startswith('--mood=')), 'outdoor')
blend = os.path.join(KIT, 'scripts', 'kit.blend')
bpy.ops.wm.read_factory_settings(use_empty=True)
with bpy.data.libraries.load(blend) as (src, dst):
    dst.objects = [o for o in src.objects if (not names or o in names)]
objs = {o.name: o for o in dst.objects if o}
order = [n for n in (names or sorted(objs)) if n in objs]
sc = bpy.context.scene
# grid layout by footprint
cols = cols or max(1, math.ceil(math.sqrt(len(order) * 1.6)))
x = y = 0; rowh = 0; placed = []
sizes = {}
for n in order:
    o = objs[n]; sc.collection.objects.link(o)
    vs = [v.co for v in o.data.vertices]
    sizes[n] = (max(v.x for v in vs) - min(v.x for v in vs), max(v.y for v in vs) - min(v.y for v in vs), max(v.z for v in vs))
cell = max(max(s[0], s[1]) for s in sizes.values()) * 1.0 + 0.8
R = Vector((1, 1, 0)).normalized(); Dn = Vector((1, -1, 0)).normalized()
rows = math.ceil(len(order) / cols)
for i, n in enumerate(order):
    c, r = i % cols, i // cols
    o = objs[n]; o.location = (c - (cols - 1) / 2) * cell * R + (r - (rows - 1) / 2) * cell * Dn
    o.rotation_euler = (0, 0, math.radians(-45 + 20))
cx, cy = 0.0, 0.0
if '--labels' in opts:
    lm = bpy.data.materials.new('label'); lm.use_nodes = True
    em = lm.node_tree.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = (0.95, 0.9, 0.78, 1); em.inputs['Strength'].default_value = 1.2
    lm.node_tree.links.new(em.outputs[0], lm.node_tree.nodes['Material Output'].inputs['Surface'])
    for n in order:
        cu = bpy.data.curves.new('lbl_' + n, 'FONT'); cu.body = n; cu.size = cell * 0.085; cu.align_x = 'CENTER'
        t = bpy.data.objects.new('lbl_' + n, cu); sc.collection.objects.link(t)
        t.location = objs[n].location + Dn * cell * 0.45 + Vector((0, 0, 0.05))
        t.rotation_euler = (math.radians(40), 0, math.radians(45))
        cu.materials.append(lm)
# ground
bpy.ops.mesh.primitive_plane_add(size=1, location=(cx, cy, 0))
g = bpy.context.object; g.scale = ((cols + rows) * cell + 30, (cols + rows) * cell + 30, 1)
gm = bpy.data.materials.new('ground'); gm.use_nodes = True; nt = gm.node_tree
tex = nt.nodes.new('ShaderNodeTexImage')
gtex = {'town': 'cobble.png', 'crypt': 'crypt.png'}.get(mood, 'grass.png')
tex.image = bpy.data.images.load(os.path.join(KIT, 'textures', gtex))
mp = nt.nodes.new('ShaderNodeMapping'); tc = nt.nodes.new('ShaderNodeTexCoord')
nt.links.new(tc.outputs['Object'], mp.inputs['Vector']); mp.inputs['Scale'].default_value = (g.scale[0] / 3.3, g.scale[1] / 3.3, 1)
nt.links.new(mp.outputs['Vector'], tex.inputs['Vector'])
nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 0.09 * g.scale[0]; nz.inputs['Detail'].default_value = 2
nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
ramp = nt.nodes.new('ShaderNodeValToRGB'); cr = ramp.color_ramp
cr.elements[0].color = (0.78, 0.8, 0.86, 1); cr.elements[1].color = (1.12, 1.04, 0.86, 1)
nt.links.new(nz.outputs['Fac'], ramp.inputs['Fac'])
mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1.0
nt.links.new(tex.outputs['Color'], mx.inputs[6]); nt.links.new(ramp.outputs['Color'], mx.inputs[7])
nt.links.new(mx.outputs[2], nt.nodes['Principled BSDF'].inputs['Base Color'])
nt.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.92
g.data.materials.append(gm)
# light: game key light comes from (-70, 120, -36) three.js => blender (-70, 36, 120)
key = bpy.data.lights.new('key', 'SUN'); key.energy = {'town': 2.6, 'crypt': 2.0}.get(mood, 3.2)
key.color = {'town': (1.0, 0.82, 0.64), 'crypt': (0.82, 0.77, 0.91)}.get(mood, (0.86, 0.9, 1.0)); key.angle = math.radians(8)
ko = bpy.data.objects.new('key', key); sc.collection.objects.link(ko)
d = (Vector((-70, 36, 120)) if '--light=game' in opts else Vector((-1.0, -0.6, 1.5))).normalized()  # default: proposed key light from camera-left/front (see notes); ko.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs['Color'].default_value = {'town': (0.42, 0.33, 0.26, 1), 'crypt': (0.26, 0.24, 0.36, 1)}.get(mood, (0.36, 0.44, 0.56, 1))
w.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.5
# camera: game eye direction (1, 1.65, 1) three.js => blender (1, -1, 1.65)
cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'
co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
eye = Vector((1, -1, 1.65)).normalized()
target = Vector((cx, cy, 1.2))
co.location = target + eye * 80; co.rotation_euler = (-eye).to_track_quat('-Z', 'Y').to_euler()
W, H = int(res[0]), int(res[1])
maxh = max(s[2] for s in sizes.values())
proj_w = cols * cell; proj_h = rows * cell * 0.757 + maxh * 0.65
cam.ortho_scale = max(proj_w, proj_h * W / H) * 1.0
target.z = maxh * 0.3; co.location = target + eye * 80
cam.clip_end = 400
sc.render.engine = 'CYCLES'; sc.cycles.samples = int(next((o.split('=')[1] for o in opts if o.startswith('--samples=')), 24))
sc.cycles.use_denoising = True; sc.cycles.device = 'CPU'; sc.cycles.max_bounces = 3
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
sc.render.film_transparent = False
sc.render.filepath = out
bpy.ops.render.render(write_still=True)
print('RENDERED', out)
