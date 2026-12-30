"""Builds NC Tower and its real surroundings in Blender from the website's own model, then renders the views.
blender -b -P blender/scene.py -- <folder from export.mjs> <output folder> <view,view|all> [scale 0.05-1] [samples] [save.blend]"""
import bpy, bmesh, json, math, sys, os, time, random
import numpy as np
from mathutils import Vector, Matrix
A = sys.argv[sys.argv.index('--') + 1:]; GLB, OUT, PICK = os.path.abspath(A[0]), os.path.abspath(A[1]), A[2]; SCALE = float(A[3]) if len(A) > 3 else 1; SPP = int(A[4]) if len(A) > 4 else 160; SAVE = os.path.abspath(A[5]) if len(A) > 5 else None
HERE = os.path.dirname(os.path.abspath(__file__)); PUB = os.path.join(HERE, '..', 'public'); META = json.load(open(PUB + '/models/meta.json')); LEVEL = {l['n']: l['y'] for l in META['levels']}; T0 = time.time()
VIEWS = json.load(open(HERE + '/views.json')); VIEWS = {k: v for k, v in VIEWS.items() if PICK == 'all' or k in PICK.split(',')}
b3 = lambda p: Vector((p[0], -p[2], p[1])) # website axes (x east, y up, z south) to Blender's (z up)
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.shading_system = True; S.cycles.device = 'CPU'

# ---------- materials ----------
class Mat:
    def __init__(s, name):
        s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.t.nodes.clear(); s.out = s.n('OutputMaterial')
    def n(s, kind, **k):
        q = s.t.nodes.new('ShaderNode' + kind)
        for a, v in k.items(): setattr(q, a, v)
        return q
    def l(s, a, b): s.t.links.new(a, b)
    def bsdf(s, color=(.5, .5, .5), rough=.5, metal=0, **k):
        q = s.n('BsdfPrincipled'); q.inputs['Base Color'].default_value = (*color[:3], 1); q.inputs['Roughness'].default_value = rough; q.inputs['Metallic'].default_value = metal
        for a, v in k.items(): q.inputs[a.replace('_', ' ')].default_value = v
        s.l(q.outputs[0], s.out.inputs[0]); s.p = q; return q
    def osl(s, file, **k):
        q = s.n('Script'); q.mode = 'EXTERNAL'; q.filepath = f'{HERE}/shaders/{file}.osl'
        if not q.outputs: q.update()
        if not q.outputs: raise SystemExit('shader did not compile: ' + file)
        for a, v in k.items(): q.inputs[a].default_value = v
        return q
    def math(s, op, a, b):
        q = s.n('Math', operation=op)
        for i, v in enumerate((a, b)): (s.l(v, q.inputs[i]) if hasattr(v, 'links') else setattr(q.inputs[i], 'default_value', v))
        return q.outputs[0]
    def place(s, size): # metres per tile, lined up with the building, which stands 9 degrees off north
        g = s.n('NewGeometry'); m = s.n('Mapping'); m.inputs['Rotation'].default_value = (0, 0, math.radians(9)); m.inputs['Scale'].default_value = (1 / size,) * 3; s.l(g.outputs['Position'], m.inputs[0]); return m.outputs[0]
    def bump(s, h, strength, dist=.01):
        q = s.n('Bump'); q.inputs['Strength'].default_value = strength; q.inputs['Distance'].default_value = dist; s.l(h, q.inputs['Height']); s.l(q.outputs[0], s.p.inputs['Normal'])
    def photo(s, f, size, tint, relief=.3, rough=(.3, .6)):
        v = s.place(size); i = s.n('TexImage', projection='BOX', projection_blend=.1, image=bpy.data.images.load(f'{PUB}/textures/{f}.webp', check_existing=True)); s.l(v, i.inputs[0]); x = s.n('Mix', data_type='RGBA', blend_type='MULTIPLY'); x.inputs[0].default_value = 1; s.l(i.outputs[0], x.inputs[6]); x.inputs[7].default_value = (*tint[:3], 1)
        s.l(x.outputs[2], s.p.inputs['Base Color']); r = s.n('MapRange'); s.l(i.outputs[0], r.inputs[0]); r.inputs[3].default_value, r.inputs[4].default_value = rough[1], rough[0]; s.l(r.outputs[0], s.p.inputs['Roughness']); s.bump(i.outputs[0], relief); return x.outputs[2]
    def noise(s, size, detail=3): q = s.n('TexNoise'); q.inputs['Detail'].default_value = detail; q.inputs['Scale'].default_value = 1; s.l(s.place(size), q.inputs['Vector']); return q.outputs[0]
hexc = lambda h: tuple(((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5))
BOX = {}
def sheet(name, tint, reflect=1.5): # one pane: see-through with a real reflection at a slant
    m = Mat(name); t = m.n('BsdfTransparent'); t.inputs[0].default_value = (*tint, 1); g = m.n('BsdfGlossy'); g.inputs['Roughness'].default_value = .008; g.inputs[0].default_value = (.92, .96, 1, 1); f = m.n('Fresnel'); bk = m.n('NewGeometry').outputs['Backfacing']; m.l(m.math('ADD', reflect, m.math('MULTIPLY', bk, 1 / reflect - reflect)), f.inputs[0]); x = m.n('MixShader'); m.l(f.outputs[0], x.inputs[0]); m.l(t.outputs[0], x.inputs[1]); m.l(g.outputs[0], x.inputs[2]); m.l(x.outputs[0], m.out.inputs[0]); return m.m
KIND = {'chrome': (.12, 1), 'metal': (.32, .8), 'blackmetal': (.4, .5), 'ceramic': (.1, 0), 'bark': (.95, 0), 'paint': (.42, 0), 'leather': (.42, 0), 'fabric': (.95, 0), 'leaf': (.6, 0), 'plaster': (.9, 0), 'stone': (.25, 0), 'car': (.2, .3)}
made = {}
def finish(cat, kind, col, n):
    key = (cat, kind, tuple(round(c, 3) for c in col), n if cat == 'slab' else 0)
    if key in made: return made[key]
    if kind in ('glass', 'sky', 'blue') : m = sheet(f'{cat}:{kind}', {'blue': (.42, .56, .64), 'sky': (.62, .75, .8)}.get(kind, (.93, .97, .96)), 1.62 if kind in ('blue', 'sky') else 1.45); made[key] = m; return m
    M = Mat(f'{cat}:{kind}:{len(made)}')
    if cat == 'slab': made[key] = floor(M, n); return M.m
    r, me = KIND.get(kind, (.5, 0)); M.bsdf(col, r, me)
    if cat == 'member': M.bsdf(hexc('#4a5257'), .35, .7)
    elif cat == 'fin' or cat == 'edge': M.bsdf(tuple(min(c, .8) for c in col), .38)
    elif cat == 'spandrel': M.bsdf(col, .06, .1, Coat_Weight=1)
    elif cat == 'mullion': M.bsdf(col, .3, .6)
    elif kind == 'wood': M.photo('wood', 1.7, [min(1, c * 1.3) for c in col], .15, (.3, .55))
    elif kind == 'concrete': M.photo('concrete', 2.71, (.95, .93, .9), .5, (.6, .9))
    elif kind == 'brick':
        q = M.n('TexBrick'); q.inputs['Color1'].default_value = (.33, .12, .075, 1); q.inputs['Color2'].default_value = (.22, .075, .05, 1); q.inputs['Mortar'].default_value = (.45, .42, .38, 1); q.inputs['Scale'].default_value = 1; q.inputs['Brick Width'].default_value = .25; q.inputs['Row Height'].default_value = .073; q.inputs['Mortar Size'].default_value = .006
        g = M.n('NewGeometry'); s = M.n('SeparateXYZ'); M.l(g.outputs['Position'], s.inputs[0]); c = M.n('CombineXYZ'); M.l(M.math('ADD', s.outputs[0], s.outputs[1]), c.inputs[0]); M.l(s.outputs[2], c.inputs[1]); M.l(c.outputs[0], q.inputs[0]); M.l(q.outputs[0], M.p.inputs[0]); M.p.inputs['Roughness'].default_value = .9; M.bump(q.outputs[1], -.6)
    elif kind == 'plaster': M.bsdf((.8, .77, .72), .9); M.bump(M.noise(.02), .12)
    elif kind == 'fabric': M.bsdf([max(c, .012) for c in col], .95, 0, Sheen_Weight=.35, Sheen_Roughness=.5); M.bump(M.noise(.004, 2), .35, .003)
    elif kind == 'leather': M.bump(M.noise(.006), .2, .002)
    elif kind == 'leaf': M.bsdf((.05, .12, .03), .45, 0, Subsurface_Weight=.0); 
    elif cat == 'car' or kind == 'car': M.bsdf(col, .25, .4, Coat_Weight=1, Coat_Roughness=.03)
    made[key] = M.m; return M.m
FLOORS = lambda n: 'tiles' if n <= 2 else 'planks' if n in (5, 17) else 'carpet' if 6 <= n <= 16 else 'concrete'
CEIL = lambda n: 1 if n in (1, 2) else 2 if n in (5, 17) else 3 if 6 <= n <= 16 else 0
masks = {}
def mask(n): # where that floor is indoors, from the website's light maps
    src = n if n in (1, 2, 5, 6, 17) else 6 if 7 <= n <= 16 else None
    if src is None: return None
    if src not in masks:
        a = np.fromfile(f'{PUB}/models/light-{src}.bin', np.uint8).reshape(430, 270, 4)[:, :, 3] > 0; i = bpy.data.images.new(f'inside-{src}', 270, 430, alpha=False, float_buffer=True); px = np.ones((430, 270, 4), np.float32); px[:, :, :3] = a[:, :, None]; i.pixels.foreach_set(px.ravel()); i.pack(); masks[src] = (i, a)
    return masks[src]
slabs = []
def floor(M, n):
    k = FLOORS(n); M.bsdf((.5, .5, .5), .6)
    if k == 'tiles': top = M.photo('marble', 2.2, (.88, .85, .8), .02, (.06, .16))
    elif k == 'planks': top = M.photo('wood', 1.7, (.95, .84, .7), .15, (.28, .5))
    elif k == 'concrete': top = M.photo('concrete', 2.71, (.75, .74, .72), .3, (.6, .9))
    else:
        c = M.n('TexChecker'); c.inputs[1].default_value = (.17, .185, .19, 1); c.inputs[2].default_value = (.2, .213, .215, 1); c.inputs['Scale'].default_value = 2; M.l(M.place(1), c.inputs[0]); z = M.noise(.008, 2); x = M.n('Mix', data_type='RGBA', blend_type='OVERLAY'); x.inputs[0].default_value = .5; M.l(c.outputs[0], x.inputs[6]); M.l(z, x.inputs[7]); top = x.outputs[2]; M.p.inputs['Roughness'].default_value = 1; M.bump(z, .5, .004)
    o = M.osl('slab', Lamp=CEIL(n - 1), Level=float(n)); mk = mask(n - 1)
    if mk:
        g = M.n('NewGeometry'); s = M.n('SeparateXYZ'); M.l(g.outputs['Position'], s.inputs[0]); c = M.n('CombineXYZ'); M.l(M.math('DIVIDE', M.math('ADD', s.outputs[0], 26), 54), c.inputs[0]); M.l(M.math('DIVIDE', M.math('SUBTRACT', 42, s.outputs[1]), 86), c.inputs[1]); i = M.n('TexImage', image=mk[0], interpolation='Closest', extension='CLIP'); i.image.colorspace_settings.name = 'Non-Color'; M.l(c.outputs[0], i.inputs[0]); M.l(i.outputs[0], o.inputs['Inside'])
    x = M.n('Mix', data_type='RGBA'); M.l(o.outputs['Under'], x.inputs[0]); M.l(top, x.inputs[6]); M.l(o.outputs['Color'], x.inputs[7]); M.l(x.outputs[2], M.p.inputs['Base Color']); r = M.p.inputs['Roughness']; old = r.links[0].from_socket if r.links else r.default_value; M.l(M.math('MAXIMUM', old, M.math('MULTIPLY', o.outputs['Under'], .85)), r)
    M.l(o.outputs['Glow'], M.p.inputs['Emission Color']); M.p.inputs['Emission Strength'].default_value = 1; slabs.append(o); return M.m

# ---------- the building ----------
def load(f):
    before = set(S.objects); bpy.ops.import_scene.gltf(filepath=f'{GLB}/{f}.glb'); return [o for o in S.objects if o not in before]
by = {n: [] for n in LEVEL}; inside = {n: [] for n in LEVEL}
def dress(objs, n0=None):
    for o in objs:
        if o.type != 'MESH': continue
        p = o
        while p.parent: p = p.parent
        n = n0 or int(p.name.split('.')[0][1:]); mat = o.data.materials[0]; cat, kind = mat.name.split('.')[0].split(':'); q = next((x for x in mat.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'), None); col = tuple(q.inputs[0].default_value[:3]) if q else (.5, .5, .5)
        w = o.matrix_world.copy(); o.parent = None; o.matrix_world = w; o.data.materials.clear(); o.data.materials.append(finish(cat, kind, col, n)); o['cat'] = cat; (inside if n0 else by)[n].append(o)
        if cat in ('furniture', 'plant', 'car', 'misc', 'flowterminal', 'lift', 'railing', 'column'): o.data.shade_smooth(); o.data.set_sharp_from_angle(angle=math.radians(38))
dress(load('tower')); need = set(range(1, 21)) 
for n in need:
    if os.path.exists(f'{GLB}/floor-{n}.glb'): dress(load(f'floor-{n}'), n)
for o in [o for o in S.objects if o.type == 'EMPTY']: bpy.data.objects.remove(o)
under = {n: min((o.matrix_world @ Vector(c)).z for o in by[n] if o['cat'] == 'slab' for c in o.bound_box) if any(o['cat'] == 'slab' for o in by[n]) else LEVEL[n] - .2 for n in LEVEL}
def mesh(name, verts, faces=None, mat=None, colors=None):
    d = bpy.data.meshes.new(name); d.from_pydata(verts, [], faces if faces is not None else [(i, i + 1, i + 2) for i in range(0, len(verts), 3)]); d.materials.append(mat)
    if colors is not None: a = d.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[np.asarray(colors, np.float32), np.ones(len(verts), np.float32)].ravel())
    return d
def put(d, loc=(0, 0, 0), turn=0, size=(1, 1, 1), color=None, col=None):
    o = bpy.data.objects.new(d.name, d); o.location = loc; o.rotation_euler = (0, 0, turn); o.scale = size; (col or S.collection).objects.link(o)
    if color: o.color = (*color, 1)
    return o

# ---------- surroundings ----------
city = bpy.data.collections.new('city'); S.collection.children.link(city); facade = []
def surroundings():
    def uv(M, i): return M.n('UVMap', uv_map=['UVMap', 'UVMap.001'][i]).outputs[0]
    def flip(M, s): q = M.n('SeparateXYZ'); M.l(s, q.inputs[0]); c = M.n('CombineXYZ'); M.l(q.outputs[0], c.inputs[0]); M.l(M.math('SUBTRACT', 1, q.outputs[1]), c.inputs[1]); return c.outputs[0] # the importer turns images upside down; these are metres
    def ground(mode, base, col=False, uvs=False, bump=0):
        M = Mat('ground' + str(mode)); M.bsdf(base, .9); o = M.osl('ground', Mode=mode, Base=(*base, 1))
        if col: M.l(M.n('VertexColor', layer_name=col).outputs[0], o.inputs['Base'])
        if uvs: M.l(flip(M, uv(M, 0)), o.inputs['UV']); M.l(flip(M, uv(M, 1)), o.inputs['Size'])
        M.l(o.outputs['Color'], M.p.inputs[0]); M.l(o.outputs['Rough'], M.p.inputs['Roughness'])
        if bump: M.bump(o.outputs['Bump'], bump, .01)
        return M.m
    F = Mat('facade'); F.bsdf(); o = F.osl('facade')
    objs = [x for x in load('context') if x.type == 'MESH']; cn = objs and next(x for x in objs if x.name.startswith('wall')).data.color_attributes[0].name
    F.l(F.n('VertexColor', layer_name=cn).outputs[0], o.inputs['Base']); F.l(flip(F, uv(F, 0)), o.inputs['UV']); F.l(flip(F, uv(F, 1)), o.inputs['Kind'])
    for a, b in (('Color', 'Base Color'), ('Rough', 'Roughness'), ('Metal', 'Metallic'), ('Glow', 'Emission Color')): F.l(o.outputs[a], F.p.inputs[b])
    F.p.inputs['Emission Strength'].default_value = 1; F.m.cycles.emission_sampling = 'NONE'; facade.append(o); g = lambda h: hexc(h); roof = ground(3, (.4, .4, .4), cn); W = Mat('water'); W.bsdf((.012, .03, .032), .04); W.bump(W.noise(1.6), .25, .05); R = Mat('rail'); R.bsdf(g('#6b625a'), .95)
    M = {'wallnear': (F.m, 0), 'wallfar': (F.m, 0), 'roofnear': (roof, 0), 'rooffar': (roof, 0), 'road': (ground(0, g('#5d5c5b'), uvs=True, bump=.15), .05), 'walk': (ground(1, g('#a39c92'), uvs=True, bump=.3), .025), 'water': (W.m, .03), 'rail': (R.m, .06)}
    for x in objs: # some pieces face down in the source
        if x.name.split('.')[0][:4] in ('road', 'walk', 'wate', 'rail', 'roof'):
            bm = bmesh.new(); bm.from_mesh(x.data); bm.normal_update(); bmesh.ops.reverse_faces(bm, faces=[f for f in bm.faces if f.normal.z < 0])
            if x.name[:4] in ('road', 'walk'): # overlapping strips get a hair of height each, so they never lie in the same plane
                seen, i = set(), 0
                for f in bm.faces:
                    if f in seen: continue
                    todo, part = [f], {f}
                    while todo:
                        for e in todo.pop().edges:
                            for h in e.link_faces:
                                if h not in part: part.add(h); todo.append(h)
                    seen |= part; i += 1
                    for w in {w for h in part for w in h.verts}: w.co.z += (i % 13) * .0015 / x.matrix_world.to_scale().z
            bm.to_mesh(x.data); bm.free(); x.visible_shadow = x.name[:4] == 'roof'
        k = x.name.split('.')[0]; x.data.materials.clear(); x.data.materials.append(M[k][0]); x.location.z += M[k][1]; S.collection.objects.unlink(x); city.objects.link(x)
    N, SPAN = 241, 24000; u = np.linspace(-1, 1, N); at = np.sign(u) * u * u * SPAN; h = np.fromfile(PUB + '/models/terrain.bin', np.int16).reshape(N, N).astype(float); X, Z = np.meshgrid(at, at); v = np.c_[X.ravel(), -Z.ravel(), h.ravel() - .12]
    f = [(j * N + i, j * N + i + N, j * N + i + N + 1, j * N + i + 1) for j in range(N - 1) for i in range(N - 1)]; sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); gz = np.gradient(h, at, axis=0); gx = np.gradient(h, at, axis=1); nl = 1 / np.sqrt(1 + gx ** 2 + gz ** 2); mix = lambda a, b, t: a + (b - a) * t[..., None]
    c = np.broadcast_to(np.array(g('#918a68')), (N, N, 3)); c = mix(c, np.array(g('#747a52')), sm(20, 180, h)); c = mix(c, np.array(g('#4b5a45')) * .8, sm(180, 340, h) * sm(-.12, .06, gz * nl) * .95); c = mix(c, np.array(g('#8a8279')), sm(.12, .3, 1 - nl) * .5 + sm(760, 940, h) * .6); c = mix(c, np.array(g('#a19c92')), (1 - sm(1800, 4500, np.hypot(X, Z))) * (1 - sm(20, 90, h)))
    d = mesh('land', v.tolist(), f, ground(2, (.3, .3, .2), 'Col', bump=.4), c.reshape(-1, 3)); d.shade_smooth(); put(d, col=city)
    q = put(mesh('plaza', [(-22, -32, 0), (22, -32, 0), (22, 32, 0), (-22, 32, 0)], [(0, 1, 2, 3)], ground(4, g('#b9b3a8'), bump=.2)), (0, 0, -.035), .15708, col=city)
def leaves(rng, pts, size, name, green, bark, trunk):
    n = len(pts); d = rng.normal(size=(n, 3)); d /= np.linalg.norm(d, axis=1)[:, None]; e = np.cross(d, rng.normal(size=(n, 3))); e /= np.linalg.norm(e, axis=1)[:, None]; s = (size[0] * rng.uniform(.7, 1.3, n))[:, None]; w = s * size[1]
    v = np.stack([pts - d * s, pts + e * w, pts + d * s, pts - e * w], 1).reshape(-1, 3); f = [(i, i + 1, i + 2, i + 3) for i in range(0, 4 * n, 4)]; k = len(v); tv, tf = trunk; me = mesh(name, v.tolist() + tv, f + [tuple(a + k for a in t) for t in tf], green); me.materials.append(bark); me.polygons.foreach_set('material_index', [0] * n + [1] * len(tf)); me.update(); return me
def stick(a, b, r0, r1, k=6):
    a, b = Vector(a), Vector(b); q = (b - a).to_track_quat('Z', 'Y'); v = [tuple(p + q @ Vector((math.cos(i / k * 6.283) * r, math.sin(i / k * 6.283) * r, 0))) for p, r in ((a, r0), (b, r1)) for i in range(k)]; return v, [(i, (i + 1) % k, k + (i + 1) % k, k + i) for i in range(k)]
def join(parts):
    v, f = [], []
    for a, b in parts: f += [tuple(i + len(v) for i in t) for t in b]; v += a
    return v, f
def planting():
    def green(name, c0, c1):
        M = Mat(name); r = M.n('ObjectInfo').outputs['Random']; x = M.n('Mix', data_type='RGBA'); M.l(r, x.inputs[0]); x.inputs[6].default_value = (*c0, 1); x.inputs[7].default_value = (*c1, 1); a = M.n('BsdfDiffuse'); b = M.n('BsdfTranslucent'); g = M.n('BsdfGlossy'); g.inputs['Roughness'].default_value = .4; m = M.n('MixShader'); m.inputs[0].default_value = .35; k = M.n('MixShader'); k.inputs[0].default_value = .05
        for q in (a, b): M.l(x.outputs[2], q.inputs[0])
        M.l(a.outputs[0], m.inputs[1]); M.l(b.outputs[0], m.inputs[2]); M.l(m.outputs[0], k.inputs[1]); M.l(g.outputs[0], k.inputs[2]); M.l(k.outputs[0], M.out.inputs[0]); return M.m
    leaf, pine = green('leaf', (.06, .115, .022), (.13, .17, .04)), green('needle', (.028, .06, .025), (.05, .085, .035)); B = Mat('bark'); B.bsdf((.1, .075, .055), .95); B.bump(B.noise(.05), .8, .02); kinds = [[], [], []]
    for v in range(3):
        rng = np.random.default_rng(v + 1); parts = [stick((0, 0, 0), (.1, .05, 3.4), .19, .12)]; P = []
        for i in range(26): a = i * 2.4 + v; k = (i + .5) / 26; r = math.sin(k * math.pi * .92 + .25) * rng.uniform(1.5, 2.5); c = np.array([math.cos(a) * r, math.sin(a) * r, 3 + k * 5.4]); parts.append(stick((.08, .04, 2.2 + k * 3), c, .07, .015, 4)); q = rng.normal(size=(620, 3)); q /= np.linalg.norm(q, axis=1)[:, None]; P.append(c + q * (rng.uniform(.35, 1, 620) ** .5)[:, None] * np.array([1.15, 1.15, .8]) * rng.uniform(.8, 1.15))
        kinds[0].append(leaves(rng, np.concatenate(P), (.085, .55), f'broadleaf{v}', leaf, B.m, join(parts)))
        parts = [stick((0, 0, 0), (0, 0, 9), .16, .02)]; P = []
        for i in range(210): k = (i / 210) ** .85; z = 1.1 + k * 7.9; L = (1 - k) * 2.15 * rng.uniform(.75, 1.1) + .12; a = i * 2.39996; t = rng.uniform(0, 1, 90) ** .7; side = rng.normal(0, .13, 90) * (1.2 - t); P.append(np.c_[math.cos(a) * t * L - math.sin(a) * side, math.sin(a) * t * L + math.cos(a) * side, z - t * t * L * .28 + rng.normal(0, .05, 90)])
        kinds[1].append(leaves(rng, np.concatenate(P), (.1, .2), f'conifer{v}', pine, B.m, join(parts)))
    rng = np.random.default_rng(9); q = rng.uniform(-1, 1, (9000, 3)); ax = rng.integers(0, 3, 9000); q[np.arange(9000), ax] = np.sign(q[np.arange(9000), ax]) * rng.uniform(.8, 1, 9000); q[:, 2] = np.abs(q[:, 2]); kinds[2].append(leaves(rng, q * np.array([1.3, .42, 1.1]), (.045, .55), 'hedge', leaf, B.m, stick((0, 0, 0), (0, 0, .5), .05, .02)))
    J = json.load(open(GLB + '/props.json')); paint = Mat('carpaint'); paint.bsdf((1, 1, 1), .22, .1, Coat_Weight=1, Coat_Roughness=.02); x = paint.n('Mix', data_type='RGBA', blend_type='MULTIPLY'); x.inputs[0].default_value = 1; paint.l(paint.n('VertexColor', layer_name='Col').outputs[0], x.inputs[6]); paint.l(paint.n('ObjectInfo').outputs['Color'], x.inputs[7]); paint.l(x.outputs[2], paint.p.inputs[0]); pole = Mat('pole'); pole.bsdf((.28, .3, .31), .45, .5); lampm = Mat('lamphead'); lampm.bsdf((.9, .9, .9), .5); global lamphead; lamphead = lampm
    tri = lambda k: [(p[0], -p[2], p[1]) for p in np.array(J[k]['p']).reshape(-1, 3).tolist()]; car = mesh('car', tri('car'), None, paint.m, np.array(J['car']['c']).reshape(-1, 3)); car.validate(); lamp = mesh('lamp', tri('lamp'), None, pole.m); lamp.materials.append(lampm.m); cc = np.array(J['lamp']['c']).reshape(-1, 3)[::3, 0]; lamp.polygons.foreach_set('material_index', (cc > .9).astype(int))
    PAINT = [hexc(c) for c in ('#eeeeec', '#eeeeec', '#e6e7e7', '#f2f2f0', '#b9bdc0', '#8d9296', '#5b6064', '#1b1d20', '#1b1d20', '#2c3440', '#33506e', '#7a1f1f')]
    for i, (k, x, y, z, turn, size, t) in enumerate(np.fromfile(PUB + '/models/props.bin', np.float32).reshape(-1, 7).tolist()):
        k = int(k); tall = size * (.88 + t * .3) if k < 2 else size * 1.18 if k == 3 and t > .72 else size; me = kinds[k][i % len(kinds[k])] if k < 3 else car if k == 3 else lamp; put(me, (x, -z, y + (.06 if k == 3 else -.05)), turn, (size, size, tall), PAINT[int(t * 97) % 12] if k == 3 else None, city)['prop'] = k
outside = [v for v in VIEWS.values() if not v.get('cut')]
if outside: surroundings(); planting()
print('READY', round(time.time() - T0), 's,', len(S.objects), 'objects', flush=True)

# ---------- light ----------
world = bpy.data.worlds.new('sky'); S.world = world; world.use_nodes = True; wt = world.node_tree; wt.nodes.clear(); wo = wt.nodes.new('ShaderNodeOutputWorld'); bg = wt.nodes.new('ShaderNodeBackground'); sk = wt.nodes.new('ShaderNodeTexSky'); sk.sky_type = 'MULTIPLE_SCATTERING'; sk.altitude = 1300; sk.sun_size = math.radians(.6)
cloud = wt.nodes.new('ShaderNodeMix'); cloud.data_type = 'RGBA'; tc = wt.nodes.new('ShaderNodeTexCoord'); sx = wt.nodes.new('ShaderNodeSeparateXYZ'); wt.links.new(tc.outputs['Generated'], sx.inputs[0])
def wm(op, a, b):
    q = wt.nodes.new('ShaderNodeMath'); q.operation = op
    for i, v in enumerate((a, b)): (wt.links.new(v, q.inputs[i]) if hasattr(v, 'links') else setattr(q.inputs[i], 'default_value', v))
    return q.outputs[0]
up = wm('MAXIMUM', sx.outputs[2], .02); cv = wt.nodes.new('ShaderNodeCombineXYZ'); wt.links.new(wm('DIVIDE', sx.outputs[0], wm('ADD', up, .12)), cv.inputs[0]); wt.links.new(wm('DIVIDE', wm('MULTIPLY', sx.outputs[1], 2.2), wm('ADD', up, .12)), cv.inputs[1]); cn = wt.nodes.new('ShaderNodeTexNoise'); cn.inputs['Scale'].default_value = .55; cn.inputs['Detail'].default_value = 9; cn.inputs['Roughness'].default_value = .58; cn.inputs['Distortion'].default_value = .5; wt.links.new(cv.outputs[0], cn.inputs['Vector'])
cr = wt.nodes.new('ShaderNodeMapRange'); cr.interpolation_type = 'SMOOTHSTEP'; wt.links.new(cn.outputs[0], cr.inputs[0]); cr.inputs[1].default_value = .5; cr.inputs[2].default_value = .78; fade = wt.nodes.new('ShaderNodeMapRange'); wt.links.new(sx.outputs[2], fade.inputs[0]); fade.inputs[1].default_value = .02; fade.inputs[2].default_value = .2
fac = wm('MULTIPLY', wm('MULTIPLY', cr.outputs[0], fade.outputs[0]), 1); cloudk = fac.node.inputs[1]; wt.links.new(fac, cloud.inputs[0]); wt.links.new(sk.outputs[0], cloud.inputs[6]); wt.links.new(cloud.outputs[2], bg.inputs[0]); wt.links.new(bg.outputs[0], wo.inputs[0])
paper = wt.nodes.new('ShaderNodeBackground'); lamps = bpy.data.collections.new('lamps'); S.collection.children.link(lamps)
back = lambda x, y: (.98769 * x + .15643 * y, -.15643 * x + .98769 * y) # building grid to website x, z
def light(kind, loc, power, col, size=None):
    d = bpy.data.lights.new('l', kind); d.energy = power; d.color = col
    if size: d.shape = 'RECTANGLE'; d.size, d.size_y = size
    else: d.shadow_soft_size = .06
    o = bpy.data.objects.new('l', d); o.location = loc; o.rotation_euler = (0, 0, -.15708); o.visible_camera = o.visible_glossy = False; lamps.objects.link(o)
def lit(n, power):
    t = CEIL(n); m = mask(n); z = under[n + 1] - .06; R = META['rooms'].get(str(n), {}).get('lamps', [])
    if not t or not m: return
    step, off = {3: ((3, 2.4), (.6, .3)), 2: ((3.2, 3.2), (0, 0)), 1: ((4.8, 4.8), (0, 0))}[t]; col = {3: (1, .95, .88), 2: (1, .74, .46), 1: (1, .88, .74)}[t]
    for i in range(-9, 10):
        for j in range(-13, 14):
            x, zz = back(off[0] + (i + .5) * step[0], off[1] + (j + .5) * step[1]); a, b = int((zz + 42) / .2), int((x + 26) / .2)
            if 0 <= a < 430 and 0 <= b < 270 and m[1][a, b]: light('AREA', (x, -zz, z), power * {3: 26, 2: 16, 1: 70}[t], col, (1.1, .5) if t == 3 else (.3, .3))
    if R:
        M = made.get('shade') or Mat('shade'); made['shade'] = M; M.bsdf((.018, .015, .013), .4, .5); E = made.get('bulb') or Mat('bulb'); made['bulb'] = E; E.bsdf((1, .8, .6), .5, 0, Emission_Color=(1, .62, .3, 1), Emission_Strength=30)
        prof = [(.03, .3), (.05, .27), (.09, .2), (.2, .08), (.235, 0)]; k = 28; v = [(math.cos(i / k * 6.283) * r, math.sin(i / k * 6.283) * r, h) for r, h in prof for i in range(k)]; f = [(a * k + i, a * k + (i + 1) % k, (a + 1) * k + (i + 1) % k, (a + 1) * k + i) for a in range(4) for i in range(k)]; cord = stick((0, 0, .29), (0, 0, z - LEVEL[n] - 1.98), .006, .006, 5); sh = mesh('shade', *join([(v, f), cord]), M.m); sh.shade_smooth(); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=.055); bulb = bpy.data.meshes.new('bulb'); bm.to_mesh(bulb); bulb.materials.append(E.m)
        for x, zz in R: put(sh, (x, -zz, LEVEL[n] + 1.98), col=lamps); put(bulb, (x, -zz, LEVEL[n] + 2.05), col=lamps); light('POINT', (x, -zz, LEVEL[n] + 1.96), 9 * power, (1, .7, .42))
def clear_lamps():
    for o in list(lamps.objects): bpy.data.objects.remove(o)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera = cam; cam.data.sensor_fit = 'HORIZONTAL'; cam.data.clip_end = 60000; cam.data.clip_start = .05

# ---------- pictures ----------
r = S.render; r.resolution_x, r.resolution_y = 1600, 900; r.threads_mode = 'FIXED'; r.threads = max(1, os.cpu_count() - 2); r.resolution_percentage = max(5, round(SCALE * 100)); r.image_settings.file_format = 'PNG'; c = S.cycles; c.samples = SPP; c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 10; c.diffuse_bounces = 4; c.glossy_bounces = 4; c.transparent_max_bounces = 24; c.sample_clamp_indirect = 6; c.caustics_reflective = c.caustics_refractive = False; r.use_persistent_data = False
S.view_settings.view_transform = 'AgX'; os.makedirs(OUT, exist_ok=True)
for name, v in VIEWS.items():
    t = time.time(); clear_lamps(); cutn = v.get('cut'); fl = v.get('floor')
    for n in LEVEL:
        for o in by[n] + inside[n]: o.hide_render = bool(cutn and n != cutn)
    city.hide_render = bool(cutn)
    for o in city.objects: # keep parked cars and trees out of the lens
        k = o.get('prop')
        if k is not None: o.hide_render = math.hypot(o.location.x - v['from'][0], o.location.y + v['from'][2]) < (v.get('clear', 6) if k != 3 else v.get('cars', 25))
    for a, e in zip(('sun_elevation', 'sun_rotation'), v['sun']): setattr(sk, a, math.radians(e))
    sk.sun_disc = not v.get('night'); sk.sun_intensity = v.get('sunpower', 1); bg.inputs[1].default_value = v.get('sky', 1); cloudk.default_value = v.get('clouds', .5); cloud.inputs[7].default_value = (*v.get('cloud', (.8, .82, .86) if v.get('night') else (11, 11.3, 11.8)), 1); night = v.get('night', 0); wt.links.new((paper if cutn else bg).outputs[0], wo.inputs[0])
    if cutn: # like the website's view from above: one floor, cut at 2.5 m, on plain paper
        paper.inputs[0].default_value = (.86, .84, .8, 1); paper.inputs[1].default_value = v.get('sky', 1)
        for o in by[cutn] + inside[cutn]:
            if o['cat'] == 'slab': continue
            o.data = o.data.copy(); bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world); o.matrix_world = Matrix(); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0005); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, LEVEL[cutn] + 2.5), plane_no=(0, 0, 1), clear_outer=True); solid = o['cat'] in ('wall', 'column')
            if solid: # looking down into a cut wall shows its dark core
                m = o.data.materials[0].copy(); t2 = m.node_tree; ou = next(x for x in t2.nodes if x.type == 'OUTPUT_MATERIAL'); src = ou.inputs[0].links[0].from_socket; em = t2.nodes.new('ShaderNodeEmission'); em.inputs[0].default_value = (.022, .024, .027, 1); g = t2.nodes.new('ShaderNodeNewGeometry'); mx = t2.nodes.new('ShaderNodeMixShader'); t2.links.new(g.outputs['Backfacing'], mx.inputs[0]); t2.links.new(src, mx.inputs[1]); t2.links.new(em.outputs[0], mx.inputs[2]); t2.links.new(mx.outputs[0], ou.inputs[0]); o.data.materials[0] = m
            bm.to_mesh(o.data); bm.free()
        put(mesh('paper', [(-90, -90, 0), (90, -90, 0), (90, 90, 0), (-90, 90, 0)], [(0, 1, 2, 3)], (lambda M: (M.bsdf((.72, .7, .66), 1), M.m)[1])(Mat('paper'))), (0, 0, LEVEL[cutn] - 1.2), col=lamps); s = bpy.data.lights.new('sun', 'SUN'); s.energy = v.get('sunpower', 1); s.angle = .03; s.color = (1, .95, .88); o = bpy.data.objects.new('sun', s); o.rotation_euler = (math.radians(40), 0, math.radians(35)); lamps.objects.link(o)
    for o in slabs: o.inputs['Dark'].default_value = -.22 * night if fl and o.inputs['Level'].default_value == fl + 1 else night * v.get('glow', 1); o.inputs['Power'].default_value = v.get('ceil', 1)
    for o in facade: o.inputs['Night'].default_value = night * v.get('town', 1)
    if outside: lamphead.p.inputs['Emission Color'].default_value = (1, .75, .45, 1); lamphead.p.inputs['Emission Strength'].default_value = 25 * night
    if fl: lit(fl, v.get('lamps', 1))
    p, q = b3(v['from']), b3(v['to']); cam.location = p; cam.rotation_euler = (q - p).to_track_quat('-Z', 'Y').to_euler(); cam.data.angle_x = math.radians(v.get('fov', 55)); cam.data.shift_x, cam.data.shift_y = v.get('shift', (0, 0))
    S.view_settings.exposure = v.get('exposure', 0); S.view_settings.look = 'AgX - ' + v.get('look', 'Medium High Contrast'); r.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True); print('DONE', name, round(time.time() - t), 's', flush=True)
if SAVE: S.render.filepath = ''; bpy.ops.wm.save_as_mainfile(filepath=SAVE, compress=True)
if os.environ.get("AFTER"): exec(open(os.environ["AFTER"]).read())
