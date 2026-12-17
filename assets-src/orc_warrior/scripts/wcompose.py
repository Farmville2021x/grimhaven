
import json,sys
from PIL import Image,ImageDraw
st=sys.argv[1]; out=sys.argv[2]
D='/workspace/grimhaven-blender/orc-warrior/tmp/sheet/'+st
man=json.load(open(D+'/man.json'))
w,h=Image.open(man[0][1][0]).size
S=Image.new('RGB',(w*8,h*len(man)),(30,30,30)); d=ImageDraw.Draw(S)
for r,(c,row) in enumerate(man):
    for i,p in enumerate(row): S.paste(Image.open(p).convert('RGB'),(i*w,r*h))
    d.rectangle([0,r*h,len(c)*7+8,r*h+14],fill=(0,0,0)); d.text((4,r*h+2),c,fill=(255,255,0))
S.save(out)
