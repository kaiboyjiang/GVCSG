import * as THREE from 'three';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { NOISE, LOGDEPTH_VERT_PARS, LOGDEPTH_VERT, LOGDEPTH_FRAG_PARS, LOGDEPTH_FRAG } from './shaders.js';
import { hullMaps, rockMaps, windowMaps, solarPanelPBR, hazardStripeMaps, kaptonFoilMaps, dockDeckMaps, dockBulkheadMaps, glowTexture, rng, untile } from './textures.js';
import { Kit, G, mat, boxUV } from './geo.js';
import { SYSTEMS } from './systems.js';

export const SUN_DIR = new THREE.Vector3(0.78, 0.32, 0.2).normalize();
export const LOCATIONS = [];

// ---------------------------------------------------------------- sky
export const SUN_COL = new THREE.Color(1.0, 0.92, 0.8);
const SKY_U = {
  uSun: { value: SUN_DIR }, uSunCol: { value: SUN_COL }, uSunSize: { value: 1 },
  uNebDir: { value: new THREE.Vector3(-0.6, 0.25, -0.75).normalize() },
  uNeb1: { value: new THREE.Color(0.85, 0.18, 0.32) }, uNeb2: { value: new THREE.Color(0.15, 0.45, 0.95) },
  uNeb3: { value: new THREE.Color(1.0, 0.55, 0.2) }, uNebAmt: { value: 0.45 },
  uCube: { value: null },
};

// expensive procedural sky, rendered once into a cubemap
function makeSkyBake() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    uniforms: SKY_U,
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSun, uSunCol, uNebDir, uNeb1, uNeb2, uNeb3; uniform float uNebAmt;
      varying vec3 vDir;
      ${NOISE}
      void main() {
        vec3 d = normalize(vDir);
        vec3 gal = normalize(vec3(0.25, 0.92, -0.3));
        float gd = dot(d, gal);
        float band = exp(-gd * gd / 0.035);
        float bandWide = exp(-gd * gd / 0.25);
        // galactic glow + dust lanes
        float n1 = fbm(d * 3.0, 6);
        float n2 = fbm(d * 7.0 + 3.0, 5);
        float lanes = smoothstep(0.0, 0.5, fbm(d * 5.0 + 11.0, 5) + 0.15);
        vec3 col = vec3(0.0);
        col += vec3(0.55, 0.5, 0.45) * band * (0.25 + 0.3 * n2) * mix(1.0, 0.15, lanes * band);
        col += vec3(0.12, 0.14, 0.2) * bandWide * 0.12;
        // emission nebula region
        vec3 nc = uNebDir;
        float nr = max(dot(d, nc), 0.0);
        float neb = smoothstep(0.55, 1.0, nr) * smoothstep(-0.2, 0.6, n1 + 0.3 * n2);
        float warp = fbm(d * 4.0 + vec3(n1, n2, 0.0) * 1.5, 6);
        vec3 nebCol = mix(uNeb1, uNeb2, smoothstep(-0.3, 0.4, warp));
        nebCol = mix(nebCol, uNeb3, smoothstep(0.35, 0.7, warp) * 0.6);
        col += nebCol * neb * pow(0.25 + 0.75 * max(warp, 0.0), 1.6) * uNebAmt;
        // dark nebula silhouettes
        col *= 1.0 - 0.75 * smoothstep(0.25, 0.6, fbm(d * 2.4 + 21.0, 5)) * smoothstep(0.4, 1.0, nr);
        // faint background starfield
        vec3 cell = floor(d * 380.0);
        vec3 h = hash33(cell);
        vec3 sp = (cell + h) / 380.0;
        float sd = length(normalize(sp) - d) * 380.0;
        float star = smoothstep(0.35, 0.0, sd) * step(0.82, h.x) * (0.4 + band * 1.6);
        col += vec3(0.9, 0.92, 1.0) * star * 0.5 * h.y;
        // sun
        float sdot = max(dot(d, uSun), 0.0);
        col += uSunCol * vec3(1.0, 0.76, 0.56) * pow(sdot, 60.0) * 0.22;
        col += uSunCol * pow(sdot, 6.0) * 0.02;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 64, 32), mat);
  mesh.frustumCulled = false;
  return mesh;
}

// live sky: cubemap lookup plus the analytic sun disk and glare
function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: SKY_U,
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform samplerCube uCube; uniform vec3 uSun, uSunCol; uniform float uSunSize;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 col = textureCube(uCube, d).rgb;
        float sdot = max(dot(d, uSun), 0.0);
        float s2 = uSunSize * uSunSize;
        float disk = smoothstep(1.0 - 0.00015 * s2, 1.0 - 0.00008 * s2, sdot);
        col += uSunCol * disk * 60.0;
        col += uSunCol * vec3(1.0, 0.82, 0.62) * pow(sdot, 900.0 / uSunSize) * 7.0;
        col += uSunCol * pow(sdot, 220.0 / uSunSize) * 0.7;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), mat);
  mesh.scale.setScalar(1.8e6);
  mesh.renderOrder = -1000;
  mesh.frustumCulled = false;
  return mesh;
}

// render the procedural sky into the cubemap and refresh the reflection env from it
function bakeSky(renderer, cube, envCube, pmrem, envTarget) {
  const s = new THREE.Scene();
  const m = makeSkyBake();
  s.add(m);
  new THREE.CubeCamera(1, 5000, cube).update(renderer, s);
  new THREE.CubeCamera(1, 5000, envCube).update(renderer, s);
  m.geometry.dispose(); m.material.dispose();
  SKY_U.uCube.value = cube.texture;
  return pmrem.fromCubemap(envCube.texture, envTarget);
}

function makeStars() {
  const r = rng(99);
  const N = 9000;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N);
  const gal = new THREE.Vector3(0.25, 0.92, -0.3).normalize();
  const v = new THREE.Vector3();
  const temps = [[0.65, 0.75, 1.0], [0.85, 0.9, 1.0], [1, 1, 1], [1, 0.95, 0.85], [1, 0.82, 0.6], [1, 0.65, 0.45]];
  for (let i = 0; i < N; i++) {
    for (;;) {
      v.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1);
      const l = v.length();
      if (l < 0.05 || l > 1) continue;
      v.divideScalar(l);
      const g = Math.abs(v.dot(gal));
      if (r() < 0.35 + 0.65 * Math.exp(-g * g / 0.04)) break;
    }
    v.multiplyScalar(1.5e6);
    pos.set([v.x, v.y, v.z], i * 3);
    const t = temps[Math.floor(Math.pow(r(), 1.3) * temps.length)];
    const b = Math.pow(r(), 6) * 2.6 + 0.22;
    col.set([t[0] * b, t[1] * b, t[2] * b], i * 3);
    size[i] = 2.2 + Math.pow(r(), 4) * 2.2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uPixel: { value: 1 } },
    vertexShader: /* glsl */`
      ${LOGDEPTH_VERT_PARS}
      attribute float size; attribute vec3 color; varying vec3 vCol; uniform float uPixel;
      void main() {
        vCol = color;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = max(size * uPixel, 2.0);
        ${LOGDEPTH_VERT}
      }`,
    fragmentShader: /* glsl */`
      ${LOGDEPTH_FRAG_PARS}
      varying vec3 vCol;
      void main() {
        ${LOGDEPTH_FRAG}
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = exp(-d * d * 3.0) * smoothstep(1.0, 0.7, d);
        gl_FragColor = vec4(vCol * a * 0.8, 1.0);
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = -999;
  return pts;
}

// ---------------------------------------------------------------- planets
const PLANET_VERT = /* glsl */`
  ${LOGDEPTH_VERT_PARS}
  uniform float uRadius;
  varying vec3 vObj; varying vec3 vWN; varying vec3 vWP;
  void main() {
    vObj = position / uRadius;
    vWN = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWP = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
    ${LOGDEPTH_VERT}
  }`;

export const GFX_U = { uDetail: { value: 0 } };
const PTYPE_ID = { temperate: 0, barren: 1, gas: 2, desert: 3, ice: 4, lava: 5, ocean: 6 };
function makePlanetMaterial(P) {
  const atmo = P.atmo || [0.3, 0.55, 1.0];
  return new THREE.ShaderMaterial({
    uniforms: {
      uSun: { value: SUN_DIR }, uSunCol: { value: SUN_COL }, uRadius: { value: P.radius }, uType: { value: PTYPE_ID[P.type] }, uTime: { value: 0 },
      uSeed: { value: new THREE.Vector3(P.seed, P.seed * 1.7, P.seed * 0.3) }, uTint: { value: new THREE.Vector3(...P.tint) },
      uAtmo: { value: new THREE.Vector3(...atmo) }, uHaze: { value: P.atmo ? 0.75 : 0 }, uSea: { value: P.type === 'ocean' ? 0.26 : 0.02 }, uDetail: GFX_U.uDetail,
    },
    vertexShader: PLANET_VERT,
    fragmentShader: /* glsl */`
      ${LOGDEPTH_FRAG_PARS}
      uniform vec3 uSun, uSunCol, uSeed, uTint, uAtmo; uniform float uRadius, uType, uTime, uHaze, uSea, uDetail;
      varying vec3 vObj; varying vec3 vWN; varying vec3 vWP;
      ${NOISE}
      vec3 bump(vec3 N, float h, float scale) {
        vec3 dpdx = dFdx(vWP), dpdy = dFdy(vWP);
        float dhx = dFdx(h) * scale, dhy = dFdy(h) * scale;
        vec3 r1 = cross(dpdy, N), r2 = cross(N, dpdx);
        float det = dot(dpdx, r1);
        vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
        return normalize(abs(det) * N - grad);
      }
      void main() {
        ${LOGDEPTH_FRAG}
        vec3 p = normalize(vObj);
        vec3 sp = p + uSeed;
        vec3 N = normalize(vWN);
        vec3 V = normalize(cameraPosition - vWP);
        float NdV = max(dot(N, V), 0.0);
        vec3 col; float spec = 0.0; vec3 emit = vec3(0.0);
        float NdL0 = dot(N, uSun);
        // octave LOD from on-screen footprint: skip noise detail smaller than a pixel
        int L = int(clamp(-log2(max(length(fwidth(p)), 1e-6)) - 2.0 + uDetail, 3.0, 8.0 + max(uDetail, 0.0)));
        int L2 = L > 4 ? L - 2 : 3;
        float lat = abs(p.y);
        if (uType < 0.5 || uType > 5.5) {
          vec3 q = sp + 0.15 * vec3(fbm(sp * 2.0, 4), fbm(sp * 2.0 + 5.2, 4), fbm(sp * 2.0 + 9.1, 4));
          float h = fbm(q * 1.7, L) + 0.35 * ridged(q * 3.2, L2 + 1) - 0.2;
          float sea = uSea;
          float land = smoothstep(sea, sea + 0.01, h);
          float e = max(h - sea, 0.0);
          float moist = fbm(sp * 3.1 + 40.0, L2);
          vec3 deep = vec3(0.005, 0.03, 0.09), shallow = vec3(0.02, 0.12, 0.2);
          vec3 ocean = mix(deep, shallow, smoothstep(sea - 0.27, sea, h));
          vec3 sand = vec3(0.55, 0.48, 0.34), forest = vec3(0.07, 0.16, 0.05), grass = vec3(0.2, 0.28, 0.1);
          vec3 desert = vec3(0.6, 0.42, 0.24), rock = vec3(0.32, 0.29, 0.26), snow = vec3(0.9, 0.92, 0.95);
          vec3 lc = mix(desert, mix(grass, forest, smoothstep(0.0, 0.3, moist)), smoothstep(-0.25, 0.05, moist - lat * 0.3 + 0.1));
          lc = mix(sand, lc, smoothstep(0.0, 0.03, e));
          lc = mix(lc, rock, smoothstep(0.2, 0.38, e));
          lc = mix(lc, snow, smoothstep(0.42, 0.55, e + lat * 0.25));
          col = mix(ocean, lc, land);
          float ice = smoothstep(0.78, 0.86, lat + fbm(sp * 6.0, 4) * 0.08);
          col = mix(col, snow, ice);
          N = bump(N, e * land * 2500.0, 1.0);
          spec = (1.0 - land) * (1.0 - ice);
          vec3 cp = sp + vec3(uTime * 0.002, 0.0, 0.0);
          float cl = smoothstep(0.05, 0.5, fbm(cp * 3.0 + fbm(cp * 1.4, 3), 4));
          col *= 1.0 - cl * 0.55 * smoothstep(-0.1, 0.3, NdL0);
          if (NdL0 < 0.1 && uType < 0.5) {
            float cityAA = 1.0 - smoothstep(0.15, 0.6, length(fwidth(p * 45.0)));
            float city = cityAA * smoothstep(0.58, 0.85, fbm(sp * 45.0, 4) + 0.5) * land * (1.0 - ice) * smoothstep(0.35, 0.05, e) * smoothstep(0.1, -0.12, NdL0);
            emit = vec3(1.0, 0.62, 0.28) * city * 0.9 * (1.0 - cl * 0.7);
          }
        } else if (uType > 1.5 && uType < 2.5) {
          // gas giant: turbulent latitude bands
          float y = p.y + 0.06 * fbm(sp * 3.0 + vec3(uTime * 0.002, 0.0, 0.0), L2);
          float b = fbm(vec3(y * 9.0, uSeed.x, 0.5), 4);
          float b2 = fbm(vec3(y * 26.0 + fbm(sp * 6.0, L2) * 0.6, uSeed.y, 1.5), 3);
          col = mix(uTint * 0.5, uTint * 1.12, smoothstep(-0.45, 0.45, b));
          col = mix(col, uTint.zyx * 0.75 + 0.1, smoothstep(0.15, 0.6, b2) * 0.35);
          vec3 so = normalize(vec3(sin(uSeed.x), -0.35, cos(uSeed.x)));
          float storm = smoothstep(0.16, 0.0, length((p - so) * vec3(1.0, 2.2, 1.0)));
          col = mix(col, vec3(0.75, 0.38, 0.24), storm * 0.7);
          col *= 0.8 + 0.2 * smoothstep(0.98, 0.7, lat);
        } else {
          // rocky bodies: barren / desert / ice / lava
          float h = fbm(sp * 2.5, L) * 0.5 + ridged(sp * 5.0, L2) * 0.3;
          float cr = 0.0;
          for (int i = 0; i < 3; i++) {
            float sc = 6.0 * pow(2.6, float(i));
            vec3 c = floor(sp * sc); vec3 hsh = hash33(c);
            vec3 cc = (c + 0.25 + hsh * 0.5) / sc;
            float d = length(sp - cc) * sc / (0.25 + hsh.x * 0.25);
            cr += (smoothstep(1.0, 0.7, d) * -0.6 + smoothstep(0.7, 1.0, d) * smoothstep(1.3, 1.0, d) * 0.5) * step(0.4, hsh.y) / float(i + 1);
          }
          float isDes = step(2.5, uType) * step(uType, 3.5), isIce = step(3.5, uType) * step(uType, 4.5), isLava = step(4.5, uType);
          h += cr * mix(0.3, 0.08, isDes + isIce * 0.6);
          col = mix(uTint * 0.38, uTint, smoothstep(-0.3, 0.6, h));
          col = mix(col, uTint * 0.17, smoothstep(0.1, 0.4, fbm(sp * 1.3 + 7.0, 4)) * 0.7 * (1.0 - isIce));
          if (isDes > 0.5) col *= 0.82 + 0.18 * sin((sp.x + sp.z * 0.6) * 70.0 + fbm(sp * 8.0, 3) * 7.0);
          if (isIce > 0.5) {
            col = mix(col, vec3(0.42, 0.58, 0.75), smoothstep(0.62, 0.7, ridged(sp * 4.0, L2)) * 0.6);
            spec = 0.25;
          }
          if (isLava > 0.5) {
            float cracks = smoothstep(0.72, 0.95, ridged(sp * 3.0, L2 + 1));
            emit = vec3(2.6, 0.75, 0.15) * cracks * (0.35 + 0.65 * smoothstep(0.25, -0.2, NdL0));
          }
          N = bump(N, h * 900.0, 1.0);
        }
        float NdL = dot(N, uSun);
        float diff = max(NdL, 0.0);
        float term = smoothstep(-0.12, 0.25, NdL0);
        vec3 c = col * uSunCol * 2.6 * diff * mix(1.0, term, 0.5);
        if (spec > 0.0) {
          vec3 H = normalize(uSun + V);
          vec3 Ns = normalize(vWN);
          c += uSunCol * pow(max(dot(Ns, H), 0.0), 180.0) * spec * 3.0 * term;
          c += uSunCol * pow(max(dot(Ns, H), 0.0), 18.0) * spec * 0.08 * term;
        }
        if (uHaze > 0.0) {
          float haze = pow(1.0 - NdV, 2.5);
          vec3 sky = mix(vec3(0.9, 0.35, 0.12), uAtmo, smoothstep(-0.05, 0.35, NdL0));
          c = mix(c, sky * 1.4 * uSunCol * smoothstep(-0.2, 0.25, NdL0), haze * uHaze);
          c += uAtmo * 0.1 * term * 0.4;
        }
        c += emit;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

function makeClouds(radius) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uSun: { value: SUN_DIR }, uRadius: { value: radius }, uTime: { value: 0 } },
    vertexShader: PLANET_VERT,
    fragmentShader: /* glsl */`
      ${LOGDEPTH_FRAG_PARS}
      uniform vec3 uSun; uniform float uTime;
      varying vec3 vObj; varying vec3 vWN; varying vec3 vWP;
      ${NOISE}
      void main() {
        ${LOGDEPTH_FRAG}
        vec3 p = normalize(vObj) + vec3(uTime * 0.002, 0.0, 0.0);
        float w = fbm(p * 1.4, 3);
        float d = smoothstep(0.05, 0.5, fbm(p * 3.0 + w, 7));
        float lat = abs(normalize(vObj).y);
        d *= 0.75 + 0.25 * smoothstep(0.0, 0.3, lat);
        vec3 N = normalize(vWN);
        float NdL = dot(N, uSun);
        float lit = smoothstep(-0.15, 0.3, NdL);
        vec3 c = mix(vec3(1.0, 0.55, 0.35) * 0.6, vec3(1.0), smoothstep(0.0, 0.35, NdL)) * 2.4 * lit;
        vec3 V = normalize(cameraPosition - vWP);
        float a = d * 0.92 * smoothstep(0.0, 0.15, dot(N, V));
        gl_FragColor = vec4(c * (0.75 + 0.25 * d), a);
      }`,
  });
}

function makeAtmosphere(center, radius, outer, col = [0.3, 0.55, 1.0]) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    uniforms: { uSun: { value: SUN_DIR }, uSunCol: { value: SUN_COL }, uCol: { value: new THREE.Vector3(...col) }, uCenter: { value: center }, uR: { value: radius }, uRa: { value: outer } },
    vertexShader: /* glsl */`
      ${LOGDEPTH_VERT_PARS}
      varying vec3 vWP;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWP = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
        ${LOGDEPTH_VERT}
      }`,
    fragmentShader: /* glsl */`
      ${LOGDEPTH_FRAG_PARS}
      uniform vec3 uSun, uSunCol, uCol; uniform vec3 uCenter; uniform float uR; uniform float uRa;
      varying vec3 vWP;
      void main() {
        ${LOGDEPTH_FRAG}
        vec3 rd = normalize(vWP - cameraPosition);
        vec3 oc = cameraPosition - uCenter;
        float b = dot(oc, rd);
        vec3 closest = oc - rd * b;
        float d = length(closest);
        float t = clamp((d - uR) / (uRa - uR), 0.0, 1.0);
        float dens = pow(1.0 - t, 2.2) * step(uR * 0.995, d);
        vec3 up = normalize(closest);
        float sunAmt = dot(up, uSun);
        float day = smoothstep(-0.35, 0.35, sunAmt);
        vec3 c = mix(vec3(1.0, 0.4, 0.15), uCol, smoothstep(-0.1, 0.4, sunAmt)) * uSunCol;
        float fw = pow(max(dot(rd, uSun), 0.0), 8.0);
        gl_FragColor = vec4(c * dens * day * (1.6 + fw * 4.0), 1.0);
      }`,
  });
}

// ---------------------------------------------------------------- materials
function makeRing(P) {
  const inner = P.radius * 1.35, outer = P.radius * 2.25;
  const geo = new THREE.RingGeometry(inner, outer, 160, 1);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uSun: { value: SUN_DIR }, uSunCol: { value: SUN_COL }, uIn: { value: inner }, uOut: { value: outer }, uR: { value: P.radius }, uCenter: { value: P.pos }, uTint: { value: new THREE.Vector3(...P.tint) }, uSeed: { value: P.seed } },
    vertexShader: `${LOGDEPTH_VERT_PARS} varying vec3 vL; varying vec3 vWP; void main(){ vL = position; vec4 wp = modelMatrix * vec4(position, 1.0); vWP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; ${LOGDEPTH_VERT} }`,
    fragmentShader: `${LOGDEPTH_FRAG_PARS} uniform vec3 uSun, uSunCol, uCenter, uTint; uniform float uIn, uOut, uR, uSeed; varying vec3 vL; varying vec3 vWP;
      float h1(float x){ return fract(sin(x * 127.1 + uSeed) * 43758.5453); }
      void main(){ ${LOGDEPTH_FRAG}
        float t = (length(vL.xy) - uIn) / (uOut - uIn);
        float x = t * 64.0; float i = floor(x); float f = fract(x);
        float dens = mix(h1(i), h1(i + 1.0), smoothstep(0.0, 1.0, f));
        dens = smoothstep(0.15, 0.9, dens) * smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.9, t);
        dens *= 1.0 - 0.8 * smoothstep(0.02, 0.0, abs(t - 0.62));
        // planet shadow on the ring
        vec3 oc = vWP - uCenter; float b = dot(oc, uSun); float cc = dot(oc, oc) - uR * uR;
        float sh = (b < 0.0 && b * b - cc > 0.0) ? 0.04 : 1.0;
        vec3 c = uTint * uSunCol * (0.55 + 0.6 * dens) * 1.3 * sh;
        gl_FragColor = vec4(c, dens * 0.8); }`,
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.copy(P.pos);
  mesh.rotation.x = -Math.PI / 2 + 0.38;
  mesh.rotation.y = 0.2;
  return mesh;
}

export function stationMaterials(env) {
  const hull = hullMaps({ seed: 21, base: [172, 174, 178], accent: [196, 92, 30], accentChance: 0.06, darkChance: 0.16, wear: 0.7, hazardChance: 0.04, normalStrength: 3.0, labels: ['ARDENT', 'BAY 04', 'DOCK', 'AUX', 'C-12', 'VENT'] });
  const dark = hullMaps({ seed: 22, base: [64, 67, 72], accent: [148, 46, 28], accentChance: 0.03, darkChance: 0.22, wear: 0.65, normalStrength: 3.0 });
  const win = windowMaps(23);
  const sol = solarPanelPBR();
  const haz = hazardStripeMaps(256, 41);
  const foil = kaptonFoilMaps(256, 51);
  const dDeck = dockDeckMaps(512, 61);
  const dWall = dockBulkheadMaps(512, 71);
  const m = {
    hull: untile(new THREE.MeshStandardMaterial({ map: hull.map, normalMap: hull.normalMap, normalScale: new THREE.Vector2(0.55, 0.55), roughnessMap: hull.roughnessMap, metalness: 0.2, roughness: 0.88, envMap: env, envMapIntensity: 0.14 }), hull),
    dark: untile(new THREE.MeshStandardMaterial({ map: dark.map, normalMap: dark.normalMap, normalScale: new THREE.Vector2(0.55, 0.55), roughnessMap: dark.roughnessMap, metalness: 0.34, roughness: 0.84, envMap: env, envMapIntensity: 0.16 }), dark),
    metal: new THREE.MeshStandardMaterial({ color: 0x828890, normalMap: dark.normalMap, normalScale: new THREE.Vector2(0.45, 0.45), metalness: 0.48, roughness: 0.72, envMap: env, envMapIntensity: 0.2 }),
    hazard: new THREE.MeshStandardMaterial({ map: haz.map, normalMap: haz.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), metalness: 0.1, roughness: 0.92, envMap: env, envMapIntensity: 0.12 }),
    foil: new THREE.MeshStandardMaterial({ map: foil.map, normalMap: foil.normalMap, normalScale: new THREE.Vector2(0.85, 0.85), metalness: 0.55, roughness: 0.62, envMap: env, envMapIntensity: 0.24 }),
    dockDeck: new THREE.MeshStandardMaterial({ map: dDeck.map, normalMap: dDeck.normalMap, normalScale: new THREE.Vector2(0.55, 0.55), roughnessMap: dDeck.roughnessMap, metalness: 0.18, roughness: 0.9, envMap: env, envMapIntensity: 0.14 }),
    dockWall: new THREE.MeshStandardMaterial({ map: dWall.map, normalMap: dWall.normalMap, normalScale: new THREE.Vector2(0.55, 0.55), roughnessMap: dWall.roughnessMap, emissiveMap: dWall.emissiveMap, emissive: new THREE.Color(0.95, 1.0, 1.06), metalness: 0.22, roughness: 0.88, envMap: env, envMapIntensity: 0.14 }),
    window: new THREE.MeshStandardMaterial({ map: win.map, normalMap: win.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), emissiveMap: win.emissiveMap, emissive: new THREE.Color(1.45, 1.5, 1.56), metalness: 0.22, roughness: 0.7, envMap: env, envMapIntensity: 0.16 }),
    solar: new THREE.MeshStandardMaterial({ map: sol.map, normalMap: sol.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), metalness: 0.36, roughness: 0.56, envMap: env, envMapIntensity: 0.24, side: THREE.DoubleSide }),
    light: new THREE.MeshBasicMaterial({ color: new THREE.Color(5.8, 5.2, 4.1) }),
    amber: new THREE.MeshBasicMaterial({ color: new THREE.Color(6.2, 3.1, 0.65) }),
    red: new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 0.6, 0.3) }),
    blue: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.5, 8) }),
    hangar: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.45, 1.2) }),
    gold: new THREE.MeshStandardMaterial({ color: 0x9c7c32, metalness: 0.48, roughness: 0.68, envMap: env, envMapIntensity: 0.22 }),
  };
  m.light.userData.noShadow = m.amber.userData.noShadow = m.red.userData.noShadow = m.blue.userData.noShadow = m.hangar.userData.noShadow = true;
  return m;
}

const glowTex = glowTexture(128, 2.5);
export function beaconSprite(color, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.setScalar(size);
  return s;
}

// ---------------------------------------------------------------- animated industrial warning signs & orbital billboards
const _signTexCache = new Map();
function makeSignTexture(kind) {
  if (_signTexCache.has(kind)) return _signTexCache.get(kind);
  const cv = document.createElement('canvas');
  const isAd = kind === 'helion' || kind === 'caldera' || kind === 'refit' || kind === 'transit';
  cv.width = 512; cv.height = isAd ? 256 : 192;
  const g = cv.getContext('2d');
  const W = cv.width, H = cv.height;

  // dark matte housing background
  g.fillStyle = '#0d1014';
  g.fillRect(0, 0, W, H);

  if (!isAd) {
    // tactile industrial warning sign with top/bottom hazard bands & stencil lettering
    const pal = {
      maglock:   { bg: '#19140b', bar: '#e8a824', fg: '#ffd466', sub: '#d8b060', t1: 'WARNING // MAG-LOCK', t2: 'CRADLE ACTIVE - STAY CLEAR' },
      clearance: { bg: '#0c151c', bar: '#64c2dc', fg: '#d6f0fa', sub: '#8ec4d8', t1: 'DOCKING CLEARANCE',   t2: 'MAX APPROACH 40 M/S' },
      thrusters: { bg: '#1c100c', bar: '#e25428', fg: '#ffb07a', sub: '#e08056', t1: 'CAUTION: NO THRUSTERS', t2: 'ACTIVE CRYO-FUELING BAY' },
      depress:   { bg: '#1c0d0e', bar: '#dc3228', fg: '#ffc4be', sub: '#e07a72', t1: 'BAY DEPRESSURIZED',   t2: 'VACUUM SUITS MANDATORY' },
    }[kind] || { bg: '#19140b', bar: '#e8a824', fg: '#ffd466', sub: '#d8b060', t1: 'CAUTION', t2: 'INDUSTRIAL ZONE' };

    g.fillStyle = pal.bg;
    g.fillRect(8, 8, W - 16, H - 16);

    // diagonal hazard bands top & bottom
    for (const y0 of [10, H - 30]) {
      g.save();
      g.beginPath(); g.rect(10, y0, W - 20, 20); g.clip();
      g.fillStyle = pal.bar; g.fillRect(10, y0, W - 20, 20);
      g.fillStyle = '#121316';
      for (let x = -40; x < W + 40; x += 34) {
        g.beginPath(); g.moveTo(x, y0); g.lineTo(x + 17, y0); g.lineTo(x + 4, y0 + 20); g.lineTo(x - 13, y0 + 20); g.closePath(); g.fill();
      }
      g.restore();
    }

    g.strokeStyle = pal.bar; g.lineWidth = 4;
    g.strokeRect(10, 10, W - 20, H - 20);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = pal.fg;
    g.font = 'bold 34px "Share Tech Mono", ui-monospace, monospace';
    g.fillText(pal.t1, W / 2, H * 0.45);
    g.fillStyle = pal.sub;
    g.font = 'bold 21px "Share Tech Mono", ui-monospace, monospace';
    g.fillText(pal.t2, W / 2, H * 0.68);
  } else {
    // retro-industrial aerospace orbital billboard advertisement
    const ad = {
      helion:  { bg: '#10161d', accent: '#e08a2c', hi: '#dce8f2', sub: '#9cb2c4', brand: 'HELION HEAVY IND.',   tag: 'ORE TO ORBIT · CLASS-IV REACTORS', ticker: '/// KALTOS SECTOR EST. 2184 /// CERTIFIED FUSION CORES /// FLEET CONTRACTS OPEN ///' },
      caldera: { bg: '#0e161c', accent: '#58b4d0', hi: '#e2eff8', sub: '#9ab6c8', brand: 'CALDERA DRIVEWORKS',  tag: 'THRUST YOU CAN TRUST',             ticker: '/// MILITARY & SURVEY PROPULSION /// ION & PLASMA BELLS /// ZERO-G WARRANTY ///' },
      refit:   { bg: '#13161a', accent: '#d89b30', hi: '#eef2f6', sub: '#a4b0bc', brand: 'ORBITAL REFIT & FUEL', tag: '24/7 MAG-DOCK · HULL PATCH · CRYO-H2', ticker: '/// BERTHS OPEN NOW /// FAST REARM & ARMOR WELDING /// ALL HULL CLASSES ///' },
      transit: { bg: '#10151b', accent: '#8ca8c4', hi: '#e8eef4', sub: '#9cb0c2', brand: 'KALTOS TRANSIT AUTH.', tag: 'JUMP GATE TOLLS · CLEARANCE REQ.',  ticker: '/// REPORT UNLICENSED SALVAGE /// KEEP APPROACH LANES CLEAR /// SECTOR SECURITY ///' },
    }[kind];

    g.fillStyle = ad.bg;
    g.fillRect(6, 6, W - 12, H - 12);
    // subtle industrial grid
    g.strokeStyle = 'rgba(200,220,240,0.06)'; g.lineWidth = 1;
    for (let x = 32; x < W; x += 32) { g.beginPath(); g.moveTo(x, 8); g.lineTo(x, H - 44); g.stroke(); }
    for (let y = 32; y < H - 44; y += 32) { g.beginPath(); g.moveTo(8, y); g.lineTo(W - 8, y); g.stroke(); }

    // left industrial emblem badge
    g.fillStyle = ad.accent;
    g.fillRect(22, 26, 86, 86);
    g.fillStyle = ad.bg;
    g.beginPath(); g.arc(65, 69, 28, 0, Math.PI * 2); g.fill();
    g.strokeStyle = ad.accent; g.lineWidth = 6;
    g.beginPath(); g.arc(65, 69, 17, 0, Math.PI * 2); g.stroke();
    g.fillStyle = ad.accent;
    g.fillRect(36, 65, 58, 8);

    // brand & slogan
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillStyle = ad.hi;
    g.font = 'bold 34px "Share Tech Mono", ui-monospace, monospace';
    g.fillText(ad.brand, 126, 56);
    g.fillStyle = ad.accent;
    g.fillRect(126, 80, W - 150, 3);
    g.fillStyle = ad.sub;
    g.font = 'bold 20px "Share Tech Mono", ui-monospace, monospace';
    g.fillText(ad.tag, 126, 108);

    // industrial spec stamps
    g.fillStyle = 'rgba(220,235,248,0.14)';
    g.fillRect(22, 134, W - 44, 54);
    g.strokeStyle = 'rgba(220,235,248,0.28)'; g.lineWidth = 1.5;
    g.strokeRect(22, 134, W - 44, 54);
    g.fillStyle = ad.hi;
    g.font = 'bold 17px "Share Tech Mono", ui-monospace, monospace';
    g.fillText('SECTOR SPEC 09-A   //   DOCKING BAY TELEMETRY LINKED', 36, 162);

    // bottom scrolling ticker band (bottom 18% of UV height)
    g.fillStyle = ad.accent;
    g.fillRect(6, H - 44, W - 12, 38);
    g.fillStyle = '#0c0f12';
    g.font = 'bold 19px "Share Tech Mono", ui-monospace, monospace';
    g.fillText(ad.ticker, 14, H - 25);

    g.strokeStyle = ad.accent; g.lineWidth = 4;
    g.strokeRect(6, 6, W - 12, H - 12);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  _signTexCache.set(kind, tex);
  return tex;
}

export function createSignMesh(kind, w, h, phase = 0, doubleSided = false) {
  const isAd = kind === 'helion' || kind === 'caldera' || kind === 'refit' || kind === 'transit';
  const tex = makeSignTexture(kind);
  const matSign = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMap: { value: tex },
      uMode: { value: isAd ? 1.0 : 0.0 },
      uPhase: { value: phase },
    },
    side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform float uTime, uMode, uPhase;
      uniform sampler2D uMap;
      varying vec2 vUv;
      void main() {
        vec2 uv = vUv;
        if (uMode > 0.5 && uv.y < 0.175) {
          uv.x = fract(uv.x + uTime * 0.075 + uPhase);
        }
        vec3 col = texture2D(uMap, uv).rgb;
        // tactile LED/CRT scanline & subtle dot matrix
        float scan = 0.88 + 0.12 * sin(vUv.y * 190.0);
        float grid = 0.94 + 0.06 * sin(vUv.x * 260.0);
        float pulse = 1.0;
        if (uMode < 0.5) {
          // sharp industrial caution flash (alternates bright/dim, always legible)
          float cyc = fract(uTime * 1.15 + uPhase);
          float flash = smoothstep(0.0, 0.06, cyc) * (1.0 - smoothstep(0.46, 0.54, cyc));
          pulse = mix(0.32, 1.55, flash);
        } else {
          // animated billboard scan sweep + subtle fluorescent ballast micro-flicker
          float sweep = exp(-pow(fract(vUv.y - uTime * 0.22 + uPhase) - 0.5, 2.0) * 90.0);
          float flick = 0.96 + 0.04 * sin(uTime * 31.0 + uPhase * 12.0);
          pulse = (1.18 + sweep * 0.28) * flick;
        }
        gl_FragColor = vec4(col * scan * grid * pulse, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), matSign);
  return mesh;
}

// ---------------------------------------------------------------- enclosed docking bay
// a hollow hangar pod at angle a whose back wall sits at radius r0 and whose mouth opens outward
function bayPod(k, a, r0, y, W, H, D) {
  const c = Math.cos(a), s = Math.sin(a), ry = Math.atan2(c, s);
  const Z = new THREE.Vector3(c, 0, s), X = new THREE.Vector3(s, 0, -c);
  const mouth = new THREE.Vector3(c * (r0 + D), y, s * (r0 + D));
  const at = (x, yy, z) => mouth.clone().addScaledVector(X, x).addScaledVector(Z, z).setY(y + yy);
  const put = (key, geo, x, yy, z, rx = 0, ryy = 0, rz = 0) =>
    k.add(key, geo, mat(at(x, yy, z).toArray(), [0, ry, 0]).multiply(mat([0, 0, 0], [rx, ryy, rz])));
  const t = 10;
  // outer structural shell
  put('dark', G.box(W + 2 * t, t, D), 0, -H / 2 - t / 2, -D / 2);
  put('hull', G.box(W + 2 * t, t, D), 0, H / 2 + t / 2, -D / 2);
  put('dark', G.box(W, H, t), 0, 0, -D - t / 2);
  // interior textured deck plating & ribbed bulkhead linings
  put('dockDeck', G.box(W - 4, 1.2, D - 4), 0, -H / 2 + 0.6, -D / 2);
  put('dockWall', G.box(W - 4, H - 4, 1.4), 0, 0, -D + 0.7);
  // multi-section armored back blast door with diagonal braces, hydraulic lift rams, mag-seals & observation gallery
  const bw = W * 0.54, bh = H * 0.62;
  put('hazard', G.box(bw + 10, bh + 10, 2.5), 0, -H * 0.14, -D + 1.8);
  put('dark', G.box(bw + 2, bh + 2, 3.2), 0, -H * 0.14, -D + 2.4);
  for (const sx of [-1, 1]) {
    put('hull', G.box(bw * 0.47, bh * 0.92, 4.2), sx * bw * 0.245, -H * 0.14, -D + 3.4);
    put('dark', G.box(bw * 0.42, 4.5, 5.2), sx * bw * 0.245, -H * 0.14 + bh * 0.24, -D + 3.8);
    put('dark', G.box(bw * 0.42, 4.5, 5.2), sx * bw * 0.245, -H * 0.14 - bh * 0.24, -D + 3.8);
    put('metal', G.cyl(2.6, 2.8, bh * 0.95, 10), sx * (bw * 0.52 + 6), -H * 0.14, -D + 5);
    put('dark', G.cyl(4.2, 4.2, bh * 0.42, 10), sx * (bw * 0.52 + 6), -H * 0.3, -D + 5);
    // magnetic blast-door lock clamps
    for (const sy of [-0.26, 0.26]) {
      put('metal', G.box(7, 8, 5), sx * bw * 0.48, -H * 0.14 + sy * bh, -D + 5);
      put('blue', G.cyl(1.6, 1.6, 1.6, 10), sx * bw * 0.48, -H * 0.14 + sy * bh, -D + 7.6, Math.PI / 2, 0, 0);
    }
    put('amber', G.box(3.5, 3.5, 3.5), sx * (bw * 0.5 + 8), H * 0.2, -D + 5);
  }
  // back blast-door vertical seam, stop-bar & overhead bay control observation gallery
  put('hazard', G.box(3.2, bh * 0.92, 5.4), 0, -H * 0.14, -D + 4.2);
  put('red', G.box(bw * 0.72, 1.8, 2), 0, -H / 2 + 2.2, -D + 16);
  put('dark', G.box(W * 0.62, 16, 10), 0, H * 0.34, -D + 5.5);
  put('window', G.box(W * 0.56, 9, 10.6), 0, H * 0.34, -D + 5.8);
  put('light', G.box(W * 0.52, 1.8, 2.2), 0, H * 0.23, -D + 6.5);
  // floor centerline alignment guide strips & painted berth stop-zone
  put('amber', G.box(2.2, 0.5, D - 36), 0, -H / 2 + 1.45, -D * 0.48);
  put('hazard', G.box(W * 0.56, 0.5, 6), 0, -H / 2 + 1.45, -D + 22);
  put('hazard', G.box(W * 0.56, 0.5, 5), 0, -H / 2 + 1.45, -24);
  for (const sx of [-1, 1]) {
    put('hull', G.box(t, H, D), sx * (W / 2 + t / 2), 0, -D / 2);
    put('dockWall', G.box(1.4, H - 4, D - 4), sx * (W / 2 - 0.7), 0, -D / 2);
    put('window', G.box(t + 1, 8, D * 0.7), sx * (W / 2 + t / 2), H * 0.28, -D * 0.55);
    // interior upper work lights, side runway beacons & deck rails
    put('light', G.box(3, 2, D - 20), sx * (W / 2 - 8), H / 2 - 3, -D / 2);
    put('amber', G.box(2, 1.5, D - 20), sx * (W / 2 - 2.5), -H / 2 + 6, -D / 2);
    put('hangar', G.box(2, 0.6, D - 10), sx * W * 0.24, -H / 2 + 1.4, -D / 2);
    // interior maintenance catwalk with handrail & stanchions
    put('metal', G.box(12, 1.4, D - 28), sx * (W / 2 - 7), -H * 0.08, -D / 2);
    put('dark', G.box(0.8, 3.6, D - 28), sx * (W / 2 - 12.8), -H * 0.08 + 2.4, -D / 2);
    put('hazard', G.box(1.2, 1.4, D - 28), sx * (W / 2 - 12.6), -H * 0.08, -D / 2);
    // interior full-length cryo refuelling & coolant mains along upper & lower sidewalls
    put('foil', G.cyl(3.2, 3.2, D - 34, 10), sx * (W / 2 - 5.5), H * 0.22, -D / 2, Math.PI / 2, 0, 0);
    put('metal', G.cyl(2.1, 2.1, D - 34, 8), sx * (W / 2 - 5.5), H * 0.14, -D / 2, Math.PI / 2, 0, 0);
    put('metal', G.cyl(1.8, 1.8, D - 34, 8), sx * (W / 2 - 4.8), -H * 0.34, -D / 2, Math.PI / 2, 0, 0);
    // interior side control booth overlooking the berth
    put('dark', G.box(10, 14, 48), sx * (W / 2 - 5.5), H * 0.24, -D * 0.56);
    put('window', G.box(10.6, 7.5, 40), sx * (W / 2 - 5.5), H * 0.24, -D * 0.56);
    // mouth frame & tactile hazard-striped blast-door jambs, hydraulic actuators & exterior fuel conduits
    put('dark', G.box(t + 12, H + 2 * t + 24, 16), sx * (W / 2 + t / 2), 0, 0);
    put('hazard', G.box(8, H + 12, 4), sx * (W / 2 + 2), 0, 8.5);
    put('metal', G.cyl(3.2, 3.2, H * 0.65, 8), sx * (W / 2 + t + 8), 0, -4);
    put('metal', G.cyl(2.4, 2.4, D * 0.88, 8), sx * (W / 2 + t + 3.5), -H * 0.18, -D / 2);
    put('metal', G.cyl(1.8, 1.8, D * 0.88, 8), sx * (W / 2 + t + 3.5), -H * 0.28, -D / 2);
    // exterior blast-door gusset ribs & approach guide rails
    put('dark', G.box(6, 12, 48), sx * (W / 2 + 6), -H / 2 - 4, 22);
    put('amber', G.box(2.5, 2.5, 42), sx * (W / 2 + 6), -H / 2 + 3, 22);
    for (let z = -D + 35; z < -15; z += 65) {
      put('dark', G.box(5, H + 2 * t + 8, 10), sx * (W / 2 + t + 2), 0, z);
    }
  }
  // articulated hydraulic docking clamps, magnetic lock cradles, refuelling umbilicals & repair arms along berth
  const stations = [-D * 0.24, -D * 0.5, -D * 0.76];
  for (let si = 0; si < stations.length; si++) {
    const z = stations[si];
    for (const sx of [-1, 1]) {
      // 1. Heavy hydraulic docking clamp arm protruding inward from sidewall
      put('dark', G.box(10, 18, 14), sx * (W / 2 - 5.5), -H * 0.2, z);
      put('metal', G.cyl(2.2, 2.2, 26, 8), sx * (W / 2 - 20), -H * 0.2 + 3, z, 0, 0, Math.PI / 2);
      put('dark', G.cyl(3.0, 3.0, 12, 8), sx * (W / 2 - 12), -H * 0.2 + 3, z, 0, 0, Math.PI / 2);
      put('metal', G.cyl(1.6, 1.6, 22, 8), sx * (W / 2 - 18), -H * 0.2 - 5, z, 0, 0, Math.PI / 2 + sx * 0.22);
      // hazard-striped gripping clamp jaw & amber lock lamp
      put('hazard', G.box(7, 15, 11), sx * (W / 2 - 34), -H * 0.2 + 2, z);
      put('dark', G.box(5, 4, 12), sx * (W / 2 - 38), -H * 0.2 + 8, z);
      put('dark', G.box(5, 4, 12), sx * (W / 2 - 38), -H * 0.2 - 4, z);
      put('amber', G.box(2, 2.5, 6), sx * (W / 2 - 34), -H * 0.2 + 10.5, z);
      // 2. Floor-mounted electromagnetic mag-lock pad with glowing blue coil & gold busbar
      const mx = sx * W * 0.26;
      put('dark', G.box(18, 3.2, 18), mx, -H / 2 + 2.6, z);
      put('hazard', G.box(20, 1.2, 20), mx, -H / 2 + 1.5, z);
      put('metal', G.torus(6.2, 1.3, 8, 16), mx, -H / 2 + 4.4, z, Math.PI / 2, 0, 0);
      put('gold', G.torus(4.2, 0.85, 8, 16), mx, -H / 2 + 4.7, z, Math.PI / 2, 0, 0);
      put('blue', G.cyl(2.6, 2.6, 1.4, 12), mx, -H / 2 + 4.6, z);
      // 3. Sidewall magnetic tether emitter coil aimed at ship centerline
      put('dark', G.cyl(6.5, 7.5, 6, 12), sx * (W / 2 - 4), H * 0.04, z + 18, 0, 0, Math.PI / 2);
      put('gold', G.torus(4.8, 0.9, 8, 16), sx * (W / 2 - 7.5), H * 0.04, z + 18, 0, Math.PI / 2, 0);
      put('blue', G.cyl(2.4, 2.4, 1.5, 10), sx * (W / 2 - 7.5), H * 0.04, z + 18, 0, 0, Math.PI / 2);
      // 4. Articulated refuelling umbilical boom & flexible fuel hose dropping from upper cryo main
      if (si !== 1) {
        put('foil', G.cyl(3.8, 3.8, 16, 10), sx * (W / 2 - 11), H * 0.2, z - 16, Math.PI / 2, 0, 0);
        put('metal', G.cyl(1.4, 1.4, 22, 8), sx * (W / 2 - 20), H * 0.14, z - 16, 0, 0, Math.PI / 2 - sx * 0.42);
        put('dark', G.cyl(1.2, 1.2, 18, 8), sx * (W / 2 - 31), H * 0.02, z - 16, 0, 0, sx * 0.35);
        put('hazard', G.cyl(2.1, 2.1, 4.5, 8), sx * (W / 2 - 35), -H * 0.06, z - 16, 0, 0, Math.PI / 2);
        put('amber', G.cyl(1.2, 1.2, 1.2, 8), sx * (W / 2 - 37.5), -H * 0.06, z - 16, 0, 0, Math.PI / 2);
      }
      // 5. Deck service cabinets & cryogenic bottle racks along catwalk base
      put('dark', G.box(7, 10, 14), sx * (W / 2 - 5), -H / 2 + 6, z - 20);
      put('foil', G.cyl(2.2, 2.2, 9, 8), sx * (W / 2 - 10), -H / 2 + 5.5, z - 17);
      put('foil', G.cyl(2.2, 2.2, 9, 8), sx * (W / 2 - 10), -H / 2 + 5.5, z - 23);
    }
  }
  // overhead travelling repair gantry crane & twin articulated robotic welding/repair arms
  const gz = -D * 0.44;
  put('hazard', G.box(W - 14, 6.5, 8), 0, H / 2 - 12, gz);
  put('dark', G.box(W - 14, 3, 11), 0, H / 2 - 15.5, gz);
  for (const sx of [-1, 1]) {
    // travelling repair trolley & articulated 2-joint robotic repair arm
    const ax = sx * W * 0.24;
    put('dark', G.box(14, 7, 13), ax, H / 2 - 18, gz);
    put('metal', G.cyl(2.2, 2.4, 20, 8), ax - sx * 4, H / 2 - 28, gz, 0, 0, -sx * 0.36);
    put('hazard', G.cyl(3.0, 3.0, 5, 8), ax - sx * 8, H / 2 - 37, gz, Math.PI / 2, 0, 0);
    put('metal', G.cyl(1.6, 1.8, 16, 8), ax - sx * 12, H / 2 - 43, gz, 0, 0, sx * 0.48);
    put('dark', G.box(5.5, 4.5, 6), ax - sx * 16, H / 2 - 49, gz);
    put('amber', G.box(2.2, 2.2, 2.2), ax - sx * 16, H / 2 - 51.8, gz);
    put('blue', G.cyl(1.1, 1.1, 3.5, 8), ax - sx * 19, H / 2 - 49, gz, 0, 0, Math.PI / 2);
  }
  for (const sy of [-1, 1]) {
    put('dark', G.box(W + 2 * t + 24, t + 12, 16), 0, sy * (H / 2 + t / 2), 0);
    put('hazard', G.box(W + 6, 6, 4), 0, sy * (H / 2 + 3), 8.5);
  }
  // top spine vent cowls & Kapton thermal header box on roof of bay pod
  put('foil', G.box(W * 0.34, 10, D * 0.42), 0, H / 2 + t + 5, -D * 0.52);
  put('metal', G.box(W * 0.38, 3, D * 0.45), 0, H / 2 + t + 10.5, -D * 0.52);
  // interior structural rib arches, caged overhead floodlights & wall stanchions
  for (let z = -D + 30; z < -20; z += 55) {
    put('dark', G.box(W, 8, 8), 0, H / 2 - 4, z);
    put('light', G.box(W * 0.44, 1.8, 3.4), 0, H / 2 - 8.5, z);
    for (const sx of [-1, 1]) {
      put('dark', G.box(8, H, 8), sx * (W / 2 - 4), 0, z);
      put('amber', G.box(2.4, 2.4, 2.4), sx * (W / 2 - 9), H / 2 - 9.5, z);
    }
  }
  const beacons = [], colliders = [], signs = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) beacons.push([at(sx * (W / 2 + t + 6), sy * (H / 2 + t + 6), 9), sy > 0 ? 0xddeeff : 0xff4030, 34, sy > 0 ? 0.0 : 0.5, 1.2]);
  // sequenced chasing approach runway running lights along upper side wall rails & ceiling corners
  for (let ri = 0; ri < 5; ri++) {
    const rz = 6 - ri * ((D - 36) / 4);
    const ph = -ri * 0.16;
    for (const sx of [-1, 1]) {
      beacons.push([at(sx * (W / 2 - 7), H / 2 - 11, rz), 0xdceeff, 16, ph, 1.4]);
    }
  }
  // flashing industrial warning signs: outer mouth clearance, rear blast door mag-lock, side fueling walls
  const addBaySign = (kind, sw, sh, x, yy, z, ryy, ph) => {
    const m = createSignMesh(kind, sw, sh, ph, false);
    m.position.copy(at(x, yy, z));
    m.rotation.set(0, ry + ryy, 0);
    signs.push(m);
  };
  addBaySign('clearance', Math.min(72, W * 0.42), 20, 0, H / 2 + t + 14, 9.5, 0, 0.0);
  addBaySign('maglock', Math.min(64, W * 0.36), 18, 0, H * 0.25, -D + 5.8, 0, 0.25);
  for (const sx of [-1, 1]) {
    addBaySign('thrusters', 44, 15, sx * (W / 2 - 5.2), H * 0.18, -D * 0.34, -sx * Math.PI / 2, sx > 0 ? 0.5 : 0.0);
  }
  for (let z = -D; z <= 0; z += 40) {
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) colliders.push(at(sx * (W / 2 + 22), sy * H / 4, z));
    for (const sx of [-1, 0, 1]) for (const sy of [-1, 1]) colliders.push(at(sx * W / 3, sy * (H / 2 + 22), z));
  }
  for (const sx of [-1, 0, 1]) colliders.push(at(sx * W / 3, 0, -D - 22));
  return { bay: { pos: mouth, dir: Z, depth: D, h: H }, beacons, colliders, signs };
}
function finishPods(pods, addBeacon, colliders, root = null) {
  const timedMats = [];
  pods.forEach((pd, i) => {
    pd.beacons.forEach((b, j) => {
      const [p, col, sz = 34, ph = i * 0.13 + j * 0.25, rt = 1.2] = b;
      addBeacon(p, col, sz, ph + i * 0.07, rt);
    });
    if (root && pd.signs) {
      for (const s of pd.signs) { root.add(s); timedMats.push(s.material); }
    }
    for (const p of pd.colliders) colliders.push({ p, r: 26 });
  });
  if (root && timedMats.length) {
    root.userData.timed = (root.userData.timed || []).concat(timedMats);
  }
  return pods.map((pd) => pd.bay);
}

// heavy bolted gantry frame + animated double-sided orbital billboard advertisement + blinking corner beacons
function addBillboardGantry(k, root, addBeacon, pos, rotY, w, h, kind, phase = 0) {
  const c = Math.cos(rotY), s = Math.sin(rotY);
  const at = (lx, ly, lz) => [pos[0] + lx * c + lz * s, pos[1] + ly, pos[2] - lx * s + lz * c];
  // steel frame rails & side trusses
  k.add('dark', G.box(w + 14, 7, 7), mat(at(0, h / 2 + 4, 0), [0, rotY, 0]));
  k.add('dark', G.box(w + 14, 7, 7), mat(at(0, -h / 2 - 4, 0), [0, rotY, 0]));
  for (const sx of [-1, 1]) {
    k.add('metal', G.box(7, h + 16, 7), mat(at(sx * (w / 2 + 4), 0, 0), [0, rotY, 0]));
    addBeacon(new THREE.Vector3(...at(sx * (w / 2 + 6), h / 2 + 9, 0)), 0xff4028, 28, phase + (sx > 0 ? 0.5 : 0), 1.1);
  }
  const mesh = createSignMesh(kind, w, h, phase, true);
  mesh.position.set(...pos);
  mesh.rotation.y = rotY;
  root.add(mesh);
  root.userData.timed = (root.userData.timed || []).concat(mesh.material);
}

// ---------------------------------------------------------------- shared station detail
// panel ribs and lit window bands wrapped around a vertical cylinder section
function ribbedSection(k, R, y0, y1, n, a0 = 0) {
  for (let i = 0; i < n; i++) {
    const a = a0 + i / n * Math.PI * 2;
    k.add(i % 4 === 0 ? 'metal' : 'dark', G.box(4, y1 - y0, 6), mat([Math.cos(a) * (R + 2), (y0 + y1) / 2, Math.sin(a) * (R + 2)], [0, -a, 0]));
    if (i % 3 === 0) k.add('metal', G.cyl(1.4, 1.4, y1 - y0, 6), mat([Math.cos(a + 0.06) * (R + 5), (y0 + y1) / 2, Math.sin(a + 0.06) * (R + 5)]));
  }
  for (let y = y0 + 24; y < y1 - 10; y += 34) {
    k.add('window', G.cyl(R + 0.6, R + 0.6, 3, 48, true), mat([0, y, 0]));
    k.add('dark', G.cyl(R + 3.2, R + 3.2, 2.2, 48), mat([0, y - 5, 0]));
  }
}
function dish(k, p, R, tilt, yaw) {
  const m = mat(p, [tilt, yaw, 0]);
  k.add('hull', G.lathe([[0.5, 0], [R * 0.5, R * 0.08], [R, R * 0.3], [R * 1.02, R * 0.31]], 24), m);
  k.add('metal', G.torus(R * 1.01, R * 0.025, 6, 24), m.clone().multiply(mat([0, R * 0.31, 0], [Math.PI / 2, 0, 0])));
  // tripod feed-horn struts & secondary sub-reflector
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2;
    k.add('metal', G.cyl(R * 0.02, R * 0.02, R * 0.85, 6), m.clone().multiply(mat([Math.cos(a) * R * 0.38, R * 0.44, Math.sin(a) * R * 0.38], [Math.sin(a) * 0.42, 0, -Math.cos(a) * 0.42])));
  }
  k.add('dark', G.cyl(R * 0.14, R * 0.06, R * 0.16, 10), m.clone().multiply(mat([0, R * 0.7, 0])));
  k.add('foil', G.cyl(R * 0.18, R * 0.22, R * 0.35, 10), m.clone().multiply(mat([0, -R * 0.18, 0])));
  k.add('dark', G.box(R * 0.45, R * 0.22, R * 0.45), m.clone().multiply(mat([0, -R * 0.4, 0])));
}
function containers(k, r, p, yaw, nx, ny, nz) {
  const keys = ['hull', 'dark', 'gold', 'hazard', 'foil'];
  for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) {
    if (y > 0 && r() < 0.3) continue;
    const baseM = mat(p, [0, yaw, 0]).multiply(mat([(x - (nx - 1) / 2) * 12, y * 12, (z - (nz - 1) / 2) * 27]));
    const pick = r() < 0.78 ? (r() < 0.55 ? 0 : 1) : r() < 0.88 ? 2 : r() < 0.94 ? 3 : 4;
    k.add(keys[pick], G.box(10.6, 10.6, 25.4), baseM);
    // corner frame rails & twist-lock end bulkheads
    k.add('metal', G.box(11.1, 11.1, 1.4), baseM.clone().multiply(mat([0, 0, -12.3])));
    k.add('metal', G.box(11.1, 11.1, 1.4), baseM.clone().multiply(mat([0, 0, 12.3])));
  }
}
function arrayLights(k, from, to, n) {
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    k.add(i % 3 === 0 ? 'amber' : 'light', G.box(3, 3, 3), mat([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t]));
  }
}
// NASA-punk Kapton-wrapped cryogenic propellant tank farm with manifold pipes & cradle frame
function cryoTankCluster(k, r, p, yaw, scale = 1) {
  const m0 = mat(p, [0, yaw, 0]);
  const s = scale;
  k.add('dark', G.box(46 * s, 4 * s, 72 * s), m0.clone().multiply(mat([0, -16 * s, 0])));
  for (const sx of [-13 * s, 13 * s]) {
    for (const sz of [-20 * s, 0, 20 * s]) {
      k.add(r() < 0.7 ? 'foil' : 'hull', G.sphere(10.5 * s, 14, 10), m0.clone().multiply(mat([sx, 0, sz])));
      k.add('metal', G.torus(10.9 * s, 0.9 * s, 6, 16), m0.clone().multiply(mat([sx, 0, sz], [Math.PI / 2, 0, 0])));
      k.add('dark', G.cyl(1.4 * s, 1.8 * s, 16 * s, 6), m0.clone().multiply(mat([sx, -8 * s, sz])));
    }
    k.add('metal', G.cyl(1.6 * s, 1.6 * s, 56 * s, 8), m0.clone().multiply(mat([sx, 12 * s, 0], [Math.PI / 2, 0, 0])));
  }
  k.add('hazard', G.box(48 * s, 2.5 * s, 4 * s), m0.clone().multiply(mat([0, -13.5 * s, 35 * s])));
}
// Bolted industrial docking collar with clamp jaws, hazard bumper, and umbilical guide arms
function dockingCollar(k, p, rot, R = 48) {
  const m0 = mat(p, rot);
  k.add('dark', G.cyl(R, R * 1.06, 26, 24), m0);
  k.add('hazard', G.torus(R * 0.96, 3.2, 6, 24), m0.clone().multiply(mat([0, 14, 0], [Math.PI / 2, 0, 0])));
  k.add('metal', G.torus(R * 0.78, 2.2, 6, 24), m0.clone().multiply(mat([0, 16, 0], [Math.PI / 2, 0, 0])));
  k.add('hangar', G.cyl(R * 0.62, R * 0.62, 2, 16), m0.clone().multiply(mat([0, 12, 0])));
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    k.add('metal', G.box(6, 20, 10), m0.clone().multiply(mat([Math.cos(a) * (R + 2), 6, Math.sin(a) * (R + 2)], [0, -a, 0])));
    if (i % 2 === 0) k.add('amber', G.box(3, 3, 3), m0.clone().multiply(mat([Math.cos(a) * (R + 7), 15, Math.sin(a) * (R + 7)])));
  }
}
// Finned industrial thermal-rejection radiator array on a coolant manifold boom
function radiatorArray(k, p, yaw, w, h, panels = 4) {
  const m0 = mat(p, [0, yaw, 0]);
  k.add('metal', G.cyl(3.2, 3.2, w, 8), m0.clone().multiply(mat([0, 0, 0], [0, 0, Math.PI / 2])));
  k.add('dark', G.box(w, 6, 6), m0.clone().multiply(mat([0, 0, 0])));
  const pw = (w - 20) / panels;
  for (let i = 0; i < panels; i++) {
    const x = -w / 2 + 10 + (i + 0.5) * pw;
    k.add('hull', G.box(pw * 0.84, 2.2, h), m0.clone().multiply(mat([x, 0, 0])));
    k.add('metal', G.box(pw * 0.88, 3.4, 3), m0.clone().multiply(mat([x, 0, h * 0.48])));
    k.add('metal', G.box(pw * 0.88, 3.4, 3), m0.clone().multiply(mat([x, 0, -h * 0.48])));
    k.add('foil', G.box(6, 5, 10), m0.clone().multiply(mat([x, 0, 0])));
  }
}
// Lattice-braced orbital communications & telemetry spire
function commSpire(k, p, h = 160) {
  const m0 = mat(p);
  k.add('dark', G.cyl(10, 14, 18, 8), m0.clone().multiply(mat([0, 9, 0])));
  k.add('foil', G.box(16, 12, 16), m0.clone().multiply(mat([0, 22, 0])));
  k.add('metal', G.cyl(2.2, 4.2, h, 8), m0.clone().multiply(mat([0, 18 + h / 2, 0])));
  for (let f = 0.25; f <= 0.85; f += 0.2) {
    const y = 18 + h * f, s = 26 * (1 - f * 0.55);
    k.add('metal', G.box(s, 1.8, 1.8), m0.clone().multiply(mat([0, y, 0])));
    k.add('metal', G.box(1.8, 1.8, s), m0.clone().multiply(mat([0, y, 0])));
  }
  k.add('amber', G.box(3.5, 3.5, 3.5), m0.clone().multiply(mat([0, 18 + h + 2, 0])));
}
// Industrial cargo gantry crane with hazard-striped boom & hoist trolley
function cargoCrane(k, p, yaw, len = 120) {
  const m0 = mat(p, [0, yaw, 0]);
  k.add('dark', G.box(14, 62, 14), m0.clone().multiply(mat([0, 31, 0])));
  k.add('hazard', G.box(16, 8, len), m0.clone().multiply(mat([0, 62, len * 0.28])));
  k.add('metal', G.box(22, 10, 20), m0.clone().multiply(mat([0, 56, len * 0.42])));
  k.add('metal', G.cyl(1.4, 1.4, 34, 6), m0.clone().multiply(mat([0, 38, len * 0.42])));
  k.add('amber', G.box(4, 3, 4), m0.clone().multiply(mat([0, 67, len * 0.74])));
}

// ---------------------------------------------------------------- station
function buildStation(M) {
  const root = new THREE.Group();
  const k = new Kit();
  const r = rng(5);
  // central spine
  k.add('hull', G.cyl(70, 70, 640, 48), mat([0, 0, 0]));
  k.add('window', G.cyl(71, 71, 40, 48, true), mat([0, 160, 0]));
  k.add('window', G.cyl(71, 71, 40, 48, true), mat([0, -60, 0]));
  k.add('window', G.cyl(71, 71, 30, 48, true), mat([0, -200, 0]));
  for (const y of [-300, -240, -120, 0, 80, 230, 300]) k.add('dark', G.cyl(82, 82, 14, 48), mat([0, y, 0]));
  k.add('hull', G.cyl(40, 70, 90, 48), mat([0, 365, 0]));
  k.add('dark', G.cyl(110, 110, 30, 48), mat([0, 330, 0]));
  k.add('hull', G.cyl(70, 40, 90, 48), mat([0, -365, 0]));
  k.add('dark', G.cyl(20, 20, 260, 16), mat([0, 520, 0]));
  k.add('dark', G.cyl(4, 4, 200, 8), mat([0, 740, 0]));
  k.add('dark', G.sphere(30, 24, 16), mat([0, -420, 0]));
  // hub where spokes attach
  k.add('hull', G.cyl(120, 120, 70, 48), mat([0, 0, 0]));
  k.add('window', G.cyl(121, 121, 18, 48, true), mat([0, 0, 0]));
  // docking arms (4 horizontal)
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    const c = Math.cos(a), s = Math.sin(a);
    const L = 380;
    k.add('hull', G.rbox(70, 50, L, 6), mat([c * (L / 2 + 60), -230, s * (L / 2 + 60)], [0, Math.atan2(c, s), 0]));
    k.add('dark', G.box(74, 8, L - 30), mat([c * (L / 2 + 60), -200, s * (L / 2 + 60)], [0, Math.atan2(c, s), 0]));
    k.add('window', G.box(71, 10, L - 60), mat([c * (L / 2 + 60), -235, s * (L / 2 + 60)], [0, Math.atan2(c, s), 0]));
    // docking collar at end
    dockingCollar(k, [c * (L + 70), -230, s * (L + 70)], [Math.PI / 2, 0, -a + Math.PI / 2], 46);
  }
  // habitat ring (rotates)
  const ringK = new Kit();
  ringK.add('hull', G.torus(420, 34, 24, 160), mat([0, 0, 0], [Math.PI / 2, 0, 0]));
  ringK.add('window', G.torus(420, 34.6, 4, 160), mat([0, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 0.55]));
  ringK.add('dark', G.torus(420, 38, 8, 160), mat([0, 0, 0], [Math.PI / 2, 0, 0], [1.0, 1.0, 0.12]));
  ringK.add('metal', G.torus(384, 3.2, 6, 128), mat([0, 0, 0], [Math.PI / 2, 0, 0]));
  ringK.add('metal', G.torus(456, 3.2, 6, 128), mat([0, 0, 0], [Math.PI / 2, 0, 0]));
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    ringK.add('dark', G.cyl(9, 9, 300, 12), mat([Math.cos(a) * 270, 0, Math.sin(a) * 270], [0, -a, Math.PI / 2]));
    ringK.add('metal', G.cyl(3.2, 3.2, 290, 8), mat([Math.cos(a) * 270, 12, Math.sin(a) * 270], [0, -a, Math.PI / 2]));
    ringK.add('foil', G.cyl(17, 17, 36, 16), mat([Math.cos(a) * 140, 0, Math.sin(a) * 140], [0, -a, Math.PI / 2]));
    ringK.add('hull', G.rbox(60, 80, 90, 6), mat([Math.cos(a) * 420, 0, Math.sin(a) * 420], [0, -a, 0]));
    ringK.add('hazard', G.box(64, 5, 18), mat([Math.cos(a) * 420, 42, Math.sin(a) * 420], [0, -a, 0]));
    ringK.add('amber', G.box(4, 4, 4), mat([Math.cos(a) * 462, 0, Math.sin(a) * 462]));
  }
  for (let i = 0; i < 48; i++) {
    const a = (i + 0.5) / 48 * Math.PI * 2;
    ringK.add('dark', G.box(70, 6, 8), mat([Math.cos(a) * 420, 34, Math.sin(a) * 420], [0, -a, 0]));
    if (i % 8 !== 0) ringK.add('window', G.box(40, 2, 22), mat([Math.cos(a) * 420, 34.5, Math.sin(a) * 420], [0, -a + Math.PI / 2, 0]));
  }
  const ring = ringK.build(M, { uvTile: { hull: 40, dark: 30, hazard: 14, foil: 16, dockDeck: 42, dockWall: 30 } });
  ring.position.y = 120;
  root.add(ring);
  // solar arrays
  for (const side of [-1, 1]) {
    k.add('dark', G.box(900, 8, 8), mat([side * 520, 430, 0]));
    for (let j = 0; j < 5; j++) {
      const x = side * (200 + j * 150);
      k.add('solar', G.box(130, 2, 220), mat([x, 430, 120]));
      k.add('solar', G.box(130, 2, 220), mat([x, 430, -120]));
      k.add('metal', G.box(4, 4, 470), mat([x, 432, 0]));
    }
  }
  // finned thermal radiator arrays & Kapton propellant tank farms
  for (const a of [0, Math.PI]) {
    radiatorArray(k, [Math.cos(a) * 195, -110, Math.sin(a) * 195], -a + Math.PI / 2, 260, 165, 5);
    k.add('dark', G.box(10, 10, 90), mat([Math.cos(a) * 110, -110, Math.sin(a) * 110], [0, -a + Math.PI / 2, 0]));
  }
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    cryoTankCluster(k, r, [Math.cos(a) * 112, -310, Math.sin(a) * 112], -a, 0.9);
  }
  commSpire(k, [64, 345, 64], 150);
  commSpire(k, [-64, 345, -64], 130);
  // greebles on spine
  for (let i = 0; i < 160; i++) {
    const a = r() * Math.PI * 2, y = -300 + r() * 600;
    if (Math.abs(y) < 50) continue;
    const w = 8 + r() * 26, h = 6 + r() * 30, d = 6 + r() * 18;
    k.add(r() < 0.6 ? 'dark' : 'hull', G.box(w, h, d), mat([Math.cos(a) * (70 + d / 2), y, Math.sin(a) * (70 + d / 2)], [0, -a, 0]));
  }
  for (let i = 0; i < 18; i++) {
    const a = r() * Math.PI * 2, y = -280 + r() * 560;
    k.add('hull', G.sphere(14 + r() * 10, 16, 12), mat([Math.cos(a) * 92, y, Math.sin(a) * 92]));
  }
  // pipes running down the spine
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + 0.2;
    k.add('dark', G.cyl(3, 3, 560, 8), mat([Math.cos(a) * 76, 0, Math.sin(a) * 76]));
  }
  // antennae
  for (let i = 0; i < 6; i++) {
    const a = r() * Math.PI * 2;
    k.add('dark', G.cyl(1.5, 1.5, 120, 6), mat([Math.cos(a) * 60, 380 + r() * 40, Math.sin(a) * 60], [r() * 0.3, 0, r() * 0.3]));
  }
  k.add('dark', G.cyl(60, 4, 30, 32), mat([90, 470, 40], [0.6, 0, 0.4]));
  ribbedSection(k, 70, 20, 150, 24);
  ribbedSection(k, 70, -190, -70, 24, 0.13);
  k.add('hull', G.cyl(150, 130, 36, 48), mat([0, 270, 0]));
  k.add('window', G.cyl(150.6, 150.6, 8, 48, true), mat([0, 274, 0]));
  k.add('dark', G.cyl(156, 156, 6, 48), mat([0, 254, 0]));
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; k.add('dark', G.box(10, 30, 8), mat([Math.cos(a) * 146, 238, Math.sin(a) * 146], [0, -a, 0.5])); }
  dish(k, [130, 300, -60], 46, -0.7, 0.6);
  dish(k, [-120, 300, 70], 34, 0.8, -2.2);
  dish(k, [0, 410, -90], 26, -1.1, 0);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, c = Math.cos(a), s = Math.sin(a), yaw = Math.atan2(c, s);
    containers(k, r, [c * 260 - s * 52, -232, s * 260 + c * 52], yaw, 2, 2, 4);
    cargoCrane(k, [c * 300, -205, s * 300], yaw + Math.PI / 2, 115);
    arrayLights(k, [c * 110, -202, s * 110], [c * 430, -202, s * 430], 8);
  }
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + 0.3;
    k.add('foil', G.cyl(16, 16, 50, 16), mat([Math.cos(a) * 100, -290, Math.sin(a) * 100]));
    k.add('metal', G.sphere(16, 12, 8), mat([Math.cos(a) * 100, -265, Math.sin(a) * 100]));
  }
  const pods = [0, 1, 2, 3].map((i) => bayPod(k, Math.PI / 4 + i * Math.PI / 2, 478, -230, 220, 110, 340));
  const body = k.build(M, { uvTile: { hull: 40, dark: 30, window: 60, hazard: 14, foil: 16, dockDeck: 42, dockWall: 30 } });
  root.add(body);

  const beacons = [];
  const addBeacon = (p, color, size, phase, rate) => {
    const s = beaconSprite(color, size);
    s.position.copy(p);
    root.add(s);
    beacons.push({ s, phase, rate, base: size });
  };
  addBeacon(new THREE.Vector3(0, 842, 0), 0xff3020, 70, 0, 1.0);
  addBeacon(new THREE.Vector3(0, -455, 0), 0xff3020, 50, 0.5, 1.0);
  for (const side of [-1, 1]) addBeacon(new THREE.Vector3(side * 975, 430, 0), side < 0 ? 0xff2a1a : 0x20ff60, 50, 0.25, 0.8);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
  }
  root.userData = { ring, beacons, timed: [] };
  const adKit = new Kit();
  addBillboardGantry(adKit, root, addBeacon, [0, 310, 290], 0, 190, 92, 'helion', 0.0);
  addBillboardGantry(adKit, root, addBeacon, [0, 310, -290], Math.PI, 190, 92, 'refit', 0.45);
  root.add(adKit.build(M, { uvTile: { dark: 30, metal: 30 } }));
  // collision proxies (local space)
  const colliders = [];
  for (let y = -380; y <= 380; y += 60) colliders.push({ p: new THREE.Vector3(0, y, 0), r: 85 });
  for (let i = 0; i < 36; i++) {
    const a = i / 36 * Math.PI * 2;
    colliders.push({ p: new THREE.Vector3(Math.cos(a) * 420, 120, Math.sin(a) * 420), r: 48 });
  }
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    for (let d = 100; d <= 460; d += 45) colliders.push({ p: new THREE.Vector3(Math.cos(a) * d, -230, Math.sin(a) * d), r: 45 });
  }
  return { root, colliders, bays: finishPods(pods, addBeacon, colliders, root) };
}

// ---------------------------------------------------------------- high-tech orbital shipyard
function truss(k, key, a, b, w, seg) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const dir = new THREE.Vector3().subVectors(B, A);
  const len = dir.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize());
  const e = new THREE.Euler().setFromQuaternion(q);
  const mid = A.clone().add(B).multiplyScalar(0.5);
  const off = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const local = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(q).add(mid).toArray();
  for (const [x, y] of off) k.add(key, G.box(w * 0.08, w * 0.08, len), mat(local(x * w / 2, y * w / 2, 0), [e.x, e.y, e.z]));
  const n = Math.max(1, Math.round(len / seg));
  for (let i = 0; i <= n; i++) {
    const z = -len / 2 + i * len / n;
    k.add(key, G.box(w, w * 0.06, w * 0.06), mat(local(0, w / 2, z), [e.x, e.y, e.z]));
    k.add(key, G.box(w, w * 0.06, w * 0.06), mat(local(0, -w / 2, z), [e.x, e.y, e.z]));
    k.add(key, G.box(w * 0.06, w, w * 0.06), mat(local(w / 2, 0, z), [e.x, e.y, e.z]));
    k.add(key, G.box(w * 0.06, w, w * 0.06), mat(local(-w / 2, 0, z), [e.x, e.y, e.z]));
    if (i < n) {
      const dz = len / n;
      const diag = Math.hypot(w, dz);
      const ang = Math.atan2(w, dz);
      for (const sx of [1, -1]) {
        const qd = new THREE.Quaternion().setFromEuler(new THREE.Euler(sx * ang, 0, 0));
        const ed = new THREE.Euler().setFromQuaternion(q.clone().multiply(qd));
        k.add(key, G.box(w * 0.05, w * 0.05, diag), mat(local(sx * w / 2, 0, z + dz / 2), [ed.x, ed.y, ed.z]));
      }
    }
  }
}

function buildShipyard(M) {
  const root = new THREE.Group();
  const k = new Kit();
  const r = rng(808);
  const colliders = [];
  // command core
  k.add('hull', G.sphere(150, 48, 32), mat([0, 0, 0]));
  k.add('window', G.cyl(152, 152, 24, 48, true), mat([0, 0, 0]));
  k.add('window', G.cyl(128, 128, 16, 48, true), mat([0, 70, 0]));
  k.add('dark', G.cyl(160, 160, 12, 48), mat([0, -40, 0]));
  k.add('hull', G.cyl(42, 60, 320, 32), mat([0, 260, 0]));
  k.add('hull', G.cyl(60, 42, 300, 32), mat([0, -250, 0]));
  for (const y of [180, 260, 340, -200, -300]) k.add('dark', G.cyl(72, 72, 12, 32), mat([0, y, 0]));
  k.add('blue', G.cyl(62, 62, 6, 32, true), mat([0, 300, 0]));
  k.add('blue', G.cyl(62, 62, 6, 32, true), mat([0, -260, 0]));
  k.add('dark', G.cyl(10, 10, 240, 12), mat([0, 540, 0]));
  k.add('dark', G.cyl(120, 6, 40, 32), mat([0, 440, 0]));
  colliders.push({ p: new THREE.Vector3(0, 0, 0), r: 160 });
  for (let y = -380; y <= 420; y += 80) if (Math.abs(y) > 140) colliders.push({ p: new THREE.Vector3(0, y, 0), r: 70 });
  // static docking ring with spokes
  k.add('dark', G.torus(360, 18, 16, 128), mat([0, -120, 0], [Math.PI / 2, 0, 0]));
  k.add('blue', G.torus(360, 18.5, 3, 128), mat([0, -120, 0], [Math.PI / 2, 0, 0], [1, 1, 0.2]));
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    k.add('hull', G.cyl(8, 8, 260, 10), mat([Math.cos(a) * 220, -120, Math.sin(a) * 220], [0, -a, Math.PI / 2]));
    k.add('hull', G.rbox(50, 34, 60, 5), mat([Math.cos(a) * 360, -120, Math.sin(a) * 360], [0, -a, 0]));
    k.add('hangar', G.box(4, 18, 34), mat([Math.cos(a) * 386, -120, Math.sin(a) * 386], [0, -a, 0]));
    k.add('light', G.box(3, 3, 3), mat([Math.cos(a) * 390, -98, Math.sin(a) * 390]));
  }
  for (let i = 0; i < 32; i++) {
    const a = i / 32 * Math.PI * 2;
    colliders.push({ p: new THREE.Vector3(Math.cos(a) * 360, -120, Math.sin(a) * 360), r: 36 });
  }
  // construction gantries (two slips, one with a hull under construction)
  for (const side of [1, -1]) {
    const z0 = side * 120;
    const x0 = 200, x1 = 1150;
    for (const [dy, dz] of [[90, 90], [90, -90], [-90, 90], [-90, -90]]) truss(k, 'dark', [x0, dy, z0 + dz], [x1, dy, z0 + dz], 16, 60);
    for (let x = x0; x <= x1; x += 190) {
      truss(k, 'hull', [x, 90, z0 - 90], [x, 90, z0 + 90], 12, 45);
      truss(k, 'hull', [x, -90, z0 - 90], [x, -90, z0 + 90], 12, 45);
      truss(k, 'hull', [x, -90, z0 + 90], [x, 90, z0 + 90], 12, 45);
      truss(k, 'hull', [x, -90, z0 - 90], [x, 90, z0 - 90], 12, 45);
      k.add('light', G.box(6, 4, 6), mat([x, 96, z0 + 90]));
      k.add('light', G.box(6, 4, 6), mat([x, 96, z0 - 90]));
    }
    k.add('dark', G.box(80, 12, 200), mat([x1 + 20, 90, z0]));
    k.add('hull', G.rbox(60, 60, 60, 6), mat([x0 - 20, 0, z0]));
    for (let x = x0 + 40; x <= x1; x += 120) colliders.push({ p: new THREE.Vector3(x, 0, z0), r: 130 });
  }
  // hull under construction in the +Z slip: keel, ribs and partial plating
  const hz = 120;
  k.add('dark', G.box(560, 14, 18), mat([640, -30, hz]));
  for (let i = 0; i < 14; i++) {
    const x = 380 + i * 40;
    const s = 1 - Math.abs(i - 6) / 12;
    k.add('dark', G.torus(46 * s + 14, 3, 6, 24, Math.PI), mat([x, -30, hz], [0, Math.PI / 2, 0]));
    if (i > 3 && i < 11) k.add('hull', G.box(36, 4, 90 * s + 20), mat([x, 10 + 30 * s, hz]));
  }
  k.add('hull', G.rbox(150, 60, 110, 10), mat([440, -10, hz]));
  for (let i = 0; i < 6; i++) k.add('light', G.box(4, 2, 4), mat([440 + r() * 400, 60 + r() * 20, hz + (r() - 0.5) * 120]));
  // the -Z slip holds a finished frigate-sized hull with the cradle arms
  k.add('hull', G.rbox(220, 40, 70, 12), mat([700, 0, -hz]));
  k.add('accent' in M ? 'accent' : 'dark', G.rbox(224, 8, 72, 3), mat([700, 12, -hz]));
  k.add('dark', G.rbox(70, 30, 60, 6), mat([570, 0, -hz]));
  k.add('blue', G.cyl(14, 14, 2, 20), mat([590 - 112, 0, -hz + 18], [0, 0, Math.PI / 2]));
  k.add('blue', G.cyl(14, 14, 2, 20), mat([590 - 112, 0, -hz - 18], [0, 0, Math.PI / 2]));
  // radiator wings
  for (const side of [1, -1]) {
    k.add('dark', G.box(16, 16, 520), mat([-140, 200, side * 300]));
    for (let j = 0; j < 4; j++) k.add('solar', G.box(220, 2, 110), mat([-140, 200, side * (110 + j * 130)]));
  }
  // greebles on the core
  for (let i = 0; i < 120; i++) {
    const a = r() * Math.PI * 2, el = (r() - 0.5) * 2.2;
    const p = new THREE.Vector3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)).multiplyScalar(150);
    const w = 6 + r() * 18;
    const g = G.box(w, 4 + r() * 12, 4 + r() * 16);
    const m4 = new THREE.Matrix4().lookAt(p, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)).setPosition(p);
    k.add(r() < 0.5 ? 'dark' : 'hull', g, m4);
  }
  ribbedSection(k, 42, 150, 400, 20);
  dish(k, [80, 420, 0], 50, -0.6, 1.0);
  dish(k, [-70, -360, 40], 36, Math.PI - 0.5, 0.2);
  for (const side of [1, -1]) {
    for (let x = 300; x <= 1050; x += 250) {
      k.add('hazard', G.box(12, 10, 220), mat([x, 112, side * 120]));
      k.add('hull', G.rbox(24, 20, 24, 3), mat([x, 100, side * 120 + (x % 500 ? 40 : -50)]));
      k.add('metal', G.cyl(1.8, 1.8, 60, 6), mat([x, 70, side * 120 + (x % 500 ? 40 : -50)]));
      k.add('amber', G.box(4, 3, 4), mat([x, 40, side * 120 + (x % 500 ? 40 : -50)]));
    }
  }
  cryoTankCluster(k, r, [-140, -180, -160], 0.4, 1.15);
  cryoTankCluster(k, r, [-140, -180, 160], -0.4, 1.15);
  commSpire(k, [0, 460, 80], 170);
  commSpire(k, [-80, 420, -60], 140);
  containers(k, r, [0, -200, 260], 0, 3, 2, 3);
  const pods = [Math.PI / 2, Math.PI, Math.PI * 1.5].map((a) => bayPod(k, a, 396, -120, 220, 110, 320));
  root.add(k.build(M, { uvTile: { hull: 40, dark: 30, window: 60, hazard: 14, foil: 16, dockDeck: 42, dockWall: 30 } }));
  // rotating habitat ring
  const ringK = new Kit();
  ringK.add('hull', G.torus(560, 26, 20, 192), mat([0, 0, 0], [Math.PI / 2, 0, 0]));
  ringK.add('window', G.torus(560, 26.6, 4, 192), mat([0, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 0.55]));
  ringK.add('blue', G.torus(560, 29, 4, 192), mat([0, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 0.08]));
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4;
    ringK.add('dark', G.cyl(7, 7, 410, 10), mat([Math.cos(a) * 355, 0, Math.sin(a) * 355], [0, -a, Math.PI / 2]));
    ringK.add('hull', G.rbox(70, 60, 70, 6), mat([Math.cos(a) * 560, 0, Math.sin(a) * 560], [0, -a, 0]));
  }
  const ring = ringK.build(M, { uvTile: { hull: 40, dark: 30 } });
  ring.position.y = 120;
  ring.rotation.x = 0.0;
  root.add(ring);
  for (let i = 0; i < 48; i++) {
    const a = i / 48 * Math.PI * 2;
    colliders.push({ p: new THREE.Vector3(Math.cos(a) * 560, 120, Math.sin(a) * 560), r: 40 });
  }
  const beacons = [];
  const addBeacon = (p, color, size, phase, rate) => {
    const s = beaconSprite(color, size);
    s.position.copy(p);
    root.add(s);
    beacons.push({ s, phase, rate, base: size });
  };
  addBeacon(new THREE.Vector3(0, 665, 0), 0x40a0ff, 80, 0, 0.8);
  addBeacon(new THREE.Vector3(0, -410, 0), 0xff3020, 50, 0.5, 1.0);
  for (const side of [1, -1]) {
    addBeacon(new THREE.Vector3(1180, 100, side * 210), 0x40a0ff, 60, 0.2, 1.2);
    addBeacon(new THREE.Vector3(1180, -100, side * 30), 0xffffff, 40, 0.6, 1.2);
  }
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    addBeacon(new THREE.Vector3(Math.cos(a) * 392, -120, Math.sin(a) * 392), 0x80d0ff, 30, i / 8, 0.5);
  }
  root.userData = { ring, beacons, timed: [] };
  const adKit = new Kit();
  addBillboardGantry(adKit, root, addBeacon, [680, 240, 250], 0.2, 220, 105, 'caldera', 0.15);
  addBillboardGantry(adKit, root, addBeacon, [-260, 260, 310], -0.4, 190, 92, 'refit', 0.6);
  root.add(adKit.build(M, { uvTile: { dark: 30, metal: 30 } }));
  return { root, colliders, bays: finishPods(pods, addBeacon, colliders, root) };
}

// ---------------------------------------------------------------- stargate
function buildGate(M) {
  const root = new THREE.Group();
  const k = new Kit();
  const r = rng(912);
  k.add('hull', G.torus(420, 26, 20, 128), mat());
  k.add('dark', G.torus(450, 10, 8, 128), mat());
  k.add('dark', G.torus(392, 8, 8, 128), mat());
  // industrial coolant manifold pipes & armored clamping rings around the accelerator torus
  for (const z of [-40, 40]) k.add('metal', G.torus(412, 4.5, 8, 128), mat([0, 0, z]));
  for (const z of [-30, 30]) k.add('metal', G.torus(436, 4, 6, 128), mat([0, 0, z]));
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    k.add('hull', G.rbox(70, 90, 110, 8), mat([c * 425, s * 425, 0], [0, 0, a]));
    k.add('foil', G.box(22, 62, 74), mat([c * 452, s * 452, 0], [0, 0, a]));
    k.add('dark', G.box(30, 140, 30), mat([c * 470, s * 470, 0], [0, 0, a]));
    k.add('hazard', G.box(16, 46, 118), mat([c * 396, s * 396, 0], [0, 0, a]));
    k.add('blue', G.box(6, 30, 116), mat([c * 382, s * 382, 0], [0, 0, a]));
    // heavy radial stabilizer fins & forward approach pylons
    k.add('metal', G.box(64, 10, 26), mat([c * 505, s * 505, 0], [0, 0, a]));
    for (const sz of [-1, 1]) {
      k.add('dark', G.box(16, 22, 54), mat([c * 425, s * 425, sz * 76], [0, 0, a]));
      k.add('amber', G.box(4, 4, 4), mat([c * 425, s * 425, sz * 104], [0, 0, a]));
    }
  }
  for (let i = 0; i < 24; i++) {
    const a = (i + 0.5) / 24 * Math.PI * 2;
    k.add('dark', G.box(8, 60, 50), mat([Math.cos(a) * 448, Math.sin(a) * 448, 0], [0, 0, a]));
    k.add('metal', G.cyl(2.6, 2.6, 70, 6), mat([Math.cos(a) * 462, Math.sin(a) * 462, 0], [0, 0, a]));
    k.add(i % 2 ? 'amber' : 'light', G.box(4, 4, 4), mat([Math.cos(a) * 452, Math.sin(a) * 452, 30]));
  }
  dish(k, [90, -1160, 40], 44, Math.PI - 0.3, 0.5);
  dish(k, [-85, -1140, -35], 32, Math.PI - 0.4, -2.0);
  // heavy lattice support truss to control bunker
  truss(k, 'dark', [0, -455, 0], [0, -1040, 0], 44, 75);
  k.add('hull', G.rbox(168, 124, 168, 10), mat([0, -1100, 0]));
  k.add('window', G.box(170, 22, 170), mat([0, -1100, 0]));
  k.add('hazard', G.box(176, 8, 176), mat([0, -1036, 0]));
  cryoTankCluster(k, r, [120, -1100, 0], 0, 1.0);
  cryoTankCluster(k, r, [-120, -1100, 0], Math.PI, 1.0);
  radiatorArray(k, [0, -820, 0], 0, 320, 80, 6);
  commSpire(k, [64, -1036, 64], 120);
  root.add(k.build(M, { uvTile: { hull: 40, dark: 30, window: 60, hazard: 14, foil: 16, dockDeck: 42, dockWall: 30 } }));
  const horizon = new THREE.Mesh(new THREE.CircleGeometry(390, 96), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uBoost: { value: 0 } },
    vertexShader: `${LOGDEPTH_VERT_PARS} varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); ${LOGDEPTH_VERT} }`,
    fragmentShader: `${LOGDEPTH_FRAG_PARS} uniform float uTime, uBoost; varying vec2 vUv; ${NOISE}
      void main(){ ${LOGDEPTH_FRAG}
        vec2 p = vUv * 2.0 - 1.0; float r = length(p); float a = atan(p.y, p.x);
        float sw = fbm(vec3(cos(a) * 1.5, sin(a) * 1.5, r * 3.0 - uTime * 0.6) + vec3(0.0, 0.0, a * 0.3), 5);
        float edge = smoothstep(1.0, 0.85, r);
        float i = (0.15 + 0.5 * smoothstep(-0.2, 0.6, sw)) * edge * (0.3 + 0.7 * smoothstep(0.2, 1.0, r));
        vec3 c = mix(vec3(0.1, 0.4, 1.0), vec3(0.6, 0.9, 1.0), smoothstep(0.3, 0.8, sw));
        i = mix(i, edge * (0.6 + 0.6 * smoothstep(-0.2, 0.6, sw)), uBoost);
        gl_FragColor = vec4(c * i * (1.6 + uBoost * 2.4), 1.0); }`,
  }));
  root.add(horizon);
  const beacons = [];
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    const s = beaconSprite(0x80c0ff, 40);
    s.position.set(Math.cos(a) * 545, Math.sin(a) * 545, 0);
    root.add(s);
    beacons.push({ s, phase: i / 12, rate: 0.5, base: 40 });
  }
  root.userData = { horizon, beacons };
  const colliders = [];
  for (let i = 0; i < 40; i++) {
    const a = i / 40 * Math.PI * 2;
    colliders.push({ p: new THREE.Vector3(Math.cos(a) * 425, Math.sin(a) * 425, 0), r: 60 });
  }
  colliders.push({ p: new THREE.Vector3(0, -1100, 0), r: 120 });
  return { root, colliders };
}

// ---------------------------------------------------------------- pirate outpost (derelict structures)
function buildOutpost(M, seed = 77) {
  const root = new THREE.Group();
  const k = new Kit();
  const r = rng(seed);
  const colliders = [];
  for (let i = 0; i < 9; i++) {
    const p = new THREE.Vector3((r() - 0.5) * 1600, (r() - 0.5) * 500, (r() - 0.5) * 1600);
    const w = 80 + r() * 160, h = 50 + r() * 90, d = 120 + r() * 260;
    const rot = [r() * 0.6, r() * Math.PI, r() * 0.6];
    k.add('dark', G.rbox(w, h, d, 8), mat(p.toArray(), rot));
    k.add('rust', G.box(w + 6, h * 0.25, d * 0.7), mat(p.toArray(), rot));
    if (r() < 0.6) k.add('window', G.box(w + 2, 8, d * 0.9), mat([p.x, p.y + h * 0.3, p.z], rot));
    colliders.push({ p, r: Math.max(w, h, d) * 0.55 });
    // girders & salvaged pipes sticking out (half-finished pirate wreckage)
    for (let g = 0; g < 5; g++) {
      k.add(g % 2 ? 'metal' : 'dark', G.box(6, 6, 80 + r() * 160), mat([p.x + (r() - 0.5) * w, p.y + (r() - 0.5) * h, p.z + (r() - 0.5) * d], [r() * 3, r() * 3, r() * 3]));
    }
    if (r() < 0.55) k.add('hazard', G.box(w * 0.45, 8, 12), mat([p.x, p.y + h * 0.52, p.z], rot));
    if (r() < 0.45) k.add('foil', G.sphere(18 + r() * 14, 12, 8), mat([p.x + w * 0.48, p.y, p.z]));
  }
  // central tower with exposed scaffolding & jury-rigged dish
  k.add('rust', G.cyl(50, 70, 500, 12), mat([0, 0, 0]));
  k.add('dark', G.cyl(120, 120, 20, 12), mat([0, 200, 0]));
  k.add('hazard', G.torus(121, 3.5, 6, 16), mat([0, 211, 0], [Math.PI / 2, 0, 0]));
  truss(k, 'rust', [0, 210, 0], [18, 490, -12], 24, 65);
  dish(k, [-80, 240, 60], 36, -0.5, 2.0);
  colliders.push({ p: new THREE.Vector3(0, 0, 0), r: 80 }, { p: new THREE.Vector3(0, 200, 0), r: 120 }, { p: new THREE.Vector3(0, -200, 0), r: 80 });
  root.add(k.build(M, { uvTile: { dark: 30, rust: 30, window: 60, hazard: 14, foil: 16, dockDeck: 42, dockWall: 30 } }));
  const beacons = [];
  for (let i = 0; i < 6; i++) {
    const s = beaconSprite(0xff2010, 60);
    s.position.set((r() - 0.5) * 1200, (r() - 0.5) * 300, (r() - 0.5) * 1200);
    root.add(s);
    beacons.push({ s, phase: r(), rate: 1.4, base: 60 });
  }
  const top = beaconSprite(0xff2010, 90); top.position.set(0, 552, 0); root.add(top);
  beacons.push({ s: top, phase: 0, rate: 0.7, base: 90 });
  root.userData = { beacons };
  return { root, colliders };
}

// ---------------------------------------------------------------- planetary spaceports (local +Y is the surface normal)
function beaconAdder(root, beacons) {
  return (p, color, size, phase, rate) => {
    const s = beaconSprite(color, size);
    s.position.copy(p);
    root.add(s);
    beacons.push({ s, phase, rate, base: size });
  };
}
function landingPad(k, x, z, R, key = 'hull') {
  k.add('dark', G.cyl(R + 8, R + 12, 14, 32), mat([x, -2, z]));
  k.add(key, G.cyl(R, R, 4, 32), mat([x, 6, z]));
  k.add('hazard', G.torus(R * 0.96, 2.2, 4, 32), mat([x, 8.1, z], [Math.PI / 2, 0, 0]));
  k.add('amber', G.torus(R * 0.82, 0.9, 4, 48), mat([x, 8.2, z], [Math.PI / 2, 0, 0]));
  k.add('hangar', G.box(R * 0.9, 0.4, 3), mat([x, 8.3, z]));
  k.add('hangar', G.box(3, 0.4, R * 0.9), mat([x, 8.3, z]));
  // 4 perimeter floodlight stanchions + umbilical fuel tower
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    const px = x + Math.cos(a) * (R + 7), pz = z + Math.sin(a) * (R + 7);
    k.add('metal', G.cyl(1.4, 1.8, 22, 6), mat([px, 16, pz]));
    k.add('dark', G.box(6, 3, 4), mat([px, 27, pz], [0.35, -a + Math.PI / 2, 0]));
    k.add('amber', G.box(4.5, 1.6, 1.5), mat([px - Math.cos(a) * 2, 26, pz - Math.sin(a) * 2], [0.35, -a + Math.PI / 2, 0]));
  }
  k.add('dark', G.box(8, 26, 8), mat([x + R + 12, 18, z]));
  k.add('foil', G.cyl(4.5, 4.5, 18, 10), mat([x + R + 22, 14, z]));
}
function buildSpaceport(M, style, seed) {
  const root = new THREE.Group();
  const k = new Kit();
  const r = rng(seed);
  const beacons = [];
  const addBeacon = beaconAdder(root, beacons);
  const floating = style === 'aerostat';
  const pirate = style === 'haven';
  const metal = pirate ? 'rust' : 'hull';
  if (floating) {
    // a lift-envelope platform riding the upper cloud deck
    k.add('hull', G.cyl(460, 420, 26, 48), mat([0, -14, 0]));
    k.add('dark', G.lathe([[420, 0], [400, -60], [320, -150], [180, -220], [40, -250], [0, -252]], 48), mat([0, -26, 0]));
    k.add('window', G.cyl(462, 462, 8, 48, true), mat([0, -12, 0]));
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      k.add('dark', G.cyl(10, 6, 260, 8), mat([Math.cos(a) * 300, -170, Math.sin(a) * 300], [0, 0, 0]));
      k.add('hull', G.sphere(55, 20, 14), mat([Math.cos(a) * 300, -310, Math.sin(a) * 300]));
      addBeacon(new THREE.Vector3(Math.cos(a) * 470, 0, Math.sin(a) * 470), i % 2 ? 0xffe0a0 : 0xff4030, 30, i / 8, 0.8);
    }
  } else {
    // apron slab, sunk into the terrain so it never floats
    k.add('dark', G.cyl(520, 560, 60, 48), mat([0, -32, 0]));
    k.add(metal, G.cyl(500, 520, 4, 48), mat([0, 0, 0]));
    for (let i = 0; i < 6; i++) k.add('hangar', G.box(900, 0.4, 2), mat([0, 2.3, -300 + i * 120]));
  }
  landingPad(k, 0, 0, 90, metal);
  const side = [];
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + 0.6;
    side.push([Math.cos(a) * 290, Math.sin(a) * 290]);
    landingPad(k, side[i][0], side[i][1], 55, metal);
  }
  // control tower
  const tx = -230, tz = 230;
  k.add(metal, G.cyl(18, 26, 150, 16), mat([tx, 75, tz]));
  k.add('dark', G.cyl(44, 34, 26, 16), mat([tx, 160, tz]));
  k.add('window', G.cyl(45, 35, 10, 16, true), mat([tx, 162, tz]));
  k.add('dark', G.cyl(2, 2, 70, 6), mat([tx, 208, tz]));
  addBeacon(new THREE.Vector3(tx, 246, tz), 0xff3020, 40, 0, 1.0);
  // terminal and hangars
  k.add(metal, G.rbox(260, 50, 90, 8), mat([220, 25, 210], [0, -0.7, 0]));
  k.add('window', G.box(262, 8, 80), mat([220, 30, 210], [0, -0.7, 0]));
  for (const [x, z] of [[300, -120], [-330, -60]]) {
    k.add(metal, G.cyl(60, 60, 140, 24, false), mat([x, 20, z], [Math.PI / 2, 0, 0], [1, 1, 0.6]));
    k.add('dark', G.box(110, 70, 6), mat([x, 30, z + 44]));
    k.add('hangar', G.box(80, 40, 2), mat([x, 28, z + 47]));
  }
  // settlement around the port
  const ring0 = floating ? 380 : 600, ring1 = floating ? 440 : 1400;
  const n = floating ? 18 : pirate ? 46 : 70;
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = ring0 + r() * (ring1 - ring0);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const sink = d * d / 120000 + 20;
    if (style === 'city') {
      const w = 40 + r() * 70, h = 60 + r() * (d < 900 ? 320 : 160);
      k.add(r() < 0.5 ? 'hull' : 'dark', G.box(w, h + sink, w * (0.6 + r() * 0.6)), mat([x, (h - sink) / 2, z], [0, a, 0]));
      k.add('window', G.box(w + 1, h * 0.7, w * 0.4), mat([x, h * 0.45, z], [0, a, 0]));
      if (r() < 0.3) addBeacon(new THREE.Vector3(x, h + 6, z), 0xff3020, 18, r(), 0.7);
    } else if (style === 'colony') {
      const R = 30 + r() * 60;
      k.add(r() < 0.6 ? 'hull' : 'dark', G.sphere(R, 24, 12), mat([x, -R * 0.15, z], [0, 0, 0], [1, 0.7, 1]));
      k.add('window', G.cyl(R * 1.01, R * 1.01, 6, 24, true), mat([x, R * 0.15, z]));
      if (i % 4 === 0) k.add('dark', G.box(8, 8, d * 0.5), mat([x * 0.7, 2, z * 0.7], [0, -a + Math.PI / 2, 0]));
    } else if (style === 'mining') {
      if (i % 3 === 0) {
        k.add('rust', G.box(10, 140, 10), mat([x - 18, 70, z]));
        k.add('rust', G.box(10, 140, 10), mat([x + 18, 70, z]));
        k.add('dark', G.box(60, 10, 14), mat([x, 138, z]));
        k.add('dark', G.cyl(16, 16, 6, 16), mat([x, 146, z], [Math.PI / 2, 0, 0]));
      } else if (i % 3 === 1) {
        k.add('hull', G.cyl(26, 26, 90 + sink, 16), mat([x, (90 - sink) / 2, z]));
        k.add('dark', G.cyl(28, 28, 6, 16), mat([x, 90, z]));
      } else k.add('rust', G.box(16, 10, 300), mat([x, 30, z], [0.12, a, 0]));
    } else if (style === 'company') {
      // identical factory halls, stacks, cooling towers and worker blocks
      const t = i % 4;
      if (t === 0) {
        const w = 80 + r() * 60, l = 160 + r() * 120, h = 40 + r() * 20;
        k.add('dark', G.box(w, h + sink, l), mat([x, (h - sink) / 2, z], [0, a, 0]));
        k.add('window', G.box(w + 1, 6, l * 0.9), mat([x, h * 0.6, z], [0, a, 0]));
        for (let j = 0; j < 4; j++) k.add('hull', G.box(w * 0.9, 10, 14), mat([x, h + 4, z], [0, a, 0]).multiply(mat([0, 0, -l * 0.35 + j * l * 0.23], [0.5, 0, 0])));
        const sh = 140 + r() * 80;
        k.add('hull', G.cyl(6, 10, sh + sink, 10), mat([x, (sh - sink) / 2, z]));
        k.add('gold', G.cyl(10.5, 10.5, 8, 10), mat([x, sh - 12, z]));
        addBeacon(new THREE.Vector3(x, sh + 6, z), 0xff3020, 20, r(), 0.6);
      } else if (t === 1) {
        k.add('hull', G.cyl(46, 70, 170 + sink, 24), mat([x, (170 - sink) / 2, z]));
        k.add('dark', G.cyl(44, 44, 2, 24), mat([x, 171, z]));
      } else {
        const h = 70 + (i % 3) * 20;
        k.add(t === 2 ? 'hull' : 'dark', G.box(36, h + sink, 36), mat([x, (h - sink) / 2, z], [0, a, 0]));
        k.add('window', G.box(37, h * 0.7, 30), mat([x, h * 0.45, z], [0, a, 0]));
      }
    } else if (style === 'haven') {
      const w = 30 + r() * 60, h = 20 + r() * 60;
      k.add(r() < 0.5 ? 'rust' : 'dark', G.box(w, h + sink, w * (0.5 + r())), mat([x, (h - sink) / 2, z], [r() * 0.2, a, r() * 0.2]));
      if (r() < 0.4) k.add('window', G.box(w + 1, 5, w * 0.3), mat([x, h * 0.6, z], [0, a, 0]));
      if (r() < 0.2) addBeacon(new THREE.Vector3(x, h + 8, z), 0xff2010, 26, r(), 1.4);
      if (r() < 0.15) k.add('dark', G.box(6, 6, 120), mat([x, h, z], [r() * 2, r() * 3, r()]));
    } else {
      const w = 30 + r() * 30;
      k.add('hull', G.rbox(w, 24, w * 1.4, 4), mat([x, 12, z], [0, a, 0]));
      k.add('window', G.box(w + 1, 5, w * 1.2), mat([x, 14, z], [0, a, 0]));
    }
  }
  // approach light column above the main pad, chasing upwards
  const col = pirate ? 0xff5020 : style === 'company' ? 0xffc040 : 0x9fd0ff;
  for (let i = 0; i < 8; i++) addBeacon(new THREE.Vector3(0, 220 + i * 170, 0), col, 34 + i * 6, -i * 0.1, 0.9);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; addBeacon(new THREE.Vector3(Math.cos(a) * 96, 12, Math.sin(a) * 96), pirate ? 0xff3010 : 0xffe0a0, 16, i / 8, 1.2); }
  // tactile port infrastructure: fuel tank farm, cargo crane & telemetry spire
  cryoTankCluster(k, r, [-240, 18, -220], 0.5, 0.95);
  cargoCrane(k, [160, 2, -210], 0.8, 110);
  commSpire(k, [tx + 38, 8, tz - 34], 130);
  root.add(k.build(M, { uvTile: { hull: 40, dark: 30, rust: 30, window: 60, hazard: 14, foil: 16, dockDeck: 42, dockWall: 30 } }));
  root.userData = { beacons };
  const bays = [{ pos: new THREE.Vector3(0, 9, 0), dir: new THREE.Vector3(0, 1, 0), fwd: new THREE.Vector3(0, 0, 1), depth: 0, h: 0, pad: true },
    ...side.map(([x, z]) => ({ pos: new THREE.Vector3(x, 9, z), dir: new THREE.Vector3(0, 1, 0), fwd: new THREE.Vector3(-x, 0, -z).normalize(), depth: 0, h: 0, pad: true }))];
  return { root, colliders: [], bays };
}

// ---------------------------------------------------------------- civilian habitat: twin counter-rotating wheels on a long axle
function buildHabitat(M, seed) {
  const root = new THREE.Group();
  const k = new Kit();
  const r = rng(seed);
  k.add('hull', G.cyl(46, 46, 900, 32), mat([0, 0, 0]));
  k.add('window', G.cyl(47, 47, 600, 32, true), mat([0, 0, 0], [0, 0, 0], [1, 1, 1]));
  for (const y of [-450, 450]) k.add('dark', G.cyl(70, 46, 60, 32), mat([0, y + Math.sign(y) * 20, 0]));
  k.add('hull', G.cyl(90, 90, 120, 32), mat([0, -330, 0]));
  for (let i = 0; i < 120; i++) {
    const a = r() * Math.PI * 2, y = -420 + r() * 840;
    k.add(r() < 0.6 ? 'dark' : 'hull', G.box(8 + r() * 20, 6 + r() * 24, 6 + r() * 12), mat([Math.cos(a) * 50, y, Math.sin(a) * 50], [0, -a, 0]));
  }
  for (const side of [-1, 1]) {
    k.add('dark', G.box(700, 6, 6), mat([side * 380, 380, 0]));
    for (let j = 0; j < 4; j++) k.add('solar', G.box(150, 2, 260), mat([side * (140 + j * 160), 380, 0]));
  }
  ribbedSection(k, 46, -280, -150, 20);
  ribbedSection(k, 46, 150, 280, 20, 0.15);
  dish(k, [60, 470, 0], 40, -0.5, 1.2);
  dish(k, [-50, -470, 30], 30, Math.PI - 0.6, 0.4);
  commSpire(k, [-50, 460, -40], 140);
  cryoTankCluster(k, r, [96, -210, 0], 0, 0.95);
  cryoTankCluster(k, r, [-96, -210, 0], Math.PI, 0.95);
  radiatorArray(k, [0, -100, 150], 0, 210, 90, 4);
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; containers(k, r, [Math.cos(a) * 80, 40 + i * 30, Math.sin(a) * 80], -a, 1, 2, 2); }
  const pods = [0, 1, 2].map((i) => bayPod(k, i * Math.PI * 2 / 3 + 0.3, 150, -330, 200, 100, 300));
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + 0.3;
    k.add('hull', G.rbox(70, 50, 70, 6), mat([Math.cos(a) * 115, -330, Math.sin(a) * 115], [0, Math.atan2(Math.cos(a), Math.sin(a)), 0]));
  }
  root.add(k.build(M, { uvTile: { hull: 40, dark: 30, window: 60, hazard: 14, foil: 16, dockDeck: 42, dockWall: 30 } }));
  const ringK = new Kit();
  for (const y of [120, 300]) {
    ringK.add('hull', G.torus(520, 36, 16, 96), mat([0, y, 0], [Math.PI / 2, 0, 0]));
    ringK.add('window', G.torus(520, 37, 6, 96), mat([0, y, 0], [Math.PI / 2, 0, 0], [1, 1, 0.3]));
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      ringK.add('dark', G.cyl(8, 8, 470, 10), mat([Math.cos(a) * 285, y, Math.sin(a) * 285], [0, -a, Math.PI / 2]));
    }
  }
  const ring = ringK.build(M, { uvTile: { hull: 50, dark: 30, window: 80 } });
  root.add(ring);
  const beacons = [];
  const addBeacon = beaconAdder(root, beacons);
  addBeacon(new THREE.Vector3(0, 520, 0), 0xff3020, 60, 0, 1.0);
  addBeacon(new THREE.Vector3(0, -510, 0), 0xff3020, 50, 0.5, 1.0);
  root.userData = { ring, beacons, timed: [] };
  const adKit = new Kit();
  addBillboardGantry(adKit, root, addBeacon, [0, 420, 230], 0, 180, 88, 'transit', 0.25);
  root.add(adKit.build(M, { uvTile: { dark: 30, metal: 30 } }));
  const colliders = [];
  for (let y = -450; y <= 450; y += 60) colliders.push({ p: new THREE.Vector3(0, y, 0), r: 60 });
  for (const y of [120, 300]) for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; colliders.push({ p: new THREE.Vector3(Math.cos(a) * 520, y, Math.sin(a) * 520), r: 40 }); }
  return { root, colliders, bays: finishPods(pods, addBeacon, colliders, root) };
}

// ---------------------------------------------------------------- Combine tower: a tapering corporate spire on a docking podium
function buildTower(M, seed) {
  const root = new THREE.Group();
  const k = new Kit();
  const r = rng(seed);
  k.add('dark', G.cyl(160, 190, 260, 8), mat([0, -60, 0]));
  k.add('gold', G.cyl(166, 166, 10, 8), mat([0, 64, 0]));
  const floors = 14;
  for (let i = 0; i < floors; i++) {
    const rad = 120 - i * 5, y = 70 + i * 90;
    k.add(i % 4 === 3 ? 'dark' : 'hull', G.cyl(rad - 4, rad, 84, 8), mat([0, y + 42, 0]));
    k.add('window', G.cyl(rad - 1.5, rad + 0.5, 30, 8, true), mat([0, y + 50, 0]));
  }
  const topY = 70 + floors * 90;
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 8;
    k.add('gold', G.box(14, 1000, 50), mat([Math.cos(a) * 125, 620, Math.sin(a) * 125], [0, Math.PI / 2 - a, 0]));
  }
  k.add('dark', G.cyl(40, 60, 140, 8), mat([0, topY + 70, 0]));
  k.add('gold', G.cyl(4, 14, 260, 8), mat([0, topY + 270, 0]));
  k.add('gold', G.torus(280, 9, 6, 64), mat([0, 900, 0], [Math.PI / 2, 0, 0]));
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2;
    k.add('dark', G.box(170, 6, 6), mat([Math.cos(a) * 190, 900, Math.sin(a) * 190], [0, -a, 0]));
  }
  for (let i = 0; i < 40; i++) {
    const a = r() * Math.PI * 2, y = 100 + r() * 1100;
    k.add('dark', G.box(10 + r() * 16, 8 + r() * 20, 8), mat([Math.cos(a) * 118, y, Math.sin(a) * 118], [0, -a, 0]));
  }
  for (let i = 0; i < floors; i++) {
    const rad = 120 - i * 5, y = 70 + i * 90;
    for (let j = 0; j < 8; j++) { const a = j / 8 * Math.PI * 2 + Math.PI / 8; k.add('dark', G.box(6, 84, 10), mat([Math.cos(a) * (rad - 2), y + 42, Math.sin(a) * (rad - 2)], [0, Math.PI / 2 - a, 0])); }
    if (i % 4 === 3) k.add('gold', G.cyl(rad + 3, rad + 3, 4, 8), mat([0, y + 86, 0]));
  }
  k.add('hull', G.cyl(170, 170, 30, 8), mat([0, 560, 0]));
  k.add('window', G.cyl(171, 171, 12, 8, true), mat([0, 562, 0]));
  k.add('gold', G.cyl(174, 174, 4, 8), mat([0, 578, 0]));
  dish(k, [70, topY + 150, 0], 30, -0.6, 1.4);
  dish(k, [-60, topY + 110, 40], 22, -0.8, -1.8);
  commSpire(k, [0, topY + 140, 55], 150);
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + 0.5 + Math.PI / 3;
    containers(k, r, [Math.cos(a) * 200, 80, Math.sin(a) * 200], -a, 2, 2, 2);
    cargoCrane(k, [Math.cos(a) * 165, 68, Math.sin(a) * 165], -a, 95);
  }
  const pods = [0, 1, 2].map((i) => bayPod(k, i * Math.PI * 2 / 3 + 0.5, 190, -60, 200, 100, 300));
  root.add(k.build(M, { uvTile: { hull: 40, dark: 30, window: 60, hazard: 14, foil: 16, dockDeck: 42, dockWall: 30 } }));
  const beacons = [];
  const addBeacon = beaconAdder(root, beacons);
  addBeacon(new THREE.Vector3(0, topY + 410, 0), 0xffc040, 90, 0, 0.6);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; addBeacon(new THREE.Vector3(Math.cos(a) * 280, 900, Math.sin(a) * 280), 0xffb020, 40, i / 8, 1.0); }
  root.userData = { beacons, timed: [] };
  const adKit = new Kit();
  addBillboardGantry(adKit, root, addBeacon, [0, 340, 240], 0, 185, 90, 'helion', 0.35);
  root.add(adKit.build(M, { uvTile: { dark: 30, metal: 30 } }));
  const colliders = [{ p: new THREE.Vector3(0, -60, 0), r: 190 }];
  for (let y = 100; y <= topY + 300; y += 70) colliders.push({ p: new THREE.Vector3(0, y, 0), r: Math.max(60, 130 - (y / 90) * 5) });
  for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; colliders.push({ p: new THREE.Vector3(Math.cos(a) * 280, 900, Math.sin(a) * 280), r: 24 }); }
  return { root, colliders, bays: finishPods(pods, addBeacon, colliders, root) };
}

// ---------------------------------------------------------------- pirate station: hollowed asteroid lashed with scrap hulls
function buildDen(M, seed) {
  const root = new THREE.Group();
  const k = new Kit();
  const r = rng(seed);
  const rock = new THREE.IcosahedronGeometry(260, 2);
  const pa = rock.attributes.position;
  for (let i = 0; i < pa.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(pa, i); v.multiplyScalar(0.8 + 0.35 * Math.abs(Math.sin(v.x * 0.02) * Math.cos(v.z * 0.017 + v.y * 0.01))); pa.setXYZ(i, v.x, v.y, v.z); }
  rock.computeVertexNormals();
  k.add('dark', rock, mat([0, 120, 0], [0, 0, 0], [1.2, 0.9, 1.1]));
  for (let i = 0; i < 14; i++) {
    const a = r() * Math.PI * 2, y = -40 + r() * 340, d = 230 + r() * 90;
    const w = 50 + r() * 90, h = 30 + r() * 60, l = 120 + r() * 200;
    k.add(r() < 0.5 ? 'rust' : 'dark', G.rbox(w, h, l, 6), mat([Math.cos(a) * d, y, Math.sin(a) * d], [r() * 0.5, -a, r() * 0.4]));
    if (r() < 0.6) k.add('window', G.box(w + 2, 6, l * 0.8), mat([Math.cos(a) * d, y + h * 0.25, Math.sin(a) * d], [r() * 0.5, -a, r() * 0.4]));
    for (let g = 0; g < 3; g++) k.add('dark', G.box(5, 5, 60 + r() * 140), mat([Math.cos(a) * (d + 40), y + (r() - 0.5) * 60, Math.sin(a) * (d + 40)], [r() * 3, r() * 3, r() * 3]));
  }
  k.add('rust', G.cyl(30, 40, 420, 10), mat([0, 380, 0], [0.1, 0, 0.08]));
  k.add('dark', G.cyl(90, 90, 14, 10), mat([10, 560, 30]));
  k.add('dark', G.cyl(3, 3, 260, 6), mat([10, 700, 30]));
  for (let i = 0; i < 10; i++) {
    const a = r() * Math.PI * 2;
    k.add('dark', G.cyl(3, 3, 200 + r() * 200, 6), mat([Math.cos(a) * 200, 260 + r() * 80, Math.sin(a) * 200], [r() * 0.6 - 0.3, 0, r() * 0.6 - 0.3]));
  }
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 + 0.4;
    const p = [Math.cos(a) * 300, 300 + r() * 60, Math.sin(a) * 300];
    k.add('rust', G.cyl(26, 34, 30, 10), mat(p));
    k.add('dark', G.box(10, 10, 70), mat([p[0], p[1] + 24, p[2]], [0.3, -a + Math.PI / 2, 0]));
  }
  containers(k, r, [0, 380, 220], 0.4, 3, 2, 2);
  containers(k, r, [-200, 260, -160], 1.9, 2, 3, 2);
  cryoTankCluster(k, r, [210, 220, -120], 0.9, 0.95);
  cargoCrane(k, [-140, 330, 170], 2.2, 110);
  truss(k, 'rust', [0, 350, 0], [10, 560, 30], 26, 55);
  dish(k, [-120, 470, 60], 50, -0.4, 2.2);
  const pods = [0, 1, 2].map((i) => bayPod(k, i * Math.PI * 2 / 3, 280, -60, 200, 100, 300));
  root.add(k.build(M, { uvTile: { dark: 30, rust: 30, window: 60, hull: 40, hazard: 14, foil: 16, dockDeck: 42, dockWall: 30 } }));
  const beacons = [];
  const addBeacon = beaconAdder(root, beacons);
  addBeacon(new THREE.Vector3(10, 835, 30), 0xff2010, 90, 0, 0.7);
  for (let i = 0; i < 6; i++) addBeacon(new THREE.Vector3((r() - 0.5) * 700, r() * 400, (r() - 0.5) * 700), 0xff2010, 50, r(), 1.4);
  root.userData = { beacons };
  const colliders = [{ p: new THREE.Vector3(0, 120, 0), r: 300 }];
  for (let y = 200; y <= 560; y += 60) colliders.push({ p: new THREE.Vector3(0, y, 0), r: 50 });
  return { root, colliders, bays: finishPods(pods, addBeacon, colliders, root) };
}

// ---------------------------------------------------------------- asteroids
function makeAsteroidGeometries(count, detail) {
  const simplex = new SimplexNoise({ random: rng(1234) });
  const geos = [];
  const r = rng(42);
  for (let g = 0; g < count; g++) {
    let geo = new THREE.IcosahedronGeometry(1, detail);
    geo.deleteAttribute('normal'); geo.deleteAttribute('uv');
    geo = mergeVertices(geo);
    const pos = geo.attributes.position;
    const sx = 0.7 + r() * 0.6, sy = 0.6 + r() * 0.5, sz = 0.8 + r() * 0.6;
    const o = r() * 100;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      let d = 1 + 0.32 * simplex.noise3d(v.x * 1.1 + o, v.y * 1.1, v.z * 1.1)
        + 0.14 * simplex.noise3d(v.x * 2.6, v.y * 2.6 + o, v.z * 2.6)
        + 0.05 * simplex.noise3d(v.x * 6, v.y * 6, v.z * 6 + o)
        + 0.02 * simplex.noise3d(v.x * 14 + o, v.y * 14, v.z * 14);
      // craters
      for (let c = 0; c < 5; c++) {
        const cx = Math.sin(o + c * 7.1), cy = Math.cos(o * 1.3 + c * 3.7), cz = Math.sin(o * 0.7 + c * 5.3);
        const cl = Math.hypot(cx, cy, cz);
        const dd = v.distanceTo(new THREE.Vector3(cx / cl, cy / cl, cz / cl));
        if (dd < 0.45) d -= 0.08 * Math.cos(dd / 0.45 * Math.PI / 2) ** 2;
      }
      v.multiplyScalar(d);
      pos.setXYZ(i, v.x * sx, v.y * sy, v.z * sz);
    }
    geo.computeVertexNormals();
    boxUV(geo, 0.7);
    geo.computeBoundingSphere();
    geos.push(geo);
  }
  return geos;
}

function buildAsteroidField(center, env, count, spread, seed, tint, SM = null) {
  const r = rng(seed);
  const maps = rockMaps(seed, 512, tint);
  const material = new THREE.MeshStandardMaterial({ map: maps.map, normalMap: maps.normalMap, roughnessMap: maps.roughnessMap, normalScale: new THREE.Vector2(1.75, 1.75), roughness: 0.96, metalness: 0.06, envMap: env, envMapIntensity: 0.16 });
  material.userData.ownMaps = true;
  const { hi, lo } = sharedRockGeos();
  const per = Math.ceil(count / hi.length);
  const group = new THREE.Group();
  const rocks = [];
  const mk = (g) => {
    const m = new THREE.InstancedMesh(g, material, per);
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.count = 0;
    group.add(m);
    return m;
  };
  const meshes = hi.map((g, i) => ({ hi: mk(g), lo: mk(lo[i]) }));
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < count; i++) {
    let p;
    for (;;) {
      p = new THREE.Vector3((r() * 2 - 1) * spread[0], (r() * 2 - 1) * spread[1], (r() * 2 - 1) * spread[2]);
      const l = Math.hypot(p.x / spread[0], p.y / spread[1], p.z / spread[2]);
      if (l > 1 || p.length() < 1800) continue;
      if (r() > 1.15 - l * 0.6) continue;
      break;
    }
    const size = 25 + Math.pow(r(), 3.2) * 520;
    e.set(r() * 6, r() * 6, r() * 6);
    q.setFromEuler(e);
    const axis = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
    rocks.push({ set: meshes[i % hi.length], pos: p.add(center), q: q.clone(), axis, spin: (r() - 0.5) * 0.04 / Math.sqrt(size / 50), size, radius: size * 0.92, on: true, ord: i / count });
  }
  const m4 = new THREE.Matrix4(), sc = new THREE.Vector3(), dq = new THREE.Quaternion();
  const update = (dt, focus) => {
    for (const s of meshes) s.hi.count = s.lo.count = 0;
    for (const k of rocks) {
      k.on = k.ord < ROCK_Q.belt;
      if (!k.on) continue;
      dq.setFromAxisAngle(k.axis, k.spin * dt);
      k.q.premultiply(dq);
      sc.setScalar(k.size);
      m4.compose(k.pos, k.q, sc);
      const near = focus && focus.distanceTo(k.pos) < (k.size * 14 + 900) * ROCK_Q.lod;
      const m = near ? k.set.hi : k.set.lo;
      m.setMatrixAt(m.count++, m4);
    }
    for (const s of meshes) { s.hi.instanceMatrix.needsUpdate = true; s.lo.instanceMatrix.needsUpdate = true; }
  };
  update(0, null);
  // industrial mining/navigation marker buoys along the belt perimeter
  const beacons = [];
  if (SM) {
    const bk = new Kit();
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * Math.PI * 2 + seed * 0.37;
      const bx = center.x + Math.cos(a) * 1450, by = center.y + (r() - 0.5) * 420, bz = center.z + Math.sin(a) * 1450;
      bk.add('dark', G.cyl(10, 12, 36, 8), mat([bx, by, bz]));
      bk.add('hazard', G.cyl(11.5, 11.5, 8, 8), mat([bx, by + 10, bz]));
      bk.add('foil', G.box(16, 14, 16), mat([bx, by - 22, bz]));
      bk.add('metal', G.cyl(1.4, 2.2, 70, 6), mat([bx, by + 50, bz]));
      bk.add('solar', G.box(46, 1.5, 14), mat([bx, by + 4, bz], [0.25, a, 0]));
      const s = beaconSprite(0xffaa30, 52);
      s.position.set(bx, by + 88, bz);
      group.add(s);
      beacons.push({ s, phase: i * 0.25, rate: 0.9, base: 52 });
    }
    group.add(bk.build(SM, { uvTile: { dark: 20, hazard: 10, foil: 10 } }));
  }
  return { group, rocks, update, beacons };
}

// ---------------------------------------------------------------- dust
function makeDust() {
  const N = 1400;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 6), col = new Float32Array(N * 6);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  const seeds = [];
  const r = rng(3);
  for (let i = 0; i < N; i++) seeds.push(new THREE.Vector3(r(), r(), r()));
  const BOX = 500;
  const tmp = new THREE.Vector3(), tail = new THREE.Vector3();
  let n = N;
  const setCount = (f) => { n = Math.round(N * f); geo.setDrawRange(0, n * 2); };
  const update = (camPos, vel) => {
    const sp = vel.length();
    tail.copy(vel).multiplyScalar(-Math.min(0.06, 25 / Math.max(sp, 1)));
    if (tail.length() < 0.25) tail.set(0, 0.25, 0);
    for (let i = 0; i < n; i++) {
      const s = seeds[i];
      tmp.set(
        (((s.x * BOX - camPos.x) % BOX) + BOX) % BOX - BOX / 2,
        (((s.y * BOX - camPos.y) % BOX) + BOX) % BOX - BOX / 2,
        (((s.z * BOX - camPos.z) % BOX) + BOX) % BOX - BOX / 2,
      );
      const fade = Math.max(0, 1 - tmp.length() / (BOX * 0.5));
      const b = fade * fade * 0.5;
      tmp.add(camPos);
      pos[i * 6] = tmp.x; pos[i * 6 + 1] = tmp.y; pos[i * 6 + 2] = tmp.z;
      pos[i * 6 + 3] = tmp.x + tail.x; pos[i * 6 + 4] = tmp.y + tail.y; pos[i * 6 + 5] = tmp.z + tail.z;
      col[i * 6] = col[i * 6 + 1] = col[i * 6 + 2] = b * 0.8;
      col[i * 6 + 3] = col[i * 6 + 4] = col[i * 6 + 5] = 0;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  };
  return { lines, update, setCount };
}

// ---------------------------------------------------------------- warp tunnel
function makeWarpTunnel() {
  const N = 900;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 6), col = new Float32Array(N * 6);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  lines.frustumCulled = false;
  lines.visible = false;
  const r = rng(8);
  const parts = [];
  for (let i = 0; i < N; i++) {
    const a = r() * Math.PI * 2, rad = 30 + Math.pow(r(), 0.6) * 400;
    parts.push({ x: Math.cos(a) * rad, y: Math.sin(a) * rad, z: (r() * 2 - 1) * 3000, len: 100 + r() * 500, c: 0.5 + r() * 0.5 });
  }
  // lines are built in a local frame where -Z is the travel direction
  const update = (dt, intensity, speed) => {
    lines.visible = intensity > 0.01;
    if (!lines.visible) return;
    for (let i = 0; i < N; i++) {
      const p = parts[i];
      p.z += speed * dt;
      if (p.z > 3000) p.z -= 6000;
      const L = p.len * intensity * 2;
      pos[i * 6] = p.x; pos[i * 6 + 1] = p.y; pos[i * 6 + 2] = p.z;
      pos[i * 6 + 3] = p.x; pos[i * 6 + 4] = p.y; pos[i * 6 + 5] = p.z - L;
      const fade = intensity * Math.max(0, 1 - Math.abs(p.z) / 3000);
      col[i * 6] = 0.5 * p.c * fade; col[i * 6 + 1] = 0.75 * p.c * fade; col[i * 6 + 2] = 1.6 * p.c * fade;
      col[i * 6 + 3] = col[i * 6 + 4] = col[i * 6 + 5] = 0;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  };
  return { lines, update };
}

// ---------------------------------------------------------------- world assembly
let rockGeos = null;
// near rocks use the detailed mesh, distant ones a low-poly copy of the same shape
const sharedRockGeos = () => rockGeos || (rockGeos = { hi: makeAsteroidGeometries(5, 5), lo: makeAsteroidGeometries(5, 2) });
const ROCK_Q = { belt: 1, lod: 1 };

export function buildWorld(renderer, scene, skySize = 512) {
  // sky is baked to a cubemap per system; the PMREM env is re-rendered into the same target so materials keep their reference
  const cubeOpts = { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter };
  let cube = new THREE.WebGLCubeRenderTarget(skySize, cubeOpts);
  const envCube = new THREE.WebGLCubeRenderTarget(256, cubeOpts);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envTarget = bakeSky(renderer, cube, envCube, pmrem, null);
  const env = envTarget.texture;

  const sky = makeSky();
  scene.add(sky);
  const stars = makeStars();
  scene.add(stars);

  const sun = new THREE.DirectionalLight(0xe6edf5, 2.55);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera;
  sc.left = -180; sc.right = 180; sc.top = 180; sc.bottom = -180; sc.near = 10; sc.far = 3000;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.08;
  scene.add(sun, sun.target);
  const bounce = new THREE.DirectionalLight(0x8ea4be, 0.08);
  scene.add(bounce, bounce.target);
  scene.add(new THREE.AmbientLight(0x323a46, 0.09));

  const SM = stationMaterials(env);
  const rustMaps = hullMaps({ seed: 31, base: [88, 56, 42], accent: [150, 42, 24], accentChance: 0.09, darkChance: 0.25, wear: 1.0, rust: 0.92, normalStrength: 3.2 });
  SM.rust = untile(new THREE.MeshStandardMaterial({ map: rustMaps.map, normalMap: rustMaps.normalMap, normalScale: new THREE.Vector2(0.55, 0.55), roughnessMap: rustMaps.roughnessMap, metalness: 0.16, roughness: 0.94, envMap: env, envMapIntensity: 0.12 }), rustMaps);
  const keepMats = new Set(Object.values(SM));

  const dust = makeDust();
  scene.add(dust.lines);
  const warp = makeWarpTunnel();
  scene.add(warp.lines);

  const structures = [], rocks = [], bodies = [], spinners = [], fields = [], beaconSets = [], timed = [], clouds = [];
  let cloudsOn = true;
  const docks = {};
  let sys = null, time = 0;

  function clearSystem() {
    if (!sys) return;
    scene.remove(sys);
    const keepGeo = new Set([...sharedRockGeos().hi, ...sharedRockGeos().lo]);
    sys.traverse((o) => {
      if (o.geometry && !keepGeo.has(o.geometry)) o.geometry.dispose();
      if (o.material && !keepMats.has(o.material)) {
        if (o.material.userData.ownMaps) for (const k of ['map', 'normalMap', 'roughnessMap']) o.material[k]?.dispose();
        o.material.dispose();
      }
    });
    sys = null;
  }

  function load(def, explored) {
    clearSystem();
    sys = new THREE.Group();
    scene.add(sys);
    for (const a of [structures, rocks, bodies, spinners, fields, beaconSets, timed, clouds, LOCATIONS]) a.length = 0;
    for (const k of Object.keys(docks)) delete docks[k];

    const st = def.starInfo;
    SUN_DIR.copy(def.sunDir);
    SUN_COL.setRGB(...st.color);
    SKY_U.uSunSize.value = st.size;
    SKY_U.uNebDir.value.set(...def.sky.dir).normalize();
    SKY_U.uNeb1.value.setRGB(...def.sky.c1);
    SKY_U.uNeb2.value.setRGB(...def.sky.c2);
    SKY_U.uNeb3.value.setRGB(...def.sky.c3);
    SKY_U.uNebAmt.value = def.sky.amt;
    envTarget = bakeSky(renderer, cube, envCube, pmrem, envTarget);
    sun.color.setRGB(...st.color).lerp(new THREE.Color(0xeef4fa), 0.28);
    sun.intensity = st.light * 1.24;

    const planetLocs = [], planetMeshes = [], noSpin = new Set();
    for (const P of def.planets) {
      const seg = P.moon ? [128, 64] : P.type === 'gas' ? [160, 80] : [224, 112];
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(P.radius, seg[0], seg[1]), makePlanetMaterial(P));
      mesh.position.copy(P.pos);
      mesh.rotation.z = P.type === 'gas' ? 0.06 : 0.35;
      sys.add(mesh);
      planetMeshes.push(mesh);
      timed.push(mesh.material);
      spinners.push({ o: mesh, s: P.type === 'gas' ? 0.003 : 0.0012 });
      if (P.clouds) {
        const cl = new THREE.Mesh(new THREE.SphereGeometry(P.radius * 1.006, 160, 80), makeClouds(P.radius * 1.006));
        cl.position.copy(P.pos);
        cl.rotation.z = 0.35;
        cl.visible = cloudsOn;
        clouds.push(cl);
        sys.add(cl);
        timed.push(cl.material);
        spinners.push({ o: cl, s: 0.0016 });
      }
      if (P.atmo) {
        const at = new THREE.Mesh(new THREE.SphereGeometry(P.radius * 1.045, 96, 48), makeAtmosphere(P.pos, P.radius, P.radius * 1.045, P.atmo));
        at.position.copy(P.pos);
        sys.add(at);
      }
      if (P.ring) sys.add(makeRing(P));
      bodies.push({ pos: P.pos, radius: P.radius });
      planetLocs.push({ id: `planet-${planetLocs.length}`, name: P.name, type: P.moon ? 'Moon' : `Planet (${P.label})`, pos: P.pos, arrive: P.radius + (P.type === 'gas' ? 20000 : 9000), icon: P.moon ? 'moon' : 'planet', obj: mesh, hasRing: !!P.ring, planetType: P.type });
    }
    bounce.position.copy(def.planets[0].pos).normalize().multiplyScalar(1000);

    const LOC_TYPE = { station: 'Station', shipyard: 'Station (High-Tech)', habitat: 'Habitat Station', den: 'Pirate Station', port: 'Spaceport', tower: 'Combine Tower' };
    const PORT_TYPE = { city: 'City Spaceport', colony: 'Colony Landing Field', mining: 'Mining Outpost', aerostat: 'Cloud-city Aerostat', haven: 'Pirate Haven', company: 'Company Town' };
    def.stations.forEach((S, si) => {
      const b = S.kind === 'shipyard' ? buildShipyard(SM) : S.kind === 'habitat' ? buildHabitat(SM, 300 + si) : S.kind === 'den' ? buildDen(SM, 400 + si) : S.kind === 'tower' ? buildTower(SM, 600 + si) : S.kind === 'port' ? buildSpaceport(SM, S.style, 500 + si * 7) : buildStation(SM);
      b.root.position.copy(S.pos);
      if (S.up) {
        b.root.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), S.up);
        b.root.rotateY(S.rot);
        noSpin.add(S.planet);
      } else b.root.rotation.y = S.rot;
      sys.add(b.root);
      const loc = { id: S.id, name: S.name, type: S.kind === 'port' ? PORT_TYPE[S.style] : LOC_TYPE[S.kind], pos: S.pos, arrive: S.kind === 'port' ? 2600 : S.kind === 'shipyard' ? 3000 : 3200, icon: S.kind, dock: S.dock, yard: S.yard || null, paint: !!S.paint, kind: S.kind, style: S.style || S.kind, up: S.up || null, obj: b.root };
      structures.push({ obj: b.root, colliders: b.colliders, loc });
      if (b.root.userData.ring) spinners.push({ o: b.root.userData.ring, s: S.kind === 'shipyard' ? -0.025 : 0.03 });
      if (b.root.userData.timed?.length) timed.push(...b.root.userData.timed);
      beaconSets.push(b.root.userData.beacons);
      docks[S.id] = { root: b.root, bays: b.bays };
      LOCATIONS.push(loc);
    });
    // planets hosting surface ports stop spinning so the port stays put on the terrain
    for (const [i, m] of planetMeshes.entries()) if (noSpin.has(i) && def.planets[i].type !== 'gas') { const k = spinners.findIndex((x) => x.o === m); if (k >= 0) spinners.splice(k, 1); }
    def.belts.forEach((B, i) => {
      const f = buildAsteroidField(B.pos, env, B.count, B.spread, B.seed, B.tint, SM);
      sys.add(f.group);
      fields.push({ f, pos: B.pos });
      rocks.push(...f.rocks);
      if (f.beacons?.length) beaconSets.push(f.beacons);
      LOCATIONS.push({ id: `belt-${i}`, name: B.name, type: 'Asteroid Belt', pos: B.pos, arrive: 1500, icon: 'belt', isBelt: true });
    });
    def.outposts.forEach((O, i) => {
      const b = buildOutpost(SM, 77 + i * 13);
      b.root.position.copy(O.pos);
      sys.add(b.root);
      const loc = { id: `outpost-${i}`, name: O.name, type: 'Pirate Outpost', pos: O.pos, arrive: 6000, icon: 'outpost', obj: b.root };
      structures.push({ obj: b.root, colliders: b.colliders, loc });
      beaconSets.push(b.root.userData.beacons);
      if (O.rocks) {
        const f = buildAsteroidField(O.pos, env, 120, [8000, 3000, 8000], 202 + i, [92, 80, 72]);
        sys.add(f.group);
        fields.push({ f, pos: O.pos });
        rocks.push(...f.rocks);
      }
      LOCATIONS.push(loc);
    });
    for (const J of def.jumps) {
      const b = buildGate(SM);
      b.root.position.copy(J.pos);
      b.root.lookAt(0, 0, 0);
      sys.add(b.root);
      const loc = { id: `jump-${J.to}`, name: `Jump Gate (${explored.has(J.to) ? SYSTEMS[J.to].name : 'Uncharted'})`, type: 'Jump Gate', pos: J.pos, arrive: 2200, icon: 'gate', jump: J.to, horizon: b.root.userData.horizon.material.uniforms.uBoost, obj: b.root };
      structures.push({ obj: b.root, colliders: b.colliders, loc });
      beaconSets.push(b.root.userData.beacons);
      timed.push(b.root.userData.horizon.material);
      LOCATIONS.push(loc);
    }
    LOCATIONS.push(...planetLocs);
  }

  const _wp = new THREE.Vector3();
  const worldColliders = [];

  return {
    env, sun, sky, stars, docks, rocks, bodies, dust, warp, structures, load,
    setQuality(q) {
      GFX_U.uDetail.value = q.detail;
      cloudsOn = q.clouds;
      for (const c of clouds) c.visible = cloudsOn;
      ROCK_Q.belt = q.belt; ROCK_Q.lod = q.rockLod;
      for (const f of fields) f.f.update(0, null);
      dust.setCount(q.dust);
      stars.geometry.setDrawRange(0, Math.round(stars.geometry.attributes.position.count * q.stars));
      sun.shadow.mapSize.set(q.shadow || 512, q.shadow || 512);
      sun.castShadow = q.shadow > 0;
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      if (cube.width !== q.sky) {
        cube.dispose();
        cube = new THREE.WebGLCubeRenderTarget(q.sky, cubeOpts);
        envTarget = bakeSky(renderer, cube, envCube, pmrem, envTarget);
      }
    },
    // rename jump gates once their destination is charted
    chart(id) { const l = LOCATIONS.find((x) => x.jump === id); if (l) l.name = `Jump Gate (${SYSTEMS[id].name})`; },
    update(dt, camera, focus) {
      time += dt;
      sky.position.copy(camera.position);
      stars.position.copy(camera.position);
      for (const s of spinners) s.o.rotation.y += dt * s.s;
      for (const m of timed) m.uniforms.uTime.value = time;
      for (const set of beaconSets) {
        for (const b of set) b.s.material.opacity = b.rate === 0 ? 1 : (Math.sin((time * b.rate + b.phase) * Math.PI * 2) > 0.6 ? 1 : 0.08);
      }
      // asteroids only need animating when near
      for (const f of fields) if (focus.distanceTo(f.pos) < 40000) f.f.update(dt, camera.position);
      // shadow frustum follows the focus
      sun.target.position.copy(focus);
      sun.position.copy(focus).addScaledVector(SUN_DIR, 1500);
    },
    // world-space collision spheres near a point
    collidersNear(p, range) {
      worldColliders.length = 0;
      for (const s of structures) {
        if (s.obj.position.distanceTo(p) > range + 2500) continue;
        s.obj.updateMatrixWorld();
        for (const c of s.colliders) {
          _wp.copy(c.p).applyMatrix4(s.obj.matrixWorld);
          if (_wp.distanceTo(p) < range + c.r) worldColliders.push({ p: _wp.clone(), r: c.r });
        }
      }
      for (const k of rocks) {
        if (k.on && k.pos.distanceTo(p) < range + k.radius) worldColliders.push({ p: k.pos, r: k.radius });
      }
      return worldColliders;
    },
  };
}
