// FELIS FX-4, the robotic cat: built from code to match one reference image (cat-shared/CHECKLIST.md).
// +x is forward (the nose), +y up, +z the cat's right; the hero camera sits on the -z side, so -z is the near side.
// Every part that comes apart is its own group with a named anchor; pose(state) sets the whole cat for one moment.
import * as THREE from 'three';
import {aimX, cylX, cylZ, D2R, gearGeo, makeMaterials, merge, put, rbox, ring, solid, sweepX, taperTube, tube, V3} from '../tarantula-shared/parts.js';
import {rng} from '../kit/util.js';

export const FLOOR_Y = -0.86;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ssw = (x, a, b) => {
  const u = clamp((x - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
};

// a closed (x, r) profile for a shell of thickness t over the radius function rFn(u), u 0..1 along x0..x1
function shellP(x0, x1, rFn, t, steps = 24) {
  const o = [];
  const i = [];
  for (let k = 0; k <= steps; k++) {
    const u = k / steps;
    const x = x0 + (x1 - x0) * u;
    o.push([x, rFn(u)]);
    i.push([x, Math.max(0.001, rFn(u) - t)]);
  }
  return [...o, ...i.reverse()];
}

// ------------------------------------------------------------ body dimensions (units: body length nose-rump = 2.4)
const TX0 = -1.2;
const TX1 = 0.7;
const TY = 0.26; // torso axis height
const TSQ = 1.42; // the torso's vertical squash: deeper than wide
// torso radius (in z) along x: a rounded rump, the hips, a slight waist, a deeper chest, a rounded front
const RT = (x) => {
  const u = clamp((x - TX0) / (TX1 - TX0), 0, 1);
  const env = Math.pow(Math.sin(Math.PI * clamp(0.03 + u * 0.94, 0, 1)), 0.5);
  return env * (0.27 + 0.04 * u - 0.03 * Math.exp(-Math.pow((u - 0.5) / 0.16, 2)));
};
const HX0 = -0.24;
const HX1 = 0.25;
// head radius along x: the round cranium, the cheeks, the short muzzle, the rounded nose
const RHd = (x) => {
  const u = clamp((x - HX0) / (HX1 - HX0), 0, 1);
  const cran = 0.205 * Math.pow(Math.sin(Math.PI * clamp(0.03 + u * 1.15, 0, 1)), 0.5);
  const muz = 0.108 * Math.pow(Math.max(0, 1 - Math.pow((u - 0.8) / 0.25, 2)), 0.5);
  return Math.max(cran, muz, u > 0.97 ? 0 : 0);
};

function makeShop(M) {
  const grp = (parent, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  // small parts merged per parent and material at the end: one draw call each
  const bins = new Map();
  const decal = (parent, geo, mat, m4) => {
    if (!bins.has(parent)) bins.set(parent, new Map());
    const b = bins.get(parent);
    if (!b.has(mat)) b.set(mat, []);
    b.get(mat).push(m4 ? geo.applyMatrix4(m4) : geo);
  };
  const flush = () => {
    for (const [parent, b] of bins) for (const [mat, list] of b) put(parent, merge(list), mat);
    bins.clear();
  };
  const m4 = new THREE.Matrix4();
  const rx = new THREE.Matrix4();
  // a rivet on a shell round x, at x, angle a (0 = +y, 90° = +z), radius r
  const bolt = (parent, x, a, r, s = 0.7, mat = M.steel) =>
    decal(parent, new THREE.CylinderGeometry(0.008 * s, 0.009 * s, 0.012, 8), mat, m4.makeTranslation(x, Math.cos(a) * r, Math.sin(a) * r).multiply(rx.makeRotationX(a)));
  // a joint drum round z: black drum, a green ring on its outer face (+z), graphite hub, steel pin and screws
  const wheelZ = (parent, r, wd, accent = true, teeth = 0) => {
    const g = new THREE.Group();
    parent.add(g);
    put(g, cylZ(r, r, wd, 28), M.black);
    if (teeth) put(g, gearGeo(teeth, r * 1.16, r * 0.98, wd * 0.5, r * 0.5), M.graphite);
    put(g, new THREE.TorusGeometry(r * 0.86, r * 0.07, 8, 40), accent ? M.green : M.gunmetal, 0, 0, wd / 2 + 0.002);
    put(g, cylZ(r * 0.55, r * 0.6, wd + 0.02, 20), M.graphite);
    put(g, cylZ(r * 0.2, r * 0.2, wd + 0.05, 12), M.steel);
    for (let k = 0; k < 6; k++) {
      const an = (k / 6) * Math.PI * 2;
      decal(g, new THREE.CylinderGeometry(0.006, 0.006, 0.01, 6).rotateX(Math.PI / 2), M.steel, m4.makeTranslation(Math.cos(an) * r * 0.4, Math.sin(an) * r * 0.4, wd / 2 + 0.012));
    }
    return g;
  };
  // a piston from a to b: a graphite barrel over the first 55%, a steel rod beyond, collars at both ends
  const piston = (parent, a, b, r = 0.018) => {
    const A = new V3(...a);
    const B = new V3(...b);
    const len = A.distanceTo(B);
    const g = grp(parent, A.x, A.y, A.z);
    aimX(g, B.clone().sub(A));
    put(g, cylX(r, r, len * 0.55, 14), M.graphite, len * 0.275, 0, 0);
    put(g, cylX(r * 0.5, r * 0.5, len * 0.5, 10), M.steel, len * 0.72, 0, 0);
    put(g, cylX(r * 1.25, r * 1.25, 0.02, 14), M.gunmetal, 0.01, 0, 0);
    put(g, cylX(r * 1.1, r * 1.1, 0.018, 14), M.steel, len - 0.009, 0, 0);
    return g;
  };
  const hose = (parent, pts, r = 0.011, mat = M.rubber) => put(parent, tube(pts.map((p) => new V3(...p)), r, 48, 8), mat);
  return {grp, decal, flush, bolt, wheelZ, piston, hose};
}

export function buildCat({seed = 7} = {}) {
  const M = makeMaterials();
  M.green = M.orange;
  M.shellD = M.shell.clone();
  M.shellD.side = THREE.DoubleSide;
  M.canopy = new THREE.MeshPhysicalMaterial({color: '#ffffff', roughness: 0.02, metalness: 0, transmission: 1, thickness: 0.04, ior: 1.42, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.01, envMapIntensity: 2.2});
  M.ear = new THREE.MeshPhysicalMaterial({color: '#ece3e0', roughness: 0.45, metalness: 0, transparent: true, opacity: 0.86, side: THREE.DoubleSide, clearcoat: 0.6, clearcoatRoughness: 0.2, depthWrite: false});
  M.earVein = new THREE.MeshStandardMaterial({color: '#a99894', roughness: 0.6, metalness: 0});
  M.nose = new THREE.MeshPhysicalMaterial({color: '#b6a3a1', roughness: 0.35, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.1});
  M.whisker = new THREE.MeshStandardMaterial({color: '#d7dadd', roughness: 0.3, metalness: 0.3});
  M.brass = new THREE.MeshStandardMaterial({color: '#a89a7c', roughness: 0.3, metalness: 1});
  const R = rng(seed);
  const S = makeShop(M);
  const {grp, bolt, wheelZ, piston, hose, decal} = S;
  const root = new THREE.Group();
  const clear = [];
  const anchors = {};
  const anchor = (key, obj, x, y, z) => {
    if (!anchors[key]) anchors[key] = {obj, at: new V3(x, y, z)};
  };
  const spinners = [];
  const spinner = (obj, axis, rate) => {
    spinners.push({obj, axis, rate, q0: obj.quaternion.clone()});
    return obj;
  };
  const AX = new V3(1, 0, 0);
  const AZ = new V3(0, 0, 1);
  const body = grp(root);

  // a shell plate over a radius function, from x0 to x1 and angle a0 to a1 (degrees, 0 = top, 90 = +z), mirrored to
  // -z when s = -1; off lifts it off the surface, t is its wall
  const arcs = (a0, a1, s) => (s > 0 ? [a0 * D2R, a1 * D2R] : [(360 - a1) * D2R, (360 - a0) * D2R]);
  const plate = (parent, rf, x0, x1, a0, a1, s = 1, {off = 0, t = 0.026, mat = M.shell, rivets = 0, green = null} = {}) => {
    const [b0, b1] = arcs(a0, a1, s);
    const m = put(parent, sweepX(shellP(x0, x1, (u) => rf(x0 + (x1 - x0) * u) + off, t, 20), {a0: b0, a1: b1, segs: Math.max(8, Math.round((b1 - b0) * 20))}), mat);
    for (let k = 0; k < rivets; k++) {
      const x = x0 + (x1 - x0) * ((k + 0.5) / rivets);
      bolt(parent, x, b0 + 0.05, rf(x) + off + 0.002);
      if (k % 2 === 0) bolt(parent, x, b1 - 0.05, rf(x) + off + 0.002);
    }
    // a thin green line along one end of the plate: 'x0' or 'x1'
    if (green) {
      const x = green === 'x0' ? x0 + 0.004 : x1 - 0.012;
      put(parent, ring(x, x + 0.008, rf(x) + off - 0.004, rf(x) + off + 0.006, 0.002, {a0: b0 + 0.03, a1: b1 - 0.03, segs: 40}), M.green);
    }
    return m;
  };
  const sides = [-1, 1];

  // ================================================================ torso
  const torso = grp(body, 0, TY, 0);
  const tSq = grp(torso);
  tSq.scale.y = TSQ;
  // the black inner hull and a graphite liner: everything between the plates reads dark
  put(tSq, solid(TX0 + 0.04, TX1 - 0.04, (u) => RT(TX0 + 0.04 + (TX1 - TX0 - 0.08) * u) * 0.9, {segs: 48}, 40), M.black);
  put(tSq, ring(-0.62, 0.12, 0.18, RT(-0.25) * 0.93, 0.01, {segs: 48}), M.graphite);
  // the mechanism showing through the flank windows, both sides: gears facing out, pistons along the body, hoses
  const mech = [];
  for (const s of sides) {
    const mg = grp(torso, 0, 0, 0);
    mech.push(mg);
    const z = s * 0.2;
    const gear = (x, y, r, teeth, rate, zz = 0) => {
      const g = spinner(grp(mg, x, y, z + s * zz), AZ, rate);
      put(g, gearGeo(teeth, r, r * 0.88, 0.035, r * 0.18, teeth > 20 ? 6 : 4), teeth % 2 ? M.brass : M.steel);
      put(g, cylZ(r * 0.34, r * 0.34, 0.05, 20), M.graphite);
      put(g, cylZ(r * 0.12, r * 0.12, 0.07, 12), M.steel);
      return g;
    };
    gear(-0.26, -0.08, 0.2, 31, 0.6, 0.02);
    gear(-0.02, 0.0, 0.115, 20, -0.86, 0.035);
    gear(-0.49, -0.13, 0.09, 15, -1.1, 0.03);
    gear(-0.08, -0.22, 0.075, 13, 1.3, 0.05);
    gear(-0.38, 0.1, 0.06, 11, 1.6, 0.045);
    // pistons along the flank, above the gears
    piston(mg, [-0.6, 0.16, z + s * 0.04], [0.12, 0.13, z + s * 0.05], 0.022);
    piston(mg, [-0.58, -0.25, z + s * 0.02], [0.05, -0.31, z + s * 0.03], 0.016);
    piston(mg, [0.06, 0.12, z + s * 0.06], [0.34, -0.06, z + s * 0.08], 0.02);
    // hoses snaking through the window
    hose(mg, [[-0.64, 0.02, z], [-0.45, -0.02, z + s * 0.07], [-0.3, 0.12, z + s * 0.06], [-0.1, 0.1, z + s * 0.08], [0.1, -0.12, z + s * 0.05]], 0.013);
    hose(mg, [[-0.6, -0.08, z + s * 0.02], [-0.42, -0.3, z + s * 0.06], [-0.2, -0.3, z + s * 0.07], [0.08, -0.2, z + s * 0.04]], 0.011, M.graphite);
    hose(mg, [[0.05, 0.2, z], [0.2, 0.25, z + s * 0.06], [0.38, 0.12, z + s * 0.08]], 0.01);
    // small boxes, brackets and screws filling the gaps
    for (let k = 0; k < 10; k++) {
      const x = -0.6 + 0.66 * R();
      const y = -0.28 + 0.4 * R();
      decal(mg, rbox(0.03 + 0.04 * R(), 0.02 + 0.03 * R(), 0.03, 0.006), k % 3 ? M.graphite : M.gunmetal, new THREE.Matrix4().makeTranslation(x, y, z + s * (0.04 + 0.04 * R())));
    }
    anchor(s < 0 ? 'FLANK GEARS' : 'FLANK GEARS R', mg, -0.26, -0.07, z + s * 0.08);
  }
  for (const s of sides) {
    const z = s * 0.24;
    hose(torso, [[-0.74, 0.2, z * 0.95], [-0.62, 0.26, z], [-0.55, 0.12, z * 1.05], [-0.62, -0.02, z]], 0.016);
    hose(torso, [[-0.7, 0.1, z], [-0.58, 0.2, z * 1.06], [-0.5, 0.26, z * 0.95]], 0.012, M.graphite);
    piston(torso, [-0.72, 0.28, z * 0.92], [-0.52, 0.02, z * 1.02], 0.018);
    put(torso, cylZ(0.05, 0.05, 0.04, 20), M.graphite, -0.62, 0.24, z);
  }
  // the chest's dark core behind the shoulder plates
  put(torso, new THREE.SphereGeometry(0.17, 24, 16), M.rubber, 0.54, 0.1, 0);
  for (const s of sides) for (let k = 0; k < 3; k++) piston(torso, [0.42, 0.28 - k * 0.1, s * (0.1 + k * 0.03)], [0.66, 0.2 - k * 0.12, s * (0.14 + k * 0.02)], 0.016);
  // the shoulder mechanism: a ring of actuators round the chest
  for (const s of sides) {
    piston(torso, [0.3, 0.32, s * 0.16], [0.52, 0.1, s * 0.2], 0.02);
    hose(torso, [[0.2, 0.36, s * 0.18], [0.42, 0.3, s * 0.24], [0.55, 0.18, s * 0.2]], 0.011);
  }

  // the plates. Angles from the top; the flank window (x -0.58..0.06, 72..138°) stays open
  const plates = {};
  for (const s of sides) {
    const k = s < 0 ? 'n' : 'f';
    plates['shoulder' + k] = plate(tSq, RT, 0.12, 0.5, 26, 64, s, {rivets: 3, green: 'x0'});
    plate(tSq, RT, 0.18, 0.5, 70, 112, s, {rivets: 2});
    plate(tSq, RT, 0.24, 0.46, 20, 58, s, {off: 0.03, t: 0.024, rivets: 2, green: 'x1'}); // the shoulder blade
    plate(tSq, RT, 0.12, 0.48, 116, 138, s, {rivets: 1});
    plate(tSq, RT, 0.54, 0.66, 32, 100, s, {t: 0.02});
    plate(tSq, RT, -0.5, 0.14, 28, 70, s, {rivets: 2, green: 'x1'});
    plate(tSq, RT, -0.54, -0.3, 74, 88, s, {t: 0.02});
    plate(tSq, RT, -0.62, 0.08, 142, 178, s, {rivets: 3});
    plates['hip' + k] = plate(tSq, RT, -1.04, -0.7, 22, 80, s, {rivets: 2, green: 'x1'});
    plate(tSq, RT, -1.0, -0.72, 84, 130, s, {rivets: 1});
    plate(tSq, RT, -0.68, -0.56, 30, 60, s, {t: 0.02, off: 0.008});
    plate(tSq, RT, -1.0, -0.62, 132, 172, s);
    plate(tSq, RT, -1.2, -1.0, 2, 160, s, {rivets: 1});
    plate(tSq, RT, 0.3, 0.66, 142, 180, s);
    plate(tSq, RT, 0.5, 0.69, 104, 140, s, {t: 0.02, rivets: 1});
  }
  // curved white ribs across the flank window, so the opening reads as gaps between plates and not as a box
  for (const s of sides)
    for (const [xa, xb] of [[-0.46, -0.32], [-0.14, -0.02]]) {
      const pts = [];
      for (let k = 0; k <= 8; k++) {
        const a = (68 + (k / 8) * 76) * D2R;
        const x = xa + (xb - xa) * Math.sin((k / 8) * Math.PI * 0.5);
        const r = RT(x) + 0.012;
        pts.push(new V3(x, Math.cos(a) * r, s * Math.sin(a) * r));
      }
      put(tSq, taperTube(pts, 0.03, 0.022, 32, 10), M.shell);
    }
  // the spine: white plates fore and aft, a clear glass strip between them over silver cylinders
  plate(tSq, RT, 0.1, 0.68, -24, 24, 1, {rivets: 3});
  plate(tSq, RT, -1.04, -0.56, -22, 22, 1, {rivets: 2});
  const canopy = grp(tSq);
  {
    const gl = put(canopy, sweepX(shellP(-0.58, 0.08, (u) => RT(-0.58 + 0.66 * u) + 0.012, 0.012, 20), {a0: -36 * D2R, a1: 36 * D2R, segs: 24}), M.canopy);
    clear.push(gl);
    // the glass's rim: thin green lines at both ends
    for (const x of [-0.58, 0.07]) put(canopy, ring(x, x + 0.01, RT(x) + 0.004, RT(x) + 0.026, 0.002, {a0: -36 * D2R, a1: 36 * D2R, segs: 24}), M.green);
  }
  // under the glass: three silver cylinders and a pair of pistons along the spine
  const spineMech = grp(torso);
  for (const [z, r] of [[0, 0.04], [-0.085, 0.03], [0.085, 0.03]]) {
    const y = RT(-0.25) * TSQ - 0.07 - Math.abs(z) * 0.4;
    put(spineMech, cylX(r, r, 0.5, 20), M.steel, -0.26, y, z);
    for (const x of [-0.5, -0.36, -0.16, -0.02]) put(spineMech, cylX(r * 1.18, r * 1.18, 0.02, 20), M.graphite, x, y, z);
  }
  piston(spineMech, [-0.56, RT(-0.4) * TSQ - 0.15, 0.04], [0.04, RT(0) * TSQ - 0.14, 0.05], 0.018);
  anchor('GLASS SPINE', spineMech, -0.25, RT(-0.25) * TSQ, 0);

  // ================================================================ neck
  const neck = grp(body, 0.5, 0.48, 0);
  const NECK_DIR = new V3(0.36, 0.12, 0);
  aimX(neck, NECK_DIR);
  {
    const L = NECK_DIR.length() + 0.06;
    put(neck, cylX(0.13, 0.15, L, 28), M.black, L / 2, 0, 0);
    for (let k = 0; k < 4; k++) put(neck, ring(0.04 + k * 0.09, 0.07 + k * 0.09, 0.12, 0.165, 0.01), M.graphite);
    const nR = () => 0.17;
    plate(neck, nR, 0.0, 0.17, -60, 60, 1, {t: 0.02});
    plate(neck, nR, 0.2, 0.36, -55, 55, 1, {t: 0.02});
    for (const s of sides) plate(neck, () => 0.16, 0.02, 0.3, 66, 118, s, {t: 0.018, rivets: 2});
    for (const s of sides) {
      piston(neck, [0.0, -0.08, s * 0.12], [0.34, -0.04, s * 0.1], 0.016);
      hose(neck, [[0.0, 0.04, s * 0.15], [0.18, 0.08, s * 0.17], [0.36, 0.02, s * 0.14]], 0.01);
    }
  }

  // ================================================================ head
  const head = grp(body, 0.98, 0.6, 0);
  head.scale.setScalar(1.32);
  const hSq = grp(head);
  hSq.scale.set(1, 0.96, 1.12);
  put(hSq, solid(HX0 + 0.01, HX1 - 0.005, (u) => RHd(HX0 + 0.01 + (HX1 - HX0 - 0.015) * u) * 0.94, {segs: 40}, 36), M.black);
  const face = grp(hSq);
  for (const s of sides) {
    plate(face, RHd, -0.12, 0.16, 58, 128, s, {rivets: 2}); // cheek
    plate(face, RHd, -0.22, -0.04, 70, 140, s, {t: 0.02}); // jaw hinge
    plate(face, RHd, 0.0, 0.16, 132, 175, s, {t: 0.02}); // chin side
  }
  plate(face, RHd, -0.02, 0.165, -54, 54, 1, {rivets: 1}); // forehead
  for (const s of sides) plate(face, RHd, 0.06, 0.15, 28, 62, s, {off: 0.012, t: 0.02}); // brow
  plate(face, RHd, 0.165, 0.25, -130, 130, 1, {t: 0.024}); // muzzle
  plate(face, RHd, 0.12, 0.245, 126, 234, 1, {t: 0.022}); // chin
  // the back of the skull: a clear dome over small gears
  const skull = grp(hSq);
  {
    const gl = put(skull, sweepX(shellP(-0.235, -0.01, (u) => RHd(-0.235 + 0.225 * u) + 0.006, 0.01, 18), {a0: -66 * D2R, a1: 66 * D2R, segs: 24}), M.canopy);
    clear.push(gl);
    
    for (const [x, y, z, r, n] of [[-0.12, 0.12, 0.05, 0.05, 11], [-0.08, 0.15, -0.06, 0.04, 9], [-0.17, 0.08, -0.02, 0.035, 9]]) {
      const g = spinner(grp(skull, x, y, z), AX, 1.4);
      g.rotation.z = 0.6;
      put(g, gearGeo(n, r, r * 0.85, 0.02, r * 0.2).rotateY(Math.PI / 2), M.brass);
    }
    put(skull, cylX(0.025, 0.025, 0.16, 14), M.steel, -0.12, 0.1, 0.0);
  }
  // the eyes: big glossy black lenses with a thin green ring and dark bezels, looking forward and out
  const eyes = [];
  for (const s of sides) {
    const e = grp(head, 0.15, 0.04, s * 0.104);
    aimX(e, new V3(1, 0.05, s * 0.62));
    const Rr = 0.056;
    put(e, ring(-0.04, 0.012, Rr * 0.8, Rr * 1.12, 0.01), M.black);
    put(e, new THREE.TorusGeometry(Rr * 1.0, 0.0042, 10, 48).rotateY(Math.PI / 2), M.green, 0.012, 0, 0);
    put(e, ring(-0.03, 0.006, Rr * 0.62, Rr * 0.86, 0.004), M.graphite);
    const inner = put(e, new THREE.SphereGeometry(Rr * 0.96, 40, 20, 0, Math.PI * 2, 0, 1.3), M.lens);
    inner.rotation.z = -Math.PI / 2;
    inner.position.x = -Rr * 0.32;
    const gl = put(e, new THREE.SphereGeometry(Rr * 0.99, 40, 20, 0, Math.PI * 2, 0, 1.25), M.lensGlass);
    gl.rotation.z = -Math.PI / 2;
    gl.position.x = -Rr * 0.3;
    clear.push(gl);
    eyes.push(e);
    anchor(s < 0 ? 'OPTIC L' : 'OPTIC R', e, 0.03, 0, 0);
  }
  // the nose, the mouth seam, whisker pores and whiskers
  {
    const n = put(head, new THREE.SphereGeometry(0.03, 20, 12), M.nose, 0.262, 0.02, 0);
    n.scale.set(0.55, 0.45, 0.8);
    put(head, rbox(0.006, 0.05, 0.006, 0.002), M.black, 0.262, -0.025, 0);
    for (const s of sides) {
      put(head, tube([[0.262, -0.05, 0], [0.252, -0.06, s * 0.03], [0.232, -0.055, s * 0.055]], 0.003, 16, 6), M.black);
      for (let k = 0; k < 9; k++) {
        const a = (k % 3) * 0.022;
        decal(head, new THREE.SphereGeometry(0.004, 6, 4), M.black, new THREE.Matrix4().makeTranslation(0.226 - Math.floor(k / 3) * 0.018, -0.02 - a, s * (0.06 + Math.floor(k / 3) * 0.012)));
      }
      for (let k = 0; k < 5; k++) {
        const y0 = -0.025 - k * 0.012;
        const dy = -0.12 + k * 0.055;
        put(head, tube([[0.22, y0, s * 0.07], [0.2, y0 + dy * 0.35, s * 0.2], [0.17, y0 + dy, s * 0.34]], 0.0022, 24, 5), M.whisker);
      }
    }
  }
  // the ears: a white half-cone shell, a milky inner membrane with veins, green edges and a green tip
  const ears = [];
  for (const s of sides) {
    const e = grp(head, -0.05, 0.14, s * 0.12);
    e.rotation.set(s * 0.32, -s * 0.3, 0.12);
    const H = 0.3;
    const RB = 0.11;
    put(e, new THREE.ConeGeometry(RB, H, 28, 1, true, Math.PI, Math.PI).translate(0, H / 2, 0), M.shellD);
    put(e, new THREE.ConeGeometry(RB * 1.05, H * 1.01, 28, 1, true, Math.PI * 1.04, Math.PI * 0.92).translate(-0.006, H * 0.5, 0), M.shellD);
    for (const zz of [-RB, RB]) put(e, tube([[0, 0, zz], [0, H * 0.5, zz * 0.5], [0, H * 0.97, 0]], 0.009, 24, 8), M.shell);
    put(e, new THREE.ConeGeometry(RB * 0.93, H * 0.95, 28, 1, true, Math.PI, Math.PI).translate(-0.002, H * 0.475, 0), M.shellIn);
    const sh = new THREE.Shape();
    sh.moveTo(-RB * 0.95, 0);
    sh.quadraticCurveTo(-RB * 0.5, H * 0.55, 0, H * 0.96);
    sh.quadraticCurveTo(RB * 0.5, H * 0.55, RB * 0.95, 0);
    sh.lineTo(-RB * 0.95, 0);
    const mem = put(e, new THREE.ShapeGeometry(sh, 16).rotateY(Math.PI / 2), M.ear, -0.003, 0, 0);
    clear.push(mem);
    for (let k = 0; k < 5; k++) {
      const z0 = (k - 2) * 0.035;
      put(e, tube([[-0.006, 0.02, z0], [-0.006, H * 0.4, z0 * 0.6 + 0.01 * Math.sin(k)], [-0.006, H * (0.62 + 0.06 * (2 - Math.abs(k - 2))), z0 * 0.2]], 0.0018, 16, 4), M.earVein);
    }
    for (const zz of [-RB, RB]) put(e, tube([[0, H * 0.55, zz * 0.48], [0, H * 0.8, zz * 0.2], [0, H, 0]], 0.0035, 24, 6), M.green);
    put(e, new THREE.ConeGeometry(0.018, 0.05, 12).translate(0, H - 0.01, 0), M.green);
    ears.push(e);
    anchor(s < 0 ? 'EAR L' : 'EAR R', e, 0, H * 0.6, 0);
  }
  anchor('HEAD', head, 0.1, 0.1, 0);

  // ================================================================ legs
  // a leg is a chain of joints in its plane; each joint turns about z, its segment hangs along -y. Angles are absolute
  // from straight down, + toward the nose. The far legs are mirrored so their green rings face out.
  const legs = [];
  const buildLeg = (name, s, hip, segs, paw) => {
    const mount = grp(body, ...hip);
    mount.scale.z = s; // the near side (s = -1) is mirrored: +z local is always the outside
    const joints = [];
    let parent = mount;
    segs.forEach((sg, i) => {
      const j = grp(parent, 0, i === 0 ? 0 : -segs[i - 1].len, 0);
      joints.push(j);
      const {len, r0, r1} = sg;
      // the joint drum and the dark link
      wheelZ(j, Math.max(r0 * 0.62, 0.035), r0 * 2.15, true, i === 0 ? 14 : 0);
      put(j, rbox(r0 * 0.75, len, r0 * 0.6, 0.01), M.black, 0, -len / 2, 0);
      // the armour: an upper and a lower curved plate over the front and the outside, the back left open
      const rf = (x) => (r0 + (r1 - r0) * (x / len)) * (1 + (sg.bulge ?? 0.18) * Math.sin(Math.PI * clamp(x / len, 0, 1)));
      const shell = grp(j);
      shell.rotation.z = -Math.PI / 2; // local +x of the sweep runs down the segment
      const outer = sg.outer ?? [-95, 250];
      const cut = sg.cut ?? 0.52;
      plate(shell, (x) => rf(x) * (1 - 0.25 * Math.pow((x / len - 0.5) * 2, 6)), len * 0.15, len * cut, outer[0], outer[1], 1, {t: 0.02, rivets: sg.rivets ?? 2, green: sg.green ? 'x1' : null});
      plate(shell, (x) => rf(x) * (1 - 0.3 * Math.pow((x / len - 0.5) * 2, 6)) * 0.96, len * (cut + 0.025), len * 0.86, outer[0] + 6, outer[1] - 6, 1, {t: 0.018, rivets: 1});
      // a piston down the back of the segment and a hose down its side
      piston(j, [-r0 * 1.05, -len * 0.12, r0 * 0.35], [-r1 * 1.0, -len * 0.85, r1 * 0.3], Math.max(0.012, r1 * 0.2));
      hose(j, [[-r0 * 0.6, -len * 0.1, -r0 * 0.6], [-r0 * 0.95, -len * 0.5, -r0 * 0.5], [-r1 * 0.6, -len * 0.9, -r1 * 0.6]], 0.0085);
      parent = j;
    });
    // the paw: a white pad shell with four rounded toes, dark gaps, thin green claw rims at the toes' fronts
    const pj = grp(parent, 0, -segs[segs.length - 1].len, 0);
    joints.push(pj);
    wheelZ(pj, 0.036, 0.075, true);
    const pw = grp(pj, 0.02, -paw.h * 0.45, 0);
    const base = put(pw, new THREE.SphereGeometry(paw.r, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), M.shell);
    base.scale.set(1.05, 0.8, 0.9);
    put(pw, cylZ(paw.r * 0.75, paw.r * 0.75, paw.r * 1.4, 20), M.black, 0, -paw.h * 0.15, 0);
    for (let k = 0; k < 4; k++) {
      const a = (-0.5 + k / 3) * 1.25;
      const tg = grp(pw, Math.cos(a) * paw.r * 0.78, -paw.h * 0.32, Math.sin(a) * paw.r * 0.88);
      tg.rotation.y = -a;
      const toe = put(tg, new THREE.SphereGeometry(paw.r * 0.4, 20, 14), M.shell);
      toe.scale.set(1.3, 0.85, 0.95);
      put(tg, new THREE.TorusGeometry(paw.r * 0.33, paw.r * 0.045, 6, 20, Math.PI).rotateX(Math.PI / 2).rotateY(-Math.PI / 2), M.green, paw.r * 0.16, -paw.r * 0.2, 0);
      put(tg, new THREE.SphereGeometry(paw.r * 0.18, 10, 8), M.black, -paw.r * 0.28, -paw.r * 0.1, 0);
    }
    const L = {name, s, mount, joints, segs, paw, hip: new V3(...hip)};
    legs.push(L);
    anchor(name, joints[1], 0, 0, 0);
    return L;
  };
  const FRONT = [
    {len: 0.42, r0: 0.12, r1: 0.085, green: true, rivets: 1, bulge: 0.18},
    {len: 0.46, r0: 0.09, r1: 0.072, outer: [-60, 200]},
    {len: 0.12, r0: 0.068, r1: 0.064, cut: 0.48, rivets: 0, bulge: 0.05},
  ];
  const HIND = [
    {len: 0.44, r0: 0.17, r1: 0.1, green: true, rivets: 1, outer: [-100, 255], bulge: 0.22},
    {len: 0.4, r0: 0.09, r1: 0.07, outer: [-60, 200]},
    {len: 0.25, r0: 0.068, r1: 0.062, rivets: 0, bulge: 0.08},
  ];
  const PAW = {r: 0.095, h: 0.1};
  buildLeg('LEG FL', -1, [0.4, 0.22, -0.22], FRONT, PAW);
  buildLeg('LEG FR', 1, [0.4, 0.22, 0.22], FRONT, PAW);
  buildLeg('LEG HL', -1, [-0.86, 0.3, -0.22], HIND, PAW);
  buildLeg('LEG HR', 1, [-0.86, 0.3, 0.22], HIND, PAW);

  // ================================================================ tail
  const tail = grp(body);
  const TAIL_PTS = [[-1.16, 0.5, 0], [-1.33, 0.62, 0], [-1.44, 0.86, 0.02], [-1.46, 1.12, 0.03], [-1.4, 1.34, 0.03], [-1.26, 1.46, 0.02], [-1.1, 1.44, 0.01], [-1.0, 1.33, 0]];
  const tailSegs = [];
  {
    const curve = new THREE.CatmullRomCurve3(TAIL_PTS.map((p) => new V3(...p)), false, 'catmullrom', 0.5);
    const N = 12;
    const total = curve.getLength();
    const step = total / N;
    for (let i = 0; i < N; i++) {
      const u0 = i / N;
      const r = 0.072 - 0.036 * Math.pow(u0, 0.9);
      const p = curve.getPointAt(u0);
      const d = curve.getTangentAt(Math.min(1, u0 + 0.5 / N));
      const g = grp(tail, p.x, p.y, p.z);
      aimX(g, d);
      const sl = step * 0.78;
      // a dark joint collar, a thin green ring, a gunmetal bushing, then the white segment
      put(g, ring(0, step * 0.22, 0, r * 0.82, 0.004, {segs: 24}), M.black);
      put(g, ring(step * 0.06, step * 0.11, r * 0.78, r * 0.9, 0.002, {segs: 32}), M.green);
      put(g, ring(step * 0.12, step * 0.2, r * 0.5, r * 0.84, 0.003, {segs: 24}), M.gunmetal);
      const r1 = 0.072 - 0.036 * Math.pow((i + 1) / N, 0.9);
      put(g, solid(step * 0.2, step * 0.2 + sl, (u) => (r + (r1 - r) * u) * (1 - 0.5 * Math.pow(Math.abs(u - 0.5) * 2, 8)), {segs: 28}, 16), M.shell);
      if (i % 3 === 1) for (let k = 0; k < 4; k++) bolt(g, step * 0.2 + sl * 0.5, (k / 4) * Math.PI * 2 + 0.4, r * 0.98, 0.8);
      tailSegs.push(g);
    }
    // the tip: a white cone with a green cap
    const tp = curve.getPointAt(1);
    const tg = grp(tail, tp.x, tp.y, tp.z);
    aimX(tg, curve.getTangentAt(1));
    put(tg, solid(-0.01, 0.09, (u) => 0.034 * Math.pow(1 - u, 0.7), {segs: 24}, 12), M.shell);
    put(tg, solid(0.06, 0.1, (u) => 0.016 * (1 - u), {segs: 16}, 6), M.green);
    anchor('TAIL', tail, ...TAIL_PTS[4]);
  }

  S.flush();
  {
    const bump = (x, c, w) => Math.exp(-Math.pow((x - c) / w, 2));
    const deform = (o) => {
      if (!o.isMesh || o.geometry.userData.deformed) return;
      o.geometry.userData.deformed = true;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i);
        const k = y < 0 ? 1 + 0.12 * bump(x, 0.35, 0.32) - 0.16 * bump(x, -0.42, 0.32) : 1 + 0.07 * bump(x, 0.32, 0.18) - 0.05 * bump(x, -0.25, 0.25);
        p.setY(i, y * k);
      }
      p.needsUpdate = true;
      o.geometry.computeVertexNormals();
    };
    for (const c of [...tSq.children]) (c.isMesh ? [c] : c.children).forEach(deform);
  }

  // ---------------------------------------------------------------- pose
  // state: {legs: [[θ...] per leg, absolute from down], head: {yaw, pitch}, t, spinT}
  const q = new THREE.Quaternion();
  const pose = ({legAngles = null, headYaw = 0.62, headPitch = -0.1, t = 0, spinT = 0} = {}) => {
    head.rotation.set(0, headYaw, headPitch, 'YXZ');
    head.rotation.order = 'YXZ';
    if (legAngles)
      legs.forEach((L, i) => {
        const A = legAngles[i];
        let prev = 0;
        L.joints.forEach((j, k) => {
          const a = A[k] ?? prev;
          j.rotation.z = a - prev;
          prev = a;
        });
      });
    for (const sp of spinners) sp.obj.quaternion.copy(sp.q0).multiply(q.setFromAxisAngle(sp.axis, sp.rate * spinT));
    for (let i = 0; i < tailSegs.length; i++) {
      // a slow sway down the tail, stronger toward the tip
    }
  };

  root.traverse((o) => {
    if (o.isMesh && o.material && (o.material.transparent || o.material.transmission > 0)) {
      o.castShadow = false;
      if (!clear.includes(o)) clear.push(o);
    }
  });
  return {root, pose, clear, M, anchors, legs, head, tail, torso, plates, mech, canopy, ears, eyes};
}

// ---------------------------------------------------------------- planar IK for a leg
// From the hip to a foot point (in the body's x, y), the last segment held at angle `last`, the knee bending toward
// `bend` (-1 back for a front leg's elbow, +1 forward for a hind knee). Returns absolute angles for every joint plus
// the paw's.
export function legAngles(L, foot, last, paw = 0) {
  const [l1, l2, l3] = L.segs.map((s) => s.len);
  const wx = foot[0] - l3 * Math.sin(last) - L.hip.x;
  const wy = foot[1] + l3 * Math.cos(last) - L.hip.y;
  const D = Math.min(Math.hypot(wx, wy), l1 + l2 - 1e-4);
  const phi = Math.atan2(wx, -wy);
  const al = Math.acos(clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1));
  const bend = L.name.includes('F') && !L.name.includes('H') ? -1 : 1;
  const t1 = phi + bend * al;
  const ex = l1 * Math.sin(t1);
  const ey = -l1 * Math.cos(t1);
  const t2 = Math.atan2(wx - ex, -(wy - ey));
  return [t1, t2, last, paw];
}
