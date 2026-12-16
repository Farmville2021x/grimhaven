
from PIL import Image, ImageDraw, ImageFont
import os
R='/workspace/grimhaven-blender/orc-warrior/renders'
def font(sz):
    for p in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf','/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf'):
        if os.path.exists(p): return ImageFont.truetype(p,sz)
    return ImageFont.load_default()
views=['front','34','side','back']; names=['FRONT','3/4','SIDE','BACK']
ims={(k,v):Image.open(f'{R}/{k}_{v}.png').convert('RGB') for k in ('bare','armor') for v in views}
w,h=ims[('bare','front')].size; pad=60; top=90
S=Image.new('RGB',(w*4,top+2*(h+pad)),(22,21,20)); d=ImageDraw.Draw(S)
d.text((30,25),'GRIMHAVEN  -  ORC WARRIOR  (first pass)',fill=(225,200,140),font=font(40))
for r,(k,lab) in enumerate((('bare','A) BARE BASE ORC'),('armor','B) ARMOR SET 1 + AXE'))):
    y=top+r*(h+pad)
    d.text((30,y+12),lab,fill=(200,190,170),font=font(30))
    for c,v in enumerate(views):
        S.paste(ims[(k,v)],(c*w,y+pad)); d.text((c*w+w//2-40,y+pad+h-50),names[c],fill=(150,145,135),font=font(26))
S.save(R+'/contact_sheet.png'); print(S.size)
