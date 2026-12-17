
import sys,glob
from PIL import Image
c=sys.argv[1]; out=sys.argv[2]
fs=sorted(glob.glob('/workspace/grimhaven-blender/orc-warrior/tmp/gif/%s/*.png'%c))
ims=[Image.open(f).convert('RGB').quantize(colors=128,method=Image.Quantize.MEDIANCUT) for f in fs]
ims[0].save(out,save_all=True,append_images=ims[1:],duration=33,loop=0)
