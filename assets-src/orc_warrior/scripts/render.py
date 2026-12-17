
import bpy, sys, math, os
from mathutils import Vector, Matrix, Quaternion, Euler
OUT='/workspace/grimhaven-blender/orc-warrior'
R=OUT+'/renders'; os.makedirs(R,exist_ok=True)
argv=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
TASKS=set(argv[0].split(',')) if argv else {'bare','armor','pose','explode'}
RES=int(argv[1]) if len(argv)>1 else 640
sc=bpy.context.scene
rig=bpy.data.objects['Orc_Rig']
armor=[o for o in bpy.data.collections['ArmorSet1'].objects]+([o for o in bpy.data.collections['Weapons'].objects] if 'Weapons' in bpy.data.collections else [])
meshes=[o for o in sc.objects if o.type=='MESH']

# Art direction (Dec 16, 2026): hand-painted stylized WoW look, soft warm light, NO outlines/toon.
# Set GH_STYLE=toon to get the old cel-shaded preview.
STYLE=os.environ.get('GH_STYLE','paint')
if STYLE=='paint':
    for m in bpy.data.materials:
        if not (m.name.startswith('M_') and m.use_nodes): continue
        for n in m.node_tree.nodes:
            if n.type=='BSDF_PRINCIPLED':
                n.inputs['Roughness'].default_value=max(0.65,n.inputs['Roughness'].default_value)
                try: n.inputs['Specular IOR Level'].default_value=0.22
                except Exception: pass
                n.inputs['Metallic'].default_value=0.0
    w=bpy.data.worlds.new('W'); sc.world=w; w.use_nodes=True
    w.node_tree.nodes['Background'].inputs[0].default_value=(0.19,0.15,0.12,1); w.node_tree.nodes['Background'].inputs[1].default_value=0.9
    sd=bpy.data.lights.new('Key','SUN'); sd.energy=3.5; sd.color=(1.0,0.86,0.68); sd.angle=math.radians(28); key=bpy.data.objects.new('Key',sd); sc.collection.objects.link(key)
    rl=bpy.data.lights.new('Rim','SUN'); rl.energy=1.1; rl.color=(0.75,0.82,1.0); rl.angle=math.radians(30); rim=bpy.data.objects.new('Rim',rl); sc.collection.objects.link(rim)
    bpy.ops.mesh.primitive_circle_add(vertices=64,radius=1.6,fill_type='NGON',location=(0,0,0))
    floor=bpy.context.object; fm=bpy.data.materials.new('Floor'); fm.use_nodes=True
    fb=fm.node_tree.nodes['Principled BSDF']; fb.inputs[0].default_value=(0.16,0.12,0.09,1); fb.inputs['Roughness'].default_value=1.0
    floor.data.materials.append(fm)
    key.rotation_euler=Euler((math.radians(50),0,math.radians(-35)))
else:
    # ---- toon preview materials (render-only, the .blend is not saved) ----
    out_m=bpy.data.materials.new('Outline'); out_m.use_nodes=True
    nt=out_m.node_tree; nt.nodes.clear(); e=nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value=(0.01,0.008,0.006,1); o=nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(e.outputs[0],o.inputs[0])
    out_m.use_backface_culling=True
    def toonify(m):
        nt=m.node_tree; N=nt.nodes; L=nt.links
        tex=[n for n in N if n.type=='TEX_IMAGE'][0]
        tn=tex.name
        for n in [n for n in N if n.name!=tn]: N.remove(n)
        tex=N[tn]
        d=N.new('ShaderNodeBsdfDiffuse'); s2r=N.new('ShaderNodeShaderToRGB'); L.new(d.outputs[0],s2r.inputs[0])
        bw=N.new('ShaderNodeRGBToBW'); L.new(s2r.outputs[0],bw.inputs[0])
        cr=N.new('ShaderNodeValToRGB'); cr.color_ramp.interpolation='CONSTANT'
        el=cr.color_ramp.elements; el[0].position=0.0; el[0].color=(0.42,0.42,0.46,1); el[1].position=0.08; el[1].color=(0.72,0.71,0.72,1)
        e3=el.new(0.35); e3.color=(1.0,0.98,0.95,1)
        L.new(bw.outputs[0],cr.inputs[0])
        mx=N.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1.0
        L.new(tex.outputs[0],mx.inputs[6]); L.new(cr.outputs[0],mx.inputs[7])
        em=N.new('ShaderNodeEmission'); L.new(mx.outputs[2],em.inputs[0]); em.inputs[1].default_value=1.0
        o=N.new('ShaderNodeOutputMaterial'); L.new(em.outputs[0],o.inputs[0])
    for m in bpy.data.materials:
        if m.name.startswith('M_'): toonify(m)
    for ob in meshes:
        ob.data.materials.append(out_m)
        sm=ob.modifiers.new('outline','SOLIDIFY'); sm.thickness=0.009 if not ob.name.startswith('Weapon_') else 0.005; sm.offset=1.0
        sm.use_flip_normals=True; sm.use_rim=False; sm.material_offset=len(ob.data.materials)-1; sm.use_even_offset=False

    # ---- stage ----
    w=bpy.data.worlds.new('W'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(0.045,0.043,0.042,1); w.node_tree.nodes['Background'].inputs[1].default_value=0.6
    sd=bpy.data.lights.new('Key','SUN'); sd.energy=3.2; sd.angle=math.radians(4); key=bpy.data.objects.new('Key',sd); sc.collection.objects.link(key)
    key.rotation_euler=Euler((math.radians(50),0,math.radians(-35)))
    rl=bpy.data.lights.new('Rim','SUN'); rl.energy=1.2; rim=bpy.data.objects.new('Rim',rl); sc.collection.objects.link(rim)
    rim.rotation_euler=Euler((math.radians(-60),0,math.radians(20)))
    bpy.ops.mesh.primitive_circle_add(vertices=64,radius=1.6,fill_type='NGON',location=(0,0,0))
    floor=bpy.context.object; fm=bpy.data.materials.new('Floor'); fm.use_nodes=True
    N=fm.node_tree.nodes; L=fm.node_tree.links; N.clear()
    d=N.new('ShaderNodeBsdfDiffuse'); s2r=N.new('ShaderNodeShaderToRGB'); L.new(d.outputs[0],s2r.inputs[0])
    cr=N.new('ShaderNodeValToRGB'); cr.color_ramp.interpolation='CONSTANT'; cr.color_ramp.elements[0].color=(0.03,0.028,0.027,1); cr.color_ramp.elements[1].position=0.05; cr.color_ramp.elements[1].color=(0.075,0.07,0.066,1)
    bw=N.new('ShaderNodeRGBToBW'); L.new(s2r.outputs[0],bw.inputs[0]); L.new(bw.outputs[0],cr.inputs[0])
    em=N.new('ShaderNodeEmission'); L.new(cr.outputs[0],em.inputs[0]); o=N.new('ShaderNodeOutputMaterial'); L.new(em.outputs[0],o.inputs[0])
    floor.data.materials.append(fm)

sc.render.engine='BLENDER_EEVEE_NEXT'; sc.eevee.taa_render_samples=8
try: sc.eevee.use_shadows=True
except Exception: pass
sc.view_settings.view_transform='Standard' if STYLE!='paint' else 'AgX'
if STYLE=='paint':
    try: sc.view_settings.look='AgX - Medium High Contrast'
    except Exception: pass
    sc.eevee.taa_render_samples=16
cd=bpy.data.cameras.new('Cam'); cam=bpy.data.objects.new('Cam',cd); sc.collection.objects.link(cam); sc.camera=cam
cd.type='ORTHO'
def shoot(path, ang, zc=1.05, scale=2.75, el=8, w=RES, h=None):
    sc.render.resolution_x=w; sc.render.resolution_y=h or int(RES*1.25)
    cd.ortho_scale=scale
    a=math.radians(ang); e=math.radians(el); r=8
    cam.location=(math.sin(a)*math.cos(e)*r, -math.cos(a)*math.cos(e)*r, zc+math.sin(e)*r)
    cam.rotation_euler=(Vector((0,0,zc))-cam.location).to_track_quat('-Z','Y').to_euler()
    key.rotation_euler=Euler((math.radians(50),0,math.radians(-35)+a))
    rim.rotation_euler=Euler((math.radians(-60),0,math.radians(160)+a))
    sc.render.filepath=path; bpy.ops.render.render(write_still=True); return path

ALL_SLOTS={'helm','shoulders','chest','gloves','belt','legs','boots','weapon'}
def equip(slots):
    """show exactly these gear slots; body patches under an equipped slot are hidden (like the game will do)"""
    for o in armor: o.hide_render = o.get('slot') not in slots
    for o in sc.objects:
        if o.get('bodyPart'): o.hide_render = o['bodyPart'] in slots
def show_armor(v): equip(ALL_SLOTS if v else set())
VIEWS=((0,'front'),(40,'34'),(90,'side'),(180,'back'))
if 'bare' in TASKS:
    show_armor(False)
    for a,t in VIEWS: shoot(R+'/bare_%s.png'%t,a)
if 'armor' in TASKS:
    show_armor(True)
    for a,t in VIEWS: shoot(R+'/armor_%s.png'%t,a)
if 'face' in TASKS:
    show_armor(False); shoot(R+'/face_bare.png',25,zc=1.62,scale=0.75,el=4)
    show_armor(True); shoot(R+'/face_armor.png',25,zc=1.6,scale=0.95,el=4)
if 'pose' in TASKS:
    show_armor(True)
    pb=rig.pose.bones
    def rot(name, axis, deg):
        b=rig.data.bones[name]; M=b.matrix_local.to_3x3()
        q=Quaternion(Vector(axis),math.radians(deg))
        ql=(M.inverted()@q.to_matrix()@M).to_quaternion()
        p=pb[name]; p.rotation_mode='QUATERNION'; p.rotation_quaternion=ql@p.rotation_quaternion
    rot('upperarm_L',(0,1,0),-95); rot('upperarm_R',(0,1,0),95)
    rot('forearm_L',(0,1,0),-35); rot('forearm_R',(0,1,0),35)
    rot('forearm_L',(1,0,0),-30); rot('forearm_R',(1,0,0),-30)
    rot('thigh_L',(1,0,0),-55); rot('thigh_R',(1,0,0),-40); rot('thigh_L',(0,1,0),-8); rot('thigh_R',(0,1,0),8)
    rot('shin_L',(1,0,0),80); rot('shin_R',(1,0,0),70)
    rot('foot_L',(1,0,0),-25); rot('foot_R',(1,0,0),-25)
    rot('spine2',(0,0,1),18); rot('chest',(1,0,0),10); rot('head',(1,0,0),-12)
    pb['pelvis'].location=(0,0,0); pb['root'].location=(0,0,-0.2)
    bpy.context.view_layer.update()
    shoot(R+'/testpose_front.png',15,zc=1.0,scale=3.0)
    shoot(R+'/testpose_34.png',60,zc=1.0,scale=3.0)
    show_armor(False)
    shoot(R+'/testpose_bare.png',15,zc=1.0,scale=3.0)
    for p in pb: p.rotation_quaternion=(1,0,0,0); p.location=(0,0,0)
if 'explode' in TASKS:
    show_armor(True)
    order=['Orc_Body','Armor_Helm','Armor_Shoulders','Armor_Chest','Armor_Gloves','Armor_Belt','Armor_Legs','Armor_Boots','Weapon_Axe']
    labels={'Orc_Body':'BASE BODY','Armor_Helm':'HELM','Armor_Shoulders':'SHOULDERS','Armor_Chest':'CHEST','Armor_Gloves':'GLOVES','Armor_Belt':'BELT','Armor_Legs':'LEGS','Armor_Boots':'BOOTS','Weapon_Axe':'WEAPON'}
    dg=bpy.context.evaluated_depsgraph_get()
    for o in meshes: o.hide_render=True
    floor.hide_render=True
    slots={'Orc_Body':(-3.4,0),'Armor_Helm':(-1.8,1.1),'Armor_Shoulders':(-0.35,1.1),'Armor_Chest':(1.15,1.1),'Weapon_Axe':(3.7,0.65),
           'Armor_Gloves':(-1.8,-0.15),'Armor_Belt':(-0.35,-0.15),'Armor_Legs':(1.15,-0.15),'Armor_Boots':(2.45,-0.15)}
    tm=bpy.data.materials.new('Txt'); tm.use_nodes=True; tn=tm.node_tree; tn.nodes.clear(); te=tn.nodes.new('ShaderNodeEmission'); te.inputs[0].default_value=(0.85,0.75,0.55,1); to=tn.nodes.new('ShaderNodeOutputMaterial'); tn.links.new(te.outputs[0],to.inputs[0])
    for name in order:
        src=bpy.data.objects[name]
        me=bpy.data.meshes.new_from_object(src.evaluated_get(dg)) if name!='Weapon_Axe' else None
        if name=='Weapon_Axe':
            me=bpy.data.meshes.new_from_object(src.evaluated_get(dg)); mw=src.matrix_world.copy()
        else: mw=Matrix.Identity(4)
        if name in ('Armor_Gloves','Armor_Shoulders','Armor_Boots'):
            xs=[v.co.x for v in me.vertices]; half=max(abs(min(xs)),abs(max(xs)))
            want={'Armor_Gloves':0.24,'Armor_Shoulders':0.42,'Armor_Boots':0.26}[name]
            for v in me.vertices:
                if v.co.x>0: v.co.x-= (0.6*half-want) if name=='Armor_Gloves' else (half*0.55-want)
                else: v.co.x+= (0.6*half-want) if name=='Armor_Gloves' else (half*0.55-want)
        ob=bpy.data.objects.new('X_'+name,me); sc.collection.objects.link(ob); ob.matrix_world=mw
        bpy.context.view_layer.update()
        vs=[ob.matrix_world@v.co for v in me.vertices]
        mn=Vector((min(v.x for v in vs),min(v.y for v in vs),min(v.z for v in vs))); mx=Vector((max(v.x for v in vs),max(v.y for v in vs),max(v.z for v in vs)))
        cx,cz=slots[name]; c=(mn+mx)/2
        if name=='Orc_Body':
            lo=bpy.data.objects['Body_Loincloth']; me2=bpy.data.meshes.new_from_object(lo.evaluated_get(dg)); o2=bpy.data.objects.new('X_loin',me2); sc.collection.objects.link(o2)
            o2.location=(cx,0,cz-mn.z-0.95); 
        if name=='Weapon_Axe':
            ob.matrix_world=Matrix.Translation(Vector((cx,0,cz))-c)@ob.matrix_world
        else:
            ob.location=(cx-c.x,-c.y,cz-c.z if name!='Orc_Body' else cz-mn.z-0.95)
        bpy.ops.object.text_add(location=(cx,-1.0,(cz-0.5 if name not in ('Orc_Body','Weapon_Axe') else -1.08) ))
        t=bpy.context.object; t.data.body=labels[name]; t.data.align_x='CENTER'; t.data.size=0.13; t.rotation_euler=(math.radians(90),0,0); t.data.materials.append(tm)
    if True:
        bpy.data.objects['X_loin'].location.x=-3.4
    shoot(R+'/armor_pieces.png',0,zc=0.35,scale=8.8,el=4,w=int(RES*2.6),h=int(RES*1.3))
if 'skins' in TASKS:
    show_armor(False)
    m=bpy.data.materials['M_Orc_Body']; N=m.node_tree.nodes; L=m.node_tree.links
    tex=[n for n in N if n.type=='TEX_IMAGE'][0]; mx=[n for n in N if n.type=='MIX'][0]
    hs=N.new('ShaderNodeHueSaturation'); L.new(tex.outputs[0],hs.inputs['Color']); L.new(hs.outputs[0],mx.inputs[6])
    for tag,h,sat,val in (('green',0.5,1.0,1.0),('brown',0.36,0.85,0.8),('grey',0.5,0.35,1.0)):
        hs.inputs['Hue'].default_value=h; hs.inputs['Saturation'].default_value=sat; hs.inputs['Value'].default_value=val
        shoot(R+'/skin_%s.png'%tag,25,zc=1.5,scale=1.15,el=4)
print('RENDERS DONE')

if 'close' in TASKS:
    show_armor(True)
    for a in (30,-30,150):
        shoot(R+'/close_hands_%d.png'%(a%360),a,zc=0.8,scale=2.0,el=10)
    for a in (20,110,200):
        shoot(R+'/close_boots_%d.png'%a,a,zc=0.25,scale=1.0,el=12)


def set_clip(name):
    ad=rig.animation_data
    for t in ad.nla_tracks: t.mute=True
    ad.action=bpy.data.actions[name]
if 'anim' in TASKS:
    import os
    equip(ALL_SLOTS); A=R+'/frames'; os.makedirs(A,exist_ok=True)
    ALLC=('Idle','Walk','Run','Attack','Attack_heavy','Attack_sweep','Attack_slam','Attack_spin','Attack_leap','Hit','Death')
    which=[c for c in ALLC if (('only_'+c) in TASKS or not any(x.startswith('only_') for x in TASKS))]
    for c in which:
        act=bpy.data.actions[c]; set_clip(c); n=int(act.frame_end)
        fr=[round(i*n/8) for i in range(8)] if act.use_cyclic else [round(i*n/7) for i in range(8)]
        for i,f in enumerate(fr):
            sc.frame_set(f)
            shoot(A+'/%s_%d.png'%(c,i),40 if c!='Death' else 30,zc=1.0 if c!='Death' else 0.85,scale=3.0 if c!='Death' else 3.4)
            if 'front' in TASKS: shoot(A+'/%s_f%d.png'%(c,i),5,zc=1.0,scale=3.0)
if 'gif' in TASKS:
    import os
    equip(ALL_SLOTS); G=OUT+'/tmp/gif'; os.makedirs(G,exist_ok=True)
    GL=[('Walk',40,1),('Idle',30,2),('Hit',30,1),('Death',30,2),('Attack',30,1),('Attack_heavy',30,1),('Attack_sweep',30,1),('Attack_slam',30,1),('Attack_spin',30,1),('Attack_leap',30,1)]
    GL=[g for g in GL if (('gif_'+g[0]) in TASKS or not any(x.startswith('gif_') for x in TASKS))]
    for c,ang,step in GL:
        act=bpy.data.actions[c]; set_clip(c); n=int(act.frame_end)
        for f in range(0,n+ (0 if act.use_cyclic else 1),step):
            sc.frame_set(f); shoot(G+'/%s_%03d.png'%(c,f),ang,zc=1.0,scale=3.0)
if 'combos' in TASKS:
    combos=[('helm_off_chest_off',ALL_SLOTS-{'helm','chest'}),('weapon_boots',{'weapon','boots'}),('helm_shoulders_gloves',{'helm','shoulders','gloves'}),
            ('chest_legs_belt',{'chest','legs','belt'}),('gloves_weapon',{'gloves','weapon'}),('no_shoulders_no_legs',ALL_SLOTS-{'shoulders','legs'})]
    for tag,sl in combos:
        equip(sl); shoot(R+'/combo_%s.png'%tag,35,zc=1.05,scale=2.9)
