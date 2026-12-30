// IFC -> public/models/parts.json: what the visitor can ask about, as plain counts and boxes. Usage: node scripts/parts.mjs <model.ifc>
// A part is [floor, kind, group, u, y, v, half u, half height, half v] in centimetres, in the tower's own axes. No Revit names or ids.
import * as W from 'web-ifc'; import fs from 'node:fs';
const ORIGIN = [-98.1, 0, 29.6], CA = .98769, SA = .15643; // same as convert.mjs
// Family name in Revit -> kind, group, material. First match wins; anything else is not offered to visitors.
const DOOR = [[/Curtain-Wall-Double/, 'glass2', 'glass'], [/Sliding_Glass/, 'slide', 'glass'], [/Single-Flush/, 'single', 'metal'], [/Passage-Uneven/, 'wood2', 'wood'], [/Double-Uneven/, 'double', ''], [/Garage/, 'garage', 'metal']];
const WALL = [[/Basement/, 'concrete500', 'concrete'], [/Concrete - 300/, 'concrete300', 'concrete'], [/Block - 200/, 'block200', 'block'], [/Block - 75/, 'block75', 'block'], [/Brick/, 'brick120', 'brick'], [/glass wall/, 'glasswall', 'glass'], [/Generic/, 'other200', '']];
const THING = [[/Lift_Assembly/, 'lift', 'lift'], [/Escalator/, 'escalator', 'escalator'], [/Dining_Armchair/, 'chair', 'armchair'], [/Chair-Desk/, 'chair', 'deskchair'], [/Chair-Breuer/, 'chair', 'otherchair'], [/Rectangular dining table/, 'table', 'longtable'], [/COMEDOR/, 'table', 'roundtable'], [/Coffee|Couch table/, 'table', 'lowtable'], [/Olive/, 'plant', 'plant'], [/AUTO/, 'car', 'car'], [/Closet_Toilet/, 'toilet', 'toilet'], [/Sink/, 'sink', 'sink'], [/Urinal/, 'urinal', 'urinal']];
const api = new W.IfcAPI(); await api.Init(); const m = api.OpenModel(new Uint8Array(fs.readFileSync(process.argv[2])), { COORDINATE_TO_ORIGIN:false }), val = x => x?.value ?? x;
const ids = t => { const v = api.GetLineIDsWithType(m, t); return Array.from({ length:v.size() }, (_, i) => v.get(i)); }, parent = new Map(), level = new Map();
const list = ids(W.IFCBUILDINGSTOREY).map(id => [id, val(api.GetLine(m, id).Elevation) / 1000]).sort((a, b) => a[1] - b[1]); let n = -list.filter(s => s[1] < -.01).length; for (const [id] of list) { level.set(id, n < 0 ? n : n + 1); n++; }
for (const id of ids(W.IFCRELCONTAINEDINSPATIALSTRUCTURE)) { const r = api.GetLine(m, id); for (const e of r.RelatedElements) parent.set(e.value, r.RelatingStructure.value); }
for (const id of ids(W.IFCRELAGGREGATES)) { const r = api.GetLine(m, id); for (const e of r.RelatedObjects) if (!parent.has(e.value)) parent.set(e.value, r.RelatingObject.value); }
const floorOf = id => { for (let i = 0; i < 9 && id; i++) { if (level.has(id)) return level.get(id); id = parent.get(id); } throw new Error('no floor'); };
const TYPES = [W.IFCDOOR, W.IFCWALL, W.IFCCOLUMN, W.IFCFURNITURE, W.IFCBUILDINGELEMENTPROXY, W.IFCFLOWTERMINAL, W.IFCSYSTEMFURNITUREELEMENT, W.IFCRAILING], kinds = new Map(), parts = [], left = {};
for (const t of TYPES) for (const id of ids(t)) { const name = String(val(api.GetLine(m, id).Name)); let k;
  if (t === W.IFCDOOR || t === W.IFCWALL) { const g = (t === W.IFCDOOR ? DOOR : WALL).find(r => r[0].test(name)); if (!g) throw new Error('new type: ' + name); k = [t === W.IFCDOOR ? 'door' : 'wall', g[1]]; }
  else if (t === W.IFCCOLUMN) k = ['column', 'column']; else if (t === W.IFCRAILING) k = ['railing', 'railing']; else { const g = THING.find(r => r[0].test(name)); if (g) k = [g[1], g[2]]; }
  if (k) kinds.set(id, k); else { const f = name.split(':')[0]; left[f] = (left[f] ?? 0) + 1; } }
api.StreamAllMeshesWithTypes(m, TYPES, mesh => { const k = kinds.get(mesh.expressID); if (!k) return; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < mesh.geometries.size(); i++) { const p = mesh.geometries.get(i), M = p.flatTransformation, g = api.GetGeometry(m, p.geometryExpressID), v = api.GetVertexArray(g.GetVertexData(), g.GetVertexDataSize());
    for (let j = 0; j < v.length; j += 6) { const [x, y, z] = [0, 1, 2].map(a => M[a] * v[j] + M[4 + a] * v[j + 1] + M[8 + a] * v[j + 2] + M[12 + a] - ORIGIN[a]); [CA * x - SA * z, y, SA * x + CA * z].forEach((c, a) => { if (c < lo[a]) lo[a] = c; if (c > hi[a]) hi[a] = c; }); } g.delete(); }
  if (lo[0] > hi[0]) throw new Error('no shape'); parts.push([floorOf(mesh.expressID), ...k, ...lo.map((l, a) => Math.round((l + hi[a]) * 50)), ...lo.map((l, a) => Math.round((hi[a] - l) * 50))]); });
if (parts.length !== kinds.size) throw new Error('parts without a shape: ' + (kinds.size - parts.length));
// The same thing drawn twice in one place is one thing
const kept = [], twice = {}; for (const p of parts) { if (kept.some(q => q[0] === p[0] && q[2] === p[2] && Math.hypot(q[3] - p[3], q[5] - p[5]) < 10 && Math.abs(q[6] - p[6]) < 10 && Math.abs(q[8] - p[8]) < 10 && Math.abs(q[4] - p[4]) < 60)) { const k = p[1] + ' floor ' + p[0]; twice[k] = (twice[k] ?? 0) + 1; } else kept.push(p); }
// Lift doors stand above each other: one stack that reaches every floor is one lift
const stacks = []; for (const p of kept.filter(p => p[1] === 'lift')) { const s = stacks.find(s => Math.hypot(s.u - p[3], s.v - p[5]) < 60); if (s) s.on.add(p[0]); else stacks.push({ u:p[3], v:p[5], on:new Set([p[0]]) }); }
const full = stacks.filter(s => s.on.size >= list.length - 1).length;
// Largest slab of each floor, net of its openings
const area = {}, qty = new Map(); for (const id of ids(W.IFCRELDEFINESBYPROPERTIES)) { const r = api.GetLine(m, id), d = [r.RelatingPropertyDefinition].flat()[0]; if (api.GetLineType(m, d.value) !== W.IFCELEMENTQUANTITY) continue; for (const o of r.RelatedObjects) if (api.GetLineType(m, o.value) === W.IFCSLAB) for (const q of api.GetLine(m, d.value).Quantities) { const l = api.GetLine(m, q.value); if (val(l.Name) === 'NetArea') qty.set(o.value, +val(l.AreaValue)); } }
for (const [id, a] of qty) { const f = floorOf(id); area[f] = Math.max(area[f] ?? 0, Math.round(a)); }
kept.sort((a, b) => a[0] - b[0]); fs.writeFileSync('public/models/parts.json', JSON.stringify({ lifts:full, area, material:Object.fromEntries([...DOOR, ...WALL].map(g => [g[1], g[2]])), parts:kept }));
const c = {}; for (const p of kept) c[p[1]] = (c[p[1]] ?? 0) + 1; console.log(c, '\ndrawn twice', twice, '\nfull-height lifts', full, 'stacks', stacks.length, '\narea', area, '\nnot offered', left, (fs.statSync('public/models/parts.json').size / 1024).toFixed(0) + ' KB');
