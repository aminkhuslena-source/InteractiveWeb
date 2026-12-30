import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { chapters, places, ui } from './content.js';
import { finish, glass, lightMap, shared, photos } from './finish.js';
import { terrain, dress } from './context.js';
import { groundTextures, night, tide } from './light.js';
import { props } from './props.js';
import { createWalk } from './walk.js';
import { pendants, doors } from './rooms.js';
import { createPlan } from './plan.js';
import { createMarks } from './mark.js';
import { ask } from './ask.js';
import { createFilm } from './film.js';

const $ = s => document.querySelector(s), root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const phone = matchMedia('(pointer: coarse)').matches || innerWidth < 700, thrifty = phone || !!navigator.connection?.saveData;
const walkable = Object.keys(places).map(Number), TOP = 79;
const fmt = y => (y < .005 ? '±0.000' : '+' + y.toFixed(3));
let lang = 'mn'; try { lang = localStorage.getItem('lang') === 'en' ? 'en' : 'mn'; } catch {}
let whole = false, answer = null, asked = '', data = null; // whole = the plan view shows the entire tower
let mode = 'story', meta, busy = false, current = 1, level = 1, from = 'story';

let ride = null, rideKit, dusk = false, shadeAt = null; const sunNow = new T.Vector3(); // the car ride
let platform = null; // the team's tools, only in the platform build
// ---------- text ----------
const press = (q, on) => $(q).setAttribute('aria-pressed', !!on);
// Each view explains its controls once, then gets out of the way
const told = {}; function hint(q) { if (told[q]) return; told[q] = true; $(q).classList.remove('off'); setTimeout(() => $(q).classList.add('off'), 9000); }
// The menu at the bottom always shows which view is open
function tab(m) { root.dataset.mode = m; document.querySelectorAll('#dock button').forEach(b => b.dataset.view === m ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); }
function placeText() { const L = ui[lang], n = mode === 'walk' ? current : level, p = places[n]; $('#place').textContent = mode === 'drive' ? L.ride : whole ? L.whole : L.floor(n) + (p ? ': ' + p[lang] : ''); $('#floor-now').textContent = whole ? '–' : level; $('#plan-walk').hidden = mode !== 'plan' || whole || !p; document.querySelectorAll('.ask-row').forEach(b => b.setAttribute('aria-current', b.dataset.f === (whole ? 'all' : String(level)))); }
function renderText() {
  root.lang = lang; const L = ui[lang];
  document.querySelectorAll('[data-t]').forEach(e => e.textContent = L[e.dataset.t]);
  document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === lang));
  document.querySelectorAll('.chapter').forEach((s, i) => { const c = chapters[i]; s.querySelector('h1,h2').textContent = c[lang].h; s.querySelector('.text').textContent = c[lang].p; });
  document.querySelectorAll('[data-walk]').forEach(b => { const n = +b.dataset.walk; b.textContent = b.dataset.pick ? `${n}. ${places[n][lang]}` : L.walkHere; });
  document.querySelectorAll('#ruler button').forEach(b => b.setAttribute('aria-label', `${L.floor(b.dataset.n)}: ${places[b.dataset.n][lang]}`));
  if (matchMedia('(pointer: coarse)').matches) $('#plan-hint').textContent = L.planTouch; document.querySelectorAll('[data-step]').forEach(b => b.setAttribute('aria-label', +b.dataset.step > 0 ? L.up : L.down)); document.querySelectorAll('#floor-list button').forEach(b => b.setAttribute('aria-label', L.floor(b.dataset.n) + (places[b.dataset.n] ? ': ' + places[b.dataset.n][lang] : '')));
  if (meta) placeText(); rideText();
  $('#ask-q').placeholder = L.askField; $('#ask-q').setAttribute('aria-label', L.askField); $('#ask-close').setAttribute('aria-label', L.close); $('#ask-ex').innerHTML = L.askEx.map(() => '<button type="button"></button>').join(''); [...$('#ask-ex').children].forEach((b, i) => { b.textContent = L.askEx[i]; b.onclick = () => question(L.askEx[i]); }); if (answer && !answer.review) question(asked, true); platform?.text(); $('#dock').setAttribute('aria-label', L.views);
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
renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.75 : 2)); renderer.toneMapping = T.NeutralToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(38, 1, 1, 40000);
const C = h => new T.Color(h), WHITE = C('#fff');
const SKY = [ // sun: x east, z south. Rises in the east, stands in the south, sets in the north-west (Ulaanbaatar summer) // morning, afternoon, dusk, night
  { a:0, top:C('#5585b5'), hor:C('#d3dade'), sun:C('#ffe4c4'), si:4.4, hemi:.55, dir:[86,42,-23] },
  { a:.55, top:C('#4479b0'), hor:C('#cbd6dd'), sun:C('#fff1dd'), si:4.6, hemi:.55, dir:[17,90,52] },
  { a:.82, top:C('#53647f'), hor:C('#d8b08c'), sun:C('#ffc89c'), si:2.9, hemi:.6, dir:[-90,24,-42] },
  { a:1, top:C('#090e18'), hor:C('#2c3240'), sun:C('#a3b3d0'), si:.32, hemi:.22, dir:[-40,70,-60] } ];
const sky = new T.Mesh(new T.SphereGeometry(1000, 32, 24), new T.ShaderMaterial({ side:T.BackSide, depthWrite:false, uniforms:{ top:{value:C('#fff')}, hor:{value:C('#fff')}, sunC:{value:C('#fff')}, sunD:{value:new T.Vector3(0, 1, 0)}, dark:{value:0}, eve:{value:0}, tSky:{value:null} },
  vertexShader:'varying vec3 p; void main(){ p=position; gl_Position=(projectionMatrix*modelViewMatrix*vec4(position,1.)).xyww; }',
  fragmentShader:`uniform vec3 top,hor,sunC,sunD; uniform float dark,eve; uniform sampler2D tSky; varying vec3 p; // drawn behind everything: a real 360 photo by day; towards evening its clouds take the colours of the hour
void main(){ vec3 d=normalize(p); float h=max(d.y,0.); vec3 P=texture2D(tSky,vec2(atan(d.z,d.x)*.1591549+.5,asin(clamp(h,.004,1.))*.3183099+.5)).rgb; P=min(P*P*4.,vec3(1.5)); float l=dot(P,vec3(.3,.6,.1)), k=smoothstep(.42,.8,P.r/max(P.b,.01));
 vec3 g=mix(hor,top,pow(clamp(h*1.35,0.,1.),.55)), e=mix(g,mix(mix(top*.45+hor*.42,mix(sunC,vec3(1.),.6),clamp(l*1.5,.1,1.15)),hor*.55,dark),k*smoothstep(.015,.13,h)*(.88-.45*dark)); // evening and night
 vec3 c=mix(mix(hor,P*1.35,smoothstep(0.,.16,h)),e,eve); float s=max(dot(d,sunD),0.); c+=sunC*(pow(s,8.)*.12+pow(s,90.)*.25+smoothstep(.9994,.9997,s)*3.)*(1.-dark);
 gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}` }));
sky.renderOrder = 10; sky.frustumCulled = false; scene.add(sky); scene.fog = new T.FogExp2('#fff', .00011);
const hemi = new T.HemisphereLight('#fff', '#a59c90', 1), sun = new T.DirectionalLight('#fff', 2);
sun.castShadow = true; sun.shadow.mapSize.setScalar(phone ? 2048 : 4096); Object.assign(sun.shadow.camera, { left:-250, right:250, top:250, bottom:-250, near:1, far:1100 }); sun.shadow.normalBias = .25; sun.shadow.bias = -.0001;
scene.add(hemi, sun, sun.target); sun.target.position.y = 30; sun.shadow.radius = 1.6;
const film = createFilm(renderer, scene, cam, sun, { phone }), paint = () => { tide.value = performance.now() / 1000; sky.position.copy(cam.position); film.render({ inside:mode === 'walk', plain:mode === 'plan', dark:night.value }); };
const city = new T.Group(); scene.add(city); // everything around the tower
const plaza = new T.Mesh(new T.PlaneGeometry(44, 64).rotateX(-Math.PI / 2).rotateY(.15708), finish(new T.MeshStandardMaterial({ color:'#d6d1c7' }), 'paving', { cat:'plaza' })); plaza.position.y = -.06; plaza.material.roughness = .82; plaza.material.color.multiplyScalar(1.3); plaza.receiveShadow = true; city.add(plaza);
{ const m = finish(new T.MeshStandardMaterial({ color:'#b9b5ad' }), 'stone', { cat:'plaza' }), k = new T.Group(); m.roughness = .75; for (const [x, z, w, d] of [[0, 32, 44.36, .18], [0, -32, 44.36, .18], [22.09, 0, .18, 64], [-22.09, 0, .18, 64]]) { const b = new T.Mesh(new T.BoxGeometry(w, .16, d), m); b.position.set(x, -.12, z); b.castShadow = b.receiveShadow = true; k.add(b); } k.rotation.y = .15708; city.add(k); } // granite kerb around the paving
// Reflections and ambient light come from the real surroundings, captured halfway up the tower
let seenDay = 0; function capture() { seenDay = lastDay; const seen = city.visible, back = scene.background; city.visible = sky.visible = true; scene.background = null; const hide = Object.values(storeys).map(g => [g, g.visible]); hide.forEach(([g]) => g.visible = false); sky.position.set(0, 40, 0); const p = new T.PMREMGenerator(renderer), old = scene.environment; scene.environment = null; scene.environment = p.fromScene(scene, 0, 1, 40000, { size:512, position:new T.Vector3(0, 40, 0) }).texture; old?.dispose(); p.dispose(); hide.forEach(([g, v]) => g.visible = v); city.visible = sky.visible = seen; scene.background = back; refresh = true; }

const cutPlane = new T.Plane(new T.Vector3(0, -1, 0), TOP); renderer.localClippingEnabled = true; // only the tower is cut, never the city behind it
const swing = {}, storeys = {}, floors = {}, interiors = {}, finished = [];
// Furniture is most of the geometry, so only draw it on floors the visitor can actually see into
function furnish(seen) { for (const n in interiors) { const v = seen(+n); if (interiors[n].visible !== v) { interiors[n].visible = v; stale = true; } } }
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
function prepare(group, n, light) { const made = new Map(), l = meta.levels.find(v => v.n === n), up = meta.levels.find(v => v.n === n + 1); group.traverse(o => { if (!o.isMesh) return; const [cat, kind] = o.material.name.split(':'); let m = made.get(o.material);
  if (!m) { m = o.material.clone(); m.side = T.DoubleSide; m.clippingPlanes = [cutPlane]; made.set(o.material, m); if (cat === 'glass' || cat === 'glassin' || kind === 'glass') { glass(m, n, cat === 'glass', kind, l.y, up?.y ?? l.y + 3.6); }
    else { if (cat === 'member') m.color.set('#4a5257'); m.transparent = false; m.opacity = 1; finish(m, cat === 'member' ? 'metal' : kind, { cat, n, smooth:/^(furniture|plant|car|misc|escalator|flowterminal|door|lift|column|railing)$/.test(cat), y:l.y, top:(up?.y ?? l.y + 3.6) - .15, light }); if (!/^(fin|edge|mullion|spandrel)$/.test(cat)) finished.push([n, m, cat]); } } // the outer skin takes no indoor light
  if (m.userData.u && !m.flatShading && !o.geometry.attributes.normal) o.geometry.computeVertexNormals(); o.material = m; o.castShadow = !m.transparent && cat !== 'member' && cat !== 'mullion'; o.receiveShadow = !m.transparent; }); }
const load = f => loader.loadAsync(import.meta.env.BASE_URL + 'models/' + f);
const picture = f => new T.TextureLoader().loadAsync(import.meta.env.BASE_URL + 'textures/' + f + '.webp');
const loadBin = f => fetch(import.meta.env.BASE_URL + 'models/' + f).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); });
function loadFloor(n) { return floors[n] ??= Promise.all([load(`floor-${n}.glb`), fetch(`${import.meta.env.BASE_URL}models/floor-${n}.bin`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }), loadBin(`light-${n}.bin`)])
  .then(([g, b, l]) => { const map = lightMap(l, meta.grid); for (const [f, m, cat] of finished) { if (f === n) { m.userData.u.uL.value = map; m.userData.u.uHas.value = 1; } if (f === n + 1 && cat === 'slab') m.userData.u.uL2.value = map; } prepare(g.scene, n, map); storeys[n].add(g.scene); const R = meta.rooms[n], l0 = meta.levels.find(v => v.n === n).y, l1 = meta.levels.find(v => v.n === n + 1).y; swing[n] = doors(g.scene, R.doors); const lm = new Uint8Array(l), G = meta.grid; swing[n].indoors = (x, z) => lm[(Math.floor((z - G.z0) / G.res / 2) * G.w / 2 + Math.floor((x - G.x0) / G.res / 2)) * 4 + 3] > 0; g.scene.add(pendants(R.lamps, l0, l1 - .2, cutPlane)); interiors[n] = g.scene; refresh = true; return new Uint8Array(b); }).catch(e => { delete floors[n]; throw e; }); }

// ---------- story ----------
const cut = f => meta.levels.find(l => l.n === f).y + 2.5;
const V = (...a) => new T.Vector3(...a);
const shots = [ // camera, target, daylight 0..1
  { p:V(54,58,-150), t:V(0,37,0), d:0 }, { p:V(-20,5,-66), t:V(0,8,-18), m:V(-34,42,-128), d:.1, turn:.22 }, { p:V(-44,56,-50), t:V(0,3,0), d:.3 }, { p:V(-52,66,-46), t:V(0,14,0), d:.45 },
  { p:V(-54,80,52), t:V(0,19,0), d:.6 }, { p:V(58,112,44), t:V(0,57,0), d:.82 }, { p:V(-56,46,-148), t:V(0,37,0), d:1 } ];
const smooth = x => { x = T.MathUtils.clamp((x - .2) / .6, 0, 1); return x * x * (3 - 2 * x); };
let stale = true, shadowAt = 0; // shadows cover the whole block, so while scrolling they are redrawn a few times a second, and once more at rest
let prog = 0, refresh = true, lastCut = -1, lastDay = -1, W = 1, H = 1;
function progress() { let p = 0; for (let i = 0; i < sections.length - 1; i++) { const r = sections[i].getBoundingClientRect(); p += T.MathUtils.clamp(-r.top / r.height, 0, 1); } return p; }
function setDay(d) { if (Math.abs(d - lastDay) < .0005) return; lastDay = d; let i = 0; while (i < SKY.length - 2 && d > SKY[i + 1].a) i++; const a = SKY[i], b = SKY[i + 1], k = T.MathUtils.clamp((d - a.a) / (b.a - a.a), 0, 1), u = sky.material.uniforms;
  u.top.value.lerpColors(a.top, b.top, k); u.hor.value.lerpColors(a.hor, b.hor, k); scene.fog.color.copy(u.hor.value); hemi.color.copy(u.hor.value).lerp(u.top.value, .35).lerp(WHITE, .45); sun.color.lerpColors(a.sun, b.sun, k); sun.intensity = a.si + (b.si - a.si) * k; hemi.intensity = a.hemi + (b.hemi - a.hemi) * k;
  sun.position.set(...a.dir.map((v, j) => (v + (b.dir[j] - v) * k) * 5)).add(sun.target.position); u.sunD.value.set(...a.dir.map((v, j) => v + (b.dir[j] - v) * k)).normalize(); u.sunC.value.copy(sun.color); const dark = T.MathUtils.smoothstep(d, .7, 1); u.dark.value = dark; u.eve.value = T.MathUtils.smoothstep(d, .5, .8); night.value = dark; scene.environmentIntensity = .8 - .62 * dark;
  const pools = city.getObjectByName('pools'); if (pools) pools.visible = dark > .02; root.dataset.tone = d > .7 ? 'night' : 'day'; stale = true; }
function setCut(y) { if (Math.abs(y - lastCut) < .002) return; lastCut = y; cutPlane.constant = y; for (const l of meta.levels) storeys[l.n].visible = l.y - .8 < y; $('#cut').style.bottom = Math.min(100, y / TOP * 100) + '%'; stale = true; }
const openFloor = y => n => (n === 1 && (y > TOP - 6 || y < 12)) || Math.abs(meta.levels.find(l => l.n === n).y + 2.5 - y) < 5;
const look = V(), lean = { x:0, y:0, wx:0, wy:0 }; if (!calm && matchMedia('(hover: hover) and (pointer: fine)').matches) addEventListener('pointermove', e => { lean.wx = e.clientX / W * 2 - 1; lean.wy = e.clientY / H * 2 - 1; }, { passive:true }); // the view leans a little towards the pointer
let spin = 0, grab = null; // the mouse can turn the building while reading; scrolling on brings the planned view back
{ const v = $('#view'); v.addEventListener('pointerdown', e => { if (mode !== 'story' || e.pointerType !== 'mouse' || e.button) return; grab = { id:e.pointerId, x:e.clientX }; v.setPointerCapture(e.pointerId); v.classList.add('drag'); }); v.addEventListener('pointermove', e => { if (grab?.id !== e.pointerId) return; spin -= (e.clientX - grab.x) * .005; grab.x = e.clientX; refresh = true; }); for (const t of ['pointerup', 'pointercancel']) v.addEventListener(t, () => { if (grab) { grab = null; v.classList.remove('drag'); } }); }
function story(p) { const i = Math.min(Math.floor(p), shots.length - 2), k = smooth(p - i), a = shots[i], b = shots[i + 1], f = j => chapters[j].floor ? cut(chapters[j].floor) : TOP;
  const small = W < 700; cam.position.lerpVectors(small && a.m || a.p, small && b.m || b.p, k); look.lerpVectors(a.t, b.t, k); const narrow = W < 700; if (narrow) { cam.position.sub(look); cam.position.setLength(Math.max(cam.position.length() * 1.45, 155)).add(look); cam.position.y = Math.max(cam.position.y, 50); /* stay above the neighbours' roofs */ } if (spin) { const m = (a.turn ?? 1.1) + ((b.turn ?? 1.1) - (a.turn ?? 1.1)) * k; spin = T.MathUtils.clamp(spin, -m, m); cam.position.sub(look).applyAxisAngle(cam.up, spin).add(look); } if (lean.x || lean.y) { const d = cam.position.distanceTo(look), s = V().subVectors(look, cam.position).cross(cam.up).normalize(); cam.position.addScaledVector(s, lean.x * d * .016); cam.position.y -= lean.y * d * .009; } cam.position.y = Math.max(cam.position.y, 2); cam.lookAt(look);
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
    if (mode !== 'walk') from = mode; platform?.hide(); closeAsk(); if (mode === 'plan') stage(false); if (mode === 'drive') rideOff(); whole = false; mode = 'walk'; plan.stop(); $('#plan').hidden = true; current = n; tab('walk'); hint('#hint'); $('#walk').hidden = false; cam.clearViewOffset(); setCut(TOP); setDay(.12); inside(n); furnish(f => f === n || (n < 3 && f < 3)); slim = null; trim(false); swing[n].shut(); mirror(n);
    walk.start({ grid, spec:meta.grid, y:meta.levels.find(l => l.n === n).y, spawn:meta.walk[n], yaw:meta.walk[n].yaw }); document.querySelectorAll('#ruler button').forEach(b => b.setAttribute('aria-current', +b.dataset.n === n)); $('#cut').style.bottom = meta.levels.find(l => l.n === n).y / TOP * 100 + '%'; renderText(); status(); $('#view').focus({ preventScroll:true }); refresh = true;
  } catch (e) { console.error(e); status('fail'); } finally { busy = false; } }
const indoorsOff = () => { walk.stop(); trim(false); swing[current]?.shut(); mirror(0); $('#walk').hidden = true; };
function leave() { if (mode !== 'walk') return; indoorsOff(); if (from === 'plan') { inside(0); lastCut = lastDay = -1; mode = 'plan'; showPlan(current, true); return; } toStory(); }
function toStory() { mode = 'story'; tab('story'); placeText(); lastCut = lastDay = -1; inside(0); document.querySelectorAll('#ruler button').forEach(b => b.removeAttribute('aria-current')); scrollTo({ top:enter.scroll, behavior:'instant' }); prog = progress(); refresh = true; enter.focus?.focus({ preventScroll:true }); }
document.addEventListener('click', e => { const b = e.target.closest('[data-walk]'); if (b) enter(+b.dataset.walk); });
// One menu for the four views; each can be opened from any other
function go(view) { if (view === mode || busy || !meta) return;
  if (view === 'walk') return enter(mode === 'plan' ? [...walkable].sort((a, b) => Math.abs(a - level) - Math.abs(b - level))[0] : mode === 'story' ? chapters[Math.round(prog)].walk ?? 1 : 1);
  if (view === 'drive') return startRide(); if (view === 'plan') return openPlan();
  if (mode === 'walk') { from = 'story'; leave(); } else if (mode === 'plan') closePlan(); else endRide(); }
document.querySelectorAll('#dock button').forEach(b => b.onclick = () => go(b.dataset.view)); addEventListener('keydown', e => { if (e.key === 'Escape') platform?.open() ? platform.hide() : !$('#ask').hidden ? closeAsk() : mode === 'plan' ? closePlan() : mode === 'drive' ? endRide() : leave(); });

// ---------- car ride around the tower ----------
const rideLoad = () => ride ? Promise.resolve(ride) : Promise.all([import('./drive.js'), fetch(import.meta.env.BASE_URL + 'models/town.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }), rideKit]).then(([{ createRide }, town, props]) => { ride = createRide({ town, kit:props.userData.kit, cam, dom:$('#view'), pad:$('#drive-pad'), map:$('#drive-map'), onAuto:v => { rideText(); if (!v) $('#drive-hint').classList.add('off'); }, onSpeed:v => $('#speed b').textContent = v }); ride.lod = props.userData.lod; ride.group.visible = false; city.add(ride.group); return ride; });
function rideText() { const L = ui[lang]; press('#drive-auto', ride?.auto()); press('#drive-day', dusk); if (matchMedia('(pointer: coarse)').matches) $('#drive-hint').textContent = L.driveTouch; $('#drive-pad').querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-label', L.driveKeys[i])); }
function rideSky() { lastDay = -1; setDay(dusk ? 1 : .1); capture(); rideText(); }
// Shadows are drawn finely around the car and move along with it
function rideShade(force) { const p = ride.pose(); if (!force && shadeAt && Math.hypot(p.x - shadeAt.x, p.z - shadeAt.z) < 22) return; shadeAt = p; const off = sun.position.clone().sub(sun.target.position), c = sun.shadow.camera; sun.target.position.set(p.x, 0, p.z); sun.position.copy(sun.target.position).add(off); Object.assign(c, { left:-105, right:105, top:105, bottom:-105 }); c.updateProjectionMatrix(); sun.shadow.normalBias = .12; ride.lod(p, ride.gone); stale = true; shadowAt = 0; }
async function startRide() { if (busy || !meta || mode === 'drive') return; busy = true; status('loadingRide');
  try { await rideLoad(); if (mode === 'story') { enter.scroll = scrollY; enter.focus = document.activeElement; dusk = night.value > .5; } else dusk = false; platform?.hide(); closeAsk(); if (mode === 'walk') indoorsOff(); if (mode === 'plan') { plan.stop(); stage(false); $('#plan').hidden = true; whole = false; }
    mode = 'drive'; tab('drive'); placeText(); $('#drive').hidden = false; hint('#drive-hint'); press('#drive-view', false); cam.clearViewOffset(); inside(0); setCut(TOP); furnish(f => f < 3); ride.start(!calm); shadeAt = null; rideSky(); rideShade(true); refresh = true; status(); $('#view').focus({ preventScroll:true });
  } catch (e) { console.error(e); status('fail'); } finally { busy = false; } }
function rideOff() { ride.stop(); ride.lod(); $('#drive').hidden = true; sun.target.position.set(0, 30, 0); lastCut = lastDay = -1; if (dusk) { setDay(.12); capture(); lastDay = -1; } }
function endRide() { if (mode !== 'drive') return; rideOff(); toStory(); }
$('#drive-auto').onclick = () => { ride.take(!ride.auto()); $('#view').focus({ preventScroll:true }); }; $('#drive-day').onclick = () => { dusk = !dusk; rideSky(); rideShade(true); $('#view').focus({ preventScroll:true }); }; $('#drive-view').onclick = () => { press('#drive-view', ride.view()); $('#view').focus({ preventScroll:true }); };

// ---------- from above, floor by floor ----------
const plan = createPlan({ cam, dom:$('#view'), step:d => pick(level + d), onMove:() => $('#plan-hint').classList.add('off') });
const extra = {}, PAPER = C('#e9e6df');
// The plan stands alone on plain paper, lit from high up so shadows stay short
function stage(on) { city.visible = sky.visible = !on; scene.background = on ? PAPER : null; shared.uPoche.value = on ? 1 : 0; const c = sun.shadow.camera, r = on ? 40 : 250; Object.assign(c, { left:-r, right:r, top:r, bottom:-r }); c.updateProjectionMatrix(); sun.shadow.normalBias = on ? .05 : .25; if (!on) { sun.target.position.y = 30; lastDay = lastCut = -1; } }
function light(y) { sun.target.position.set(0, y, 0); sun.position.set(-50, y + 200, -42); sun.intensity = 2.5; hemi.intensity = 1.1; stale = true; }
function pick(n, all = false) { if (mode === 'plan' && all !== whole) { whole = all; shared.uPoche.value = all ? 0 : 1; plan.tower(all); } n = Math.max(1, Math.min(20, n)); if (mode !== 'plan') return; level = n; if (meta.more.includes(n)) extra[n] ??= load(`floor-${n}.glb`).then(g => { prepare(g.scene, n); storeys[n].add(g.scene); interiors[n] = g.scene; refresh = true; }).catch(e => { delete extra[n]; console.error(e); });
  document.querySelectorAll('#floor-list button').forEach(b => b.setAttribute('aria-current', !whole && +b.dataset.n === n)); document.querySelector('[data-step="1"]').disabled = n === 20; document.querySelector('[data-step="-1"]').disabled = n === 1; mark(); placeText(); refresh = true; }
function showPlan(n, still) { mode = 'plan'; tab('plan'); hint('#plan-hint'); $('#plan').hidden = false; cam.clearViewOffset(); setDay(.35); stage(true); whole = false; plan.tower(false); pick(n); plan.start(meta.levels.find(l => l.n === n).y, still); makeRoom(); if ($('#ask').hidden) $('#view').focus({ preventScroll:true }); }
function openPlan() { if (busy || !meta || mode === 'plan') return; if (mode === 'story') { enter.scroll = scrollY; enter.focus = document.activeElement; return showPlan(chapters[Math.round(prog)].floor ?? 1); } const n = mode === 'walk' ? current : 1; if (mode === 'walk') indoorsOff(); else rideOff(); inside(0); lastCut = lastDay = -1; showPlan(n); }
function closePlan() { if (mode !== 'plan') return; platform?.hide(); closeAsk(); plan.stop(); stage(false); $('#plan').hidden = true; whole = false; toStory(); }
function drawPlan(dt) { const y = whole ? 34 : meta.levels.find(l => l.n === level).y, moving = plan.update(dt, y); if (refresh) { setCut(whole ? TOP + 4 : cut(level)); for (const l of meta.levels) storeys[l.n].visible = whole || l.n === level; furnish(f => !whole && f === level); light(y); } if (moving || refresh) { $('#compass svg').style.transform = `rotate(${plan.north()}rad)`; press('#tip', !plan.flat()); } return moving; }
$('#tip').onclick = () => plan.tip(); $('#plan-walk').onclick = () => enter(level); document.querySelectorAll('[data-step]').forEach(b => b.onclick = () => pick(level + +b.dataset.step));

// ---------- questions ----------
const marks = createMarks(scene);
function mark() { if (mode !== 'plan' || !answer?.parts.length) { if (marks.clear()) refresh = true; return; } marks.show(answer.parts.filter(p => p[0] > 0 && (whole || p[0] === level)), whole ? 999 : cut(level), whole); refresh = true; }
// Keep the building in the part of the screen the panel leaves free
function makeRoom() { const side = platform?.open() ? platform.box : $('#ask'), open = !side.hidden && mode === 'plan', b = side.getBoundingClientRect(), phone = W <= 700, w = open && !phone ? b.right : 0, h = open && phone ? H - b.top : 0; document.documentElement.style.setProperty('--sheet', h + 'px'); if (mode !== 'plan') return; if (w || h) cam.setViewOffset(W, H, -w / 2, h / 2 - (h ? 30 : 0), W, H); else cam.clearViewOffset(); plan.free(1 - w / W, 1 - (h ? h + 70 : 0) / H); refresh = true; }
function openAsk() { if (busy || !meta || mode === 'walk' || mode === 'drive') return; platform?.hide(); $('#ask').hidden = false; root.dataset.ask = 'on'; $('.ask-open').setAttribute('aria-expanded', 'true'); makeRoom(); loadParts().catch(() => {}); $('#ask-q').focus({ preventScroll:true }); }
function closeAsk() { if ($('#ask').hidden) return; $('#ask').hidden = true; delete root.dataset.ask; $('.ask-open').setAttribute('aria-expanded', 'false'); answer = null; asked = ''; $('#ask-out').replaceChildren(); $('#ask-q').value = ''; if (mode === 'plan' && whole) pick(level); mark(); makeRoom(); $('#view').focus({ preventScroll:true }); }
const loadParts = () => data ? Promise.resolve(data) : fetch(import.meta.env.BASE_URL + 'models/parts.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => data = d);
async function question(q, again) { asked = q; if (!again) $('#ask-q').value = q; try { await loadParts(); } catch (e) { console.error(e); $('#ask-out').textContent = ui[lang].fail; return; }
  const a = answer = ask(q, data, meta.levels, lang), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; }, out = $('#ask-out'), box = [];
  const p = el('p', a.ok ? 'ask-a' : 'ask-a no'); if (a.big) p.append(el('b', '', a.big), ' '); p.append(a.text.trim()); box.push(p); for (const n of a.notes) box.push(el('p', 'ask-n', n));
  const up = a.rows.some(r => r.floor > 0), list = el('div', 'ask-rows'), row = (f, label, value) => { const go = f !== undefined && f !== null && (f === 'all' || f > 0), e = el(go ? 'button' : 'div', go ? 'ask-row' : 'ask-row still'); e.append(el('span', '', label), el('b', '', value)); if (go) { e.type = 'button'; e.dataset.f = f; e.onclick = () => f === 'all' ? pick(level, true) : pick(f); } list.append(e); };
  if (up && a.parts.length && !a.floors) row('all', ui[a.lang].whole, a.parts.length.toLocaleString('en-US')); for (const r of a.rows) row(r.floor, r.label, r.value); if (a.rows.length) box.push(list); if (a.ok) box.push(el('p', 'ask-n', ui[a.lang].askFrom)); out.lang = a.lang; out.replaceChildren(...box); out.scrollTop = 0;
  const seen = [...new Set(a.floors ?? [])].filter(f => f > 0); if (!again && a.ok && (a.parts.some(x => x[0] > 0) || seen.length)) { const f = seen.length ? seen.find(x => a.parts.some(k => k[0] === x)) ?? seen[0] : level; if (mode === 'story') { enter.scroll = scrollY; enter.focus = null; showPlan(f); } pick(f, !seen.length); if (seen.length && a.parts.length) plan.lean(); } else mark(); makeRoom(); placeText(); if (W <= 700 && !again) document.activeElement?.blur(); }
document.querySelectorAll('.ask-open').forEach(b => b.onclick = () => $('#ask').hidden ? openAsk() : closeAsk()); $('#ask-close').onclick = closeAsk; $('#ask-form').onsubmit = e => { e.preventDefault(); question($('#ask-q').value); }; addEventListener('resize', () => makeRoom());

if (import.meta.env.MODE === 'platform') import('./platform.js').then(({ createPlatform }) => { platform = createPlatform({ lang:() => lang, floor:n => n === 21 ? (lang === 'mn' ? 'Дээвэр' : 'Roof') : ui[lang].floor(n), room:() => { if (platform?.open()) root.dataset.review = 'on'; makeRoom(); }, marked:placeText,
  panel() { if (busy || !meta || mode === 'walk' || mode === 'drive') return false; closeAsk(); return true; },
  show(parts, floor) { answer = { review:true, parts, rows:[] }; if (mode === 'story') { enter.scroll = scrollY; enter.focus = null; showPlan(floor ?? 1); } pick(floor ?? level, floor === null); if (floor !== null) plan.lean(); makeRoom(); placeText(); },
  clear() { if (!platform?.open()) delete root.dataset.review; answer = null; if (mode === 'plan' && whole) pick(level); mark(); makeRoom(); placeText(); } }); }).catch(console.error);

// Indoors nobody can see the tower's far floors: skip them. On a terrace they come back.
let slim = null; function trim(want) { if (want === slim) return; slim = want; for (const l of meta.levels) storeys[l.n].visible = !want || Math.abs(l.n - current) < 3; }
// ---------- loop ----------
function resize() { W = innerWidth; H = innerHeight; renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); if (mode === 'drive') ride.lens(); refresh = true; }
addEventListener('resize', resize); resize();
let drewAt = 0, last = performance.now(), slow = 0, ratio = Math.min(devicePixelRatio, phone ? 1.75 : 2), drew = false, sharp = false; const best = ratio;
// Slower graphics: trade a little sharpness for smooth movement
function pace(ms) { if (!drew || ms > 100 || document.hidden) return; slow = ms > 25 ? slow + 1 : Math.max(0, slow - 1); if (slow > 60 && ratio <= .7) film.lite = true; if (slow > 24 && ratio > .7) { slow = 0; ratio = Math.max(.7, ratio * .85); renderer.setPixelRatio(ratio); refresh = true; } }
function frame(now) { pace(now - last); const real = Math.min(.4, (now - last) / 1000), dt = Math.min(.05, real); last = now; let draw = refresh;
  if (mode === 'walk') { draw = walk.update(dt) || draw; const p = walk.pose(); if (draw) trim(swing[current].indoors(p.x, p.z)); if (swing[current]?.update(dt, p.x, p.z)) draw = true; }
  else if (mode === 'drive') { sunNow.copy(sun.position).sub(sun.target.position).normalize(); sunNow.power = 1 - night.value; draw = ride.update(dt, sunNow) || draw; rideShade(); }
  else if (mode === 'plan') draw = drawPlan(real) || draw; // real time, so slow devices arrive just as soon
  else { const want = progress(), next = calm || Math.abs(want - prog) < .0005 ? want : prog + (want - prog) * (1 - Math.exp(-dt * 7)); const ease = 1 - Math.exp(-dt * 2.6), ax = lean.wx - lean.x, ay = lean.wy - lean.y, sway = Math.abs(ax) + Math.abs(ay) > .012; if (sway) { lean.x += ax * ease; lean.y += ay * ease; } if (next !== prog || refresh || sway) { if (next !== prog && !grab) spin = Math.abs(spin) < .002 ? 0 : spin * Math.exp(-dt * 3); prog = next; story(prog); draw = true; } }
  if (stale && !refresh && now - shadowAt > 160) draw = true; if (draw && film.still > 1 && film.lite === false) stale = true; /* the last refined look left its own shadows */ drew = draw; if (draw) { if (sharp) { sharp = false; renderer.setPixelRatio(ratio); } if (refresh || (stale && now - shadowAt > 160)) { renderer.shadowMap.needsUpdate = true; stale = false; shadowAt = now; } refresh = false; paint(); }
  else if (mode === 'story' && Math.abs(lastDay - seenDay) > .12 && now - drewAt > 350) { capture(); } // at rest: the glass takes on the new sky
  else if (mode !== 'plan' && now - drewAt > 220 && !document.hidden) { if (!sharp && ratio < best) { sharp = true; renderer.setPixelRatio(best); paint(); } else film.refine(); } // slower graphics get their full sharpness back as soon as nothing moves
  if (draw) drewAt = now; }
if (import.meta.env.DEV) window.__nc = { jump:p => { scrollTo({ top:sections[Math.round(p)].offsetTop, behavior:'instant' }); prog = p; story(p); renderer.shadowMap.needsUpdate = true; paint(); }, film, sun, capture, cam, renderer, scene, walk, swing, trim, plan, pick, question, marks, meta:() => meta, still:(x, z, yaw, pitch = 0) => { const y = meta.levels.find(l => l.n === current).y; for (let i = 0; i < 60; i++) swing[current].update(.05, x, z); cam.position.set(x, y + 1.65, z); cam.rotation.set(pitch, yaw, 0, 'YXZ'); cam.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true; paint(); }, enter, leave, startRide, endRide, ride:() => ride, sky:v => { dusk = v; rideSky(); rideShade(true); }, state:() => ({ level, whole, cut:lastCut, ratio, mode, prog, current, lite:film.lite, seenDay, info:film.info }) };
const tries = {}; status('loading');
try { const [g, m] = await Promise.all([load('tower.glb'), fetch(import.meta.env.BASE_URL + 'models/meta.json').then(r => r.json()), picture('sky').then(t => { t.generateMipmaps = false; t.minFilter = T.LinearFilter; t.wrapS = T.RepeatWrapping; sky.material.uniforms.tSky.value = t; }).catch(console.error)]); meta = m; photos(picture).then(() => refresh = true).catch(console.error);
  for (const l of meta.levels) { storeys[l.n] = new T.Group(); scene.add(storeys[l.n]); const node = g.scene.getObjectByName('L' + l.n); if (node) { prepare(node, l.n); storeys[l.n].add(node); } }
  $('#ruler').innerHTML = meta.levels.map(l => walkable.includes(l.n) ? `<button type="button" data-n="${l.n}" style="bottom:${l.y / TOP * 100}%">${l.n}</button>` : `<i style="bottom:${l.y / TOP * 100}%"></i>`).join('') + '<span id="cut"></span>';
  document.querySelectorAll('#ruler button').forEach(b => b.onclick = () => enter(+b.dataset.n)); document.querySelectorAll('[data-floor]').forEach(e => e.textContent = fmt(meta.levels.find(l => l.n === +e.dataset.floor).y));
  $('#floor-list').innerHTML = Array.from({ length:20 }, (_, i) => `<button type="button" data-n="${20 - i}">${20 - i}</button>`).join(''); document.querySelectorAll('#floor-list button').forEach(b => b.onclick = () => pick(+b.dataset.n));
  root.dataset.ready = ''; renderText(); prog = progress(); story(prog); capture(); status(); renderer.setAnimationLoop(frame);
  let kitIn; rideKit = new Promise(r => kitIn = r); Promise.all([loadBin('terrain.bin'), load('context.glb'), loadBin('props.bin'), load('kit.glb'), picture('leaves')]).then(async ([t, c, p, k, s]) => { const things = await props(p, k.scene, s, phone); city.add(terrain(t), dress(c.scene), things); kitIn(things); lastDay = -1; if (mode === 'story') story(prog); capture(); }).catch(console.error); groundTextures(picture).then(() => refresh = true).catch(console.error);
  // Furnish floors shortly before the visitor reaches them. Phones and data savers load nothing they have not come near.
  for (;;) { const near = [1, ...chapters.map((c, i) => Math.abs(i - prog) < 1.6 ? c.floor : 0)].filter(n => walkable.includes(n)), n = [...near, ...(thrifty ? [] : walkable)].find(n => !floors[n] && (tries[n] ?? 0) < 3); if (n) { tries[n] = (tries[n] ?? 0) + 1; await loadFloor(n).catch(console.error); } else if (walkable.every(n => floors[n])) break; await new Promise(r => setTimeout(r, n ? 60 : 500)); }
} catch (e) { console.error(e); status('fail'); }
