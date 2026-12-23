// A claw holds out today's front page of Lobsters. Read it, tap a story, or pull the page off: it hands you the next.
// The page is a real sheet: a lattice of points held apart by their distances, hanging in slow water from the claw.
import * as THREE from 'three';
import { renderer, run, light, matte, spring, clamp, lerp, smooth, calm, Q, $ } from './kit.js';
import { clawGroup } from './shapes.js';

const canvas = $('#c'), r = renderer(canvas), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, .1, 60);
light(scene, { dir: [-3.4, 5.4, 6.5], sun: 1.55, sky: 2.05, ground: 0xdfe6e2, size: 4, radius: 6, map: 512 });
const wall = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ color: 0x24484a, opacity: .2 })); wall.position.z = -1.1; wall.receiveShadow = true; scene.add(wall);
const PAPERS = [['#F5F1E8', '#1F1E1C'], ['#F4ECD8', '#2B2219'], ['#F2F4F8', '#19202C'], ['#161513', '#ECE7DE'], ['#FFFFFF', '#111111']];   // the app's own papers

// ---- The sheet.
const SW = 2, SH = 2.86, NX = 19, NY = 27, DX = SW / (NX - 1), DY = SH / (NY - 1), N = NX * NY;
const pos = new Float32Array(N * 3), old = new Float32Array(N * 3), pin = new Uint8Array(N), at = (i, j) => j * NX + i;
const geo = new THREE.PlaneGeometry(SW, SH, NX - 1, NY - 1); geo.attributes.position.array = pos; geo.attributes.position.usage = THREE.DynamicDrawUsage;
const tex = document.createElement('canvas'); tex.width = 1400; tex.height = 2002; const g = tex.getContext('2d');
const map = new THREE.CanvasTexture(tex); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = r.capabilities.getMaxAnisotropy();
const sheet = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: .95, shadowSide: THREE.DoubleSide })); sheet.castShadow = true; sheet.receiveShadow = false; sheet.frustumCulled = false; scene.add(sheet);
const LINKS = [];
for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
  const link = (a, b, k) => { if (a < NX && b < NY && a >= 0) LINKS.push([at(i, j), at(a, b), Math.hypot((a - i) * DX, (b - j) * DY), k]); };
  link(i + 1, j, 1); link(i, j + 1, 1); link(i + 1, j + 1, .7); link(i - 1, j + 1, .7); link(i + 2, j, .8); link(i, j + 2, .8); link(i + 5, j, .85); link(i, j + 5, .7); link(i + 9, j, .8);   // near, diagonal, and the long ones that make it paper, not cloth
}
const NL = LINKS.length, LA = Int32Array.from(LINKS, l => l[0] * 3), LB = Int32Array.from(LINKS, l => l[1] * 3), LL = Float64Array.from(LINKS, l => l[2]), LS = Float64Array.from(LINKS, l => l[3]), WA = new Float64Array(NL), WB = new Float64Array(NL); let held = null;
const MID = (NX - 1) / 2; for (let i = MID - 2; i <= MID + 2; i++) for (let j = 0; j < 2; j++) pin[at(i, j)] = 1;

// ---- The claw comes down from above, its short finger behind the page.
const claw = clawGroup(matte(0xC85636, { roughness: .5 })), arm = new THREE.Group(); arm.add(claw);
claw.rotation.set(0, 0, Math.PI - .16); claw.scale.setScalar(1.18); claw.position.set(.1, .5, 0); arm.rotation.y = -.62; scene.add(arm);
const stem = new THREE.Mesh(new THREE.CylinderGeometry(.052, .075, 6, 20), matte(0x8c3a24)); stem.position.set(.2, 4.02, 0); stem.castShadow = true; arm.add(stem);

const TOP = SH / 2 - .06, hand = { x: 0, y: spring(3.2, 34, 9.5), jaw: spring(.5, 260, 20) };
let holding = false, grab = null, stories = [], page = 0, rows = [], phase = 'come', wait = 0, live = false;
const target = [0, 0, 0];

function hang() { for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const k = at(i, j) * 3; pos[k] = old[k] = (i - MID) * DX; pos[k + 1] = old[k + 1] = hand.y.x + TOP - j * DY; pos[k + 2] = .05 * Math.sin(j * .3) * j / NY; old[k + 2] = pos[k + 2] - .004 * j / NY; } holding = true; }

// ---- Printing. Six stories a page, set the way the app sets them.
const per = 6, pages = () => Math.max(1, Math.min(4, Math.ceil(stories.length / per)));
function wrap(t, w) { const out = ['']; for (const word of t.split(' ')) { const s = out.at(-1) ? out.at(-1) + ' ' + word : word; if (g.measureText(s).width > w && out.at(-1)) out.push(word); else out[out.length - 1] = s; } return out; }
function print() {
  const [paper, ink] = PAPERS[page % PAPERS.length], X = 84, W = 1400 - 2 * X, soft = a => { g.globalAlpha = a; }; rows = [];
  g.globalAlpha = 1; g.fillStyle = paper; g.fillRect(0, 0, 1400, 2002); g.fillStyle = ink; g.textBaseline = 'alphabetic';
  const list = stories.slice(page * per, page * per + per); let y = 300; const foot = 1880, set = list.map(s => { g.font = '500 68px News, serif'; g.letterSpacing = '-1px'; const l = wrap(s.title, W - 105); if (l.length > 2) { l.length = 2; l[1] = l[1].replace(/.{2}$/, '…'); } return l; });
  const tall = set.reduce((a, l) => a + l.length * 76 + 58, 0), air = Math.min(92, (foot - 70 - y - tall) / Math.max(1, list.length));
  list.forEach((s, i) => { const y0 = y - 20;
    soft(1); g.font = '500 68px News, serif'; g.letterSpacing = '-1px'; g.textAlign = 'left'; for (const l of set[i]) { g.fillText(l, X, y + 58); y += 76; }
    g.font = '400 58px News, serif'; g.textAlign = 'right'; g.letterSpacing = '0px'; soft(.62); g.fillText(s.score, 1400 - X, y0 + 78);
    g.textAlign = 'left'; g.font = '400 43px News, serif'; g.fillText(`${s.site}  ·  ${s.comments} ${s.comments === 1 ? 'comment' : 'comments'}`, X, y + 44); y += 58 + air;
    rows.push({ y0, y1: y - 20, url: s.url }); soft(.14); if (i < list.length - 1) g.fillRect(X, y - 24, W, 2.5); });
  soft(.62); g.font = '400 47px News, serif'; g.textAlign = 'left'; g.fillText(`${page + 1} of ${pages()}`, X, 1928);
  soft(1); g.textAlign = 'right'; g.fillText('Next page', 1400 - X, 1928); const w = g.measureText('Next page').width; g.fillRect(1400 - X - w, 1938, w, 3); rows.push({ y0: 1840, y1: 2002, next: true, x0: 1400 - X - w - 60 });
  g.globalAlpha = 1; map.needsUpdate = true; sheet.material.color.set(0xffffff);
}
const SITE = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'lobste.rs'; } };
async function load() {
  try { const d = await (await fetch('hottest.json')).json(); stories = d.map(([id, title, url, score, comments]) => ({ title, url: 'https://lobste.rs/s/' + id, site: SITE(url || 'https://lobste.rs'), score, comments })); } catch {}
  if (!stories.length) stories = [{ title: 'Read the front page on lobste.rs', url: 'https://lobste.rs', site: 'lobste.rs', score: '', comments: 0 }];
  $('#list').innerHTML = ''; for (const s of stories) { const li = document.createElement('li'), a = document.createElement('a'); a.href = s.url; a.textContent = s.title; li.append(a); $('#list').append(li); }
  await Promise.all(['500 68px News', '400 43px News'].map(f => document.fonts.load(f))); print(); hang(); live = true; hand.y.to = 0; hand.jaw.set(0);
}
// Let go: the page sinks away, the claw goes up for another.
function release() { if (phase !== 'hold') return; phase = 'drop'; holding = false; wait = 0; hand.jaw.to = .5; hand.jaw.v = 9; }

// ---- Hands on the page.
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let W = 1, H = 1;
const hit = e => { ndc.set(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2); ray.setFromCamera(ndc, cam); geo.computeBoundingSphere(); geo.boundingBox = null; return ray.intersectObject(sheet)[0]; };
const rowAt = uv => { const x = uv.x * 1400, y = (1 - uv.y) * 2002; return rows.find(q => y >= q.y0 && y < q.y1 && (!q.x0 || x > q.x0)); };
canvas.addEventListener('pointerdown', e => { const h = hit(e); if (!h || phase !== 'hold') return; canvas.setPointerCapture(e.pointerId); canvas.classList.add('held');
  const i = clamp(Math.round(h.uv.x * (NX - 1)), 0, NX - 1), j = clamp(Math.round((1 - h.uv.y) * (NY - 1)), 0, NY - 1), k = at(i, j) * 3;
  grab = { i, j, x: e.clientX, y: e.clientY, t: performance.now(), far: 0, uv: h.uv.clone(), z: pos[k + 2], on: [] };
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const I = i + a, J = j + b; if (I >= 0 && J >= 0 && I < NX && J < NY) grab.on.push([at(I, J), a * DX, -b * DY]); }
  target[0] = h.point.x; target[1] = h.point.y; target[2] = h.point.z; });
canvas.addEventListener('pointermove', e => {
  if (!grab) { if (e.pointerType === 'mouse') { const h = hit(e), q = h && rowAt(h.uv); canvas.classList.toggle('link', !!q); } return; }
  grab.far = Math.max(grab.far, Math.hypot(e.clientX - grab.x, e.clientY - grab.y));
  ndc.set(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2); ray.setFromCamera(ndc, cam); const o = ray.ray.origin, d = ray.ray.direction, z = grab.z + Math.min(.5, grab.far / 300), t = (z - o.z) / d.z; target[0] = o.x + d.x * t; target[1] = o.y + d.y * t; target[2] = z; });
const drop = e => { if (!grab) return; const q = grab; grab = null; canvas.classList.remove('held');
  if (e.type === 'pointerup' && q.far < 9 && performance.now() - q.t < 500) { const w = rowAt(q.uv); if (w?.next) release(); else if (w) open(w.url, '_blank', 'noopener'); } };
canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);

// ---- One step of water and paper.
const nrm = geo.attributes.normal;
function sim(h, t) {
  const n120 = h * 120, drag = Math.pow(holding ? .982 : .95, n120), flat = Math.pow(.86, n120), edge = Math.pow(.97, n120), pullIn = 1 - Math.pow(.65, n120), iters = n120 > 1.5 ? 20 : 14;
  for (let n = 0; n < N; n++) { const k = n * 3;
    if (holding && pin[n]) { const i = n % NX, j = (n / NX) | 0; pos[k] = old[k] = (i - MID) * DX + hand.x; pos[k + 1] = old[k + 1] = hand.y.x + TOP - j * DY; pos[k + 2] = old[k + 2] = 0; continue; }
    const x = pos[k], y = pos[k + 1], z = pos[k + 2], face = Math.abs(nrm.array[k + 1]);      // a sheet falls slowly face down, fast edge on
    const cur = calm ? 0 : Math.sin(t * .7 + y * 1.6 + x * .8) * .5 + Math.sin(t * .43 - x * 2.1) * .35;          // the current
    pos[k] += (x - old[k]) * drag + cur * .12 * h * h; pos[k + 1] += (y - old[k + 1]) * (holding ? drag : lerp(edge, flat, face)) - (holding ? (n120 > 1.5 ? 4 : 7) : 9) * h * h; pos[k + 2] += (z - old[k + 2]) * drag + cur * .8 * h * h;
    old[k] = x; old[k + 1] = y; old[k + 2] = z; }
  if (grab) for (const [n, a, b] of grab.on) { const k = n * 3; if (holding && pin[n]) continue; pos[k] += (target[0] + a - pos[k]) * pullIn; pos[k + 1] += (target[1] + b - pos[k + 1]) * pullIn; pos[k + 2] += (target[2] - pos[k + 2]) * pullIn; }
  // Weights: a held point doesn't move, so its neighbour takes the whole correction.
  if (held !== holding) { held = holding; for (let l = 0; l < NL; l++) { const pa = holding && pin[LA[l] / 3], pb = holding && pin[LB[l] / 3]; WA[l] = pa ? 0 : pb ? LS[l] : LS[l] / 2; WB[l] = pb ? 0 : pa ? LS[l] : LS[l] / 2; } }
  for (let it = 0; it < iters; it++) for (let e = 0; e < NL; e++) { const l = it & 1 ? NL - 1 - e : e, A = LA[l], B = LB[l], x = pos[B] - pos[A], y = pos[B + 1] - pos[A + 1], z = pos[B + 2] - pos[A + 2], d = Math.sqrt(x * x + y * y + z * z) + 1e-9, f = (d - LL[l]) / d, a = f * WA[l], b = f * WB[l];
    pos[A] += x * a; pos[A + 1] += y * a; pos[A + 2] += z * a; pos[B] -= x * b; pos[B + 1] -= y * b; pos[B + 2] -= z * b; }
}
// The lattice is a grid, so each point's normal is the cross of its neighbours' differences.
function normals() { const n = nrm.array; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const k = at(i, j) * 3, l = at(i ? i - 1 : 0, j) * 3, r2 = at(i < NX - 1 ? i + 1 : i, j) * 3, u = at(i, j ? j - 1 : 0) * 3, d = at(i, j < NY - 1 ? j + 1 : j) * 3;
  const ax = pos[r2] - pos[l], ay = pos[r2 + 1] - pos[l + 1], az = pos[r2 + 2] - pos[l + 2], bx = pos[u] - pos[d], by = pos[u + 1] - pos[d + 1], bz = pos[u + 2] - pos[d + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, m = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); n[k] = x * m; n[k + 1] = y * m; n[k + 2] = z * m; } nrm.needsUpdate = true; }
load();
DEV: window.dbg = { release, claw, arm, cam, hang, hand, get phase() { return phase; }, get rows() { return rows; } };
let pace = 1 / 60;
run(r, {
  resize(w, h) { W = w; H = h; cam.aspect = w / h; const narrow = w < 700, th = Math.tan(cam.fov / 2 * Math.PI / 180), free = narrow ? h - 104 : h - 40;
    // Fit the page to the room between the header and the footer.
    const px = Math.min(w * (narrow ? .88 : .5), (free - (narrow ? 150 : 165)) * SW / SH), scale = px / SW, dist = h / scale / 2 / th; cam.position.set(0, 0, dist);
    const top = narrow ? 150 : 165, cy = top + px * SH / SW / 2, lift = (h / 2 - cy) / scale; cam.position.y = -lift; cam.lookAt(0, -lift, 0); cam.updateProjectionMatrix(); },
  step(dt, t) {
    hand.y.step(dt); hand.jaw.step(dt); hand.jaw.x = Math.max(-.02, hand.jaw.x); claw.open(hand.jaw.x);
    // Whole steps only, one a frame at 60 Hz and at 120 Hz alike, so the page never judders against the screen.
    if (live) { pace += (dt - pace) * .05; const h = pace < .0125 ? 1 / 120 : 1 / 60; for (let n = Math.min(3, Math.max(1, Math.round(dt / h))); n--;) sim(h, t); geo.attributes.position.needsUpdate = true; normals(); }
    if (phase === 'come' && live && Math.abs(hand.y.x) < .15) phase = 'hold';
    if (phase === 'hold' && grab) { const top = at(MID, 2) * 3, pull = Math.hypot(pos[top] - hand.x, pos[top + 1] - (hand.y.x + TOP - 2 * DY), pos[top + 2]), far = Math.hypot(target[0] - (grab.i - MID) * DX, target[1] - (TOP - grab.j * DY)); if (far > .62 || pull > .3) release(); }
    if (phase === 'drop') { wait += dt; if (wait > .35) hand.y.to = 3.4; let hi = -9; for (let n = 1; n < N * 3; n += 3) hi = Math.max(hi, pos[n]); const floor = cam.position.y - Math.tan(cam.fov / 2 * Math.PI / 180) * cam.position.z;
      if (wait > .9 && (hi < floor - .3 || wait > 3) && hand.y.x > 2.6) { if (grab) grab = null; page = (page + 1) % pages(); print(); hand.jaw.set(0); hang(); hand.y.to = 0; phase = 'come'; } }
    arm.position.set(hand.x, hand.y.x + TOP - .2, 0); arm.rotation.z = calm ? 0 : Math.sin(t * .7) * .012;
    r.render(scene, cam);
  }
});
