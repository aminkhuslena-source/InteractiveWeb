// IFC -> web files. Usage: node scripts/convert.mjs <model.ifc>
// Writes public/models/tower.glb (shell, one node per storey), floor-N.glb (interiors),
// floor-N.bin (walk maps) and meta.json. Basements and every Revit name/id are left out.
import * as W from 'web-ifc'; import fs from 'node:fs';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;

const OUT = 'public/models'; const ORIGIN = [-98.1, 0, 29.6];
const WALK = { 1:[-100.6,11.6,-1.4], 2:[-105.4,23.9], 5:[-106.2,15.2], 6:[-103.1,15.2], 17:[-106.2,15.2] };
const GRID = { x0:-26, z0:-42, res:0.1, w:540, h:860 };
const SHELL = /^Ifc(Slab|Column|Wall|Plate|Member|Railing)$/;
const cap = n => /COMEDOR/.test(n)?1800 : /Olive/.test(n)?9000 : /Couch/.test(n)?5000 : /Ottoman/.test(n)?2500 :
  /Escalator/.test(n)?9000 : /AUTO/.test(n)?12000 : /Armchair/.test(n)?650 : /dining table/.test(n)?700 :
  /Double Hang/.test(n)?900 : /Closet_Toilet|Sink|Urinal/.test(n)?900 : /BAR/.test(n)?2700 : /Chair-Breuer/.test(n)?900 : 1200;

const api = new W.IfcAPI(); await api.Init();
const m = api.OpenModel(new Uint8Array(fs.readFileSync(process.argv[2])), { COORDINATE_TO_ORIGIN:false });
const val = x => x?.value ?? x;
const storeys = api.GetLineIDsWithType(m, W.IFCBUILDINGSTOREY); const level = new Map(), parent = new Map();
const list = []; for (const id of storeys) { const s = api.GetLine(m,id); list.push([id, val(s.Elevation)/1000]); }
list.sort((a,b)=>a[1]-b[1]); let n = -list.filter(s=>s[1]<-0.01).length;
for (const [id,y] of list) { level.set(id, { n: n<0 ? n : n+1, y }); n++; }
for (const id of api.GetLineIDsWithType(m, W.IFCRELCONTAINEDINSPATIALSTRUCTURE)) { const r=api.GetLine(m,id); for (const e of r.RelatedElements) parent.set(e.value, r.RelatingStructure.value); }
for (const id of api.GetLineIDsWithType(m, W.IFCRELAGGREGATES)) { const r=api.GetLine(m,id); for (const e of r.RelatedObjects) if(!parent.has(e.value)) parent.set(e.value, r.RelatingObject.value); }
const list0 = n => [...level.values()].find(l=>l.n===n).y; const levelOf = id => { for (let i=0;i<8&&id;i++) { if (level.has(id)) return level.get(id); id = parent.get(id); } return null; };

// Revit material name -> [finish used on the site, colour override]. Overrides only where the export carries a placeholder colour.
const FINISH = [[/Glass|Balustrade/,'glass'],[/Brick/,'brick'],[/Masonry/,'plaster'],[/Chrome|Stainless|Steel, Polished|Skirt|Comb|Soffit/,'chrome',[.78,.79,.8]],[/Steel Scuffed|Step-|Alumin|MET$/,'metal'],[/NEGRO|Dark Gray|RAL_9005|Rubber|Gasket/,'blackmetal',[.06,.06,.065]],
  [/Maple|Birch|Wood Panel|Counter Top|MADERA|Door - Panel|Legs$/,'wood'],[/Chipboard/,'wood',[.76,.65,.49]],[/Travertin/,'stone',[.8,.74,.64]],[/Leather/,'leather'],[/Linen|Textile|Upholstery|^fab/,'fabric'],[/Olive tree/,'leaf'],[/bark|Soil|Earth/,'bark'],[/Tiles|Ceramic|PROTON|Mineral/,'ceramic'],[/Concrete|бетон/,'concrete'],[/Powder|White|Paint|Lindab|Door - Frame/,'paint']];
const finishOf = n => FINISH.find(f => f[0].test(n)) ?? [0,'paint'];
const styleOf = new Map(), byColor = new Map(); for (const id of api.GetLineIDsWithType(m, W.IFCSURFACESTYLE)) { const s=api.GetLine(m,id), r=api.GetLine(m,s.Styles[0].value), c=r.SurfaceColour&&api.GetLine(m,r.SurfaceColour.value); if (c) { const k=[c.Red,c.Green,c.Blue].map(x=>(+val(x)).toFixed(2)).join(); byColor.set(k,[...(byColor.get(k)||[]),val(s.Name)]); } }
for (const id of api.GetLineIDsWithType(m, W.IFCSTYLEDITEM)) { const s=api.GetLine(m,id); if (!s.Item||!s.Styles?.[0]) continue; let st=api.GetLine(m,s.Styles[0].value); if (st.Styles&&!st.Name&&st.Side===undefined) st=api.GetLine(m,st.Styles[0].value); if (st.Name) styleOf.set(s.Item.value, val(st.Name)); }
let direct=0, guessed=0, unnamed=0;
const groups = {}; // file -> node -> material key -> {pos:[],idx:[],n}
const maps = {}; for (const f in WALK) maps[f] = { solid:new Uint8Array(GRID.w*GRID.h), slab:new Uint8Array(GRID.w*GRID.h), opaque:new Uint8Array(GRID.w*GRID.h), clear:new Uint8Array(GRID.w*GRID.h) };
const cache = new Map();
function prepared(p, ratio) {
  const key = p.geometryExpressID; if (cache.has(key)) return cache.get(key);
  const g = api.GetGeometry(m, key); const v = api.GetVertexArray(g.GetVertexData(), g.GetVertexDataSize()); const ix = api.GetIndexArray(g.GetIndexData(), g.GetIndexDataSize());
  const seen = new Map(), pos = [], idx = new Uint32Array(ix.length);
  for (let i=0;i<ix.length;i++) { const j=ix[i]*6; const k=Math.round(v[j]*1e4)+'_'+Math.round(v[j+1]*1e4)+'_'+Math.round(v[j+2]*1e4); let q=seen.get(k); if (q===undefined) { q=pos.length/3; seen.set(k,q); pos.push(v[j],v[j+1],v[j+2]); } idx[i]=q; }
  g.delete(); let r = { pos:new Float32Array(pos), idx };
  if (ratio < 1 && idx.length > 36) { const target = Math.max(12, Math.floor(idx.length/3*ratio))*3;
    let [o] = MeshoptSimplifier.simplify(idx, r.pos, 3, target, 0.08, ['Prune']);
    if (o.length > target*2.5) [o] = MeshoptSimplifier.simplifySloppy(idx, r.pos, 3, null, target, 0.2);
    if (o.length) r.idx = o; }
  cache.set(key, r); return r;
}
function mark(f, q, idx, y0, type, clear) { const M = maps[f], put=(a,x,z)=>{ const i=Math.floor((x-GRID.x0)/GRID.res), j=Math.floor((z-GRID.z0)/GRID.res); if (i>=0&&j>=0&&i<GRID.w&&j<GRID.h) a[j*GRID.w+i]=1; };
  if (type==='IfcSlab') { for (let t=0;t<idx.length;t+=3) { const A=idx[t]*3,B=idx[t+1]*3,C=idx[t+2]*3; const ys=[q[A+1],q[B+1],q[C+1]]; if (Math.max(...ys)-Math.min(...ys)>0.05||Math.abs(ys[0]-y0)>0.35) continue;
      const ax=q[A],az=q[A+2],bx=q[B],bz=q[B+2],cx=q[C],cz=q[C+2],d=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz); if (Math.abs(d)<1e-9) continue;
      for (let z=Math.min(az,bz,cz);z<=Math.max(az,bz,cz)+.05;z+=.05) for (let x=Math.min(ax,bx,cx);x<=Math.max(ax,bx,cx)+.05;x+=.05) { const u=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/d,w=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/d; if (u>=-.001&&w>=-.001&&u+w<=1.001) put(M.slab,x,z); } } return; }
  const door=/Door/.test(type), tall=door||SHELL.test(type); for (const y of door?[y0+1.4]:[y0+.3,y0+.8,y0+1.4]) for (let t=0;t<idx.length;t+=3) { const P=[]; for (let e=0;e<3;e++) { const a=idx[t+e]*3,b=idx[t+(e+1)%3]*3; if ((q[a+1]<y)!==(q[b+1]<y)) { const r=(y-q[a+1])/(q[b+1]-q[a+1]); P.push(q[a]+(q[b]-q[a])*r, q[a+2]+(q[b+2]-q[a+2])*r); } }
    if (P.length===4) { const s=Math.max(1,Math.ceil(Math.hypot(P[2]-P[0],P[3]-P[1])/.05)); for (let i=0;i<=s;i++) { const X=P[0]+(P[2]-P[0])*i/s,Z=P[1]+(P[3]-P[1])*i/s; if (!door) put(M.solid,X,Z); if (tall&&y>y0+1&&type!=='IfcRailing') put(clear||/Member/.test(type)?M.clear:M.opaque,X,Z); } } }
}
// Doors: split the moving panels from the frame, so the site can open them. Works in the tower's own axes: u along one facade, v along the other.
const CA=.98769, SA=.15643, doors = {}, tables = {}, U = (x,z) => [CA*x-SA*z, SA*x+CA*z], X = (u,v) => [CA*u+SA*v, -SA*u+CA*v]; // plan rotation
function doorParts(parts, n) { const B = parts.map(q => { const lo=[1e9,1e9,1e9], hi=[-1e9,-1e9,-1e9]; for (let k=0;k<q.length;k+=3) { const [u,v]=U(q[k],q[k+2]); [u,q[k+1],v].forEach((w,a)=>{ lo[a]=Math.min(lo[a],w); hi[a]=Math.max(hi[a],w); }); } return { lo, hi }; });
  const all=[0,1,2].map(a=>[Math.min(...B.map(b=>b.lo[a])),Math.max(...B.map(b=>b.hi[a]))]), A=all[0][1]-all[0][0]>all[2][1]-all[2][0]?0:2, N=2-A, w=b=>b.hi[A]-b.lo[A], t=b=>b.hi[N]-b.lo[N], tall=b=>b.hi[1]-b.lo[1]>1.8; return { B, A, N, all, w, t, tall }; }
function splitDoor(name, parts, n) { const D=doorParts(parts,n), {B,A,N,all,w,t,tall}=D, of=parts.map(()=>-1), y0=all[1][0], out=doors[n]??=[]; let leaves=[], slide=/Sliding/.test(name);
  B.forEach((b,i)=>{ if (!tall(b)) return; const full=w(b)>.8*(all[A][1]-all[A][0]); if (slide) { if (w(b)>.5&&w(b)<.8&&t(b)<.06) leaves.push(i); } else if (/Storefront/.test(name)) { if (w(b)>.6&&!full) leaves.push(i); } else if (t(b)<.075&&w(b)>.15&&b.hi[1]-y0<2.13) leaves.push(i); });
  if (slide) { const h=B.findIndex(b=>b.hi[1]-b.lo[1]<1.1&&b.hi[1]-b.lo[1]>.4&&w(b)<.3); leaves=leaves.filter(i=>h<0||(B[h].lo[A]>=B[i].lo[A]-.05&&B[h].hi[A]<=B[i].hi[A]+.05)).slice(0,1); }
  leaves=leaves.filter(i=>!leaves.some(k=>k!==i&&w(B[k])>w(B[i])+.02&&B[k].lo[A]<=B[i].lo[A]+.01&&B[k].hi[A]>=B[i].hi[A]-.01)); // glass belongs to its frame
  if (!leaves.length) return of; const mid=(all[A][0]+all[A][1])/2, made=leaves.map(i=>{ const b=B[i], id=out.length; of[i]=id; let hi=(b.lo[A]+b.hi[A])/2>mid; // hinge on the outer side
      if (leaves.length===1) { const h=B.findIndex((q,k)=>k!==i&&!tall(q)&&q.hi[1]-q.lo[1]<.5&&q.lo[1]-y0>.7); hi=h>=0?(B[h].lo[A]+B[h].hi[A])/2<(b.lo[A]+b.hi[A])/2:false; }
      const e=hi?b.hi[A]:b.lo[A], c=(b.lo[N]+b.hi[N])/2, uv=A===0?[e,c]:[c,e], ax=A===0?[hi?-1:1,0]:[0,hi?-1:1]; out.push({ p:X(...uv).map(v=>+v.toFixed(3)), a:X(...ax).map(v=>+v.toFixed(4)), w:+w(b).toFixed(2), slide:slide?+(w(b)*.92).toFixed(2):0 }); return [i,id]; });
  B.forEach((b,i)=>{ if (of[i]>=0||tall(b)&&!(/Storefront/.test(name)&&w(b)<.8)) return; if (!slide&&b.hi[1]-b.lo[1]>.6&&!tall(b)) return; if (slide&&w(b)>.3) return; const c=(b.lo[A]+b.hi[A])/2; let best=null; for (const [k,id] of made) { const q=B[k]; if (c>q.lo[A]-.04&&c<q.hi[A]+.04) best=id; } if (best!==null) of[i]=best; }); return of; }
const cat = (type, name, a) => { const t=type.slice(3).toLowerCase(); if (a<.5) return SHELL.test(type)?'glass':'glassin'; if (/Olive/.test(name)) return 'plant'; if (/AUTO/.test(name)) return 'car'; if (/Elevator|Lift/.test(name)) return 'lift'; if (/Escalator/.test(name)) return 'escalator'; return t==='buildingelementproxy'?'misc':t; };

// The outside comes from the architect's Rhino model (scripts/facade.py), which replaces Revit's outer curtain walls and terrace railings
const FAC = JSON.parse(fs.readFileSync('data/facade.json')), facOff = new Set(FAC.off), facRail = new Set(FAC.railings), colAt = [], doorAt = {}; let replaced = 0;
api.StreamAllMeshes(m, mesh => {
  const lv = levelOf(mesh.expressID); if (!lv || lv.n < 1) return;
  const type = api.GetNameFromTypeCode(api.GetLineType(m, mesh.expressID)); const shell = SHELL.test(type);
  if (!shell && lv.n > 20) return; if (!shell && !/Door|Furniture|Proxy|FlowTerminal/.test(type)) return;
  const name = String(val(api.GetLine(m, mesh.expressID).Name)), id = +name.split(':').pop(); if (facOff.has(id) || type === 'IfcRailing' && !facRail.has(id)) { replaced++; return; } const file = shell ? 'tower' : 'floor-'+lv.n;
  let total = 0; for (let i=0;i<mesh.geometries.size();i++) { const id=mesh.geometries.get(i).geometryExpressID; const g=api.GetGeometry(m,id); total+=g.GetIndexDataSize()/3; g.delete(); }
  const ratio = shell||/Door/.test(type) ? 1 : Math.min(1, cap(name)/total);
  const placed = p => { const g=prepared(p,ratio), M=p.flatTransformation, q=new Float32Array(g.pos.length); for (let k=0;k<q.length;k+=3) for (let a=0;a<3;a++) q[k+a]=M[a]*g.pos[k]+M[4+a]*g.pos[k+1]+M[8+a]*g.pos[k+2]+M[12+a]-ORIGIN[a]; return q; }; const Q=[]; for (let i=0;i<mesh.geometries.size();i++) Q.push(placed(mesh.geometries.get(i)));
  const leaf = /Door/.test(type) && lv.n in WALK ? splitDoor(name, Q, lv.n) : null; if (/dining table|COMEDOR/.test(name)) { const l=[1e9,1e9], h=[-1e9,-1e9]; for (const q of Q) for (let k=0;k<q.length;k+=3) { l[0]=Math.min(l[0],q[k]); h[0]=Math.max(h[0],q[k]); l[1]=Math.min(l[1],q[k+2]); h[1]=Math.max(h[1],q[k+2]); } (tables[lv.n]??=[]).push([(l[0]+h[0])/2,(l[1]+h[1])/2]); }
  if (/Door/.test(type) || FAC.columns[id]) { const l=[1e9,1e9,1e9], h=[-1e9,-1e9,-1e9], w=[1e9,1e9,-1e9,-1e9]; for (const q of Q) for (let k=0;k<q.length;k+=3) { const [u,v]=U(q[k],q[k+2]); [u,q[k+1],v].forEach((c,a)=>{ l[a]=Math.min(l[a],c); h[a]=Math.max(h[a],c); }); w[0]=Math.min(w[0],q[k]); w[1]=Math.min(w[1],q[k+2]); w[2]=Math.max(w[2],q[k]); w[3]=Math.max(w[3],q[k+2]); }
    if (/Door/.test(type)) (doorAt[lv.n]??=[]).push([l,h]); else colAt.push([...FAC.columns[id], (w[0]+w[2])/2, (w[1]+w[3])/2]); }
  for (let i=0;i<mesh.geometries.size();i++) { const p=mesh.geometries.get(i), g=prepared(p,ratio), q=Q[i];
    if (lv.n in WALK) mark(lv.n, q, g.idx, lv.y, type, p.color.w<.5);
    const c=p.color; let sn=styleOf.get(p.geometryExpressID); if (sn) direct++; else { sn=byColor.get([c.x,c.y,c.z].map(v=>v.toFixed(2)).join())?.[0]; sn?guessed++:unnamed++; }
    const k0=cat(type,name,c.w), F=finishOf(sn??''), rgb=F[2]??[c.x,c.y,c.z], key=[k0+':'+(k0==='car'?'car':c.w<.5?'glass':F[1]==='glass'?'paint':F[1]),...rgb.map(v=>v.toFixed(2)),c.w.toFixed(2)].join('|');
    const G=((groups[file]??={})[leaf?.[i]>=0?'D'+leaf[i]:lv.n]??={})[key]??={pos:[],idx:[],n:0}; const used=new Map();
    for (const j of g.idx) { let k=used.get(j); if (k===undefined) { k=G.n++; used.set(j,k); G.pos.push(q[j*3],q[j*3+1],q[j*3+2]); } G.idx.push(k); } }
});

// Line the Rhino model up with the Revit one on the ground-floor columns both contain: best turn and shift
{ const n=colAt.length, a=[0,1,2,3].map(k=>colAt.reduce((s,c)=>s+(k===1?-c[k]:c[k]),0)/n); let C=0, S=0; for (const c of colAt) { const x=c[0]-a[0], z=-c[1]-a[1], X=c[2]-a[2], Z=c[3]-a[3]; C+=x*X+z*Z; S+=x*Z-z*X; } const t=Math.atan2(S,C), ct=Math.cos(t), st=Math.sin(t);
  const at=(x,y)=>{ const p=x-a[0], q=-y-a[1]; return [a[2]+p*ct-q*st, a[3]+p*st+q*ct]; }; let miss=0; for (const c of colAt) { const p=at(c[0],c[1]); miss=Math.max(miss,Math.hypot(p[0]-c[2],p[1]-c[3])); } if (n<20||miss>.05) throw new Error('Rhino and Revit do not line up: '+miss);
  // finish on the site, colour from the Rhino layer
  const PART={ 'Blue glass':['glass:blue',80,119,137,.4], 'Sky glass':['glass:sky',103,146,162,.4], 'Shadow spandrels':['spandrel:paint',41,68,82,1], 'Graphite mullions':['mullion:metal',35,51,60,1], 'Bronze fins':['fin:paint',255,251,251,1], 'Champagne edges':['edge:paint',230,230,230,1], 'Glass rails':['rail:glass',148,184,187,.35] };
  const bin=fs.readFileSync('data/facade.bin'), box=(l,h)=>{ const P=[]; for (let k=0;k<8;k++) P.push(k&1?h[0]:l[0],k&2?h[1]:l[1],k&4?h[2]:l[2]); return [P,[0,2,3,0,3,1,4,5,7,4,7,6,0,1,5,0,5,4,2,6,7,2,7,3,0,4,6,0,6,2,1,3,7,1,7,5]]; }; let tris=0, holes=0;
  for (const f of FAC.meshes) { const K=PART[f.part]; if (!K) throw new Error('no finish for '+f.part); const P=new Float32Array(bin.buffer.slice(bin.byteOffset+f.at,bin.byteOffset+f.at+f.v*12)), I=new Uint32Array(bin.buffer.slice(bin.byteOffset+f.at+f.v*12,bin.byteOffset+f.at+f.v*12+f.i*4)); let pos=[], idx=[...I];
    for (let k=0;k<P.length;k+=3) { const [x,z]=at(P[k],P[k+1]), [u,v]=U(x,z); pos.push(u,P[k+2],v); }
    if (/glass|rails/i.test(f.part)) { // panes are plain boxes: cut an opening where the building has a door in the same place
      const root=[...Array(f.v).keys()], find=i=>{ while(root[i]!==i) i=root[i]; return i; }, seen=new Map(); for (let i=0;i<f.v;i++) { const k=[0,1,2].map(a=>Math.round(pos[i*3+a]*500)).join(); if (seen.has(k)) root[find(i)]=find(seen.get(k)); else seen.set(k,i); } for (let t=0;t<idx.length;t+=3) { root[find(idx[t])]=find(idx[t+1]); root[find(idx[t+1])]=find(idx[t+2]); }
      const panes=new Map(); for (let i=0;i<f.v;i++) { const r=find(i), b=panes.get(r)??[[1e9,1e9,1e9],[-1e9,-1e9,-1e9]]; for (let a=0;a<3;a++) { b[0][a]=Math.min(b[0][a],pos[i*3+a]); b[1][a]=Math.max(b[1][a],pos[i*3+a]); } panes.set(r,b); }
      let list=[...panes.values()]; for (const [dl,dh] of doorAt[f.level]??[]) { const A=dh[0]-dl[0]>dh[2]-dl[2]?0:2, N=2-A, next=[]; for (const [l,h] of list) { const along=Math.min(h[A],dh[A])-Math.max(l[A],dl[A]); if (h[A]-l[A]<.2||along<.05||Math.max(l[N]-dh[N],dl[N]-h[N])>.12||l[1]>dl[1]+1) { next.push([l,h]); continue; } holes++;
          const part=(a0,a1,y0,y1)=>{ if (a1-a0<.03||y1-y0<.03) return; const L=[...l], H=[...h]; L[A]=a0; H[A]=a1; L[1]=y0; H[1]=y1; next.push([L,H]); }; const e0=Math.max(l[A],dl[A]), e1=Math.min(h[A],dh[A]); part(l[A],e0,l[1],h[1]); part(e1,h[A],l[1],h[1]); part(e0,e1,dh[1],h[1]); } list=next; }
      pos=[]; idx=[]; for (const [l,h] of list) { const [p,i]=box(l,h), o=pos.length/3; pos.push(...p); idx.push(...i.map(k=>k+o)); } }
    for (let k=0;k<pos.length;k+=3) { const [x,z]=X(pos[k],pos[k+2]); pos[k]=x; pos[k+2]=z; } if (WALK[f.level]) mark(f.level,pos,idx,list0(f.level),'IfcPlate',K[4]<1);
    const key=[K[0],...K.slice(1,4).map(v=>(v/255).toFixed(3)),K[4]].join('|'), G=(groups.tower[f.level]??={})[key]??={pos:[],idx:[],n:0}; for (const v of pos) G.pos.push(v); for (const i of idx) G.idx.push(i+G.n); G.n+=pos.length/3; tris+=idx.length/3; }
  console.log('facade from Rhino:',tris,'tris, turn',(t*180/Math.PI).toFixed(2)+'°, columns within',(miss*1000).toFixed(0)+' mm, openings cut for doors',holes,'; Revit parts replaced',replaced); }

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
for (const [file, nodes] of Object.entries(groups)) { const doc=new Document(), buf=doc.createBuffer(), scene=doc.createScene(), mats={}; let tris=0;
  for (const [lv, gs] of Object.entries(nodes)) { const node=doc.createNode(lv[0]==='D'?lv:'L'+lv); scene.addChild(node);
    for (const [key,G] of Object.entries(gs)) { if (!G.idx.length) continue; const [k,r,g,b,a]=key.split('|'); const lin=x=>x<=.04045?x/12.92:((+x+.055)/1.055)**2.4;
      const mat=mats[key]??=doc.createMaterial(k).setBaseColorFactor([lin(+r),lin(+g),lin(+b),+a]).setAlphaMode(+a<.95?'BLEND':'OPAQUE').setDoubleSided(true).setMetallicFactor(0).setRoughnessFactor(.8);
      const prim=doc.createPrimitive().setMaterial(mat).setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(G.idx)).setBuffer(buf)).setAttribute('POSITION',doc.createAccessor().setType('VEC3').setArray(new Float32Array(G.pos)).setBuffer(buf));
      node.addChild(doc.createNode(k).setMesh(doc.createMesh(k).addPrimitive(prim))); tris+=G.idx.length/3; } }
  await doc.transform(meshopt({ encoder:MeshoptEncoder, level:'medium', quantizePosition:16 }));
  await io.write(`${OUT}/${file}.glb`, doc); console.log(file, Math.round(tris)+' tris', (fs.statSync(`${OUT}/${file}.glb`).size/1048576).toFixed(2)+' MB'); }

console.log('materials: by Revit name',direct,'by colour',guessed,'without a name',unnamed);
// Soft light per floor on a 0.2 m grid: byte 0 = contact shadow, byte 1 = daylight reaching that spot through the glass
const extra={}; const LW=GRID.w/2, LH=GRID.h/2; for (const f in WALK) { const M=maps[f], n=LW*LH, op=new Uint8Array(n), cl=new Uint8Array(n), so=new Float32Array(n);
  for (let j=0;j<LH;j++) for (let i=0;i<LW;i++) for (const o of [0,1,GRID.w,GRID.w+1]) { const s=j*2*GRID.w+i*2+o,d=j*LW+i; op[d]|=M.opaque[s]; cl[d]|=M.clear[s]; so[d]+=M.solid[s]/4; }
  const out=new Uint8Array(n), st=[0]; out[0]=1; while (st.length) { const o=st.pop(), x=o%LW; for (const d of [1,-1,LW,-LW]) { const q=o+d; if (q<0||q>=n||(d===1&&x===LW-1)||(d===-1&&x===0)||out[q]||op[q]||cl[q]) continue; out[q]=1; st.push(q); } }
  const day=new Float32Array(n), R=56; for (let j=0;j<LH;j++) for (let i=0;i<LW;i++) { const o=j*LW+i; if (out[o]) { day[o]=1; continue; } if (op[o]) { day[o]=-1; continue; } let sum=0; for (let r=0;r<R;r++) { const a=(r+.5)/R*6.2832, dx=Math.cos(a), dz=Math.sin(a); let t=1, was=false; for (let d=1;d<160;d++) { const x=Math.round(i+dx*d), z=Math.round(j+dz*d); if (x<0||z<0||x>=LW||z>=LH) break; const q=z*LW+x; if (op[q]) break; if (cl[q]&&!was) t*=.88; was=!!cl[q]; if (out[q]) { sum+=t/(1+(d*.2/5)**2); break; } } } day[o]=Math.min(1,sum/R*2.4); }
  for (let pass=0;pass<4;pass++) { const c=day.slice(); for (let j=1;j<LH-1;j++) for (let i=1;i<LW-1;i++) { const o=j*LW+i; let s=0,k=0; for (const d of [0,1,-1,LW,-LW]) if (c[o+d]>=0&&(out[o+d]===out[o]||c[o]<0)) { s+=c[o+d]; k++; } if (k) day[o]=s/k; } }
  const lamps=(f==='5'||f==='17'?tables[f]??[]:[]).filter(([x,z])=>!out[Math.floor((z-GRID.z0)/.2)*LW+Math.floor((x-GRID.x0)/.2)]), room=[1e9,-1e9,1e9,-1e9], bin=new Uint8Array(n*4); let mean=0,k=0; for (let j=0;j<LH;j++) for (let i=0;i<LW;i++) { const o=j*LW+i; let s=0,w=0; for (let b=-3;b<=3;b++) for (let a=-3;a<=3;a++) { const x=i+a,z=j+b; if (x<0||z<0||x>=LW||z>=LH) continue; const g=Math.exp(-(a*a+b*b)/5); s+=g*Math.min(1,so[z*LW+x]*2); w+=g; } bin[o*4]=Math.round(255*(1-Math.min(.62,s/w*1.15))); bin[o*4+1]=Math.round(255*Math.max(0,day[o])); // bytes 2 and 3: glow under the table lamps, and indoors
    const x=GRID.x0+(i+.5)*.2, z=GRID.z0+(j+.5)*.2; let gl=0; for (const [a,b] of lamps) { const d=(a-x)**2+(b-z)**2; if (d<9) gl+=Math.exp(-d/.9); } bin[o*4+2]=Math.round(255*Math.min(1,gl)); bin[o*4+3]=out[o]?0:255; if (!out[o]&&!op[o]&&!cl[o]) { const [u,v]=U(x,z); room[0]=Math.min(room[0],u); room[1]=Math.max(room[1],u); room[2]=Math.min(room[2],v); room[3]=Math.max(room[3],v); } if (!out[o]&&!op[o]) { mean+=day[o]; k++; } }
  fs.writeFileSync(OUT+'/light-'+f+'.bin',bin); extra[f]={ lamps:lamps.map(l=>l.map(v=>+v.toFixed(2))), room:room.map(v=>+v.toFixed(1)), doors:doors[f]??[] }; console.log('floor',f,'table lamps',lamps.length,'door panels',extra[f].doors.length,'room',room.map(v=>v.toFixed(1)).join()); console.log('light',f,'indoor m2',(k*.04).toFixed(0),'mean daylight',(mean/k).toFixed(2)); }
const meta = { grid:GRID, levels:[...level.values()].filter(l=>l.n>0).map(l=>({n:l.n,y:+l.y.toFixed(2)})), walk:{}, rooms:extra, more:Object.keys(groups).map(k=>+k.split('-')[1]).filter(n=>n&&!(n in WALK)) }; // more = floors seen only from above
const R=3; for (const f in WALK) { const M=maps[f], N=GRID.w*GRID.h, blocked=new Uint8Array(N);
  for (let j=0;j<GRID.h;j++) for (let i=0;i<GRID.w;i++) { const o=j*GRID.w+i; if (+f>1&&!M.slab[o]) blocked[o]=1; if (M.solid[o]) for (let a=-R;a<=R;a++) for (let b=-R;b<=R;b++) if (a*a+b*b<=R*R+1) { const x=i+a,z=j+b; if (x>=0&&z>=0&&x<GRID.w&&z<GRID.h) blocked[z*GRID.w+x]=1; } }
  let si=Math.floor((WALK[f][0]-ORIGIN[0]-GRID.x0)/GRID.res), sj=Math.floor((WALK[f][1]-ORIGIN[2]-GRID.z0)/GRID.res), best=1e9, s=[si,sj];
  for (let j=0;j<GRID.h;j++) for (let i=0;i<GRID.w;i++) if (!blocked[j*GRID.w+i]) { const d=(i-si)**2+(j-sj)**2; if (d<best) { best=d; s=[i,j]; } }
  const seen=new Uint8Array(N), st=[s[1]*GRID.w+s[0]]; seen[st[0]]=1; let c=0; while (st.length) { const o=st.pop(); c++; for (const d of [1,-1,GRID.w,-GRID.w]) { const q=o+d; if (q>=0&&q<N&&!blocked[q]&&!seen[q]) { seen[q]=1; st.push(q); } } }
  const bin=new Uint8Array(N); for (let i=0;i<N;i++) bin[i]=(M.solid[i]?1:0)|(M.slab[i]?2:0)|(seen[i]?4:0); fs.writeFileSync(`${OUT}/floor-${f}.bin`, bin);
  meta.walk[f]={ x:+(GRID.x0+(s[0]+.5)*GRID.res).toFixed(2), z:+(GRID.z0+(s[1]+.5)*GRID.res).toFixed(2), yaw:WALK[f][2] };
  console.log('walk',f,'spawn moved',(Math.sqrt(best)*.1).toFixed(1)+'m','slab m2',(M.slab.reduce((a,b)=>a+b)*.01).toFixed(0),'reachable m2',(c*.01).toFixed(0)); }
fs.writeFileSync(`${OUT}/meta.json`, JSON.stringify(meta));
