// Every food is a loaf. The end of it is baker's square: each colour's area is that macro's share.
// The size of the square is how rich the food is (kcal per 100 g), the length you cut is the weight,
// so the volume of the piece in front of the blade is its calories.
import * as THREE from 'three';
import { renderer, run, light, matte, spring, clamp, lerp, smooth, calm, Q, $ } from './kit.js';
import { macroRects, bar, softBox, MACRO } from './shapes.js';

// Per 100 g, from the food bank inside the app (USDA FoodData Central): kcal, protein, carbs, fat.
const FOODS = [['Bread', 272, 10.8, 51.9, 2.42], ['Peanut butter', 589, 24.1, 21.6, 49.9], ['Cheddar', 408, 23.3, 2.44, 34],
  ['Chicken', 165, 31, 0, 3.57], ['Rice', 130, 2.69, 28.2, .28], ['Cucumber', 13.9, .625, 2.95, .178]];
const UNIT = 1.42 / 100, TOTAL = 200, side = k => 1.5 * Math.sqrt(k / 589);      // units per gram; whole loaf in grams; side of the square

const canvas = $('#c'), r = renderer(canvas), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 60);
const L = light(scene, { dir: [5.2, 7.5, 3.6], sun: 1.9, sky: 1.95, ground: 0xe9e2d6, size: 4.2, radius: 6, map: 1536 });
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ color: 0x3a2c1c, opacity: .3 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const mats = Object.fromEntries(Object.entries(MACRO).map(([k, c]) => [k, matte(c, { roughness: .62 })]));
const front = new THREE.Group(), back = new THREE.Group(); scene.add(front, back);
for (const g of [front, back]) for (const k of 'pcf') { const m = new THREE.Mesh(softBox(), mats[k]); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; g.add(m); }

// The blade: a baker's scraper.
const blade = new THREE.Group(), steel = new THREE.Mesh(softBox(2), new THREE.MeshStandardMaterial({ color: 0xe4e7e8, roughness: .4, metalness: 0 })),
  grip = new THREE.Mesh(softBox(5), matte(0x1b1b1d, { roughness: .5 }));
steel.frustumCulled = grip.frustumCulled = false; steel.castShadow = grip.castShadow = true; blade.add(steel, grip); scene.add(blade);

let food = 0, W = 1, H = 1, held = null;
const now = { k: spring(300), p: spring(60), c: spring(24), f: spring(16) };             // starts on the icon's own proportions
const grams = spring(100, 420, 36), gap = spring(0, 260, 15), lift = spring(7, 120, 19), turn = spring(calm ? 1 : 0, 26, 9.6);
grams.x = grams.to = 30;

function build() {
  const s = side(now.k.x), R = macroRects(now.p.x, now.c.x, now.f.x), z = -grams.x * UNIT, end = -TOTAL * UNIT, gone = now.c.x < .4;
  [...'pcf'].forEach((k, i) => { let q = R[k]; if (gone && k === 'f') q = [R.f[0], 0, R.f[2], 100];
    for (const [g, a, b] of [[front, 0, z], [back, z, end]]) { const m = g.children[i]; m.visible = !(gone && k === 'c'); bar(q, s, a, b, .045, m.geometry); } });
  const bw = s + .42, bh = s + .34, gw = bw * .82;
  steel.geometry.size(bw, bh, .022, .01, 0, bh / 2);
  grip.geometry.size(gw, .2, .15, .07, 0, bh + .07);
}
const fmt = n => Math.round(n).toLocaleString('en');
const el = Object.fromEntries(['k', 'p', 'ca', 'f', 'g'].map(k => [k, $('#' + k)])), said = {}, put = (k, v) => { if (said[k] !== v) el[k].textContent = said[k] = v; };
function words() {
  const g = Math.round(grams.x / 5) * 5, m = g / 100;
  put('k', fmt(now.k.x * m)); put('p', 'Protein ' + fmt(now.p.x * m)); put('ca', 'Carbs ' + fmt(now.c.x * m)); put('f', 'Fat ' + fmt(now.f.x * m)); put('g', g + ' g');
}
let first = true, still = '';
function choose(i) { food = i; const [, k, p, c, f] = FOODS[i]; Object.assign(now.k, { to: k }); now.p.to = p; now.c.to = c; now.f.to = f;
  if (!first) { now.k.v += 260 * (Math.random() < .5 ? 1 : -1); lift.v += 2.4; } first = false;
  [...$('#foods').children].forEach((b, j) => b.setAttribute('aria-pressed', j === i)); }
FOODS.forEach(([n], i) => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => choose(i); $('#foods').append(b); });

// ---- Cutting. Drag anywhere along the loaf; the blade goes with your finger.
const v = new THREE.Vector3(), scr = (x, y, z) => { v.set(x, y, z).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
const down = e => { if (turn.to < 1) return; canvas.setPointerCapture(e.pointerId); held = { x: e.clientX, y: e.clientY, g: grams.to }; canvas.classList.add('held'); gap.to = 0; };
const move = e => { if (!held) return; const [ax, ay] = scr(0, 0, 0), [bx, by] = scr(0, 0, -UNIT * 100), dx = bx - ax, dy = by - ay;
  grams.to = clamp(held.g + ((e.clientX - held.x) * dx + (e.clientY - held.y) * dy) / (dx * dx + dy * dy) * 100, 10, 190); };
const up = () => { if (!held) return; held = null; canvas.classList.remove('held'); grams.to = Math.round(grams.to / 5) * 5; $('#cut').value = grams.to; gap.to = 1; lift.v = -3; };
canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
$('#cut').addEventListener('input', e => { grams.to = +e.target.value; });

function open() { turn.to = 1; choose(food); setTimeout(() => { grams.to = 100; grams.k = 60; grams.c = 15; }, calm ? 0 : 1300); setTimeout(() => { if (!held) gap.to = 1; grams.k = 420; grams.c = 36; }, calm ? 0 : 2200); setTimeout(() => { document.body.classList.remove('wait'); lift.to = 0; }, calm ? 0 : 550); }
choose(0); now.k.set(420); now.p.set(60); now.c.set(23); now.f.set(6.6);
if (calm || Q.has('still')) { turn.set(1); open(); } else setTimeout(open, 450);

// The room a phone leaves between the numbers and the foods.
let top = 0, low = 1; const fit = () => { const n = W < 700; top = n ? $('.sum').getBoundingClientRect().bottom + 6 : 0; low = n ? $('nav').getBoundingClientRect().top - 6 : H; still = ''; };
document.fonts.ready.then(fit);

DEV: window.dbg = { grams, choose, gap };
run(r, {
  resize(w, h) { W = w; H = h; fit(); },
  step(dt) {
    for (const s of Object.values(now)) s.step(dt); grams.step(dt); gap.step(dt); lift.step(dt); turn.step(dt);
    // Nothing moving, nothing to draw.
    const go = [...Object.values(now), grams, gap, lift, turn].some(q => Math.abs(q.v) > .0005 || Math.abs(q.to - q.x) > .0005); if (!go && still === W + 'x' + H) return; still = go ? '' : W + 'x' + H;
    for (const k of 'pcf') now[k].x = Math.max(0, now[k].x); now.k.x = Math.max(8, now.k.x);
    build(); words();
    front.position.z = gap.x * .2; blade.position.set(0, Math.max(0, lift.x) + .002, -grams.x * UNIT + gap.x * .1);
    // Face on, it is the icon. Then the view swings round and it has a length.
    const u = turn.x, yaw = -.72 * u, pitch = .5 * u, narrow = W < 700, a = W / H;
    const mid = new THREE.Vector3(0, lerp(side(now.k.x) / 2, .5, u), lerp(0, -TOTAL * UNIT / 2, u));
    cam.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(20).add(mid); cam.lookAt(mid);
    // On a phone, fit the biggest loaf in the room between the numbers and the foods.
    const room = low - top;
    const halfW = narrow ? Math.max(1.86, 3.35 * W / room / 2) : Math.max(3.3, 2.05 * a), halfH = halfW / a, oy = (narrow ? (top + low) / H - 1 : .05) * halfH * u, ox = narrow ? 0 : -.1 * halfW * u;
    Object.assign(cam, { left: -halfW + ox, right: halfW + ox, top: halfH + oy, bottom: -halfH + oy }); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const s = side(now.k.x), [gx, gy] = scr((s + .42) / 2, s + .52 + blade.position.y, blade.position.z);
    el.g.style.transform = `translate(${gx + 14}px, ${gy - 12}px)`;
    r.render(scene, cam);
  }
});
