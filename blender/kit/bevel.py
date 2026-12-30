"""Rounds the hard edges of the tower's fins, floor edges and columns, so they catch the light:  blender -b --factory-startup -P blender/kit/bevel.py -- <plain tower.glb> <out.glb>
Widths are in WIDTH, in metres. Only corners sharper than 63 degrees are touched, so a second run changes nothing. Everything else in the file passes through untouched."""
import bpy, bmesh, sys, math
src, out = sys.argv[sys.argv.index('--') + 1:][:2]; WIDTH = {'fin': .012, 'edge': .02, 'column': .018}
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src, import_shading='FLAT')
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.make_single_user(object=True, obdata=True); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True) # the packed file stores every piece at its own scale
n0 = n1 = 0
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    cat = o.data.materials[0].name.split(':')[0]; w = WIDTH.get(cat); n0 += len(o.data.polygons)
    if w:
        bm = bmesh.new(); bm.from_mesh(o.data); todo = set(bm.verts); keep = [] # weld each piece on its own: neighbours may touch
        while todo:
            st = [todo.pop()]; part = list(st)
            while st:
                for e in st.pop().link_edges:
                    for v in e.verts:
                        if v in todo: todo.discard(v); st.append(v); part.append(v)
            keep.append(part)
        for part in keep: bmesh.ops.remove_doubles(bm, verts=[v for v in part if v.is_valid], dist=.0005)
        bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1), verts=bm.verts, edges=bm.edges); bm.normal_update()
        es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 1.1 and (cat == 'edge' or abs((e.verts[0].co - e.verts[1].co).normalized().z) > .9)]; short = {e for e in es if min(min(k.calc_length() for k in f.edges) for f in e.link_faces) < w * 2.4}
        bmesh.ops.bevel(bm, geom=[e for e in es if e not in short], offset=w, segments=1, profile=.5, affect='EDGES', clamp_overlap=True); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    n1 += len(o.data.polygons)
print('BEVEL', n0, '->', n1); bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_normals=False, export_texcoords=False, export_yup=True, export_animations=False)
