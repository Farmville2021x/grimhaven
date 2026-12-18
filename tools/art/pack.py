# Pack every exported .gltf into a Meshopt-compressed .glb that points at the shared atlas (kit_atlas.jpg)
import json, os, struct, subprocess, sys, glob
KIT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
TMP = os.path.join(KIT, 'models', '_tmp'); OUT = os.path.join(KIT, 'models')
GP = os.path.join(KIT, 'tooling', 'node_modules', '.bin', 'gltfpack')

def patch_glb(path):
    b = open(path, 'rb').read()
    magic, ver, total = struct.unpack_from('<III', b, 0)
    jlen, jtype = struct.unpack_from('<II', b, 12)
    js = json.loads(b[20:20 + jlen])
    rest = b[20 + jlen:]
    for im in js.get('images', []):
        im['uri'] = 'kit_atlas.jpg'; im.pop('bufferView', None); im['mimeType'] = 'image/jpeg'
    for s in js.get('samplers', []):
        s.pop('wrapS', None); s.pop('wrapT', None)
    j = json.dumps(js, separators=(',', ':')).encode()
    j += b' ' * ((4 - len(j) % 4) % 4)
    out = struct.pack('<III', magic, ver, 12 + 8 + len(j) + len(rest)) + struct.pack('<II', len(j), jtype) + j + rest
    open(path, 'wb').write(out)
    return js

def tri_count(js):
    n = 0
    for m in js['meshes']:
        for p in m['primitives']:
            n += js['accessors'][p['indices']]['count'] // 3
    return n

names = sys.argv[1:] or [os.path.basename(p)[:-5] for p in glob.glob(os.path.join(TMP, '*.gltf'))]
rows = {}
for n in sorted(names):
    src = os.path.join(TMP, n + '.gltf'); dst = os.path.join(OUT, n + '.glb')
    r = subprocess.run([GP, '-i', src, '-o', dst, '-cc', '-vpf', '-vtf', '-tr', '-kn'], capture_output=True, text=True)
    if r.returncode:
        print('FAIL', n, r.stderr[-400:]); continue
    js = patch_glb(dst)
    rows[n] = dict(bytes=os.path.getsize(dst), tris=tri_count(js), ext=js.get('extensionsUsed'))
    print(n, rows[n])
json.dump(rows, open(os.path.join(KIT, 'scripts', 'pack.json'), 'w'), indent=1)
