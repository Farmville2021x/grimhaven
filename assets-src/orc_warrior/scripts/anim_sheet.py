
import sys, os
from PIL import Image, ImageDraw, ImageFont
R='/workspace/grimhaven-blender/orc-warrior/renders'
F='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def font(s): return ImageFont.truetype(F,s) if os.path.exists(F) else ImageFont.load_default()
clips=sys.argv[2].split(',') if len(sys.argv)>2 else ['Idle','Walk','Run','Attack','Hit','Death']
out=sys.argv[1]
info=dict(Idle='2.4 s loop',Walk='1.07 s loop',Run='0.67 s loop',Attack='1.33 s',Hit='0.6 s',Death='1.8 s')
cw,ch=230,288; lab=170
S=Image.new('RGB',(lab+8*cw,70+len(clips)*ch),(22,21,20)); d=ImageDraw.Draw(S)
d.text((20,18),'GRIMHAVEN ORC WARRIOR - ANIMATION CLIPS (8 frames each, left to right)',fill=(225,200,140),font=font(30))
for r,c in enumerate(clips):
    y=70+r*ch
    d.text((16,y+ch//2-30),c.upper(),fill=(230,215,185),font=font(30)); d.text((16,y+ch//2+10),info.get(c,''),fill=(150,145,135),font=font(20))
    for i in range(8):
        p=R+'/frames/%s_%d.png'%(c,i)
        if os.path.exists(p): S.paste(Image.open(p).convert('RGB').resize((cw,ch)),(lab+i*cw,y))
S.save(out); print(S.size)
