// The three marks, as solids. Each keeps the exact outline of its app's icon.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Skin a stack of ellipses: rows of { y, a, b, d } spanning x from a to b, d deep.
export function loft(rows, seg = 36) {
  const pos = [], idx = [];
  for (const { y, a, b, d } of rows) for (let i = 0; i < seg; i++) { const t = i / seg * Math.PI * 2; pos.push((a + b) / 2 + (b - a) / 2 * Math.cos(t), y, d * Math.sin(t)); }
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < seg; i++) { const j = (i + 1) % seg, A = r * seg + i, B = r * seg + j, C = A + seg, D = B + seg; idx.push(A, B, C, B, D, C); }
  const up = rows[0].y > rows.at(-1).y; if (!up) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// Ash's key: half width against height, measured from the icon. 1 tall, point down; the seed sits near the point.
const KEY = [[0,0],[.017,.0082],[.041,.0162],[.065,.0225],[.089,.0281],[.137,.0383],[.185,.0472],[.233,.0552],[.281,.0623],[.329,.0685],[.377,.0743],[.425,.0794],[.473,.0838],[.521,.0875],[.568,.0906],[.616,.0929],[.664,.0945],[.712,.095],[.76,.0945],[.808,.0925],[.856,.0885],[.88,.0857],[.904,.0819],[.928,.0764],[.952,.0691],[.976,.0567],[.988,.043],[.996,.026],[1,0]];
export function ashKey(seg = 20) {
  return loft(KEY.map(([y, w]) => ({ y: y - .3, a: -w, b: w, d: Math.min(w, .007 + .03 * Math.exp(-(((y - .24) / .13) ** 2))) })).reverse(), seg);
}

// loopsters' claw, from ClawMark.swift: the palm with its long finger, and the short finger that pinches.
const bez = (p, n = 60) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [0, 1].map(k => u*u*u*p[0][k] + 3*u*u*t*p[1][k] + 3*u*t*t*p[2][k] + t*t*t*p[3][k]); });
const xAt = (line, y) => { for (let i = 1; i < line.length; i++) { const [x0, y0] = line[i - 1], [x1, y1] = line[i]; if (y <= y1) return x0 + (x1 - x0) * Math.max(0, (y - y0) / (y1 - y0 || 1)); } return line.at(-1)[0]; };
const base = bez([[-14.8,22.4],[-7.4,33.4],[7.4,33.4],[14.8,22.4]], 80), low = base.slice(0, 41), low2 = base.slice(40).reverse();
export const HINGE = [8 / 61.8, -15 / 61.8];
export function claw() {
  const depth = w => 10.5 * (1 - Math.exp(-w / 8));
  const solid = (y0, y1, L, R, hx = 0, hy = 0, n = 70) => loft(Array.from({ length: n + 1 }, (_, i) => {
    const y = y0 + (y1 - y0) * (1 - Math.cos(i / n * Math.PI)) / 2; let a = xAt(L, y), b = xAt(R, y); if (i === 0 || i === n) a = b = (a + b) / 2;
    return { y: -y / 61.8 - hy, a: a / 61.8 - hx, b: b / 61.8 - hx, d: depth(Math.max(0, b - a) / 2) / 61.8 }; }));
  const palm = solid(-30.9, 30.64, [...bez([[1.5,-30.9],[-18.5,-24.5],[-25.2,1.8],[-14.8,22.4]]), ...low],
    [...bez([[1.5,-30.9],[-2.8,-17.2],[-3.8,-3.8],[0,5.5]]), ...bez([[0,5.5],[4,8],[14,14],[14.8,22.4]]), ...low2]);
  const finger = solid(-22.5, 27, [...bez([[11.2,-22.5],[9.2,-9.2],[5.5,1.8],[0,5.5]]), ...bez([[0,5.5],[-1,12],[4,20],[11,27]])],
    [...bez([[11.2,-22.5],[20.4,-7.5],[22.2,11.2],[14.8,22.4]]), [11, 27]], ...HINGE);
  return { palm, finger };
}
export function clawGroup(mat) {
  const g = new THREE.Group(), { palm, finger } = claw(), A = new THREE.Mesh(palm, mat), B = new THREE.Mesh(finger, mat);
  B.position.set(HINGE[0], HINGE[1], 0); g.add(A, B); for (const m of [A, B]) m.castShadow = m.receiveShadow = true;
  g.open = a => { B.rotation.z = -a; }; return g;
}

// baker's square, BakerFramedGeometry.macroRects: each colour's area is its share of the energy (4, 4 and 9 kcal a gram).
export function macroRects(P, C, F, seam = 3.6) {
  const av = 100 - seam, p = P * 4, c = C * 4, f = F * 9, gd = v => Math.min(av - 1.5, Math.max(1.5, v));
  const s = p / (p + c + f), w = gd(av * av * s / (100 - seam * s)), h = gd(av * c / (c + f));
  return { p: [0, 0, w, 100], c: [w + seam, 0, av - w, h], f: [w + seam, h + seam, av - w, av - h] };
}
export const MACRO = { p: 0xC4492D, c: 0xC99020, f: 0x3A5F46 };
// A rounded box that can change size every frame: the corners keep their normals, so only the points move.
export function softBox(seg = 4) {
  const g = new RoundedBoxGeometry(2, 2, 2, seg, .5), p = g.attributes.position, a = p.array, n = g.attributes.normal.array, s = Float32Array.from(a, Math.sign); let key = '';
  g.size = (w, h, d, r, x = 0, y = 0, z = 0) => { const k = [w, h, d, r, x, y, z].join(); if (k === key) return; key = k; r = Math.min(r, w * .49, h * .49, d * .49); const W = w / 2 - r, H = h / 2 - r, D = d / 2 - r;
    for (let i = 0; i < a.length; i += 3) { a[i] = x + s[i] * W + n[i] * r; a[i + 1] = y + s[i + 1] * H + n[i + 1] * r; a[i + 2] = z + s[i + 2] * D + n[i + 2] * r; } p.needsUpdate = true; return g; };
  return g;
}
// One box per colour, side s, from z0 back to z1.
export function bar([x, y, w, h], s, z0, z1, round = .035, g = softBox()) {
  const W = w / 100 * s, H = h / 100 * s; g.size(W, H, Math.max(.004, z0 - z1), round, (x / 100 - .5) * s + W / 2, s - y / 100 * s - H / 2, (z0 + z1) / 2); return g;
}
