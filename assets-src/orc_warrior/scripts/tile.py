import sys,json
from PIL import Image, ImageDraw
rows=json.load(open('/workspace/grimhaven-blender/orc-warrior/tmp/ks/rows.json')); out=sys.argv[1]
ims=[[Image.open(p).convert('RGB') for p,_ in r] for r in rows]; w,h=ims[0][0].size
cols=max(len(r) for r in ims); S=Image.new('RGB',(w*cols,h*len(ims)),(40,36,32)); d=ImageDraw.Draw(S)
for y,r in enumerate(ims):
    for x,im in enumerate(r):
        S.paste(im,(x*w,y*h)); d.text((x*w+4,y*h+3),rows[y][x][1],fill=(255,255,120))
S.save(out)
