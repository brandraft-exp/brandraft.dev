import * as THREE from 'three';
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const Q = new URLSearchParams(location.search);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, u) => a + (b - a) * u;
export const smooth = u => { u = clamp(u); return u * u * (3 - 2 * u); };
export const $ = s => document.querySelector(s);

// A damped spring: s.x follows s.to.
export const spring = (x, k = 170, c = 22) => ({ x, v: 0, to: x, k, c,
  step(dt) { for (let n = Math.ceil(dt / .008), h = dt / n; n--;) { this.v += ((this.to - this.x) * this.k - this.v * this.c) * h; this.x += this.v * h; } return this.x; },
  set(x) { this.x = this.to = x; this.v = 0; } });

export function renderer(canvas) {
  let r; try { r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { document.documentElement.classList.add('flat'); document.body.classList.remove('wait'); throw e; }     // no WebGL: the names, links and downloads still stand
  r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.VSMShadowMap;
  return r;
}
// Run step(dt, t) every frame while the tab is visible; resize(w, h) when the window changes.
export function run(r, { step, resize }) {
  let cap = Math.min(devicePixelRatio || 1, 2), w = 0, h = 0, prev = 0, t = 0;
  const size = () => { const e = r.domElement, W = e.clientWidth, H = e.clientHeight; if (W === w && H === h) return; w = W; h = H; r.setPixelRatio(cap); r.setSize(w, h, false); resize(w, h); };
  // If the device can't keep up, draw fewer pixels. If that doesn't help, the pixels weren't the problem: put them back.
  let n = -30, sum = 0, was = 0, settled = false;
  const pace = ms => { if (settled || ms > 200 || ++n <= 0) return; sum += ms; if (n < 60) return; const avg = sum / n; n = -10; sum = 0;
    if (was && avg > was * .88) { cap /= .75; settled = true; } else if (avg > 21 && cap > 1) { was = avg; cap = Math.max(1, cap * .75); } else { settled = avg <= 21 || cap <= 1; return; }
    w = 0; };
  const frame = now => { const ms = now - prev; pace(ms); size(); const dt = Math.min(.05, ms / 1000 || .016); prev = now; t += dt; step(dt, t); requestAnimationFrame(frame); };
  size(); requestAnimationFrame(frame);
}
export function light(scene, { dir = [-3, 6, 4], sun = 2.3, sky = 1.5, top = 0xffffff, ground = 0xd8d2c6, size = 4, radius = 7, map = 1024 } = {}) {
  const hemi = new THREE.HemisphereLight(top, ground, sky), d = new THREE.DirectionalLight(0xffffff, sun);
  d.position.set(...dir); d.castShadow = true; d.shadow.mapSize.set(map, map); d.shadow.radius = radius; d.shadow.blurSamples = 8; d.shadow.bias = -.0004; d.shadow.normalBias = .02;
  Object.assign(d.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: .1, far: 30 });
  scene.add(hemi, d, d.target); return { hemi, sun: d };
}
export const matte = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .72, metalness: 0, ...o });
