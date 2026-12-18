# Grimhaven kit builder. Run: blender -b -P build.py -- [names...]
import bpy, sys, os, math, random, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib, kitlib; importlib.reload(kitlib)
from kitlib import *
import pieces_nature, pieces_town, pieces_grave, pieces_extra, pieces_gallows, pieces_pilgrim
REG = {}
for mod in (pieces_nature, pieces_town, pieces_grave, pieces_extra, pieces_gallows, pieces_pilgrim):
    REG.update(mod.PIECES)

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
names = [a for a in argv if not a.startswith('-')] or list(REG)
OUTM = os.path.join(KIT, 'models'); TMP = os.path.join(KIT, 'models', '_tmp')
os.makedirs(TMP, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
blend = os.path.join(KIT, 'scripts', 'kit.blend')
stats = {}
for n in names:
    ob = REG[n]().build()
    coll = bpy.data.collections.get(ob['cat']) or bpy.data.collections.new(ob['cat'])
    if coll.name not in bpy.context.scene.collection.children: bpy.context.scene.collection.children.link(coll)
    coll.objects.link(ob)
    for o in bpy.context.selected_objects: o.select_set(False)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    kw = dict(filepath=os.path.join(TMP, n + '.gltf'), export_format='GLTF_SEPARATE', use_selection=True,
              export_yup=True, export_apply=True, export_keep_originals=True, export_normals=True,
              export_texcoords=True, export_materials='EXPORT', export_extras=False, export_cameras=False, export_lights=False)
    try:
        bpy.ops.export_scene.gltf(**kw, export_vertex_color='ACTIVE')
    except TypeError:
        bpy.ops.export_scene.gltf(**kw, export_colors=True)
    ob.select_set(False)
    d = [v.co for v in ob.data.vertices]
    stats[n] = dict(cat=ob['cat'], tris=tris(ob), budget=ob['budget'],
                    size=[round(max(c[i] for c in d) - min(c[i] for c in d), 2) for i in range(3)])
    print('BUILT', n, stats[n])
# merge into the kit .blend so previews can load any subset
if os.path.exists(blend) and len(names) < len(REG):
    keep = set(names)
    with bpy.data.libraries.load(blend) as (src, dst):
        dst.objects = [o for o in src.objects if o not in keep]
    for o in dst.objects:
        if o is None: continue
        coll = bpy.data.collections.get(o.get('cat', 'prop')) or bpy.data.collections.new(o.get('cat', 'prop'))
        if coll.name not in bpy.context.scene.collection.children: bpy.context.scene.collection.children.link(coll)
        coll.objects.link(o)
tmpb = blend + '.new.blend'
bpy.ops.wm.save_as_mainfile(filepath=tmpb)
os.replace(tmpb, blend)
sp = os.path.join(KIT, 'scripts', 'stats.json')
old = json.load(open(sp)) if os.path.exists(sp) else {}
old.update(stats); json.dump(old, open(sp, 'w'), indent=1)
