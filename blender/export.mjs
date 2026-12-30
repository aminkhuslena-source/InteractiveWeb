/** Unpacks the website's models into plain GLB files Blender can open: node blender/export.mjs <out folder> [-v] */
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { dequantize, uninstance } from '@gltf-transform/functions'; import { MeshoptDecoder } from 'meshoptimizer'; import fs from 'node:fs';
await MeshoptDecoder.ready; const out = process.argv[2], io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }); fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync('public/models').filter(f => f.endsWith('.glb'))) {
  const d = await io.read('public/models/' + f); await d.transform(uninstance(), dequantize());
  if (process.argv.includes('-v')) { console.log('##', f); for (const n of d.getRoot().listNodes()) for (const p of n.getMesh()?.listPrimitives() ?? []) { const a = p.getMaterial(); console.log(n.getName(), '|', a?.getName(), a?.getBaseColorFactor().map(v => +v.toFixed(2)).join(), a?.getAlphaMode(), (p.getIndices()?.getCount() ?? 0) / 3, p.listSemantics().join()); } }
  for (const e of d.getRoot().listExtensionsUsed()) if (/meshopt|quantiz/i.test(e.extensionName)) e.dispose(); await io.write(`${out}/${f}`, d); }
