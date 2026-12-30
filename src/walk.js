// First-person walking: W A S D (or arrows, or the on-screen pad), drag to look, wall map for collisions.
const EYE = 1.65, KEYS = { KeyW:'f', ArrowUp:'f', KeyS:'b', KeyZ:'b', ArrowDown:'b', KeyA:'l', KeyD:'r', ArrowLeft:'tl', ArrowRight:'tr' };
export function createWalk({ cam, dom, pad, map, onMove }) {
  let on = false, S, x = 0, z = 0, yaw = 0, pitch = 0, wantYaw = 0, wantPitch = 0, dirty = false, vx = 0, vz = 0, base; const held = new Set(), ctx = map.getContext('2d');
  const paint = () => pad.querySelectorAll('button').forEach(b => b.classList.toggle('on', [...held].some(k => KEYS[k] === KEYS[b.dataset.k])));
  const press = (k, d) => { if (d) { held.add(k); onMove(); } else held.delete(k); paint(); };
  // event.code follows the physical key, so W A S D also works with a Mongolian keyboard layout
  addEventListener('keydown', e => { if (!on || !KEYS[e.code] || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); press(e.code, true); if (e.shiftKey) held.add('run'); });
  addEventListener('keyup', e => { if (KEYS[e.code]) press(e.code, false); if (e.key === 'Shift') held.delete('run'); });
  addEventListener('blur', () => { held.clear(); paint(); });
  pad.querySelectorAll('button').forEach(b => { const k = 'pad' + b.dataset.k; KEYS[k] = KEYS[b.dataset.k];
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); press(k, true); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => press(k, false));
    b.addEventListener('contextmenu', e => e.preventDefault()); b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(k, true); } }); b.addEventListener('keyup', () => press(k, false)); b.addEventListener('blur', () => press(k, false)); });
  let drag = null;
  dom.addEventListener('pointerdown', e => { if (!on || drag) return; drag = { id:e.pointerId, x:e.clientX, y:e.clientY }; dom.setPointerCapture(e.pointerId); dom.classList.add('drag'); });
  dom.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const s = e.pointerType === 'touch' ? .006 : .0035; wantYaw += (e.clientX - drag.x) * s; wantPitch = Math.max(-1.2, Math.min(1.2, wantPitch + (e.clientY - drag.y) * s)); drag.x = e.clientX; drag.y = e.clientY; dirty = true; });
  for (const t of ['pointerup', 'pointercancel']) dom.addEventListener(t, e => { if (drag?.id === e.pointerId) { drag = null; dom.classList.remove('drag'); } });
  const free = (a, b) => { const g = S.spec, i = Math.floor((a - g.x0) / g.res), j = Math.floor((b - g.z0) / g.res); return i >= 0 && j >= 0 && i < g.w && j < g.h && (S.grid[j * g.w + i] & 4) > 0; };
  function drawBase() { const g = S.spec, im = new ImageData(270, 430); for (let j = 0; j < 430; j++) for (let i = 0; i < 270; i++) { let s = 0, w = 0; for (const [a, b] of [[0,0],[1,0],[0,1],[1,1]]) { const v = S.grid[(j * 2 + b) * g.w + i * 2 + a]; s |= v & 1; w |= v & 2; } const o = (j * 270 + i) * 4, c = s ? [23,35,45,255] : w ? [255,255,255,200] : [0,0,0,0]; im.data.set(c, o); } base = document.createElement('canvas'); base.width = 270; base.height = 430; base.getContext('2d').putImageData(im, 0, 0); }
  function drawMap() { const g = S.spec, k = 1 / g.res / 2, a = (x - g.x0) * k, b = (z - g.z0) * k; ctx.clearRect(0, 0, 270, 430); ctx.drawImage(base, 0, 0); ctx.save(); ctx.translate(a, b); ctx.rotate(-yaw); ctx.fillStyle = 'rgb(224 122 20 / .35)'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 48, -Math.PI / 2 - .6, -Math.PI / 2 + .6); ctx.fill(); ctx.fillStyle = '#e07a14'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, 7); ctx.fill(); ctx.restore(); }
  function place() { cam.position.set(x, S.y + EYE, z); cam.rotation.set(pitch, yaw, 0, 'YXZ'); drawMap(); }
  return {
    start(s) { S = s; on = true; ({ x, z } = s.spawn); vx = vz = 0; pitch = wantPitch = -.04; yaw = wantYaw = s.yaw ?? openView(); cam.fov = innerWidth < 700 ? 78 : 68; cam.near = .12; cam.updateProjectionMatrix(); drawBase(); place(); dirty = true; },
    stop() { on = false; held.clear(); paint(); drag = null; },
    pose:() => ({ x, z, yaw, pitch }), free,
    update(dt) { if (!on) return false; const has = d => [...held].some(k => KEYS[k] === d); const turn = has('tl') - has('tr'); if (turn) wantYaw += turn * 1.7 * dt;
      { const a = wantYaw - yaw, b = wantPitch - pitch, e = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 1 - Math.exp(-dt * 16); if (Math.abs(a) + Math.abs(b) > 1e-4) { yaw += a * e; pitch += b * e; dirty = true; } } // the head follows the hand with a little weight
      let f = has('f') - has('b'), r = has('r') - has('l'); const n = Math.hypot(f, r) || 1, sp = held.has('run') ? 5.2 : 2.8; f *= sp / n; r *= sp / n; const c = Math.cos(yaw), s = Math.sin(yaw), k = 1 - Math.exp(-dt * 12);
      vx += (-s * f + c * r - vx) * k; vz += (-c * f - s * r - vz) * k; if (Math.hypot(vx, vz) > .02) { const nx = x + vx * dt, nz = z + vz * dt; if (free(nx, nz)) { x = nx; z = nz; } else if (free(nx, z)) x = nx; else if (free(x, nz)) z = nz; dirty = true; }
      if (!dirty) return false; dirty = false; place(); return true; } };
  function openView() { let best = 0, by = 0; for (let a = 0; a < 6.28; a += .13) { let d = 0; while (d < 30 && free(x - Math.sin(a) * d, z - Math.cos(a) * d)) d += .2; if (d > best) { best = d; by = a; } } return by; }
}
