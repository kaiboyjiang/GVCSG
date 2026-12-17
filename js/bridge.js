import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Detailed greebled cockpit / bridge interiors drawn in camera space (camera at origin looking down -Z).
// Each hull family gets a distinct layout merged into a handful of meshes (frame, panel, trim, dark, scr, lit, glass),
// plus live real-data MFD screens, a 3D hologram projector for targeted objects (ships/stations/gates/planets/belts/self),
// animated HOTAS flight controls, and clickable physical cockpit switches.

const KIND = {
  hornet: 'fighter', wisp: 'fighter', kestrel: 'fighter', corvid: 'fighter', valkyrie: 'fighter', mantis: 'fighter', talon: 'fighter', tern: 'civil', ox: 'civil', harbinger: 'command', buccaneer: 'clan', liquidator: 'combine', jackal: 'clan',
  lancer: 'fighter', hyena: 'clan', heron: 'civil', caravel: 'civil', citadel: 'command', vulture: 'clan', collector: 'combine', osprey: 'fighter', pelican: 'civil', starling: 'civil', tempest: 'command', scorpion: 'clan', brigand: 'clan', arbiter: 'combine', kite: 'fighter', wasp: 'clan', prospector: 'civil', mercy: 'civil', warlord: 'clan', bulwark: 'command', notary: 'combine', rampart: 'command', grapple: 'civil', comet: 'fighter', ranger: 'fighter', mauler: 'clan', junker: 'clan', bailiff: 'combine', pike: 'fighter', spindle: 'civil', prism: 'civil', hive: 'command', empyrean: 'command', barnacle: 'clan', furnace: 'clan', binder: 'combine', albatross: 'civil', wyvern: 'command', lantern: 'civil', basilisk: 'command', magpie: 'clan', anvil: 'clan', tribunal: 'combine', mirage: 'fighter', phalanx: 'command', ferry: 'civil', harpoon: 'fighter', ratchet: 'clan', galleon: 'clan', warrant: 'combine', marlin: 'fighter', carrack: 'civil', cyclops: 'command', condor: 'command', scarab: 'clan', cricket: 'clan', dragon: 'clan', hellhound: 'clan', wrecker: 'clan', spider: 'clan', shark: 'clan', harpy: 'clan', viper: 'clan', assessor: 'combine', manta: 'fighter', zephyr: 'civil', convoy: 'civil', corona: 'command', totem: 'clan', kraken: 'clan', ledger: 'combine', hammerhead: 'command', orchard: 'civil', aegis: 'fighter', trident: 'command', hermit: 'clan', leech: 'clan', quota: 'combine', halo: 'fighter', gemini: 'command', triad: 'command', pearl: 'civil', gantry: 'clan', scythe: 'clan', monolith: 'combine', gladius: 'fighter', halberd: 'command', nomad: 'civil', skiff: 'civil', gorger: 'clan', banshee: 'clan', executor: 'combine', auditor: 'combine',
  mule: 'civil', atlas: 'civil', aurora: 'civil', courier: 'civil', monarch: 'civil', vanguard: 'command',
  warden: 'command', sabre: 'command', bastion: 'command', paladin: 'command', sovereign: 'command', leviathan: 'command',
  raider: 'clan', cutlass: 'clan', reaver: 'clan', marauder: 'clan', ravager: 'clan',
  unit: 'combine', enforcer: 'combine', crate: 'combine', commuter: 'combine', compliance: 'combine'
};
const LUXURY = new Set(['paladin', 'sabre', 'aurora', 'monarch', 'lantern']);
export const bridgeKind = (hull) => KIND[hull] || 'fighter';

const ONE = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
const col = (r, g, b) => new THREE.Color(r, g, b);

const STYLE = {
  fighter: {
    frame: [0x2b3037, 0.84, 0.38], panel: [0x1a1e24, 0.52, 0.62], trim: [0x4c545f, 0.88, 0.32], dark: [0x0f1216, 0.25, 0.88],
    ink: [164, 218, 236], dim: [86, 122, 138], bg: '#05090c',
    accent: col(0.28, 0.82, 0.96), warn: col(1.0, 0.48, 0.14), ok: col(0.32, 0.9, 0.56),
    keys: [col(0.32, 0.82, 0.98), col(0.32, 0.9, 0.56), col(1.0, 0.58, 0.16)], glass: col(0.03, 0.09, 0.11),
    lights: [
      [[0, -0.22, -0.82], col(0.56, 0.7, 0.82), 1.4],
      [[-0.86, -0.26, -0.64], col(0.46, 0.6, 0.74), 1.05],
      [[0.86, -0.26, -0.64], col(0.46, 0.6, 0.74), 1.05],
      [[0, 0.84, -0.45], col(0.7, 0.76, 0.84), 0.75],
      [[0, -0.62, -0.42], col(0.38, 0.54, 0.68), 0.58],
      [[-0.68, 0.42, -0.82], col(0.86, 0.66, 0.38), 0.28],
      [[0.68, 0.42, -0.82], col(0.48, 0.68, 0.78), 0.38],
      [[0, 0.38, 0.52], col(0.5, 0.56, 0.64), 0.44]
    ]
  },
  command: {
    frame: [0x2a2f36, 0.84, 0.36], panel: [0x1e232a, 0.5, 0.58], trim: [0x505864, 0.86, 0.3], dark: [0x101318, 0.25, 0.85],
    ink: [176, 212, 238], dim: [96, 120, 146], bg: '#05080d',
    accent: col(0.38, 0.76, 1.0), warn: col(1.0, 0.32, 0.16), ok: col(0.36, 0.88, 0.58),
    keys: [col(0.38, 0.76, 1.0), col(0.86, 0.9, 0.98), col(1.0, 0.42, 0.2)], glass: col(0.04, 0.1, 0.2),
    lights: [
      [[0, 1.05, -1.55], col(0.72, 0.78, 0.86), 1.3],
      [[0, -0.42, -1.08], col(0.5, 0.66, 0.8), 1.3],
      [[-1.35, -0.25, -0.95], col(0.46, 0.6, 0.74), 0.9],
      [[1.35, -0.25, -0.95], col(0.46, 0.6, 0.74), 0.9],
      [[-2.2, 0.2, -1.6], col(0.76, 0.34, 0.24), 0.55],
      [[2.2, 0.2, -1.6], col(0.76, 0.34, 0.24), 0.55],
      [[0, 0.98, 1.1], col(0.64, 0.7, 0.78), 0.88],
      [[0, -1.15, 0.35], col(0.42, 0.54, 0.68), 0.52]
    ]
  },
  civil: {
    frame: [0x4c4a45, 0.62, 0.48], panel: [0x5e5950, 0.28, 0.72], trim: [0x393834, 0.76, 0.4], dark: [0x151412, 0.2, 0.9],
    ink: [164, 228, 174], dim: [94, 138, 102], bg: '#060a07',
    accent: col(1.0, 0.7, 0.3), warn: col(1.0, 0.34, 0.16), ok: col(0.42, 0.92, 0.52),
    keys: [col(1.0, 0.7, 0.28), col(0.46, 0.92, 0.52), col(0.95, 0.88, 0.74)], glass: col(0.06, 0.08, 0.04),
    lights: [
      [[0, 0.86, -1.15], col(0.78, 0.82, 0.86), 1.0],
      [[0, -0.32, -1.0], col(0.56, 0.74, 0.68), 0.88],
      [[-1.15, -0.22, -0.78], col(0.76, 0.72, 0.64), 0.72],
      [[1.15, -0.22, -0.78], col(0.76, 0.72, 0.64), 0.72],
      [[-1.2, 0.9, 0.6], col(0.78, 0.82, 0.86), 0.62],
      [[1.2, 0.9, 0.6], col(0.78, 0.82, 0.86), 0.62],
      [[0, -0.75, -0.55], col(0.46, 0.64, 0.62), 0.46],
      [[0, 0.5, 0.8], col(0.68, 0.72, 0.76), 0.4]
    ]
  },
  clan: {
    frame: [0x382a20, 0.62, 0.76], panel: [0x463022, 0.38, 0.86], trim: [0x5a4636, 0.72, 0.58], dark: [0x130e0b, 0.2, 0.94],
    ink: [240, 144, 92], dim: [148, 84, 52], bg: '#0b0604',
    accent: col(1.0, 0.38, 0.14), warn: col(1.0, 0.18, 0.08), ok: col(0.5, 0.9, 0.34),
    keys: [col(1.0, 0.3, 0.12), col(1.0, 0.64, 0.14), col(0.45, 0.92, 0.34)], glass: col(0.1, 0.03, 0.02),
    lights: [
      [[0.68, 0.56, -0.95], col(0.88, 0.54, 0.32), 1.2],
      [[-0.78, -0.3, -0.72], col(0.78, 0.48, 0.28), 0.78],
      [[0.78, -0.3, -0.72], col(0.72, 0.44, 0.26), 0.7],
      [[0, -0.32, -0.92], col(0.76, 0.36, 0.24), 0.75],
      [[-0.86, -0.38, -0.82], col(0.48, 0.72, 0.95), 0.0], // loose-wire spark light (flashes dynamically!)
      [[0, 0.84, -0.15], col(0.58, 0.64, 0.7), 0.5],
      [[0, 0.5, 0.6], col(0.56, 0.5, 0.46), 0.42],
      [[0, -0.85, -0.35], col(0.68, 0.24, 0.18), 0.38]
    ]
  },
  combine: {
    frame: [0x2b2e2a, 0.74, 0.48], panel: [0x3b3e38, 0.38, 0.66], trim: [0x585c52, 0.82, 0.36], dark: [0x131412, 0.22, 0.9],
    ink: [236, 202, 102], dim: [142, 122, 64], bg: '#080905',
    accent: col(1.0, 0.78, 0.26), warn: col(1.0, 0.38, 0.12), ok: col(0.58, 0.92, 0.48),
    keys: [col(1.0, 0.8, 0.26), col(0.82, 0.9, 0.8), col(1.0, 0.42, 0.12)], glass: col(0.06, 0.07, 0.03),
    lights: [
      [[0, 0.84, -1.12], col(0.74, 0.84, 0.84), 1.25],
      [[0, -0.34, -0.98], col(0.84, 0.74, 0.46), 0.82],
      [[-0.95, -0.24, -0.78], col(0.58, 0.7, 0.72), 0.7],
      [[0.95, -0.24, -0.78], col(0.58, 0.7, 0.72), 0.7],
      [[0, 0.85, 0.35], col(0.72, 0.82, 0.82), 0.82],
      [[0, -0.7, -0.4], col(0.76, 0.66, 0.38), 0.42],
      [[-1.2, 0.35, -0.8], col(0.5, 0.62, 0.64), 0.45],
      [[1.2, 0.35, -0.8], col(0.5, 0.62, 0.64), 0.45]
    ]
  }
};

// Mismatched salvaged aerospace bolt & rust palettes (no brassy steampunk — industrial steel/iron/oxidized copper/paint)
const CLAN_BOLTS = [col(0.55, 0.58, 0.62), col(0.46, 0.22, 0.12), col(0.62, 0.34, 0.18), col(0.58, 0.18, 0.14), col(0.38, 0.44, 0.42), col(0.68, 0.56, 0.22)];
const STD_BOLTS = [col(0.42, 0.46, 0.5), col(0.34, 0.38, 0.42)];
const RUST_COLS = [col(0.36, 0.16, 0.09), col(0.48, 0.23, 0.11), col(0.28, 0.24, 0.21), col(0.42, 0.29, 0.18)];
const WIRE_COLS = [col(0.82, 0.18, 0.14), col(0.92, 0.74, 0.14), col(0.18, 0.48, 0.85), col(0.24, 0.68, 0.32), col(0.85, 0.42, 0.12)];
const HAZARD_Y = col(0.95, 0.76, 0.1);
const HAZARD_K = col(0.08, 0.09, 0.1);
const GUARD_RED = col(0.82, 0.14, 0.1);

function mat(p = [0, 0, 0], r = [0, 0, 0], parent) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2], 'YXZ')), ONE);
  return parent ? parent.clone().multiply(m) : m;
}

function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }

function fmtDist(d) {
  if (d >= 1000000) return `${(d / 1000000).toFixed(1)} Mm`;
  if (d >= 1000) return `${(d / 1000).toFixed(d >= 10000 ? 0 : 1)} km`;
  return `${Math.round(d)} m`;
}

// ------------------------------------------------------------------ procedural geometry kit
class Kit {
  constructor(S) {
    this.S = S;
    this.L = { frame: [], panel: [], trim: [], dark: [], props: [], scr: [], lit: [], glass: [] };
    this.holoPos = [0, -0.34, -0.88];
    this.holoRadius = 0.11;
    this.stickSpec = null;
    this.throttleSpec = null;
    this.pedalSpec = null;
    this.gaugeSpecs = [];
    this.toggleSpecs = [];
    this.btnSpecs = [];
  }
  add(list, g, m, c) {
    if (m) g.applyMatrix4(m);
    if (g.index) g = g.toNonIndexed();
    if (list === 'lit' || list === 'props') {
      const cc = c || (list === 'lit' ? this.S.accent : col(0.55, 0.58, 0.62));
      const n = g.attributes.position.count, a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { a[i * 3] = cc.r; a[i * 3 + 1] = cc.g; a[i * 3 + 2] = cc.b; }
      g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    }
    this.L[list].push(g);
  }
  box(list, w, h, d, p, r, parent, c) { this.add(list, new THREE.BoxGeometry(w, h, d), mat(p, r, parent), c); }
  cyl(list, rt, rb, h, p, r, parent, c, seg = 10) { this.add(list, new THREE.CylinderGeometry(rt, rb, h, seg), mat(p, r, parent), c); }
  torus(list, R, t, p, r, parent, c, seg = 28) { this.add(list, new THREE.TorusGeometry(R, t, 6, seg), mat(p, r, parent), c); }
  bar(list, a, b, w, d, c) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), dir = B.clone().sub(A);
    const len = dir.length();
    if (len < 1e-4) return;
    const g = new THREE.BoxGeometry(w, len, d);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, dir.normalize()));
    g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
    this.add(list, g, null, c);
  }
  tube(list, pts, r, seg = 16, c) {
    const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)));
    this.add(list, new THREE.TubeGeometry(curve, seg, r, 6, false), null, c);
  }
  // armored cable with periodic mounting clamps
  cable(pts, r = 0.014, clamps = 3, list = 'dark', c = null) {
    const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)));
    this.add(list, new THREE.TubeGeometry(curve, 18, r, 6, false), null, c);
    for (let i = 1; i <= clamps; i++) {
      const u = i / (clamps + 1);
      const p = curve.getPoint(u), tan = curve.getTangent(u);
      const g = new THREE.CylinderGeometry(r * 1.45, r * 1.45, r * 1.8, 8);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, tan));
      g.translate(p.x, p.y, p.z);
      this.add('trim', g);
    }
  }
  // row of hex bolts with flange washers; pass palette for mismatched salvaged bolt colors
  rivets(a, b, n, r = 0.009, palette = null, seed = 1) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), rr = rng(seed);
    for (let i = 0; i < n; i++) {
      const u = n === 1 ? 0.5 : i / (n - 1);
      const p = A.clone().lerp(B, u);
      if (palette) {
        const bc = palette[Math.floor(rr() * palette.length)];
        this.cyl('props', r * 1.38, r * 1.38, r * 0.35, [p.x, p.y, p.z], [Math.PI / 2, 0, 0], null, col(0.24, 0.26, 0.28), 8);
        this.cyl('props', r, r, r * 1.05, [p.x, p.y, p.z + r * 0.35], [Math.PI / 2, rr() * 1.2, 0], null, bc, 6);
      } else {
        this.cyl('trim', r, r, r * 0.9, [p.x, p.y, p.z], [Math.PI / 2, 0, 0], null, null, 6);
      }
    }
  }
  // hex bolts placed directly on a console face
  faceBolts(face, x0, y0, w, h, palette = STD_BOLTS, seed = 3) {
    const rr = rng(seed);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const bc = palette[Math.floor(rr() * palette.length)];
      this.cyl('props', 0.0085, 0.0085, 0.005, [x0 + sx * w * 0.5, y0 + sy * h * 0.5, 0.008], [Math.PI / 2, rr() * 1.5, 0], face, bc, 6);
    }
  }
  // yellow-and-black striped aerospace emergency yank / ejection pull handle
  yankHandle(pos, rot = [0, 0, 0], scale = 1, parent = null) {
    const m = mat(pos, rot, parent);
    const s = scale;
    // bolted housing bracket
    this.box('frame', 0.095 * s, 0.036 * s, 0.042 * s, [0, 0, 0], [0, 0, 0], m);
    this.box('props', 0.088 * s, 0.012 * s, 0.006 * s, [0, 0.012 * s, 0.021 * s], [0, 0, 0], m, GUARD_RED);
    // twin pull stalks
    for (const sx of [-1, 1]) {
      this.cyl('trim', 0.007 * s, 0.007 * s, 0.048 * s, [sx * 0.032 * s, -0.028 * s, 0.016 * s], [0.22, 0, 0], m, null, 8);
    }
    // striped yellow/black grip bar (5 alternating hazard bands)
    const segs = 5, bw = (0.084 * s) / segs;
    for (let i = 0; i < segs; i++) {
      this.cyl('props', 0.013 * s, 0.013 * s, bw, [-0.042 * s + (i + 0.5) * bw, -0.052 * s, 0.026 * s], [0, 0, Math.PI / 2], m, i % 2 === 0 ? HAZARD_Y : HAZARD_K, 10);
    }
  }
  // physical red flip-up aerospace safety switch guard on a console face
  safetyGuard(face, x, y, open = false, scale = 1) {
    const s = scale;
    this.cyl('trim', 0.009 * s, 0.01 * s, 0.01 * s, [x, y, 0.012 * s], [Math.PI / 2, 0, 0], face, null, 8);
    this.cyl('trim', 0.0035 * s, 0.0035 * s, 0.024 * s, [x, y + (open ? 0.005 : -0.005) * s, 0.024 * s], [open ? 1.15 : 1.95, 0, 0], face, null, 6);
    const gm = mat([x, y + 0.016 * s, 0.016 * s], [open ? -1.1 : 0, 0, 0], face);
    this.box('props', 0.022 * s, 0.038 * s, 0.018 * s, [0, -0.018 * s, 0.012 * s], [0, 0, 0], gm, GUARD_RED);
  }
  // exposed colorful dangling/looped wiring bundles with electrical tape wraps (for half-finished pirate interiors)
  exposedWires(curves, r = 0.0065, seed = 17) {
    const rr = rng(seed);
    curves.forEach((pts, idx) => {
      const c = WIRE_COLS[(idx + Math.floor(rr() * WIRE_COLS.length)) % WIRE_COLS.length];
      this.tube('props', pts, r * (0.8 + rr() * 0.45), 14, c);
      // black electrical tape wrap near midpoint
      if (pts.length >= 3) {
        const mid = pts[Math.floor(pts.length / 2)];
        this.box('dark', r * 3.2, r * 3.2, r * 3.2, mid, [rr(), rr(), rr()]);
      }
    });
  }
  // bolted corroded/rusty scrap metal patch plate with mismatched colored hex bolts
  rustPatch(pos, rot, w, h, seed = 9) {
    const rr = rng(seed);
    const m = mat(pos, rot);
    const rc = RUST_COLS[Math.floor(rr() * RUST_COLS.length)];
    this.box('props', w, h, 0.016, [0, 0, 0], [0, 0, 0], m, rc);
    this.faceBolts(m, 0, 0, w - 0.03, h - 0.03, CLAN_BOLTS, seed + 13);
  }
  // register a physical analog dial gauge (with real moving 3D needle!) on a console face
  analogGauge(face, x, y, radius, label, metric, maxVal = 1) {
    const m = mat([x, y, 0.014], [0, 0, 0], face);
    this.gaugeSpecs.push({ matrix: m, radius, label, metric, maxVal });
  }
  // register a bank of 4 physical flipping bat-handle toggle switches (FA, TUR, AB, WRP) on a console face
  toggleBank(face, x0, y0, step = 0.044, scale = 1) {
    const m = mat([x0, y0, 0.012], [0, 0, 0], face);
    this.toggleSpecs.push({ matrix: m, step, scale });
  }
  // cockpit grab handle with flanged mounting ends
  handle(a, b, r = 0.013, off = [0, 0, 0.045]) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), O = new THREE.Vector3(...off);
    const A2 = A.clone().add(O), B2 = B.clone().add(O);
    this.bar('trim', a, [A2.x, A2.y, A2.z], r * 1.3, r * 1.3);
    this.bar('trim', b, [B2.x, B2.y, B2.z], r * 1.3, r * 1.3);
    this.bar('dark', [A2.x, A2.y, A2.z], [B2.x, B2.y, B2.z], r * 1.5, r * 1.5);
    this.box('frame', r * 2.8, r * 2.8, r * 1.2, a);
    this.box('frame', r * 2.8, r * 2.8, r * 1.2, b);
  }
  // console body; returns front (+Z) face matrix
  cons(w, h, d, p, r) {
    const m = mat(p, r);
    this.add('panel', new THREE.BoxGeometry(w, h, d), m.clone());
    this.box('frame', w + 0.024, 0.02, d + 0.024, [0, h / 2, 0], [0, 0, 0], m);
    this.box('trim', w + 0.016, 0.014, d + 0.016, [0, -h / 2, 0], [0, 0, 0], m);
    for (const s of [-1, 1]) this.box('trim', 0.018, h, d + 0.014, [s * (w / 2 + 0.004), 0, 0], [0, 0, 0], m);
    return mat([0, 0, d / 2], [0, 0, 0], m);
  }
  deck(x0, x1, z0, z1, y, step, list = 'panel', jitter) {
    this.box('dark', x1 - x0, 0.04, z1 - z0, [(x0 + x1) / 2, y - 0.035, (z0 + z1) / 2]);
    const nx = Math.max(1, Math.round((x1 - x0) / step)), nz = Math.max(1, Math.round((z1 - z0) / step));
    const sx = (x1 - x0) / nx, sz = (z1 - z0) / nz;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const q = jitter ? jitter(i, j) : null;
      if (q === false) continue;
      this.box(list, sx - 0.028, 0.024, sz - 0.028, [x0 + (i + 0.5) * sx, y + (q ? q[0] : 0), z0 + (j + 0.5) * sz], q ? [q[1], 0, q[2]] : [0, 0, 0]);
    }
  }
  wallX(s, x, z0, z1, y0, y1, rib) {
    this.box('panel', 0.04, y1 - y0, z1 - z0, [s * x, (y0 + y1) / 2, (z0 + z1) / 2]);
    const n = Math.max(1, Math.round((z1 - z0) / rib));
    for (let i = 0; i <= n; i++) {
      const z = z0 + i * (z1 - z0) / n;
      this.box('frame', 0.06, y1 - y0, 0.07, [s * (x - 0.04), (y0 + y1) / 2, z]);
      this.box('trim', 0.025, y1 - y0 - 0.1, 0.024, [s * (x - 0.072), (y0 + y1) / 2, z]);
    }
    this.box('frame', 0.05, 0.14, z1 - z0, [s * (x - 0.03), y0 + 0.07, (z0 + z1) / 2]);
  }
  wallZ(z, x0, x1, y0, y1, rib) {
    const d = -Math.sign(z);
    this.box('panel', x1 - x0, y1 - y0, 0.04, [(x0 + x1) / 2, (y0 + y1) / 2, z]);
    const n = Math.max(1, Math.round((x1 - x0) / rib));
    for (let i = 0; i <= n; i++) this.box('frame', 0.07, y1 - y0, 0.06, [x0 + i * (x1 - x0) / n, (y0 + y1) / 2, z + d * 0.04]);
    this.box('frame', x1 - x0, 0.14, 0.05, [(x0 + x1) / 2, y0 + 0.07, z + d * 0.03]);
  }
  door(z, x, y0, w, h) {
    const d = -Math.sign(z);
    this.box('frame', w + 0.22, h + 0.12, 0.05, [x, y0 + (h + 0.12) / 2, z + d * 0.07]);
    this.box('panel', w, h, 0.04, [x, y0 + h / 2, z + d * 0.1]);
    this.box('trim', 0.035, h - 0.08, 0.024, [x, y0 + h / 2, z + d * 0.125]);
    for (const s of [-1, 1]) this.box('lit', 0.02, h - 0.2, 0.01, [x + s * (w / 2 + 0.055), y0 + h / 2, z + d * 0.098]);
    this.box('lit', 0.14, 0.03, 0.01, [x, y0 + h + 0.025, z + d * 0.098], [0, 0, 0], null, this.S.ok);
  }
  seat(x, z, y, yPan, w) {
    this.box('dark', w, 0.1, 0.48, [x, yPan, z - 0.25]);
    this.box('panel', w + 0.05, 0.06, 0.5, [x, yPan - 0.04, z - 0.25]);
    this.box('dark', w, 0.78, 0.1, [x, yPan + 0.42, z], [-0.1, 0, 0]);
    this.box('frame', w + 0.06, 0.76, 0.05, [x, yPan + 0.42, z + 0.05], [-0.1, 0, 0]);
    this.box('dark', w * 0.55, 0.2, 0.1, [x, yPan + 0.9, z + 0.07]);
    this.cyl('frame', 0.07, 0.1, yPan - y, [x, (yPan + y) / 2, z - 0.25]);
    this.box('trim', w * 0.85, 0.03, 0.44, [x, y + 0.015, z - 0.25]);
    for (const s of [-1, 1]) {
      this.box('panel', 0.08, 0.06, 0.42, [x + s * (w / 2 + 0.045), yPan + 0.22, z - 0.24]);
      this.box('frame', 0.04, 0.22, 0.04, [x + s * (w / 2 + 0.045), yPan + 0.1, z - 0.06]);
    }
  }
  screen(face, x, y, w, h, idx) {
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
    const u0 = (idx % 4) / 4, v0 = 1 - (Math.floor(idx / 4) + 1) / 2;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * 0.25, v0 + uv.getY(i) * 0.5);
    this.add('scr', g, mat([x, y, 0.022], [0, 0, 0], face));
  }
  // hooded, deeply recessed MFD with glare-shield shroud, corner bolts, soft-keys and rotary encoders
  mfd(face, x, y, w, h, idx, keys = 4, hood = true) {
    this.box('dark', w + 0.024, h + 0.024, 0.018, [x, y, 0.008], [0, 0, 0], face);
    this.box('frame', w + 0.068, h + 0.068, 0.014, [x, y, 0.004], [0, 0, 0], face);
    // raised chamfered bezel rails
    this.box('trim', w + 0.06, 0.018, 0.028, [x, y + h / 2 + 0.022, 0.014], [0, 0, 0], face);
    this.box('trim', w + 0.06, 0.018, 0.024, [x, y - h / 2 - 0.022, 0.012], [0, 0, 0], face);
    for (const s of [-1, 1]) {
      this.box('trim', 0.018, h + 0.055, 0.024, [x + s * (w / 2 + 0.022), y, 0.012], [0, 0, 0], face);
      // corner hex bolts
      for (const sy of [-1, 1]) this.cyl('trim', 0.007, 0.007, 0.01, [x + s * (w / 2 + 0.024), y + sy * (h / 2 + 0.024), 0.025], [Math.PI / 2, 0, 0], face, null, 6);
    }
    if (hood) {
      // anti-glare hood visor over top & upper sides
      this.box('frame', w + 0.072, 0.014, 0.055, [x, y + h / 2 + 0.032, 0.034], [0.12, 0, 0], face);
      for (const s of [-1, 1]) this.box('frame', 0.012, h * 0.45, 0.044, [x + s * (w / 2 + 0.032), y + h * 0.25, 0.028], [0, 0, 0], face);
    }
    this.screen(face, x, y, w, h, idx);
    const K = this.S.keys;
    for (const s of [-1, 1]) for (let j = 0; j < keys; j++) {
      const c = K[(j + (s > 0 ? 1 : 0)) % K.length];
      const ky = y - h / 2 + 0.032 + j * (h - 0.064) / Math.max(1, keys - 1);
      this.box('dark', 0.022, 0.018, 0.014, [x + s * (w / 2 + 0.044), ky, 0.01], [0, 0, 0], face);
      this.box('lit', 0.016, 0.01, 0.008, [x + s * (w / 2 + 0.044), ky, 0.018], [0, 0, 0], face, (j * 3 + s) % 4 === 0 ? c.clone().multiplyScalar(0.22) : c);
    }
    // rotary encoder knob at bottom-right corner
    this.knob(face, x + w / 2 - 0.025, y - h / 2 - 0.042, 0.013);
  }
  knob(face, x, y, r = 0.014) {
    this.cyl('trim', r * 1.2, r * 1.3, 0.008, [x, y, 0.006], [Math.PI / 2, 0, 0], face, null, 10);
    this.cyl('dark', r * 0.9, r * 0.95, 0.018, [x, y, 0.016], [Math.PI / 2, 0, 0], face, null, 10);
    this.box('lit', r * 0.28, r * 0.75, 0.004, [x, y + r * 0.25, 0.026], [0, 0, 0], face, this.S.accent);
  }
  vent(face, x, y, w, h, slats = 5) {
    this.box('dark', w, h, 0.01, [x, y, 0.004], [0, 0, 0], face);
    this.box('trim', w + 0.016, h + 0.016, 0.008, [x, y, 0.002], [0, 0, 0], face);
    for (let i = 0; i < slats; i++) {
      const sy = y - h / 2 + (i + 0.5) * (h / slats);
      this.box('trim', w - 0.01, 0.007, 0.014, [x, sy, 0.009], [0.42, 0, 0], face);
    }
  }
  toggle(face, x, y, up = true, guard = false, c) {
    this.cyl('trim', 0.009, 0.01, 0.008, [x, y, 0.005], [Math.PI / 2, 0, 0], face, null, 8);
    this.cyl('trim', 0.0035, 0.004, 0.026, [x, y + (up ? 0.007 : -0.007), 0.016], [Math.PI / 2 + (up ? -0.45 : 0.45), 0, 0], face, null, 6);
    if (guard) for (const s of [-1, 1]) this.box('frame', 0.004, 0.026, 0.022, [x + s * 0.012, y, 0.012], [0, 0, 0], face);
    this.box('lit', 0.01, 0.006, 0.006, [x, y + 0.018, 0.008], [0, 0, 0], face, c || (up ? this.S.ok : this.S.warn.clone().multiplyScalar(0.3)));
  }
  breakerBank(face, x0, y0, cols, rows, sx = 0.036, sy = 0.042, seed = 1) {
    const r = rng(seed);
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const up = r() > 0.35;
      this.toggle(face, x0 + i * sx, y0 + j * sy, up, (i + j) % 4 === 0, r() > 0.85 ? this.S.warn : null);
    }
  }
  keys(face, x0, y0, nx, ny, sx, sy, s = 0.022, pick) {
    const K = this.S.keys;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const c = pick ? pick(i, j) : K[(i * 7 + j * 3) % K.length];
      const off = (i * 5 + j * 11) % 7 === 0;
      const kx = x0 + i * sx, ky = y0 + j * sy;
      this.box('dark', s * 1.15, s * 0.9, 0.01, [kx, ky, 0.006], [0, 0, 0], face);
      this.box('lit', s * 0.9, s * 0.65, 0.008, [kx, ky, 0.012], [0, 0, 0], face, off ? c.clone().multiplyScalar(0.18) : c);
    }
  }
  // greebled panel strip: recessed seam, vents, knobs, indicator LEDs
  greebleStrip(face, x, y, w, h, seed = 3) {
    const r = rng(seed);
    this.box('dark', w, h, 0.008, [x, y, 0.004], [0, 0, 0], face);
    this.box('trim', w + 0.012, 0.008, 0.012, [x, y + h / 2, 0.006], [0, 0, 0], face);
    this.box('trim', w + 0.012, 0.008, 0.012, [x, y - h / 2, 0.006], [0, 0, 0], face);
    const n = Math.max(3, Math.floor(w / 0.055));
    for (let i = 0; i < n; i++) {
      const px = x - w / 2 + (i + 0.5) * (w / n);
      const q = r();
      if (q < 0.35) this.knob(face, px, y, Math.min(0.012, h * 0.3));
      else if (q < 0.65) this.toggle(face, px, y, r() > 0.4, false);
      else this.box('lit', 0.018, 0.009, 0.008, [px, y, 0.01], [0, 0, 0], face, this.S.keys[i % this.S.keys.length]);
    }
  }
  // holographic emitter dish mounted on center dash or holotable
  holoDish(p, r = 0.14) {
    const [x, y, z] = p;
    this.cyl('frame', r * 1.12, r * 1.28, 0.04, [x, y - 0.02, z], [0, 0, 0], null, null, 20);
    this.cyl('dark', r * 0.92, r * 0.92, 0.025, [x, y + 0.002, z], [0, 0, 0], null, null, 20);
    this.torus('trim', r * 1.02, 0.01, [x, y + 0.008, z], [Math.PI / 2, 0, 0], null, null, 24);
    this.torus('lit', r * 0.85, 0.006, [x, y + 0.014, z], [Math.PI / 2, 0, 0], null, this.S.accent, 24);
    this.cyl('lit', r * 0.32, r * 0.38, 0.012, [x, y + 0.012, z], [0, 0, 0], null, this.S.accent.clone().multiplyScalar(0.75), 16);
    // 4 angled emitter prongs around the dish
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      const px = x + Math.cos(a) * r * 1.05, pz = z + Math.sin(a) * r * 1.05;
      this.box('trim', 0.016, 0.045, 0.022, [px, y + 0.018, pz], [0, -a, 0]);
      this.box('lit', 0.008, 0.012, 0.008, [x + Math.cos(a) * r * 0.96, y + 0.036, z + Math.sin(a) * r * 0.96], [0, 0, 0], null, this.S.accent);
    }
    // subtle upward holographic projection beam (open-ended via thin hollow ring-stack)
    this.torus('glass', r * 0.92, 0.005, [x, y + r * 0.35, z], [Math.PI / 2, 0, 0], null, null, 24);
    this.torus('glass', r * 1.12, 0.004, [x, y + r * 0.85, z], [Math.PI / 2, 0, 0], null, null, 24);
    this.holoPos = [x, y + r * 1.15, z];
    this.holoRadius = r * 1.02;
  }
  // register interactive physical cockpit switch row on a console face
  switchRow(face, x0, y0, step, scale = 1) {
    const defs = [
      { id: 'fa', tag: 'FA', tip: 'Flight Assist (Z)' },
      { id: 'tur', tag: 'TUR', tip: 'Turrets Auto/Hold (Y)' },
      { id: 'lock', tag: 'LCK', tip: 'Lock Target (T)' },
      { id: 'warp', tag: 'WRP', tip: 'Warp Drive (Space)' },
      { id: 'jump', tag: 'JMP', tip: 'Jump / Route Autopilot (H)' },
      { id: 'dock', tag: 'DCK', tip: 'Dock / Land (G)' },
      { id: 'map', tag: 'MAP', tip: 'Star Map (M)' },
      { id: 'stop', tag: 'STP', tip: 'Full Stop (X)' }
    ];
    const bw = 0.044 * scale, bh = 0.03 * scale;
    // metallic switch tray bezel
    const span = (defs.length - 1) * step + bw + 0.03 * scale;
    const cx = x0 + ((defs.length - 1) * step) / 2;
    this.box('trim', span, bh + 0.022 * scale, 0.014 * scale, [cx, y0, 0.008 * scale], [0, 0, 0], face);
    this.box('dark', span - 0.014 * scale, bh + 0.008 * scale, 0.014 * scale, [cx, y0, 0.011 * scale], [0, 0, 0], face);
    defs.forEach((d, i) => {
      const m = mat([x0 + i * step, y0, 0.02 * scale], [0, 0, 0], face);
      this.btnSpecs.push({ ...d, matrix: m, w: bw, h: bh, d: 0.016 * scale });
    });
  }
}

// ------------------------------------------------------------------ 5 wrap-around analog aerospace cockpit layouts
// cramp: 1.0 = tiny cramped fighter/scout/shuttle, 0.5 = medium frigate/corvette, 0.0 = large cruiser/capital
function fighter(K, _lux, cramp = 0.65) {
  const S = K.S;
  const w = 1 - cramp * 0.22; // 0.78 on tiny fighters, 0.89 on frigates
  const h = 1 - cramp * 0.2;  // 0.80 on tiny fighters, 0.90 on frigates
  const zf = -0.92 + cramp * 0.08; // pulls canopy frame noticeably closer on small fighters

  // Visible angled forward canopy window columns + overhead canopy bow arch (cramped & snug on small fighters!)
  const arch = [
    [-0.96 * w, -0.32, zf],
    [-0.86 * w, 0.14 * h, zf + 0.02],
    [-0.64 * w, 0.46 * h, zf + 0.06],
    [-0.3 * w, 0.56 * h, zf + 0.1],
    [0, 0.58 * h, zf + 0.11],
    [0.3 * w, 0.56 * h, zf + 0.1],
    [0.64 * w, 0.46 * h, zf + 0.06],
    [0.86 * w, 0.14 * h, zf + 0.02],
    [0.96 * w, -0.32, zf]
  ];
  K.tube('frame', arch, 0.036, 48);
  K.tube('trim', arch.map(([x, y, z]) => [x * 0.97, y - 0.012, z + 0.03]), 0.014, 48);
  K.tube('lit', arch.slice(1, -1).map(([x, y, z]) => [x * 0.955, y - 0.02, z + 0.038]), 0.004, 36, S.accent.clone().multiplyScalar(0.55));
  // Twin prominent riveted forward window columns framing the combat viewport
  for (const s of [-1, 1]) {
    K.bar('frame', [s * 0.84 * w, -0.3, zf - 0.02], [s * 0.62 * w, 0.46 * h, zf + 0.06], 0.056, 0.054);
    K.bar('trim', [s * 0.81 * w, -0.28, zf + 0.01], [s * 0.6 * w, 0.44 * h, zf + 0.09], 0.02, 0.018);
    K.rivets([s * 0.8 * w, -0.24, zf + 0.025], [s * 0.61 * w, 0.39 * h, zf + 0.1], 7, 0.007, STD_BOLTS, s < 0 ? 3 : 7);
    K.handle([s * 0.72 * w, 0.24 * h, zf + 0.08], [s * 0.78 * w, -0.02, zf + 0.05], 0.009, [-s * 0.025, 0, 0.035]);
    // side sill rails & cables wrapping tight around the pilot's shoulders
    K.tube('frame', [[s * 0.96 * w, -0.32, zf], [s * 0.92 * w, -0.26, -0.38], [s * 0.86 * w, -0.22, 0.28]], 0.038, 14);
    K.cable([[s * 0.92 * w, -0.26, zf + 0.04], [s * 0.88 * w, -0.2, -0.38], [s * 0.82 * w, -0.18, 0.2]], 0.011, 3);
    K.tube('lit', [[s * 0.9 * w, -0.34, zf + 0.04], [s * 0.86 * w, -0.3, -0.4], [s * 0.8 * w, -0.26, 0.14]], 0.005, 12);
  }
  // overhead canopy brow breaker bar & emergency jettison yank handle
  const brow = K.cons(0.66 * w, 0.1, 0.08, [0, 0.52 * h, zf + 0.11], [0.68, 0, 0]);
  K.breakerBank(brow, -0.24 * w, -0.015, 6, 1, 0.04, 0.036, 11);
  K.keys(brow, 0.06 * w, -0.015, 4, 2, 0.036, 0.03, 0.016, (i, j) => (j === 1 && i < 2 ? S.warn : S.keys[i % 3]));
  K.yankHandle([0, 0.45 * h, zf + 0.14], [0.32, 0, 0], 0.72);

  // SEATED EYE-LEVEL GLARE SHIELD & 3D Target/Nav Holo Emitter (naturally at seated chest/chin line)
  const cz = -0.9 + cramp * 0.06;
  K.box('panel', 0.78 * w, 0.034, 0.28, [0, -0.26, cz - 0.06], [-0.05, 0, 0]);
  K.box('trim', 0.8 * w, 0.018, 0.024, [0, -0.272, cz + 0.075]);
  K.bar('lit', [-0.36 * w, -0.282, cz + 0.072], [0.36 * w, -0.282, cz + 0.072], 0.005, 0.005);
  K.rivets([-0.34 * w, -0.262, cz + 0.082], [0.34 * w, -0.262, cz + 0.082], 8, 0.006, STD_BOLTS, 11);
  K.holoDish([0, -0.262, cz + 0.01], 0.092);

  // WRAP-AROUND COCKPIT POD 1 (CENTER, raised & angled squarely toward seated pilot)
  const cf = K.cons(0.68, 0.36, 0.1, [0, -0.43, cz + 0.03], [-0.28, 0, 0]);
  K.mfd(cf, 0, -0.015, 0.31, 0.21, 1, 3, true); // Defenses & Cap CRT
  K.analogGauge(cf, -0.24, 0.045, 0.062, 'VEL', 'speed');
  K.analogGauge(cf, -0.24, -0.088, 0.056, 'SHD', 'shield');
  K.analogGauge(cf, 0.24, 0.045, 0.062, 'CAP', 'cap');
  K.analogGauge(cf, 0.24, -0.088, 0.056, 'G-LD', 'gload');
  K.switchRow(cf, -0.21, 0.135, 0.06, 0.86);
  K.faceBolts(cf, 0, 0, 0.62, 0.31, STD_BOLTS, 5);

  // WRAP-AROUND COCKPIT POD 2 (LEFT WING, tight & angled toward seated pilot)
  const wx = 0.56 * w + 0.06;
  K.box('panel', 0.58, 0.032, 0.26, [-wx, -0.25, cz + 0.1], [-0.05, 0.58, 0]);
  K.box('trim', 0.58, 0.016, 0.022, [-wx + 0.04, -0.262, cz + 0.21], [0, 0.58, 0]);
  const lf = K.cons(0.6, 0.35, 0.1, [-wx, -0.42, cz + 0.15], [-0.25, 0.58, 0]);
  K.mfd(lf, 0.08, 0.03, 0.31, 0.2, 0, 3, true);   // Live Tactical Radar
  K.mfd(lf, -0.18, 0.03, 0.19, 0.19, 4, 2, true); // Target Telemetry
  K.toggleBank(lf, -0.02, -0.12, 0.044, 0.9);     // 4 live flipping toggle levers
  K.safetyGuard(lf, -0.22, -0.115, false, 0.9);
  K.safetyGuard(lf, -0.175, -0.115, true, 0.9);
  K.faceBolts(lf, 0, 0, 0.54, 0.29, STD_BOLTS, 13);

  // WRAP-AROUND COCKPIT POD 3 (RIGHT WING, tight & angled toward seated pilot)
  K.box('panel', 0.58, 0.032, 0.26, [wx, -0.25, cz + 0.1], [-0.05, -0.58, 0]);
  K.box('trim', 0.58, 0.016, 0.022, [wx - 0.04, -0.262, cz + 0.21], [0, -0.58, 0]);
  const rf = K.cons(0.6, 0.35, 0.1, [wx, -0.42, cz + 0.15], [-0.25, -0.58, 0]);
  K.mfd(rf, -0.08, 0.03, 0.31, 0.2, 2, 3, true);  // Live Flight & Nav
  K.mfd(rf, 0.18, 0.03, 0.19, 0.19, 3, 2, true);  // Live Weapons & Ord
  K.breakerBank(rf, -0.2, -0.12, 6, 1, 0.038, 0.036, 29);
  for (let i = 0; i < 3; i++) K.knob(rf, 0.1 + i * 0.055, -0.115, 0.018, 0.024);
  K.faceBolts(rf, 0, 0, 0.54, 0.29, STD_BOLTS, 17);

  // emergency ejection pull handle mounted on left glare-shield coaming (visible in combat view)
  K.yankHandle([-0.44 * w, -0.22, cz + 0.09], [-0.2, 0.42, 0], 0.65);
  // PROMINENTLY VISIBLE animated HOTAS Flight Stick (lower-right) & Twin Throttle + Power Sliders (lower-left)
  K.throttleSpec = { pos: [-0.42 * w - 0.04, -0.36, cz + 0.22], rot: [0.1, 0.38, 0], scale: 0.92 };
  K.stickSpec = { pos: [0.41 * w + 0.04, -0.38, cz + 0.22], rot: [0.06, -0.34, 0], scale: 0.94 };
  K.pedalSpec = { y: -0.9, z: -0.84, spread: 0.18 };

  // snug cockpit tub, side bolster consoles, seat, aft bulkhead
  const tubW = 0.96 * w + 0.14;
  K.deck(-tubW, tubW, -1.08, 0.68, -0.96, 0.32);
  for (const s of [-1, 1]) {
    K.wallX(s, tubW + 0.04, -1.08, 0.68, -0.96, -0.26, 0.34);
    K.box('lit', 0.012, 0.008, 1.64, [s * (tubW - 0.08), -0.94, -0.2], [0, 0, 0], null, S.accent.clone().multiplyScalar(0.65));
    const sc = K.cons(0.32, 0.62, 0.08, [s * (tubW - 0.26), -0.58, -0.1], [-Math.PI / 2, 0, 0]);
    K.mfd(sc, 0, 0.12, 0.22, 0.16, s < 0 ? 7 : 5, 2, false);
    K.breakerBank(sc, -0.09, -0.18, 4, 3, 0.058, 0.065, s < 0 ? 31 : 37);
    K.box('panel', 0.3, 0.34, 0.6, [s * (tubW - 0.26), -0.79, -0.1]);
    K.vent(mat([s * (tubW - 0.42), -0.78, -0.1], [0, -s * Math.PI / 2, 0]), 0, 0, 0.34, 0.13, 6);
  }
  K.wallZ(-1.08, -tubW, tubW, -0.96, -0.5, 0.34);
  K.wallZ(0.68, -tubW, tubW, -0.96, 0.55, 0.42);
  K.tube('frame', arch.map(([x, y]) => [x * 0.92, y * 0.88 - 0.02, 0.62]), 0.04, 48);
  K.seat(0, 0.4, -0.96, -0.54, 0.52);
}

function command(K, lux, cramp = 0.0) {
  const S = K.S;
  const w = 1 - cramp * 0.16;
  // Spacious capital bridge with clearly visible riveted armored window columns framing the 3-pane viewport
  for (const x of [-2.45 * w, -1.26 * w, 1.26 * w, 2.45 * w]) {
    K.bar('frame', [x, -0.76, -2.35], [x * 1.03, 1.14, -2.65], 0.12, 0.15);
    K.bar('trim', [x * 0.99, -0.72, -2.26], [x * 1.02, 1.08, -2.56], 0.036, 0.045);
    K.rivets([x * 0.98, -0.62, -2.23], [x * 1.01, 0.98, -2.53], 8, 0.013, STD_BOLTS, Math.abs(Math.round(x * 10)));
  }
  K.bar('frame', [-3.4, 1.14, -2.65], [3.4, 1.14, -2.65], 0.22, 0.24);
  K.bar('trim', [-3.3, 1.05, -2.54], [3.3, 1.05, -2.54], 0.05, 0.05);
  K.bar('frame', [-3.4, -0.78, -2.35], [3.4, -0.78, -2.35], 0.2, 0.24);
  K.bar('lit', [-3.2, 1.0, -2.57], [3.2, 1.0, -2.57], 0.018, 0.018);
  K.bar('lit', [-3.2, -0.66, -2.3], [3.2, -0.66, -2.3], 0.012, 0.012, S.warn.clone().multiplyScalar(0.65));

  // overhead tactical annunciator bar + emergency override yank handle
  const ov = K.cons(2.1, 0.15, 0.14, [0, 1.02, -1.75], [0.58, 0, 0]);
  K.keys(ov, -0.88, -0.02, 14, 2, 0.135, 0.05, 0.026, (i, j) => (i === 6 || i === 7 ? S.warn : S.keys[(i + j) % 3]));
  K.yankHandle([0, 0.9, -1.52], [0.35, 0, 0], 1.1);
  K.box('panel', 7.2, 0.08, 3.0, [0, 1.32, -1.5]);
  K.box('panel', 6.0, 0.08, 2.7, [0, 1.32, 1.35]);
  for (const z of [-2.3, -1.7, -0.95, 0.6, 1.8]) K.box('frame', 6.4, 0.12, 0.1, [0, 1.26, z]);
  for (const x of [-1.45, 0, 1.45]) {
    K.box('lit', 0.055, 0.016, 2.5, [x, 1.28, -1.5], [0, 0, 0], null, x ? S.accent.clone().multiplyScalar(0.85) : col(0.95, 0.97, 1));
    K.box('lit', 0.055, 0.016, 2.5, [x, 1.28, 1.35], [0, 0, 0], null, x ? S.accent.clone().multiplyScalar(0.85) : col(0.95, 0.97, 1));
  }

  // WRAP-AROUND CAPTAIN'S COCKPIT HELM (raised to seated eye/chest height & tilted directly toward captain)
  const helm = K.cons(0.76, 0.38, 0.12, [0, -0.44, -0.98], [-0.28, 0, 0]);
  K.mfd(helm, 0, -0.015, 0.34, 0.22, 1, 3, true); // Defenses & Cap
  K.analogGauge(helm, -0.27, 0.045, 0.068, 'VEL', 'speed');
  K.analogGauge(helm, -0.27, -0.092, 0.06, 'SHD', 'shield');
  K.analogGauge(helm, 0.27, 0.045, 0.068, 'CAP', 'cap');
  K.analogGauge(helm, 0.27, -0.092, 0.06, 'G-LD', 'gload');
  K.switchRow(helm, -0.21, 0.14, 0.06, 0.92);
  K.faceBolts(helm, 0, 0, 0.7, 0.32, STD_BOLTS, 21);
  K.holoDish([0, -0.26, -0.98], 0.105);

  // ANGLED LEFT & RIGHT COMMAND WINGS wrapping toward the seated captain
  for (const s of [-1, 1]) {
    const wf = K.cons(0.72, 0.36, 0.1, [s * 0.68, -0.43, -0.8], [-0.25, -s * 0.54, 0]);
    K.mfd(wf, -s * 0.09, 0.03, 0.34, 0.21, s < 0 ? 0 : 2, 3, true);
    K.mfd(wf, s * 0.21, 0.03, 0.21, 0.2, s < 0 ? 4 : 3, 2, true);
    if (s < 0) {
      K.toggleBank(wf, 0.02, -0.12, 0.046, 0.95);
      K.safetyGuard(wf, -0.23, -0.115, false, 0.95);
    } else {
      K.breakerBank(wf, -0.21, -0.12, 6, 1, 0.042, 0.038, 47);
      for (let i = 0; i < 3; i++) K.knob(wf, 0.13 + i * 0.058, -0.115, 0.019, 0.026);
    }
    K.faceBolts(wf, 0, 0, 0.66, 0.3, STD_BOLTS, s < 0 ? 23 : 29);
    K.cable([[s * 1.12, -0.6, -0.78], [s * 1.65, -0.9, -1.35], [s * 2.3, -1.25, -1.9]], 0.024, 4);
  }

  // Visible physical controls at the Captain's helm (raised to seated hand height)
  K.throttleSpec = { pos: [-0.48, -0.35, -0.72], rot: [0.1, 0.36, 0], scale: 0.96 };
  K.stickSpec = { pos: [0.47, -0.37, -0.72], rot: [0.06, -0.34, 0], scale: 0.98 };

  // Lower panoramic 5-bay bridge console arc under the forward windows
  const arcIdx = [3, 5, 7, 6, 2];
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.36, R = 2.12;
    const f = K.cons(0.84, 0.44, 0.5, [Math.sin(a) * R, -1.04, -Math.cos(a) * R], [-0.72, -a, 0]);
    K.mfd(f, -0.1, 0.03, 0.42, 0.26, arcIdx[i + 2], 3, true);
    K.keys(f, 0.18, -0.12, 3, 5, 0.042, 0.05, 0.022);
    K.box('lit', 0.78, 0.012, 0.012, [0, 0.21, 0.012], [0, 0, 0], f);
    K.box('panel', 0.64, 0.62, 0.38, [Math.sin(a) * R * 1.04, -1.46, -Math.cos(a) * R * 1.04], [0, -a, 0]);
  }
  for (const s of [-1, 1]) {
    for (const z of [-1.0, -1.8, -2.35]) K.bar('frame', [s * 2.85, -1.6, z], [s * 2.75, 1.32, z], 0.15, 0.15);
    K.wallX(s, 2.92, -2.65, 2.7, -1.75, 1.34, 0.9);
    K.bar('lit', [s * 2.84, 0.75, -0.3], [s * 2.84, 0.75, 2.6], 0.015, 0.015);
    K.mfd(mat([s * 2.83, 0.1, 1.35], [0, -s * Math.PI / 2, 0]), 0, 0, 0.8, 0.5, s < 0 ? 6 : 3, 4, true);
  }
  K.deck(-2.9, 2.9, -2.45, 2.7, -1.75, 0.6);
  K.wallZ(-2.45, -2.9, 2.9, -1.75, -0.78, 0.9);
  K.wallZ(2.7, -2.9, 2.9, -1.75, 1.34, 0.9);
  K.door(2.7, 0, -1.75, 1.1, 2.1);
  K.cyl('panel', 1.0, 1.05, 0.18, [0, -1.66, 0.2], [0, 0, 0], null, null, 32);
  K.torus('lit', 1.02, 0.014, [0, -1.57, 0.2], [Math.PI / 2, 0, 0], null, S.accent.clone().multiplyScalar(0.75));
  K.seat(0, 0.45, -1.57, -0.78, 0.7);
  if (lux) K.box('lit', 6.4, 0.012, 0.012, [0, -0.72, -2.32], [0, 0, 0], null, col(0.92, 0.96, 1));
}

function civil(K, _lux, cramp = 0.45) {
  const S = K.S;
  const w = 1 - cramp * 0.2;
  const h = 1 - cramp * 0.18;
  const zf = -1.5 + cramp * 0.22;
  // Industrial freighter / shuttle windshield with clearly visible angled window columns & header
  for (const x of [-2.1 * w, -1.04 * w, 1.04 * w, 2.1 * w]) {
    K.bar('frame', [x, -0.46, zf], [x * 0.94, 0.88 * h, zf - 0.22], 0.095, 0.11);
    K.rivets([x * 0.98, -0.38, zf + 0.06], [x * 0.93, 0.78 * h, zf - 0.16], 7, 0.01, STD_BOLTS, Math.abs(Math.round(x * 10)));
  }
  K.bar('frame', [-2.4 * w, 0.88 * h, zf - 0.22], [2.4 * w, 0.88 * h, zf - 0.22], 0.16, 0.18);
  K.bar('frame', [-2.4 * w, -0.48, zf], [2.4 * w, -0.48, zf], 0.15, 0.2);
  for (const s of [-1, 1]) {
    K.handle([s * 0.98 * w, 0.12 * h, zf - 0.04], [s * 0.95 * w, 0.54 * h, zf - 0.14], 0.013, [-s * 0.045, 0, 0.05]);
    K.cyl('trim', 0.03, 0.03, 0.028, [s * 1.55 * w, -0.38, zf - 0.02], [Math.PI / 2, 0, 0]);
    K.bar('dark', [s * 1.55 * w, -0.38, zf - 0.03], [s * 1.08 * w, -0.3, zf - 0.07], 0.018, 0.012);
  }
  // Seated-height utility dash shelf + coffee mug + center 3D holo dish
  K.box('panel', 3.0 * w, 0.05, 0.36, [0, -0.34, zf + 0.18]);
  K.box('trim', 2.9 * w, 0.018, 0.026, [0, -0.325, zf + 0.35]);
  K.holoDish([0, -0.27, -0.96], 0.1);
  K.cyl('panel', 0.042, 0.038, 0.095, [0.84 * w, -0.27, zf + 0.2], [0, 0, 0], null, null, 14);
  K.torus('panel', 0.028, 0.008, [0.885 * w, -0.27, zf + 0.2], [0, 0, 0]);

  // WRAP-AROUND INDUSTRIAL COCKPIT PODS raised & tilted toward the seated pilot
  const cf = K.cons(0.74, 0.38, 0.12, [0, -0.44, -0.96], [-0.28, 0, 0]);
  K.mfd(cf, 0, -0.015, 0.34, 0.22, 1, 3, true);
  K.analogGauge(cf, -0.26, 0.045, 0.066, 'VEL', 'speed');
  K.analogGauge(cf, -0.26, -0.092, 0.058, 'SHD', 'shield');
  K.analogGauge(cf, 0.26, 0.045, 0.066, 'CAP', 'cap');
  K.analogGauge(cf, 0.26, -0.092, 0.058, 'G-LD', 'gload');
  K.switchRow(cf, -0.21, 0.14, 0.06, 0.9);
  K.faceBolts(cf, 0, 0, 0.68, 0.32, STD_BOLTS, 33);

  for (const s of [-1, 1]) {
    const wx = 0.62 * w + 0.06;
    const wf = K.cons(0.68, 0.36, 0.12, [s * wx, -0.43, -0.78], [-0.26, -s * 0.52, 0]);
    K.mfd(wf, -s * 0.09, 0.03, 0.33, 0.21, s < 0 ? 0 : 2, 3, true);
    K.mfd(wf, s * 0.2, 0.03, 0.2, 0.19, s < 0 ? 4 : 5, 2, true);
    if (s < 0) {
      K.toggleBank(wf, 0.02, -0.12, 0.045, 0.94);
      K.safetyGuard(wf, -0.22, -0.115, false, 0.94);
    } else {
      K.breakerBank(wf, -0.2, -0.12, 6, 1, 0.04, 0.038, 59);
      for (let i = 0; i < 3; i++) K.knob(wf, 0.12 + i * 0.056, -0.115, 0.019, 0.026);
    }
    K.faceBolts(wf, 0, 0, 0.62, 0.3, STD_BOLTS, s < 0 ? 35 : 39);
  }

  // overhead industrial breaker panel + yellow/black emergency fire-cutoff yank handle
  const o = K.cons(1.4 * w, 0.38, 0.1, [0, 0.8 * h, zf + 0.26], [0.95, 0, 0]);
  K.breakerBank(o, -0.58 * w, -0.1, 10, 2, 0.115 * w, 0.13, 53);
  K.yankHandle([0, 0.7 * h, zf + 0.42], [0.38, 0, 0], 0.92);

  // Prominently visible industrial throttle quadrant + flight stick + dash fire-cutoff yank handle
  K.yankHandle([-0.48 * w, -0.23, -0.82], [-0.2, 0.38, 0], 0.66);
  K.throttleSpec = { pos: [-0.46 * w - 0.02, -0.35, -0.7], rot: [0.1, 0.34, 0], scale: 0.95 };
  K.stickSpec = { pos: [0.45 * w + 0.02, -0.37, -0.7], rot: [0.06, -0.32, 0], scale: 0.96 };
  K.pedalSpec = { y: -1.16, z: -1.04, spread: 0.22 };

  // cabin deck, lockers, ceiling lamps
  const cw = 2.2 * w;
  K.deck(-cw, cw, zf - 0.08, 1.9, -1.28, 0.52);
  K.box('panel', 3.0 * w, 0.62, 0.3, [0, -0.96, zf + 0.18]);
  K.wallZ(zf - 0.08, -cw, cw, -1.28, -0.48, 0.7);
  K.wallZ(1.9, -cw, cw, -1.28, 1.15 * h, 0.7);
  K.door(1.9, 0.75 * w, -1.28, 0.85, 1.95);
  for (const s of [-1, 1]) {
    K.wallX(s, cw + 0.02, zf - 0.1, 1.9, -1.28, 1.15 * h, 0.7);
    K.cable([[s * (cw - 0.1), 0.9 * h, zf], [s * (cw - 0.1), 0.86 * h, 0.2], [s * (cw - 0.1), 0.9 * h, 1.8]], 0.022, 5);
  }
  K.box('panel', cw * 2, 0.06, 3.6, [0, 1.15 * h, 0.18]);
  for (const z of [0.0, 1.0]) K.box('frame', cw * 1.95, 0.1, 0.1, [0, 1.1 * h, z]);
  for (const x of [-0.9 * w, 0.9 * w]) K.box('lit', 0.55, 0.012, 0.24, [x, 1.12 * h, 0.6], [0, 0, 0], null, col(1.0, 0.85, 0.6));
  K.seat(0, 0.4, -1.28, -0.74, 0.6);
}

function clan(K, _lux, cramp = 0.75) {
  const S = K.S, r = rng(7);
  const w = 1 - cramp * 0.22; // notably cramped welded roll-cage on small pirate fighters (raider/jackal/hyena)!
  const h = 1 - cramp * 0.2;
  const zf = -0.96 + cramp * 0.08;

  // HALF-FINISHED COBBLED-TOGETHER PIRATE COCKPIT:
  // Visible angled welded roll-cage window columns & low crooked top roll bar with mismatched bolt colors!
  for (const s of [-1, 1]) {
    K.bar('frame', [s * 0.88 * w, -0.32, zf], [s * 0.66 * w, 0.52 * h, zf - 0.06], 0.072, 0.06);
    K.bar('frame', [s * 0.66 * w, 0.52 * h, zf - 0.06], [s * 0.28 * w, 0.6 * h, zf + 0.04], 0.068, 0.056);
    // mismatched salvaged bolt colors right on the visible window columns!
    K.rivets([s * 0.85 * w, -0.24, zf + 0.04], [s * 0.67 * w, 0.44 * h, zf - 0.01], 8, 0.009, CLAN_BOLTS, s < 0 ? 41 : 43);
    K.cable([[s * 0.96 * w, -0.44, -0.36], [s * 0.9 * w, -0.32, zf + 0.1], [s * 0.76 * w, -0.32, zf - 0.02]], 0.018, 4, 'trim');
  }
  K.bar('frame', [-0.32 * w, 0.6 * h, zf + 0.04], [0.32 * w, 0.6 * h, zf + 0.04], 0.068, 0.06);

  // Corroded/rusty scrap gusset patches bolted to the window columns
  K.rustPatch([-0.74 * w, 0.42 * h, zf - 0.04], [0, 0.28, 0.2], 0.34, 0.22, 13);
  K.rustPatch([0.82 * w, -0.08, zf + 0.02], [0, -0.38, -0.1], 0.26, 0.18, 19);
  // Crooked yellow/black emergency eject yank handle bolted to upper-right roll bar
  K.yankHandle([0.28 * w, 0.5 * h, zf + 0.08], [0.35, -0.18, -0.12], 0.78);

  // Sagging overhead cables + colorful exposed wire loops clinging to the visible window columns + hanging cage lamp
  K.cable([[-0.72 * w, 0.54 * h, zf + 0.08], [-0.38 * w, 0.44 * h, zf + 0.02], [-0.08 * w, 0.54 * h, zf + 0.04]], 0.014, 2);
  K.exposedWires([
    [[-0.84 * w, 0.34 * h, zf + 0.04], [-0.7 * w, 0.16 * h, zf + 0.06], [-0.82 * w, -0.06, zf + 0.04]],
    [[0.82 * w, 0.32 * h, zf + 0.04], [0.68 * w, 0.12 * h, zf + 0.06], [0.8 * w, -0.1, zf + 0.04]],
    [[-0.66 * w, 0.5 * h, zf + 0.02], [-0.52 * w, 0.36 * h, zf + 0.06], [-0.42 * w, 0.48 * h, zf + 0.04]]
  ], 0.0068, 29);
  K.tube('dark', [[0.56 * w, 0.56 * h, zf + 0.04], [0.54 * w, 0.42 * h, zf + 0.03], [0.52 * w, 0.34 * h, zf + 0.02]], 0.008, 8);
  K.cyl('trim', 0.038, 0.056, 0.06, [0.52 * w, 0.31 * h, zf + 0.02]);
  K.box('lit', 0.038, 0.032, 0.038, [0.52 * w, 0.27 * h, zf + 0.02], [0, 0, 0], null, S.accent);

  // SEATED EYE-LEVEL HALF-FINISHED DASH: welded rusty patches & spilling exposed colored wires
  const cz = -0.9 + cramp * 0.06;
  K.box('panel', 0.76 * w, 0.038, 0.32, [0, -0.27, cz - 0.05], [-0.06, 0, 0.025]);
  K.rustPatch([-0.24 * w, -0.248, cz - 0.02], [-Math.PI / 2 - 0.06, 0.14, 0], 0.28, 0.18, 23);
  K.rustPatch([0.24 * w, -0.25, cz], [-Math.PI / 2 - 0.05, -0.18, 0], 0.25, 0.16, 31);
  K.box('dark', 0.28, 0.12, 0.2, [-0.66 * w, -0.3, cz + 0.08], [-0.08, 0.56, 0]);
  K.bar('trim', [-0.76 * w, -0.33, cz + 0.1], [-0.54 * w, -0.28, cz + 0.04], 0.013, 0.013);
  K.exposedWires([
    [[-0.64 * w, -0.26, cz + 0.04], [-0.54 * w, -0.19, cz + 0.08], [-0.42 * w, -0.25, cz + 0.09], [-0.36 * w, -0.3, cz + 0.06]],
    [[-0.6 * w, -0.27, cz + 0.06], [-0.5 * w, -0.2, cz + 0.11], [-0.38 * w, -0.26, cz + 0.1]],
    [[0.36 * w, -0.26, cz + 0.04], [0.48 * w, -0.19, cz + 0.09], [0.58 * w, -0.27, cz + 0.1]]
  ], 0.0068, 51);
  K.yankHandle([-0.44 * w, -0.21, cz + 0.09], [-0.2, 0.42, 0.14], 0.65);
  K.holoDish([0, -0.26, cz + 0.01], 0.092);

  // WRAP-AROUND MISMATCHED PIRATE CONSOLES raised & tilted directly toward seated pilot
  const cf = K.cons(0.68, 0.36, 0.12, [0, -0.43, cz + 0.03], [-0.28, 0.02, -0.02]);
  K.mfd(cf, 0, -0.015, 0.31, 0.2, 1, 3, true);
  K.analogGauge(cf, -0.24, 0.045, 0.062, 'VEL', 'speed');
  K.analogGauge(cf, -0.24, -0.088, 0.056, 'SHD', 'shield');
  K.analogGauge(cf, 0.24, 0.045, 0.062, 'CAP', 'cap');
  K.analogGauge(cf, 0.24, -0.088, 0.056, 'G-LD', 'gload');
  K.switchRow(cf, -0.21, 0.135, 0.06, 0.86);
  K.faceBolts(cf, 0, 0, 0.62, 0.3, CLAN_BOLTS, 61);

  const wx = 0.56 * w + 0.06;
  const lf = K.cons(0.6, 0.34, 0.12, [-wx, -0.42, cz + 0.15], [-0.25, 0.58, 0.04]);
  K.mfd(lf, 0.08, 0.03, 0.31, 0.2, 0, 3, true);   // Cracked/glitchy Radar CRT
  K.mfd(lf, -0.18, 0.03, 0.19, 0.18, 4, 2, true); // Target Telemetry CRT
  K.toggleBank(lf, -0.02, -0.115, 0.044, 0.9);
  K.safetyGuard(lf, -0.22, -0.11, true, 0.9);
  K.faceBolts(lf, 0, 0, 0.54, 0.28, CLAN_BOLTS, 67);

  const rf = K.cons(0.62, 0.34, 0.13, [wx, -0.42, cz + 0.15], [-0.24, -0.58, -0.04]);
  K.mfd(rf, -0.08, 0.03, 0.31, 0.2, 2, 3, true);  // Flickering/brownout Flight & Nav CRT
  K.mfd(rf, 0.18, 0.03, 0.19, 0.18, 3, 2, true);  // Weapons CRT
  K.breakerBank(rf, -0.19, -0.12, 5, 1, 0.04, 0.036, 71);
  for (let i = 0; i < 3; i++) K.knob(rf, 0.1 + i * 0.055, -0.115, 0.018, 0.024);
  K.faceBolts(rf, 0, 0, 0.56, 0.28, CLAN_BOLTS, 73);

  // Visible scrap HOTAS flight stick & throttle quadrant + sliders
  K.throttleSpec = { pos: [-0.42 * w - 0.04, -0.36, cz + 0.22], rot: [0.1, 0.38, 0.03], scale: 0.92 };
  K.stickSpec = { pos: [0.41 * w + 0.04, -0.38, cz + 0.22], rot: [0.06, -0.34, -0.03], scale: 0.94 };
  K.pedalSpec = { y: -0.94, z: -0.84, spread: 0.2 };

  // warped deck plates, grating, pipes, circular pressure hatch
  const cw = 1.05 * w + 0.12;
  K.deck(-cw, cw, -1.12, 1.15, -1.04, 0.46, 'panel', (i, j) => (i === 3 && j === 1 ? false : [(r() - 0.5) * 0.03, (r() - 0.5) * 0.07, (r() - 0.5) * 0.07]));
  for (let i = 0; i < 5; i++) K.box('trim', 0.02, 0.02, 0.42, [0.24 + i * 0.09, -1.06, -0.45]);
  K.wallZ(-1.12, -cw, cw, -1.04, -0.36, 0.48);
  K.wallZ(1.15, -cw, cw, -1.04, 0.88 * h, 0.48);
  for (const s of [-1, 1]) {
    K.wallX(s, cw + 0.03, -1.16, 1.15, -1.04, 0.88 * h, 0.48);
    K.cable([[s * (cw - 0.1), 0.72 * h, -1.1], [s * (cw - 0.14), 0.66 * h, 0], [s * (cw - 0.1), 0.72 * h, 1.1]], 0.03, 4, 'trim');
  }
  K.box('panel', cw * 2 + 0.06, 0.05, 2.4, [0, 0.88 * h, 0.02], [0, 0, 0.02]);
  K.torus('frame', 0.38, 0.055, [0.26, -0.32, 1.1], [0, 0, 0]);
  K.cyl('panel', 0.36, 0.36, 0.05, [0.26, -0.32, 1.1], [Math.PI / 2, 0, 0], null, null, 20);
  K.seat(0, 0.4, -1.04, -0.62, 0.52);
}

function combine(K, _lux, cramp = 0.55) {
  const S = K.S;
  const w = 1 - cramp * 0.22; // tight brutalist box on Unit-7 drone fighter, wider on cruisers
  const h = 1 - cramp * 0.2;
  const zf = -1.32 + cramp * 0.22;

  // Brutalist octagonal Vanta Combine visor with clearly visible vertical armored window columns & top lintel
  for (const s of [-1, 1]) {
    K.box('frame', 0.18, 1.32 * h, 0.2, [s * 1.06 * w, 0.18 * h, zf]);
    K.box('trim', 0.04, 1.24 * h, 0.04, [s * 0.96 * w, 0.18 * h, zf + 0.09]);
    K.rivets([s * 0.96 * w, -0.36, zf + 0.12], [s * 0.96 * w, 0.68 * h, zf + 0.12], 8, 0.01, STD_BOLTS, s < 0 ? 81 : 83);
    K.box('frame', 0.28, 0.28, 0.14, [s * 0.92 * w, 0.64 * h, zf + 0.04], [0, 0, Math.PI / 4]);
    K.box('frame', 0.28, 0.28, 0.14, [s * 0.92 * w, -0.34, zf + 0.04], [0, 0, Math.PI / 4]);
    K.handle([s * 0.94 * w, -0.1, zf + 0.12], [s * 0.94 * w, 0.28 * h, zf + 0.12], 0.012, [-s * 0.04, 0, 0.045]);
  }
  K.box('frame', 2.35 * w, 0.18, 0.22, [0, 0.76 * h, zf]);
  K.box('frame', 2.35 * w, 0.18, 0.24, [0, -0.4, zf + 0.04]);
  for (let i = -9; i <= 9; i++) K.box('lit', 0.045, 0.12, 0.005, [i * 0.115 * w, -0.4, zf + 0.165], [0, 0, 0.6], null, col(0.38, 0.28, 0.05));
  // caged fluorescent tube overhead + emergency manual-override yank handle
  K.cyl('lit', 0.014, 0.014, 1.35 * w, [0, 0.64 * h, zf + 0.14], [0, 0, Math.PI / 2], null, col(0.58, 0.66, 0.58), 8);
  for (let i = -3; i <= 3; i++) K.torus('trim', 0.026, 0.0045, [i * 0.2 * w, 0.64 * h, zf + 0.14], [0, Math.PI / 2, 0], null, null, 12);
  K.yankHandle([0, 0.58 * h, zf + 0.22], [0.35, 0, 0], 0.82);

  const cz = -0.92 + cramp * 0.06;
  K.holoDish([0, -0.26, cz + 0.01], 0.095);

  // WRAP-AROUND MODULAR COMBINE COCKPIT PODS raised & tilted directly toward seated pilot
  const cf = K.cons(0.7, 0.36, 0.16, [0, -0.43, cz + 0.02], [-0.28, 0, 0]);
  K.mfd(cf, 0, -0.015, 0.32, 0.21, 1, 3, true);
  K.analogGauge(cf, -0.25, 0.045, 0.064, 'VEL', 'speed');
  K.analogGauge(cf, -0.25, -0.088, 0.056, 'SHD', 'shield');
  K.analogGauge(cf, 0.25, 0.045, 0.064, 'CAP', 'cap');
  K.analogGauge(cf, 0.25, -0.088, 0.056, 'G-LD', 'gload');
  K.switchRow(cf, -0.21, 0.135, 0.06, 0.88);
  K.faceBolts(cf, 0, 0, 0.64, 0.3, STD_BOLTS, 89);

  const wx = 0.58 * w + 0.06;
  for (const s of [-1, 1]) {
    const wf = K.cons(0.64, 0.35, 0.15, [s * wx, -0.42, cz + 0.15], [-0.25, -s * 0.56, 0]);
    K.mfd(wf, -s * 0.08, 0.03, 0.32, 0.2, s < 0 ? 0 : 2, 3, true);
    K.mfd(wf, s * 0.19, 0.03, 0.19, 0.19, s < 0 ? 4 : 3, 2, true);
    if (s < 0) {
      K.toggleBank(wf, 0.02, -0.12, 0.044, 0.92);
      K.safetyGuard(wf, -0.22, -0.115, false, 0.92);
    } else {
      K.breakerBank(wf, -0.2, -0.12, 6, 1, 0.04, 0.036, 97);
      for (let i = 0; i < 3; i++) K.knob(wf, 0.12 + i * 0.055, -0.115, 0.018, 0.025);
    }
    K.faceBolts(wf, 0, 0, 0.58, 0.29, STD_BOLTS, s < 0 ? 91 : 93);
  }

  // Visible physical controls
  K.yankHandle([-0.46 * w, -0.22, cz + 0.09], [-0.2, 0.4, 0], 0.66);
  K.throttleSpec = { pos: [-0.44 * w - 0.03, -0.36, cz + 0.22], rot: [0.1, 0.36, 0], scale: 0.94 };
  K.stickSpec = { pos: [0.43 * w + 0.03, -0.38, cz + 0.22], rot: [0.06, -0.34, 0], scale: 0.96 };
  K.pedalSpec = { y: -0.9, z: -0.9, spread: 0.19 };

  // modular walls, grid ceiling, door & seat
  const cw = 1.25 * w + 0.12;
  K.deck(-cw, cw, zf, 1.25, -0.98, 0.46);
  K.wallZ(zf, -cw, cw, -0.98, -0.4, 0.46);
  K.wallZ(1.25, -cw, cw, -0.98, 0.92 * h, 0.46);
  K.door(1.25, 0, -0.98, 0.78, 1.75);
  for (const s of [-1, 1]) {
    K.wallX(s, cw + 0.02, zf - 0.06, 1.25, -0.98, 0.92 * h, 0.46);
    K.cable([[s * (cw - 0.08), 0.76 * h, zf + 0.08], [s * (cw - 0.08), 0.76 * h, 0.0], [s * (cw - 0.08), 0.76 * h, 1.15]], 0.02, 4);
  }
  K.box('panel', cw * 2 + 0.04, 0.05, 2.7, [0, 0.92 * h, -0.05]);
  for (const x of [-0.8 * w, -0.4 * w, 0, 0.4 * w, 0.8 * w]) K.box('frame', 0.028, 0.028, 2.6, [x, 0.89 * h, -0.05]);
  for (const z of [-0.95, -0.38, 0.2, 0.78]) K.box('frame', cw * 2, 0.028, 0.028, [0, 0.89 * h, z]);
  K.seat(0, 0.4, -0.98, -0.58, 0.48);
}

const LAYOUT = { fighter, command, civil, clan, combine };

// ------------------------------------------------------------------ interior shader (8 dynamic lights + optional vertexColors) & holo shader
function interiorMat([color, metalness, roughness], env, U, vertexColors = false) {
  const m = new THREE.MeshStandardMaterial({
    color,
    metalness: metalness * 0.72,
    roughness: Math.min(0.95, roughness + 0.16),
    envMap: env,
    envMapIntensity: 0.24,
    vertexColors,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uLP = U.pos; sh.uniforms.uLC = U.col;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uLP[8];\nuniform vec3 uLC[8];')
      .replace('#include <opaque_fragment>', `
        vec3 ipos = -vViewPosition, iv = normalize(vViewPosition), il = vec3(0.0), isp = vec3(0.0);
        for (int i = 0; i < 8; i++) {
          vec3 d = uLP[i] - ipos; float r2 = dot(d, d); vec3 l = d * inversesqrt(r2);
          float att = 1.0 / (1.0 + r2 * 2.5);
          il += uLC[i] * att * (max(dot(normal, l), 0.0) * 0.85 + 0.16);
          isp += uLC[i] * att * pow(max(dot(iv, reflect(-l, normal)), 0.0), 14.0);
        }
        outgoingLight += diffuseColor.rgb * il + isp * (1.0 - roughnessFactor) * 0.28;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => (vertexColors ? 'bridgeInteriorVC' : 'bridgeInterior8');
  return m;
}

const HOLO_VERT = /* glsl */`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 vN; varying vec3 vV; varying float vY;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    vY = mv.y;
    gl_Position = projectionMatrix * mv;
    #include <logdepthbuf_vertex>
  }`;
const HOLO_FRAG = /* glsl */`
  #include <logdepthbuf_pars_fragment>
  uniform vec3 uColor; uniform float uTime, uGlitch, uLevel;
  varying vec3 vN; varying vec3 vV; varying float vY;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  void main() {
    #include <logdepthbuf_fragment>
    float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.9);
    float scan = 0.72 + 0.28 * sin(vY * 260.0 - uTime * 11.0);
    float sweep = smoothstep(0.09, 0.0, abs(fract(vY * 4.5 - uTime * 0.6) - 0.5));
    float a = (0.16 + rim * 1.25) * scan + sweep * 0.34;
    float row = floor(vY * 90.0 + floor(uTime * 22.0) * 7.0);
    a *= 1.0 - uGlitch * step(0.55, hash(row));
    a *= uLevel * (0.93 + 0.07 * sin(uTime * 34.0));
    gl_FragColor = vec4(uColor * a, 1.0);
  }`;

const HOLO_COLORS = {
  pirate: new THREE.Color(1.0, 0.36, 0.22),
  navy: new THREE.Color(0.36, 1.0, 0.56),
  corp: new THREE.Color(1.0, 0.78, 0.28),
  player: new THREE.Color(0.38, 0.86, 1.0),
  civil: new THREE.Color(0.52, 0.86, 1.0),
  nav: new THREE.Color(0.45, 0.92, 0.98),
  gate: new THREE.Color(0.48, 0.78, 1.0),
  belt: new THREE.Color(0.95, 0.74, 0.38),
  warn: new THREE.Color(1.0, 0.45, 0.16),
};

// ------------------------------------------------------------------ animated physical controls
function buildHotasStick(mats, S, spec) {
  const root = new THREE.Group();
  root.position.set(...spec.pos);
  root.rotation.set(...spec.rot);
  root.scale.setScalar(spec.scale || 1);
  // static gimbal housing & rubber bellows boot
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.05, 12), mats.frame);
  root.add(base);
  const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.058, 0.055, 10), mats.dark);
  boot.position.y = 0.04;
  root.add(boot);
  // articulated stick pivot
  const pivot = new THREE.Group();
  pivot.position.y = 0.05;
  root.add(pivot);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.12, 8), mats.trim);
  shaft.position.y = 0.055;
  pivot.add(shaft);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.135, 0.054), mats.dark);
  grip.position.set(0, 0.135, 0.008);
  grip.rotation.x = -0.14;
  pivot.add(grip);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.048, 0.066), mats.frame);
  head.position.set(0, 0.21, 0.002);
  pivot.add(head);
  // hat switch & knuckle guard
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.009, 0.018, 8), mats.trim);
  hat.position.set(-0.012, 0.238, 0.014);
  pivot.add(hat);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.095, 0.012), mats.trim);
  guard.position.set(0, 0.135, -0.036);
  pivot.add(guard);
  // illuminated weapon-fire cap (brightens when firing)
  const fireMat = new THREE.MeshBasicMaterial({ color: S.warn.clone().multiplyScalar(0.6) });
  const fireCap = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.014, 0.022), fireMat);
  fireCap.position.set(0.014, 0.238, -0.008);
  pivot.add(fireCap);
  root.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.renderOrder = 2; } });
  return { root, pivot, fireMat };
}

function buildThrottleQuad(mats, S, spec) {
  const root = new THREE.Group();
  root.position.set(...spec.pos);
  root.rotation.set(...spec.rot);
  root.scale.setScalar(spec.scale || 1);
  // slotted throttle + dual linear slider housing
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.085, 0.32), mats.panel);
  root.add(body);
  const railL = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.018, 0.28), mats.trim);
  railL.position.set(-0.075, 0.048, 0);
  const railR = railL.clone();
  railR.position.x = 0.025;
  root.add(railL, railR);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.014, 0.26), mats.dark);
  slot.position.set(-0.025, 0.046, 0);
  root.add(slot);
  // articulated twin throttle lever pivot
  const pivot = new THREE.Group();
  pivot.position.set(-0.025, 0.02, 0.02);
  root.add(pivot);
  for (const s of [-0.024, 0.024]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.16, 0.022), mats.trim);
    arm.position.set(s, 0.08, 0);
    pivot.add(arm);
  }
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.044, 0.068), mats.dark);
  handle.position.set(0, 0.162, -0.008);
  pivot.add(handle);
  const abMat = new THREE.MeshBasicMaterial({ color: S.accent.clone().multiplyScalar(0.55) });
  const abLed = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.012, 0.014), abMat);
  abLed.position.set(0, 0.186, 0.012);
  pivot.add(abLed);
  // 2 physical linear trim/power fader sliders (Capacitor & Shield) beside the throttle
  const sliders = [];
  for (let i = 0; i < 2; i++) {
    const sx = 0.062 + i * 0.032;
    const trk = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.22), mats.dark);
    trk.position.set(sx, 0.047, 0);
    root.add(trk);
    const knob = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.036, 0.026), mats.trim);
    knob.position.set(sx, 0.066, 0);
    const ledMat = new THREE.MeshBasicMaterial({ color: i === 0 ? S.accent.clone() : S.ok.clone() });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.008, 0.008), ledMat);
    led.position.set(0, 0.018, 0.008);
    knob.add(led);
    root.add(knob);
    sliders.push({ knob, ledMat });
  }
  root.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.renderOrder = 2; } });
  return { root, pivot, abMat, sliders };
}

function buildAnalogGauge(mats, S, spec) {
  const root = new THREE.Group();
  root.applyMatrix4(spec.matrix);
  const R = spec.radius;
  // machined metallic circular bezel
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(R, R * 0.14, 8, 24), mats.trim);
  root.add(bezel);
  const housing = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.06, R * 1.08, 0.018, 20), mats.frame);
  housing.rotation.x = Math.PI / 2;
  housing.position.z = -0.008;
  root.add(housing);
  // crisp printed analog aerospace dial face (tick marks + redline + label)
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#0b0e12';
  x.beginPath(); x.arc(64, 64, 62, 0, Math.PI * 2); x.fill();
  const [ir, ig, ib] = S.ink;
  // major & minor tick marks from 135° to 405° (270° sweep)
  for (let i = 0; i <= 20; i++) {
    const a = (135 + (i / 20) * 270) * Math.PI / 180;
    const major = i % 5 === 0;
    const redline = i >= 16;
    x.strokeStyle = redline ? '#ff5533' : major ? `rgb(${ir},${ig},${ib})` : `rgba(${ir},${ig},${ib},0.48)`;
    x.lineWidth = major ? 3 : 1.5;
    x.beginPath();
    x.moveTo(64 + Math.cos(a) * (major ? 40 : 46), 64 + Math.sin(a) * (major ? 40 : 46));
    x.lineTo(64 + Math.cos(a) * 55, 64 + Math.sin(a) * 55);
    x.stroke();
  }
  x.fillStyle = `rgb(${ir},${ig},${ib})`;
  x.font = '700 20px "Share Tech Mono", monospace';
  x.textAlign = 'center';
  x.fillText(spec.label, 64, 98);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const faceMat = new THREE.MeshBasicMaterial({ map: tex });
  const face = new THREE.Mesh(new THREE.CircleGeometry(R * 0.94, 24), faceMat);
  face.position.z = 0.002;
  root.add(face);
  // real 3D physical glowing needle pivot
  const needlePivot = new THREE.Group();
  needlePivot.position.z = 0.008;
  const needleMat = new THREE.MeshBasicMaterial({ color: S.warn.clone().multiplyScalar(1.25) });
  const needle = new THREE.Mesh(new THREE.BoxGeometry(R * 0.08, R * 0.82, 0.004), needleMat);
  needle.position.y = R * 0.34;
  needlePivot.add(needle);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.14, R * 0.14, 0.007, 10), mats.trim);
  cap.rotation.x = Math.PI / 2;
  needlePivot.add(cap);
  root.add(needlePivot);
  root.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.renderOrder = 3; } });
  return { root, needlePivot, metric: spec.metric, tex, faceMat, needleMat, angle: 0 };
}

function buildToggleBank(mats, S, spec) {
  const root = new THREE.Group();
  root.applyMatrix4(spec.matrix);
  const sc = spec.scale || 1, step = spec.step * sc;
  const plate = new THREE.Mesh(new THREE.BoxGeometry(step * 4 + 0.025 * sc, 0.064 * sc, 0.012 * sc), mats.frame);
  plate.position.set(step * 1.5, 0, 0);
  root.add(plate);
  const levers = [];
  const ids = ['fa', 'tur', 'ab', 'warp'];
  for (let i = 0; i < 4; i++) {
    const lx = i * step;
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.0085 * sc, 0.0095 * sc, 0.01 * sc, 6), mats.trim);
    nut.rotation.x = Math.PI / 2;
    nut.position.set(lx, -0.005 * sc, 0.008 * sc);
    root.add(nut);
    const piv = new THREE.Group();
    piv.position.set(lx, -0.005 * sc, 0.01 * sc);
    const bat = new THREE.Mesh(new THREE.CylinderGeometry(0.004 * sc, 0.0028 * sc, 0.032 * sc, 8), mats.trim);
    bat.rotation.x = Math.PI / 2;
    bat.position.z = 0.016 * sc;
    piv.add(bat);
    root.add(piv);
    const ledMat = new THREE.MeshBasicMaterial({ color: S.ok.clone() });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.012 * sc, 0.008 * sc, 0.008 * sc), ledMat);
    led.position.set(lx, 0.019 * sc, 0.008 * sc);
    root.add(led);
    levers.push({ id: ids[i], piv, ledMat, ang: 0 });
  }
  root.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.renderOrder = 3; } });
  return { root, levers };
}

// Physical recessed fighter-cockpit incandescent annunciator tiles & hooded dome warning beacons
function makeAnnunciatorTex(label, tint) {
  const cv = document.createElement('canvas');
  cv.width = 160; cv.height = 56;
  const g = cv.getContext('2d');
  // dark smoked bakelite tile face with subtle inner bezel shadow
  g.fillStyle = '#0d0e10';
  g.fillRect(0, 0, 160, 56);
  const gr = g.createRadialGradient(80, 28, 6, 80, 28, 86);
  gr.addColorStop(0, tint);
  gr.addColorStop(1, '#1a1210');
  g.fillStyle = gr;
  g.fillRect(5, 5, 150, 46);
  g.strokeStyle = 'rgba(0,0,0,0.65)';
  g.lineWidth = 4;
  g.strokeRect(5, 5, 150, 46);
  g.fillStyle = '#f8f4ee';
  g.font = 'bold 23px "Share Tech Mono", ui-monospace, monospace';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, 80, 30);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildAnnunciatorPod(mats, pos, rotY, side, tilesSpec, beaconColorHex, sc = 1) {
  const root = new THREE.Group();
  root.position.set(...pos);
  root.rotation.set(-0.22, rotY, 0);

  // machined matte aluminum housing & glare lip
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.16 * sc, 0.082 * sc, 0.044 * sc), mats.dark);
  root.add(body);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.166 * sc, 0.008 * sc, 0.062 * sc), mats.frame);
  hood.position.set(0, 0.043 * sc, 0.01 * sc);
  root.add(hood);
  // corner hex mounting screws
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.0038 * sc, 0.0038 * sc, 0.006 * sc, 6), mats.trim);
    bolt.rotation.x = Math.PI / 2;
    bolt.position.set(sx * 0.072 * sc, sy * 0.033 * sc, 0.023 * sc);
    root.add(bolt);
  }

  // hooded incandescent dome beacon (Master Warning / Master Caution) mounted on outer top corner
  const bx = side * 0.048 * sc;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.016 * sc, 0.019 * sc, 0.016 * sc, 12), mats.trim);
  collar.position.set(bx, 0.054 * sc, 0.004 * sc);
  root.add(collar);
  // metal glare shroud around back half of beacon
  const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.018 * sc, 0.018 * sc, 0.026 * sc, 12, 1, true, Math.PI * 0.55, Math.PI * 0.9), mats.dark);
  shroud.position.set(bx, 0.065 * sc, 0.004 * sc);
  root.add(shroud);
  const beaconMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(beaconColorHex).multiplyScalar(0.14) });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.0135 * sc, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65), beaconMat);
  dome.position.set(bx, 0.061 * sc, 0.004 * sc);
  root.add(dome);
  // top cap ring on dome lens
  const lensCap = new THREE.Mesh(new THREE.TorusGeometry(0.0132 * sc, 0.002 * sc, 6, 12), mats.dark);
  lensCap.rotation.x = Math.PI / 2;
  lensCap.position.set(bx, 0.062 * sc, 0.004 * sc);
  root.add(lensCap);

  // 2x2 grid of recessed backlit aerospace annunciator tiles
  const tiles = [];
  const disposeList = [beaconMat];
  for (let i = 0; i < tilesSpec.length; i++) {
    const sp = tilesSpec[i];
    const colIdx = i % 2, rowIdx = Math.floor(i / 2);
    const tx = (colIdx - 0.5) * 0.068 * sc;
    const ty = (0.5 - rowIdx) * 0.032 * sc;
    // recessed bezel frame
    const bez = new THREE.Mesh(new THREE.BoxGeometry(0.062 * sc, 0.026 * sc, 0.008 * sc), mats.frame);
    bez.position.set(tx, ty, 0.021 * sc);
    root.add(bez);
    const tex = makeAnnunciatorTex(sp.label, sp.tint);
    const tMat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.14, 0.14, 0.14) });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.056 * sc, 0.021 * sc), tMat);
    face.position.set(tx, ty, 0.0256 * sc);
    root.add(face);
    tiles.push({ id: sp.id, mat: tMat, onCol: new THREE.Color(sp.onCol), offCol: new THREE.Color(0.13, 0.13, 0.14), glow: 0 });
    disposeList.push(tex, tMat);
  }
  root.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.renderOrder = 4; } });
  return { root, beacon: { mat: beaconMat, onCol: new THREE.Color(beaconColorHex), offCol: new THREE.Color(beaconColorHex).multiplyScalar(0.11), glow: 0 }, tiles, disposeList };
}

function buildPedals(mats, spec) {
  const root = new THREE.Group();
  const mk = (s) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.032, 0.2), mats.trim);
    p.position.set(s * spec.spread, spec.y, spec.z);
    p.rotation.x = 0.58;
    p.frustumCulled = false;
    p.renderOrder = 2;
    root.add(p);
    return p;
  };
  return { root, left: mk(-1), right: mk(1), baseZ: spec.z };
}

// ------------------------------------------------------------------ 3D target / nav / self hologram builder
const _inv = new THREE.Matrix4(), _box = new THREE.Box3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
const HOLO_TILT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.26);

function buildHoloFromObject(obj, mat, radius, maxMeshes = 90) {
  obj.updateMatrixWorld(true);
  _inv.copy(obj.matrixWorld).invert();
  const inner = new THREE.Group();
  let count = 0;
  obj.traverse((o) => {
    if (count >= maxMeshes) return;
    if (!o.isMesh || o.userData.decal || o.userData.isShield || !o.visible || !o.geometry || !o.geometry.attributes.normal) return;
    const m0 = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m0 || m0.transparent && m0.blending === THREE.AdditiveBlending) return;
    const m = new THREE.Mesh(o.geometry, mat);
    m.matrixAutoUpdate = false;
    m.matrix.multiplyMatrices(_inv, o.matrixWorld);
    m.frustumCulled = false;
    m.renderOrder = 4;
    m.userData.borrowedGeo = true;
    inner.add(m);
    count++;
  });
  if (!count) return null;
  inner.updateMatrixWorld(true);
  _box.setFromObject(inner);
  const s = _box.getSize(_c);
  const r = Math.max(1e-3, s.x, s.y, s.z) / 2;
  _box.getCenter(_c);
  inner.position.copy(_c).multiplyScalar(-1);
  const outer = new THREE.Group();
  outer.add(inner);
  outer.scale.setScalar(radius / r);
  return outer;
}

function buildPlanetHolo(loc, mat, radius) {
  const g = new THREE.Group();
  const sph = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.72, 20, 14), mat);
  sph.frustumCulled = false; sph.renderOrder = 4;
  g.add(sph);
  // equatorial & polar latitude rings
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x70e8ff, transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (const rx of [Math.PI / 2, Math.PI / 2 + 0.55, 0]) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.84, radius * 0.012, 4, 36), ringMat);
    t.rotation.x = rx; t.frustumCulled = false; t.renderOrder = 4;
    g.add(t);
  }
  if (loc.hasRing) {
    const pr = new THREE.Mesh(new THREE.RingGeometry(radius * 0.92, radius * 1.32, 40), ringMat);
    pr.rotation.x = Math.PI / 2 + 0.3; pr.frustumCulled = false; pr.renderOrder = 4;
    g.add(pr);
  }
  g.userData.extraMats = [ringMat];
  return g;
}

function buildBeltHolo(mat, radius) {
  const g = new THREE.Group();
  const r = rng(19);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + r() * 0.4;
    const rad = radius * (0.35 + r() * 0.55);
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(radius * (0.1 + r() * 0.11), 0), mat);
    m.position.set(Math.cos(a) * rad, (r() - 0.5) * radius * 0.45, Math.sin(a) * rad);
    m.rotation.set(r() * 3, r() * 3, r() * 3);
    m.frustumCulled = false; m.renderOrder = 4;
    g.add(m);
  }
  return g;
}

// ------------------------------------------------------------------ Live Real-Data 8-Panel MFD Renderer (1024x512)
function createLiveMFD(kind, S) {
  const W = 1024, H = 512, CW = 256, CH = 256;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;

  const [ir, ig, ib] = S.ink;
  const [dr, dg, db] = S.dim;
  const ink = (a = 1) => `rgba(${ir},${ig},${ib},${a})`;
  const dim = (a = 1) => `rgba(${dr},${dg},${db},${a})`;
  const spdHist = new Float32Array(40);
  const capHist = new Float32Array(40);
  let histIdx = 0, histAcc = 0;
  const invQ = new THREE.Quaternion(), rel = new THREE.Vector3(), vLoc = new THREE.Vector3(), eul = new THREE.Euler();

  const header = (title, right = '') => {
    x.fillStyle = ink(0.14);
    x.fillRect(8, 8, CW - 16, 22);
    x.strokeStyle = ink(0.45);
    x.lineWidth = 1;
    x.strokeRect(8, 8, CW - 16, CH - 16);
    x.fillStyle = ink(0.95);
    x.font = '700 12px "Share Tech Mono", monospace';
    x.textAlign = 'left';
    x.fillText(title, 14, 23);
    if (right) {
      x.textAlign = 'right';
      x.fillStyle = dim(0.95);
      x.fillText(right, CW - 14, 23);
    }
    x.textAlign = 'left';
  };

  const bar = (bx, by, bw, bh, f, fill, label, val) => {
    const cl = Math.max(0, Math.min(1, f || 0));
    x.fillStyle = 'rgba(255,255,255,0.06)';
    x.fillRect(bx, by, bw, bh);
    x.fillStyle = fill;
    x.fillRect(bx, by, bw * cl, bh);
    x.strokeStyle = ink(0.28);
    x.strokeRect(bx, by, bw, bh);
    if (label) {
      x.fillStyle = ink(0.88);
      x.font = '600 11px "Share Tech Mono", monospace';
      x.textAlign = 'left';
      x.fillText(label, bx, by - 4);
    }
    if (val) {
      x.fillStyle = '#e8eef5';
      x.font = '600 11px "Share Tech Mono", monospace';
      x.textAlign = 'right';
      x.fillText(val, bx + bw, by - 4);
    }
    x.textAlign = 'left';
  };

  const cell = (i, fn) => {
    const cx = (i % 4) * CW, cy = Math.floor(i / 4) * CH;
    x.save();
    x.translate(cx, cy);
    x.beginPath();
    x.rect(4, 4, CW - 8, CH - 8);
    x.clip();
    x.fillStyle = S.bg;
    x.fillRect(4, 4, CW - 8, CH - 8);
    fn();
    // subtle analog CRT scanlines & phosphor edge vignette
    x.fillStyle = 'rgba(0,0,0,0.22)';
    for (let sy = 8; sy < CH - 8; sy += 3) x.fillRect(8, sy, CW - 16, 1);
    x.strokeStyle = 'rgba(0,0,0,0.45)';
    x.lineWidth = 10;
    x.strokeRect(5, 5, CW - 10, CH - 10);
    // Pirate (clan) half-finished cockpit: cracked glass on Radar (cell 0), flickering brownout & bus-fault glitch on Nav/Weapons (cells 2 & 3)
    if (kind === 'clan') {
      const tt = performance.now() * 0.001;
      if (i === 0) {
        // jagged cracked CRT glass radiating from upper-right impact
        x.strokeStyle = 'rgba(255,215,175,0.52)';
        x.lineWidth = 1.6;
        x.beginPath();
        x.moveTo(212, 46); x.lineTo(176, 88); x.lineTo(138, 108); x.lineTo(94, 152);
        x.moveTo(212, 46); x.lineTo(246, 26);
        x.moveTo(212, 46); x.lineTo(234, 96); x.lineTo(248, 134);
        x.moveTo(176, 88); x.lineTo(164, 146);
        x.stroke();
      }
      if (i === 2 || i === 3) {
        const wave = Math.sin(tt * (i === 2 ? 17.3 : 11.7)) * Math.sin(tt * (i === 2 ? 3.1 : 5.3));
        if (wave > 0.72) {
          // intermittent power brownout & static tear bar
          x.fillStyle = `rgba(0,0,0,${0.48 + (wave - 0.72) * 1.4})`;
          x.fillRect(6, 6, CW - 12, CH - 12);
          const gy = 30 + Math.floor(((tt * 90) % 180));
          x.fillStyle = 'rgba(255,140,70,0.45)';
          x.fillRect(8, gy, CW - 16, 12);
          if (wave > 0.86) {
            x.fillStyle = '#ff6a3a';
            x.font = '700 13px "Share Tech Mono", monospace';
            x.fillText(i === 2 ? 'BUS FAULT 0x4E' : 'PWR SAG - RETRY', 36, 132);
          }
        }
      }
    }
    x.restore();
  };

  function draw(ctx) {
    const { G, player: p, angVel, hullDef, sysDef, lockRng, logLines } = ctx;
    if (!p) return;
    const sp = G.warp ? G.warp.speed : p.vel.length();
    histAcc += ctx.dt;
    if (histAcc >= 0.2) {
      histAcc = 0;
      spdHist[histIdx] = Math.min(1, p.vel.length() / Math.max(1, p.stats.boost));
      capHist[histIdx] = p.cap / Math.max(1, p.maxCap);
      histIdx = (histIdx + 1) % spdHist.length;
    }

    invQ.copy(p.obj.quaternion).invert();
    const lockEnt = G.lock && G.lock.ent && G.lock.ent.alive ? G.lock.ent : null;
    const selShip = lockEnt || (G.selected && G.selected.ship && G.selected.alive ? G.selected : null);
    const navT = G.navTarget;

    // ---- CELL 0: LIVE 3D/2D TACTICAL RADAR
    cell(0, () => {
      // auto-scale range based on nearest hostile or default 15 km
      let maxR = 15000, hostiles = 0;
      for (const e of G.entities) {
        if (e === p || !e.alive) continue;
        if (e.faction === 'pirate') {
          hostiles++;
          const d = e.obj.position.distanceTo(p.obj.position);
          if (d < 4500) maxR = Math.min(maxR, 6000);
        }
      }
      header('TACTICAL RADAR', `RNG ${fmtDist(maxR)}`);
      const cx = 128, cy = 136, R = 88;
      x.strokeStyle = ink(0.28);
      x.lineWidth = 1;
      for (const rr of [R * 0.33, R * 0.66, R]) { x.beginPath(); x.arc(cx, cy, rr, 0, Math.PI * 2); x.stroke(); }
      x.beginPath(); x.moveTo(cx, cy - R); x.lineTo(cx, cy + R); x.moveTo(cx - R, cy); x.lineTo(cx + R, cy); x.stroke();
      // sweep wedge
      const sw = (G.time * 1.4) % (Math.PI * 2);
      x.fillStyle = ink(0.11);
      x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, R, sw - 0.55, sw); x.closePath(); x.fill();
      // player nose chevron
      x.strokeStyle = '#ffffff'; x.lineWidth = 1.6;
      x.beginPath(); x.moveTo(cx, cy - 6); x.lineTo(cx + 5, cy + 5); x.lineTo(cx, cy + 2); x.lineTo(cx - 5, cy + 5); x.closePath(); x.stroke();
      // nav locations (clamped to outer ring if farther)
      for (const l of G.locations) {
        rel.copy(l.pos).sub(p.obj.position).applyQuaternion(invQ);
        const dist = rel.length();
        const isNav = l === navT;
        if (!isNav && dist > maxR * 3) continue;
        const frac = Math.min(1, Math.hypot(rel.x, rel.z) / maxR);
        const ang = Math.atan2(-rel.x, rel.z); // +X is left in ship frame, +Z is forward
        const px = cx + Math.sin(ang) * frac * R, py = cy - Math.cos(ang) * frac * R;
        x.strokeStyle = isNav ? '#6ef3ff' : ink(0.45);
        x.lineWidth = isNav ? 1.8 : 1;
        x.strokeRect(px - 3, py - 3, 6, 6);
      }
      // live ship contacts with vertical elevation stalks
      for (const e of G.entities) {
        if (e === p || !e.alive) continue;
        rel.copy(e.obj.position).sub(p.obj.position).applyQuaternion(invQ);
        const frac = Math.min(1, Math.hypot(rel.x, rel.z) / maxR);
        const ang = Math.atan2(-rel.x, rel.z);
        const px = cx + Math.sin(ang) * frac * R, py = cy - Math.cos(ang) * frac * R;
        const dy = Math.max(-18, Math.min(18, (rel.y / maxR) * R * 1.4));
        const cCol = e.faction === 'pirate' ? '#ff5b45' : e.faction === 'navy' ? '#58e88c' : e.faction === 'corp' ? '#ffc84a' : '#8ad4ff';
        x.strokeStyle = cCol; x.lineWidth = 1;
        x.beginPath(); x.moveTo(px, py); x.lineTo(px, py - dy); x.stroke();
        x.fillStyle = cCol;
        x.fillRect(px - 2.5, py - dy - 2.5, 5, 5);
        if (e === selShip) {
          x.strokeStyle = '#ffffff'; x.lineWidth = 1.4;
          x.strokeRect(px - 6, py - dy - 6, 12, 12);
        }
      }
      x.fillStyle = hostiles ? '#ff7b66' : ink(0.8);
      x.font = '600 11px "Share Tech Mono", monospace';
      x.fillText(`HOSTILES: ${hostiles}`, 14, 240);
      x.textAlign = 'right';
      x.fillStyle = ink(0.75);
      x.fillText(`CONTACTS: ${G.entities.length - 1}`, CW - 14, 240);
      x.textAlign = 'left';
    });

    // ---- CELL 1: LIVE DEFENSES & CAPACITOR (EVE-style concentric arcs + exact numbers)
    cell(1, () => {
      const shF = p.shield / Math.max(1, p.maxShield);
      const arF = p.armor / Math.max(1, p.maxArmor);
      const huF = p.hull / Math.max(1, p.maxHull);
      const cpF = p.cap / Math.max(1, p.maxCap);
      const alertTxt = G.scrambled ? 'SCRAM' : huF < 0.35 ? 'CRIT' : shF <= 0 ? 'SHD DN' : 'NOMINAL';
      header('DEFENSE / CAP', alertTxt);
      // concentric top arcs
      const cx = 74, cy = 96;
      const drawArc = (r, f, colStr, lw = 7) => {
        x.strokeStyle = 'rgba(255,255,255,0.08)'; x.lineWidth = lw;
        x.beginPath(); x.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 2.22); x.stroke();
        x.strokeStyle = colStr;
        x.beginPath(); x.arc(cx, cy, r, Math.PI * 0.78, Math.PI * (0.78 + 1.44 * Math.max(0, Math.min(1, f)))); x.stroke();
      };
      drawArc(50, shF, shF < 0.25 ? '#ff6a4d' : '#66c2ff', 7);
      drawArc(40, arF, '#b8c0ca', 6);
      drawArc(30, huF, huF < 0.35 ? '#ff4433' : '#d89b6a', 6);
      x.fillStyle = '#ffffff'; x.font = '700 14px "Share Tech Mono", monospace'; x.textAlign = 'center';
      x.fillText(`${Math.round(cpF * 100)}%`, cx, cy + 4);
      x.fillStyle = ink(0.7); x.font = '600 9px "Share Tech Mono", monospace';
      x.fillText('CAP', cx, cy + 16);
      // right-side exact stats
      x.textAlign = 'left';
      x.font = '600 11px "Share Tech Mono", monospace';
      const rx = 136;
      x.fillStyle = '#66c2ff'; x.fillText(`SHD ${Math.round(shF * 100)}%`, rx, 58);
      x.fillStyle = '#e4ebf2'; x.fillText(`${Math.round(p.shield)}/${p.maxShield}`, rx, 72);
      x.fillStyle = '#b8c0ca'; x.fillText(`ARM ${Math.round(arF * 100)}%`, rx, 94);
      x.fillStyle = '#e4ebf2'; x.fillText(`${Math.round(p.armor)}/${p.maxArmor}`, rx, 108);
      x.fillStyle = '#d89b6a'; x.fillText(`HUL ${Math.round(huF * 100)}%`, rx, 130);
      x.fillStyle = '#e4ebf2'; x.fillText(`${Math.round(p.hull)}/${p.maxHull}`, rx, 144);
      // bars below
      bar(16, 174, 224, 12, cpF, cpF < 0.18 ? '#ff5b45' : '#66d4a8', 'CAPACITOR', `${Math.round(p.cap)} / ${p.maxCap} (+${Math.round(p.stats.capRegen)}/s)`);
      const shRegen = G.time - p.lastHit > 4 ? `+${Math.round(p.stats.shieldRegen)}/s` : 'UNDER FIRE';
      bar(16, 212, 224, 10, shF, '#66c2ff', 'SHIELD REGEN', shRegen);
      if (G.scrambled || huF < 0.35 || shF <= 0) {
        x.fillStyle = 'rgba(255,68,45,0.22)'; x.fillRect(14, 228, 228, 16);
        x.fillStyle = '#ff7b66'; x.font = '700 11px "Share Tech Mono", monospace'; x.textAlign = 'center';
        x.fillText(G.scrambled ? 'WARP DRIVE DISRUPTED' : huF < 0.35 ? 'HULL INTEGRITY CRITICAL' : 'SHIELDS DEPLETED', 128, 240);
        x.textAlign = 'left';
      }
    });

    // ---- CELL 2: LIVE FLIGHT, PROPULSION & NAVIGATION
    cell(2, () => {
      header('FLIGHT / NAV', sysDef ? `${sysDef.name.toUpperCase()} ${sysDef.sec.toFixed(1)}` : '');
      x.fillStyle = '#ffffff'; x.font = '700 26px "Share Tech Mono", monospace';
      const spdTxt = G.warp ? `${Math.round(G.warp.speed / 1000).toLocaleString()} km/s` : `${Math.round(sp)} m/s`;
      x.fillText(spdTxt, 16, 66);
      x.fillStyle = dim(0.95); x.font = '600 11px "Share Tech Mono", monospace';
      x.fillText(`MAX ${Math.round(p.stats.speed)} · AB ${Math.round(p.stats.boost)} m/s`, 16, 82);
      bar(16, 106, 224, 12, G.boosting ? 1 : p.throttle, G.boosting ? '#ff9b42' : ink(0.85), 'THROTTLE', G.boosting ? 'AFTERBURNER' : `${Math.round(p.throttle * 100)}%`);
      // mode pills
      const pill = (px, py, pw, txt, on, warn = false) => {
        x.fillStyle = on ? (warn ? 'rgba(255,80,55,0.32)' : ink(0.24)) : 'rgba(255,255,255,0.05)';
        x.fillRect(px, py, pw, 20);
        x.strokeStyle = on ? (warn ? '#ff6b52' : ink(0.8)) : ink(0.2);
        x.strokeRect(px, py, pw, 20);
        x.fillStyle = on ? '#ffffff' : dim(0.8);
        x.font = '700 11px "Share Tech Mono", monospace'; x.textAlign = 'center';
        x.fillText(txt, px + pw / 2, py + 14);
        x.textAlign = 'left';
      };
      pill(16, 128, 70, G.flightAssist ? 'FA ON' : 'FA OFF', G.flightAssist, !G.flightAssist);
      pill(92, 128, 70, G.boosting ? 'AB ON' : 'AB STBY', G.boosting, false);
      pill(168, 128, 72, G.warp ? 'WARPING' : G.scrambled ? 'SCRAM' : 'WRP RDY', !!G.warp || !G.scrambled, G.scrambled);
      // nav destination
      x.fillStyle = ink(0.6); x.font = '600 10px "Share Tech Mono", monospace';
      x.fillText('NEAREST LANDMARK', 16, 168);
      x.fillStyle = '#e8eef5'; x.font = '600 12px "Share Tech Mono", monospace';
      x.fillText((G.nearestName || 'Deep Space').slice(0, 29), 16, 183);
      x.fillStyle = ink(0.6); x.font = '600 10px "Share Tech Mono", monospace';
      x.fillText('NAV DESTINATION', 16, 205);
      if (navT) {
        const nd = navT.pos.distanceTo(p.obj.position);
        x.fillStyle = '#6ef3ff'; x.font = '700 12px "Share Tech Mono", monospace';
        x.fillText(navT.name.slice(0, 28), 16, 220);
        x.fillStyle = '#ffffff'; x.font = '600 11px "Share Tech Mono", monospace';
        x.fillText(`DIST ${fmtDist(nd)} · ${navT.type}`, 16, 236);
      } else {
        x.fillStyle = dim(0.8); x.font = '600 12px "Share Tech Mono", monospace';
        x.fillText('NO DESTINATION SET', 16, 222);
      }
    });

    // ---- CELL 3: LIVE WEAPONS & ORDNANCE
    cell(3, () => {
      header('WEAPONS / ORD', G.turretsAuto ? 'TUR AUTO' : 'TUR HOLD');
      const row = (y, name, cd, firing, off, right) => {
        x.fillStyle = firing ? '#ff9b42' : off ? dim(0.7) : '#e8eef5';
        x.font = '700 11px "Share Tech Mono", monospace';
        x.fillText(name, 16, y);
        x.textAlign = 'right';
        x.fillStyle = firing ? '#ff9b42' : off ? '#ff6b52' : ink(0.85);
        x.fillText(right, CW - 16, y);
        x.textAlign = 'left';
        bar(16, y + 6, 224, 9, 1 - cd, firing ? '#ff9b42' : off ? 'rgba(255,90,70,0.45)' : ink(0.8));
      };
      row(52, 'PRIMARY GUNS', G.cool.pri, G.priFiring, G.priOff, G.priFiring ? 'FIRING' : G.priOff ? 'OFFLINE' : 'AUTO');
      row(94, 'SECONDARY', G.cool.sec, G.secFiring, G.secOff, G.usesAmmo ? `AMMO ${G.ammo.rail}` : (G.secFiring ? 'FIRING' : 'READY'));
      row(136, 'TURRET ARRAY', G.cool.tur, G.turFiring, !G.hasTurrets || !G.turretsAuto, !G.hasTurrets ? 'NONE' : G.turretsAuto ? 'AUTO' : 'HOLD');
      const misRdy = G.hasBays && G.ammo.missile > 0 && G.lock && G.lock.progress >= 1;
      row(178, 'MISSILE BAYS', G.cool.missile, G.misFiring, !misRdy, G.hasBays ? `ORD ${G.ammo.missile}` : 'NONE');
      // fitted mount counts
      x.fillStyle = ink(0.75); x.font = '600 11px "Share Tech Mono", monospace';
      x.fillText(`GUNS ${(p.ship.gunMounts || []).length} · TUR ${(p.ship.turretMounts || []).length} · BAYS ${(p.ship.missileBays || []).length}`, 16, 218);
      x.fillStyle = dim(0.95);
      x.fillText(`LOCK RNG ${fmtDist(lockRng)} · RAIL ${G.ammo.rail} · MSL ${G.ammo.missile}`, 16, 236);
    });

    // ---- CELL 4: LIVE TARGET TELEMETRY
    cell(4, () => {
      if (selShip) {
        const isL = G.lock && G.lock.ent === selShip;
        const lp = isL ? Math.round(G.lock.progress * 100) : 0;
        header('TARGET TELEMETRY', isL ? (lp >= 100 ? 'LOCKED' : `LCK ${lp}%`) : 'SELECTED');
        x.fillStyle = selShip.faction === 'pirate' ? '#ff7b66' : selShip.faction === 'navy' ? '#58e88c' : '#ffffff';
        x.font = '700 14px "Share Tech Mono", monospace';
        x.fillText(selShip.name.slice(0, 24), 16, 54);
        x.fillStyle = dim(0.95); x.font = '600 11px "Share Tech Mono", monospace';
        x.fillText((selShip.className || selShip.faction.toUpperCase()).slice(0, 28), 16, 70);
        const d = selShip.obj.position.distanceTo(p.obj.position);
        x.fillStyle = '#e8eef5';
        x.fillText(`RNG ${fmtDist(d)} · SPD ${Math.round(selShip.vel.length())} m/s`, 16, 88);
        bar(16, 114, 224, 11, selShip.shield / Math.max(1, selShip.maxShield), '#66c2ff', 'SHIELD', `${Math.round((selShip.shield / Math.max(1, selShip.maxShield)) * 100)}%`);
        bar(16, 146, 224, 11, selShip.armor / Math.max(1, selShip.maxArmor), '#b8c0ca', 'ARMOR', `${Math.round((selShip.armor / Math.max(1, selShip.maxArmor)) * 100)}%`);
        bar(16, 178, 224, 11, selShip.hull / Math.max(1, selShip.maxHull), '#ff6b52', 'HULL', `${Math.round((selShip.hull / Math.max(1, selShip.maxHull)) * 100)}%`);
        x.fillStyle = ink(0.85); x.font = '600 11px "Share Tech Mono", monospace';
        x.fillText(`FACTION: ${selShip.faction.toUpperCase()}`, 16, 214);
        if (selShip.stats && selShip.stats.bounty) {
          x.fillStyle = '#ffc84a';
          x.fillText(`BOUNTY: ${selShip.stats.bounty.toLocaleString()} ISK`, 16, 232);
        }
      } else if (navT) {
        header('NAV OBJECT', (navT.icon || 'NAV').toUpperCase());
        x.fillStyle = '#6ef3ff'; x.font = '700 14px "Share Tech Mono", monospace';
        x.fillText(navT.name.slice(0, 24), 16, 56);
        x.fillStyle = dim(0.95); x.font = '600 11px "Share Tech Mono", monospace';
        x.fillText(navT.type.slice(0, 28), 16, 74);
        const d = navT.pos.distanceTo(p.obj.position);
        x.fillStyle = '#ffffff'; x.font = '700 18px "Share Tech Mono", monospace';
        x.fillText(fmtDist(d), 16, 108);
        x.fillStyle = ink(0.8); x.font = '600 11px "Share Tech Mono", monospace';
        x.fillText(navT.dock ? 'STATUS: DOCKING AVAILABLE' : navT.jump ? 'STATUS: JUMP GATE ACTIVE' : 'STATUS: CELESTIAL / NAV', 16, 140);
        x.fillText(d < (navT.arrive || 3000) + 1200 ? 'PROXIMITY: IN APPROACH ZONE' : 'WARP: PRESS SPACE TO ENGAGE', 16, 160);
        if (navT.dock) x.fillText('PRESS G WITHIN DOCK RANGE', 16, 180);
        if (navT.jump) x.fillText('PRESS H WITHIN 3.5 KM TO JUMP', 16, 180);
      } else {
        header('TARGET TELEMETRY', 'STANDBY');
        x.fillStyle = dim(0.85); x.font = '600 12px "Share Tech Mono", monospace';
        x.fillText('NO ACTIVE TARGET', 16, 90);
        x.fillStyle = ink(0.65); x.font = '600 11px "Share Tech Mono", monospace';
        x.fillText('HOLD R-CTRL: TARGET SHIP', 16, 122);
        x.fillText('HOLD / : TARGET NAV OBJECT', 16, 142);
        x.fillText('TAB : CYCLE HOSTILES', 16, 162);
        x.fillText('HOLO: OWN HULL DIAGNOSTIC', 16, 198);
      }
    });

    // ---- CELL 5: SHIP DIAGNOSTICS & TELEMETRY SPARKLINES
    cell(5, () => {
      header('SHIP DIAGNOSTICS', hullDef ? hullDef.cls.toUpperCase().slice(0, 10) : '');
      x.fillStyle = '#ffffff'; x.font = '700 14px "Share Tech Mono", monospace';
      x.fillText((hullDef ? hullDef.name : G.hull).toUpperCase(), 16, 52);
      x.fillStyle = ink(0.85); x.font = '600 11px "Share Tech Mono", monospace';
      x.fillText(`ISK ${Math.round(G.credits).toLocaleString()}`, 16, 70);
      x.fillText(`KILLS ${G.kills} · JOBS ${G.jobs.length} · JUMPS ${G.jumps}`, 16, 86);
      // Speed history sparkline
      const plot = (py, label, arr, color) => {
        x.fillStyle = dim(0.95); x.font = '600 10px "Share Tech Mono", monospace';
        x.fillText(label, 16, py - 4);
        x.fillStyle = 'rgba(255,255,255,0.04)'; x.fillRect(16, py, 224, 42);
        x.strokeStyle = ink(0.2); x.strokeRect(16, py, 224, 42);
        x.strokeStyle = color; x.lineWidth = 1.6; x.beginPath();
        for (let i = 0; i < arr.length; i++) {
          const v = arr[(histIdx + i) % arr.length];
          const px = 16 + (i / (arr.length - 1)) * 224;
          const yy = py + 40 - v * 36;
          if (i === 0) x.moveTo(px, yy); else x.lineTo(px, yy);
        }
        x.stroke();
      };
      plot(110, 'VELOCITY PROFILE', spdHist, ink(0.9));
      plot(176, 'CAPACITOR LOAD', capHist, '#66d4a8');
      x.fillStyle = dim(0.9); x.font = '600 10px "Share Tech Mono", monospace';
      x.fillText(`ACCEL ${Math.round(p.stats.accel)} m/s² · REGEN +${Math.round(p.stats.capRegen)}/s`, 16, 238);
    });

    // ---- CELL 6: ATTITUDE HORIZON & LOCAL VECTOR SCOPE
    cell(6, () => {
      header('ATTITUDE / VEC', G.flightAssist ? 'ASSISTED' : 'NEWTONIAN');
      eul.setFromQuaternion(p.obj.quaternion, 'YXZ');
      vLoc.copy(p.vel).applyQuaternion(invQ);
      // mini artificial horizon
      const cx = 128, cy = 100, R = 52;
      x.save();
      x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.clip();
      x.translate(cx, cy);
      x.rotate(-eul.z);
      const po = Math.max(-40, Math.min(40, eul.x * 48));
      x.fillStyle = ink(0.08); x.fillRect(-R, po, R * 2, R * 2);
      x.strokeStyle = ink(0.75); x.lineWidth = 1.5;
      x.beginPath(); x.moveTo(-R, po); x.lineTo(R, po); x.stroke();
      x.strokeStyle = ink(0.35); x.lineWidth = 1;
      for (const d of [-20, 20]) { x.beginPath(); x.moveTo(-22, po + d); x.lineTo(22, po + d); x.stroke(); }
      x.restore();
      x.strokeStyle = ink(0.5); x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.stroke();
      x.strokeStyle = '#ffffff'; x.lineWidth = 1.5;
      x.beginPath(); x.moveTo(cx - 14, cy); x.lineTo(cx - 5, cy); x.moveTo(cx + 5, cy); x.lineTo(cx + 14, cy); x.stroke();
      // local velocity vector bars
      const ms = Math.max(1, p.stats.speed);
      bar(16, 174, 224, 9, Math.abs(vLoc.z) / Math.max(1, p.stats.boost), ink(0.85), 'FWD VEL', `${Math.round(vLoc.z)} m/s`);
      bar(16, 202, 224, 8, Math.min(1, Math.abs(vLoc.x) / (ms * 0.4)), '#8ad4ff', 'LAT STRAFE', `${Math.round(-vLoc.x)} m/s`);
      bar(16, 228, 224, 8, Math.min(1, Math.abs(vLoc.y) / (ms * 0.4)), '#66d4a8', 'VRT THRUST', `${Math.round(vLoc.y)} m/s`);
    });

    // ---- CELL 7: COMMS, ROUTE & ALERT STATUS
    cell(7, () => {
      const alert = ctx.alert > 0.5;
      header('COMMS / ROUTE', alert ? 'RED ALERT' : 'COND GREEN');
      x.fillStyle = alert ? 'rgba(255,68,45,0.22)' : ink(0.12);
      x.fillRect(14, 40, 228, 26);
      x.fillStyle = alert ? '#ff7b66' : ink(0.95);
      x.font = '700 13px "Share Tech Mono", monospace'; x.textAlign = 'center';
      const banner = G.warp ? 'WARP DRIVE ENGAGED' : alert ? 'COMBAT ALERT ACTIVE' : G.autoRoute ? 'AUTOPILOT ROUTE' : 'ALL SYSTEMS NOMINAL';
      x.fillText(banner, 128, 58);
      x.textAlign = 'left';
      // route info
      x.fillStyle = dim(0.95); x.font = '600 10px "Share Tech Mono", monospace';
      x.fillText('STAR MAP ROUTE', 16, 86);
      x.fillStyle = G.routeTo ? '#6ef3ff' : dim(0.8);
      x.font = '600 12px "Share Tech Mono", monospace';
      x.fillText(G.routeTo ? `DEST: ${G.routeTo.toUpperCase()}` : 'NO ROUTE PLOTTED (M)', 16, 102);
      // recent real log lines
      x.fillStyle = dim(0.95); x.font = '600 10px "Share Tech Mono", monospace';
      x.fillText('SHIP EVENT LOG', 16, 128);
      const lines = logLines || [];
      x.font = '600 10px "Share Tech Mono", monospace';
      for (let i = 0; i < Math.min(5, lines.length); i++) {
        x.fillStyle = i === 0 ? '#ffffff' : ink(0.72);
        x.fillText(lines[i].slice(0, 31), 16, 146 + i * 18);
      }
      if (!lines.length) {
        x.fillStyle = dim(0.75);
        x.fillText('AWAITING TELEMETRY...', 16, 148);
      }
    });

    tex.needsUpdate = true;
  }

  return { tex, draw };
}

// ------------------------------------------------------------------ interactive button label textures
function makeButtonTex(tag, S) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 44;
  const x = c.getContext('2d');
  x.fillStyle = '#14181e';
  x.fillRect(0, 0, 64, 44);
  x.strokeStyle = 'rgba(200,220,240,0.45)';
  x.lineWidth = 3;
  x.strokeRect(2, 2, 60, 40);
  x.fillStyle = '#e8f0f8';
  x.font = '700 19px "Share Tech Mono", monospace';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(tag, 32, 23);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ------------------------------------------------------------------ main builder
export function buildBridge(hull, env, hullDef = null) {
  const kind = bridgeKind(hull), lux = LUXURY.has(hull);
  // Compute ship-size crampedness (1.0 = tiny fighter/scout/shuttle/drone, 0.5 = frigate/corvette, 0.0 = cruiser/battleship)
  const hullHp = hullDef?.stats?.hull ?? (kind === 'command' ? 1800 : kind === 'civil' ? 850 : 450);
  const cramp = THREE.MathUtils.clamp(1 - (hullHp - 320) / 1050, 0, 1);
  const S = { ...STYLE[kind] };
  if (lux && kind === 'command') {
    S.panel = [0xb4b8bf, 0.35, 0.4];
    S.frame = [0x8a9098, 0.8, 0.3];
    S.trim = [0x68707a, 0.88, 0.25];
  }
  const K = new Kit(S);
  LAYOUT[kind](K, lux, cramp);

  const U = { pos: { value: S.lights.map((l) => new THREE.Vector3(...l[0])) }, col: { value: S.lights.map(() => new THREE.Vector3()) } };
  const mfd = createLiveMFD(kind, S);
  const litMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.3, 1.3, 1.3) });
  const scrMat = new THREE.MeshBasicMaterial({ map: mfd.tex, color: new THREE.Color(1.18, 1.18, 1.18) });
  const glassMat = new THREE.MeshBasicMaterial({ color: S.glass, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const mats = {
    frame: interiorMat(S.frame, env, U),
    panel: interiorMat(S.panel, env, U),
    trim: interiorMat(S.trim, env, U),
    dark: interiorMat(S.dark, env, U),
    props: interiorMat([0xffffff, 0.56, 0.48], env, U, true),
    scr: scrMat,
    lit: litMat,
    glass: glassMat
  };

  const g = new THREE.Group();
  g.name = 'bridge';
  for (const k of Object.keys(K.L)) {
    if (!K.L[k].length) continue;
    const mesh = new THREE.Mesh(mergeGeometries(K.L[k], false), mats[k]);
    mesh.frustumCulled = false;
    mesh.renderOrder = k === 'glass' ? 3 : 2;
    g.add(mesh);
  }

  // ---- Real 3D Target / Nav / Self Hologram Projector Group
  const holoGroup = new THREE.Group();
  holoGroup.position.set(...K.holoPos);
  g.add(holoGroup);
  const holoMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: S.accent.clone() }, uTime: { value: 0 }, uGlitch: { value: 0 }, uLevel: { value: 1 } },
    vertexShader: HOLO_VERT, fragmentShader: HOLO_FRAG,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  });
  // counter-rotating holo projector base rings
  const ringMat = new THREE.MeshBasicMaterial({ color: S.accent.clone(), transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const ringOuter = new THREE.Mesh(new THREE.RingGeometry(K.holoRadius * 0.92, K.holoRadius * 0.98, 40), ringMat);
  ringOuter.rotation.x = -Math.PI / 2;
  ringOuter.position.y = -K.holoRadius * 0.85;
  ringOuter.frustumCulled = false; ringOuter.renderOrder = 4;
  holoGroup.add(ringOuter);
  const ringInner = new THREE.Mesh(new THREE.RingGeometry(K.holoRadius * 0.52, K.holoRadius * 0.56, 6), ringMat);
  ringInner.rotation.x = -Math.PI / 2;
  ringInner.position.y = -K.holoRadius * 0.84;
  ringInner.frustumCulled = false; ringInner.renderOrder = 4;
  holoGroup.add(ringInner);
  const holoPivot = new THREE.Group();
  holoGroup.add(holoPivot);

  const holoCache = new WeakMap();
  const extraDispose = [holoMat, ringMat, mfd.tex];
  let curHoloKey = null, curHoloMesh = null, holoSince = 0;

  function setHoloTarget(key, buildFn, color) {
    if (key === curHoloKey) return;
    if (curHoloMesh) holoPivot.remove(curHoloMesh);
    curHoloKey = key;
    curHoloMesh = null;
    holoSince = 0;
    if (!key) return;
    let built = holoCache.get(key);
    if (!built) {
      built = buildFn();
      if (built) {
        holoCache.set(key, built);
        if (built.userData.extraMats) extraDispose.push(...built.userData.extraMats);
      }
    }
    if (built) {
      curHoloMesh = built;
      holoPivot.add(built);
    }
    holoMat.uniforms.uColor.value.copy(color);
    ringMat.color.copy(color);
  }

  // ---- Animated Physical Flight Controls (HOTAS Stick, Throttle Quadrant + Sliders, Analog Gauges, Flipping Toggles, Pedals)
  const stick = K.stickSpec ? buildHotasStick(mats, S, K.stickSpec) : null;
  if (stick) { g.add(stick.root); extraDispose.push(stick.fireMat); }
  const throttle = K.throttleSpec ? buildThrottleQuad(mats, S, K.throttleSpec) : null;
  if (throttle) { g.add(throttle.root); extraDispose.push(throttle.abMat, ...throttle.sliders.map((s) => s.ledMat)); }
  const pedals = K.pedalSpec ? buildPedals(mats, K.pedalSpec) : null;
  if (pedals) g.add(pedals.root);
  const gauges = K.gaugeSpecs.map((sp) => {
    const gg = buildAnalogGauge(mats, S, sp);
    g.add(gg.root);
    extraDispose.push(gg.tex, gg.faceMat, gg.needleMat);
    return gg;
  });
  const toggleBanks = K.toggleSpecs.map((sp) => {
    const tb = buildToggleBank(mats, S, sp);
    g.add(tb.root);
    extraDispose.push(...tb.levers.map((l) => l.ledMat));
    return tb;
  });

  // ---- Fighter-Style Tactile Glare-Shield Annunciator Pods & Hooded Incandescent Warning Beacons
  const annSc = Math.min(1.15, Math.max(0.76, K.holoRadius / 0.13));
  const annX = K.holoRadius * 2.15;
  const annY = K.holoPos[1] - K.holoRadius * 0.42;
  const annZ = K.holoPos[2] + 0.05;
  const warnPod = buildAnnunciatorPod(mats, [-annX, annY, annZ], 0.24, -1, [
    { id: 'shld',  label: 'SHLD LOW', tint: '#8e1c14', onCol: 0xff462a },
    { id: 'dmg',   label: 'HULL DMG', tint: '#9a1410', onCol: 0xff321c },
    { id: 'cap',   label: 'CAP LOW',  tint: '#8a5410', onCol: 0xffaa28 },
    { id: 'scram', label: 'SCRAMBLE', tint: '#8e3810', onCol: 0xff6e24 },
  ], 0xff2c1a, annSc);
  const statPod = buildAnnunciatorPod(mats, [annX, annY, annZ], -0.24, 1, [
    { id: 'lock',  label: 'TGT LOCK', tint: '#1e6e40', onCol: 0x62f090 },
    { id: 'ab',    label: 'A/B ENG',  tint: '#8a5612', onCol: 0xffb43a },
    { id: 'fa',    label: 'FA OFF',   tint: '#8a5210', onCol: 0xff9e2c },
    { id: 'dock',  label: 'DOCK RDY', tint: '#1b6472', onCol: 0x66e2f4 },
  ], 0xffa62a, annSc);
  g.add(warnPod.root, statPod.root);
  extraDispose.push(...warnPod.disposeList, ...statPod.disposeList);
  const annTiles = {};
  for (const tl of [...warnPod.tiles, ...statPod.tiles]) annTiles[tl.id] = tl;
  let prevHp = -1, hitFlash = 0;

  // ---- Interactive Physical Cockpit Control Switches
  const buttons = [];
  const btnMap = {};
  for (const sp of K.btnSpecs) {
    const tex = makeButtonTex(sp.tag, S);
    const bMat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.75, 0.85, 0.95) });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sp.w, sp.h, sp.d), bMat);
    mesh.applyMatrix4(sp.matrix);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    mesh.userData = { cockpitAction: sp.id, tag: sp.tag, tip: sp.tip, hovered: false };
    g.add(mesh);
    buttons.push(mesh);
    btnMap[sp.id] = { mesh, mat: bMat };
    extraDispose.push(tex, bMat);
  }

  const base = S.lights.map((l) => new THREE.Vector3(l[1].r, l[1].g, l[1].b).multiplyScalar(l[2]));
  const red = new THREE.Vector3(1.0, 0.1, 0.05), litBase = new THREE.Color(1.15, 1.15, 1.15), litRed = new THREE.Color(2.0, 0.35, 0.25);
  let alertK = 0, mfdAcc = 99;
  const colOn = new THREE.Color(0.65, 1.15, 0.85), colAct = new THREE.Color(0.55, 1.15, 1.35), colWarn = new THREE.Color(1.35, 0.55, 0.35), colDim = new THREE.Color(0.45, 0.5, 0.58), colHov = new THREE.Color(1.5, 1.5, 1.5);

  g.userData = {
    hull, env, kind, buttons,
    update(t, dt, ctxOrAlert) {
      const ctx = typeof ctxOrAlert === 'object' && ctxOrAlert ? ctxOrAlert : { alert: ctxOrAlert || 0 };
      const alert = ctx.alert || 0;
      alertK += (alert - alertK) * (1 - Math.exp(-dt * 3));
      const pulse = alertK * (0.55 + 0.45 * Math.sin(t * 5.5));
      const flick = kind === 'clan' ? 0.78 + 0.22 * Math.sin(t * 23) * Math.sin(t * 7.3) + (Math.sin(t * 1.7) > 0.96 ? -0.52 : 0) : 1;
      const spark = kind === 'clan' && Math.sin(t * 4.7) > 0.965 && Math.sin(t * 61) > 0.2 ? 2.4 : 0;
      for (let i = 0; i < base.length; i++) {
        const v = U.col.value[i].copy(base[i]).multiplyScalar((i === 0 ? flick : 1) * (1 - alertK * 0.55));
        if (kind === 'clan' && i === 4 && spark > 0) v.set(0.38 * spark, 0.72 * spark, 1.0 * spark);
        v.addScaledVector(red, pulse * (i === 0 ? 1.05 : 0.65));
      }
      litMat.color.copy(litBase).multiplyScalar(kind === 'clan' ? 0.78 + 0.22 * flick : 1).lerp(litRed, pulse * 0.45);

      const G = ctx.G, p = ctx.player;
      if (!G || !p) return;

      // 1) Update live real-data MFD canvas (~15 Hz)
      mfdAcc += dt;
      if (mfdAcc >= 0.066) {
        mfdAcc = 0;
        mfd.draw({ ...ctx, dt: 0.066 });
      }

      // 2) Update real 3D Target / Nav / Own-Ship Hologram
      holoSince += dt;
      const lockEnt = G.lock && G.lock.ent && G.lock.ent.alive ? G.lock.ent : null;
      const tgtShip = lockEnt || (G.selected && G.selected.ship && G.selected.alive ? G.selected : null);
      const navObj = !tgtShip ? (G.selected && G.selected.pos ? G.selected : G.navTarget) : null;

      if (tgtShip) {
        const c = HOLO_COLORS[tgtShip.faction] || HOLO_COLORS.civil;
        setHoloTarget(tgtShip, () => buildHoloFromObject(tgtShip.ship.group, holoMat, K.holoRadius), c);
        if (ctx.camera) {
          _q.copy(ctx.camera.quaternion).invert().multiply(tgtShip.obj.quaternion);
          holoPivot.quaternion.multiplyQuaternions(HOLO_TILT, _q);
        } else holoPivot.rotation.y = t * 0.7;
        holoMat.uniforms.uGlitch.value = Math.max(0, 1 - (t - tgtShip.lastHit) * 2.5, 1 - holoSince * 3);
        holoMat.uniforms.uLevel.value = Math.min(1, holoSince * 4) * (0.55 + 0.45 * Math.max(0, tgtShip.hull / Math.max(1, tgtShip.maxHull)));
      } else if (navObj) {
        const c = navObj.jump ? HOLO_COLORS.gate : navObj.isBelt ? HOLO_COLORS.belt : HOLO_COLORS.nav;
        setHoloTarget(navObj, () => {
          if (navObj.icon === 'planet' || navObj.icon === 'moon') return buildPlanetHolo(navObj, holoMat, K.holoRadius);
          if (navObj.isBelt) return buildBeltHolo(holoMat, K.holoRadius);
          if (navObj.obj) return buildHoloFromObject(navObj.obj, holoMat, K.holoRadius, 80);
          return buildPlanetHolo(navObj, holoMat, K.holoRadius);
        }, c);
        holoPivot.rotation.set(0.28, t * 0.55, 0);
        holoMat.uniforms.uGlitch.value = Math.max(0, 1 - holoSince * 3.5);
        holoMat.uniforms.uLevel.value = Math.min(1, holoSince * 4);
      } else {
        // own ship live diagnostic holo
        const ownCol = p.hull < p.maxHull * 0.35 ? HOLO_COLORS.pirate : p.shield <= 0 ? HOLO_COLORS.warn : HOLO_COLORS.player;
        setHoloTarget(p.ship.group, () => buildHoloFromObject(p.ship.group, holoMat, K.holoRadius * 0.95), ownCol);
        holoMat.uniforms.uColor.value.copy(ownCol);
        ringMat.color.copy(ownCol);
        holoPivot.rotation.set(0.32, t * 0.5, 0);
        holoMat.uniforms.uGlitch.value = Math.max(0, 1 - (t - p.lastHit) * 2.5);
        holoMat.uniforms.uLevel.value = 0.85;
      }
      holoMat.uniforms.uTime.value = t;
      ringOuter.rotation.z = t * 0.45;
      ringInner.rotation.z = -t * 0.7;

      // 3) Animate physical HOTAS stick, throttle quadrant & pedals from real inputs
      if (stick && ctx.angVel) {
        const av = ctx.angVel;
        const tx = THREE.MathUtils.clamp(-av.x * 0.38, -0.32, 0.32);
        const tz = THREE.MathUtils.clamp(av.y * 0.35 + av.z * 0.25, -0.32, 0.32);
        const ty = THREE.MathUtils.clamp(av.y * 0.2, -0.2, 0.2);
        stick.pivot.rotation.x += (tx - stick.pivot.rotation.x) * Math.min(1, dt * 14);
        stick.pivot.rotation.z += (tz - stick.pivot.rotation.z) * Math.min(1, dt * 14);
        stick.pivot.rotation.y += (ty - stick.pivot.rotation.y) * Math.min(1, dt * 14);
        const firing = G.priFiring || G.secFiring || G.misFiring;
        stick.fireMat.color.copy(S.warn).multiplyScalar(firing ? 1.85 : 0.45);
      }
      if (throttle) {
        const thr = G.warp ? 1.15 : G.boosting ? 1.12 : p.throttle;
        const targetAng = 0.42 - thr * 0.78;
        throttle.pivot.rotation.x += (targetAng - throttle.pivot.rotation.x) * Math.min(1, dt * 10);
        throttle.abMat.color.copy(G.boosting || G.warp ? S.warn : S.accent).multiplyScalar(G.boosting || G.warp ? 1.65 : 0.35 + p.throttle * 0.65);
        // animate physical linear power/trim faders (Cap & Shield)
        const capF = p.cap / Math.max(1, p.maxCap), shdF = p.shield / Math.max(1, p.maxShield);
        throttle.sliders[0].knob.position.z = 0.095 - capF * 0.19;
        throttle.sliders[1].knob.position.z = 0.095 - shdF * 0.19;
      }
      // 3b) Animate physical analog dial gauge needles
      const gLoad = ctx.angVel ? Math.min(1, ctx.angVel.length() / 1.8) : 0;
      for (const gg of gauges) {
        let f = 0;
        if (gg.metric === 'speed') f = Math.min(1, (G.warp ? 1 : p.vel.length() / Math.max(1, p.stats.boost)));
        else if (gg.metric === 'cap') f = p.cap / Math.max(1, p.maxCap);
        else if (gg.metric === 'shield') f = p.shield / Math.max(1, p.maxShield);
        else if (gg.metric === 'gload') f = Math.min(1, gLoad + (G.priFiring || G.secFiring ? 0.35 : 0));
        // 270° clockwise sweep: 0 -> +135° (left-bottom), 1 -> -135° (right-bottom)
        const targetA = (135 - f * 270) * Math.PI / 180;
        gg.angle += (targetA - gg.angle) * Math.min(1, dt * 10);
        gg.needlePivot.rotation.z = gg.angle;
      }
      // 3c) Animate physical flipping bat-handle toggle switches (FA, TUR, AB, WRP)
      const togStates = { fa: !!G.flightAssist, tur: !!(G.hasTurrets && G.turretsAuto), ab: !!G.boosting, warp: !!G.warp };
      for (const tb of toggleBanks) {
        for (const lv of tb.levers) {
          const on = togStates[lv.id];
          const targetA = on ? -0.48 : 0.48;
          lv.ang += (targetA - lv.ang) * Math.min(1, dt * 14);
          lv.piv.rotation.x = lv.ang;
          lv.ledMat.color.copy(on ? (lv.id === 'ab' || lv.id === 'warp' ? S.warn : S.ok) : col(0.18, 0.2, 0.22));
        }
      }
      // 3d) Animate tactile fighter-style glare-shield annunciator tiles & hooded warning beacons
      const shdFrac = p.shield / Math.max(1, p.maxShield);
      const armFrac = p.armor / Math.max(1, p.maxArmor);
      const hulFrac = p.hull / Math.max(1, p.maxHull);
      const capFrac = p.cap / Math.max(1, p.maxCap);
      const totHp = p.shield + p.armor + p.hull;
      if (prevHp >= 0 && totHp < prevHp - 0.5) hitFlash = 2.4;
      prevHp = totHp;
      if (hitFlash > 0) hitFlash = Math.max(0, hitFlash - dt);

      const blinkFast = Math.sin(t * 14.0) > 0 ? 1 : 0.12;
      const blinkMed  = Math.sin(t * 7.5) > 0 ? 1 : 0.14;
      const blinkSlow = Math.sin(t * 3.8) > 0 ? 1 : 0.18;
      const shldLow = shdFrac < 0.30;
      const dmgWarn = hitFlash > 0 || armFrac < 0.65 || hulFrac < 0.85;
      const capLow  = capFrac < 0.25;
      const scramOn = !!(G.scrambled || alert > 0.65);
      const lockAcq = !!(lockEnt && G.lock.progress < 1);
      const lockOn  = !!(lockEnt && G.lock.progress >= 1);
      const dockAct = !!(G.state === 'docking' || G.state === 'undocking');

      // smooth incandescent bulb filament inertia
      const setLamp = (lamp, target) => {
        lamp.glow += (target - lamp.glow) * (1 - Math.exp(-dt * 15));
        lamp.mat.color.copy(lamp.offCol).lerp(lamp.onCol, Math.min(1, lamp.glow));
        if (lamp.glow > 0.5) lamp.mat.color.multiplyScalar(1 + (lamp.glow - 0.5) * 0.7);
      };
      setLamp(annTiles.shld,  shldLow ? blinkFast : (shdFrac < 0.55 ? 0.35 : 0));
      setLamp(annTiles.dmg,   hitFlash > 0 ? blinkFast : (dmgWarn ? blinkMed : 0));
      setLamp(annTiles.cap,   capLow ? blinkMed : 0);
      setLamp(annTiles.scram, scramOn ? blinkFast : 0);
      setLamp(annTiles.lock,  lockOn ? 1.0 : (lockAcq ? blinkMed : 0));
      setLamp(annTiles.ab,    (G.boosting || G.warp) ? 1.0 : 0);
      setLamp(annTiles.fa,    !G.flightAssist ? blinkSlow : 0);
      setLamp(annTiles.dock,  dockAct ? 1.0 : (ctx.canDock ? blinkSlow : 0));

      const masterWarnTarget = (shldLow || hitFlash > 0 || hulFrac < 0.6) ? blinkFast : (dmgWarn || scramOn ? blinkMed * 0.85 : 0);
      const masterStatTarget = lockAcq ? blinkMed : (lockOn || G.boosting || G.warp || dockAct ? 0.92 : (ctx.canDock ? blinkSlow * 0.65 : 0));
      setLamp(warnPod.beacon, masterWarnTarget);
      setLamp(statPod.beacon, masterStatTarget);
      // subtle real red filament spill onto dash from Master Warning dome beacon
      if (warnPod.beacon.glow > 0.15) {
        U.col.value[5].addScaledVector(red, warnPod.beacon.glow * 0.75);
      }

      if (pedals) {
        const Kk = G.input.keys;
        const st = ((Kk.KeyA || Kk.ArrowLeft || Kk.KeyJ) ? 1 : 0) - ((Kk.KeyD || Kk.ArrowRight || Kk.KeyL) ? 1 : 0);
        pedals.left.position.z = pedals.baseZ - st * 0.04;
        pedals.right.position.z = pedals.baseZ + st * 0.04;
      }

      // 4) Update interactive cockpit button LED states
      const setB = (id, c) => {
        const b = btnMap[id];
        if (!b) return;
        b.mat.color.copy(b.mesh.userData.hovered ? colHov : c);
      };
      setB('fa', G.flightAssist ? colOn : colWarn);
      setB('tur', G.hasTurrets ? (G.turretsAuto ? colOn : colWarn) : colDim);
      setB('lock', lockEnt ? (G.lock.progress >= 1 ? colWarn : colAct) : colDim);
      setB('warp', G.warp ? colAct : G.scrambled ? colWarn : colOn);
      setB('jump', ctx.inJump || G.autoRoute ? colAct : colDim);
      setB('dock', ctx.canDock ? colOn : colDim);
      setB('map', G.routeTo ? colAct : colDim);
      setB('stop', p.throttle <= 0.01 ? colWarn : colDim);
    },
    dispose() {
      g.traverse((o) => { if (o.isMesh && o.geometry && !o.userData.borrowedGeo) o.geometry.dispose(); });
      for (const k in mats) mats[k].dispose();
      for (const m of extraDispose) m.dispose();
    }
  };
  g.visible = false;
  return g;
}
