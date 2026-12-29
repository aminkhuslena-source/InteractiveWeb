// Measures the IFC: triangles by type and storey, colours, extents.
import * as W from 'web-ifc'; import fs from 'node:fs';
const api = new W.IfcAPI(); await api.Init();
const t0 = Date.now();
const m = api.OpenModel(new Uint8Array(fs.readFileSync(process.argv[2])), {COORDINATE_TO_ORIGIN:false});
const val = x => x?.value ?? x;
const storeyOf = new Map(), parent = new Map(), names = new Map();
for (const id of api.GetLineIDsWithType(m, W.IFCBUILDINGSTOREY)) { const s = api.GetLine(m,id); names.set(id, [val(s.Name), val(s.Elevation)]); }
for (const id of api.GetLineIDsWithType(m, W.IFCRELCONTAINEDINSPATIALSTRUCTURE)) { const r = api.GetLine(m,id); for (const e of r.RelatedElements) storeyOf.set(e.value, r.RelatingStructure.value); }
for (const id of api.GetLineIDsWithType(m, W.IFCRELAGGREGATES)) { const r = api.GetLine(m,id); for (const e of r.RelatedObjects) parent.set(e.value, r.RelatingObject.value); }
const find = id => { for (let i=0;i<8&&id;i++){ if(names.has(id)) return id; if(storeyOf.has(id)) id=storeyOf.get(id); else id=parent.get(id);} return null; };
const byType={}, byStorey={}, colors={}, bb=[1e9,1e9,1e9,-1e9,-1e9,-1e9], tbb={}; const heavy={};
api.StreamAllMeshes(m, mesh => {
  const type = api.GetNameFromTypeCode(api.GetLineType(m, mesh.expressID)); const st = find(mesh.expressID); const sn = st? names.get(st).join('@') : 'none';
  for (let i=0;i<mesh.geometries.size();i++){ const p=mesh.geometries.get(i); const g=api.GetGeometry(m,p.geometryExpressID);
    const v=api.GetVertexArray(g.GetVertexData(),g.GetVertexDataSize()); const tri=g.GetIndexDataSize()/3;
    (byType[type]??=[0,0]); byType[type][0]++; byType[type][1]+=tri;
    ((byStorey[sn]??={})[type]??=[0,0]); byStorey[sn][type][0]++; byStorey[sn][type][1]+=tri;
    const c=p.color; const k=[c.x,c.y,c.z,c.w].map(n=>n.toFixed(2)).join(','); colors[type+' '+k]=(colors[type+' '+k]||0)+tri;
    const M=p.flatTransformation; const b=(tbb[type]??=[1e9,1e9,1e9,-1e9,-1e9,-1e9]);
    for(let j=0;j<v.length;j+=6){ for(let a=0;a<3;a++){ const q=M[a]*v[j]+M[4+a]*v[j+1]+M[8+a]*v[j+2]+M[12+a]; b[a]=Math.min(b[a],q); b[3+a]=Math.max(b[3+a],q);} }
    heavy[mesh.expressID]=(heavy[mesh.expressID]||0)+tri; g.delete(); }
});
console.log('sec',(Date.now()-t0)/1000); console.log('type [parts,tris]',byType);
console.log('extents by type'); for(const k in tbb) console.log(k,tbb[k].map(n=>+n.toFixed(1)).join(' '));
console.log('storeys'); for(const k in byStorey) console.log(k, JSON.stringify(byStorey[k]));
console.log('colours', Object.entries(colors).sort((a,b)=>b[1]-a[1]).slice(0,40).map(e=>e.join(': ')).join('\n'));
console.log('heaviest'); for(const [id,t] of Object.entries(heavy).sort((a,b)=>b[1]-a[1]).slice(0,15)) { const l=api.GetLine(m,+id); console.log(t, api.GetNameFromTypeCode(l.type), val(l.Name)); }
console.log('spaces'); for(const id of api.GetLineIDsWithType(m,W.IFCSPACE)){const l=api.GetLine(m,id); console.log(val(l.Name),val(l.LongName));}
