// Lights up the parts an answer is about: a glowing box around each, seen through the walls.
import * as T from 'three';
const box = new T.BoxGeometry(1, 1, 1), edge = new T.EdgesGeometry(box), CA = .98769, SA = .15643, TURN = 9 * Math.PI / 180;
export function createMarks(scene) {
  const fill = new T.MeshBasicMaterial({ color:'#e6007e', transparent:true, depthTest:false, depthWrite:false, toneMapped:false }), line = new T.LineBasicMaterial({ color:'#7a0044', transparent:true, depthTest:false, depthWrite:false, toneMapped:false }); let group = null;
  const clear = () => { if (!group) return false; scene.remove(group); group.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.isLineSegments) o.geometry.dispose(); }); group = null; return true; };
  return { clear, count:() => group?.userData.n ?? 0, // top: nothing is drawn above the height where the floor is cut open
    show(parts, top, far) { clear(); if (!parts.length) return; group = new T.Group(); group.userData.n = parts.length; fill.opacity = far ? .5 : .62; const m = new T.InstancedMesh(box, fill, parts.length), M = new T.Matrix4(), q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), TURN), p = new T.Vector3(), s = new T.Vector3(), pos = [], e = edge.attributes.position, v = new T.Vector3();
      parts.forEach((a, i) => { const [u, y, w, hu, hy, hw] = a.slice(3).map(k => k / 100), lo = y - hy, hi = Math.max(lo + .1, Math.min(y + hy, top)), grow = far ? .12 : .04; p.set(CA * u + SA * w, (lo + hi) / 2, -SA * u + CA * w); s.set(Math.max(far ? .5 : .32, hu * 2 + grow), hi - lo, Math.max(far ? .5 : .32, hw * 2 + grow)); m.setMatrixAt(i, M.compose(p, q, s)); if (!far) for (let k = 0; k < e.count; k++) { v.fromBufferAttribute(e, k).applyMatrix4(M); pos.push(v.x, v.y, v.z); } });
      m.renderOrder = 20; m.frustumCulled = false; group.add(m); if (pos.length) { const l = new T.LineSegments(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pos, 3)), line); l.renderOrder = 21; l.frustumCulled = false; group.add(l); } scene.add(group); } };
}
