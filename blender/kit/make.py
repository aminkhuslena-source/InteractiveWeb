"""Builds the first version of the street kit and saves it as an ordinary Blender file:
     blender -b --factory-startup -P blender/kit/make.py
Afterwards edit blender/kit/nc-kit.blend by hand. Running this again overwrites that file, so it asks for --overwrite.
Units are metres, Z up. Cars point along +X. One collection = one thing on the website."""
import bpy, bmesh, math, os, sys, random
import numpy as np
from mathutils import Vector, Matrix
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'nc-kit.blend')
if os.path.exists(OUT) and '--overwrite' not in sys.argv: sys.exit('nc-kit.blend exists. Add  -- --overwrite  to build it again and lose edits.')
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene

def mat(name, col, rough, metal=0, emit=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = emit
    m.diffuse_color = (*col, 1); return m
# "paint" is the only material that takes the random car colour on the website
PAINT = mat('paint', (.8, .8, .8), .28, 0); GLASS = mat('car glass', (.012, .016, .02), .04, 0); TRIM = mat('trim', (.018, .018, .02), .55); GAP = mat('gap', (.004, .004, .004), .9)
TYRE = mat('tyre', (.016, .016, .017), .85); RIM = mat('rim', (.46, .47, .49), .28, .9); HEAD = mat('headlight', (.3, .32, .35), .05, .6, .5); TAIL = mat('taillight', (.32, .008, .01), .15, 0, .5); PLATE = mat('plate', (.62, .62, .6), .4); CHROME = mat('chrome', (.6, .61, .62), .12, 1)
STEEL = mat('galvanised steel', (.33, .345, .35), .42, .7); LENS = mat('lamp lens', (.86, .87, .85), .2, 0, 1); BARK = mat('bark', (.13, .1, .075), .95); LEAF = mat('leaf', (.08, .13, .03), .7); NEEDLE = mat('needle', (.035, .06, .025), .7); HEDGE = mat('hedge', (.06, .1, .028), .75)

def coll(name): c = bpy.data.collections.new(name); S.collection.children.link(c); return c
def obj(name, me, c, mats=()):
    o = bpy.data.objects.new(name, me); c.objects.link(o)
    for m in mats: me.materials.append(m)
    return o
def from_bm(name, bm, c, mats): me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return obj(name, me, c, mats)
def smooth(o, deg=35): o.data.shade_smooth(); o.data.set_sharp_from_angle(angle=math.radians(deg))
def bevel(o, w, seg=2): m = o.modifiers.new('Bevel', 'BEVEL'); m.width = w; m.segments = seg; m.limit_method = 'ANGLE'; m.harden_normals = False; return m

# ---------- cars ----------
def car(name, st, wheel, regions, glass, doors, gate):
    """st: stations from tail to nose: x, underside, shoulder height, half width, top height, half width of the top."""
    c = coll(name); bm = bmesh.new(); rows = []
    for x, lo, sh, hw, top, tw in st:
        mid = lo + (sh - lo) * .55; half = [(0, lo), (hw * .8, lo), (hw * .965, lo + .09), (hw, mid), (hw * .985, sh - .1), (hw * .93, sh), (tw, top - .05 if top - sh > .2 else (top + sh) / 2), (tw * .62, top), (0, top + .012)]
        ring = half + [(-y, z) for y, z in half[-2:0:-1]]; rows.append([bm.verts.new((x, y, z)) for y, z in ring])
    k = len(rows[0])
    for a, b in zip(rows, rows[1:]):
        for i in range(k): bm.faces.new((a[i], a[(i + 1) % k], b[(i + 1) % k], b[i]))
    bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    body = from_bm('body', bm, c, [PAINT, GLASS, TRIM, GAP, HEAD, TAIL, PLATE, CHROME]); IDX = {m.name: i for i, m in enumerate(body.data.materials)}
    sub = body.modifiers.new('Subdivision', 'SUBSURF'); sub.levels = 2; apply(body)
    for x in wheel['x']: # wheel arches
        bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=wheel['r'] + .055, depth=3, location=(x, 0, wheel['r']), rotation=(math.pi / 2, 0, 0)); q = bpy.context.object; q.data.materials.append(GAP)
        b = body.modifiers.new('arch', 'BOOLEAN'); b.object = q; b.operation = 'DIFFERENCE'; b.solver = 'EXACT'; apply(body); bpy.data.objects.remove(q)
    me = body.data; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0004); bm.normal_update(); AX = {'side': (0, 2), 'front': (1, 2), 'top': (0, 1)}
    def region(view, poly, material, test, over=None):
        u, v = AX[view]; n = len(poly); cx = sum(p[0] for p in poly) / n; cy = sum(p[1] for p in poly) / n; ok = lambda f: test(f.normal, f.calc_center_median()) and (over is None or me.materials[f.material_index].name in over)
        lo = [min(p[i] for p in poly) - .02 for i in (0, 1)]; hi = [max(p[i] for p in poly) + .02 for i in (0, 1)]
        for i in range(n):
            a, b = poly[i], poly[(i + 1) % n]; d = (b[0] - a[0], b[1] - a[1]); nr = [0, 0, 0]; nr[u], nr[v] = -d[1], d[0]; co = [0, 0, 0]; co[u], co[v] = a
            fs = [f for f in bm.faces if ok(f) and all(min(w.co[ax] for w in f.verts) < hi[j] and max(w.co[ax] for w in f.verts) > lo[j] for j, ax in ((0, u), (1, v)))]
            if fs: bmesh.ops.bisect_plane(bm, geom=list({e for f in fs for e in f.edges}) + fs + list({w for f in fs for w in f.verts}), plane_co=co, plane_no=nr, dist=1e-5)
        s = 1 if sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n)) > 0 else -1
        for f in bm.faces:
            if not ok(f): continue
            p = f.calc_center_median(); p = (p[u], p[v])
            if all(s * ((poly[(i + 1) % n][0] - poly[i][0]) * (p[1] - poly[i][1]) - (poly[(i + 1) % n][1] - poly[i][1]) * (p[0] - poly[i][0])) > 0 for i in range(n)): f.material_index = IDX[material]
    side = lambda n, p: abs(n.y) > .42; grow = lambda poly, g: [(x + g * (1 if x > sum(a for a, _ in poly) / len(poly) else -1), z + g * (1 if z > sum(b for _, b in poly) / len(poly) else -1)) for x, z in poly]
    for p in glass['side']: region('side', grow(p, .022), 'trim', side)
    for p in glass['side']: region('side', p, 'car glass', side)
    for poly, sgn, lim in glass['ends']: region('front', grow(poly, .02), 'trim', lambda n, p, g=sgn, l=lim: n.x * g > .3 and p.z > l); region('front', poly, 'car glass', lambda n, p, g=sgn, l=lim: n.x * g > .3 and p.z > l)
    for x0, z0, x1, z1 in doors: d = math.hypot(x1 - x0, z1 - z0); nx, nz = (z1 - z0) / d * .004, -(x1 - x0) / d * .004; region('side', [(x0 - nx, z0 - nz), (x1 - nx, z1 - nz), (x1 + nx, z1 + nz), (x0 + nx, z0 + nz)], 'gap', side, ('paint',))
    for view, poly, material, test in regions: region(view, poly, material, test)
    for f in bm.faces: f.smooth = True
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]); bm.to_mesh(me); bm.free(); smooth(body, 40)
    r, w = wheel['r'], .21 # tyre and five-spoke rim, lathed
    def lathe(prof, seg): b = bmesh.new(); R = [[b.verts.new((q * math.cos(t), y, q * math.sin(t))) for q, y in prof] for t in np.linspace(0, 2 * math.pi, seg, endpoint=False)]; [b.faces.new((R[i][j], R[i][j + 1], R[(i + 1) % seg][j + 1], R[(i + 1) % seg][j])) for i in range(seg) for j in range(len(prof) - 1)]; bmesh.ops.recalc_face_normals(b, faces=b.faces); return b
    for x in wheel['x']:
        for sy in (-1, 1):
            y = sy * wheel['y']; t = from_bm('tyre', lathe([(r * .66, -w / 2), (r * .94, -w / 2), (r, -w * .36), (r, w * .36), (r * .94, w / 2), (r * .66, w / 2)], 24), c, [TYRE]); m = from_bm('rim', lathe([(r * .67, w / 2 - .005), (r * .63, w / 2 - .012), (r * .6, w * .1), (.0, w * .06)], 20), c, [TRIM]); sp = bmesh.new()
            for i in range(5):
                a = i * 2 * math.pi / 5; q = bmesh.ops.create_cube(sp, size=1)['verts']; bmesh.ops.transform(sp, matrix=Matrix.Rotation(a, 4, 'Y') @ Matrix.Translation((r * .34, w * .34, 0)) @ Matrix.Diagonal((r * .62, .025, r * .17, 1)), verts=q)
            q = bmesh.ops.create_cone(sp, cap_ends=True, segments=12, radius1=r * .17, radius2=r * .14, depth=.05)['verts']; bmesh.ops.transform(sp, matrix=Matrix.Translation((0, w * .36, 0)) @ Matrix.Rotation(-math.pi / 2, 4, 'X'), verts=q); s = from_bm('spokes', sp, c, [RIM]); lip = from_bm('lip', lathe([(r * .7, w / 2 - .004), (r * .655, w / 2 + .004), (r * .62, w * .3)], 20), c, [RIM])
            for o in (t, m, s, lip): o.location = (x, y, r); o.rotation_euler = (0, 0, 0 if sy > 0 else math.pi); smooth(o, 40)
    for sy in (-1, 1): # mirrors
        q = bmesh.new(); bmesh.ops.create_icosphere(q, subdivisions=2, radius=.5); o = from_bm('mirror', q, c, [PAINT]); o.scale = (.11, .2, .13); o.location = (gate['mirror'][0], sy * gate['mirror'][1], gate['mirror'][2]); smooth(o, 60)
    return c
def apply(o): bpy.context.view_layer.objects.active = o; [bpy.ops.object.modifier_apply(modifier=m.name) for m in list(o.modifiers)]
F = lambda n, p: n.x > .25; H = lambda n, p: p.x > 1.7 and n.x > .12; B = lambda n, p: n.x < -.25; LOW = lambda n, p: abs(n.z) < .95
car('car-hatch', [(-2.16, .36, .82, .66, .92, .55), (-2.1, .3, .9, .8, 1.02, .62), (-1.72, .22, .94, .87, 1.33, .6), (-1.05, .2, .94, .885, 1.455, .62), (-.25, .2, .93, .885, 1.49, .63), (.35, .2, .92, .885, 1.44, .62), (.82, .2, .91, .88, 1.2, .64), (1.22, .2, .87, .87, .97, .66), (1.7, .21, .81, .86, .91, .66), (2.08, .22, .74, .81, .83, .6), (2.2, .25, .69, .77, .75, .56), (2.26, .3, .64, .7, .69, .5)],
    dict(r=.325, x=(-1.33, 1.34), y=.775), [('front', [(-.42, .36), (.42, .36), (.36, .5), (-.36, .5)], 'trim', F), ('front', [(.4, .58), (.83, .62), (.81, .75), (.46, .68)], 'headlight', H), ('front', [(-.4, .58), (-.83, .62), (-.81, .75), (-.46, .68)], 'headlight', H), ('front', [(.5, .8), (.78, .8), (.74, .98), (.56, .98)], 'taillight', B), ('front', [(-.5, .8), (-.78, .8), (-.74, .98), (-.56, .98)], 'taillight', B), ('front', [(-.25, .66), (.25, .66), (.25, .77), (-.25, .77)], 'plate', B), ('front', [(-.25, .4), (.25, .4), (.25, .5), (-.25, .5)], 'plate', F), ('side', [(-2.2, .1), (2.2, .1), (2.2, .3), (-2.2, .3)], 'trim', LOW)],
    dict(side=[[(-.18, .965), (.92, .955), (.4, 1.35), (-.18, 1.4)], [(-1.12, .97), (-.25, .965), (-.25, 1.4), (-.95, 1.375)], [(-1.55, 1.0), (-1.2, .975), (-1.04, 1.35), (-1.3, 1.29)]], ends=[([(-.62, .98), (.62, .98), (.5, 1.38), (-.5, 1.38)], 1, .93), ([(-.56, 1.03), (.56, 1.03), (.48, 1.36), (-.48, 1.36)], -1, 1.0)]),
    [(-.215, .34, -.215, .96), (.93, .34, .98, .95), (-1.02, .62, -1.16, .96), (-1.02, .62, -.86, .34), (-.86, .34, .93, .34)], dict(mirror=(.72, .97, 1.0)))
car('car-suv', [(-2.32, .46, 1.0, .76, 1.1, .62), (-2.28, .38, 1.06, .88, 1.5, .66), (-2.05, .32, 1.08, .93, 1.76, .7), (-1.1, .3, 1.08, .945, 1.83, .72), (-.2, .3, 1.07, .945, 1.84, .72), (.4, .3, 1.06, .94, 1.78, .7), (.82, .3, 1.05, .94, 1.42, .72), (1.1, .3, 1.03, .935, 1.12, .74), (1.8, .31, 1.0, .93, 1.09, .74), (2.2, .34, .95, .9, 1.05, .72), (2.32, .38, .9, .87, .98, .68), (2.37, .44, .84, .82, .9, .62)],
    dict(r=.39, x=(-1.42, 1.4), y=.82), [('front', [(-.46, .58), (.46, .58), (.46, .82), (-.46, .82)], 'trim', F), ('front', [(-.46, .69), (.46, .69), (.46, .71), (-.46, .71)], 'chrome', F), ('front', [(.52, .7), (.92, .72), (.9, .9), (.52, .86)], 'headlight', H), ('front', [(-.52, .7), (-.92, .72), (-.9, .9), (-.52, .86)], 'headlight', H), ('front', [(.68, .92), (.88, .92), (.84, 1.26), (.7, 1.26)], 'taillight', B), ('front', [(-.68, .92), (-.88, .92), (-.84, 1.26), (-.7, 1.26)], 'taillight', B), ('front', [(-.26, .78), (.26, .78), (.26, .89), (-.26, .89)], 'plate', B), ('front', [(-.26, .5), (.26, .5), (.26, .6), (-.26, .6)], 'plate', F), ('side', [(-2.4, .1), (2.4, .1), (2.4, .46), (-2.4, .46)], 'trim', LOW)],
    dict(side=[[(-.16, 1.12), (.86, 1.11), (.44, 1.66), (-.16, 1.71)], [(-1.2, 1.13), (-.24, 1.12), (-.24, 1.71), (-1.2, 1.7)], [(-2.0, 1.15), (-1.29, 1.13), (-1.29, 1.69), (-1.92, 1.63)]], ends=[([(-.66, 1.15), (.66, 1.15), (.58, 1.68), (-.58, 1.68)], 1, 1.1), ([(-.62, 1.18), (.62, 1.18), (.56, 1.63), (-.56, 1.63)], -1, 1.12)]),
    [(-.2, .5, -.2, 1.11), (.94, .5, .98, 1.1), (-1.04, .8, -1.24, 1.12), (-1.04, .8, -.9, .5), (-.9, .5, .94, .5)], dict(mirror=(.8, 1.05, 1.17)))

# ---------- street lamp ----------
L = coll('lamp')
def tube(name, pts, rad, m, seg=10):
    b = bmesh.new(); prev = None; P = [Vector(p) for p in pts]
    for i, p in enumerate(P):
        d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); a = d.cross(Vector((0, 1, 0))); a = (a if a.length > .1 else d.cross(Vector((1, 0, 0)))).normalized(); q = d.cross(a); ring = [b.verts.new(p + (a * math.cos(t) + q * math.sin(t)) * rad[i]) for t in np.linspace(0, 2 * math.pi, seg, endpoint=False)]
        if prev: [b.faces.new((prev[j], prev[(j + 1) % seg], ring[(j + 1) % seg], ring[j])) for j in range(seg)]
        else: b.faces.new(ring[::-1])
        prev = ring
    b.faces.new(prev); bmesh.ops.recalc_face_normals(b, faces=b.faces); o = from_bm(name, b, L, [m]); smooth(o, 50); return o
tube('pole', [(0, 0, 0), (0, 0, 1.1), (0, 0, 1.16), (0, 0, 7.6), (.05, 0, 8.05), (.22, 0, 8.42), (.55, 0, 8.66), (1.1, 0, 8.78), (1.72, 0, 8.84)], [.11, .11, .085, .06, .055, .05, .045, .042, .04], STEEL)
def box(name, c, size, loc, m, bv, rot=(0, 0, 0)):
    b = bmesh.new(); bmesh.ops.create_cube(b, size=1); bmesh.ops.scale(b, vec=size, verts=b.verts); o = from_bm(name, b, c, [m]); o.location = loc; o.rotation_euler = rot
    if bv: bevel(o, bv); smooth(o, 40)
    return o
box('base plate', L, (.36, .36, .03), (0, 0, .015), STEEL, .008); box('service door', L, (.012, .1, .34), (.108, 0, .7), STEEL, .004)
box('head', L, (.78, .3, .07), (2.02, 0, 8.87), STEEL, .028, (0, -.09, 0)); box('fins', L, (.34, .2, .05), (1.86, 0, 8.92), STEEL, .01, (0, -.09, 0)); box('lens', L, (.46, .22, .016), (2.12, 0, 8.835), LENS, 0, (0, -.09, 0))

# ---------- trees ----------
# Cards take their picture from the atlas that textures.py paints: twig (left top), needles (right top), hedge (left bottom), bark (right bottom)
CELL = {'twig': (0, .5), 'needle': (.5, .5), 'hedge': (0, 0), 'bark': (.5, 0)}
def cards(name, c, items, cell, m, centre, flat):
    """items: position, direction of the twig, side, length, width. Normals follow the crown, so it is lit as one volume."""
    v, f, uvs, nr = [], [], [], []; u0, v0 = CELL[cell]; e = .006
    for p, d, s, l, w in items:
        n = len(v); q = [p - s * w / 2, p + s * w / 2, p + s * w / 2 + d * l, p - s * w / 2 + d * l]; v += q; f.append((n, n + 1, n + 2, n + 3)); uvs += [(u0 + e, v0 + e), (u0 + .5 - e, v0 + e), (u0 + .5 - e, v0 + .5 - e), (u0 + e, v0 + .5 - e)]
        for a in q: k = Vector(a) - Vector(centre); k.z = k.z * flat; k = k.normalized() if k.length > .01 else Vector((0, 0, 1)); face = Vector(np.cross(s, d)); face = face if face.dot(k) > 0 else -face; nr.append((k * .75 + face * .25 + Vector((0, 0, .18))).normalized())
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(a) for a in v], [], f); l = me.uv_layers.new(name='UVMap')
    for i, t in enumerate(uvs): l.data[i].uv = t
    me.shade_smooth(); me.normals_split_custom_set([tuple(a) for a in nr]); return obj(name, me, c, [m])
def branch(name, c, segs, m):
    v, f, uv = [], [], []
    for a, b, r0, r1, k in segs:
        d = b - a; L_ = np.linalg.norm(d); d = d / L_; s = np.cross(d, (0, 0, 1) if abs(d[2]) < .9 else (1, 0, 0)); s /= np.linalg.norm(s); t = np.cross(d, s); n = len(v)
        for p, r, w in ((a, r0, 0), (b, r1, 1)):
            for i in range(k + 1): g = i / k * 2 * math.pi; v.append(p + (s * math.cos(g) + t * math.sin(g)) * r); uv.append((.51 + .48 * (i / k), .01 + .48 * min(1, w * L_ / 3)))
        for i in range(k): f.append((n + i, n + i + 1, n + k + 2 + i, n + k + 1 + i))
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(a) for a in v], [], f); l = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        for j in p.loop_indices: l.data[j].uv = uv[me.loops[j].vertex_index]
    me.shade_smooth(); return obj(name, me, c, [m])
unit = lambda a: a / np.linalg.norm(a)
def broadleaf(name, seed, height, spread, n_cards):
    c = coll(name); R = np.random.default_rng(seed); segs, tips = [], []; fork = height * .3; p = np.array([0., 0, 0]); d = np.array([0., 0, 1])
    def grow(p, d, length, r, depth):
        steps = 3 if depth < 2 else 2
        for i in range(steps): q = p + d * length / steps; r1 = r * (.82 if depth else .9); segs.append((p, q, r, r1, 7 if depth == 0 else 5 if depth == 1 else 3)); p, r = q, r1; d = unit(d + R.normal(0, .13, 3) + np.array([0, 0, .06])); (depth > 1 or i > 0) and depth and tips.append((p, d, depth))
        if depth < 3:
            for j in range([5, 4, 3][depth]): a = R.uniform(0, 6.28) + j * 6.28 / [5, 4, 3][depth]; s = np.array([math.cos(a), math.sin(a), 0]); grow(p, unit(d * [.75, .7, .6][depth] + s * [.62, .7, .8][depth] * spread), length * [.62, .68, .62][depth] * R.uniform(.85, 1.15), r * .62, depth + 1)
            if depth: grow(p, d, length * .7, r * .8, depth + 1)
    grow(p, d, fork, .13, 0); C = np.mean([t[0] for t in tips], 0); items = []; idx = R.choice(len(tips), n_cards, p=np.array([t[2] ** 2 for t in tips]) / sum(t[2] ** 2 for t in tips))
    for i in idx: q, e, _ = tips[i]; o = unit(q - C + R.normal(0, .6, 3)); e = unit(e * .4 + o * .8 + R.normal(0, .35, 3) + np.array([0, 0, -.12])); s = unit(np.cross(e, R.normal(0, 1, 3))); l = R.uniform(1.05, 1.6); items.append((q - e * l * .3 + R.normal(0, .12, 3), e, s, l, l * .92))
    branch('branches', c, [s for s in segs if s[2] > .012], BARK); cards('leaves', c, items, 'twig', LEAF, C - np.array([0, 0, .5]), .8); return c
broadleaf('tree-a', 5, 8.2, 1.0, 270); broadleaf('tree-b', 11, 7.4, 1.15, 250)
c = coll('conifer'); R = np.random.default_rng(3); H = 9.2; items = []
for i in range(230): k = (i + .5) / 230; z = .7 + (H - 1.1) * k; w = 2.05 * (1 - k) ** .85 * R.uniform(.82, 1.08) + .22; a = i * 2.39996; o = np.array([math.cos(a), math.sin(a), 0]); d = unit(o + np.array([0, 0, -.22 + .75 * k ** 3])); s = unit(np.cross(d, (0, 0, 1)) + np.array([0, 0, R.uniform(-.35, .35)])); items.append((np.array([0, 0, z]) + o * .04, d, s, w, min(1.5, w * .8 + .15)))
items.append((np.array([0, 0, H - .85]), np.array([0., 0, 1]), np.array([1., 0, 0]), .95, .4)); branch('trunk', c, [(np.array([0., 0, 0]), np.array([0., 0, H * .55]), .14, .07, 6), (np.array([0., 0, H * .55]), np.array([0., 0, H - .2]), .07, .012, 5)], BARK); cards('needles', c, items, 'needle', NEEDLE, (0, 0, 2.2), .22)
c = coll('hedge'); R = np.random.default_rng(8); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(2.44, .74, 1.0), verts=bm.verts); bmesh.ops.translate(bm, vec=(0, 0, .5), verts=bm.verts); core = from_bm('core', bm, c, [HEDGE]); l = core.data.uv_layers.new(name='UVMap') # clipped hedge: a leafy block with loose twigs on its skin
for p in core.data.polygons:
    ax = [i for i in range(3) if i != max(range(3), key=lambda i: abs(p.normal[i]))]
    for j in p.loop_indices: co = core.data.vertices[core.data.loops[j].vertex_index].co; l.data[j].uv = (.13 + .24 * ((co[ax[0]] + 1.25) / 2.5), .13 + .24 * ((co[ax[1]] + .5) / 1.6))
items = []
for i in range(150): x, y, z = R.uniform(-1.24, 1.24), R.uniform(-.38, .38), R.uniform(.05, 1.02); ax = R.choice(3, p=[.14, .46, .4]); n = np.zeros(3); n[ax] = 1 if ax == 2 else R.choice((-1, 1)); q = np.array([x, y, z]); q[ax] = [1.22 * n[0], .37 * n[1], 1.0][ax]; t = unit(np.cross(n, R.normal(0, 1, 3))); d = unit(t + n * .55); s = unit(np.cross(d, n)); items.append((q - d * .22, d, s, .46, .44))
cards('twigs', c, items, 'hedge', HEDGE, (0, 0, .3), 1)

for i, k in enumerate(S.collection.children): # side by side, so the file is easy to look at; export.py ignores this offset
    e = bpy.data.objects.new(k.name + ' (place)', None); e.location = (0, i * 7, 0); e.empty_display_size = .4; k.objects.link(e)
    for o in list(k.objects):
        if o is not e: o.parent = e
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 4; sun.rotation_euler = (.7, .3, .5); S.collection.objects.link(sun)
w = bpy.data.worlds.new('sky'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .6, .75, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True); print('READY', {k.name: sum(len(o.data.polygons) for o in k.objects if o.type == 'MESH') for k in S.collection.children})
