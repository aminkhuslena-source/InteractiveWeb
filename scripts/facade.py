# Rhino -> data/facade.json + data/facade.bin. Usage: python scripts/facade.py <model.3dm>   (needs: pip install rhino3dm)
# Takes the design layers ("NC 0 - Blue glass" ...) and lists which Revit parts the design leaves switched off, by element number.
import sys, json, struct
import rhino3dm as r
m = r.File3dm.Read(sys.argv[1]); lay = list(m.Layers); out = []; on = {}; off = {}; cols = {}; blob = open('data/facade.bin', 'wb'); pos = 0
for o in m.Objects:
    a, g = o.Attributes, o.Geometry; l = lay[a.LayerIndex]; n = l.FullPath; shown = bool(l.IsVisible and a.Visible)
    if n.startswith('RVT'):
        k = n.split('::')[-1]; i = int(a.Name.split(' ')[-1])
        (off if not shown or k in ('Curtain Panels', 'Curtain Wall Mullions') else on).setdefault(k, []).append(i) # the old outer walls are replaced on every floor
        if k == 'Structural Columns' and '0.00m' in n: b = g.GetBoundingBox(True); cols[i] = [(b.Min.X + b.Max.X) / 2, (b.Min.Y + b.Max.Y) / 2] # used to line the two models up
        continue
    if not n.startswith('NC') or not shown or type(g).__name__ != 'Mesh': continue
    V = g.Vertices; P = []; F = []
    for i in range(len(V)): q = V[i]; P += [q.X, q.Y, q.Z]
    for f in g.Faces: F += [f[0], f[1], f[2]] + ([f[0], f[2], f[3]] if f[3] != f[2] else [])
    blob.write(struct.pack('<%df' % len(P), *P) + struct.pack('<%dI' % len(F), *F))
    out.append(dict(part=n.split(' - ')[1], level=int(a.Name.split(' ')[0][1:]), side=a.Name.split(' ')[1], at=pos, v=len(P) // 3, i=len(F))); pos += len(P) * 4 + len(F) * 4
json.dump(dict(meshes=out, off=sorted({i for v in off.values() for i in v}), railings=on.get('Railings', []), columns=cols), open('data/facade.json', 'w'))
json.dump(dict(on=on, off=off), open(sys.argv[2], 'w')) if len(sys.argv) > 2 else None
print(len(out), 'facade meshes;', 'replaced Revit parts', {k: len(v) for k, v in off.items()}, '; kept', {k: len(v) for k, v in on.items()})
