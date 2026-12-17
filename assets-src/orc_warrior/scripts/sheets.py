
import os, glob
from PIL import Image, ImageDraw, ImageFont
R='/workspace/grimhaven-blender/orc-warrior/renders'
F='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def font(s): return ImageFont.truetype(F,s) if os.path.exists(F) else ImageFont.load_default()
def sheet(out,title,items,cw,ch,cols):
    rows=(len(items)+cols-1)//cols
    S=Image.new('RGB',(cols*cw,70+rows*(ch+50)),(22,21,20)); d=ImageDraw.Draw(S)
    d.text((20,18),title,fill=(225,200,140),font=font(28))
    for k,(p,lab) in enumerate(items):
        r,c=divmod(k,cols); x=c*cw; y=70+r*(ch+50)
        S.paste(Image.open(p).convert('RGB').resize((cw,ch)),(x,y))
        d.text((x+14,y+ch+10),lab,fill=(220,210,190),font=font(20))
    S.save(out); print(out,S.size)
sheet(R+'/gear_combos.png','GEAR SLOTS ARE INDEPENDENT - any mix of equipped pieces',[
 (R+'/combo_helm_off_chest_off.png','no helm + no chest'),(R+'/combo_weapon_boots.png','weapon + boots only'),
 (R+'/combo_helm_shoulders_gloves.png','helm + shoulders + gloves'),(R+'/combo_chest_legs_belt.png','chest + belt + legs'),
 (R+'/combo_gloves_weapon.png','gloves + weapon'),(R+'/combo_no_shoulders_no_legs.png','all but shoulders + legs')],416,520,3)
sheet(R+'/fit_closeups.png','FIT FIX - no skin showing at wrists, boots or waist (full armor)',[
 (R+'/close_hands_30.png','hands / wrists, 3/4 front'),(R+'/close_hands_330.png','other side'),(R+'/close_hands_150.png','from behind'),
 (R+'/close_boots_20.png','boots, front'),(R+'/close_boots_110.png','boots, side'),(R+'/close_boots_200.png','boots, back')],416,520,3)
G='/workspace/grimhaven-blender/orc-warrior/tmp/gif'
for c in ('Walk','Attack'):
    fr=[Image.open(p).convert('RGB') for p in sorted(glob.glob(G+'/%s_*.png'%c))]
    if not fr: continue
    pal=[f.convert('P',palette=Image.ADAPTIVE,colors=128) for f in fr]
    pal[0].save(R+'/%s.gif'%c.lower(),save_all=True,append_images=pal[1:],duration=33,loop=0,disposal=2)
    print('GIF',c,len(fr))
