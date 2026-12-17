
# Re-attach the bow-string actions (SK_<clip>) to Weapon_Bow's shape keys as muted NLA tracks named <clip>
import bpy
k=bpy.data.objects['Weapon_Bow'].data.shape_keys
ad=k.animation_data_create(); ad.action=None
for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
for a in sorted(bpy.data.actions,key=lambda a:a.name):
    if a.name.startswith('SK_'):
        tr=ad.nla_tracks.new(); tr.name=a.name[3:]; tr.strips.new(a.name,0,a); tr.mute=True; print('BOWTRACK',tr.name)
bpy.ops.wm.save_mainfile()
