"""Quick look at the kit: blender -b blender/kit/nc-kit.blend -P blender/kit/preview.py -- <out folder>"""
import bpy, sys, math; from mathutils import Vector
S = bpy.context.scene; r = S.render; r.engine = 'CYCLES'; S.cycles.samples = 24; S.cycles.use_denoising = True; r.resolution_x, r.resolution_y = 900, 480; r.threads_mode = 'FIXED'; r.threads = 8; out = sys.argv[sys.argv.index('--') + 1]
bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, 0)); c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(c); S.camera = c
for name, p, t, f in (('cars', (6.5, -5.5, 2.1), (0, 3, .7), 42), ('back', (-7.5, 12, 2.2), (0, 4.5, .8), 42)): c.location = p; c.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); c.data.lens = f; r.filepath = f'{out}/{name}.png'; bpy.ops.render.render(write_still=True)
