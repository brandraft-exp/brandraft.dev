// Every app and setting on a stock Mac is a key hanging on the ash tree. Type, and Ash's own search decides:
// what doesn't match lets go and spins down, the way ash keys do. What's left is the answer.
import './ash-data.js';
import './ash-engine.js';
import * as THREE from 'three';
import { renderer, run, light, matte, clamp, lerp, smooth, calm, $ } from './kit.js';
import { ashKey } from './shapes.js';

const canvas = $('#c'), r = renderer(canvas), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 80);
scene.fog = new THREE.Fog(0x211f1c, 11, 25); cam.position.set(0, 0, 12);
light(scene, { dir: [-5, 6, 6], sun: 2.2, sky: 1.05, top: 0xfff3e0, ground: 0x4a3a2c }); r.shadowMap.enabled = false;
const N = ASH_CATALOG.length, keys = new THREE.InstancedMesh(ashKey(14), matte(0xebe3d3, { roughness: .58 }), N); keys.frustumCulled = false; scene.add(keys);
const rnd = s => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ---- Each key: where it hangs, and what it's doing. hang | fall | gone | row
const S = Array.from({ length: N }, (_, i) => ({ i, u: rnd(i + 1), v: rnd(i + 77.3), w: rnd(i + 191.9), mode: 'hang', delay: 0, p: new THREE.Vector3(), vel: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1, spin: 0, om: 0, cone: 0, home: new THREE.Vector3(), size: 1, a: 0, av: 0 }));
let W = 1, H = 1, half = { w: 1, h: 1 }, wind = 0, mx = 0;
const halfAt = z => { const h = Math.tan(cam.fov / 2 * Math.PI / 180) * (cam.position.z - z); return [h * W / H, h]; };
function plant() {
  // Hung in bunches through the whole depth of the tree, thinner in the middle where the words go.
  for (const k of S) { const z = lerp(1.4, -11, Math.pow(k.w, .8)), [hw, hh] = halfAt(z), n = k.i / N * 19 | 0, bx = rnd(n + 9.1) * 2 - 1, by = rnd(n + 41.7) * 2 - 1;
    let x = clamp(bx * .92 + (k.u - .5) * .5, -1.04, 1.04), y = clamp(by * .8 + (k.v - .5) * .62 + .1, -.62, 1);
    if (W > 700) { if (Math.abs(x) < .5 && y > -.5 && y < .62) x = (x < 0 ? -1 : 1) * (.52 + Math.abs(x) * .9); } else if (y > .35 && y < .82) y = lerp(-.6, .35, k.v);
    k.home.set(x * hw, y * hh, z); k.size = W > 700 ? 1.5 : 1.25; if (k.mode === 'hang') { k.p.copy(k.home); k.s = k.size; } }
}

// ---- What Ash finds.
const input = $('#q'), list = $('#rows'); let rows = [], sel = 0;
const DO = { app: 'Open in Ash', pane: 'Open in Ash', calc: 'Copy', web: 'Open', search: 'Search' };
function find() {
  const q = input.value.trim(); rows = q ? AshEngine.results(q).slice(0, W < 700 ? 6 : 8) : []; sel = 0; draw();
  cancelAnimationFrame(find.next); find.next = requestAnimationFrame(() => sort(q)); }                    // the words answer at once, the keys on the next frame
function sort(q) {
  const keep = q ? new Set(AshEngine.rank(q, 200).map(m => m.i)) : null, shown = new Map(rows.map((x, j) => [x.icon, j]));
  S.forEach(k => { const row = q ? shown.get(k.i) : undefined, stay = !keep || keep.has(k.i);
    if (row !== undefined) { k.row = row; if (k.mode !== 'row') { if (k.mode === 'gone') k.p.set(k.home.x, halfAt(k.home.z)[1] + 1, k.home.z); k.mode = 'row'; k.vel.set(0, 0, 0); } }
    else if (stay) { if (k.mode === 'gone') { k.p.set(k.home.x, halfAt(k.home.z)[1] + 1.5 + k.u, k.home.z); k.q.identity(); } if (k.mode !== 'hang') { k.mode = 'hang'; k.vel.set(0, 0, 0); k.delay = k.v * .22; } }
    else if (k.mode === 'hang' || k.mode === 'row') { k.mode = 'fall'; k.delay = k.u * .16; k.vel.set((k.v - .5) * .5, 0, 0); k.om = k.cone = 0; k.spin = k.w * 6.28; } });
}
function draw() { list.innerHTML = ''; rows.forEach((x, j) => { const li = document.createElement('li'), b = document.createElement('b'), a = document.createElement('span'); li.role = 'option'; li.setAttribute('aria-selected', j === sel); if (j === sel) li.className = 'on'; if (x.icon === undefined) li.classList.add('none');
  b.textContent = x.title; a.textContent = DO[x.kind] + '  ↩'; li.append(b, a); li.onpointerdown = e => e.preventDefault(); li.onclick = () => { sel = j; draw(); go(); }; li.onpointermove = () => { if (sel !== j) { sel = j; mark(); } }; list.append(li); }); }
const mark = () => [...list.children].forEach((li, j) => { li.classList.toggle('on', j === sel); li.setAttribute('aria-selected', j === sel); });
const copy = async (t, el, said) => { try { await navigator.clipboard.writeText(t); } catch { const x = document.createElement('textarea'); x.value = t; document.body.append(x); x.select(); document.execCommand('copy'); x.remove(); } const was = el.textContent; el.textContent = said; setTimeout(() => { el.textContent = was; }, 1400); };
function go() { const x = rows[sel]; if (!x) return;
  if (x.kind === 'calc') return copy(x.title, list.children[sel].lastChild, 'Copied');
  if (x.kind === 'web') return open(x.url, '_blank', 'noopener');
  if (x.kind === 'search') return open('https://www.google.com/search?q=' + encodeURIComponent(x.query), '_blank', 'noopener');
  // An app: this page can't open it, Ash can. The key flies, and Download lights up.
  const k = S[x.icon]; k.mode = 'fly'; k.vel.set(0, 5, 2); const d = $('#dl'); d.classList.add('hot'); setTimeout(() => d.classList.remove('hot'), 1100); input.value = ''; input.blur(); setTimeout(find, 260); }
input.addEventListener('input', find); setTimeout(() => ['a', 'xqz', '1+1'].forEach(q => AshEngine.results(q)), 300);      // index built before the first key
input.addEventListener('keydown', e => { if (e.isComposing) return; const n = rows.length; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (n) { sel = (sel + (e.key === 'ArrowDown' ? 1 : n - 1)) % n; mark(); } } else if (e.key === 'Enter') go(); else if (e.key === 'Escape') { input.value = ''; find(); } });
input.addEventListener('focus', () => document.body.classList.add('typing')); input.addEventListener('blur', () => document.body.classList.remove('typing'));
if (matchMedia('(hover: hover)').matches) input.focus();
{ addEventListener('keydown', e => { if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && document.activeElement !== input) input.focus(); }); }
$('#brew').onclick = e => copy('brew install --cask brandraft/tap/ash', e.currentTarget, 'Copied');
addEventListener('pointermove', e => { wind += clamp((e.clientX - mx) / W * 5, -1, 1); mx = e.clientX; });
canvas.addEventListener('pointerdown', e => { mx = e.clientX; });

// ---- Hanging, spinning, landing.
const m4 = new THREE.Matrix4(), sc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), a = new THREE.Quaternion(), b = new THREE.Quaternion(), to = new THREE.Vector3();
function step(dt, t) {
  wind *= Math.exp(-dt * 1.6);
  for (const k of S) {
    if (k.mode === 'hang') {
      if (k.delay > 0) k.delay -= dt; else { const f = 1 - Math.exp(-dt * 7); to.copy(k.home); if (rows.length) to.z -= 7; k.p.lerp(to, f); k.s = lerp(k.s, k.size, f); }
      // A pendulum on its stalk, pushed by the breeze and by your pointer.
      const push = calm ? 0 : wind * 5 + Math.sin(t * .8 + k.home.x * .5) * .5; k.av += (-k.a * 11 - k.av * .9 + push * (.6 + k.u * .6)) * dt; k.a += k.av * dt;
      a.setFromAxisAngle(Z, k.a); b.setFromAxisAngle(Y, (k.u - .5) * 2 + k.a * .8); a.multiply(b); k.q.slerp(a, 1 - Math.exp(-dt * 9));
    } else if (k.mode === 'row') {
      const li = list.children[k.row]; if (!li) continue; const B = li.getBoundingClientRect(), z = 2, [hw, hh] = halfAt(z), s = 34 / H * 2 * hh;
      to.set(((B.left + 15) / W * 2 - 1) * hw, (1 - (B.top + B.height / 2) / H * 2) * hh - s * .2, z); const f = 1 - Math.exp(-dt * 13); k.p.lerp(to, f); k.s = lerp(k.s, s, f);
      a.setFromAxisAngle(Z, k.row === sel ? 0 : -.0); b.setFromAxisAngle(Y, k.row === sel && !calm ? t * 3.2 : .5); a.multiply(b); k.q.slerp(a, k.row === sel ? 1 - Math.exp(-dt * 12) : f);
    } else if (k.mode === 'fall') {
      if ((k.delay -= dt) > 0) continue;
      // Autorotation: a moment of dropping, then the wing bites, it cones out flat and rides its own spin.
      k.cone = Math.min(1, k.cone + dt * 2.6); k.om = lerp(k.om, 17 + k.u * 5, 1 - Math.exp(-dt * 3.4)); k.spin += k.om * dt * (k.u < .5 ? -1 : 1);
      const vt = -lerp(9, 4.6 + k.v * 1.6, smooth(k.cone)); k.vel.y += (vt - k.vel.y) * (1 - Math.exp(-dt * 3.2));
      k.p.addScaledVector(k.vel, dt); k.p.x += Math.cos(k.spin) * .35 * k.cone * dt; k.p.z += Math.sin(k.spin) * .35 * k.cone * dt;
      a.setFromAxisAngle(Y, k.spin); b.setFromAxisAngle(Z, smooth(k.cone) * 1.24); a.multiply(b); b.setFromAxisAngle(Y, .5 * k.cone); a.multiply(b); k.q.slerp(a, clamp(k.cone * 1.6));
      if (k.p.y < -halfAt(k.p.z)[1] - 1.6) { k.mode = 'gone'; k.s = 0; }
    } else if (k.mode === 'fly') { k.vel.y += 60 * dt; k.p.addScaledVector(k.vel, dt); k.s *= 1 + dt * 2; }
    if (k.mode !== 'gone' && !(k.s > 0)) k.s = k.size;
    keys.setMatrixAt(k.i, m4.compose(k.p, k.q, sc.setScalar(k.mode === 'gone' ? 0 : k.s)));
  }
  keys.instanceMatrix.needsUpdate = true; r.render(scene, cam);
}
DEV: window.dbg = { S, find, get modes() { return S.reduce((o, k) => (o[k.mode] = (o[k.mode] || 0) + 1, o), {}); } };
run(r, { resize(w, h) { W = w; H = h; cam.aspect = w / h; cam.updateProjectionMatrix(); plant(); }, step });
