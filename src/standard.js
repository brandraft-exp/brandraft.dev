// Vanquished's standard: an ash pole with a leaf spearhead, a crossbar, and a torn cloth laced to it.
// The cloth is a lattice of points held apart by their distances, and the pole is a stiff spring planted in the deck.
// Nothing here is animated: the raft moves the foot, the wind that raises the swell pushes the cloth, and the cloth pulls the pole.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loft } from './shapes.js';
import { matte } from './kit.js';

export const BAR = 2.1;                                                             // how high the crossbar sits
const W = .76, H = 1.42, NX = 11, NY = 18, N = NX * NY, DX = W / (NX - 1), DY = H / (NY - 1), LACE = .9;   // laced a little closer than it is wide, so the top edge sags between
const TEARS = [[3, 9], [7, 12]];                                                    // between columns c and c + 1, from this row down, nothing holds
const LEAF = [[0, .02], [.03, .026], [.05, .021], [.1, .02], [.125, .03], [.16, .055], [.2, .071], [.235, .074], [.28, .066], [.33, .048], [.38, .026], [.42, .008], [.43, 0]];

// Dyed cloth, faded in streaks, darker where the hem has hung in the wet; then torn.
function dye() {
  const c = document.createElement('canvas'), w = c.width = 384, h = c.height = 672, g = c.getContext('2d'); let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  g.fillStyle = '#8f2c1f'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) { const x = rnd() * w, y = rnd() * h * .7 - 60, l = 120 + rnd() * 420; g.fillStyle = rnd() < .5 ? 'rgba(58,15,12,.09)' : 'rgba(186,84,58,.085)'; g.beginPath(); g.ellipse(x, y + l / 2, 1.5 + rnd() * 9, l / 2, 0, 0, 7); g.fill(); }
  const wet = g.createLinearGradient(0, h * .45, 0, h); wet.addColorStop(0, 'rgba(58,15,12,0)'); wet.addColorStop(1, 'rgba(58,15,12,.62)'); g.fillStyle = wet; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(58,15,12,.5)'; g.fillRect(w * .5 - 1.5, 0, 3, h); g.fillRect(0, 0, w, 9); g.fillRect(0, 0, 6, h); g.fillRect(w - 6, 0, 6, h);     // two widths sewn together, and the hems
  // The tongues: how far down the cloth still reaches at each point across, with threads pulled out of the edge.
  const EDGE = [[0, .7], [.05, .76], [.1, .71], [.155, .815], [.18, .82], [.23, .755], [.29, .79], [.325, .66], [.35, .52], [.375, .7], [.41, .88], [.432, .872], [.47, .845], [.505, .925], [.53, .915], [.57, .87], [.62, .9], [.642, .895], [.69, .81], [.735, .69], [.765, .84], [.805, .95], [.83, .955], [.87, .925], [.905, .985], [.932, .98], [.96, .93], [1, .9]];
  g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(-2, h + 2); for (let i = 0; i < EDGE.length; i++) { const [x, y] = EDGE[i], [a, b] = EDGE[i - 1] || [0, y]; for (let k = 1; k <= 5; k++) g.lineTo((a + (x - a) * k / 5) * w, (b + (y - b) * k / 5 + (k < 5 ? (rnd() - .5) * .013 : 0)) * h); } g.lineTo(w + 2, h + 2); g.fill();
  for (const [x, y, rx, ry, a] of [[.6, .4, .018, .034, .3], [.18, .52, .013, .02, -.2], [.84, .62, .02, .045, .15]]) { g.beginPath(); for (let k = 0; k < 9; k++) { const q = k / 9 * 6.283, m = .65 + rnd() * .6; g.lineTo((x + Math.cos(q + a) * rx * m) * w, (y + Math.sin(q) * ry * m) * h); } g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function standard() {
  // The hard parts never move against each other, so they are one solid with three colours: one draw instead of five.
  const g = new THREE.Group(), parts = [], WOOD = 0x5d4b3a, IRON = 0x74777a, CORD = 0x2e241c, put = (geo, color, x, y, z, rx = 0, ry = 0, rz = 0) => { const c = new THREE.Color(color), n = geo.attributes.position.count; geo.deleteAttribute('uv'); geo.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3)); parts.push(geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z))); };
  // A pole cut from a tree, not turned: it wanders a little and thins towards the head.
  const pole = new THREE.CylinderGeometry(.021, .034, BAR + .16, 10, 14), P = pole.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i); P.setX(i, P.getX(i) + .008 * Math.sin(y * 3.1)); P.setZ(i, P.getZ(i) + .006 * Math.sin(y * 4.3 + 1)); } put(pole, WOOD, 0, (BAR + .16) / 2, 0);
  put(loft(LEAF.map(([y, w]) => ({ y, a: -w, b: w, d: Math.min(w, .021) })).reverse(), 12), IRON, 0, BAR + .13, 0);
  put(loft([[-.51, 0], [-.47, .011], [-.41, .018], [0, .022], [.41, .018], [.47, .011], [.51, 0]].map(([y, w]) => ({ y, a: -w, b: w, d: w })), 10), WOOD, 0, BAR, -.03, 0, 0, Math.PI / 2 + .03);
  for (const a of [.75, -.75]) put(new THREE.TorusGeometry(.036, .011, 6, 14), CORD, 0, BAR, -.012, Math.PI / 2 + a, a * .5);
  const hard = new THREE.Mesh(mergeGeometries(parts), matte(0xffffff, { vertexColors: true, roughness: .7 })); hard.castShadow = hard.receiveShadow = true; g.add(hard);

  // ---- The cloth, in the world and not on the raft, so the raft has to carry it along.
  const pos = new Float32Array(N * 3), old = new Float32Array(N * 3), nor = new Float32Array(N * 3), geo = new THREE.PlaneGeometry(W, H, NX - 1, NY - 1), at = (i, j) => (j * NX + i) * 3;
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage)); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 9);
  const cloth = new THREE.Mesh(geo, matte(0xffffff, { map: dye(), side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, roughness: .95, alphaTest: .5, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));   // coverage smooths the torn edge; the page behind must not show through it
  cloth.castShadow = cloth.receiveShadow = true; cloth.frustumCulled = false; cloth.matrixAutoUpdate = cloth.matrixWorldAutoUpdate = false; g.add(cloth);
  const L = [], torn = (i, a, j, b) => TEARS.some(([c, r]) => Math.min(i, a) <= c && Math.max(i, a) > c && Math.max(j, b) >= r);
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) for (const [a, b, k] of [[i + 1, j, 1], [i, j + 1, 1], [i + 1, j + 1, .4], [i - 1, j + 1, .4], [i + 2, j, .4], [i, j + 2, .4]]) if (a >= 0 && a < NX && b < NY && !torn(i, a, j, b)) L.push([at(i, j), at(a, b), Math.hypot((a - i) * DX, (b - j) * DY), k]);
  const pinned = k => k < NX * 3 && k / 3 % 2 === 0, far = l => l[2] > DY * 1.5; L.sort((a, b) => far(a) - far(b));                    // the long links only stiffen the cloth: once a step is enough
  const NL = L.length, NEAR = L.filter(l => !far(l)).length, A = Int32Array.from(L, l => l[0]), B = Int32Array.from(L, l => l[1]), R = Float64Array.from(L, l => l[2]), KA = new Float64Array(NL), KB = new Float64Array(NL);
  L.forEach(([a, b, , s], n) => { const pa = pinned(a), pb = pinned(b); KA[n] = pa ? 0 : pb ? s : s / 2; KB[n] = pb ? 0 : pa ? s : s / 2; });
  const pins = [], was = [], v = new THREE.Vector3(), top = new THREE.Vector3(), rest = new THREE.Vector3(), prev = new THREE.Vector3(), q = new THREE.Quaternion(), bend = { x: 0, z: 0, vx: 0, vz: 0 }, pull = { x: 0, z: 0 }; for (let i = 0; i < NX; i += 2) { pins.push(new THREE.Vector3()); was.push(new THREE.Vector3()); }
  let ready = false, h0 = 1 / 120, speed = new THREE.Vector3(); g.rotation.order = 'XZY';

  function normals() {
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const l = at(i ? i - 1 : 0, j), r = at(i < NX - 1 ? i + 1 : i, j), u = at(i, j ? j - 1 : 0), d = at(i, j < NY - 1 ? j + 1 : j), k = at(i, j), ax = pos[r] - pos[l], ay = pos[r + 1] - pos[l + 1], az = pos[r + 2] - pos[l + 2], bx = pos[u] - pos[d], by = pos[u + 1] - pos[d + 1], bz = pos[u + 2] - pos[d + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, m = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); nor[k] = x * m; nor[k + 1] = y * m; nor[k + 2] = z * m; }
  }
  // One step: wind on each point by the way it faces (with reduced motion only a steady drag, so it comes to rest), then the distances, then the pole, which it can't pass through.
  function tick(h, t, wind, u) {
    const f = h / h0, gust = wind.gust(t), lift = 4.6 * wind.on, drag = wind.on ? .7 : 3; let X = 0, Z = 0; h0 = h; normals();
    for (let k = 0; k < N * 3; k += 3) { if (pinned(k)) continue;
      const x = pos[k], y = pos[k + 1], z = pos[k + 2], dx = (x - old[k]) * f, dy = (y - old[k + 1]) * f, dz = (z - old[k + 2]) * f, eddy = gust * (1 + .55 * wind.on * Math.sin(5.2 * (x * wind.x + z * wind.z) - 1.9 * y - 6.1 * t)), wx = wind.x * eddy - dx / h, wy = -dy / h, wz = wind.z * eddy - dz / h, n = lift * (wx * nor[k] + wy * nor[k + 1] + wz * nor[k + 2]), ax = n * nor[k] + drag * wx, ay = n * nor[k + 1] + drag * wy, az = n * nor[k + 2] + drag * wz;
      old[k] = x; old[k + 1] = y; old[k + 2] = z; pos[k] = x + dx + ax * h * h; pos[k + 1] = y + dy + (ay - 9.8) * h * h; pos[k + 2] = z + dz + az * h * h; X += ax; Z += az; }
    pull.x = X / N; pull.z = Z / N;
    pins.forEach((p, i) => { const k = i * 6; old[k] = pos[k]; old[k + 1] = pos[k + 1]; old[k + 2] = pos[k + 2]; pos[k] = was[i].x + (p.x - was[i].x) * u; pos[k + 1] = was[i].y + (p.y - was[i].y) * u; pos[k + 2] = was[i].z + (p.z - was[i].z) * u; });
    for (let it = 0; it < 5; it++) for (let n = 0, end = it ? NEAR : NL; n < end; n++) { const a = A[n], b = B[n], x = pos[b] - pos[a], y = pos[b + 1] - pos[a + 1], z = pos[b + 2] - pos[a + 2], d = Math.sqrt(x * x + y * y + z * z) || 1e-6, e = (d - R[n]) / d, p = e * KA[n], q = e * KB[n]; pos[a] += x * p; pos[a + 1] += y * p; pos[a + 2] += z * p; pos[b] -= x * q; pos[b + 1] -= y * q; pos[b + 2] -= z * q; }
    const m = g.matrixWorld.elements, px = m[12], py = m[13], pz = m[14], ux = m[4], uy = m[5], uz = m[6];
    for (let k = NX * 3; k < N * 3; k += 3) { const x = pos[k] - px, y = pos[k + 1] - py, z = pos[k + 2] - pz, s = x * ux + y * uy + z * uz, a = x - ux * s, b = y - uy * s, c = z - uz * s, d = Math.sqrt(a * a + b * b + c * c); if (d < .05 && d > 0) { const e = .05 / d - 1; pos[k] += a * e; pos[k + 1] += b * e; pos[k + 2] += c * e; } }
  }
  // foot: where the pole stands on the raft, lean: how it was planted. The head lags behind the deck and springs back.
  function step(dt, t, raft, wind, lean) {
    raft.updateWorldMatrix(false, false); rest.set(g.position.x, g.position.y + BAR, g.position.z).applyMatrix4(raft.matrixWorld); if (!ready) prev.copy(rest);
    v.copy(rest).sub(prev).divideScalar(dt); if (!ready) speed.copy(v); q.copy(raft.quaternion).invert(); top.set(.22 * pull.x - (v.x - speed.x) / dt * .5, 0, .22 * pull.z - (v.z - speed.z) / dt * .5).applyQuaternion(q); speed.copy(v); prev.copy(rest);
    for (let n = 4, h = dt / n; n--;) { bend.vx += (top.x - 150 * bend.x - 3.4 * bend.vx) * h; bend.vz += (top.z - 150 * bend.z - 3.4 * bend.vz) * h; bend.x += bend.vx * h; bend.z += bend.vz * h; }
    g.rotation.set(lean.x + bend.z / BAR, lean.y, lean.z - bend.x / BAR); g.updateWorldMatrix(false, false);
    pins.forEach((p, i) => { was[i].copy(p); const x = (i * 2 / (NX - 1) - .5) * W * LACE; p.set(x, BAR - .035 + x * -.03, -.055).applyMatrix4(g.matrixWorld); });
    if (!ready) { for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { v.set((i / (NX - 1) - .5) * W * LACE, BAR - .035 - j * DY, -.055 - .012 * j).applyMatrix4(g.matrixWorld); pos.set([v.x, v.y, v.z], at(i, j)); } old.set(pos); pins.forEach((p, i) => was[i].copy(p)); ready = true; for (let i = 0; i < 24; i++) tick(1 / 60, t - .4 + i / 60, wind, 1); }
    const n = Math.max(1, Math.min(3, Math.round(dt * 120))); for (let i = 1; i <= n; i++) tick(dt / n, t - dt + dt * i / n, wind, i / n);
    normals(); geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
  }
  return { g, cloth, step, pull };
}
