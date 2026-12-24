// Brandraft is a raft. The projects are what it carries: baker's loaf, an ash key for a sail, a claw hitching a ride,
// Vanquished's standard, and the tower from Reach the Princess.
// It floats for real: every part of the hull is pushed up by the water it displaces, so it rides the swell,
// sits lower where the load is, and dips where you press. The light is the sun where you are; scrolling runs the next 24 hours.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { renderer, run, matte, light, clamp, lerp, smooth, calm, Q, $ } from './kit.js';
import { ashKey, clawGroup, macroRects, bar, MACRO } from './shapes.js';
import { standard } from './standard.js';
import { tower } from './tower.js';
import { sky } from './sky.js';
/* global PREFETCH: { project: [urls] }, written in by build.mjs */

const canvas = $('#c'), r = renderer(canvas), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(22, 1, .1, 90);
const L = light(scene, { size: 3.1, radius: 4, map: 1024 });

// ---- Water: four swells. The same sum lifts the raft here and the surface in the shader.
const SWELL = [[.62, .35, .075, .95], [-.38, .9, .05, 1.25], [1.7, -.8, .018, 1.9], [.5, 2.3, .014, 2.35]];                  // kx, kz, height, speed
const water = (x, z, t) => SWELL.reduce((a, [kx, kz, h, w]) => a + h * Math.sin(kx * x + kz * z + w * t), 0);
const sea = new THREE.ShaderMaterial({ transparent: false, uniforms: { t: { value: 0 }, bg: { value: new THREE.Color() }, deep: { value: new THREE.Color() }, line: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(0, 1, 0) }, raft: { value: new THREE.Vector4() }, dim: { value: 1 }, ring: { value: new THREE.Vector4(0, 0, -9, 0) } },
  vertexShader: `uniform float t; varying vec3 w; varying vec3 n; varying float far;
    void main(){ vec3 p = position; float h=0., dx=0., dz=0.; ${SWELL.map(([kx, kz, h, w]) => `{ float a = ${kx.toFixed(3)}*p.x + ${kz.toFixed(3)}*p.z + ${w.toFixed(3)}*t; h += ${h.toFixed(4)}*sin(a); float c = ${h.toFixed(4)}*cos(a); dx += c*${kx.toFixed(3)}; dz += c*${kz.toFixed(3)}; }`).join('')}
      p.y += h; n = normalize(vec3(-dx, 1., -dz)); w = p; vec4 v = modelViewMatrix * vec4(p, 1.); far = length(p.xz); gl_Position = projectionMatrix * v; }`,
  fragmentShader: `uniform vec3 bg, deep, line, sun; uniform vec4 raft, ring; uniform float dim, t; varying vec3 w; varying vec3 n; varying float far;
    float box(vec2 p, vec2 b){ vec2 d = abs(p) - b; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
    void main(){ vec3 N = normalize(n); float lit = clamp(.5 + 3.4 * dot(N.xz, normalize(sun.xz + 1e-4)), 0., 1.);
      vec3 c = mix(deep, bg, .35 + .5 * lit);
      float s = w.z * 2.6, f = fwidth(s), g = abs(fract(s - .5) - .5) / f; c = mix(c, line, (1. - smoothstep(.55, 1.5, g)) * .55 * (1. - smoothstep(.15, .6, f)));       // hairlines, as in the claw's icon
      vec2 off = sun.xz / max(sun.y, .22) * .24; vec2 q = w.xz + off; float C = cos(raft.z), S = sin(raft.z); q = mat2(C, S, -S, C) * q;
      c *= 1. - .34 * dim * (1. - smoothstep(-.12, .34, box(q, raft.xy)));                                                                                              // the raft's shade
      float age = t - ring.z, d = length(w.xz - ring.xy); c = mix(c, line, exp(-pow((d - age * 1.1) * 9., 2.)) * exp(-age * 1.7) * .8 * step(0., age));
      c = mix(c, bg, smoothstep(5., 17., far)); gl_FragColor = vec4(c, 1.); 
      #include <colorspace_fragment>
    }` });
const surf = new THREE.PlaneGeometry(60, 60, 120, 120).rotateX(-Math.PI / 2); const seaM = new THREE.Mesh(surf, sea); seaM.frustumCulled = false; scene.add(seaM);

// ---- The raft: six planks on two beams.
const LX = 1.55, LZ = 1.02, raft = new THREE.Group(); scene.add(raft);
const wood = [0xdccba6, 0xd3c098, 0xe0d1ae, 0xd6c49e, 0xdac8a2, 0xcfbb92].map(c => matte(c, { roughness: .85 }));
const cast = (m, on = raft) => { m.castShadow = m.receiveShadow = true; on.add(m); return m; };
for (let i = 0; i < 6; i++) { const m = cast(new THREE.Mesh(new RoundedBoxGeometry(LX * 2 + [.06, -.1, .02, .12, -.04, .05][i], .13, .322, 4, .05), wood[i])); m.position.set([.03, -.05, .06, -.02, .04, -.03][i], 0, -LZ + .17 + i * .34); }
for (const x of [-1.05, 1.05]) cast(new THREE.Mesh(new RoundedBoxGeometry(.2, .14, LZ * 2 + .16, 3, .05), wood[5])).position.set(x, -.125, 0);

const THINGS = {};
{ // baker's loaf, end to you
  const g = new THREE.Group(), R = macroRects(60, 23, 6.6); for (const k of 'pcf') cast(new THREE.Mesh(bar(R[k], .82, .5, -.5, .045), matte(MACRO[k], { roughness: .62 })), g);
  g.position.set(-.72, .065, .18); g.rotation.y = .16; raft.add(g); THINGS.baker = { g, bg: '#F5F5F4' };
}
const sailMat = matte(0x26231f, { roughness: .6 });
{ // the ash key, planted point down
  const g = new THREE.Group(), m = cast(new THREE.Mesh(ashKey(36), sailMat), g); m.scale.set(3.3, 2.75, 2.6); m.position.y = 2.75 * .3 - .12; g.position.set(.04, 0, -.42); g.rotation.set(0, .22, -.05); raft.add(g); THINGS.ash = { g, bg: '#211f1c' };
}
{ // the claw, up out of the water and holding on to the edge
  const g = new THREE.Group(), c = clawGroup(matte(0xC85636, { roughness: .5 })); c.scale.setScalar(1.32); c.position.set(0, .02, 0); g.add(c); g.position.set(1.2, .665, .5); g.rotation.set(-.12, -.42, -.2); raft.add(g); THINGS.loopsters = { g, claw: c, bg: '#C7D8D6' };
}
// The standard, planted behind the loaf. The wind that raises the first swell is the wind in its cloth.
const flag = standard(), LEAN = { x: -.02, y: -.42, z: .005 }, WIND = { x: -SWELL[0][0] / .712, z: -SWELL[0][1] / .712, on: calm ? 0 : 1, gust: t => 1.15 + WIND.on * (.34 * Math.sin(.83 * t) + .26 * Math.sin(1.94 * t + 1)) };
flag.g.position.set(-1.17, .06, -.74); flag.g.rotation.set(LEAN.x, LEAN.y, LEAN.z); raft.add(flag.g); THINGS.vanquished = { g: flag.g, bg: '#000', up: 1.5 };
// The tower, between the key and the claw.
const keep = tower(); keep.g.position.set(.85, .06, -.6); keep.g.rotation.y = -.34; raft.add(keep.g); THINGS.princess = { g: keep.g, bg: '#8fc1a9', up: 1 };
for (const [k, th] of Object.entries(THINGS)) { th.el = $('#t-' + k); th.y0 = th.g.position.y; th.hop = 0; th.vh = 0; th.g.traverse(o => { o.userData.k = k; }); }
// A sparse outline of each thing, so its name can sit just clear of it.
raft.updateMatrixWorld(true); for (const th of Object.values(THINGS)) { const inv = th.g.matrixWorld.clone().invert(); th.pts = []; th.g.traverse(o => { if (!o.isMesh || o === flag.cloth) return; const P = o.geometry.attributes.position, m = inv.clone().multiply(o.matrixWorld), n = Math.max(1, P.count / 40 | 0); for (let i = 0; i < P.count; i += n) th.pts.push(new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(m)); }); }

// ---- Floating. Points under the hull, each pushed up by its own depth; loads where the things stand.
const PTS = []; for (const x of [-1, -.33, .33, 1]) for (const z of [-1, 0, 1]) PTS.push([x * LX, z * LZ]);
const LOAD = [[-.72, .18, .34], [.04, -.42, .16], [1.2, .62, .2], [-1.17, -.74, .08], [.85, -.6, .14]], M = 1, ALL = LOAD.reduce((a, l) => a + l[2], M), G = 9.8, IX = .42, IZ = .85, K = ALL * G / PTS.length / .13;
const B = { y: .05, vy: 0, rx: 0, wx: 0, rz: 0, wz: 0 }; let press = null;
function float(h, t) {
  let F = -M * G, TX = 0, TZ = 0; const push = (x, z, f) => { F += f; TX -= z * f; TZ += x * f; };
  for (const [x, z, m] of LOAD) push(x, z, -m * G);
  for (const [x, z] of PTS) { const y = B.y - .19 - Math.sin(B.rx) * z + Math.sin(B.rz) * x, d = water(x * cs - -z * sn, z * cs - x * sn, t) - y, v = B.vy - B.wx * z + B.wz * x; if (d > 0) push(x, z, K * Math.min(d, .4) - v * .95); }
  if (press) push(press.x, press.z, -5.2);
  B.vy += F / ALL * h; B.y += B.vy * h; B.wx += TX / IX * h * .5; B.wz += TZ / IZ * h * .5; B.wx *= 1 - .8 * h; B.wz *= 1 - .8 * h; B.rx += B.wx * h; B.rz += B.wz * h;
}
let yaw = .34, vyaw = 0, cs = Math.cos(yaw), sn = Math.sin(yaw);

// ---- Light by the hour.
const STOPS = [[-14, '#141f22', '#0c1517', '#5d7a7c', '#e6ece9'], [-6, '#33464f', '#22323a', '#8aa5a9', '#f0efe9'], [-1, '#c9a594', '#8d7a7a', '#f3ddcf', '#2a1f1c'], [5, '#e3cfb6', '#b9b3a2', '#fff3e2', '#241d16'], [16, '#C7D8D6', '#a9c0be', '#ffffff', '#172426'], [90, '#C7D8D6', '#a5bfbd', '#ffffff', '#172426']];
const col = new THREE.Color(), col2 = new THREE.Color(), pick = (alt, k) => { let i = 1; while (i < STOPS.length - 1 && alt > STOPS[i][0]) i++; const a = STOPS[i - 1], b = STOPS[i], u = clamp((alt - a[0]) / (b[0] - a[0])); return col.set(a[k]).clone().lerp(col2.set(b[k]), u); };
let hours = 0;
function daylight() {
  const when = Q.has('h') ? new Date().setHours(+Q.get('h'), 0, 0, 0) + hours * 36e5 : Date.now() + hours * 36e5, { sun, moon } = sky(when), day = smooth((sun.alt + 5) / 13), src = sun.alt > -2 ? sun : moon, alt = Math.max(24, Math.min(62, src.alt)) * Math.PI / 180;
  const bg = pick(sun.alt, 1), u = sea.uniforms; u.bg.value.copy(bg); u.deep.value.copy(pick(sun.alt, 2)); u.line.value.copy(pick(sun.alt, 3)); const ink = pick(sun.alt, 4), css = document.documentElement.style;
  // South is towards you: the sun comes round from the left in the morning to the right in the evening.
  L.sun.position.set(-Math.sin(src.az) * -1 * Math.cos(alt), Math.sin(alt), Math.abs(Math.cos(src.az)) * Math.cos(alt) + .35).multiplyScalar(9); u.sun.value.copy(L.sun.position).normalize();
  L.sun.intensity = lerp(2.3, 2.2, day); L.sun.color.set('#dde6ea').lerp(col2.set(sun.alt < 12 ? '#ffd9b4' : '#ffffff'), day); L.hemi.intensity = lerp(1.7, 1.75, day); L.hemi.color.set('#b4c6cc').lerp(col2.set('#ffffff'), day); L.hemi.groundColor.copy(bg).lerp(col2.set('#ffffff'), .25 * day); u.dim.value = lerp(.6, 1, day);
  sailMat.color.set('#ebe3d3').lerp(col2.set('#26231f'), smooth((sun.alt + 3) / 5)); r.setClearColor(bg);
  css.setProperty('--bg', '#' + bg.getHexString()); css.setProperty('--ink', '#' + ink.getHexString()); css.setProperty('--soft', '#' + ink.clone().lerp(bg, .3).getHexString());
  $('#clock').textContent = new Date(when).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
const scrolled = () => { hours = 24 * clamp(scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)); daylight(); };
addEventListener('scroll', scrolled, { passive: true }); setInterval(daylight, 3e4); scrolled(); $('#clock').onclick = () => scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });

// ---- Hands. Press the raft and it dips there; drag to turn it; tap a thing to go in.
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), v = new THREE.Vector3(); let W = 1, H = 1, turn = null, hot = null, leaving = null;
const hit = e => { ndc.set(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2); ray.setFromCamera(ndc, cam); const h = ray.intersectObject(raft, true)[0]; return h && { k: h.object.userData.k, p: raft.worldToLocal(h.point.clone()) }; };
const seaAt = e => { ndc.set(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2); ray.setFromCamera(ndc, cam); const o = ray.ray.origin, d = ray.ray.direction; return d.y < 0 ? o.clone().addScaledVector(d, -o.y / d.y) : null; };
canvas.addEventListener('pointerdown', e => { const h = hit(e); if (h?.k) warm(h.k); turn = { x: e.clientX, far: 0, k: h?.k, yaw, last: e.clientX }; canvas.classList.add('held'); if (h) press = { x: clamp(h.p.x, -LX, LX), z: clamp(h.p.z, -LZ, LZ) }; else { const p = seaAt(e); if (p) sea.uniforms.ring.value.set(p.x, p.z, sea.uniforms.t.value, 0); } });
addEventListener('pointermove', e => { if (turn) { turn.far = Math.max(turn.far, Math.abs(e.clientX - turn.x)); const dx = e.clientX - turn.last; turn.last = e.clientX; if (turn.far > 6) { yaw += dx / W * 3.4; vyaw = dx / W * 90; } return; }
  if (e.pointerType === 'mouse') { const h = e.target === canvas ? hit(e) : null; over(h?.k || e.target.closest?.('.tag')?.id.slice(2)); canvas.classList.toggle('link', !!h?.k); } });
// Fetch a page's files before it's opened: the one under your finger first, the rest once this page has settled. The games are whole sites of their own, so only their connection is opened early.
const tcp = {};
const warm = k => { if (!(k in PREFETCH) && !tcp[k]) { const l = tcp[k] = document.createElement('link'); l.rel = 'preconnect'; l.href = THINGS[k].el.href; document.head.append(l); } for (const u of PREFETCH[k] || []) fetch(u, { priority: 'low' }).catch(() => {}); if (k in PREFETCH) PREFETCH[k] = null; };
if (!navigator.connection?.saveData) setTimeout(() => (window.requestIdleCallback || setTimeout)(() => Object.keys(PREFETCH).forEach(warm)), 1800);
const lift = e => { if (!turn) return; const q = turn; turn = null; press = null; canvas.classList.remove('held'); if (e.type === 'pointerup' && q.far < 7 && q.k) enter(q.k); };
addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
function over(k) { if (k === hot) return; hot = k; if (k) warm(k); for (const [n, th] of Object.entries(THINGS)) { th.el.classList.toggle('on', n === k); if (n === k) { th.vh = 1.15; if (th.claw) snap = 1; } } }
function enter(k) { if (leaving) return; leaving = { k, t: 0 }; $('#go').style.background = THINGS[k].bg; if (k === 'loopsters') snap = 1; setTimeout(() => $('#go').classList.add('on'), calm ? 0 : 130); setTimeout(() => { location.href = THINGS[k].el.getAttribute('href'); }, calm ? 60 : 480); }
for (const [k, th] of Object.entries(THINGS)) th.el.addEventListener('click', e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); enter(k); });
addEventListener('pageshow', () => { leaving = null; $('#go').classList.remove('on'); });

let snap = 0, jaw = .1, nextSnap = 3, acc = 0; const eye = new THREE.Vector3(), aim = new THREE.Vector3(), eul = new THREE.Euler(0, 0, 0, 'YXZ');
for (let i = 0; i < 1500; i++) float(1 / 240, i / 240 - 6.25);
DEV: window.dbg = { B, raft, THINGS, flag, keep, enter, set yaw(v) { yaw = v; } };
run(r, {
  resize(w, h) { W = w; H = h; cam.aspect = w / h; cam.updateProjectionMatrix(); },
  step(dt, t0) {
    const t = calm ? 0 : t0; sea.uniforms.t.value = t; if (!turn) { yaw += vyaw * dt * .6; vyaw *= Math.exp(-dt * 2.2); yaw += (.34 + Math.sin(t * .13) * .1 - yaw) * (1 - Math.exp(-dt * .35)); } cs = Math.cos(yaw); sn = Math.sin(yaw);
    acc = Math.min(acc + dt, .05); while (acc > 1 / 240) { float(1 / 240, t); acc -= 1 / 240; }
    raft.position.y = B.y; eul.set(B.rx, yaw, B.rz); raft.quaternion.setFromEuler(eul); sea.uniforms.raft.value.set(LX, LZ, yaw, 0);
    for (const th of Object.values(THINGS)) { th.vh -= 9 * dt; th.hop += th.vh * dt; if (th.hop < 0) { if (th.vh < -.6) B.vy -= .06; th.hop = 0; th.vh = 0; } th.g.position.y = th.y0 + (th.claw ? th.hop * .3 : th.hop); }
    flag.step(dt, t, raft, WIND, LEAN); keep.step(dt);
    // The claw flexes now and then.
    if (t > nextSnap) { snap = 1; nextSnap = t + 4 + Math.random() * 5; } snap = Math.max(0, snap - dt * 2.1); jaw = snap > .45 ? lerp(jaw, .55, 1 - Math.exp(-dt * 12)) : lerp(jaw, .06, 1 - Math.exp(-dt * 34)); THINGS.loopsters.claw.open(jaw);
    // Look down on it a little; further back on a phone. Leaving, go in.
    const a = W / H, back = Math.max(13.2, 10.9 / a); eye.set(0, back * .36, back * .933); aim.set(0, lerp(.35, .92, smooth((a - .56) / .1)), 0);   // lower in the frame when it's squat, so the standard clears the header
    if (leaving) { leaving.t += dt; const u = smooth(leaving.t / .55); THINGS[leaving.k].g.getWorldPosition(v); v.y += THINGS[leaving.k].up || .4; aim.lerp(v, smooth(u * 1.6)); eye.lerp(v, u * .8); }
    cam.position.copy(eye); cam.lookAt(aim); raft.updateMatrixWorld(true); cam.updateMatrixWorld();
    for (const [k, th] of Object.entries(THINGS)) { let x0 = 1e9, x1 = -1e9, y0 = 1e9; for (const p of th.pts) { v.copy(p).applyMatrix4(th.g.matrixWorld).project(cam); const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); }
      const w = th.w ||= th.el.offsetWidth - 24, tall = th.h ||= th.el.offsetHeight - 24, low = k === 'vanquished' && a > .8 && H < 760, x = (x0 + x1) / 2 - (low ? w + 18 : w / 2), y = low ? y0 : Math.max(8, y0 - 15 - tall);
      th.x0 = x0; th.x1 = x1; const { ash, princess } = THINGS, past = k === 'princess' ? ash.x1 + 8 - x : k === 'loopsters' && princess.x1 ? princess.x1 + 8 - x : 0, short = k === 'baker' && ash.x0 ? ash.x0 - 8 - w - x : 0, nudge = (Math.max(0, past) + Math.min(0, short)) * smooth(1 - Math.abs(yaw - .34) / .8);   // clear of the neighbour, as long as the raft faces you   // no room above the spearhead on a low screen: beside it
      th.el.style.transform = `translate(${clamp(x + nudge, 16, W - w - 16).toFixed(1)}px, ${y.toFixed(1)}px)`; th.el.style.opacity = leaving ? 0 : 1; }
    r.render(scene, cam);
  }
});
