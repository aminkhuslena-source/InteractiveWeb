"""Paints the website's own surfaces, all seamless and without outside images:  blender -b --factory-startup -P blender/kit/textures.py [-- leaves|ground]
   <name>.webp         colour divided by its average (155 = average; grass keeps its colour), so the site keeps its own colours
   <name>-relief.webp  red and green: slope, blue: roughness (128 = average)
   leaves.webp         twig, needles, hedge, bark on one sheet with see-through edges"""
import bpy, math, os, sys
import numpy as np
from mathutils import Matrix, Vector
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); OUT = os.path.join(ROOT, 'public', 'textures'); what = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['leaves', 'ground']
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.view_settings.view_transform = 'Raw'
def save(a, name, q, alpha=False):
    h, w = a.shape[:2]; im = bpy.data.images.new(name, w, h, alpha=alpha, float_buffer=False); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'STRAIGHT'; b = np.ones((h, w, 4), np.float32); b[..., :a.shape[2]] = np.clip(a, 0, 1); im.pixels.foreach_set(b[::-1].ravel() if not alpha else b.ravel())
    r = S.render.image_settings; r.file_format = 'WEBP'; r.color_mode = 'RGBA' if alpha else 'RGB'; r.quality = q; p = os.path.join(OUT, name + '.webp'); im.save_render(p, scene=S); print('SAVED', name, os.path.getsize(p))

if 'ground' in what:
    N = 1024; R = np.random.default_rng(4); fx = np.fft.fftfreq(N)[None, :] * N; fy = np.fft.fftfreq(N)[:, None] * N; fr = np.hypot(fx, fy)
    def band(lo, hi, sx=1, sy=1): # seamless noise with details between lo and hi waves per tile, spread 0..1
        f = np.hypot(fx * sx, fy * sy); g = np.fft.ifft2(np.fft.fft2(R.normal(size=(N, N))) * np.exp(-(f / hi) ** 2) * (1 - np.exp(-(f / lo) ** 2))).real; g = (g - g.mean()) / g.std(); return .5 + .5 * np.tanh(g * .8)
    def cells(n, jitter=.9): # distance to the nearest and second nearest of n x n scattered points, and which one it is
        px, py = (np.stack(np.meshgrid(np.arange(n), np.arange(n))) + .5 + R.uniform(-.5, .5, (2, n, n)) * jitter) / n; X, Y = np.meshgrid(np.arange(N) / N, np.arange(N) / N); I, J = (X * n).astype(int), (Y * n).astype(int); d1 = np.full((N, N), 9.); d2 = d1.copy(); who = np.zeros((N, N), int)
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                i, j = (I + a) % n, (J + b) % n; dx = np.abs(px[j, i] - X); dy = np.abs(py[j, i] - Y); d = np.hypot(np.minimum(dx, 1 - dx), np.minimum(dy, 1 - dy)) * n; m = d < d1; d2 = np.where(m, d1, np.minimum(d2, d)); who = np.where(m, j * n + i, who); d1 = np.where(m, d, d1)
        return d1, d2, who
    lin = lambda c: c / c.mean((0, 1)) * .843
    def put(name, col, h, rough, strength, raw=False): # relief the way src/finish.js reads it: high minus low neighbour
        g = lambda ax: (np.roll(h, -1, ax) - np.roll(h, 1, ax)) * strength; half = lambda a: a.reshape(N // 2, 2, N // 2, 2, 3).mean((1, 3)) if raw else a; save(half(col if raw else lin(col) * .72), name, 74); save(half(np.stack([.5 + g(1), .5 + g(0), np.clip(rough / rough.mean() * .5, 0, 1)], -1)), name + '-relief', 76)
    # asphalt, 3 m: stones of 8 to 14 mm in dark binder, worn paler where they stand proud
    d1, d2, who = cells(200); tone = R.uniform(0, 1, 200 * 200)[who]; stone = np.clip((d2 - d1) * 2.2, 0, 1); proud = np.clip(tone * 1.4 - .3, 0, 1) * stone; wear = band(2, 7); dirt = band(6, 40); fine = band(180, 420)
    v = .62 + proud * (.4 + .6 * tone) * .32 + (fine - .5) * .16 + (wear - .5) * .1 + (dirt - .5) * .09; h = proud * .55 + fine * .3; put('asphalt', np.stack([v * 1.015, v, v * .975], -1), h, .8 + .25 * (1 - proud) - .12 * wear, .42)
    # paving, 2.4 m: sawn granite slabs 60 x 30 cm in running bond with 5 mm joints
    Y, X = np.meshgrid(np.arange(N) / N, np.arange(N) / N, indexing='ij'); row = np.floor(Y * 8); cx = X * 4 + (row % 2) * .5; k = (row * 4 + np.floor(cx) % 4).astype(int); jx = np.minimum(cx % 1, 1 - cx % 1) * .6; jy = np.minimum(Y * 8 % 1, 1 - Y * 8 % 1) * .3; j = np.minimum(jx, jy); joint = np.clip((j - .0025) / .003, 0, 1); d1, d2, who = cells(256); speck = R.uniform(0, 1, 256 * 256)[who]
    v = (.86 + R.uniform(-.055, .055, 32)[k] + (speck - .5) * .2 * (.5 + band(60, 200)) + (band(3, 12) - .5) * .1) * (.45 + .55 * joint); v *= .93 + .07 * np.clip(j / .03, 0, 1); hue = R.uniform(-.01, .01, 32)[k]; put('paving', np.stack([v * (1.0 + hue), v, v * (1 - hue)], -1), joint * .8 + speck * .05 + R.uniform(0, .08, 32)[k], .75 + .3 * (1 - joint) + (speck - .5) * .2, .3)
    # dry steppe grass, 2.4 m: 90,000 blades drawn one over the other on dusty soil
    M = 90000; soil = band(4, 30); col = np.stack([.42 + soil * .12, .35 + soil * .1, .25 + soil * .07], -1) * (.8 + .4 * band(100, 300))[..., None]; h = .25 * band(40, 200); patch = band(2, 6); x, y = R.uniform(0, N, (2, M)); keep = patch[y.astype(int), x.astype(int)] + R.uniform(-.3, .3, M) > .3; x, y = x[keep], y[keep]; M = len(x); a = R.uniform(0, 2 * math.pi, M); L = R.uniform(8, 26, M); bend = R.normal(0, .5, M); t0 = R.uniform(0, 1, M); base = np.stack([.2 + .3 * t0 ** 2, .27 + .2 * t0 ** 2, .1 + .11 * t0], -1); top = R.uniform(.4, 1, M); o = np.argsort(top)
    for s in np.linspace(0, 1, 26):
        q = a + bend * s; px = (x + np.cos(q) * L * s)[o]; py = (y + np.sin(q) * L * s)[o]; i, jj = px.astype(int) % N, py.astype(int) % N; z = (top * (.35 + .65 * s))[o]; m = z > h[jj, i]; h[jj[m], i[m]] = z[m]; col[jj[m], i[m]] = (base[o] * (.55 + .7 * s))[m]
    put('grass', col, h, .9 + .1 * soil, .3, True)

if 'leaves' in what:
    N = 512; R = np.random.default_rng(2); r = S.render; r.engine = 'CYCLES'; S.cycles.samples = 24; S.cycles.use_denoising = False; r.film_transparent = True; r.resolution_x = r.resolution_y = N; r.threads_mode = 'FIXED'; r.threads = 6; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_mode = 'RGBA'; r.dither_intensity = 0
    m = bpy.data.materials.new('flat'); t = m.node_tree; t.nodes.clear(); a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'c'; e = t.nodes.new('ShaderNodeEmission'); o = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(a.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], o.inputs[0])
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1; cam.location = (0, .5, 5); S.collection.objects.link(cam); S.camera = cam
    BLADE = np.array([(0, 0), (.3, .24), (.5, .52), (.34, .82), (0, 1), (-.34, .82), (-.5, .52), (-.3, .24)]); FACES = [(0, 1, 2, 3, 4), (0, 4, 5, 6, 7)] # two halves, folded along the rib
    def shot(leaves, twigs):
        v, f, c = [], [], []
        for p, ang, L, W, z, col, fold in leaves:
            n = len(v); s, k = math.sin(ang), math.cos(ang); g = R.uniform(.35, 1) if fold else 1
            for b, l in BLADE: b *= W * (g if b > 0 else 1); l *= L; v.append((p[0] + b * k - l * s, p[1] + b * s + l * k, z))
            for i, q in enumerate(FACES): f.append([n + j for j in q]); c.append(np.array(col) * (1.12 if i else .86))
        for a, b, w in twigs: a, b = np.array(a), np.array(b); d = b - a; s = np.array([-d[1], d[0]]) / (np.linalg.norm(d) + 1e-9) * w; n = len(v); v += [(*(a - s), 0), (*(a + s), 0), (*(b + s * .5), 0), (*(b - s * .5), 0)]; f.append([n, n + 1, n + 2, n + 3]); c.append(np.array((.1, .075, .05)))
        me = bpy.data.meshes.new('s'); me.from_pydata(v, [], f); k = me.color_attributes.new('c', 'FLOAT_COLOR', 'CORNER')
        for p in me.polygons:
            for i in p.loop_indices: k.data[i].color = (*c[p.index], 1)
        me.materials.append(m); o = bpy.data.objects.new('s', me); S.collection.objects.link(o); path = os.path.join(bpy.app.tempdir, 'l.exr'); r.filepath = path; bpy.ops.render.render(write_still=True); bpy.data.objects.remove(o); im = bpy.data.images.load(path); px = np.array(im.pixels[:], np.float32).reshape(N, N, 4); bpy.data.images.remove(im); return px
    green = lambda d: (np.array([.085, .125, .026]) * (1 - d) + np.array([.15, .2, .05]) * d) * R.uniform(.8, 1.2) * np.array([R.uniform(.88, 1.2), 1, 1])
    def twig(n, side, L, w):
        lv, tw = [], [((0, .0), (.02, .92), .006)]
        for i in range(side):
            k = .1 + .78 * i / side; s = 1 if i % 2 else -1; a = s * R.uniform(.75, 1.2); q = .4 * (1 - abs(k - .4) * .75) * R.uniform(.8, 1.1); b = np.array([.02 * k, k]); e = b + q * np.array([math.sin(a), math.cos(a) * .8]); e[1] = min(e[1], .93); tw.append((b, e, .0035))
            for j in range(n): t = (j + 1) / n; p = b + (e - b) * t; p[0] = np.clip(p[0], -.42, .42); g = -a + R.choice((-1, 1)) * R.uniform(.3, 1.1); z = R.uniform(0, 1); lv.append((p, g, L * R.uniform(.75, 1.2), w * R.uniform(.8, 1.2), .1 + z, green(z), True))
        for j in range(9): lv.append((np.array([.02, .8 + j * .012]), R.uniform(-1.1, 1.1), L, w, 1.2, green(1), True))
        return [l for l in lv if abs(l[0][0] - math.sin(l[1]) * l[2]) < .485 and 0.01 < l[0][1] + math.cos(l[1]) * l[2] < .99], tw
    cells_ = {}; cells_['twig'] = shot(*twig(9, 17, .1, .062)); lv = []; tw = [((0, 0), (0, .95), .009)]
    for i in range(26): # a spruce branch: side shoots with needles
        k = .06 + .86 * i / 26; s = 1 if i % 2 else -1; q = (.44 * (1 - k) ** .7 + .07) * R.uniform(.85, 1.1); e = np.array([s * q * .82, min(.97, k + q * .5)]); b = np.array([0, k]); tw.append((b, e, .005))
        for j in range(46): t = R.uniform(0, 1.02); p = b + (e - b) * t; g = -s * R.uniform(-.5, 2.2); d = R.uniform(0, 1); lv.append((p, g, R.uniform(.035, .06), .0085, .1 + d, (np.array([.03, .058, .026]) * (1 - d) + np.array([.075, .115, .055]) * d) * R.uniform(.8, 1.2), False))
    cells_['needle'] = shot([l for l in lv if abs(l[0][0] - math.sin(l[1]) * l[2]) < .49], tw); lv = []
    for i in range(1500): d = R.uniform(0, 1); g = R.uniform(0, 6.28); rr = R.uniform(0, 1) ** .5 * .43; a = R.uniform(0, 6.28); lv.append((np.array([rr * math.cos(a), .5 + rr * math.sin(a)]), g, R.uniform(.045, .07), R.uniform(.03, .042), d, green(d) * (.32 + .75 * d), True))
    cells_['hedge'] = shot(lv, []); Y, X = np.meshgrid(np.arange(N) / N, np.arange(N) / N, indexing='ij'); b = np.zeros((N, N)); 
    for f, a in ((9, .5), (21, .3), (47, .2)): ph = R.uniform(0, 6.28, 9); b += a * np.abs(np.sin(math.pi * f * X + sum(np.sin(2 * math.pi * (k + 1) * Y * 2 + ph[k]) * .6 / (k + 1) for k in range(9)))) 
    v = .05 + .13 * b; cells_['bark'] = np.stack([v * 1.1, v * .93, v * .75, np.ones((N, N))], -1)
    def bleed(p): # colour reaches past the edge of every leaf, so no dark rim appears in the distance
        a = p[..., 3:4]; c = np.where(a > .02, p[..., :3] / np.maximum(a, .02), 0); w = (a > .5).astype(np.float32); c = c * w
        for _ in range(24): s = sum(np.roll(c, d, ax) for d in (1, -1) for ax in (0, 1)); k = sum(np.roll(w, d, ax) for d in (1, -1) for ax in (0, 1)); n = (w < .5) & (k > 0); c = np.where(n, s / np.maximum(k, 1), c); w = np.where(n, 1, w)
        mean = (p[..., :3] * a).sum((0, 1)) / max(a.sum(), 1); return np.concatenate([np.where(w > .5, c, mean), a], -1)
    A = np.concatenate([np.concatenate([bleed(cells_['hedge']), cells_['bark']], 1), np.concatenate([bleed(cells_['twig']), bleed(cells_['needle'])], 1)], 0); s = A[..., :3]; A[..., :3] = np.where(s <= .0031308, s * 12.92, 1.055 * np.maximum(s, 1e-6) ** (1 / 2.4) - .055); save(A, 'leaves', 88, True)
