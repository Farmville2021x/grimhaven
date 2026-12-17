
import bpy, math, os
from glib import *

def lin(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple([ (x/12.92 if x<=0.04045 else ((x+0.055)/1.055)**2.4) for x in c]+[1.0])

PAL={
 'skin':'5b7040','tusk':'e6dcc2','eye':'ffb428','cloth':'5c3b26','leather':'6e4a2e','leather_dark':'3e2a1d',
 'steel':'737a80','iron':'3b3f46','red':'7c1c17','fur':'5e4a36','bone':'cbb994','brass':'a07c34','wood':'5b3d25','dark':'160d0a'}
# per-kind: (ao_strength, edge_highlight, noise, top_light)
KIND={'skin':(0.55,0.10,0.10,0.14),'tusk':(0.4,0.25,0.06,0.12),'eye':(0.0,0.0,0.0,0.0),'cloth':(0.5,0.12,0.15,0.12),
 'leather':(0.55,0.25,0.22,0.12),'leather_dark':(0.55,0.3,0.22,0.12),'steel':(0.6,0.45,0.18,0.12),'iron':(0.6,0.7,0.2,0.18),
 'red':(0.55,0.25,0.18,0.1),'fur':(0.7,0.35,0.3,0.15),'bone':(0.55,0.3,0.15,0.14),'brass':(0.55,0.6,0.15,0.18),'wood':(0.5,0.2,0.3,0.1),'dark':(0.0,0.0,0.0,0.0)}

def paint_tree(m, kind, img, use_vcol=False):
    m.use_nodes=True; nt=m.node_tree; N=nt.nodes; Lk=nt.links
    N.clear()
    out=N.new('ShaderNodeOutputMaterial'); em=N.new('ShaderNodeEmission'); Lk.new(em.outputs[0],out.inputs[0])
    ao_s,edge,noise,top=KIND[kind]
    if use_vcol:
        at=N.new('ShaderNodeVertexColor'); at.layer_name='Col'; base=at.outputs['Color']
    else:
        rgb=N.new('ShaderNodeRGB'); rgb.outputs[0].default_value=lin(PAL[kind]); base=rgb.outputs[0]
    cur=base
    def mix(a,b,fac,mode):
        mx=N.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type=mode
        if isinstance(fac,float): mx.inputs[0].default_value=fac
        else: Lk.new(fac,mx.inputs[0])
        Lk.new(a,mx.inputs[6]) 
        if isinstance(b,tuple): mx.inputs[7].default_value=b
        else: Lk.new(b,mx.inputs[7])
        return mx.outputs[2]
    geo=N.new('ShaderNodeNewGeometry')
    tc=N.new('ShaderNodeTexCoord')
    if noise>0:
        nz=N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=14.0; nz.inputs['Detail'].default_value=4.0
        Lk.new(tc.outputs['Object'],nz.inputs['Vector'])
        mr=N.new('ShaderNodeMapRange'); Lk.new(nz.outputs['Fac'],mr.inputs['Value']); mr.inputs['From Min'].default_value=0.3; mr.inputs['From Max'].default_value=0.7
        mr.inputs['To Min'].default_value=1-noise; mr.inputs['To Max'].default_value=1+noise*0.6
        cmb=N.new('ShaderNodeCombineColor'); 
        for i in range(3): Lk.new(mr.outputs[0],cmb.inputs[i])
        cur=mix(cur,cmb.outputs[0],1.0,'MULTIPLY')
    if kind=='fur':
        wv=N.new('ShaderNodeTexWave'); wv.inputs['Scale'].default_value=30; wv.inputs['Distortion'].default_value=6
        Lk.new(tc.outputs['Object'],wv.inputs['Vector'])
        cur=mix(cur,(0.08,0.05,0.03,1),wv.outputs['Fac'],'MULTIPLY') if False else mix(cur,lin('3a2c1e'),wv.outputs['Fac'],'MIX')
    if kind in ('steel','iron','brass'):
        sc=N.new('ShaderNodeTexNoise'); sc.inputs['Scale'].default_value=60; sc.inputs['Detail'].default_value=8
        Lk.new(tc.outputs['Object'],sc.inputs['Vector'])
        cr=N.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position=0.62; cr.color_ramp.elements[1].position=0.68
        Lk.new(sc.outputs['Fac'],cr.inputs[0])
        cur=mix(cur,lin('2a1a12'),cr.outputs[0],'MIX') if kind!='brass' else cur
        # rust/blood near the bottom
        sep=N.new('ShaderNodeSeparateXYZ'); Lk.new(tc.outputs['Object'],sep.inputs[0])
    if top>0:
        sx=N.new('ShaderNodeSeparateXYZ'); Lk.new(geo.outputs['Normal'],sx.inputs[0])
        mr=N.new('ShaderNodeMapRange'); Lk.new(sx.outputs['Z'],mr.inputs['Value']); mr.inputs['From Min'].default_value=-1; mr.inputs['From Max'].default_value=1
        mr.inputs['To Min'].default_value=1-top; mr.inputs['To Max'].default_value=1+top
        cmb=N.new('ShaderNodeCombineColor')
        for i in range(3): Lk.new(mr.outputs[0],cmb.inputs[i])
        cur=mix(cur,cmb.outputs[0],1.0,'MULTIPLY')
    if edge>0:
        bv=N.new('ShaderNodeBevel'); bv.samples=8; bv.inputs['Radius'].default_value=0.012
        dp=N.new('ShaderNodeVectorMath'); dp.operation='DOT_PRODUCT'; Lk.new(bv.outputs[0],dp.inputs[0]); Lk.new(geo.outputs['Normal'],dp.inputs[1])
        mr=N.new('ShaderNodeMapRange'); Lk.new(dp.outputs['Value'],mr.inputs['Value']); mr.inputs['From Min'].default_value=0.97; mr.inputs['From Max'].default_value=0.8
        hl=N.new('ShaderNodeMath'); hl.operation='MULTIPLY'; Lk.new(mr.outputs[0],hl.inputs[0]); hl.inputs[1].default_value=edge
        cur=mix(cur,(0.9,0.85,0.75,1.0),hl.outputs[0],'SCREEN')
    if ao_s>0:
        ao=N.new('ShaderNodeAmbientOcclusion'); ao.only_local=True; ao.samples=16; ao.inputs['Distance'].default_value=0.12
        cr=N.new('ShaderNodeMapRange'); Lk.new(ao.outputs['AO'],cr.inputs['Value']); cr.inputs['To Min'].default_value=1-ao_s; cr.inputs['To Max'].default_value=1.0
        cmb=N.new('ShaderNodeCombineColor')
        for i in range(3): Lk.new(cr.outputs[0],cmb.inputs[i])
        cur=mix(cur,cmb.outputs[0],1.0,'MULTIPLY')
    if kind=='eye':
        cur=base
    Lk.new(cur,em.inputs['Color'])
    t=N.new('ShaderNodeTexImage'); t.image=img; t.select=True; N.active=t
    return t

def paint_body_vcol(ob, eyes_c):
    me=ob.data
    if 'Col' not in me.color_attributes: me.color_attributes.new('Col','FLOAT_COLOR','POINT')
    ca=me.color_attributes['Col']
    import mathutils
    base=mathutils.Vector(lin(PAL['skin'])[:3])
    belly=mathutils.Vector(lin('7a8a48')[:3]); dark=mathutils.Vector(lin('2e3a1c')[:3]); lip=mathutils.Vector(lin('3c3020')[:3])
    for v in me.vertices:
        p=v.co; c=base.copy()
        # lighter warm belly / chest front, darker lower legs
        if p.y<-0.1 and 1.0<p.z<1.5: c=c.lerp(belly,min(1,(-p.y-0.1)*3)*0.5)
        if p.z<0.9: c=c.lerp(dark,(0.9-p.z)/0.9*0.35)
        for e in eyes_c:
            d=(p-e).length
            if d<0.06: c=c.lerp(dark,(1-d/0.06)*0.7)
        # mouth line / lips
        m=mathutils.Vector((0,-0.375,1.638))
        d=(mathutils.Vector((p.x*0.6,p.y,p.z))-m).length
        if d<0.05: c=c.lerp(lip,(1-d/0.05)*0.75)
        # knuckles/fingertips slightly darker
        if p.z<0.72 and abs(p.x)>0.75: c=c.lerp(dark,0.2)
        ca.data[v.index].color=(c.x,c.y,c.z,1.0)

def bake_object(ob, size, outdir, kinds_vcol=('skin',)):
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=12
    sc.render.bake.margin=8; sc.render.bake.use_clear=True
    img=bpy.data.images.new('T_'+ob.name,size,size); img.generated_color=(0.5,0.5,0.5,1)
    for slot in ob.material_slots:
        m=slot.material; kind=m.name[2:]
        paint_tree(m,kind,img,use_vcol=(kind in kinds_vcol and 'Col' in ob.data.color_attributes))
    activate(ob)
    bpy.ops.object.bake(type='EMIT')
    img.filepath_raw=os.path.join(outdir,'T_%s.png'%ob.name); img.file_format='PNG'; img.save()
    fm=bpy.data.materials.new('M_'+ob.name); fm.use_nodes=True
    N=fm.node_tree.nodes; bs=N['Principled BSDF']; t=N.new('ShaderNodeTexImage'); t.image=img
    fm.node_tree.links.new(t.outputs[0],bs.inputs['Base Color']); bs.inputs['Roughness'].default_value=0.85
    try: bs.inputs['Specular IOR Level'].default_value=0.2
    except Exception: pass
    ob.data.materials.clear(); ob.data.materials.append(fm)
    for p in ob.data.polygons: p.material_index=0
    return img
