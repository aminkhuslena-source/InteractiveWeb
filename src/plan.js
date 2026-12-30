// One floor as a 3D floor plan, seen from straight above. Drag to turn and tilt, wheel or pinch to zoom, right button or two fingers to move.
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), FLAT = .001, HALF = 14 * Math.PI / 180, TURN = 9 * Math.PI / 180; // the tower stands 9 degrees off north
export function createPlan({ cam, dom, step, onMove }) {
  let view = { w:1, h:1 }, whole = false, on = false, az = 0, tilt = FLAT, r = 80, y = 0, x = 0, z = 0, dirty = true; const goal = { az:0, tilt:FLAT, r:80, x:0, z:0 }, fingers = new Map(); let pinch = null;
  const fit = () => { const a = innerWidth / innerHeight, t = 2 * Math.tan(HALF), need = (h, w) => Math.max(h / t / view.h, w / (t * a) / view.w); return whole ? need(112, 66) : a > 1 ? need(45, 74) : need(76, 41); };
  const settle = () => { goal.r = clamp(goal.r, 16, 640); goal.tilt = clamp(goal.tilt, FLAT, 1.3); goal.x = clamp(goal.x, -20, 20); goal.z = clamp(goal.z, -27, 27); dirty = true; };
  const turn = (dx, dy, s) => { goal.az -= dx * s; goal.tilt -= dy * s * .8; settle(); };
  const move = (dx, dy) => { const s = goal.r * 2 * Math.tan(HALF) / innerHeight, c = Math.cos(goal.az), n = Math.sin(goal.az); goal.x -= (dx * c + dy * n) * s; goal.z -= (-dx * n + dy * c) * s; settle(); };
  const zoom = k => { goal.r *= k; settle(); };
  dom.addEventListener('pointerdown', e => { if (!on) return; fingers.set(e.pointerId, { x:e.clientX, y:e.clientY, pan:e.button === 2 || e.shiftKey }); dom.setPointerCapture(e.pointerId); dom.classList.add('drag'); pinch = null; });
  dom.addEventListener('pointermove', e => { const f = fingers.get(e.pointerId); if (!on || !f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; onMove();
    if (fingers.size > 1) { const [a, b] = [...fingers.values()], now = { d:Math.hypot(a.x - b.x, a.y - b.y), x:(a.x + b.x) / 2, y:(a.y + b.y) / 2 }; if (pinch) { if (now.d > 10) zoom(pinch.d / now.d); move(now.x - pinch.x, now.y - pinch.y); } pinch = now; }
    else if (f.pan) move(dx, dy); else turn(dx, dy, e.pointerType === 'touch' ? .008 : .006); });
  for (const t of ['pointerup', 'pointercancel']) dom.addEventListener(t, e => { fingers.delete(e.pointerId); pinch = null; if (!fingers.size) dom.classList.remove('drag'); });
  dom.addEventListener('contextmenu', e => { if (on) e.preventDefault(); });
  dom.addEventListener('wheel', e => { if (!on) return; e.preventDefault(); onMove(); zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * .0012)); }, { passive:false });
  addEventListener('keydown', e => { if (!on || e.target.closest?.('input') || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.code, act = { ArrowUp:() => step(1), PageUp:() => step(1), ArrowDown:() => step(-1), PageDown:() => step(-1), ArrowLeft:() => turn(-60, 0, .006), ArrowRight:() => turn(60, 0, .006), Equal:() => zoom(.85), NumpadAdd:() => zoom(.85), Minus:() => zoom(1.18), NumpadSubtract:() => zoom(1.18) }[k]; if (act) { e.preventDefault(); onMove(); act(); } });
  addEventListener('resize', () => { if (on) dirty = true; });
  function place() { const t = tilt, s = Math.sin(t); cam.position.set(x + Math.sin(az) * s * r, y + Math.cos(t) * r, z + Math.cos(az) * s * r); cam.lookAt(x, y, z); }
  return {
    start(level, keep) { on = true; y = level; if (!keep) { goal.r = fit(); goal.tilt = FLAT; goal.x = goal.z = 0; goal.az = TURN - (innerWidth > innerHeight ? Math.PI / 2 : 0); az = goal.az; r = goal.r * 1.25; tilt = .7; x = z = 0; } cam.fov = HALF * 360 / Math.PI; cam.near = 1; cam.updateProjectionMatrix(); dirty = true; place(); },
    stop() { on = false; fingers.clear(); dom.classList.remove('drag'); },
    north:() => az % TAU, goal, turn, zoom, flat:() => goal.tilt < .12, free(w, h) { view = { w, h }; if (on) { goal.r = fit(); settle(); } }, tower(v) { if (v === whole) return; whole = v; goal.x = goal.z = 0; goal.tilt = v ? 1.12 : FLAT; goal.r = fit(); settle(); }, lean() { if (goal.tilt < .12) { goal.tilt = .62; settle(); } }, tip() { goal.tilt = goal.tilt < .12 ? .85 : FLAT; settle(); }, pose:() => ({ az, tilt, r, x, y, z }),
    update(dt, level) { if (!dirty && Math.abs(level - y) < .001) return false; const k = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 1 - Math.exp(-dt * 9); az += (goal.az - az) * k; tilt += (goal.tilt - tilt) * k; r += (goal.r - r) * k; x += (goal.x - x) * k; z += (goal.z - z) * k; y = level;
      dirty = Math.abs(goal.az - az) + Math.abs(goal.tilt - tilt) + Math.abs(goal.r - r) * .02 + Math.abs(goal.x - x) + Math.abs(goal.z - z) > .002; if (!dirty) { az = goal.az; tilt = goal.tilt; r = goal.r; x = goal.x; z = goal.z; } place(); return true; } };
}
