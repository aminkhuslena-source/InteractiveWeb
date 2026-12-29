import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { chapters, places, ui } from './content.js';
import { finish, glass, lightMap, shared } from './finish.js';
import { terrain, dress, night } from './context.js';
import { props } from './props.js';
import { createWalk } from './walk.js';
import { pendants, doors } from './rooms.js';

const $ = s => document.querySelector(s), root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const walkable = Object.keys(places).map(Number), TOP = 79;
const fmt = y => (y < .005 ? '±0.000' : '+' + y.toFixed(3));
let lang = 'mn'; try { lang = localStorage.getItem('lang') === 'en' ? 'en' : 'mn'; } catch {}
let mode = 'story', meta, busy = false, current = 1;

// ---------- text ----------
function renderText() {
  root.lang = lang; const L = ui[lang];
  document.querySelectorAll('[data-t]').forEach(e => e.textContent = L[e.dataset.t]);
  document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === lang));
  document.querySelectorAll('.chapter').forEach((s, i) => { const c = chapters[i]; s.querySelector('h1,h2').textContent = c[lang].h; s.querySelector('.text').textContent = c[lang].p; });
  document.querySelectorAll('[data-walk]').forEach(b => { const n = +b.dataset.walk; b.textContent = b.dataset.pick ? `${n}. ${places[n][lang]}` : L.walkHere; });
  document.querySelectorAll('#ruler button').forEach(b => b.setAttribute('aria-label', `${L.floor(b.dataset.n)}: ${places[b.dataset.n][lang]}`));
  $('#place').textContent = `${L.floor(current)}: ${places[current][lang]}`;
}
$('#story').innerHTML = chapters.map((c, i) => `<section class="chapter" id="${c.id}"><div>
  ${c.floor ? `<span class="mark" data-floor="${c.floor}"></span>` : ''}<${i ? 'h2' : 'h1'}></${i ? 'h2' : 'h1'}><p class="text"></p>
  ${i === chapters.length - 1 ? `<div class="picks">${walkable.map(n => `<button class="btn" type="button" data-pick="1" data-walk="${n}"></button>`).join('')}</div>` : c.walk ? `<button class="btn" type="button" data-walk="${c.walk}"></button>` : ''}
</div></section>`).join('');
const sections = [...document.querySelectorAll('.chapter')];
document.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => { lang = b.dataset.lang; try { localStorage.setItem('lang', lang); } catch {} renderText(); });
renderText();
const status = k => $('#status').textContent = k ? ui[lang][k] : '';

// ---------- scene ----------
let renderer; try { renderer = new T.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance' }); } catch { status('noGl'); throw new Error('WebGL unavailable'); }
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = T.NeutralToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(38, 1, 1, 40000);
const C = h => new T.Color(h);
const SKY = [ // sun: x east, z south. Rises in the east, stands in the south, sets in the north-west (Ulaanbaatar summer) // morning, afternoon, dusk, night
  { a:0, top:C('#4f86bf'), hor:C('#d9e0e2'), sun:C('#ffe6c6'), si:3.7, hemi:.75, dir:[86,42,-23] },
  { a:.55, top:C('#3d79bb'), hor:C('#cfdce4'), sun:C('#fff3e0'), si:4, hemi:.8, dir:[17,90,52] },
  { a:.82, top:C('#33456f'), hor:C('#e39a6b'), sun:C('#ffb27a'), si:2.4, hemi:.7, dir:[-90,24,-42] },
  { a:1, top:C('#0a1226'), hor:C('#2b3a5a'), sun:C('#8ea6dc'), si:.5, hemi:.4, dir:[-40,70,-60] } ];
const sky = new T.Mesh(new T.SphereGeometry(1000, 32, 24), new T.ShaderMaterial({ side:T.BackSide, depthWrite:false, uniforms:{ top:{value:C('#fff')}, hor:{value:C('#fff')}, sunC:{value:C('#fff')}, sunD:{value:new T.Vector3(0, 1, 0)}, dark:{value:0} },
  vertexShader:'varying vec3 p; void main(){ p=position; gl_Position=(projectionMatrix*modelViewMatrix*vec4(position,1.)).xyww; }',
  fragmentShader:`uniform vec3 top,hor,sunC,sunD; uniform float dark; varying vec3 p; // drawn behind everything; summer cumulus lit from the sun's side
float hs(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);} float ns(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+1.),f.x),f.y);} float fb(vec2 q){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*ns(q);q=q*2.03+vec2(17.1,9.2);a*=.5;}return s;}
void main(){ vec3 d=normalize(p); float h=max(d.y,0.); vec3 c=mix(hor,top,pow(clamp(h*1.35,0.,1.),.55)); float s=max(dot(d,sunD),0.); c+=sunC*(pow(s,8.)*.12+pow(s,90.)*.25+smoothstep(.9994,.9997,s)*3.)*(1.-dark);
 if(h>.015){ vec2 q=d.xz/(h+.16)*1.25+3.7; float n=fb(q), m=fb(q+normalize(sunD.xz+.001)*.16), k=smoothstep(.5,.68,n)*smoothstep(.015,.13,h); float l=clamp(.72+(n-m)*3.2,.35,1.25); vec3 lc=mix(mix(top*.45+hor*.42,mix(sunC,vec3(1.),.6),l),hor*.55,dark); c=mix(c,lc,k*(.88-.45*dark)); }
 gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}` }));
sky.renderOrder = 10; sky.frustumCulled = false; scene.add(sky); scene.fog = new T.FogExp2('#fff', .00011);
const hemi = new T.HemisphereLight('#fff', '#a59c90', 1), sun = new T.DirectionalLight('#fff', 2);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left:-250, right:250, top:250, bottom:-250, near:1, far:1100 }); sun.shadow.normalBias = .25; sun.shadow.bias = -.0001;
scene.add(hemi, sun, sun.target); sun.target.position.y = 30;
const plaza = new T.Mesh(new T.PlaneGeometry(44, 64).rotateX(-Math.PI / 2).rotateY(.15708), finish(new T.MeshStandardMaterial({ color:'#c9c4ba' }), 'tiles', { cat:'plaza' })); plaza.position.y = -.06; plaza.material.roughness = .8; plaza.receiveShadow = true; scene.add(plaza);
// Reflections and ambient light come from the real surroundings, captured halfway up the tower
function capture() { const hide = Object.values(storeys).map(g => [g, g.visible]); hide.forEach(([g]) => g.visible = false); sky.position.set(0, 40, 0); const p = new T.PMREMGenerator(renderer), old = scene.environment; scene.environment = null; scene.environment = p.fromScene(scene, 0, 1, 40000, { size:512, position:new T.Vector3(0, 40, 0) }).texture; old?.dispose(); p.dispose(); hide.forEach(([g, v]) => g.visible = v); refresh = true; }

const cutPlane = new T.Plane(new T.Vector3(0, -1, 0), TOP); renderer.localClippingEnabled = true; // only the tower is cut, never the city behind it
const swing = {}, storeys = {}, lit = [], floors = {}, interiors = {}, finished = [];
// Furniture is most of the geometry, so only draw it on floors the visitor can actually see into
function furnish(seen) { for (const n in interiors) { const v = seen(+n); if (interiors[n].visible !== v) { interiors[n].visible = v; stale = true; } } }
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
function prepare(group, n, light) { const made = new Map(), l = meta.levels.find(v => v.n === n), up = meta.levels.find(v => v.n === n + 1); group.traverse(o => { if (!o.isMesh) return; const [cat, kind] = o.material.name.split(':'); let m = made.get(o.material);
  if (!m) { m = o.material.clone(); m.side = T.DoubleSide; m.clippingPlanes = [cutPlane]; made.set(o.material, m); if (cat === 'glass' || cat === 'glassin' || kind === 'glass') { glass(m, n, cat === 'glass', kind); if (cat === 'glass') { m.userData.glow = .35 + Math.abs(Math.sin(n * 12.9898) * 43758.5453 % 1) * .65; lit.push(m); } }
    else { if (cat === 'member') m.color.set('#4a5257'); m.transparent = false; m.opacity = 1; finish(m, cat === 'member' ? 'metal' : kind, { cat, n, smooth:/^(furniture|plant|car|misc|escalator|flowterminal|door|lift|column|railing)$/.test(cat), y:l.y, top:(up?.y ?? l.y + 3.6) - .15, light }); if (!/^(fin|edge|mullion|spandrel)$/.test(cat)) finished.push([n, m, cat]); } } // the outer skin takes no indoor light
  if (m.userData.u && !m.flatShading && !o.geometry.attributes.normal) o.geometry.computeVertexNormals(); o.material = m; o.castShadow = !m.transparent && cat !== 'member' && cat !== 'mullion'; o.receiveShadow = !m.transparent; }); }
const load = f => loader.loadAsync(import.meta.env.BASE_URL + 'models/' + f);
const loadBin = f => fetch(import.meta.env.BASE_URL + 'models/' + f).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); });
function loadFloor(n) { return floors[n] ??= Promise.all([load(`floor-${n}.glb`), fetch(`${import.meta.env.BASE_URL}models/floor-${n}.bin`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }), loadBin(`light-${n}.bin`)])
  .then(([g, b, l]) => { const map = lightMap(l, meta.grid); for (const [f, m, cat] of finished) { if (f === n) { m.userData.u.uL.value = map; m.userData.u.uHas.value = 1; } if (f === n + 1 && cat === 'slab') m.userData.u.uL2.value = map; } prepare(g.scene, n, map); storeys[n].add(g.scene); const R = meta.rooms[n], l0 = meta.levels.find(v => v.n === n).y, l1 = meta.levels.find(v => v.n === n + 1).y; swing[n] = doors(g.scene, R.doors); const lm = new Uint8Array(l), G = meta.grid; swing[n].indoors = (x, z) => lm[(Math.floor((z - G.z0) / G.res / 2) * G.w / 2 + Math.floor((x - G.x0) / G.res / 2)) * 4 + 3] > 0; g.scene.add(pendants(R.lamps, l0, l1 - .2, cutPlane)); interiors[n] = g.scene; refresh = true; return new Uint8Array(b); }).catch(e => { delete floors[n]; throw e; }); }

// ---------- story ----------
const cut = f => meta.levels.find(l => l.n === f).y + 2.5;
const V = (...a) => new T.Vector3(...a);
const shots = [ // camera, target, daylight 0..1
  { p:V(54,58,-150), t:V(0,37,0), d:0 }, { p:V(-20,5,-66), t:V(0,8,-18), m:V(-34,42,-128), d:.1 }, { p:V(-44,56,-50), t:V(0,3,0), d:.3 }, { p:V(-52,66,-46), t:V(0,14,0), d:.45 },
  { p:V(-54,80,52), t:V(0,19,0), d:.6 }, { p:V(58,112,44), t:V(0,57,0), d:.82 }, { p:V(-56,46,-148), t:V(0,37,0), d:1 } ];
const smooth = x => { x = T.MathUtils.clamp((x - .2) / .6, 0, 1); return x * x * (3 - 2 * x); };
let stale = true, shadowAt = 0; // shadows cover the whole block, so while scrolling they are redrawn a few times a second, and once more at rest
let prog = 0, refresh = true, lastCut = -1, lastDay = -1, W = 1, H = 1;
function progress() { let p = 0; for (let i = 0; i < sections.length - 1; i++) { const r = sections[i].getBoundingClientRect(); p += T.MathUtils.clamp(-r.top / r.height, 0, 1); } return p; }
function setDay(d) { if (Math.abs(d - lastDay) < .0005) return; lastDay = d; let i = 0; while (i < SKY.length - 2 && d > SKY[i + 1].a) i++; const a = SKY[i], b = SKY[i + 1], k = T.MathUtils.clamp((d - a.a) / (b.a - a.a), 0, 1), u = sky.material.uniforms;
  u.top.value.lerpColors(a.top, b.top, k); u.hor.value.lerpColors(a.hor, b.hor, k); scene.fog.color.copy(u.hor.value); sun.color.lerpColors(a.sun, b.sun, k); sun.intensity = a.si + (b.si - a.si) * k; hemi.intensity = a.hemi + (b.hemi - a.hemi) * k;
  sun.position.set(...a.dir.map((v, j) => (v + (b.dir[j] - v) * k) * 5)).add(sun.target.position); u.sunD.value.set(...a.dir.map((v, j) => v + (b.dir[j] - v) * k)).normalize(); u.sunC.value.copy(sun.color); const dark = T.MathUtils.smoothstep(d, .7, 1); u.dark.value = dark; night.value = dark; scene.environmentIntensity = .8 - .62 * dark;
  for (const m of lit) { m.emissiveIntensity = dark * 1.5 * m.userData.glow; m.opacity = .16 + .4 * dark * m.userData.glow; } root.dataset.tone = d > .7 ? 'night' : 'day'; stale = true; }
function setCut(y) { if (Math.abs(y - lastCut) < .002) return; lastCut = y; cutPlane.constant = y; for (const l of meta.levels) storeys[l.n].visible = l.y - .8 < y; $('#cut').style.bottom = Math.min(100, y / TOP * 100) + '%'; stale = true; }
const openFloor = y => n => (n === 1 && (y > TOP - 6 || y < 12)) || Math.abs(meta.levels.find(l => l.n === n).y + 2.5 - y) < 5;
const look = V();
function story(p) { const i = Math.min(Math.floor(p), shots.length - 2), k = smooth(p - i), a = shots[i], b = shots[i + 1], f = j => chapters[j].floor ? cut(chapters[j].floor) : TOP;
  const small = W < 700; cam.position.lerpVectors(small && a.m || a.p, small && b.m || b.p, k); look.lerpVectors(a.t, b.t, k); const narrow = W < 700; if (narrow) { cam.position.sub(look); cam.position.setLength(Math.max(cam.position.length() * 1.45, 155)).add(look); cam.position.y = Math.max(cam.position.y, 50); /* stay above the neighbours' roofs */ } cam.position.y = Math.max(cam.position.y, 2); cam.lookAt(look);
  cam.fov = 38; if (narrow) cam.setViewOffset(W, H, 0, H * .17, W, H); else cam.setViewOffset(W, H, -W * .13, 0, W, H); cam.near = 1; cam.updateProjectionMatrix();
  setCut(f(i) + (f(i + 1) - f(i)) * k); furnish(openFloor(lastCut)); setDay(a.d + (b.d - a.d) * k); const on = Math.round(p); sections.forEach((s, j) => s.classList.toggle('on', j === on && Math.abs(p - j) < .36)); }

// ---------- walk ----------
// Indoors, polished floors and metal mirror the room itself: photograph it once from the middle of the floor
let room; function mirror(n) { for (const [, m] of finished) m.envMap = null; if (!n) return; const l = meta.levels.find(v => v.n === n), up = meta.levels.find(v => v.n === n + 1), s = meta.walk[n], at = new T.Vector3(s.x, l.y + 1.5, s.z), old = room;
  shared.uBox.value.fromArray(meta.rooms[n].room); shared.uBoxY.value.set(l.y, up.y - .25); shared.uCap.value.copy(at); sky.position.copy(at); const p = new T.PMREMGenerator(renderer); room = p.fromScene(scene, 0, .1, 40000, { size:512, position:at }); p.dispose(); old?.dispose(); for (const [, m] of finished) { m.envMap = room.texture; m.envMapIntensity = .85; } }
function inside(n) { shared.uIn.value = n ? 1 : 0; const c = sun.shadow.camera, r = n ? 34 : 250, y = n ? meta.levels.find(l => l.n === n).y : 30; hemi.groundColor.set(n ? '#e6e0d6' : '#a59c90'); if (n) { hemi.intensity = 1.9; scene.environmentIntensity = .7; }
  Object.assign(c, { left:-r, right:r, top:r, bottom:-r }); c.updateProjectionMatrix(); sun.shadow.normalBias = n ? .06 : .25; const off = sun.position.clone().sub(sun.target.position); sun.target.position.y = y; sun.position.copy(sun.target.position).add(off); }
const walk = createWalk({ cam, dom:$('#view'), pad:$('#pad'), map:$('#map'), onMove:() => $('#hint').classList.add('off') });
async function enter(n) { if (busy || !meta) return; busy = true; status('loadingFloor');
  try { const grid = await loadFloor(n); if (mode === 'story') { enter.scroll = scrollY; enter.focus = document.activeElement; }
    mode = 'walk'; current = n; root.dataset.mode = 'walk'; $('#walk').hidden = false; cam.clearViewOffset(); setCut(TOP); setDay(.35); inside(n); furnish(f => f === n || (n < 3 && f < 3)); slim = null; trim(false); swing[n].shut(); mirror(n);
    walk.start({ grid, spec:meta.grid, y:meta.levels.find(l => l.n === n).y, spawn:meta.walk[n], yaw:meta.walk[n].yaw }); document.querySelectorAll('#ruler button').forEach(b => b.setAttribute('aria-current', +b.dataset.n === n)); $('#cut').style.bottom = meta.levels.find(l => l.n === n).y / TOP * 100 + '%'; renderText(); status(); $('#view').focus({ preventScroll:true }); refresh = true;
  } catch (e) { console.error(e); status('fail'); } finally { busy = false; } }
function leave() { if (mode !== 'walk') return; walk.stop(); trim(false); swing[current]?.shut(); mirror(0); mode = 'story'; root.dataset.mode = 'story'; $('#walk').hidden = true; lastCut = lastDay = -1; inside(0); document.querySelectorAll('#ruler button').forEach(b => b.removeAttribute('aria-current')); scrollTo({ top:enter.scroll, behavior:'instant' }); prog = progress(); refresh = true; enter.focus?.focus({ preventScroll:true }); }
document.addEventListener('click', e => { const b = e.target.closest('[data-walk]'); if (b) enter(+b.dataset.walk); });
$('#enter').onclick = () => enter(chapters[Math.round(prog)].walk ?? 1); $('#exit').onclick = leave; addEventListener('keydown', e => { if (e.key === 'Escape') leave(); });

// Indoors nobody can see the tower's far floors: skip them. On a terrace they come back.
let slim = null; function trim(want) { if (want === slim) return; slim = want; for (const l of meta.levels) storeys[l.n].visible = !want || Math.abs(l.n - current) < 3; }
// ---------- loop ----------
function resize() { W = innerWidth; H = innerHeight; renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); refresh = true; }
addEventListener('resize', resize); resize();
let last = performance.now(), slow = 0, ratio = Math.min(devicePixelRatio, 2), drew = false;
// Slower graphics: trade a little sharpness for smooth movement
function pace(ms) { if (!drew || ms > 100 || document.hidden) return; slow = ms > 25 ? slow + 1 : Math.max(0, slow - 1); if (slow > 24 && ratio > .7) { slow = 0; ratio = Math.max(.7, ratio * .85); renderer.setPixelRatio(ratio); refresh = true; } }
function frame(now) { pace(now - last); const dt = Math.min(.05, (now - last) / 1000); last = now; let draw = refresh;
  if (mode === 'walk') { draw = walk.update(dt) || draw; const p = walk.pose(); if (draw) trim(swing[current].indoors(p.x, p.z)); if (swing[current]?.update(dt, p.x, p.z)) draw = true; }
  else { const want = progress(), next = calm || Math.abs(want - prog) < .0005 ? want : prog + (want - prog) * (1 - Math.exp(-dt * 7)); if (next !== prog || refresh) { prog = next; story(prog); draw = true; } }
  if (stale && !refresh && now - shadowAt > 160) draw = true; drew = draw; if (draw) { if (refresh || (stale && now - shadowAt > 160)) { renderer.shadowMap.needsUpdate = true; stale = false; shadowAt = now; } refresh = false; sky.position.copy(cam.position); renderer.render(scene, cam); } }
status('loading');
try { const [g, m] = await Promise.all([load('tower.glb'), fetch(import.meta.env.BASE_URL + 'models/meta.json').then(r => r.json())]); meta = m;
  for (const l of meta.levels) { storeys[l.n] = new T.Group(); scene.add(storeys[l.n]); const node = g.scene.getObjectByName('L' + l.n); if (node) { prepare(node, l.n); storeys[l.n].add(node); } }
  $('#ruler').innerHTML = meta.levels.map(l => walkable.includes(l.n) ? `<button type="button" data-n="${l.n}" style="bottom:${l.y / TOP * 100}%">${l.n}</button>` : `<i style="bottom:${l.y / TOP * 100}%"></i>`).join('') + '<span id="cut"></span>';
  document.querySelectorAll('#ruler button').forEach(b => b.onclick = () => enter(+b.dataset.n)); document.querySelectorAll('[data-floor]').forEach(e => e.textContent = fmt(meta.levels.find(l => l.n === +e.dataset.floor).y));
  renderText(); prog = progress(); story(prog); capture(); status(); renderer.setAnimationLoop(frame);
  Promise.all([loadBin('terrain.bin'), load('context.glb'), loadBin('props.bin')]).then(([t, c, p]) => { scene.add(terrain(t), dress(c.scene), props(p)); capture(); }).catch(console.error);
  for (const n of walkable) await loadFloor(n).catch(console.error); // furnish the floors while the visitor reads
} catch (e) { console.error(e); status('fail'); }
if (import.meta.env.DEV) window.__nc = { jump:p => { scrollTo({ top:sections[Math.round(p)].offsetTop, behavior:'instant' }); prog = p; story(p); renderer.shadowMap.needsUpdate = true; sky.position.copy(cam.position); renderer.render(scene, cam); }, cam, renderer, scene, walk, swing, trim, meta:() => meta, still:(x, z, yaw, pitch = 0) => { const y = meta.levels.find(l => l.n === current).y; for (let i = 0; i < 60; i++) swing[current].update(.05, x, z); cam.position.set(x, y + 1.65, z); cam.rotation.set(pitch, yaw, 0, 'YXZ'); cam.updateMatrixWorld(); sky.position.copy(cam.position); renderer.shadowMap.needsUpdate = true; renderer.render(scene, cam); }, enter, leave, state:() => ({ ratio, mode, prog, current, info:renderer.info.render }) };
