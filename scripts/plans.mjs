// Draws a cut plan PNG for chosen floors and lists what stands on each one.
import * as W from 'web-ifc'; import fs from 'node:fs'; import sharp from 'sharp';
const [,, file, out] = process.argv; const want=[1,2,5,6,8,17];
const EL={1:0,2:5.5,3:9.7,4:13.9,5:18.1,6:22.3,7:25.9,8:29.5,17:61.9};
const api=new W.IfcAPI(); await api.Init(); const m=api.OpenModel(new Uint8Array(fs.readFileSync(file)),{COORDINATE_TO_ORIGIN:false});
const X0=-122,Z0=-10,S=20,WD=56*S,HT=90*S; const img={}; for(const f of want) img[f]=Buffer.alloc(WD*HT*3,255);
const COL={IfcWall:[0,0,0],IfcColumn:[200,0,0],IfcPlate:[0,160,255],IfcMember:[0,90,200],IfcDoor:[0,170,0],IfcFurniture:[200,120,0],IfcBuildingElementProxy:[170,0,200],IfcFlowTerminal:[0,150,150],IfcRailing:[255,0,150],IfcSystemFurnitureElement:[255,200,0]};
const stats={}; for(const f of want) stats[f]={};
const line=(b,x0,z0,x1,z1,c)=>{const n=Math.max(1,Math.ceil(Math.hypot(x1-x0,z1-z0)*S)); for(let i=0;i<=n;i++){const px=Math.floor((x0+(x1-x0)*i/n-X0)*S),pz=Math.floor((z0+(z1-z0)*i/n-Z0)*S); if(px>=0&&pz>=0&&px<WD&&pz<HT){const o=(pz*WD+px)*3;b[o]=c[0];b[o+1]=c[1];b[o+2]=c[2];}}};
api.StreamAllMeshes(m,mesh=>{const type=api.GetNameFromTypeCode(api.GetLineType(m,mesh.expressID)); let lo=1e9,hi=-1e9,t=0; const parts=[];
 for(let i=0;i<mesh.geometries.size();i++){const p=mesh.geometries.get(i),g=api.GetGeometry(m,p.geometryExpressID);const v=api.GetVertexArray(g.GetVertexData(),g.GetVertexDataSize()),ix=api.GetIndexArray(g.GetIndexData(),g.GetIndexDataSize()).slice();const M=p.flatTransformation,q=new Float32Array(v.length/2);
  for(let j=0,k=0;j<v.length;j+=6,k+=3)for(let a=0;a<3;a++)q[k+a]=M[a]*v[j]+M[4+a]*v[j+1]+M[8+a]*v[j+2]+M[12+a];
  for(let k=1;k<q.length;k+=3){lo=Math.min(lo,q[k]);hi=Math.max(hi,q[k]);} t+=ix.length/3; parts.push([q,ix]); g.delete();}
 for(const f of want){const h=EL[f]; if(hi<h+.05||lo>h+3.2)continue; const nm=String(api.GetLine(m,mesh.expressID).Name?.value).replace(/:\d+$/,''); if(!/Plate|Member|Wall$|Column|Slab/.test(type)){const s=(stats[f][type+' | '+nm]??=[0,0,9,-9]);s[0]++;s[1]+=t;s[2]=Math.min(s[2],lo-h);s[3]=Math.max(s[3],hi-h);}
  const c=COL[type]; if(!c)continue; const y=h+1.0; for(const y of [h+.4,h+1.1]) if(lo<=y&&hi>=y) for(const [q,ix] of parts) for(let i=0;i<ix.length;i+=3){const P=[];for(let e=0;e<3;e++){const a=ix[i+e]*3,b=ix[i+(e+1)%3]*3,ya=q[a+1],yb=q[b+1];if((ya<y)!==(yb<y)){const r=(y-ya)/(yb-ya);P.push(q[a]+(q[b]-q[a])*r,q[a+2]+(q[b+2]-q[a+2])*r);}} if(P.length===4)line(img[f],P[0],P[1],P[2],P[3],c);}}
});
for(const f of want){await sharp(img[f],{raw:{width:WD,height:HT,channels:3}}).png().toFile(`${out}/plan-${f}.png`); console.log('\nFLOOR',f); for(const [k,s] of Object.entries(stats[f]).sort((a,b)=>b[1][1]-a[1][1]).slice(0,22))console.log(s[0],Math.round(s[1]),s[2].toFixed(1)+'..'+s[3].toFixed(1),k);}
