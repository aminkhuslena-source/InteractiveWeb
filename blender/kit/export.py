"""Writes the kit for the website:  blender -b blender/kit/nc-kit.blend -P blender/kit/export.py -- <raw.glb>   (then node blender/kit/pack.mjs, or simply: sh blender/kit/build.sh)
Every collection becomes one mesh. Its Blender materials travel along as numbers per face: colour, then in UV roughness and metalness, and in alpha what it is (1 = takes the car colour, 0.5 = fixed colour, 0 = lights up at night).
Trees and hedges keep their picture coordinates instead. A second, lighter version of the cars (-mid) and lamps (-far) is made here for the distance."""
import bpy, sys, os
from mathutils import Matrix
out = sys.argv[sys.argv.index('--') + 1]; D = bpy.context.evaluated_depsgraph_get(); made = []; SHEET = ('tree', 'conifer', 'hedge')
def value(m): b = m.node_tree.nodes['Principled BSDF'].inputs; glow = b['Emission Strength'].default_value > 0; return tuple(b['Base Color'].default_value[:3]), (1 if m.name == 'paint' else 0 if glow else .5), b['Roughness'].default_value, b['Metallic'].default_value
for c in list(bpy.context.scene.collection.children):
    parts = []; pics = c.name.startswith(SHEET); place = next((o for o in c.objects if o.type == 'EMPTY'), None); home = place.matrix_world.inverted() if place else Matrix()
    for o in c.objects:
        if o.type != 'MESH': continue
        me = bpy.data.meshes.new_from_object(o.evaluated_get(D), preserve_all_data_layers=True, depsgraph=D); me.transform(home @ o.matrix_world); flip = o.matrix_world.determinant() < 0
        if flip: me.flip_normals()
        if not pics:
            while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
            uv = me.uv_layers.new(name='UVMap'); col = me.color_attributes.new('Color', 'BYTE_COLOR' if False else 'FLOAT_COLOR', 'CORNER'); vals = [value(m) for m in me.materials]
            for p in me.polygons:
                k, a, r, m = vals[p.material_index]
                for i in p.loop_indices: col.data[i].color = (*k, a); uv.data[i].uv = (r, 1 - m) # glTF turns V upside down
        me.materials.clear(); q = bpy.data.objects.new('part', me); bpy.context.scene.collection.objects.link(q); parts.append(q)
    bpy.ops.object.select_all(action='DESELECT')
    for q in parts: q.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1: bpy.ops.object.join()
    o = bpy.context.object; o.name = o.data.name = c.name; made.append(o)
    if c.name.startswith(('car', 'lamp')):
        q = o.copy(); q.data = o.data.copy(); q.name = q.data.name = c.name + ('-mid' if c.name[0] == 'c' else '-far'); bpy.context.scene.collection.objects.link(q); bpy.context.view_layer.objects.active = q; d = q.modifiers.new('d', 'DECIMATE'); d.ratio = .16 if c.name[0] == 'c' else .2; d.use_symmetry = False; bpy.ops.object.modifier_apply(modifier='d'); made.append(q)
# far trees: every sixth twig, enlarged, and only the thick wood
import bmesh; from mathutils import Vector
for c in list(bpy.context.scene.collection.children):
    if not c.name.startswith(('tree', 'conifer')): continue
    bm = bmesh.new(); src = next(o for o in made if o.name == c.name); q = src.copy(); q.data = src.data.copy(); q.name = q.data.name = c.name + '-far'; bpy.context.scene.collection.objects.link(q); bm.from_mesh(q.data); uv = bm.loops.layers.uv.active; n = 0; gone = []; step, big = (3, 1.6) if c.name == 'conifer' else (6, 2.0)
    for f in bm.faces:
        u = sum(l[uv].uv.x for l in f.loops) / len(f.loops); v = sum(l[uv].uv.y for l in f.loops) / len(f.loops)
        if u > .5 and v < .5: # bark
            if f.calc_area() < .09: gone.append(f)
            continue
        n += 1
        if n % step: gone.append(f); continue
        m = f.calc_center_median()
        for w in f.verts: w.co = m + (w.co - m) * big
    bmesh.ops.delete(bm, geom=gone, context='FACES'); bm.to_mesh(q.data); bm.free(); made.append(q)
bpy.ops.object.select_all(action='DESELECT')
for o in made: o.select_set(True); o.data.calc_loop_triangles(); print('MADE', o.name, len(o.data.loop_triangles))
bpy.ops.export_scene.gltf(filepath=out, use_selection=True, export_format='GLB', export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_yup=True, export_normals=True, export_texcoords=True, export_animations=False)
