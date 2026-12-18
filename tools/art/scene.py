# Mock town square ("after" concept) built only from kit pieces. blender -b -P scene.py -- out.png
import bpy, sys, os, math
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kitlib import KIT
argv = sys.argv[sys.argv.index('--') + 1:]
out = argv[0]
light_mode = 'game' if '--light=game' in argv else 'proposed'
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
with bpy.data.libraries.load(os.path.join(KIT, 'scripts', 'kit.blend')) as (src, dst):
    dst.objects = list(src.objects)
lib = {o.name: o for o in dst.objects if o}
R = Vector((1, 1, 0)).normalized(); U = Vector((-1, 1, 0)).normalized()
def put(name, sx, sy, face=0.0, s=1.0):
    """sx, sy in screen-aligned metres (x right, y up the screen). face = degrees; 0 = front faces the camera."""
    o = bpy.data.objects.new(name, lib[name].data)
    sc.collection.objects.link(o)
    o.location = R * sx + U * sy
    o.rotation_euler = (0, 0, math.radians(45 + face)); o.scale = (s, s, s)
    return o
# square
put('well', 0.5, 0.5, 10)
put('chapel', -9.5, 11.5, 12)
put('inn', 11.5, 7.5, -22)
put('house_a', -14.5, -1.0, 68)
put('house_b', 14.5, -4.0, -72)
put('house_a', 3.0, 17.0, -6, 0.95)
put('house_b', -2.5, 19.0, 15)
put('market_stall', -5.0, -2.5, 18)
put('market_stall', 5.5, -1.2, -25)
# south gate and wall run
put('town_gate', 0.5, -13.0, 0)
put('town_wall', -9.6, -13.6, -4)
put('town_wall', 10.6, -13.2, 6)
put('town_wall', -16.0, -12.6, -14)
put('town_wall', 17.0, -11.8, 18)
for x, y in ((-3.2, 4.0), (4.6, 3.6), (-7.2, -8.0), (7.6, -8.0), (-11.0, 5.5)):
    put('lantern_post', x, y, 30 if x < 0 else -30)
for x in (-3.3, 4.3):
    put('torch_post', x, -10.4)
put('banner', -1.8, 7.2, 20)
put('signpost', 2.4, -8.0, -10)
for i, (x, y, n) in enumerate([(8.2, 3.8, 'barrel'), (8.9, 4.4, 'barrel'), (9.1, 3.2, 'crate'), (-7.6, -3.8, 'crate'), (-7.0, -4.6, 'barrel'), (6.9, -3.2, 'crate'), (-12.0, 2.8, 'barrel'), (12.5, -0.5, 'chest')]):
    put(n, x, y, i * 23)
put('tree_oak', -17.5, 9.5, 20); put('tree_oak', 18.0, 14.0, -40, 0.9); put('tree_pine', -19.0, 16.0, 0)
put('bush_a', -11.0, 8.0, 0); put('bush_b', 8.5, 10.5, 30); put('bush_a', 13.0, -9.0, 60); put('bush_b', -12.5, -9.0, 10)
for x, y in ((-6.5, 9.0), (6.2, 11.5), (-13.5, -6.5), (15.5, -7.5), (-4.0, -11.0), (5.5, -11.5), (16.0, 3.0)):
    put('grass_tufts', x, y, x * 10)
put('rock_c', -15.5, -7.5, 0); put('rock_a', 17.0, 5.5, 40)
# scale stand-ins (2 m figures, not kit art)
fig = bpy.data.materials.new('fig'); fig.diffuse_color = (0.12, 0.1, 0.1, 1); fig.use_nodes = True
fig.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.09, 0.07, 0.07, 1)
for x, y in ((1.8, -2.0), (-1.5, 1.8), (3.2, 2.6), (-0.6, -9.0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.38, depth=1.5, location=R * x + U * y + Vector((0, 0, 0.75)))
    bpy.context.object.data.materials.append(fig)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=0.3, location=R * x + U * y + Vector((0, 0, 1.75)))
    bpy.context.object.data.materials.append(fig)
# ground: cobble square blending into grass by a soft noise mask (like the game's tile blend, but organic)
bpy.ops.mesh.primitive_plane_add(size=120)
g = bpy.context.object
gm = bpy.data.materials.new('ground'); gm.use_nodes = True; nt = gm.node_tree; bs = nt.nodes['Principled BSDF']
tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (120 / 2.0, 120 / 2.0, 1)
nt.links.new(tc.outputs['UV'], mp.inputs['Vector'])
def img(name):
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(KIT, 'textures', name)); nt.links.new(mp.outputs['Vector'], t.inputs['Vector']); return t
cob, gra, dirt = img('cobble.png'), img('grass.png'), img('dirt.png')
# mask: distance from the square centre + noise
geo = nt.nodes.new('ShaderNodeNewGeometry')
sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(geo.outputs['Position'], sep.inputs[0])
d = nt.nodes.new('ShaderNodeMath'); d.operation = 'LENGTH' if False else 'ADD'
vec = nt.nodes.new('ShaderNodeVectorMath'); vec.operation = 'LENGTH'
sc_v = nt.nodes.new('ShaderNodeVectorMath'); sc_v.operation = 'MULTIPLY'; sc_v.inputs[1].default_value = (1.0, 1.35, 0)
nt.links.new(geo.outputs['Position'], sc_v.inputs[0]); nt.links.new(sc_v.outputs[0], vec.inputs[0])
nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 0.18; nt.links.new(geo.outputs['Position'], nz.inputs['Vector'])
mx = nt.nodes.new('ShaderNodeMath'); mx.operation = 'MULTIPLY_ADD'; mx.inputs[1].default_value = 9.0
nt.links.new(nz.outputs['Fac'], mx.inputs[0]); mx.inputs[2].default_value = 0.0
add = nt.nodes.new('ShaderNodeMath'); add.operation = 'ADD'; nt.links.new(vec.outputs['Value'], add.inputs[0]); nt.links.new(mx.outputs[0], add.inputs[1])
mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 20.0; mr.inputs['From Max'].default_value = 24.0
nt.links.new(add.outputs[0], mr.inputs['Value'])
m1 = nt.nodes.new('ShaderNodeMix'); m1.data_type = 'RGBA'
nt.links.new(mr.outputs[0], m1.inputs['Factor']); nt.links.new(cob.outputs['Color'], m1.inputs[6]); nt.links.new(gra.outputs['Color'], m1.inputs[7])
# dirt lane out through the gate
mr2 = nt.nodes.new('ShaderNodeMapRange'); mr2.inputs['From Min'].default_value = 0.62; mr2.inputs['From Max'].default_value = 0.7
nz2 = nt.nodes.new('ShaderNodeTexNoise'); nz2.inputs['Scale'].default_value = 0.35; nt.links.new(geo.outputs['Position'], nz2.inputs['Vector'])
nt.links.new(nz2.outputs['Fac'], mr2.inputs['Value'])
m2 = nt.nodes.new('ShaderNodeMix'); m2.data_type = 'RGBA'
mulf = nt.nodes.new('ShaderNodeMath'); mulf.operation = 'MULTIPLY'; nt.links.new(mr2.outputs[0], mulf.inputs[0]); mulf.inputs[1].default_value = 0.55
nt.links.new(mulf.outputs[0], m2.inputs['Factor']); nt.links.new(m1.outputs[2], m2.inputs[6]); nt.links.new(dirt.outputs['Color'], m2.inputs[7])
nt.links.new(m2.outputs[2], bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = 0.92
g.data.materials.append(gm)
# lights
key = bpy.data.lights.new('key', 'SUN'); key.energy = 1.6; key.color = (1.0, 0.84, 0.66); key.angle = math.radians(10)
ko = bpy.data.objects.new('key', key); sc.collection.objects.link(ko)
dv = Vector((-70, 36, 120)) if light_mode == 'game' else Vector((-1.0, -0.6, 1.5))
ko.rotation_euler = dv.normalized().to_track_quat('Z', 'Y').to_euler()
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.42, 0.36, 0.33, 1)
w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9
def warm(x, y, z, p=220, c=(1.0, 0.62, 0.3)):
    L = bpy.data.lights.new('w', 'POINT'); L.energy = p; L.color = c; L.shadow_soft_size = 0.6
    o = bpy.data.objects.new('w', L); sc.collection.objects.link(o); o.location = R * x + U * y + Vector((0, 0, z))
for x, y in ((-3.2, 4.0), (4.6, 3.6), (-7.2, -8.0), (7.6, -8.0), (-11.0, 5.5)):
    warm(x + 0.6, y + 0.4, 2.4)
for x in (-3.3, 4.3):
    warm(x, -10.4, 3.0, 320, (1.0, 0.5, 0.22))
warm(9.0, 4.5, 2.2, 160); warm(-6.0, 9.0, 2.5, 140)
# camera: game eye direction, ortho, framed like the before screenshot
cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'; cam.ortho_scale = 40; cam.clip_end = 400
co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
eye = Vector((1, -1, 1.65)).normalized(); target = R * 0 + U * 0.5
co.location = target + eye * 90; co.rotation_euler = (-eye).to_track_quat('-Z', 'Y').to_euler()
sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3
sc.render.resolution_x, sc.render.resolution_y = 1600, 900
sc.view_settings.view_transform = 'Standard'
sc.render.filepath = out
bpy.ops.render.render(write_still=True)
print('RENDERED', out)
