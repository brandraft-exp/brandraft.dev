// Reach the Princess's tower: stone, a blue room under a red roof, her in it, and a basket with a letter on a rope.
// The basket is a weight on a string and nothing else: the raft moves the beam it hangs from, and it swings.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loft } from './shapes.js';
import { matte } from './kit.js';

const STONE = 0xecdcb8, PALE = 0xf6ecd6, BLUE = 0x22315c, RED = 0xc43a26, GOLD = 0xd9a62e, WOOD = 0x6b4f35, DOOR = 0x8f2c1f, SKIN = 0xf0cfae;
const FLOOR = .86, ARM = new THREE.Vector3(-.27, 1.2, .385), ROPE = .62, WALL = .33;    // the beam's tip, the rope's length, and how near the basket can come to the middle of the tower

// Solids that never move against each other become one, coloured by corner: one draw.
function solid(list) {
  const mat = matte(0xffffff, { vertexColors: true, roughness: .75, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide });
  const m = new THREE.Mesh(mergeGeometries(list.map(([geo, color, x = 0, y = 0, z = 0, ry = 0, rx = 0]) => {
    const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(color), n = g.attributes.position.count; g.deleteAttribute('uv');
    g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
    return g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')).setPosition(x, y, z)); })), mat);
  m.castShadow = m.receiveShadow = true; return m;
}
const tube = (a, b, h, seg = 28, open = false, from = 0, arc = Math.PI * 2) => new THREE.CylinderGeometry(a, b, h, seg, 1, open, from, arc), box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

export function tower() {
  const g = new THREE.Group(), parts = [[tube(.205, .25, FLOOR), STONE, 0, FLOOR / 2], [tube(.3, .215, .09), STONE, 0, FLOOR - .03], [tube(.305, .305, .045), RED, 0, FLOOR + .035]];
  for (let i = 0; i < 12; i++) { const a = (i + .5) / 12 * Math.PI * 2; parts.push([box(.085, .1, .05), PALE, Math.sin(a) * .28, FLOOR + .1, Math.cos(a) * .28, a]); }
  parts.push([tube(.205, .205, .42, 24, true, Math.PI * .5, Math.PI), BLUE, 0, FLOOR + .26]); for (const x of [-.2, .2]) parts.push([tube(.017, .017, .42, 8), GOLD, x, FLOOR + .26, .02]);
  parts.push([tube(.275, .275, .035), GOLD, 0, FLOOR + .48], [tube(.004, .3, .4, 28), RED, 0, FLOOR + .69], [new THREE.SphereGeometry(.03, 12, 8), GOLD, 0, FLOOR + .9]);
  parts.push([tube(.075, .075, .03, 16, false, 0, Math.PI * 2), DOOR, 0, .24, .242, 0, Math.PI / 2], [box(.15, .24, .04), DOOR, 0, .12, .238], [box(.05, .12, .03), BLUE, .1, .56, .19, .5]);
  parts.push([box(.028, .028, .4), WOOD, ARM.x * .62, ARM.y + .014, ARM.z * .62, Math.atan2(ARM.x, ARM.z)]);
  // Her: a gown, hair, a face.
  parts.push([loft([[.0, .085], [.08, .066], [.15, .05], [.2, .058], [.225, .02]].map(([y, w]) => ({ y, a: -w, b: w, d: w * .8 })), 16), RED, .05, FLOOR + .05, .08], [new THREE.SphereGeometry(.046, 14, 10), GOLD, .05, FLOOR + .3, .072], [new THREE.SphereGeometry(.038, 14, 10), SKIN, .05, FLOOR + .296, .088]);
  g.add(solid(parts));

  const basket = solid([[tube(.088, .064, .1, 18, true), WOOD, 0, -.05], [tube(.064, .064, .012, 18), WOOD, 0, -.1], [new THREE.TorusGeometry(.088, .011, 6, 20), GOLD, 0, 0, 0, 0, Math.PI / 2], [box(.11, .085, .01), PALE, 0, .02, 0, .3, -.25], [new THREE.SphereGeometry(.015, 10, 8), RED, .003, .026, .011, .3]]), line = matte(0x2e241c), cords = new THREE.Group();
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2, c = new THREE.Mesh(new THREE.CylinderGeometry(.004, .004, 1, 4), line), foot = new THREE.Vector3(Math.sin(a) * .086, 0, Math.cos(a) * .086), top = new THREE.Vector3(0, .15, 0); c.position.copy(foot).add(top).multiplyScalar(.5); c.scale.y = foot.distanceTo(top); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(foot).normalize()); cords.add(c); }
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(.007, .007, ROPE - .15, 5), line); rope.position.y = .15 + (ROPE - .15) / 2; rope.castShadow = true; basket.add(cords, rope); g.add(basket);

  // In the world: where the weight is and how fast. In the tower: where to draw it.
  const p = new THREE.Vector3(), vel = new THREE.Vector3(), tip = new THREE.Vector3(), was = new THREE.Vector3(), at = new THREE.Vector3(), d = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0); let ready = false;
  function step(dt) {
    g.updateWorldMatrix(true, false); tip.copy(ARM).applyMatrix4(g.matrixWorld); if (!ready) { was.copy(tip); p.copy(tip); p.y -= ROPE; ready = true; }
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
    for (let i = 1; i <= n; i++) {
      at.lerpVectors(was, tip, i / n); d.copy(p); vel.y -= 9.8 * h; vel.multiplyScalar(1 - .45 * h); p.addScaledVector(vel, h);
      p.sub(at).setLength(ROPE).add(at);
      g.worldToLocal(p); const r = Math.hypot(p.x, p.z); if (r < WALL) { p.x *= WALL / r; p.z *= WALL / r; } g.localToWorld(p);        // it knocks against the stone, never through it
      vel.copy(p).sub(d).divideScalar(h);
    }
    was.copy(tip); at.copy(p); g.worldToLocal(at); basket.position.copy(at); basket.quaternion.setFromUnitVectors(up, d.copy(ARM).sub(at).normalize());
  }
  return { g, basket, step };
}
