import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ShipKit as Kit, G, mat } from './geo.js';
import { hullMaps, rng, glowTexture, engineCoreTexture, untile } from './textures.js';
import { LOGDEPTH_VERT_PARS, LOGDEPTH_VERT, LOGDEPTH_FRAG_PARS, LOGDEPTH_FRAG } from './shaders.js';

// Ships face +Z, up is +Y. Port (left) is +X.

const glow = glowTexture(128, 2.0);
const liveryCache = {};
const painted = [];
let PAINT = null, pinnedM = null;
export function withPaint(paint, fn) {
  PAINT = paint;
  try { return fn(); } finally { PAINT = null; }
}
export function pinLivery(M) { pinnedM = M; }

export function livery(name, env) {
  const key = PAINT ? `${name}|${PAINT.join('|')}` : name;
  if (liveryCache[key]) return liveryCache[key];
  const L0 = {
    player: { base: [150, 154, 158], accent: [154, 86, 46], second: [38, 41, 46], eng: [0.58, 0.74, 0.94], labels: ['UNS', 'VALKYRIE', 'FA-31', 'NO STEP', 'RCS', '0731', 'DANGER'], seed: 3, wear: 0.42, stripes: [0.3, 0.045, 0.028, 0.006] },
    pirate: { base: [68, 66, 64], accent: [126, 48, 40], second: [26, 26, 28], eng: [0.95, 0.48, 0.24], labels: ['XX', 'KILL', 'CR-9', '666', 'RCS'], seed: 9, wear: 0.85, rust: 0.9, stripes: [0.1, 0.055, 0, 0] },
    cruiser: { base: [84, 76, 70], accent: [130, 48, 40], second: [30, 28, 28], eng: [0.95, 0.44, 0.22], labels: ['CORSAIR', 'BAY', 'C-01', 'HAZARD'], seed: 13, wear: 1.0, rust: 1.0, stripes: [-0.2, 0.06, 0, 0] },
    hauler: { base: [132, 124, 102], accent: [58, 74, 94], second: [46, 48, 52], eng: [0.62, 0.76, 0.92], labels: ['KALTOS LOG.', 'CARGO', 'H-220', 'HEAVY'], seed: 17, wear: 0.65, stripes: [0, 0.065, 0, 0.008] },
    kestrel: { base: [70, 74, 80], accent: [68, 114, 124], second: [26, 28, 32], eng: [0.6, 0.8, 0.95], labels: ['KESTREL', 'K-7', 'NO STEP', 'RCS', '0117'], seed: 41, wear: 0.35, stripes: [0.45, 0.028, 0.018, 0.005] },
    warden: { base: [104, 108, 112], accent: [152, 126, 56], second: [38, 40, 44], eng: [0.55, 0.72, 0.92], labels: ['WARDEN', 'DD-4', 'HAZARD', '0442', 'RCS'], seed: 51, wear: 0.55, stripes: [0.2, 0.05, 0, 0.008] },
    paladin: { base: [158, 162, 166], accent: [56, 78, 116], second: [46, 50, 56], eng: [0.58, 0.76, 0.94], labels: ['PALADIN', 'BC-1', 'HELION YARDS', 'DANGER', 'VENT'], seed: 61, wear: 0.25, stripes: [0.35, 0.045, 0.025, 0.006] },
    mantis: { base: [86, 92, 80], accent: [142, 76, 46], second: [34, 36, 34], eng: [0.92, 0.68, 0.38], labels: ['MANTIS', 'GS-9', 'NO STEP', 'HAZARD', '0912'], seed: 81, wear: 0.55, stripes: [0.25, 0.045, 0.025, 0] },
    corvid: { base: [44, 47, 53], accent: [84, 78, 104], second: [20, 22, 26], eng: [0.72, 0.66, 0.92], labels: ['CORVID', 'X-2', 'RCS', '0023'], seed: 91, wear: 0.2, stripes: [0.5, 0.025, 0.014, 0] },
    bastion: { base: [94, 98, 104], accent: [134, 62, 48], second: [38, 40, 44], eng: [0.58, 0.74, 0.92], labels: ['BASTION', 'CA-6', 'HELION YARDS', 'DANGER', 'BAY 2'], seed: 101, wear: 0.5, stripes: [0.15, 0.055, 0, 0.009] },
    hornet: { base: [136, 140, 144], accent: [156, 130, 52], second: [32, 34, 38], eng: [0.6, 0.76, 0.94], labels: ['HORNET', 'F-3', 'RCS', 'NO STEP', '0303'], seed: 111, wear: 0.45, stripes: [0.4, 0.045, 0.025, 0.006] },
    wisp: { base: [148, 152, 156], accent: [68, 114, 86], second: [40, 44, 48], eng: [0.6, 0.82, 0.94], labels: ['WISP', 'SCOUT', 'PF-2', 'SENSOR', 'RCS'], seed: 121, wear: 0.3, stripes: [0.3, 0.035, 0.02, 0] },
    mule: { base: [128, 118, 96], accent: [54, 68, 86], second: [46, 46, 46], eng: [0.92, 0.72, 0.44], labels: ['MULE', 'CARGO', 'LF-40', 'HEAVY', 'NO STEP'], seed: 131, wear: 0.75, stripes: [0, 0.06, 0, 0.008] },
    atlas: { base: [196, 122, 40], accent: [60, 64, 70], second: [44, 44, 46], eng: [0.9, 0.75, 0.5], labels: ['ATLAS', 'BULK', 'AT-900', 'HAZARD', 'CARGO'], seed: 141, wear: 0.7, stripes: [0.6, 0.05, 0, 0.01] },
    aurora: { base: [236, 236, 232], accent: [30, 120, 190], second: [70, 74, 80], eng: [0.55, 0.8, 1.0], labels: ['AURORA', 'STARLINES', 'DECK 4', 'EXIT'], seed: 151, wear: 0.08, stripes: [0.5, 0.06, 0, 0.012] },
    sabre: { base: [96, 104, 112], accent: [200, 40, 40], second: [32, 34, 38], eng: [0.55, 0.75, 1.0], labels: ['SABRE', 'CL-3', 'DANGER', 'RCS'], seed: 161, wear: 0.4, stripes: [0.35, 0.04, 0.025, 0.008] },
    sovereign: { base: [150, 154, 160], accent: [40, 58, 98], second: [44, 46, 52], pin: [206, 166, 64], eng: [0.55, 0.75, 1.0], labels: ['SOVEREIGN', 'BB-1', 'HELION YARDS', 'DANGER', 'VENT'], seed: 171, wear: 0.35, stripes: [0.25, 0.06, 0.03, 0.007] },
    leviathan: { base: [58, 60, 66], accent: [200, 30, 30], second: [24, 24, 28], eng: [0.7, 0.6, 1.0], labels: ['LEVIATHAN', 'DN-0', 'HELION YARDS', 'DANGER', 'RADIATION'], seed: 181, wear: 0.3, stripes: [0.3, 0.05, 0, 0.01] },
    cutlass: { base: [88, 82, 74], accent: [214, 160, 30], second: [26, 24, 22], eng: [1.0, 0.5, 0.22], labels: ['CUTLASS', 'XX', 'SCRAP', '13', 'NO STEP'], seed: 191, wear: 1.0, rust: 1.0, stripes: [0.2, 0.06, 0, 0] },
    reaver: { base: [40, 40, 42], accent: [190, 24, 20], second: [16, 16, 18], eng: [1.0, 0.36, 0.16], labels: ['REAVER', 'BLOOD', 'R-66', 'RAM', 'HAZARD'], seed: 201, wear: 0.9, rust: 0.7, stripes: [0.3, 0.05, 0.04, 0] },
    ravager: { base: [70, 62, 56], accent: [150, 120, 96], second: [22, 20, 20], eng: [1.0, 0.32, 0.14], labels: ['RAVAGER', 'WARLORD', 'CLAN', 'KILL', 'HAZARD', '0666'], seed: 211, wear: 1.0, rust: 0.9, stripes: [0, 0.08, 0, 0] },
    combine: { base: [58, 62, 66], accent: [148, 124, 52], second: [26, 26, 28], eng: [0.92, 0.76, 0.44], labels: ['VANTA', 'COMBINE', 'PROPERTY OF VANTA', 'ASSET 00417', 'COMPLY', 'UNIT'], seed: 221, wear: 0.2, stripes: [0, 0, 0, 0] },
    talon: { base: [86, 92, 102], accent: [236, 130, 24], second: [26, 28, 32], eng: [0.6, 0.8, 1.0], labels: ['TALON', 'SF-5', 'NO STEP', 'RCS', '0505'], seed: 231, wear: 0.3, stripes: [0.35, 0.04, 0.025, 0.007] },
    courier: { base: [226, 222, 210], accent: [196, 40, 44], second: [54, 56, 60], eng: [0.6, 0.85, 1.0], labels: ['COURIER', 'EXPRESS', 'PR-12', 'PRIORITY', 'RCS'], seed: 241, wear: 0.2, stripes: [0.4, 0.05, 0.03, 0.008] },
    vanguard: { base: [104, 110, 100], accent: [228, 228, 222], second: [36, 38, 36], eng: [0.5, 0.72, 1.0], labels: ['VANGUARD', 'FF-8', 'HELION YARDS', 'HAZARD', 'RCS'], seed: 251, wear: 0.45, stripes: [0.2, 0.06, 0, 0.01] },
    monarch: { base: [240, 238, 232], accent: [168, 132, 58], second: [60, 54, 50], pin: [40, 40, 46], eng: [0.7, 0.8, 1.0], labels: ['MONARCH', 'PRIVATE', 'Y-1', 'SUITE 1', 'EXIT'], seed: 261, wear: 0.04, stripes: [0.3, 0.035, 0.022, 0.006] },
    jackal: { base: [92, 86, 70], accent: [210, 96, 24], second: [28, 26, 22], eng: [1.0, 0.48, 0.2], labels: ['JACKAL', 'XX', 'SCRAP', '77', 'KILL'], seed: 271, wear: 1.0, rust: 1.0, stripes: [0.1, 0.07, 0, 0] },
    tern: { base: [210, 214, 218], accent: [40, 120, 200], second: [44, 48, 54], eng: [0.6, 0.82, 1.0], labels: ['TERN', 'SH-2', 'NO STEP', 'PAX', '0212'], seed: 281, wear: 0.2, stripes: [0.3, 0.05, 0.02, 0.006] },
    ox: { base: [150, 140, 122], accent: [214, 164, 40], second: [50, 48, 44], eng: [0.55, 0.75, 1.0], labels: ['OX', 'HH-9', 'CARGO', 'NO STEP', 'HEAVY LOAD'], seed: 291, wear: 0.5, stripes: [0.2, 0.06, 0.03, 0] },
    harbinger: { base: [74, 82, 94], accent: [44, 96, 176], second: [24, 26, 30], pin: [220, 224, 230], eng: [0.5, 0.75, 1.0], labels: ['HARBINGER', 'DD-4', 'HELION YARDS', 'DANGER', 'RCS'], seed: 301, wear: 0.25, stripes: [0.4, 0.05, 0.03, 0.008] },
    buccaneer: { base: [96, 72, 54], accent: [196, 44, 30], second: [34, 28, 24], eng: [1.0, 0.42, 0.18], labels: ['BUCCANEER', 'XX', 'BOARD', '31', 'HAZARD'], seed: 311, wear: 1.0, rust: 0.9, stripes: [0.25, 0.07, 0.035, 0] },
    lancer: { base: [196, 200, 206], accent: [30, 70, 150], second: [28, 30, 34], eng: [0.6, 0.85, 1.0], labels: ['LANCER', 'IF-1', 'NO STEP', 'RCS', '0101'], seed: 321, wear: 0.2, stripes: [0.45, 0.03, 0.02, 0.006] },
    hyena: { base: [80, 84, 62], accent: [220, 190, 40], second: [26, 26, 20], eng: [1.0, 0.5, 0.2], labels: ['HYENA', 'XX', 'SCRAP', '09', 'KILL'], seed: 331, wear: 1.0, rust: 0.9, stripes: [0.3, 0.06, 0, 0] },
    heron: { base: [230, 232, 228], accent: [30, 150, 140], second: [56, 60, 64], eng: [0.6, 0.9, 1.0], labels: ['HERON', 'SURVEY', 'SV-3', 'SENSOR', 'RCS'], seed: 341, wear: 0.15, stripes: [0.35, 0.045, 0.025, 0.006] },
    caravel: { base: [120, 92, 70], accent: [226, 214, 190], second: [44, 38, 34], eng: [1.0, 0.8, 0.5], labels: ['CARAVEL', 'TRADER', 'TR-6', 'CARGO', 'DECK 2'], seed: 351, wear: 0.45, stripes: [0.45, 0.06, 0.03, 0.01] },
    citadel: { base: [110, 116, 124], accent: [34, 48, 86], second: [36, 38, 44], pin: [214, 176, 70], eng: [0.55, 0.75, 1.0], labels: ['CITADEL', 'BC-2', 'HELION YARDS', 'DANGER', 'VENT', 'RADIATION'], seed: 361, wear: 0.3, stripes: [0.3, 0.06, 0.03, 0.007] },
    vulture: { base: [60, 56, 52], accent: [200, 110, 30], second: [22, 20, 18], eng: [1.0, 0.4, 0.16], labels: ['VULTURE', 'XX', 'CARRION', '66', 'HAZARD'], seed: 371, wear: 1.0, rust: 0.85, stripes: [0.2, 0.07, 0.04, 0] },
    osprey: { base: [104, 112, 104], accent: [214, 120, 30], second: [32, 34, 32], eng: [0.6, 0.8, 1.0], labels: ['OSPREY', 'GS-4', 'NO STEP', 'HAZARD', '0404'], seed: 381, wear: 0.35, stripes: [0.4, 0.05, 0.03, 0.006] },
    pelican: { base: [214, 206, 180], accent: [196, 60, 40], second: [50, 52, 56], eng: [0.6, 0.85, 1.0], labels: ['PELICAN', 'TANKER', 'FLAMMABLE', 'H2', '0712'], seed: 391, wear: 0.4, stripes: [0.3, 0.06, 0.03, 0] },
    starling: { base: [24, 28, 40], accent: [220, 190, 110], second: [12, 12, 16], eng: [0.7, 0.8, 1.0], labels: ['STARLING', 'SY-1', 'RCS', '0001'], seed: 401, wear: 0.05, stripes: [0.5, 0.02, 0.015, 0.004] },
    tempest: { base: [92, 100, 112], accent: [180, 40, 40], second: [36, 40, 46], eng: [0.55, 0.75, 1.0], labels: ['TEMPEST', 'FFG-12', 'ORDNANCE', 'DANGER', 'VLS'], seed: 411, wear: 0.3, stripes: [0.35, 0.05, 0.03, 0.006] },
    scorpion: { base: [70, 52, 40], accent: [230, 170, 40], second: [24, 20, 18], eng: [1.0, 0.45, 0.16], labels: ['SCORPION', 'STING', 'XX', '13', 'HAZARD'], seed: 421, wear: 1.0, rust: 0.8, stripes: [0.25, 0.07, 0.04, 0] },
    brigand: { base: [64, 70, 62], accent: [170, 40, 34], second: [24, 26, 24], eng: [1.0, 0.5, 0.2], labels: ['BRIGAND', 'NO CARGO', 'XX', '77', 'HOLD'], seed: 431, wear: 0.95, rust: 0.75, stripes: [0.25, 0.06, 0.03, 0] },
    kite: { base: [176, 184, 190], accent: [40, 140, 90], second: [30, 32, 36], eng: [0.6, 0.9, 1.0], labels: ['KITE', 'RS-2', 'RCS', 'SENSOR'], seed: 441, wear: 0.15, stripes: [0.45, 0.03, 0.02, 0.006] },
    wasp: { base: [190, 160, 40], accent: [24, 22, 20], second: [30, 28, 24], eng: [1.0, 0.5, 0.2], labels: ['WASP', 'XX', 'STING', '09'], seed: 451, wear: 0.9, rust: 0.6, stripes: [0.3, 0.08, 0.05, 0] },
    prospector: { base: [200, 150, 50], accent: [40, 40, 44], second: [60, 56, 50], eng: [0.7, 0.85, 1.0], labels: ['PROSPECTOR', 'MINING', 'HAZARD', 'ORE', '0331'], seed: 461, wear: 0.7, stripes: [0.25, 0.07, 0.04, 0] },
    mercy: { base: [236, 238, 240], accent: [200, 30, 36], second: [70, 74, 80], eng: [0.6, 0.85, 1.0], labels: ['MERCY', 'MEDICAL', 'H-1', 'NO WEAPONS', '0911'], seed: 471, wear: 0.08, stripes: [0.3, 0.06, 0.03, 0.006] },
    warlord: { base: [54, 46, 42], accent: [180, 30, 24], second: [20, 18, 16], eng: [1.0, 0.4, 0.14], labels: ['WARLORD', 'XX', 'BLOOD', '666', 'HAZARD'], seed: 481, wear: 1.0, rust: 0.9, stripes: [0.2, 0.08, 0.05, 0] },
    bulwark: { base: [96, 102, 108], accent: [210, 160, 40], second: [36, 38, 42], eng: [0.55, 0.75, 1.0], labels: ['BULWARK', 'BM-1', 'DANGER', 'SIEGE', 'MUZZLE'], seed: 491, wear: 0.4, stripes: [0.35, 0.05, 0.03, 0.006] },
    rampart: { base: [120, 128, 136], accent: [226, 228, 232], second: [40, 44, 50], eng: [0.55, 0.78, 1.0], labels: ['RAMPART', 'CV-1', 'FLIGHT DECK', 'NO STEP', '01'], seed: 501, wear: 0.35, stripes: [0.4, 0.05, 0.03, 0.006] },
    grapple: { base: [206, 96, 34], accent: [30, 30, 34], second: [70, 70, 74], eng: [0.7, 0.85, 1.0], labels: ['GRAPPLE', 'SALVAGE', 'TOW', 'HAZARD', '0451'], seed: 511, wear: 0.75, stripes: [0.3, 0.07, 0.04, 0] },
    comet: { base: [240, 240, 244], accent: [220, 40, 40], second: [24, 26, 30], eng: [1.0, 0.7, 0.4], labels: ['COMET', '77', 'RACING', 'SPONSOR'], seed: 521, wear: 0.05, stripes: [0.5, 0.04, 0.025, 0.006] },
    ranger: { base: [150, 160, 170], accent: [40, 80, 150], second: [36, 40, 46], eng: [0.55, 0.8, 1.0], labels: ['RANGER', 'PC-4', 'PATROL', 'HELION'], seed: 531, wear: 0.25, stripes: [0.4, 0.05, 0.03, 0.006] },
    mauler: { base: [72, 80, 60], accent: [200, 90, 20], second: [26, 24, 22], eng: [1.0, 0.45, 0.15], labels: ['MAULER', 'XX', 'BOOM', 'TORP'], seed: 541, wear: 0.95, rust: 0.7, stripes: [0.3, 0.07, 0.04, 0] },
    junker: { base: [110, 96, 80], accent: [160, 120, 40], second: [40, 36, 32], eng: [1.0, 0.5, 0.2], labels: ['JUNKER', 'SCRAP', 'XX', 'LOOT'], seed: 551, wear: 1.0, rust: 1.0, stripes: [0.25, 0.06, 0.04, 0] },
    gladius: { base: [90, 98, 108], accent: [230, 180, 40], second: [30, 32, 36], eng: [0.6, 0.85, 1.0], labels: ['GLADIUS', 'HF-6', 'HELION', 'DANGER'], seed: 561, wear: 0.3, stripes: [0.42, 0.05, 0.025, 0.006] },
    halberd: { base: [196, 200, 206], accent: [180, 40, 40], second: [44, 48, 54], eng: [0.55, 0.8, 1.0], labels: ['HALBERD', 'DD-9', 'HELION', 'PD SCREEN', '09'], seed: 571, wear: 0.3, stripes: [0.42, 0.05, 0.03, 0.006] },
    nomad: { base: [214, 206, 186], accent: [40, 110, 120], second: [70, 64, 56], eng: [0.7, 0.85, 1.0], labels: ['NOMAD', 'HAB-RING', 'KIN 4', 'FAMILY'], seed: 581, wear: 0.45, stripes: [0.35, 0.05, 0.03, 0] },
    skiff: { base: [70, 120, 170], accent: [240, 240, 240], second: [40, 42, 46], eng: [0.6, 0.85, 1.0], labels: ['SKIFF', 'S-1', 'RENTAL', 'NO 12'], seed: 591, wear: 0.4, stripes: [0.5, 0.06, 0.03, 0] },
    gorger: { base: [96, 60, 48], accent: [210, 170, 40], second: [30, 28, 26], eng: [1.0, 0.5, 0.2], labels: ['GORGER', 'XX', 'RAM', 'CHEW'], seed: 601, wear: 1.0, rust: 0.8, stripes: [0.3, 0.07, 0.04, 0] },
    banshee: { base: [34, 34, 40], accent: [130, 60, 200], second: [18, 18, 22], eng: [0.8, 0.5, 1.0], labels: ['BANSHEE', 'XX', 'WAIL', 'GHOST'], seed: 611, wear: 0.6, rust: 0.2, stripes: [0.45, 0.03, 0.02, 0.006] },
    halo: { base: [220, 224, 228], accent: [40, 170, 200], second: [44, 50, 58], eng: [0.55, 0.85, 1.0], labels: ['HALO', 'RE-2', 'HELION', 'NO STEP'], seed: 621, wear: 0.2, stripes: [0.4, 0.05, 0.03, 0.006] },
    gemini: { base: [130, 138, 150], accent: [230, 230, 236], second: [36, 40, 46], pin: [220, 170, 60], eng: [0.55, 0.78, 1.0], labels: ['GEMINI', 'CC-2', 'HELION YARDS', 'PORT', 'STARBOARD'], seed: 631, wear: 0.3, stripes: [0.35, 0.05, 0.03, 0.006] },
    triad: { base: [70, 78, 92], accent: [240, 150, 30], second: [28, 30, 36], pin: [220, 224, 230], eng: [0.55, 0.8, 1.0], labels: ['TRIAD', 'TF-3', 'HELION', 'ORDNANCE'], seed: 641, wear: 0.3, stripes: [0.4, 0.05, 0.03, 0.006] },
    pearl: { base: [236, 232, 224], accent: [190, 150, 70], second: [70, 66, 62], pin: [40, 60, 100], eng: [0.7, 0.85, 1.0], labels: ['PEARL', 'STARLINES', 'DECK 6', 'EXIT'], seed: 651, wear: 0.06, stripes: [0.5, 0.04, 0.03, 0.006] },
    gantry: { base: [88, 84, 76], accent: [220, 120, 30], second: [34, 32, 30], eng: [1.0, 0.48, 0.2], labels: ['GANTRY', 'XX', 'SCRAP', 'FRAME 9'], seed: 661, wear: 1.0, rust: 0.9, stripes: [0.3, 0.07, 0.04, 0] },
    scythe: { base: [40, 44, 40], accent: [200, 200, 190], second: [20, 20, 20], eng: [1.0, 0.45, 0.18], labels: ['SCYTHE', 'XX', 'REAP', '13'], seed: 671, wear: 0.8, rust: 0.4, stripes: [0.4, 0.04, 0.025, 0] },
    hammerhead: { base: [96, 104, 114], accent: [200, 60, 40], second: [34, 36, 40], pin: [230, 230, 230], eng: [0.55, 0.8, 1.0], labels: ['HAMMERHEAD', 'DD-9', 'HELION NAVY', 'NO STEP'], seed: 681, wear: 0.3, stripes: [0.35, 0.05, 0.03, 0.006] },
    orchard: { base: [214, 210, 196], accent: [70, 150, 60], second: [60, 64, 58], eng: [0.65, 0.85, 1.0], labels: ['ORCHARD', 'AG-4', 'HYDROPONICS', 'FRAGILE'], seed: 691, wear: 0.15, stripes: [0.4, 0.05, 0.03, 0] },
    aegis: { base: [200, 206, 214], accent: [30, 70, 150], second: [40, 44, 52], pin: [230, 190, 70], eng: [0.55, 0.85, 1.0], labels: ['AEGIS', 'SE-1', 'HELION', 'ESCORT'], seed: 701, wear: 0.2, stripes: [0.45, 0.04, 0.03, 0.006] },
    trident: { base: [58, 64, 74], accent: [60, 190, 220], second: [26, 28, 32], pin: [220, 224, 230], eng: [0.55, 0.85, 1.0], labels: ['TRIDENT', 'RF-3', 'HELION', 'HIGH VOLTAGE'], seed: 711, wear: 0.3, stripes: [0.4, 0.05, 0.03, 0.006] },
    hermit: { base: [92, 86, 78], accent: [210, 160, 40], second: [36, 32, 30], eng: [1.0, 0.5, 0.2], labels: ['HERMIT', 'XX', 'ROCK', 'KEEP OUT'], seed: 721, wear: 1.0, rust: 0.7, stripes: [0.3, 0.07, 0.04, 0] },
    leech: { base: [70, 82, 60], accent: [200, 40, 40], second: [28, 30, 26], eng: [1.0, 0.45, 0.2], labels: ['LEECH', 'XX', 'BOARD', 'BITE'], seed: 731, wear: 0.9, rust: 0.5, stripes: [0.35, 0.06, 0.03, 0] },
    manta: { base: [44, 72, 84], accent: [230, 196, 60], second: [22, 30, 36], pin: [220, 230, 236], eng: [0.55, 0.85, 1.0], labels: ['MANTA', 'GR-6', 'HELION', 'INTAKE'], seed: 741, wear: 0.25, stripes: [0.4, 0.05, 0.03, 0.006] },
    zephyr: { base: [232, 232, 236], accent: [222, 180, 80], second: [70, 76, 90], pin: [60, 110, 190], eng: [0.65, 0.85, 1.0], labels: ['ZEPHYR', 'SY-2', 'SOLAR', 'MIND THE SAILS'], seed: 751, wear: 0.08, stripes: [0.45, 0.04, 0.025, 0.005] },
    convoy: { base: [150, 156, 162], accent: [40, 110, 170], second: [44, 46, 50], eng: [0.6, 0.8, 1.0], labels: ['CONVOY', 'RT-8', 'LONG LOAD', 'NO RIDERS'], seed: 761, wear: 0.4, stripes: [0.35, 0.06, 0.03, 0] },
    corona: { base: [210, 200, 180], accent: [210, 120, 30], second: [40, 40, 44], pin: [240, 220, 160], eng: [0.6, 0.85, 1.0], labels: ['CORONA', 'PK-5', 'HELION NAVY', 'SENSOR MAST'], seed: 771, wear: 0.2, stripes: [0.4, 0.05, 0.03, 0.006] },
    totem: { base: [104, 96, 86], accent: [190, 50, 36], second: [38, 34, 32], eng: [1.0, 0.5, 0.2], labels: ['TOTEM', 'XX', 'TROPHY', 'KILL TALLY'], seed: 781, wear: 1.0, rust: 0.7, stripes: [0.3, 0.07, 0.04, 0] },
    kraken: { base: [74, 56, 86], accent: [220, 96, 40], second: [30, 24, 34], eng: [1.0, 0.45, 0.25], labels: ['KRAKEN', 'XX', 'DEEP', 'GRAB'], seed: 791, wear: 0.8, rust: 0.4, stripes: [0.35, 0.06, 0.03, 0] },
    pike: { base: [190, 196, 204], accent: [200, 40, 50], second: [36, 38, 44], pin: [240, 240, 240], eng: [0.55, 0.85, 1.0], labels: ['PIKE', 'LF-2', 'HELION', 'MUZZLE'], seed: 801, wear: 0.2, stripes: [0.4, 0.05, 0.03, 0.006] },
    spindle: { base: [236, 236, 240], accent: [20, 130, 160], second: [50, 54, 62], pin: [230, 170, 50], eng: [0.6, 0.85, 1.0], labels: ['SPINDLE', 'CX-9', 'PRIORITY', 'EXPRESS'], seed: 811, wear: 0.08, stripes: [0.45, 0.05, 0.03, 0.005] },
    prism: { base: [176, 186, 200], accent: [120, 70, 190], second: [40, 42, 50], pin: [220, 230, 240], eng: [0.6, 0.8, 1.0], labels: ['PRISM', 'SV-3', 'SCIENCE', 'LASER RADIATION'], seed: 821, wear: 0.15, stripes: [0.4, 0.05, 0.03, 0.006] },
    albatross: { base: [226, 222, 210], accent: [30, 110, 150], second: [44, 46, 52], pin: [220, 120, 40], eng: [0.6, 0.85, 1.0], labels: ['ALBATROSS'], seed: 1011, wear: 0.15, stripes: [0.4, 0.05, 0.03, 0.006] },
    wyvern: { base: [104, 112, 120], accent: [170, 40, 40], second: [34, 36, 42], pin: [220, 220, 220], eng: [0.55, 0.8, 1.0], labels: ['WYVERN'], seed: 1021, wear: 0.3, stripes: [0.35, 0.06, 0.03, 0.006] },
    lantern: { base: [236, 232, 222], accent: [200, 150, 50], second: [60, 50, 40], pin: [120, 30, 30], eng: [0.7, 0.85, 1.0], labels: ['LANTERN'], seed: 1031, wear: 0.06, stripes: [0.45, 0.05, 0.02, 0.006] },
    basilisk: { base: [86, 94, 82], accent: [210, 180, 60], second: [30, 32, 30], pin: [20, 20, 20], eng: [0.55, 0.8, 1.0], labels: ['BASILISK'], seed: 1041, wear: 0.4, stripes: [0.3, 0.07, 0.04, 0] },
    magpie: { base: [52, 54, 60], accent: [236, 236, 236], second: [22, 24, 28], eng: [1.0, 0.5, 0.2], labels: ['MAGPIE'], seed: 1051, wear: 0.9, rust: 0.6, stripes: [0.3, 0.06, 0.04, 0] },
    anvil: { base: [80, 72, 66], accent: [220, 170, 30], second: [28, 26, 24], eng: [1.0, 0.45, 0.15], labels: ['ANVIL'], seed: 1061, wear: 1.0, rust: 0.9, stripes: [0.2, 0.07, 0.04, 0] },
    mirage: { base: [176, 184, 190], accent: [20, 140, 140], second: [40, 44, 50], pin: [230, 230, 230], eng: [0.5, 0.95, 0.9], labels: ['MIRAGE'], seed: 1071, wear: 0.15, stripes: [0.35, 0.05, 0.025, 0.005] },
    phalanx: { base: [150, 156, 164], accent: [30, 50, 110], second: [40, 42, 48], pin: [210, 170, 60], eng: [0.55, 0.8, 1.0], labels: ['PHALANX'], seed: 1081, wear: 0.25, stripes: [0.4, 0.06, 0.03, 0.006] },
    ferry: { base: [232, 234, 236], accent: [30, 80, 170], second: [50, 54, 60], pin: [230, 120, 30], eng: [0.6, 0.85, 1.0], labels: ['FERRY'], seed: 1091, wear: 0.2, stripes: [0.3, 0.07, 0, 0.008] },
    harpoon: { base: [40, 58, 92], accent: [230, 190, 40], second: [24, 28, 36], pin: [220, 220, 220], eng: [0.55, 0.8, 1.0], labels: ['HARPOON'], seed: 1101, wear: 0.25, stripes: [0.45, 0.05, 0.03, 0.005] },
    ratchet: { base: [120, 50, 36], accent: [220, 180, 40], second: [30, 28, 26], eng: [1.0, 0.5, 0.2], labels: ['RATCHET'], seed: 1111, wear: 0.9, rust: 0.7, stripes: [0.3, 0.07, 0.04, 0] },
    galleon: { base: [70, 50, 40], accent: [150, 30, 30], second: [26, 22, 20], pin: [200, 160, 60], eng: [1.0, 0.45, 0.15], labels: ['GALLEON'], seed: 1121, wear: 0.8, rust: 0.6, stripes: [0.35, 0.06, 0.03, 0.006] },
    marlin: { base: [52, 92, 150], accent: [200, 206, 214], second: [26, 30, 38], pin: [240, 200, 60], eng: [0.55, 0.85, 1.0], labels: ['MARLIN'], seed: 1131, wear: 0.15, stripes: [0.4, 0.05, 0.025, 0.005] },
    carrack: { base: [196, 180, 146], accent: [40, 100, 70], second: [60, 52, 44], pin: [230, 230, 220], eng: [0.6, 0.85, 1.0], labels: ['CARRACK'], seed: 1141, wear: 0.4, stripes: [0.3, 0.07, 0.03, 0] },
    cyclops: { base: [96, 102, 110], accent: [190, 40, 36], second: [34, 36, 40], pin: [230, 230, 230], eng: [0.55, 0.8, 1.0], labels: ['CYCLOPS'], seed: 1151, wear: 0.3, stripes: [0.45, 0.06, 0.03, 0.006] },
    condor: { base: [226, 228, 230], accent: [24, 26, 30], second: [70, 74, 80], pin: [200, 40, 40], eng: [0.55, 0.85, 1.0], labels: ['CONDOR'], seed: 1161, wear: 0.2, stripes: [0.35, 0.06, 0.03, 0.006] },
    scarab: { base: [30, 70, 56], accent: [200, 160, 50], second: [22, 24, 22], eng: [1.0, 0.55, 0.2], labels: ['SCARAB'], seed: 1171, wear: 0.7, rust: 0.4, stripes: [0.3, 0.06, 0.03, 0] },
    cricket: { base: [120, 150, 40], accent: [70, 50, 30], second: [30, 30, 26], eng: [1.0, 0.5, 0.2], labels: ['CRICKET'], seed: 1181, wear: 0.85, rust: 0.6, stripes: [0.35, 0.07, 0.04, 0] },
    dragon: { base: [104, 26, 24], accent: [210, 160, 40], second: [28, 20, 18], pin: [230, 190, 80], eng: [1.0, 0.45, 0.12], labels: ['DRAGON'], seed: 1191, wear: 0.6, rust: 0.3, stripes: [0.35, 0.06, 0.03, 0.006] },
    hellhound: { base: [42, 36, 34], accent: [226, 96, 22], second: [20, 18, 18], eng: [1.0, 0.45, 0.15], labels: ['HELLHOUND'], seed: 1201, wear: 0.8, rust: 0.5, stripes: [0.3, 0.07, 0.035, 0] },
    wrecker: { base: [112, 118, 122], accent: [230, 180, 30], second: [36, 34, 32], eng: [1.0, 0.5, 0.2], labels: ['WRECKER'], seed: 1211, wear: 0.9, rust: 0.7, stripes: [0.3, 0.08, 0.04, 0] },
    spider: { base: [30, 28, 32], accent: [190, 24, 28], second: [64, 60, 64], eng: [1.0, 0.35, 0.2], labels: ['SPIDER'], seed: 1221, wear: 0.6, rust: 0.3, stripes: [0.4, 0.06, 0.03, 0] },
    shark: { base: [72, 86, 100], accent: [212, 216, 212], second: [24, 28, 32], pin: [200, 40, 40], eng: [1.0, 0.5, 0.2], labels: ['SHARK'], seed: 1231, wear: 0.5, rust: 0.2, stripes: [0.35, 0.06, 0.03, 0.005] },
    harpy: { base: [150, 112, 60], accent: [70, 30, 30], second: [26, 22, 20], pin: [230, 200, 120], eng: [1.0, 0.5, 0.2], labels: ['HARPY'], seed: 1241, wear: 0.7, rust: 0.4, stripes: [0.35, 0.06, 0.03, 0.005] },
    viper: { base: [36, 116, 68], accent: [22, 22, 20], second: [20, 30, 22], pin: [230, 200, 40], eng: [0.7, 1.0, 0.3], labels: ['VIPER'], seed: 1251, wear: 0.6, rust: 0.3, stripes: [0.3, 0.06, 0.03, 0.005] },
    empyrean: { base: [226, 229, 234], accent: [28, 52, 120], second: [38, 42, 50], pin: [214, 172, 64], eng: [0.7, 0.85, 1.0], labels: ['EMPYREAN'], seed: 1009, wear: 0.12, stripes: [0.3, 0.05, 0.03, 0.007] },
    hive: { base: [88, 98, 92], accent: [220, 170, 40], second: [32, 36, 34], pin: [230, 230, 220], eng: [0.55, 0.8, 1.0], labels: ['HIVE', 'CV-4', 'HELION NAVY', 'DRONE BAY'], seed: 831, wear: 0.3, stripes: [0.35, 0.05, 0.03, 0.006] },
    barnacle: { base: [96, 104, 96], accent: [200, 130, 40], second: [40, 40, 36], eng: [1.0, 0.5, 0.2], labels: ['BARNACLE', 'XX', 'SALVAGE', 'STAY OFF'], seed: 841, wear: 1.0, rust: 0.8, stripes: [0.3, 0.07, 0.04, 0] },
    furnace: { base: [66, 60, 58], accent: [230, 110, 30], second: [26, 24, 24], eng: [1.0, 0.45, 0.15], labels: ['FURNACE', 'XX', 'HOT', 'NO SHIELDING'], seed: 851, wear: 0.9, rust: 0.6, stripes: [0.3, 0.07, 0.04, 0] },
    navy: { base: [74, 82, 92], accent: [164, 168, 174], second: [30, 34, 38], eng: [0.55, 0.76, 0.94], labels: ['HELION', 'NAVY', 'HN-12', 'RCS'], seed: 71, wear: 0.4, stripes: [0.3, 0.038, 0.018, 0.006] },
  }[name];
  const L = PAINT ? { ...L0, base: PAINT[0], accent: PAINT[1], second: PAINT[2] } : L0;
  // one paint colour per material; colour accents come from the painted stripes and trim parts, not random panels
  const h = hullMaps({ seed: L.seed, base: L.base, accentChance: 0, darkChance: 0, hazardChance: 0, toneVar: 10, wear: L.wear, labels: L.labels, rust: L.rust || 0 });
  const a = hullMaps({ seed: L.seed + 1, base: L.accent, accentChance: 0, darkChance: 0, hazardChance: 0, toneVar: 10, wear: L.wear * 0.8, labels: L.labels, size: 512, rust: (L.rust || 0) * 0.7 });
  const d = hullMaps({ seed: L.seed + 2, base: L.second, accentChance: 0, darkChance: 0, hazardChance: 0, toneVar: 14, wear: L.wear, size: 512, rust: (L.rust || 0) * 0.5 });
  const stripe = { s: L.stripes, color: L.accent, pin: L.pin || L.second };
  const engColor = new THREE.Color(L.eng[0], L.eng[1], L.eng[2]);
  const M = {
    hull: untile(new THREE.MeshStandardMaterial({ map: h.map, normalMap: h.normalMap, normalScale: new THREE.Vector2(0.55, 0.55), roughnessMap: h.roughnessMap, metalness: 0.14, roughness: 0.88, envMap: env, envMapIntensity: 0.15 }), h, stripe),
    accent: untile(new THREE.MeshStandardMaterial({ map: a.map, normalMap: a.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), roughnessMap: a.roughnessMap, metalness: 0.12, roughness: 0.86, envMap: env, envMapIntensity: 0.15 }), a),
    dark: untile(new THREE.MeshStandardMaterial({ map: d.map, normalMap: d.normalMap, normalScale: new THREE.Vector2(0.55, 0.55), roughnessMap: d.roughnessMap, metalness: 0.34, roughness: 0.82, envMap: env, envMapIntensity: 0.18 }), d),
    metal: new THREE.MeshStandardMaterial({ color: 0x7a7e84, metalness: 0.52, roughness: 0.68, envMap: env, envMapIntensity: 0.22 }),
    gun: new THREE.MeshStandardMaterial({ color: 0x2c2e32, metalness: 0.46, roughness: 0.72, envMap: env, envMapIntensity: 0.18 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0a0e12, metalness: 0.08, roughness: 0.22, clearcoat: 0.28, clearcoatRoughness: 0.22, envMap: env, envMapIntensity: 0.3, emissive: new THREE.Color(0.01, 0.013, 0.016), transparent: true, opacity: 0.68 }),
    nozzle: nozzleMaterial(env, engColor),
    engine: new THREE.MeshBasicMaterial({ color: engColor.clone().multiplyScalar(2.0), map: coreTex() }),
    light: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.25, 2.3) }),
    coil: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.45, 1.0, 2.2) }),
    plasma: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 2.6, 1.5) }),
    amber: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.3, 1.25, 0.32) }),
    window: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.38, 1.08) }),
    engColor,
  };
  for (const k of ['engine', 'light', 'coil', 'plasma', 'amber', 'window']) M[k].userData.noShadow = true;
  M.paint = [L.base, L.accent, L.second];
  liveryCache[key] = M;
  if (PAINT) {
    painted.push(key);
    for (let i = 0; painted.length > 6 && i < painted.length;) {
      const old = liveryCache[painted[i]];
      if (old === pinnedM) { i++; continue; }
      for (const k of ['hull', 'accent', 'dark']) for (const t of ['map', 'normalMap', 'roughnessMap']) old[k][t]?.dispose();
      for (const m of Object.values(old)) if (m && m.isMaterial) m.dispose();
      delete liveryCache[painted[i]];
      painted.splice(i, 1);
    }
  }
  return M;
}

// ---------------------------------------------------------------- engine nozzles and plume
let coreTexture = null;
const coreTex = () => (coreTexture ||= engineCoreTexture());

// Bell nozzles glow from the throat outwards on their inner wall; lathe profiles put the throat at uv.y = 1.
function nozzleMaterial(env, engColor) {
  const m = new THREE.MeshStandardMaterial({ color: 0x423e3a, metalness: 0.48, roughness: 0.7, envMap: env, envMapIntensity: 0.2, side: THREE.DoubleSide });
  const heat = new THREE.Color(1.0, 0.42, 0.12).lerp(engColor, 0.55).multiplyScalar(2.2);
  m.defines = { USE_UV: '' };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHeat = { value: heat };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uHeat;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float hot = vUv.y * vUv.y * vUv.y;
        totalEmissiveRadiance += uHeat * (gl_FrontFacing ? hot * hot * 0.06 : hot * (0.35 + 0.65 * hot));`);
  };
  m.customProgramCacheKey = () => 'nozzle-heat';
  return m;
}

// Two nested shells in one draw: a wide, soft outer envelope and a narrow white-hot core with shock diamonds.
const plumeGeo = (() => {
  const shell = (pts, id) => {
    const g = new THREE.LatheGeometry(pts.map(([r, t]) => new THREE.Vector2(r, -t)).reverse(), 24);
    g.setAttribute('shell', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(id), 1));
    return g;
  };
  const outer = shell([[0.95, 0], [1.18, 0.08], [1.22, 0.2], [1.05, 0.45], [0.72, 0.75], [0.42, 1]], 0);
  const core = shell([[0.62, 0], [0.55, 0.12], [0.44, 0.3], [0.28, 0.5], [0.1, 0.62]], 1);
  const g = mergeGeometries([outer, core], false);
  g.rotateX(Math.PI / 2);
  g.userData.shared = true;
  return g;
})();

function plumeMaterial(color) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColor: { value: color }, uPower: { value: 0.5 }, uTime: { value: 0 } },
    vertexShader: /* glsl */`
      ${LOGDEPTH_VERT_PARS}
      attribute float shell;
      varying float vT; varying float vS; varying vec3 vN; varying vec3 vV;
      void main() {
        vT = -position.z; vS = shell;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
        ${LOGDEPTH_VERT}
      }`,
    fragmentShader: /* glsl */`
      ${LOGDEPTH_FRAG_PARS}
      uniform vec3 uColor; uniform float uPower; uniform float uTime;
      varying float vT; varying float vS; varying vec3 vN; varying vec3 vV;
      void main() {
        ${LOGDEPTH_FRAG}
        float f = abs(dot(normalize(vN), normalize(vV)));
        float t = clamp(vT, 0.0, 1.0);
        vec3 c;
        if (vS < 0.5) {
          float fall = pow(1.0 - t, 1.3);
          float flick = 0.9 + 0.1 * sin(vT * 23.0 - uTime * 37.0);
          c = mix(uColor, vec3(1.0, 0.94, 0.86), 0.2 * (1.0 - t)) * pow(f, 2.6) * fall * flick * 0.9;
        } else {
          float tc = clamp(vT / 0.62, 0.0, 1.0);
          float diamonds = 0.65 + 0.35 * pow(0.5 + 0.5 * cos(tc * 25.0 - uTime * 18.0), 3.0);
          c = mix(uColor * 1.6, vec3(1.0, 0.97, 0.92), 0.75 * (1.0 - tc)) * f * pow(1.0 - tc, 0.8) * diamonds * 2.6;
        }
        gl_FragColor = vec4(c * uPower, 1.0);
      }`,
  });
}

function addEngine(ship, M, pos, radius, length) {
  const pm = plumeMaterial(M.engColor.clone().multiplyScalar(1.4));
  const plume = new THREE.Mesh(plumeGeo, pm);
  plume.position.copy(pos);
  plume.scale.set(radius, radius, length);
  plume.renderOrder = 10;
  ship.group.add(plume);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: M.engColor.clone().lerp(new THREE.Color(1, 1, 1), 0.25).multiplyScalar(1.5), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  sp.position.copy(pos).add(new THREE.Vector3(0, 0, -radius * 0.5));
  sp.scale.setScalar(radius * 5);
  ship.group.add(sp);
  ship.engines.push({ plume, sprite: sp, radius, length });
}

function addLight(ship, pos, color, size, blink = 0, phase = 0) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  sp.position.copy(pos);
  sp.scale.setScalar(size);
  ship.group.add(sp);
  ship.navLights.push({ sp, blink, phase, size });
}

// ---------------------------------------------------------------- turrets
export function buildTurret(M, kind = 'laser', scale = 1, fixed = false, style = '') {
  const root = new THREE.Group();
  const yaw = new THREE.Group();
  const pitch = new THREE.Group();
  root.add(yaw); yaw.add(pitch);
  let kb = new Kit(), ky = new Kit();
  const kp = new Kit();
  const muzzles = [];
  const barrels = [];
  if (kind === 'laser') {
    kb.add('dark', G.cyl(0.95, 1.15, 0.35, 24), mat([0, 0.17, 0]));
    kb.add('metal', G.cyl(0.7, 0.7, 0.2, 24), mat([0, 0.42, 0]));
    ky.add('hull', G.rbox(1.6, 0.75, 1.9, 0.18), mat([0, 0.85, -0.1]));
    ky.add('accent', G.rbox(1.7, 0.2, 1.3, 0.06), mat([0, 1.15, -0.3]));
    ky.add('dark', G.box(0.3, 0.5, 0.9), mat([0.88, 0.8, -0.2]));
    ky.add('dark', G.box(0.3, 0.5, 0.9), mat([-0.88, 0.8, -0.2]));
    ky.add('gun', G.cyl(0.05, 0.05, 0.9, 6), mat([0.45, 1.4, -0.6], [0.2, 0, 0]));
    for (const x of [-0.38, 0.38]) {
      const b = new THREE.Group();
      const kb2 = new Kit();
      kb2.add('gun', G.cyl(0.12, 0.14, 2.4, 16), mat([0, 0, 1.2], [Math.PI / 2, 0, 0]));
      for (let i = 0; i < 4; i++) kb2.add('metal', G.cyl(0.17, 0.17, 0.08, 16), mat([0, 0, 0.5 + i * 0.25], [Math.PI / 2, 0, 0]));
      kb2.add('dark', G.cyl(0.18, 0.15, 0.4, 16), mat([0, 0, 2.5], [Math.PI / 2, 0, 0]));
      kb2.add('coil', G.cyl(0.08, 0.08, 0.02, 12), mat([0, 0, 2.71], [Math.PI / 2, 0, 0]));
      const bm = kb2.build(M);
      b.add(bm);
      b.position.set(x, 0, 0.5);
      pitch.add(b);
      const mz = new THREE.Object3D(); mz.position.set(0, 0, 2.8); b.add(mz);
      muzzles.push(mz); barrels.push(b);
    }
    kp.add('dark', G.rbox(1.2, 0.5, 0.9, 0.1), mat([0, 0, 0.2]));
    pitch.position.set(0, 0.85, 0.3);
  } else if (kind === 'auto') {
    // rotary autocannon with side ammo feed
    kb.add('dark', G.cyl(0.9, 1.1, 0.35, 24), mat([0, 0.17, 0]));
    kb.add('metal', G.cyl(0.65, 0.65, 0.2, 24), mat([0, 0.42, 0]));
    ky.add('hull', G.rbox(1.5, 0.9, 1.6, 0.16), mat([0, 0.85, -0.1]));
    ky.add('accent', G.rbox(1.55, 0.18, 1.0, 0.05), mat([0, 1.3, -0.25]));
    ky.addMirrored('dark', G.box(0.25, 0.7, 0.8), mat([0.8, 0.85, 0]));
    ky.add('dark', G.rbox(0.6, 0.65, 1.0, 0.08), mat([-1.05, 0.75, -0.4]));
    ky.add('metal', G.box(0.3, 0.12, 0.9), mat([-0.7, 1.05, -0.2], [0, 0, -0.5]));
    const rotor = new THREE.Group();
    const kr = new Kit();
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      kr.add('gun', G.cyl(0.065, 0.065, 2.5, 8), mat([Math.cos(a) * 0.19, Math.sin(a) * 0.19, 1.35], [Math.PI / 2, 0, 0]));
    }
    for (const z of [0.55, 1.7, 2.45]) kr.add('metal', G.cyl(0.3, 0.3, 0.1, 18), mat([0, 0, z], [Math.PI / 2, 0, 0]));
    kr.add('dark', G.cyl(0.36, 0.3, 0.5, 18), mat([0, 0, 0.15], [Math.PI / 2, 0, 0]));
    rotor.add(kr.build(M));
    rotor.position.set(0, 0, 0.35);
    pitch.add(rotor);
    const mz = new THREE.Object3D(); mz.position.set(0, 0, 2.7); rotor.add(mz);
    muzzles.push(mz); barrels.push(rotor);
    kp.add('dark', G.rbox(1.0, 0.6, 0.9, 0.1), mat([0, 0, -0.1]));
    kp.add('gun', G.cyl(0.42, 0.42, 0.5, 20), mat([0, 0, 0.25], [Math.PI / 2, 0, 0]));
    pitch.position.set(0, 0.88, 0.2);
  } else if (kind === 'plasma') {
    // plasma lance: magnetic bottle chamber feeding a ringed emitter
    kb.add('dark', G.cyl(1.3, 1.5, 0.45, 24), mat([0, 0.22, 0]));
    kb.add('metal', G.cyl(1.0, 1.0, 0.18, 24), mat([0, 0.52, 0]));
    ky.add('hull', G.rbox(2.4, 1.1, 2.6, 0.25), mat([0, 1.05, -0.4]));
    ky.add('accent', G.rbox(2.45, 0.25, 1.2, 0.08), mat([0, 1.6, -0.7]));
    ky.addMirrored('dark', G.rbox(0.45, 1.0, 1.6, 0.1), mat([1.3, 0.95, -0.4]));
    ky.addMirrored('plasma', G.box(0.05, 0.5, 1.0), mat([1.53, 0.95, -0.4]));
    const b = new THREE.Group();
    const kb2 = new Kit();
    kb2.add('dark', G.cyl(0.6, 0.7, 2.0, 20), mat([0, 0, 0.6], [Math.PI / 2, 0, 0]));
    kb2.add('plasma', G.cyl(0.62, 0.62, 0.3, 20, true), mat([0, 0, 0.6], [Math.PI / 2, 0, 0]));
    kb2.add('gun', G.cyl(0.3, 0.38, 3.4, 16), mat([0, 0, 3.2], [Math.PI / 2, 0, 0]));
    for (let i = 0; i < 4; i++) kb2.add('metal', G.torus(0.48, 0.09, 8, 24), mat([0, 0, 2.0 + i * 0.75]));
    for (let i = 0; i < 3; i++) kb2.add('plasma', G.torus(0.42, 0.04, 6, 24), mat([0, 0, 2.38 + i * 0.75]));
    kb2.add('dark', G.cyl(0.52, 0.34, 0.7, 20), mat([0, 0, 5.1], [Math.PI / 2, 0, 0]));
    kb2.add('plasma', G.cyl(0.24, 0.24, 0.04, 16), mat([0, 0, 5.47], [Math.PI / 2, 0, 0]));
    b.add(kb2.build(M));
    pitch.add(b);
    const mz = new THREE.Object3D(); mz.position.set(0, 0, 5.6); b.add(mz);
    muzzles.push(mz); barrels.push(b);
    kp.add('dark', G.rbox(1.5, 1.0, 1.4, 0.12), mat([0, 0, 0.1]));
    pitch.position.set(0, 1.1, 0.3);
  } else if (kind === 'flak') {
    // twin-barrel flak mount with top ammo drum and muzzle brakes
    kb.add('dark', G.cyl(1.0, 1.2, 0.4, 24), mat([0, 0.2, 0]));
    kb.add('metal', G.cyl(0.75, 0.75, 0.2, 24), mat([0, 0.48, 0]));
    ky.add('hull', G.rbox(2.0, 1.0, 1.8, 0.2), mat([0, 0.95, -0.2]));
    ky.add('accent', G.rbox(2.05, 0.22, 0.9, 0.06), mat([0, 1.4, -0.5]));
    ky.addMirrored('dark', G.rbox(0.35, 0.8, 1.4, 0.08), mat([1.15, 0.9, -0.2]));
    ky.add('dark', G.cyl(0.45, 0.45, 1.1, 18), mat([0, 1.75, -0.6], [0, 0, Math.PI / 2]));
    ky.add('metal', G.box(1.2, 0.1, 0.3), mat([0, 1.75, -0.6]));
    for (const x of [-0.42, 0.42]) {
      const b = new THREE.Group();
      const k2 = new Kit();
      k2.add('gun', G.cyl(0.22, 0.22, 0.5, 14), mat([0, 0, 0.1], [Math.PI / 2, 0, 0]));
      k2.add('gun', G.cyl(0.15, 0.17, 1.7, 14), mat([0, 0, 0.95], [Math.PI / 2, 0, 0]));
      k2.add('dark', G.rbox(0.42, 0.42, 0.55, 0.06), mat([0, 0, 1.95]));
      k2.add('metal', G.box(0.46, 0.08, 0.36), mat([0, 0, 1.95]));
      b.add(k2.build(M));
      b.position.set(x, 0, 0.4);
      pitch.add(b);
      const mz = new THREE.Object3D(); mz.position.set(0, 0, 2.3); b.add(mz);
      muzzles.push(mz); barrels.push(b);
    }
    kp.add('dark', G.rbox(1.3, 0.6, 0.9, 0.1), mat([0, 0, 0.1]));
    pitch.position.set(0, 0.95, 0.3);
  } else if (kind === 'beam') {
    // long-focus beam emitter with crystal lens and cooling fins
    kb.add('dark', G.cyl(1.1, 1.3, 0.4, 24), mat([0, 0.2, 0]));
    kb.add('metal', G.cyl(0.85, 0.85, 0.18, 24), mat([0, 0.48, 0]));
    ky.add('hull', G.rbox(1.9, 1.1, 2.4, 0.25), mat([0, 1.0, -0.3]));
    ky.add('accent', G.rbox(1.95, 0.22, 1.2, 0.06), mat([0, 1.5, -0.6]));
    for (let i = 0; i < 6; i++) ky.addMirrored('metal', G.box(0.55, 0.05, 1.6), mat([1.22, 0.62 + i * 0.14, -0.4]));
    const b = new THREE.Group();
    const k2 = new Kit();
    k2.add('dark', G.cyl(0.45, 0.5, 1.4, 20), mat([0, 0, 0.5], [Math.PI / 2, 0, 0]));
    k2.add('gun', G.cyl(0.18, 0.24, 3.6, 16), mat([0, 0, 2.6], [Math.PI / 2, 0, 0]));
    for (let i = 0; i < 3; i++) k2.add('metal', G.torus(0.3, 0.05, 8, 20), mat([0, 0, 1.6 + i * 0.9]));
    k2.add('coil', G.cyl(0.2, 0.2, 0.5, 14, true), mat([0, 0, 1.15], [Math.PI / 2, 0, 0]));
    k2.add('dark', G.cyl(0.5, 0.26, 0.6, 20), mat([0, 0, 4.5], [Math.PI / 2, 0, 0]));
    k2.add('glass', G.sphere(0.38, 20, 12), mat([0, 0, 4.82], [0, 0, 0], [1, 1, 0.45]));
    k2.add('coil', G.cyl(0.14, 0.14, 0.04, 14), mat([0, 0, 4.99], [Math.PI / 2, 0, 0]));
    b.add(k2.build(M));
    pitch.add(b);
    const mz = new THREE.Object3D(); mz.position.set(0, 0, 5.1); b.add(mz);
    muzzles.push(mz); barrels.push(b);
    kp.add('dark', G.rbox(1.2, 0.8, 1.2, 0.1), mat([0, 0, 0]));
    pitch.position.set(0, 1.05, 0.3);
  } else if (kind === 'gauss') {
    // boxy coilgun accelerator with amber charge rings
    kb.add('dark', G.cyl(1.3, 1.5, 0.45, 24), mat([0, 0.22, 0]));
    ky.add('hull', G.rbox(2.6, 1.3, 3.0, 0.3), mat([0, 1.05, -0.6]));
    ky.add('accent', G.rbox(2.65, 0.3, 1.4, 0.08), mat([0, 1.7, -0.9]));
    ky.addMirrored('dark', G.rbox(0.6, 1.1, 2.4, 0.12), mat([1.5, 0.95, -0.6]));
    ky.addMirrored('amber', G.box(0.04, 0.3, 1.8), mat([1.81, 1.1, -0.6]));
    const b = new THREE.Group();
    const k2 = new Kit();
    k2.add('dark', G.rbox(1.1, 1.1, 6.0, 0.12), mat([0, 0, 3.0]));
    for (let i = 0; i < 6; i++) {
      k2.add('metal', G.rbox(1.35, 1.35, 0.3, 0.08), mat([0, 0, 1.0 + i * 0.85]));
      k2.add('amber', G.box(1.37, 0.08, 0.12), mat([0, 0.5, 1.0 + i * 0.85]));
    }
    k2.add('gun', G.cyl(0.32, 0.32, 1.0, 16), mat([0, 0, 6.4], [Math.PI / 2, 0, 0]));
    k2.add('dark', G.rbox(0.9, 0.9, 0.4, 0.06), mat([0, 0, 6.9]));
    b.add(k2.build(M));
    pitch.add(b);
    const mz = new THREE.Object3D(); mz.position.set(0, 0, 7.2); b.add(mz);
    muzzles.push(mz); barrels.push(b);
    kp.add('dark', G.rbox(1.6, 1.1, 1.6, 0.12), mat([0, 0, 0.1]));
    pitch.position.set(0, 1.1, 0.3);
  } else if (kind === 'scatter') {
    // quad-barrel scatter cannon
    kb.add('dark', G.cyl(0.95, 1.15, 0.35, 24), mat([0, 0.17, 0]));
    kb.add('metal', G.cyl(0.7, 0.7, 0.2, 24), mat([0, 0.42, 0]));
    ky.add('hull', G.rbox(1.7, 0.9, 1.7, 0.18), mat([0, 0.85, -0.2]));
    ky.add('accent', G.rbox(1.75, 0.2, 0.8, 0.05), mat([0, 1.3, -0.4]));
    ky.addMirrored('dark', G.box(0.3, 0.6, 1.2), mat([0.98, 0.8, -0.2]));
    const b = new THREE.Group();
    const k2 = new Kit();
    k2.add('dark', G.rbox(1.0, 0.9, 1.2, 0.1), mat([0, 0, 0.4]));
    for (const [x, y] of [[-0.22, 0.2], [0.22, 0.2], [-0.22, -0.2], [0.22, -0.2]]) k2.add('gun', G.cyl(0.13, 0.13, 2.0, 12), mat([x, y, 1.8], [Math.PI / 2, 0, 0]));
    k2.add('metal', G.rbox(0.95, 0.85, 0.18, 0.04), mat([0, 0, 1.6]));
    k2.add('metal', G.rbox(0.95, 0.85, 0.18, 0.04), mat([0, 0, 2.55]));
    k2.add('amber', G.box(0.9, 0.05, 0.05), mat([0, 0.46, 1.0]));
    b.add(k2.build(M));
    pitch.add(b);
    const mz = new THREE.Object3D(); mz.position.set(0, 0, 2.85); b.add(mz);
    muzzles.push(mz); barrels.push(b);
    kp.add('dark', G.rbox(1.1, 0.6, 0.8, 0.1), mat([0, 0, 0]));
    pitch.position.set(0, 0.88, 0.25);
  } else if (kind === 'ion') {
    // ion cannon: spherical capacitor feeding a forked emitter with blue field coils
    kb.add('dark', G.cyl(1.0, 1.2, 0.38, 24), mat([0, 0.19, 0]));
    kb.add('metal', G.cyl(0.75, 0.75, 0.18, 24), mat([0, 0.46, 0]));
    ky.add('hull', G.rbox(1.7, 0.8, 1.7, 0.3), mat([0, 0.9, -0.3]));
    ky.addMirrored('dark', G.rbox(0.3, 0.7, 1.2, 0.08), mat([0.95, 0.85, -0.3]));
    ky.addMirrored('coil', G.box(0.04, 0.12, 0.9), mat([1.11, 1.0, -0.3]));
    const b = new THREE.Group();
    const k2 = new Kit();
    k2.add('dark', G.sphere(0.62, 24, 16), mat([0, 0, 0.2]));
    k2.add('coil', G.torus(0.63, 0.05, 8, 32), mat([0, 0, 0.2], [Math.PI / 2, 0, 0]));
    k2.add('metal', G.torus(0.64, 0.07, 8, 32), mat([0, 0, 0.2], [0, Math.PI / 2, 0]));
    k2.add('gun', G.cyl(0.2, 0.3, 1.0, 16), mat([0, 0, 1.0], [Math.PI / 2, 0, 0]));
    for (const x of [-0.26, 0.26]) {
      k2.add('gun', G.box(0.12, 0.34, 2.2), mat([x, 0, 2.3]));
      k2.add('metal', G.box(0.16, 0.38, 0.14), mat([x, 0, 3.35]));
    }
    for (let i = 0; i < 3; i++) k2.add('coil', G.box(0.4, 0.06, 0.08), mat([0, 0.2, 1.7 + i * 0.5]));
    k2.add('coil', G.sphere(0.12, 12, 8), mat([0, 0, 3.3]));
    b.add(k2.build(M));
    pitch.add(b);
    const mz = new THREE.Object3D(); mz.position.set(0, 0, 3.5); b.add(mz);
    muzzles.push(mz); barrels.push(b);
    kp.add('dark', G.rbox(1.0, 0.5, 0.8, 0.1), mat([0, -0.1, 0]));
    pitch.position.set(0, 1.0, 0.3);
  } else if (kind === 'pd') {
    // point defense: squat dome, tracking dish and stubby twin barrels
    kb.add('dark', G.cyl(0.8, 0.95, 0.3, 20), mat([0, 0.15, 0]));
    ky.add('hull', G.lathe([[0.85, 0], [0.82, 0.25], [0.65, 0.55], [0.35, 0.75], [0, 0.8]], 24), mat([0, 0.3, 0]));
    ky.add('dark', G.cyl(0.05, 0.05, 0.5, 6), mat([-0.45, 1.15, -0.3]));
    ky.add('metal', G.cyl(0.32, 0.06, 0.12, 16), mat([-0.45, 1.42, -0.3], [-0.5, 0, 0]));
    ky.add('amber', G.sphere(0.05, 8, 6), mat([-0.45, 1.5, -0.25]));
    for (const x of [-0.2, 0.2]) {
      const b = new THREE.Group();
      const k2 = new Kit();
      k2.add('gun', G.cyl(0.09, 0.09, 1.3, 10), mat([0, 0, 0.75], [Math.PI / 2, 0, 0]));
      k2.add('dark', G.cyl(0.13, 0.13, 0.3, 10), mat([0, 0, 1.35], [Math.PI / 2, 0, 0]));
      b.add(k2.build(M));
      b.position.set(x, 0, 0.3);
      pitch.add(b);
      const mz = new THREE.Object3D(); mz.position.set(0, 0, 1.55); b.add(mz);
      muzzles.push(mz); barrels.push(b);
    }
    kp.add('dark', G.rbox(0.7, 0.45, 0.6, 0.1), mat([0, 0, 0.15]));
    kp.add('glass', G.sphere(0.12, 12, 8), mat([0, 0.18, 0.45]));
    pitch.position.set(0, 0.85, 0.2);
  } else if (kind === 'gatling') {
    // heavy gatling: eight-barrel rotor, armoured shroud and drum magazine
    kb.add('dark', G.cyl(1.05, 1.25, 0.38, 24), mat([0, 0.19, 0]));
    kb.add('metal', G.cyl(0.75, 0.75, 0.2, 24), mat([0, 0.48, 0]));
    ky.add('hull', G.rbox(1.8, 1.0, 1.7, 0.18), mat([0, 0.95, -0.2]));
    ky.add('accent', G.rbox(1.85, 0.2, 0.9, 0.05), mat([0, 1.45, -0.4]));
    ky.add('dark', G.cyl(0.6, 0.6, 0.55, 24), mat([1.25, 0.95, -0.4], [0, 0, Math.PI / 2]));
    ky.add('metal', G.cyl(0.4, 0.4, 0.58, 16), mat([1.25, 0.95, -0.4], [0, 0, Math.PI / 2]));
    ky.add('gun', G.box(0.7, 0.18, 0.25), mat([0.8, 1.15, 0.1], [0, 0.4, 0]));
    const rotor = new THREE.Group();
    const kr = new Kit();
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      kr.add('gun', G.cyl(0.07, 0.07, 2.9, 8), mat([Math.cos(a) * 0.26, Math.sin(a) * 0.26, 1.55], [Math.PI / 2, 0, 0]));
    }
    kr.add('gun', G.cyl(0.1, 0.1, 3.0, 10), mat([0, 0, 1.5], [Math.PI / 2, 0, 0]));
    for (const z of [0.7, 1.9, 2.85]) kr.add('metal', G.cyl(0.38, 0.38, 0.12, 20), mat([0, 0, z], [Math.PI / 2, 0, 0]));
    rotor.add(kr.build(M));
    rotor.position.set(0, 0, 0.35);
    pitch.add(rotor);
    const mz = new THREE.Object3D(); mz.position.set(0, 0, 3.1); rotor.add(mz);
    muzzles.push(mz); barrels.push(rotor);
    kp.add('dark', G.cyl(0.5, 0.5, 0.8, 20), mat([0, 0, 0.2], [Math.PI / 2, 0, 0]));
    kp.add('accent', G.rbox(1.1, 0.25, 0.8, 0.05), mat([0, 0.45, 0.1]));
    pitch.position.set(0, 0.95, 0.2);
  } else if (kind === 'clan') {
    // clan scrap gun: mismatched welded barrels, bolted plates and a hazard-taped feed
    kb.add('dark', G.cyl(0.95, 1.2, 0.4, 7), mat([0, 0.2, 0], [0, 0.3, 0]));
    kb.add('metal', G.box(1.4, 0.12, 0.3), mat([0, 0.45, 0.4], [0, 0.2, 0.06]));
    ky.add('hull', G.box(1.6, 0.8, 1.5), mat([0.05, 0.85, -0.25], [0.04, 0.08, -0.05]));
    ky.add('accent', G.box(0.9, 0.5, 0.7), mat([-0.55, 1.35, -0.5], [0, -0.25, 0.1]));
    ky.add('dark', G.box(0.25, 0.9, 1.1), mat([0.95, 0.9, -0.1], [0, 0, 0.12]));
    ky.add('gun', G.cyl(0.08, 0.08, 1.4, 6), mat([0.3, 1.3, -0.6], [0.3, 0, 1.2]));
    const b = new THREE.Group();
    const k2 = new Kit();
    k2.add('dark', G.box(0.9, 0.7, 0.9), mat([0, 0, 0.3], [0, 0, 0.05]));
    for (const [x, y, L, r] of [[-0.24, 0.16, 2.6, 0.12], [0.24, 0.18, 2.0, 0.15], [0, -0.2, 2.3, 0.1]]) {
      k2.add('gun', G.cyl(r, r * 1.15, L, 8), mat([x, y, 0.7 + L / 2], [Math.PI / 2, 0, 0]));
      k2.add('metal', G.cyl(r + 0.05, r + 0.05, 0.16, 8), mat([x, y, 0.75 + L], [Math.PI / 2, 0, 0]));
    }
    k2.add('hull', G.box(0.75, 0.08, 0.6), mat([0, 0.38, 1.3], [0.08, 0, 0.1]));
    k2.add('amber', G.box(0.06, 0.06, 0.4), mat([0.44, 0, 0.5]));
    b.add(k2.build(M));
    pitch.add(b);
    const mz = new THREE.Object3D(); mz.position.set(0, 0, 3.4); b.add(mz);
    muzzles.push(mz); barrels.push(b);
    kp.add('dark', G.box(1.0, 0.5, 0.7), mat([0, -0.1, 0]));
    pitch.position.set(0, 0.95, 0.3);
  } else if (kind === 'driver') {
    // mass driver: open four-rail accelerator cage around a bore, amber drive rings
    kb.add('dark', G.cyl(1.1, 1.3, 0.4, 24), mat([0, 0.2, 0]));
    kb.add('metal', G.cyl(0.8, 0.8, 0.18, 24), mat([0, 0.47, 0]));
    ky.add('hull', G.rbox(2.0, 0.95, 2.2, 0.2), mat([0, 0.95, -0.4]));
    ky.add('accent', G.rbox(2.05, 0.2, 1.0, 0.05), mat([0, 1.42, -0.7]));
    ky.addMirrored('dark', G.cyl(0.35, 0.35, 1.6, 16), mat([1.2, 0.9, -0.4], [Math.PI / 2, 0, 0]));
    const b = new THREE.Group();
    const k2 = new Kit();
    k2.add('dark', G.rbox(1.0, 1.0, 1.2, 0.1), mat([0, 0, 0.4]));
    k2.add('gun', G.cyl(0.14, 0.14, 4.6, 12), mat([0, 0, 3.0], [Math.PI / 2, 0, 0]));
    for (const [x, y] of [[0.36, 0.36], [-0.36, 0.36], [0.36, -0.36], [-0.36, -0.36]]) k2.add('gun', G.box(0.12, 0.12, 4.4), mat([x, y, 3.1]));
    for (let i = 0; i < 5; i++) {
      k2.add('metal', G.torus(0.52, 0.06, 6, 4), mat([0, 0, 1.4 + i * 0.85], [0, 0, Math.PI / 4]));
      k2.add('amber', G.torus(0.44, 0.025, 4, 4), mat([0, 0, 1.4 + i * 0.85], [0, 0, Math.PI / 4]));
    }
    k2.add('dark', G.rbox(0.9, 0.9, 0.35, 0.06), mat([0, 0, 5.3]));
    b.add(k2.build(M));
    pitch.add(b);
    const mz = new THREE.Object3D(); mz.position.set(0, 0, 5.6); b.add(mz);
    muzzles.push(mz); barrels.push(b);
    kp.add('dark', G.rbox(1.3, 0.8, 1.2, 0.1), mat([0, 0, 0]));
    pitch.position.set(0, 1.05, 0.35);
  } else if (kind === 'neutron') {
    // neutron blaster: armoured reaction chamber with green vents and a flared bell muzzle
    kb.add('dark', G.cyl(1.3, 1.5, 0.45, 24), mat([0, 0.22, 0]));
    kb.add('metal', G.cyl(1.0, 1.0, 0.18, 24), mat([0, 0.52, 0]));
    ky.add('hull', G.rbox(2.3, 1.1, 2.4, 0.3), mat([0, 1.05, -0.5]));
    ky.addMirrored('accent', G.rbox(0.4, 0.9, 1.8, 0.1), mat([1.3, 1.0, -0.5]));
    const b = new THREE.Group();
    const k2 = new Kit();
    k2.add('dark', G.cyl(0.75, 0.75, 1.8, 8), mat([0, 0, 0.6], [Math.PI / 2, 0, 0]));
    for (let i = 0; i < 4; i++) k2.add('plasma', G.box(0.06, 1.3, 0.12), mat([0, 0, 0.1 + i * 0.35], [0, 0, i * 0.8]));
    k2.add('metal', G.cyl(0.78, 0.78, 0.12, 8), mat([0, 0, 1.5], [Math.PI / 2, 0, 0]));
    k2.add('gun', G.cyl(0.36, 0.5, 2.0, 16), mat([0, 0, 2.5], [Math.PI / 2, 0, 0]));
    k2.add('dark', G.lathe([[0.32, 0], [0.4, 0.3], [0.6, 0.7], [0.72, 0.9], [0.62, 0.95]], 20), mat([0, 0, 3.4], [Math.PI / 2, 0, 0]));
    k2.add('plasma', G.cyl(0.3, 0.3, 0.04, 16), mat([0, 0, 3.6], [Math.PI / 2, 0, 0]));
    b.add(k2.build(M));
    pitch.add(b);
    const mz = new THREE.Object3D(); mz.position.set(0, 0, 4.4); b.add(mz);
    muzzles.push(mz); barrels.push(b);
    kp.add('dark', G.rbox(1.6, 1.0, 1.4, 0.12), mat([0, 0, 0.1]));
    pitch.position.set(0, 1.15, 0.3);
  } else if (kind === 'lance') {
    // Helion lance projector: smooth lathed housing, one slender finned emitter and a glowing focus tip
    kb.add('dark', G.cyl(1.0, 1.2, 0.35, 32), mat([0, 0.17, 0]));
    kb.add('coil', G.torus(0.98, 0.03, 6, 40), mat([0, 0.36, 0], [Math.PI / 2, 0, 0]));
    ky.add('hull', G.lathe([[1.05, 0], [1.0, 0.35], [0.8, 0.7], [0.45, 0.9], [0, 0.95]], 32), mat([0, 0.35, -0.1]));
    ky.addMirrored('accent', G.rbox(0.18, 0.5, 1.4, 0.08), mat([0.78, 0.75, -0.2]));
    const b = new THREE.Group();
    const k2 = new Kit();
    k2.add('hull', G.lathe([[0.42, 0], [0.4, 0.6], [0.24, 1.6], [0.16, 4.6], [0.2, 5.0]], 20), mat([0, 0, -0.3], [Math.PI / 2, 0, 0]));
    for (let i = 0; i < 3; i++) k2.add('coil', G.torus(0.2 - i * 0.015, 0.025, 6, 20), mat([0, 0, 2.2 + i * 0.8]));
    for (let i = 0; i < 4; i++) k2.add('accent', G.box(0.04, 0.34, 1.4), mat([0, 0, 1.2], [0, 0, i * Math.PI / 2 + Math.PI / 4]));
    k2.add('coil', G.sphere(0.14, 14, 10), mat([0, 0, 4.8]));
    b.add(k2.build(M));
    pitch.add(b);
    const mz = new THREE.Object3D(); mz.position.set(0, 0, 5.0); b.add(mz);
    muzzles.push(mz); barrels.push(b);
    kp.add('dark', G.rbox(0.9, 0.7, 0.9, 0.2), mat([0, 0, 0]));
    pitch.position.set(0, 1.05, 0.2);
  } else if (kind === 'mortar') {
    // Clan bombard: squat welded box, one fat banded barrel and a flared muzzle
    kb.add('dark', G.cyl(1.05, 1.3, 0.45, 8), mat([0, 0.22, 0], [0, 0.2, 0]));
    ky.add('hull', G.box(2.0, 1.0, 1.8), mat([0, 0.95, -0.3], [0, 0.05, 0.03]));
    ky.add('dark', G.box(0.7, 0.6, 0.9), mat([0.9, 1.25, -0.6], [0.1, 0.2, 0.1]));
    ky.add('metal', G.box(1.9, 0.1, 0.2), mat([0, 1.48, 0.3], [0, 0, -0.04]));
    const b = new THREE.Group();
    const k2 = new Kit();
    k2.add('dark', G.cyl(0.62, 0.62, 1.0, 10), mat([0, 0, 0.2], [Math.PI / 2, 0, 0]));
    k2.add('gun', G.cyl(0.42, 0.5, 2.4, 12), mat([0, 0, 1.6], [Math.PI / 2, 0, 0]));
    for (let i = 0; i < 3; i++) k2.add('metal', G.cyl(0.56, 0.56, 0.16, 10), mat([0, 0, 0.9 + i * 0.6], [Math.PI / 2, 0, 0]));
    k2.add('dark', G.lathe([[0.4, 0], [0.5, 0.2], [0.68, 0.5], [0.62, 0.55]], 12), mat([0, 0, 2.75], [Math.PI / 2, 0, 0]));
    k2.add('amber', G.cyl(0.3, 0.3, 0.03, 12), mat([0, 0, 2.6], [Math.PI / 2, 0, 0]));
    b.add(k2.build(M));
    pitch.add(b);
    const mz = new THREE.Object3D(); mz.position.set(0, 0, 3.3); b.add(mz);
    muzzles.push(mz); barrels.push(b);
    kp.add('dark', G.box(1.1, 0.8, 0.8), mat([0, 0, -0.1]));
    pitch.position.set(0, 1.0, 0.4);
  } else if (kind === 'repeater') {
    // Combine repeater: square housing, four square-bored barrels in one block, stamped cooling fins
    kb.add('dark', G.box(2.0, 0.4, 2.0), mat([0, 0.2, 0]));
    kb.add('metal', G.box(1.5, 0.16, 1.5), mat([0, 0.48, 0]));
    ky.add('hull', G.box(1.8, 0.9, 1.8), mat([0, 0.95, -0.2]));
    ky.add('accent', G.box(1.84, 0.16, 0.5), mat([0, 1.3, -0.95]));
    ky.addMirrored('dark', G.box(0.22, 0.7, 1.4), mat([0.98, 0.9, -0.2]));
    const b = new THREE.Group();
    const k2 = new Kit();
    k2.add('dark', G.box(0.9, 0.9, 1.0), mat([0, 0, 0.3]));
    for (const [x, y] of [[0.2, 0.2], [-0.2, 0.2], [0.2, -0.2], [-0.2, -0.2]]) k2.add('gun', G.box(0.22, 0.22, 2.6), mat([x, y, 1.9]));
    for (let i = 0; i < 4; i++) k2.add('metal', G.box(0.74, 0.74, 0.08), mat([0, 0, 1.0 + i * 0.38]));
    k2.add('dark', G.box(0.7, 0.7, 0.2), mat([0, 0, 3.1]));
    b.add(k2.build(M));
    pitch.add(b);
    const mz = new THREE.Object3D(); mz.position.set(0, 0, 3.3); b.add(mz);
    muzzles.push(mz); barrels.push(b);
    kp.add('dark', G.box(1.0, 0.7, 0.8), mat([0, 0, 0]));
    pitch.position.set(0, 0.95, 0.3);
  } else {
    // railgun: long twin-rail barrel with glowing magnetic coils
    kb.add('dark', G.cyl(1.3, 1.5, 0.45, 24), mat([0, 0.22, 0]));
    ky.add('hull', G.rbox(2.2, 1.0, 2.8, 0.22), mat([0, 0.95, -0.4]));
    ky.add('accent', G.rbox(2.3, 0.25, 1.6, 0.08), mat([0, 1.4, -0.7]));
    ky.add('dark', G.rbox(0.5, 0.9, 1.8, 0.1), mat([1.25, 0.9, -0.5]));
    ky.add('dark', G.rbox(0.5, 0.9, 1.8, 0.1), mat([-1.25, 0.9, -0.5]));
    const b = new THREE.Group();
    const kb2 = new Kit();
    kb2.add('gun', G.box(0.22, 0.12, 5.2), mat([0, 0.2, 2.6]));
    kb2.add('gun', G.box(0.22, 0.12, 5.2), mat([0, -0.2, 2.6]));
    kb2.add('dark', G.box(0.5, 0.14, 4.8), mat([0, 0, 2.3]));
    for (let i = 0; i < 7; i++) {
      kb2.add('metal', G.rbox(0.62, 0.7, 0.22, 0.05), mat([0, 0, 0.8 + i * 0.6]));
      kb2.add('coil', G.box(0.64, 0.08, 0.1), mat([0, 0.36, 0.8 + i * 0.6]));
    }
    kb2.add('dark', G.rbox(0.8, 0.8, 0.5, 0.08), mat([0, 0, 5.2]));
    b.add(kb2.build(M));
    pitch.add(b);
    const mz = new THREE.Object3D(); mz.position.set(0, 0, 5.6); b.add(mz);
    muzzles.push(mz); barrels.push(b);
    kp.add('dark', G.rbox(1.4, 0.9, 1.4, 0.12), mat([0, 0, 0.1]));
    pitch.position.set(0, 1.0, 0.4);
  }
  if (fixed) { kb = gunCasing(kind, pitch.position.y); ky = new Kit(); }
  dress(Object.keys(ky.parts).length ? ky : kb, style, kind);
  root.add(kb.build(M));
  if (Object.keys(ky.parts).length) yaw.add(ky.build(M));
  pitch.add(kp.build(M));
  root.scale.setScalar(scale);
  const recoilDist = { laser: 0.35, rail: 0.8, auto: 0.06, plasma: 0.55, flak: 0.25, beam: 0.15, gauss: 0.9, scatter: 0.4, ion: 0.3, pd: 0.15, gatling: 0.05, clan: 0.45, driver: 0.7, neutron: 0.6, lance: 0.2, mortar: 0.9, repeater: 0.12 }[kind] ?? 0.3;
  return { root, yaw, pitch, muzzles, barrels, kind, recoil: barrels.map(() => 0), baseZ: barrels.map((b) => b.position.z), recoilDist, rotor: kind === 'auto' || kind === 'gatling' ? barrels[0] : null, spin: 0, next: 0, fixed };
}

// Fixed gun: a low armoured casing faired into the hull; only the barrels gimbal a few degrees inside it.
function gunCasing(kind, h) {
  const k = new Kit();
  const heavy = kind === 'gauss' || kind === 'plasma' || kind === 'rail' || kind === 'driver' || kind === 'neutron' || kind === 'lance' || kind === 'mortar';
  const w = heavy ? 2.1 : 1.6, L = heavy ? 4.4 : 3.4, z0 = -L * 0.62;
  k.add('hull', G.loft([[z0, w * 0.55, h * 0.45, 0.02, 0, 2.6], [z0 + L * 0.3, w, h + 0.32, 0.02, 0, 3.2], [z0 + L * 0.78, w, h + 0.28, 0.02, 0, 3.2], [z0 + L, w * 0.62, h + 0.12, 0.02, 0, 2.6]], 20), mat());
  k.add('accent', G.box(w * 0.28, 0.06, L * 0.5), mat([0, h + 0.33, z0 + L * 0.5]));
  k.addMirrored('dark', G.box(0.16, 0.34, L * 0.86), mat([w / 2 - 0.02, 0.17, z0 + L * 0.5]));
  k.add('dark', G.cyl(0.42, 0.42, 0.3, 16), mat([0, h, z0 + L], [Math.PI / 2, 0, 0]));
  k.add('gun', G.box(w * 0.7, 0.12, 0.4), mat([0, 0.06, z0 + 0.2]));
  return k;
}

// Maker's styling dressed onto an outfit model, so kit from each seller looks like it came from there:
// Helion high-tech is faired and glowing, Combine kit is boxed and stencilled, Clan kit is welded scrap.
const _kb = new THREE.Box3();
function kitBox(k) {
  _kb.makeEmpty();
  for (const list of Object.values(k.parts)) for (const g of list) { g.computeBoundingBox(); _kb.union(g.boundingBox); }
  return _kb;
}
function dress(k, style, tag = '', top = true) {
  if (style !== 'helion' && style !== 'combine' && style !== 'clan') return;
  const b = kitBox(k);
  if (b.isEmpty()) return;
  const s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  const w = s.x, d = s.z, y0 = b.min.y, y1 = b.max.y, u = Math.min(w, d);
  const sh = top ? s.y * 0.6 : Math.min(s.y * 0.6, u * 0.28);
  const r = rng(Array.from(String(tag) + style).reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 99991, 7));
  if (style === 'helion') {
    k.addMirrored('hull', G.rbox(u * 0.07, sh, d * 0.78, u * 0.03), mat([b.max.x + u * 0.02, y0 + sh * 0.55, c.z - d * 0.04]));
    k.addMirrored('coil', G.box(u * 0.02, u * 0.025, d * 0.6), mat([b.max.x + u * 0.06, y0 + sh * 0.75, c.z - d * 0.04]));
    k.addMirrored('accent', G.box(u * 0.025, sh * 0.5, u * 0.18), mat([b.max.x + u * 0.04, y0 + sh * 0.55, b.min.z + d * 0.12], [0.5, 0, 0]));
    if (top) {
      const ch = Math.max(0.08, s.y * 0.12);
      k.add('accent', G.box(u * 0.04, ch * 1.6, d * 0.2), mat([c.x, y1 + ch * 0.3, c.z - d * 0.1], [0.3, 0, 0]));
      k.add('coil', G.box(u * 0.05, ch * 0.5, d * 0.14), mat([c.x, y1 - ch * 0.1, c.z + d * 0.04]));
    }
  } else if (style === 'combine') {
    k.addMirrored('gun', G.box(u * 0.06, sh, d * 0.9), mat([b.max.x + u * 0.03, y0 + sh * 0.5, c.z]));
    for (let i = 0; i < 3; i++) k.addMirrored('dark', G.box(u * 0.02, sh * 0.12, d * 0.5), mat([b.max.x + u * 0.065, y0 + sh * (0.3 + i * 0.2), c.z]));
    const n = 6, cl = d * 0.8 / n;
    for (let i = 0; i < n; i++) k.addMirrored(i % 2 ? 'dark' : 'accent', G.box(u * 0.065, u * 0.03, cl), mat([b.max.x + u * 0.03, y0 + sh + u * 0.012, b.min.z + d * 0.1 + (i + 0.5) * cl]));
    k.add('amber', G.box(u * 0.07, u * 0.06, u * 0.07), mat([b.max.x + u * 0.03, y0 + sh + u * 0.03, b.min.z + d * 0.1]));
    k.addMirrored('metal', G.box(u * 0.09, sh * 0.3, u * 0.09), mat([b.max.x + u * 0.07, y0 + sh * 0.5, b.max.z - d * 0.08]));
    k.addMirrored('metal', G.box(u * 0.09, sh * 0.3, u * 0.09), mat([b.max.x + u * 0.07, y0 + sh * 0.5, b.min.z + d * 0.08]));
  } else {
    for (let i = 0; i < 3; i++) {
      const side = i % 2 ? 1 : -1, pw = d * (0.25 + r() * 0.25), ph = sh * (0.5 + r() * 0.4);
      k.add(r() < 0.5 ? 'metal' : 'dark', G.box(u * 0.05, ph, pw), mat([side * (b.max.x + u * 0.02), y0 + ph * 0.5 + r() * sh * 0.3, b.min.z + d * (0.2 + r() * 0.6)], [r() * 0.2 - 0.1, 0, side * (0.06 + r() * 0.1)]));
    }
    k.add('accent', G.box(u * 0.06, sh * 0.8, u * 0.14), mat([b.max.x + u * 0.05, y0 + sh * 0.5, c.z + d * 0.1], [0.6, 0, 0]));
    k.add('accent', G.box(u * 0.06, sh * 0.8, u * 0.14), mat([b.max.x + u * 0.05, y0 + sh * 0.5, c.z - d * 0.1], [0.6, 0, 0]));
    for (let i = 0; i < 5; i++) k.add('metal', G.cyl(u * 0.025, u * 0.025, u * 0.03, 6), mat([-b.max.x - u * 0.04, y0 + sh * 0.8, b.min.z + d * (0.15 + i * 0.17)], [0, 0, Math.PI / 2]));
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 1 : -1, L = u * (0.16 + r() * 0.12), z = b.min.z + d * (0.15 + i * 0.2 + r() * 0.05);
      k.add('gun', G.cyl(0, u * 0.045, L, 6), mat([side * (b.max.x + u * 0.04 + L * 0.4), y0 + sh * (0.5 + r() * 0.3), z], [0, 0, side * (-Math.PI / 2 + (r() - 0.5) * 0.5)]));
    }
  }
}

export function buildGun(M, kind = 'laser', scale = 1, style = '') {
  return buildTurret(M, kind, scale, true, style);
}

// Missile bay: armoured box flush with the hull, a grid of hatched launch cells and hazard trim.
export function buildMissileBay(M, O, scale = 1, style = '') {
  const root = new THREE.Group(), k = new Kit(), tubes = [];
  const n = O.tubes, cols = n >= 6 ? 3 : n >= 2 ? 2 : 1, rows = Math.ceil(n / cols);
  const torp = O.bay === 'torp';
  const cw = torp ? 1.3 : n >= 6 ? 0.62 : 0.9, cl = torp ? 3.2 : cw;
  const W = cols * cw + 0.5, L = rows * cl + 0.5, H = torp ? 0.6 : 0.45;
  k.add('dark', G.rbox(W + 0.4, H, L + 0.4, 0.1), mat([0, H / 2, 0]));
  k.add('hull', G.rbox(W, 0.1, L, 0.04), mat([0, H + 0.03, 0]));
  const stripes = Math.max(2, Math.round(L / 0.42));
  for (let i = 0; i < stripes; i++) k.addMirrored(i % 2 ? 'accent' : 'gun', G.box(0.14, 0.06, L / stripes), mat([W / 2 + 0.08, H + 0.01, -L / 2 + (i + 0.5) * (L / stripes)]));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r * cols + c >= n) continue;
      const x = (c - (cols - 1) / 2) * cw, z = (r - (rows - 1) / 2) * cl;
      k.add('gun', G.box(cw * 0.86, 0.08, cl * 0.86), mat([x, H + 0.09, z]));
      k.add('metal', G.box(cw * 0.7, 0.06, cl * 0.7), mat([x, H + 0.15, z]));
      k.add('dark', G.box(cw * 0.1, 0.08, cl * 0.6), mat([x, H + 0.2, z]));
      const o = new THREE.Object3D(); o.position.set(x, H + 0.4, z); root.add(o); tubes.push(o);
    }
  }
  k.add('amber', G.box(0.16, 0.08, 0.16), mat([W / 2 - 0.1, H + 0.1, L / 2 + 0.05]));
  dress(k, style, O.bay + n, false);
  root.add(k.build(M));
  root.scale.setScalar(scale);
  return { root, tubes, next: 0, side: 0 };
}

function shipBase(name, M) {
  return { name, group: new THREE.Group(), turrets: [], guns: [], launchers: [], gunMounts: [], turretMounts: [], missileBays: [], slots: null, style: 'std', engines: [], navLights: [], M, radius: 10, hitSpheres: [], hardpoints: [], cockpit: new THREE.Vector3(0, 2, 6) };
}

function scatterGreebles(k, r, n, box, keys = ['dark', 'metal', 'gun']) {
  for (let i = 0; i < n; i++) {
    const x = box.x0 + r() * (box.x1 - box.x0), z = box.z0 + r() * (box.z1 - box.z0);
    const w = 0.15 + r() * box.s, h = 0.08 + r() * box.s * 0.5, d = 0.2 + r() * box.s * 1.5;
    const key = keys[Math.floor(r() * keys.length)];
    if (r() < 0.2) k.add(key, G.cyl(w * 0.5, w * 0.5, d, 10), mat([x, box.y + w * 0.4, z], [Math.PI / 2, 0, 0]));
    else k.add(key, G.box(w, h, d), mat([x, box.y + h / 2, z]));
  }
}

// ---------------------------------------------------------------- surface greebles
// Detail parts are dropped onto the outer hull by casting axis-aligned rays against the built model,
// so they sit on whatever surface a ray from outside reaches first. Results are cached per hull design.
const GREEBLE_SOLID = new Set(['hull', 'accent', 'dark', 'metal', 'gun']);
const GREEBLE_BLOCK = new Set(['glass', 'nozzle', 'engine', 'light', 'coil', 'plasma', 'amber', 'window']);
const GRID = 48;
const greebleCache = new Map();

function surfaceGrid(group) {
  const T = [], blocked = [], keys = [];
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  group.traverse((o) => {
    if (!o.isMesh || !(GREEBLE_SOLID.has(o.name) || GREEBLE_BLOCK.has(o.name))) return;
    const pos = o.geometry.attributes.position, idx = o.geometry.index;
    const n = idx ? idx.count : pos.count, block = GREEBLE_BLOCK.has(o.name);
    for (let i = 0; i < n; i += 3) {
      for (let j = 0; j < 3; j++) {
        const vi = idx ? idx.getX(i + j) : i + j;
        for (let a = 0; a < 3; a++) {
          const c = pos.getComponent(vi, a);
          T.push(c);
          if (c < min[a]) min[a] = c;
          if (c > max[a]) max[a] = c;
        }
      }
      blocked.push(block);
      keys.push(o.name);
    }
  });
  const count = blocked.length;
  if (!count) return null;
  const grids = [0, 1, 2].map((a) => {
    const u = (a + 1) % 3, v = (a + 2) % 3;
    const su = GRID / (max[u] - min[u] + 1e-6), sv = GRID / (max[v] - min[v] + 1e-6);
    const cells = Array.from({ length: GRID * GRID }, () => []);
    for (let t = 0; t < count; t++) {
      const o = t * 9;
      const u0 = Math.min(T[o + u], T[o + 3 + u], T[o + 6 + u]), u1 = Math.max(T[o + u], T[o + 3 + u], T[o + 6 + u]);
      const v0 = Math.min(T[o + v], T[o + 3 + v], T[o + 6 + v]), v1 = Math.max(T[o + v], T[o + 3 + v], T[o + 6 + v]);
      const cu0 = Math.max(0, Math.floor((u0 - min[u]) * su)), cu1 = Math.min(GRID - 1, Math.floor((u1 - min[u]) * su));
      const cv0 = Math.max(0, Math.floor((v0 - min[v]) * sv)), cv1 = Math.min(GRID - 1, Math.floor((v1 - min[v]) * sv));
      for (let cu = cu0; cu <= cu1; cu++) for (let cv = cv0; cv <= cv1; cv++) cells[cu * GRID + cv].push(t);
    }
    return { u, v, su, sv, cells };
  });
  // ray travelling along -s*axis a through plane point (pu, pv); returns the first outward-facing solid hit
  const cast = (a, s, pu, pv) => {
    const g = grids[a];
    const cu = Math.floor((pu - min[g.u]) * g.su), cv = Math.floor((pv - min[g.v]) * g.sv);
    if (cu < 0 || cv < 0 || cu >= GRID || cv >= GRID) return null;
    let best = -Infinity, bt = -1;
    for (const t of g.cells[cu * GRID + cv]) {
      const o = t * 9;
      const ax = T[o + g.u], ay = T[o + g.v], bx = T[o + 3 + g.u], by = T[o + 3 + g.v], cx = T[o + 6 + g.u], cy = T[o + 6 + g.v];
      const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(d) < 1e-12) continue;
      const l1 = ((by - cy) * (pu - cx) + (cx - bx) * (pv - cy)) / d;
      const l2 = ((cy - ay) * (pu - cx) + (ax - cx) * (pv - cy)) / d;
      const l3 = 1 - l1 - l2;
      if (l1 < 0 || l2 < 0 || l3 < 0) continue;
      const h = (l1 * T[o + a] + l2 * T[o + 3 + a] + l3 * T[o + 6 + a]) * s;
      if (h > best) { best = h; bt = t; }
    }
    if (bt < 0 || blocked[bt]) return null;
    const o = bt * 9;
    const e1 = new THREE.Vector3(T[o + 3] - T[o], T[o + 4] - T[o + 1], T[o + 5] - T[o + 2]);
    const e2 = new THREE.Vector3(T[o + 6] - T[o], T[o + 7] - T[o + 1], T[o + 8] - T[o + 2]);
    const n = e1.cross(e2).normalize();
    if (n.getComponent(a) * s < 0.55) return null;
    const p = new THREE.Vector3();
    p.setComponent(a, best * s); p.setComponent(g.u, pu); p.setComponent(g.v, pv);
    return { p, n, h: best, key: keys[bt] };
  };
  return { cast, min, max, count };
}

function greebleFrame(p, n) {
  const tz = new THREE.Vector3(0, 0, 1).addScaledVector(n, -n.z);
  if (tz.lengthSq() < 0.12) tz.set(1, 0, 0).addScaledVector(n, -n.x);
  tz.normalize();
  const tx = new THREE.Vector3().crossVectors(n, tz);
  return new THREE.Matrix4().makeBasis(tx, n, tz).setPosition(p);
}

function makeGreebles(ship, S, keepOut = []) {
  const R = ship.radius;
  const r = rng(Math.round(R * 97) + S.count);
  const base = THREE.MathUtils.clamp(R * 0.013, 0.12, 1.8);
  const style = ship.style;
  const asym = style === 'pirate';
  const tries = Math.round(THREE.MathUtils.clamp(R * 6.5, 68, 760) * ({ sleek: 0.4, pirate: 1.15, armor: 0.85 }[style] || 0.85));
  const big = R > 30;
  const excl = [
    ...ship.hardpoints.map((h) => [new THREE.Vector3().fromArray(h.p), 2.6 * h.s + base]),
    ...(ship.slots ? ship.slots.m.map((h) => [new THREE.Vector3().fromArray(h.p), 3 * h.s + base]) : []),
    ...ship.launchers.map((o) => [o.position.clone(), base * 4]),
    ...ship.engines.map((e) => [e.plume.position.clone(), e.radius * 1.8]),
  ];
  const k = new Kit();
  const { min, max } = S;
  for (let i = 0; i < tries; i++) {
    const q = r();
    const [a, s] = q < 0.45 ? [1, 1] : q < 0.8 ? [0, asym && r() < 0.5 ? -1 : 1] : [1, -1];
    const u = (a + 1) % 3, v = (a + 2) % 3;
    const pu = min[u] + r() * (max[u] - min[u]);
    // sample the port half only; everything is mirrored to starboard
    const pv = a === 1 && !asym ? r() * max[v] : min[v] + r() * (max[v] - min[v]);
    const hit = S.cast(a, s, pu, pv);
    if (!hit || excl.some(([c, d]) => c.distanceTo(hit.p) < d)) continue;
    const t = r();
    const kind = style === 'sleek' ? (t < 0.58 ? 'plate' : t < 0.76 ? 'vent' : t < 0.88 ? 'rcs' : big ? 'windows' : 'hatch')
      : style === 'armor' ? (t < 0.52 ? 'armor' : t < 0.66 ? 'vent' : t < 0.78 ? 'radiator' : t < 0.88 ? 'rcs' : t < 0.95 ? 'hatch' : 'pipe')
      : asym && t < 0.28 ? 'scrap' : asym && t < 0.36 ? 'girder' : t < 0.34 ? 'plate' : t < 0.48 ? 'vent' : t < 0.60 ? 'pipe' : t < 0.72 ? 'radiator' : t < 0.82 ? 'rcs' : t < 0.92 ? 'hatch' : big ? 'windows' : 'plate';
    const w = base * (1 + r() * 3), d = kind === 'pipe' ? base * (4 + r() * 8) : base * (1.5 + r() * 5);
    const e = Math.max(w, d) * 0.5;
    let flat = true;
    for (const [du, dv] of [[e, e], [-e, e], [e, -e], [-e, -e]]) {
      const c = S.cast(a, s, pu + du, pv + dv);
      if (!c || Math.abs(c.h - hit.h) > base * 0.5 + e * 0.25) { flat = false; break; }
    }
    if (!flat) continue;
    // keep painted markings clear, on both the sampled side and its mirror
    const mir = _pv.set(-hit.p.x, hit.p.y, hit.p.z);
    if (keepOut.some((b) => b.distanceToPoint(hit.p) < e + base || b.distanceToPoint(mir) < e + base)) continue;
    const F = greebleFrame(hit.p.addScaledVector(hit.n, -base * 0.03), hit.n);
    const add = (key, geo, local) => {
      const m = F.clone().multiply(local);
      if (!asym && Math.abs(hit.p.x) > e + base) k.addMirrored(key, geo, m); else k.add(key, geo, m);
    };
    if (kind === 'scrap') {
      // welded-on patch plate, slightly skewed, with a weld bead along one edge
      const h = base * (0.12 + r() * 0.3), pw = w * (1.2 + r()), pd = d * (1.1 + r());
      add(['hull', 'accent', 'dark', 'dark'][Math.floor(r() * 4)], G.box(pw, h, pd), mat([0, h / 2, 0], [(r() - 0.5) * 0.12, (r() - 0.5) * 0.9, (r() - 0.5) * 0.12]));
      add('metal', G.box(pw * 1.02, h * 0.5, base * 0.12), mat([0, h, pd * 0.48]));
      if (r() < 0.5) for (let j = 0; j < 3; j++) add('gun', G.cyl(base * 0.09, base * 0.09, h * 0.6, 6), mat([(j - 1) * pw * 0.35, h, -pd * 0.4]));
    } else if (kind === 'girder') {
      const gl = d * 1.6, gh = base * (0.5 + r() * 0.6);
      for (const x of [-w * 0.35, w * 0.35]) add('metal', G.box(base * 0.14, base * 0.14, gl), mat([x, gh, 0]));
      for (let j = 0; j < 4; j++) add('dark', G.box(w * 0.75, base * 0.1, base * 0.1), mat([0, gh, -gl / 2 + (j + 0.5) * gl / 4], [0, 0, (j % 2 ? 0.5 : -0.5)]));
      for (const z of [-gl * 0.45, gl * 0.45]) add('gun', G.box(w * 0.8, gh, base * 0.2), mat([0, gh / 2, z]));
    } else if (kind === 'armor') {
      const h = base * (0.5 + r() * 0.6), pw = w * 1.5, pd = d * 1.4;
      add(r() < 0.55 ? 'dark' : 'hull', G.rbox(pw, h, pd, Math.min(h * 0.4, base * 0.3)), mat([0, h / 2, 0]));
      add('gun', G.box(pw * 0.92, base * 0.1, base * 0.12), mat([0, h, pd * 0.32]));
      add('gun', G.box(pw * 0.92, base * 0.1, base * 0.12), mat([0, h, -pd * 0.32]));
    } else if (kind === 'plate') {
      const h = base * (style === 'sleek' ? 0.06 + r() * 0.1 : 0.15 + r() * 0.35);
      add(r() < 0.6 ? 'dark' : 'hull', G.box(w, h, d), mat([0, h / 2, 0]));
      if (r() < 0.4) add('gun', G.box(w * 0.6, h * 0.6, d * 0.4), mat([0, h + h * 0.3, (r() - 0.5) * d * 0.4]));
    } else if (kind === 'vent') {
      const h = base * 0.4, n = 3 + Math.floor(r() * 4);
      add('dark', G.box(w, h, d), mat([0, h / 2, 0]));
      for (let j = 0; j < n; j++) add('gun', G.box(w * 0.86, base * 0.12, base * 0.16), mat([0, h + base * 0.06, -d * 0.4 + (j + 0.5) * (d * 0.8 / n)]));
    } else if (kind === 'pipe') {
      const pr = base * (0.12 + r() * 0.14);
      for (const x of r() < 0.5 ? [0] : [-pr * 1.5, pr * 1.5]) add('metal', G.cyl(pr, pr, d, 8), mat([x, pr, 0], [Math.PI / 2, 0, 0]));
      for (const z of [-d * 0.36, d * 0.36]) add('dark', G.box(pr * 6, pr * 2.8, base * 0.3), mat([0, pr * 1.4, z]));
    } else if (kind === 'rcs') {
      // 4-nozzle Reaction Control System thruster quad pod
      const rs = base * (0.75 + r() * 0.45), rh = base * 0.42;
      add('dark', G.rbox(rs * 1.4, rh, rs * 1.4, rs * 0.16), mat([0, rh * 0.5, 0]));
      add('metal', G.cyl(rs * 0.36, rs * 0.44, rh * 0.55, 8), mat([0, rh + rh * 0.15, 0]));
      for (let j = 0; j < 4; j++) {
        const ang = j * Math.PI / 2 + Math.PI / 4;
        add('gun', G.cyl(rs * 0.08, rs * 0.15, rs * 0.48, 8), mat([Math.cos(ang) * rs * 0.56, rh * 0.65, Math.sin(ang) * rs * 0.56], [Math.sin(ang) * 0.95, 0, -Math.cos(ang) * 0.95]));
      }
    } else if (kind === 'hatch') {
      // bolted pressure access hatch with collar ring, corner fasteners & crossbar latch
      const hw = Math.min(w, d) * 0.72, hh = base * 0.24;
      add('dark', G.rbox(hw * 1.12, hh, hw * 1.12, hh * 0.35), mat([0, hh * 0.5, 0]));
      add('hull', G.rbox(hw * 0.86, hh * 0.65, hw * 0.86, hh * 0.2), mat([0, hh + hh * 0.18, 0]));
      add('metal', G.box(hw * 0.48, base * 0.09, base * 0.1), mat([0, hh * 1.65, 0]));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        add('metal', G.cyl(base * 0.08, base * 0.08, hh * 0.5, 6), mat([sx * hw * 0.48, hh, sz * hw * 0.48]));
      }
    } else if (kind === 'radiator') {
      // parallel finned heat-rejection manifold
      const rh = base * (0.48 + r() * 0.32), nf = 4 + Math.floor(r() * 4);
      add('dark', G.box(w * 0.95, base * 0.18, d * 0.95), mat([0, base * 0.09, 0]));
      for (let j = 0; j < nf; j++) {
        const z = -d * 0.4 + (j + 0.5) * (d * 0.8 / nf);
        add('metal', G.box(w * 0.88, rh, base * 0.08), mat([0, base * 0.18 + rh * 0.5, z]));
      }
      add('gun', G.cyl(base * 0.12, base * 0.12, d * 0.92, 6), mat([w * 0.44, base * 0.24, 0], [Math.PI / 2, 0, 0]));
    } else if (kind === 'dome') {
      const dr = base * (0.4 + r() * 0.6);
      add('dark', G.cyl(dr * 1.15, dr * 1.25, base * 0.2, 14), mat([0, base * 0.1, 0]));
      add(r() < 0.5 ? 'hull' : 'metal', G.sphere(dr, 14, 8), mat([0, base * 0.2, 0], [0, 0, 0], [1, 0.55, 1]));
    } else if (kind === 'mast') {
      const mh = base * (3 + r() * 5);
      add('dark', G.box(base * 0.6, base * 0.3, base * 0.6), mat([0, base * 0.15, 0]));
      add('metal', G.cyl(base * 0.05, base * 0.08, mh, 6), mat([0, mh / 2, 0]));
      if (r() < 0.5) add('metal', G.box(base * 1.2, base * 0.05, base * 0.05), mat([0, mh * 0.8, 0]));
    } else if (kind === 'cluster') {
      const n = 2 + Math.floor(r() * 3);
      for (let j = 0; j < n; j++) {
        const bw = base * (0.3 + r() * 0.8), bh = base * (0.2 + r() * 0.7), bd = base * (0.3 + r() * 1.2);
        add(r() < 0.5 ? 'gun' : 'dark', G.box(bw, bh, bd), mat([(r() - 0.5) * w * 0.6, bh / 2, (r() - 0.5) * d * 0.6]));
      }
      if (r() < 0.25) add('amber', G.box(base * 0.25, base * 0.12, base * 0.25), mat([0, base * 0.9, 0]));
    } else {
      const n = 3 + Math.floor(r() * 6), step = base * 0.9;
      add('dark', G.box(base * 0.6, base * 0.08, step * n + base * 0.3), mat([0, base * 0.04, 0]));
      for (let j = 0; j < n; j++) add('window', G.box(base * 0.4, base * 0.1, base * 0.5), mat([0, base * 0.09, (j - (n - 1) / 2) * step]));
    }
  }
  if (!Object.keys(k.parts).length) return [];
  return k.build(ship.M, { uvTile: { hull: 4, accent: 4, dark: 4 } }).children.map((m) => {
    m.geometry.userData.shared = true;
    return { key: m.name, geo: m.geometry };
  });
}

function addGreebles(ship, S0) {
  const S = S0 || surfaceGrid(ship.group);
  if (!S) return ship;
  const id = `${ship.name}|${S.count}|${ship.radius}`;
  const decals = addDecals(ship, S, id);
  if (!greebleCache.has(id)) greebleCache.set(id, makeGreebles(ship, S, decals));
  const g = new THREE.Group();
  for (const { key, geo } of greebleCache.get(id)) {
    const m = new THREE.Mesh(geo, ship.M[key]);
    m.name = key;
    m.castShadow = m.receiveShadow = !ship.M[key].userData.noShadow;
    g.add(m);
  }
  ship.group.add(g);
  return ship;
}

// painted markings: ship names on each flank plus any design decals, wrapped onto the hull surface and
// oriented so text reads left to right from outside
const decalMats = new Map(), decalGeos = new Map();
function decalMaterial(kind, dark) {
  const key = `${kind}|${dark}`;
  if (decalMats.has(key)) return decalMats.get(key);
  const H = 128, cv = document.createElement('canvas'), c = cv.getContext('2d');
  if (kind === '+') {
    cv.width = cv.height = H;
    c.fillStyle = '#c4161c';
    c.fillRect(H * 0.36, H * 0.06, H * 0.28, H * 0.88);
    c.fillRect(H * 0.06, H * 0.36, H * 0.88, H * 0.28);
  } else {
    const font = `900 ${Math.round(H * 0.74)}px "Arial Black", "Arial", Helvetica, sans-serif`;
    c.font = font;
    cv.width = Math.ceil(c.measureText(kind).width + H * 0.4);
    cv.height = H;
    c.font = font;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = H * 0.07;
    c.strokeStyle = dark ? 'rgba(236,238,240,0.55)' : 'rgba(20,22,26,0.55)';
    c.strokeText(kind, cv.width / 2, H * 0.54);
    c.fillStyle = dark ? '#1c1e22' : '#eceef0';
    c.fillText(kind, cv.width / 2, H * 0.54);
  }
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, metalness: 0.15, roughness: 0.78, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  m.userData.noShadow = true;
  m.userData.aspect = cv.width / cv.height;
  decalMats.set(key, m);
  return m;
}

// a w x h grid laid onto the hull along axis a from side s, centred on (cu, cv) in that axis' cast plane;
// null when it would hang off an edge, fold around a corner or cross a step
const DECAL_AX = [[1, 2], [2, 0], [0, 1]];
function wrapDecal(S, a, s, cu, cv, w, h, key, along) {
  // image right/up in ship space: sides read toward -s*z with +y up; top/bottom read along x with +z up,
  // or with `along`, read toward -z with -x up (upright when seen from the +x flank)
  const at = (fx, fy) => {
    const p = [0, 0, 0];
    if (a === 0) { p[1] = cu + fy * h; p[2] = cv - s * fx * w; } else if (a === 1 && along) { p[0] = cu - fy * h; p[2] = cv - fx * w; } else if (a === 1) { p[2] = cu + fy * h; p[0] = cv - s * fx * w; } else { p[0] = cu - s * fx * w; p[1] = cv + fy * h; }
    return p;
  };
  const nx = Math.max(4, Math.min(24, Math.ceil(w / h) * 3)), ny = 4;
  const [iu, iv] = DECAL_AX[a];
  const pos = [], nrm = [], uv = [], d = [];
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const fx = i / nx - 0.5, fy = j / ny - 0.5;
      const p = at(fx, fy);
      const q = S.cast(a, s, p[iu], p[iv]);
      if (!q || q.n.getComponent(a) * s < 0.7 || (key && q.key !== key)) return null;
      d.push(q.h);
      p[a] = q.p.getComponent(a) + s * h * 0.02;
      pos.push(...p);
      nrm.push(q.n.x, q.n.y, q.n.z);
      uv.push(i / nx, j / ny);
    }
  }
  const step = Math.max(w / nx, h / ny) * 1.2;
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const k = j * (nx + 1) + i;
      if ((i < nx && Math.abs(d[k] - d[k + 1]) > step) || (j < ny && Math.abs(d[k] - d[k + nx + 1]) > step)) return null;
    }
  }
  if (Math.max(...d) - Math.min(...d) > h * 0.6) return null;
  // fine pass so small windows and blocks between the mesh vertices still rule a spot out
  for (let j = 0; j <= 12; j++) {
    for (let i = 0; i <= nx * 2; i++) {
      const p = at(i / (nx * 2) - 0.5, j / 12 - 0.5);
      const q = S.cast(a, s, p[iu], p[iv]);
      if (!q || q.n.getComponent(a) * s < 0.7 || (key && q.key !== key)) return null;
    }
  }
  const idx = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * (nx + 1) + i;
      idx.push(k, k + 1, k + nx + 1, k + 1, k + nx + 2, k + nx + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  // face the winding outward
  const A = new THREE.Vector3().fromArray(pos, 0), B = new THREE.Vector3().fromArray(pos, 3), C = new THREE.Vector3().fromArray(pos, (nx + 1) * 3);
  if (B.sub(A).cross(C.sub(A)).getComponent(a) * s < 0) {
    for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]];
    g.setIndex(idx);
  }
  return g;
}

const PLATE_U = [0, ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].flatMap((i) => [i * 0.025, -i * 0.025])];
const PLATE_V = [0, 0.08, -0.08, 0.16, -0.16, 0.24, -0.24, 0.32, -0.32];

// largest clean patch facing out along axis a; height runs along the first in-plane axis, text along the second
function namePlate(S, a, s, R, aspect, key, along, avoid = []) {
  const { min, max } = S, [iu, iv] = along ? [0, 2] : DECAL_AX[a];
  const cu = (min[iu] + max[iu]) / 2, cv = (min[iv] + max[iv]) / 2, du = max[iu] - min[iu], dv = max[iv] - min[iv];
  for (const k of [1, 0.75, 0.55, 0.4, 0.28]) {
    const h = Math.min(R * 0.07, du * 0.22) * k, w = h * aspect;
    if (h < 0.18 || w > dv * 0.8) continue;
    for (const fu of PLATE_U) {
      for (const fv of PLATE_V) {
        const u = cu + fu * du, v = cv + fv * dv, c = along ? S.cast(a, s, v, u) : S.cast(a, s, u, v);
        if (!c || c.n.getComponent(a) * s < 0.85 || (key && c.key !== key)) continue;
        const g = wrapDecal(S, a, s, u, v, w, h, key, along);
        if (!g) continue;
        g.computeBoundingBox();
        if (!avoid.some((b) => b.intersectsBox(g.boundingBox))) return g;
      }
    }
  }
  return null;
}

function addDecals(ship, S, id) {
  const text = ship.name.toUpperCase(), base = ship.M.paint?.[0] || [180, 180, 180];
  const dark = 0.2126 * base[0] + 0.7152 * base[1] + 0.0722 * base[2] > 120;
  const name = decalMaterial(text, dark), list = [[name, null]];
  for (const D of ship.decals || []) list.push([decalMaterial(D.kind, dark), D]);
  const key = `${id}|${text}`;
  if (!decalGeos.has(key)) {
    const out = [], avoid = [];
    // explicit markings first so the name plate can keep clear of them
    for (const [m, D] of [...list.slice(1), list[0]]) {
      const parts = [];
      if (!D) {
        // prefer bare hull plating, sides before the top
        for (const key of ['hull', null]) {
          for (const s of [1, -1]) parts.push(namePlate(S, 0, s, ship.radius, m.userData.aspect, key, false, avoid));
          // long hulls get the top name lengthwise, broad ones across the beam
          const long = S.max[2] - S.min[2] > 2 * (S.max[0] - S.min[0]);
          if (!parts.some(Boolean)) parts.push(namePlate(S, 1, 1, ship.radius, m.userData.aspect, key, long, avoid));
          if (parts.some(Boolean)) break;
        }
      }
      else for (const s of D.a === 0 && D.mirror ? [1, -1] : [D.s || 1]) parts.push(wrapDecal(S, D.a, s, D.u, D.v, D.size * m.userData.aspect, D.size));
      const ok = parts.filter(Boolean);
      const geo = ok.length ? mergeGeometries(ok) : null;
      if (geo) {
        geo.userData.shared = true;
        geo.computeBoundingBox();
        avoid.push(geo.boundingBox.clone().expandByScalar(0.3));
      }
      out.push(geo);
    }
    out.unshift(out.pop());
    decalGeos.set(key, out);
  }
  const boxes = [];
  decalGeos.get(key).forEach((geo, i) => {
    if (!geo) return;
    const mesh = new THREE.Mesh(geo, list[i][0]);
    mesh.name = 'decal';
    mesh.userData.decal = true;
    mesh.receiveShadow = true;
    ship.group.add(mesh);
    if (!geo.boundingBox) geo.computeBoundingBox();
    boxes.push(geo.boundingBox);
  });
  return boxes;
}

// ---------------------------------------------------------------- player frigate (~36 m)
export function buildFrigate(env, liv = 'player') {
  const M = livery(liv, env);
  const ship = shipBase('Valkyrie', M);
  const k = new Kit();
  const r = rng(31);
  const rotZtoX = [0, -Math.PI / 2, 0];

  // main fuselage, side profile extruded across the beam
  const prof = [[-14, -1.7], [-14, 2.1], [-9, 2.7], [1, 2.6], [7, 1.9], [12.5, 0.9], [17.5, 0.1], [17.2, -0.4], [12, -1.2], [5, -1.8], [-6, -2.0]];
  k.add('hull', G.extrude(prof, 3.6, 0.35, 2), mat([0, 0, 0], rotZtoX));
  // lower keel, narrower
  k.add('dark', G.extrude([[-13, -1.6], [-13, -0.2], [9, -0.2], [12, -1.1], [6, -2.6], [-8, -2.7]], 2.4, 0.2), mat([0, 0, 0], rotZtoX));
  // accent stripe on flanks
  k.addMirrored('accent', G.extrude([[-12, 0.6], [-12, 1.25], [8, 1.25], [12.5, 0.4], [12, 0.15], [-12, 0.15]], 0.12, 0.03), mat([2.17, 0, 0], rotZtoX));
  k.addMirrored('dark', G.extrude([[-12, -0.25], [-12, 0.05], [12, 0.05], [12, -0.25]], 0.1, 0.02), mat([2.18, 0, 0], rotZtoX));
  // dorsal deck / spine
  k.add('hull', G.rbox(3.0, 1.0, 15, 0.3), mat([0, 3.0, -3.5]));
  k.add('dark', G.rbox(1.4, 0.5, 9, 0.15), mat([0, 3.6, -5.5]));
  // cockpit canopy with frame
  k.add('glass', G.sphere(1, 32, 16), mat([0, 2.35, 7.6], [0, 0, 0], [1.25, 0.85, 3.0]));
  for (const z of [6.2, 7.6, 9.0]) k.add('dark', G.torus(1, 0.05, 6, 40), mat([0, 2.35, z], [0, 0, 0], [1.27, 0.87 * 1, 1]));
  k.add('dark', G.box(0.12, 0.12, 5.8), mat([0, 3.18, 7.6]));
  k.add('hull', G.rbox(2.4, 0.5, 2.2, 0.15), mat([0, 2.5, 4.3]));
  // chin sensor turret + nose probes
  k.add('dark', G.sphere(0.55, 20, 12), mat([0, -1.6, 12.6]));
  k.add('glass', G.sphere(0.32, 16, 10), mat([0, -1.75, 12.95]));
  k.add('metal', G.cyl(0.04, 0.06, 2.2, 6), mat([0.3, 0.1, 18.4], [Math.PI / 2, 0, 0]));
  k.add('metal', G.cyl(0.04, 0.06, 1.6, 6), mat([-0.3, -0.1, 18.1], [Math.PI / 2, 0, 0]));

  // nacelles (lathed) + pylons
  const nac = [[0.0, 8.5], [0.5, 8.2], [1.1, 7.0], [1.45, 4.5], [1.55, 0], [1.55, -6.5], [1.75, -7.2], [1.75, -9.4], [1.45, -9.8], [1.1, -9.8]];
  k.addMirrored('hull', G.lathe(nac, 32), mat([5.6, -0.2, -2], [Math.PI / 2, 0, 0]));
  k.addMirrored('accent', G.cyl(1.6, 1.6, 0.9, 32, true), mat([5.6, -0.2, 2.5], [Math.PI / 2, 0, 0]));
  k.addMirrored('dark', G.cyl(1.82, 1.82, 0.5, 32), mat([5.6, -0.2, -8.2], [Math.PI / 2, 0, 0]));
  k.addMirrored('dark', G.cyl(1.82, 1.82, 0.3, 32), mat([5.6, -0.2, -6.3], [Math.PI / 2, 0, 0]));
  k.addMirrored('dark', G.cyl(0.5, 0.4, 1.2, 16), mat([5.6, -0.2, 6.6], [Math.PI / 2, 0, 0]));
  k.addMirrored('hull', G.rbox(3.8, 0.7, 9.5, 0.2), mat([3.8, -0.5, -3.5]));
  k.addMirrored('dark', G.rbox(3.6, 0.3, 3, 0.1), mat([3.8, -0.05, -6.5]));
  // nacelle intake grilles
  for (let i = 0; i < 5; i++) k.addMirrored('gun', G.box(0.06, 0.9, 0.5), mat([5.6 + 1.5, -0.2, 3.5 - i * 0.35 - 1.0]));

  // wings: swept, slight anhedral, with flap lines and hardpoint pods
  const wing = [[0, 1.5], [7.5, -3.5], [8.2, -6.8], [0, -8.5]];
  k.addMirrored('hull', G.extrude(wing, 0.4, 0.12), mat([6.8, -0.9, -2.0], [Math.PI / 2, 0, -0.08]));
  k.addMirrored('accent', G.extrude([[6.6, -3.2], [7.6, -3.6], [8.25, -6.7], [7.2, -6.95]], 0.46, 0.04), mat([6.8, -0.9, -2.0], [Math.PI / 2, 0, -0.08]));
  k.addMirrored('dark', G.box(6.5, 0.48, 0.1), mat([10.1, -1.15, -9.0], [0, -0.16, -0.08]));
  // missile pods at wingtip
  k.addMirrored('dark', G.rbox(1.25, 1.1, 5.0, 0.15), mat([15.4, -1.45, -6.0]));
  k.addMirrored('hull', G.rbox(1.3, 0.3, 4.2, 0.08), mat([15.4, -0.85, -6.2]));
  for (const [dx, dy] of [[-0.28, -0.25], [0.28, -0.25], [-0.28, 0.25], [0.28, 0.25]]) {
    k.addMirrored('gun', G.cyl(0.2, 0.2, 0.3, 12), mat([15.4 + dx, -1.45 + dy, -3.45], [Math.PI / 2, 0, 0]));
  }
  // canted tail fins
  k.addMirrored('hull', G.extrude([[0, 0], [-4.2, 0], [-5.6, 3.8], [-4.4, 3.9], [-1.0, 0.9]], 0.3, 0.08), mat([1.5, 3.3, -8.5], [0, 0, -0.32]).multiply(mat([0, 0, 0], [0, -Math.PI / 2, 0])));
  k.addMirrored('accent', G.extrude([[-4.6, 3.0], [-5.6, 3.8], [-4.4, 3.9], [-3.9, 3.0]], 0.34, 0.03), mat([1.5, 3.3, -8.5], [0, 0, -0.32]).multiply(mat([0, 0, 0], [0, -Math.PI / 2, 0])));

  // engine block & bells
  k.add('dark', G.rbox(5.6, 4.2, 3.4, 0.4), mat([0, 0.3, -14.6]));
  k.add('hull', G.rbox(5.0, 0.6, 3.6, 0.15), mat([0, 2.5, -14.4]));
  const bell = [[1.0, 0.4], [1.15, 0], [1.35, -0.6], [1.6, -1.5], [1.7, -1.9]];
  for (const x of [-1.4, 1.4]) {
    k.add('nozzle', G.lathe(bell, 32), mat([x, 0.3, -16.2], [Math.PI / 2, 0, 0]));
    k.add('dark', G.torus(1.02, 0.12, 8, 32), mat([x, 0.3, -16.0]));
    k.add('engine', G.cyl(1.0, 1.0, 0.05, 24), mat([x, 0.3, -16.3], [Math.PI / 2, 0, 0]));
  }
  for (const x of [-5.6, 5.6]) {
    k.add('nozzle', G.lathe([[1.0, 0.2], [1.15, -0.4], [1.35, -1.1]], 24), mat([x, -0.2, -11.8], [Math.PI / 2, 0, 0]));
    k.add('engine', G.cyl(0.95, 0.95, 0.05, 24), mat([x, -0.2, -11.85], [Math.PI / 2, 0, 0]));
  }
  // radiator fins on the deck behind the turret
  for (let i = 0; i < 9; i++) k.add('metal', G.box(2.4, 0.9, 0.08), mat([0, 3.85, -9.0 - i * 0.32]));
  // pipes along flanks
  for (const y of [-0.8, -1.15]) k.addMirrored('metal', G.cyl(0.09, 0.09, 18, 8), mat([2.05, y, -2], [Math.PI / 2, 0, 0]));
  // RCS quads
  for (const [x, y, z] of [[2.3, 0.9, 10.5], [2.3, 1.7, -12.5], [2.3, -0.9, 10.0], [2.3, -1.2, -12.5]]) {
    k.addMirrored('dark', G.rbox(0.6, 0.5, 0.6, 0.08), mat([x, y, z]));
    k.addMirrored('gun', G.cyl(0.1, 0.14, 0.2, 8), mat([x + 0.35, y, z], [0, 0, Math.PI / 2]));
  }
  // antennas
  k.add('metal', G.cyl(0.03, 0.05, 2.6, 6), mat([0.8, 4.4, -12.0], [-0.25, 0, 0]));
  k.add('metal', G.cyl(0.03, 0.05, 1.8, 6), mat([-0.8, 4.1, -12.3], [-0.35, 0, 0]));
  k.add('dark', G.cyl(0.55, 0.05, 0.25, 16), mat([0, 3.95, 1.6 + 6.5]));
  // deck greebles
  scatterGreebles(k, r, 40, { x0: -1.3, x1: 1.3, z0: -10, z1: 3, y: 3.5, s: 0.5 });
  scatterGreebles(k, r, 30, { x0: -1.0, x1: 1.0, z0: -7, z1: 5, y: -2.95, s: 0.45 });
  for (let i = 0; i < 24; i++) {
    const z = -12 + r() * 20, y = -1.4 + r() * 3.4;
    k.addMirrored(r() < 0.5 ? 'dark' : 'gun', G.box(0.15 + r() * 0.2, 0.2 + r() * 0.5, 0.3 + r() * 1.2), mat([2.2, y, z]));
  }

  ship.group.add(k.build(M, { uvTile: { hull: 9, accent: 6, dark: 6 } }));

  ship.hardpoints = [{ p: [0, 3.5, 1.2], flip: 0, s: 1 }, { p: [0, 4.1, -5.6], flip: 0, s: 1 }, { p: [0, -2.7, -2.0], flip: 1, s: 0.9 }];
  ship.cockpit.set(0, 2.75, 8.4);
  for (const x of [15.4, -15.4]) {
    for (const [dx, dy] of [[-0.28, -0.25], [0.28, 0.25]]) {
      const o = new THREE.Object3D(); o.position.set(x + dx, -1.45 + dy, -3.2); ship.group.add(o); ship.launchers.push(o);
    }
  }

  addEngine(ship, M, new THREE.Vector3(1.4, 0.3, -16.3), 1.0, 14);
  addEngine(ship, M, new THREE.Vector3(-1.4, 0.3, -16.3), 1.0, 14);
  addEngine(ship, M, new THREE.Vector3(5.6, -0.2, -12.0), 0.95, 10);
  addEngine(ship, M, new THREE.Vector3(-5.6, -0.2, -12.0), 0.95, 10);

  addLight(ship, new THREE.Vector3(16.1, -1.45, -6.0), 0xff2015, 1.6, 0);
  addLight(ship, new THREE.Vector3(-16.1, -1.45, -6.0), 0x15ff40, 1.6, 0);
  addLight(ship, new THREE.Vector3(0, 4.9, -12.5), 0xffffff, 2.4, 1.2, 0);
  addLight(ship, new THREE.Vector3(0, -2.95, -12.0), 0xff3030, 1.8, 0.9, 0.5);
  addLight(ship, new THREE.Vector3(3.7, 2.7, -13.6), 0xfff0d0, 0.9, 0);
  addLight(ship, new THREE.Vector3(-3.7, 2.7, -13.6), 0xfff0d0, 0.9, 0);

  ship.radius = 19;
  ship.hitSpheres = [[0, 0.5, 9, 3.5], [0, 0.5, 0, 4.2], [0, 0.5, -9, 4.2], [5.6, -0.2, -3, 2.5], [-5.6, -0.2, -3, 2.5], [12, -1.2, -5, 3], [-12, -1.2, -5, 3]];
  return addGreebles(ship);
}

// ---------------------------------------------------------------- pirate raider (~17 m)
export function buildRaider(env) {
  const M = livery('pirate', env);
  const ship = shipBase('Raider', M);
  ship.style = 'pirate';
  const k = new Kit();
  const r = rng(57);
  const rotZtoX = [0, -Math.PI / 2, 0];
  k.add('hull', G.extrude([[-7, -1.0], [-7, 1.3], [-2, 1.6], [3, 1.2], [9, 0.2], [9.2, -0.2], [3, -0.9], [-4, -1.2]], 2.2, 0.25), mat([0, 0, 0], rotZtoX));
  k.add('glass', G.sphere(1, 24, 12), mat([0, 1.15, 3.2], [0, 0, 0], [0.7, 0.55, 2.0]));
  k.add('dark', G.rbox(1.0, 0.4, 3.0, 0.1), mat([0, 1.55, -1.5]));
  // side intakes
  k.addMirrored('dark', G.rbox(1.2, 1.4, 5.5, 0.25), mat([1.7, -0.1, -1.5]));
  k.addMirrored('gun', G.box(0.9, 1.0, 0.1), mat([1.7, -0.1, 1.3]));
  // forward swept blades
  k.addMirrored('hull', G.extrude([[0, -3], [6.5, 2.2], [7.2, 1.6], [1.2, -5.5]], 0.3, 0.08), mat([1.9, -0.2, -0.5], [Math.PI / 2, 0, 0.12]));
  k.addMirrored('accent', G.extrude([[4.8, 0.8], [6.5, 2.2], [7.2, 1.6], [5.4, 0.0]], 0.34, 0.03), mat([1.9, -0.2, -0.5], [Math.PI / 2, 0, 0.12]));
  // vertical blade
  k.add('accent', G.extrude([[0, 0], [-3.8, 0], [-5.4, 2.8], [-4.3, 2.8]], 0.25, 0.06), mat([0, 1.4, -1.2], [0, -Math.PI / 2, 0]));
  // wing guns (fixed)
  for (const x of [5.2, -5.2]) {
    k.add('dark', G.rbox(0.6, 0.6, 3.0, 0.1), mat([x * 1.0, -0.35, 1.5]));
    k.add('gun', G.cyl(0.11, 0.13, 2.6, 10), mat([x, -0.35, 3.8], [Math.PI / 2, 0, 0]));
    k.add('gun', G.cyl(0.18, 0.18, 0.4, 10), mat([x, -0.35, 5.0], [Math.PI / 2, 0, 0]));
    const g = new THREE.Object3D(); g.position.set(x, -0.35, 5.3); ship.group.add(g); ship.guns.push(g);
  }
  // engine
  k.add('dark', G.rbox(2.6, 2.0, 2.4, 0.3), mat([0, 0.1, -7.4]));
  k.add('nozzle', G.lathe([[0.85, 0.3], [0.95, 0], [1.15, -0.7], [1.25, -1.2]], 24), mat([0, 0.1, -8.6], [Math.PI / 2, 0, 0]));
  k.add('engine', G.cyl(0.85, 0.85, 0.05, 20), mat([0, 0.1, -8.75], [Math.PI / 2, 0, 0]));
  scatterGreebles(k, r, 18, { x0: -0.8, x1: 0.8, z0: -6, z1: 1, y: 1.4, s: 0.35 });
  for (let i = 0; i < 10; i++) k.addMirrored('gun', G.box(0.12, 0.3 + r() * 0.4, 0.3 + r() * 0.8), mat([1.15, -0.5 + r(), -6 + r() * 9]));
  ship.group.add(k.build(M, { uvTile: { hull: 7, accent: 5, dark: 5 } }));
  addEngine(ship, M, new THREE.Vector3(0, 0.1, -8.8), 0.85, 9);
  addLight(ship, new THREE.Vector3(9.1, 1.6, 0.6), 0xff2010, 1.2, 1.6, 0);
  addLight(ship, new THREE.Vector3(-9.1, 1.6, 0.6), 0xff2010, 1.2, 1.6, 0.5);
  addLight(ship, new THREE.Vector3(0, 4.2, -6.4), 0xff6020, 1.0, 0.9, 0.2);
  ship.radius = 10;
  ship.hitSpheres = [[0, 0, 4, 2.2], [0, 0, -2, 2.6], [0, 0, -7, 2.0], [4.5, -0.2, 0, 2.2], [-4.5, -0.2, 0, 2.2]];
  ship.hardpoints = [{ p: [0, 1.75, -3.4], flip: 0, s: 0.55 }, { p: [0, -1.25, -2.0], flip: 1, s: 0.55 }];
  return addGreebles(ship);
}

// ---------------------------------------------------------------- pirate cruiser (~150 m)
export function buildCruiser(env, fitted = false) {
  const M = livery('cruiser', env);
  const ship = shipBase('Marauder', M);
  ship.style = 'pirate';
  const k = new Kit();
  const r = rng(91);
  const rotZtoX = [0, -Math.PI / 2, 0];
  k.add('hull', G.extrude([[-70, -10], [-70, 12], [-30, 15], [30, 14], [60, 8], [80, 0], [78, -4], [50, -10], [-20, -14]], 22, 1.5), mat([0, 0, 0], rotZtoX));
  k.add('dark', G.extrude([[-66, -12], [-66, 0], [55, 0], [62, -6], [40, -17], [-40, -18]], 16, 1.0), mat([0, 0, 0], rotZtoX));
  // armour belts
  for (let i = 0; i < 7; i++) {
    const z = -55 + i * 17;
    k.addMirrored(i % 2 ? 'accent' : 'dark', G.rbox(3, 18, 14, 0.8), mat([11.5, 0, z]));
  }
  // superstructure / bridge tower
  k.add('hull', G.rbox(14, 14, 30, 1.5), mat([0, 20, -35]));
  k.add('dark', G.rbox(18, 6, 16, 1.0), mat([0, 30, -38]));
  k.add('glass', G.box(17.5, 1.6, 15), mat([0, 30.5, -37.5]));
  k.add('accent', G.rbox(10, 4, 10, 0.8), mat([0, 35, -40]));
  k.add('metal', G.cyl(0.4, 0.6, 22, 8), mat([3, 46, -42]));
  k.add('metal', G.cyl(0.3, 0.5, 15, 8), mat([-3, 43, -44]));
  k.add('dark', G.cyl(6, 0.6, 2, 24), mat([0, 39, -30], [0.5, 0, 0]));
  // side hangars / sponsons
  k.addMirrored('hull', G.rbox(12, 14, 60, 1.5), mat([19, -2, -15]));
  k.addMirrored('dark', G.box(13, 9, 2), mat([19, -2, 15.2]));
  k.addMirrored('light', G.box(10, 6, 0.4), mat([19, -2, 16.3]));
  // engine cluster
  k.add('dark', G.rbox(34, 26, 14, 2), mat([0, 0, -74]));
  for (const [x, y] of [[-8, 6], [8, 6], [-8, -6], [8, -6]]) {
    k.add('nozzle', G.lathe([[4.2, 1], [4.6, 0], [5.4, -3], [6.0, -5]], 32), mat([x, y, -81], [Math.PI / 2, 0, 0]));
    k.add('engine', G.cyl(4.2, 4.2, 0.2, 24), mat([x, y, -81.2], [Math.PI / 2, 0, 0]));
  }
  // radiator vanes
  for (let i = 0; i < 10; i++) k.addMirrored('metal', G.box(16, 0.4, 3), mat([20, 12 + 0, -50 - i * 3.6], [0, 0, 0.35]));
  // greebles everywhere
  scatterGreebles(k, r, 140, { x0: -9, x1: 9, z0: -65, z1: 50, y: 14.5, s: 3.5 });
  scatterGreebles(k, r, 80, { x0: -7, x1: 7, z0: -60, z1: 45, y: -19, s: 3 });
  for (let i = 0; i < 70; i++) k.addMirrored(r() < 0.5 ? 'dark' : 'gun', G.box(1 + r() * 1.5, 1 + r() * 4, 2 + r() * 8), mat([13.5, -8 + r() * 16, -65 + r() * 120]));
  ship.group.add(k.build(M, { uvTile: { hull: 22, accent: 14, dark: 14 } }));
  const mounts = [[0, 15, 20, 0], [0, 15, 42, 0], [0, -19, 10, 1], [12, 8, -55, 0], [-12, 8, -55, 0]];
  if (fitted) {
    ship.hardpoints = mounts.map(([x, y, z, flip]) => ({ p: [x, y, z], flip, s: 2.6 }));
  }
  for (const [x, y, z, flip] of fitted ? [] : mounts) {
    const t = buildTurret(M, 'laser', 3.2);
    t.root.position.set(x, y, z);
    if (flip) t.root.rotation.z = Math.PI;
    ship.group.add(t.root); ship.turrets.push(t);
  }
  for (const x of [19, -19]) { const o = new THREE.Object3D(); o.position.set(x, 6, 10); ship.group.add(o); ship.launchers.push(o); }
  for (const [x, y] of [[-8, 6], [8, 6], [-8, -6], [8, -6]]) addEngine(ship, M, new THREE.Vector3(x, y, -81.3), 4.2, 45);
  addLight(ship, new THREE.Vector3(3, 57, -42), 0xff2010, 6, 1.0, 0);
  addLight(ship, new THREE.Vector3(26, -2, 10), 0xff2010, 4, 0);
  addLight(ship, new THREE.Vector3(-26, -2, 10), 0x20ff40, 4, 0);
  addLight(ship, new THREE.Vector3(0, -20, 60), 0xffffff, 5, 1.3, 0.4);
  ship.radius = 85;
  ship.hitSpheres = [[0, 0, 55, 12], [0, 0, 30, 17], [0, 0, 5, 19], [0, 0, -20, 19], [0, 0, -45, 19], [0, 0, -70, 18], [0, 22, -36, 12], [19, -2, -15, 10], [-19, -2, -15, 10]];
  return addGreebles(ship);
}

// ---------------------------------------------------------------- Cutlass pirate gunboat (~20 m): welded scrap, asymmetric plating
export function buildCutlass(env, liv = 'cutlass') {
  const M = livery(liv, env);
  const ship = shipBase('Cutlass', M);
  ship.style = 'pirate';
  const k = new Kit();
  const r = rng(203);
  const rotZtoX = [0, -Math.PI / 2, 0];
  k.add('hull', G.extrude([[-8, -1.2], [-8, 1.4], [-3, 1.9], [4, 1.3], [10, 0.1], [10, -0.4], [2, -1.3]], 2.6, 0.2), mat([0, 0, 0], rotZtoX));
  k.add('dark', G.extrude([[-7.5, -1.7], [-7.5, -0.6], [6, -0.6], [8.5, -1.0], [2, -1.9]], 3.4, 0.12), mat([0, 0, 0], rotZtoX));
  k.add('glass', G.sphere(1, 20, 12), mat([0, 1.6, 3.2], [0, 0, 0], [0.75, 0.5, 1.8]));
  k.add('dark', G.rbox(1.3, 0.5, 1.6, 0.1), mat([0, 1.95, 1.0]));
  // bolted scrap plate to port, exposed truss to starboard
  k.add('accent', G.rbox(0.4, 2.2, 7, 0.08), mat([1.55, 0.15, -0.8], [0, 0.04, 0.06]));
  for (let i = 0; i < 6; i++) k.add('metal', G.cyl(0.09, 0.09, 0.3, 6), mat([1.8, i % 2 ? 0.9 : -0.6, -3.8 + i * 1.2], [0, 0, Math.PI / 2]));
  for (let i = 0; i < 5; i++) k.add('dark', G.box(0.2, 0.2, 2.4), mat([-1.75, i % 2 ? 0.7 : -0.7, -5 + i * 1.5], [i % 2 ? 0.5 : -0.5, 0, 0]));
  k.add('dark', G.box(0.2, 1.6, 7.4), mat([-1.95, 0, -2]));
  // stubby wings with forward ram blades
  k.addMirrored('hull', G.extrude([[0, -2.6], [5.6, -1.2], [6.2, 1.0], [5.4, 1.4], [0, 1.9]], 0.35, 0.06), mat([1.3, -0.4, -2.8], [Math.PI / 2, 0, 0]));
  k.addMirrored('accent', G.extrude([[5.2, -1.4], [6.8, 3.4], [6.1, 3.4], [4.8, -0.6]], 0.42, 0.04), mat([1.3, -0.4, -2.8], [Math.PI / 2, 0, 0]));
  k.addMirrored('dark', G.extrude([[0, 0], [2.4, 0], [3.4, 1.8], [2.6, 1.9]], 0.25, 0.04), mat([0.9, 1.3, -6.2], [0, -Math.PI / 2, 0.5]));
  // underslung cannons
  for (const x of [4.2, -4.2]) {
    k.add('dark', G.rbox(0.8, 0.8, 3.6, 0.12), mat([x, -0.95, -0.4]));
    k.add('gun', G.cyl(0.14, 0.16, 3.2, 10), mat([x, -0.95, 2.8], [Math.PI / 2, 0, 0]));
    k.add('gun', G.cyl(0.24, 0.24, 0.5, 10), mat([x, -0.95, 4.4], [Math.PI / 2, 0, 0]));
    const g = new THREE.Object3D(); g.position.set(x, -0.95, 4.8); ship.group.add(g); ship.guns.push(g);
  }
  // twin engine pods of different vintage
  for (const [x, rr] of [[1.6, 0.8], [-1.6, 0.68]]) {
    k.add('dark', G.cyl(rr + 0.25, rr + 0.35, 3.4, 16), mat([x, 0.15, -8.4], [Math.PI / 2, 0, 0]));
    k.add('nozzle', G.lathe([[rr, 0.3], [rr + 0.1, 0], [rr + 0.28, -0.7], [rr + 0.36, -1.1]], 20), mat([x, 0.15, -10.1], [Math.PI / 2, 0, 0]));
    k.add('engine', G.cyl(rr, rr, 0.05, 18), mat([x, 0.15, -10.25], [Math.PI / 2, 0, 0]));
  }
  scatterGreebles(k, r, 22, { x0: -0.9, x1: 0.9, z0: -7, z1: 1, y: 1.6, s: 0.35 });
  for (let i = 0; i < 10; i++) k.add(r() < 0.5 ? 'gun' : 'metal', G.box(0.15, 0.25 + r() * 0.4, 0.3 + r() * 0.9), mat([r() < 0.5 ? 1.35 : -1.35, -0.8 + r() * 1.6, -6 + r() * 9]));
  ship.group.add(k.build(M, { uvTile: { hull: 7, accent: 5, dark: 5 } }));
  addEngine(ship, M, new THREE.Vector3(1.6, 0.15, -10.3), 0.8, 8);
  addEngine(ship, M, new THREE.Vector3(-1.6, 0.15, -10.3), 0.68, 7);
  addLight(ship, new THREE.Vector3(7.4, -0.4, 0.4), 0xff2010, 1.1, 1.4, 0);
  addLight(ship, new THREE.Vector3(-7.4, -0.4, 0.4), 0xff2010, 1.1, 1.4, 0.5);
  addLight(ship, new THREE.Vector3(0, 2.3, 0.6), 0xffa020, 0.7, 2.2, 0.2);
  ship.radius = 11;
  ship.cockpit.set(0, 2.2, 4);
  ship.hitSpheres = [[0, 0, 5, 2.0], [0, 0, 0, 2.6], [0, 0, -6, 2.4], [4.5, -0.4, -1.5, 2.2], [-4.5, -0.4, -1.5, 2.2]];
  ship.hardpoints = [{ p: [0, 2.2, -2.6], flip: 0, s: 0.6 }, { p: [0, -1.95, -1.8], flip: 1, s: 0.6 }];
  return addGreebles(ship);
}

// ---------------------------------------------------------------- Reaver pirate assault frigate (~50 m): ram prow and spiked armour
export function buildReaver(env, liv = 'reaver') {
  const M = livery(liv, env);
  const ship = shipBase('Reaver', M);
  ship.style = 'pirate';
  const k = new Kit();
  const r = rng(211);
  const rotZtoX = [0, -Math.PI / 2, 0];
  k.add('hull', G.extrude([[-22, -3.5], [-22, 4], [-8, 5.5], [10, 4.5], [20, 1.5], [21, -1.5], [8, -4.2], [-12, -4.8]], 8, 0.5), mat([0, 0, 0], rotZtoX));
  k.add('dark', G.extrude([[-21, -5.5], [-21, -2], [14, -2], [17, -3.5], [6, -6], [-14, -6.2]], 10, 0.3), mat([0, 0, 0], rotZtoX));
  // ram prow
  k.add('accent', G.cyl(0.3, 3.6, 11, 6), mat([0, -0.5, 26], [Math.PI / 2, 0, 0], [1, 1, 0.7]));
  k.add('dark', G.cyl(3.8, 4.2, 2, 6), mat([0, -0.5, 20.4], [Math.PI / 2, 0, 0], [1, 1, 0.7]));
  for (const a of [0.6, -0.6, Math.PI - 0.6, Math.PI + 0.6]) k.add('metal', G.cyl(0.05, 0.7, 6, 6), mat([Math.sin(a) * 3.4, -0.5 + Math.cos(a) * 2.4, 22], [Math.PI / 2 - 0.25, 0, -a]));
  // bridge hump
  k.add('hull', G.rbox(6, 3.5, 12, 0.8), mat([0, 6.4, -4]));
  k.add('glass', G.box(5.4, 0.9, 3), mat([0, 7.2, 1.6], [0.35, 0, 0]));
  k.add('dark', G.rbox(4, 1.5, 6, 0.3), mat([0, 8.6, -6]));
  k.add('metal', G.cyl(0.12, 0.2, 7, 6), mat([1.4, 11.5, -8]));
  k.add('metal', G.cyl(0.1, 0.16, 5, 6), mat([-1.2, 10.6, -9]));
  // spiked armour plates along the flanks
  for (let i = 0; i < 5; i++) {
    const z = -16 + i * 7.5;
    k.addMirrored(i % 2 ? 'accent' : 'dark', G.rbox(1.4, 6.5 - i * 0.3, 6, 0.3), mat([5.2, 0, z], [0, 0, 0.08]));
    k.addMirrored('metal', G.cyl(0.05, 0.55, 3.2, 6), mat([6.6, 1.5, z + 1], [0, 0, -Math.PI / 2 + 0.3]));
    k.addMirrored('metal', G.cyl(0.05, 0.45, 2.4, 6), mat([6.4, -2, z - 1], [0, 0, -Math.PI / 2 - 0.4]));
  }
  // missile racks
  k.addMirrored('dark', G.rbox(3, 2.2, 8, 0.3), mat([6.8, 3.8, -10]));
  for (let i = 0; i < 4; i++) k.addMirrored('gun', G.cyl(0.32, 0.32, 0.3, 10), mat([6.0 + (i % 2) * 1.4, 3.6 + Math.floor(i / 2) * 0.9, -5.9], [Math.PI / 2, 0, 0]));
  // engine block
  k.add('dark', G.rbox(14, 10, 6, 0.8), mat([0, 0, -24]));
  for (const [x, y] of [[-3.6, 2.3], [3.6, 2.3], [-3.6, -2.3], [3.6, -2.3]]) {
    k.add('nozzle', G.lathe([[1.7, 0.5], [1.85, 0], [2.2, -1.4], [2.45, -2.2]], 24), mat([x, y, -27.2], [Math.PI / 2, 0, 0]));
    k.add('engine', G.cyl(1.7, 1.7, 0.1, 20), mat([x, y, -27.3], [Math.PI / 2, 0, 0]));
  }
  for (let i = 0; i < 6; i++) k.addMirrored('metal', G.box(5, 0.2, 1.4), mat([9, 2, -14 - i * 1.6], [0, 0, 0.3]));
  // prow cannons
  for (const x of [2.6, -2.6]) {
    k.add('gun', G.cyl(0.3, 0.36, 6, 10), mat([x, -3.6, 19], [Math.PI / 2, 0, 0]));
    const g = new THREE.Object3D(); g.position.set(x, -3.6, 22.2); ship.group.add(g); ship.guns.push(g);
  }
  scatterGreebles(k, r, 70, { x0: -3.5, x1: 3.5, z0: -20, z1: 14, y: 4.8, s: 1.2 });
  scatterGreebles(k, r, 40, { x0: -4, x1: 4, z0: -20, z1: 12, y: -6.2, s: 1.0 });
  ship.group.add(k.build(M, { uvTile: { hull: 12, accent: 8, dark: 8 } }));
  for (const x of [7.4, -7.4]) { const o = new THREE.Object3D(); o.position.set(x, 4, -5.5); ship.group.add(o); ship.launchers.push(o); }
  for (const [x, y] of [[-3.6, 2.3], [3.6, 2.3], [-3.6, -2.3], [3.6, -2.3]]) addEngine(ship, M, new THREE.Vector3(x, y, -27.4), 1.7, 18);
  addLight(ship, new THREE.Vector3(0, 14.6, -8), 0xff2010, 2.4, 1.0, 0);
  addLight(ship, new THREE.Vector3(9.6, 0, -2), 0xff2010, 2, 1.3, 0.3);
  addLight(ship, new THREE.Vector3(-9.6, 0, -2), 0xff2010, 2, 1.3, 0.8);
  ship.radius = 30;
  ship.cockpit.set(0, 8, 2);
  ship.hitSpheres = [[0, -0.5, 24, 3.5], [0, 0, 14, 5.5], [0, 0, 3, 6.5], [0, 0, -8, 7], [0, 0, -19, 7], [0, 6, -4, 4]];
  ship.hardpoints = [{ p: [0, 5.8, 9], flip: 0, s: 1.1 }, { p: [0, 8.6, -10.5], flip: 0, s: 1.0 }, { p: [0, -6.4, 2], flip: 1, s: 1.0 }, { p: [0, -6.4, -12], flip: 1, s: 1.0 }];
  return addGreebles(ship);
}

// ---------------------------------------------------------------- Ravager clan warlord battleship (~190 m): forked prow, salvaged plating
export function buildRavager(env, liv = 'ravager') {
  const M = livery(liv, env);
  const ship = shipBase('Ravager', M);
  ship.style = 'pirate';
  const k = new Kit();
  const r = rng(223);
  const rotZtoX = [0, -Math.PI / 2, 0];
  k.add('hull', G.extrude([[-80, -12], [-80, 14], [-40, 18], [30, 16], [60, 10], [66, -6], [30, -16], [-50, -18]], 34, 2), mat([0, 0, 0], rotZtoX));
  k.add('dark', G.extrude([[-78, -20], [-78, -8], [50, -8], [58, -14], [20, -24], [-50, -25]], 26, 1.2), mat([0, 0, 0], rotZtoX));
  // forked prow: two armoured prongs with siege cannons
  for (const sx of [1, -1]) {
    k.add('hull', G.extrude([[0, -6], [0, 8], [40, 4], [48, 0], [44, -5]], 9, 1), mat([sx * 11, 0, 58], rotZtoX));
    k.add('accent', G.rbox(10, 3, 30, 1), mat([sx * 11, 8, 72]));
    k.add('gun', G.cyl(1.4, 1.8, 26, 12), mat([sx * 11, -2, 104], [Math.PI / 2, 0, 0]));
    k.add('dark', G.cyl(2.6, 2.6, 6, 12), mat([sx * 11, -2, 92], [Math.PI / 2, 0, 0]));
    const g = new THREE.Object3D(); g.position.set(sx * 11, -2, 118); ship.group.add(g); ship.guns.push(g);
    for (let i = 0; i < 4; i++) k.add('metal', G.cyl(0.2, 2.2, 12, 6), mat([sx * 17.5, 2 - i * 2.5, 64 + i * 8], [0, 0, -sx * (Math.PI / 2 - 0.4)]));
  }
  // command tower offset to port, salvaged from a freighter
  k.add('hull', G.rbox(20, 30, 36, 2), mat([-9, 30, -38]));
  k.add('dark', G.rbox(26, 8, 22, 1.5), mat([-9, 48, -34]));
  k.add('glass', G.box(25.5, 2.4, 21), mat([-9, 49, -33.5]));
  k.add('accent', G.rbox(12, 6, 12, 1), mat([-9, 55, -40]));
  for (const [x, h] of [[-5, 40], [-13, 28], [-9, 22]]) k.add('metal', G.cyl(0.5, 0.9, h, 8), mat([x, 58 + h / 2, -44 + x * 0.3]));
  k.add('dark', G.cyl(9, 0.8, 3, 24), mat([6, 52, -30], [0.5, 0, -0.4]));
  // welded-on hull chunks and armour slabs
  for (let i = 0; i < 16; i++) {
    const z = -70 + r() * 120, sx = r() < 0.5 ? 1 : -1;
    const w = 6 + r() * 8, h = 10 + r() * 16, d = 12 + r() * 26;
    k.add(r() < 0.35 ? 'accent' : r() < 0.5 ? 'hull' : 'dark', G.rbox(w, h, d, 1), mat([sx * (17 + w / 2 - 2), -6 + r() * 14, z], [(r() - 0.5) * 0.12, (r() - 0.5) * 0.1, (r() - 0.5) * 0.15]));
  }
  // spikes along the spine and flanks
  for (let i = 0; i < 12; i++) {
    const z = -70 + i * 11;
    k.add('metal', G.cyl(0.3, 2.4, 10 + (i % 3) * 4, 6), mat([0, 21 + (i % 3) * 2, z], [-0.35, 0, 0]));
    k.addMirrored('metal', G.cyl(0.3, 2.0, 9, 6), mat([30, 6 - (i % 2) * 8, z], [0, 0, -Math.PI / 2 + 0.2]));
  }
  // engine wall: six mismatched drives
  k.add('dark', G.rbox(50, 34, 16, 2), mat([0, 0, -88]));
  const eng = [[-15, 8, 5.5], [0, 8, 6.5], [15, 8, 5.5], [-15, -8, 5], [0, -8, 6], [15, -8, 5]];
  for (const [x, y, rr] of eng) {
    k.add('nozzle', G.lathe([[rr, 1.2], [rr * 1.08, 0], [rr * 1.3, -3.5], [rr * 1.42, -6]], 32), mat([x, y, -96], [Math.PI / 2, 0, 0]));
    k.add('engine', G.cyl(rr, rr, 0.2, 24), mat([x, y, -96.2], [Math.PI / 2, 0, 0]));
  }
  for (let i = 0; i < 12; i++) k.addMirrored('metal', G.box(22, 0.6, 4), mat([30, 14, -56 - i * 2.4], [0, 0, 0.35]));
  scatterGreebles(k, r, 160, { x0: -14, x1: 14, z0: -78, z1: 55, y: 17, s: 4 });
  scatterGreebles(k, r, 90, { x0: -11, x1: 11, z0: -76, z1: 48, y: -25, s: 3.5 });
  ship.group.add(k.build(M, { uvTile: { hull: 26, accent: 16, dark: 16 } }));
  for (const [x, y, z] of [[24, 10, 20], [-24, 10, 20], [24, 10, -20], [-24, 10, -20]]) { const o = new THREE.Object3D(); o.position.set(x, y, z); ship.group.add(o); ship.launchers.push(o); }
  for (const [x, y, rr] of eng) addEngine(ship, M, new THREE.Vector3(x, y, -96.4), rr, rr * 11);
  addLight(ship, new THREE.Vector3(-5, 98, -45), 0xff2010, 8, 1.0, 0);
  addLight(ship, new THREE.Vector3(36, 0, 0), 0xff2010, 6, 1.2, 0.2);
  addLight(ship, new THREE.Vector3(-36, 0, 0), 0xff2010, 6, 1.2, 0.7);
  for (const sx of [1, -1]) addLight(ship, new THREE.Vector3(sx * 11, 10, 100), 0xff6020, 5, 0.8, 0.4);
  ship.radius = 105;
  ship.cockpit.set(-9, 52, -26);
  ship.hitSpheres = [[11, 0, 95, 9], [-11, 0, 95, 9], [11, 0, 75, 10], [-11, 0, 75, 10], [0, 0, 45, 18], [0, 0, 20, 21], [0, 0, -5, 22], [0, 0, -30, 22], [0, 0, -55, 22], [0, 0, -82, 20], [-9, 34, -38, 16]];
  ship.hardpoints = [
    { p: [8, 17.6, 32], flip: 0, s: 3.0 }, { p: [10, 19, 0], flip: 0, s: 3.0 }, { p: [10, 19, -64], flip: 0, s: 2.8 },
    { p: [-6, 17.6, 32], flip: 0, s: 2.8 }, { p: [0, -25.6, 30], flip: 1, s: 3.0 }, { p: [0, -26, -10], flip: 1, s: 3.0 },
    { p: [0, -26, -50], flip: 1, s: 2.8 }, { p: [11, 10, 70], flip: 0, s: 2.0 },
  ];
  return addGreebles(ship);
}

// ---------------------------------------------------------------- civilian hauler (~70 m)
export function buildHauler(env, seed = 1) {
  const M = livery('hauler', env);
  const ship = shipBase('Hauler', M);
  const k = new Kit();
  const r = rng(seed * 101);
  // cockpit module
  k.add('hull', G.rbox(10, 8, 12, 1.5), mat([0, 0, 30]));
  k.add('glass', G.box(8, 2, 0.4), mat([0, 2.2, 36.1], [-0.3, 0, 0]));
  k.add('dark', G.rbox(11, 2, 8, 0.4), mat([0, -4, 28]));
  // spine truss
  k.add('dark', G.box(2.5, 2.5, 60), mat([0, 0, -2]));
  for (let i = 0; i < 12; i++) k.add('metal', G.box(6, 0.4, 0.4), mat([0, 2.6, 24 - i * 5], [0, 0, 0]));
  // containers
  const colors = ['accent', 'hull', 'dark'];
  for (let i = 0; i < 5; i++) {
    for (const [x, y] of [[3.6, 3.6], [-3.6, 3.6], [3.6, -3.6], [-3.6, -3.6]]) {
      if (r() < 0.15) continue;
      k.add(colors[Math.floor(r() * colors.length)], G.rbox(6.6, 6.6, 9.4, 0.3), mat([x, y, 20 - i * 10]));
    }
  }
  // engine module
  k.add('hull', G.rbox(12, 10, 10, 1.5), mat([0, 0, -36]));
  for (const x of [-3.2, 3.2]) {
    k.add('nozzle', G.lathe([[2.2, 0.5], [2.4, 0], [2.9, -2], [3.1, -3]], 24), mat([x, 0, -41.2], [Math.PI / 2, 0, 0]));
    k.add('engine', G.cyl(2.2, 2.2, 0.1, 20), mat([x, 0, -41.4], [Math.PI / 2, 0, 0]));
  }
  ship.group.add(k.build(M, { uvTile: { hull: 12, accent: 8, dark: 8 } }));
  addEngine(ship, M, new THREE.Vector3(3.2, 0, -41.5), 2.2, 18);
  addEngine(ship, M, new THREE.Vector3(-3.2, 0, -41.5), 2.2, 18);
  addLight(ship, new THREE.Vector3(5.5, 0, 32), 0xff2010, 2.2, 0);
  addLight(ship, new THREE.Vector3(-5.5, 0, 32), 0x20ff40, 2.2, 0);
  addLight(ship, new THREE.Vector3(0, 5.5, -36), 0xffffff, 3, 1.0, r());
  ship.radius = 42;
  ship.hitSpheres = [[0, 0, 30, 8], [0, 0, 10, 8], [0, 0, -10, 8], [0, 0, -34, 8]];
  return addGreebles(ship);
}

// Skinned meshes need their own program variant; a separate material keeps the renderer from switching per draw.
const skinMats = new WeakMap();
function skinMat(m) {
  let s = skinMats.get(m);
  if (!s) {
    s = m.clone();
    s.onBeforeCompile = m.onBeforeCompile;
    s.customProgramCacheKey = m.customProgramCacheKey;
    s.defines = { ...m.defines };
    s.defaultAttributeValues = m.defaultAttributeValues;
    skinMats.set(m, s);
  }
  return s;
}
const _pv = new THREE.Vector3();

// Bakes each hull vertex's ship-space position, scaled by half the hull length, so the livery shader can paint
// bands and spine stripes that run across the whole ship instead of repeating with the panel texture.
export function paintStripes(ship) {
  const g = ship.group, list = [], box = new THREE.Box3();
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
  g.traverse((o) => {
    if (!o.isMesh || o.material !== ship.M.hull || o.geometry.userData.shared) return;
    const xf = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) box.expandByPoint(_pv.fromBufferAttribute(p, i).applyMatrix4(xf));
    list.push([o, xf]);
  });
  if (!list.length) return;
  const c = box.getCenter(new THREE.Vector3()), h = Math.max(box.max.z - c.z, 1e-3);
  for (const [o, xf] of list) {
    const p = o.geometry.attributes.position, out = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) {
      _pv.fromBufferAttribute(p, i).applyMatrix4(xf);
      out.set([(_pv.z - c.z) / h, _pv.x / h, (_pv.y - c.y) / h, 1], i * 4);
    }
    o.geometry.setAttribute('livP', new THREE.Float32BufferAttribute(out, 4));
  }
}

// Bakes a ship's opaque parts into one mesh per material and shadow setting, so a ship costs a handful of
// draw calls instead of dozens. Hull parts become plain meshes; turret and gun parts become skinned meshes
// whose bones are the existing yaw/pitch/barrel groups, so aiming, recoil and spin animate exactly as before.
export function mergeStatic(ship) {
  const g = ship.group;
  const mounts = new Set([...ship.turrets, ...ship.gunMounts, ...ship.turretMounts]);
  const pivotOf = new Map();
  for (const t of mounts) for (const b of [t.yaw, t.pitch, ...t.barrels]) if (b) pivotOf.set(b, t.yaw);
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
  const bins = new Map(), skinBins = new Map();
  g.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.renderOrder || !o.visible || Array.isArray(o.material)) return;
    const m = o.material, a = o.geometry.attributes;
    if (m.transparent || !(m.isMeshStandardMaterial || m.isMeshBasicMaterial)) return;
    const ak = Object.keys(a).sort().join();
    if (o.geometry.index || o.geometry.morphAttributes.position || (ak !== 'normal,position,uv' && ak !== 'livP,normal,position,uv')) return;
    let bone = null;
    for (let p = o.parent; p !== g; p = p.parent) {
      if (!p || !p.visible) return;
      if (!bone && pivotOf.has(p)) bone = p;
    }
    const xf = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    if (xf.determinant() <= 0) return;
    const key = `${m.uuid}|${o.castShadow}|${o.receiveShadow}`;
    const into = bone ? skinBins : bins;
    if (!into.has(key)) into.set(key, []);
    into.get(key).push([o, xf, bone]);
  });
  // one skeleton per ship: a single bone texture and update for all of its moving parts
  const bones = [...new Set([...skinBins.values()].flatMap((l) => (l.length > 1 ? l.map((x) => x[2]) : [])))];
  const skeleton = bones.length ? new THREE.Skeleton(bones) : null;
  const bake = (list, skinned) => {
    let reach = 0;
    const geos = list.map(([o, xf, bone]) => {
      const geo = (o.geometry.userData.shared ? o.geometry.clone() : o.geometry).applyMatrix4(xf);
      if (!skinned) return geo;
      const n = geo.attributes.position.count, bi = bones.indexOf(bone);
      const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { si[i * 4] = bi; sw[i * 4] = 1; }
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
      geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
      geo.computeBoundingSphere();
      _pv.setFromMatrixPosition(pivotOf.get(bone).matrixWorld).applyMatrix4(inv);
      reach = Math.max(reach, geo.boundingSphere.center.distanceTo(_pv) + geo.boundingSphere.radius);
      return geo;
    });
    if (geos.some((x) => x.attributes.livP)) {
      for (const x of geos) if (!x.attributes.livP) x.setAttribute('livP', new THREE.Float32BufferAttribute(new Float32Array(x.attributes.position.count * 4), 4));
    }
    const geo = mergeGeometries(geos, false);
    if (!geo) return;
    geo.computeBoundingSphere();
    const [o0] = list[0];
    const mesh = skinned ? new THREE.SkinnedMesh(geo, skinMat(o0.material)) : new THREE.Mesh(geo, o0.material);
    mesh.name = o0.name;
    mesh.castShadow = o0.castShadow;
    mesh.receiveShadow = o0.receiveShadow;
    for (const [o] of list) {
      o.removeFromParent();
      if (!o.geometry.userData.shared) o.geometry.dispose();
    }
    g.add(mesh);
    if (skinned) {
      mesh.bind(skeleton);
      // parts swing about their mount, so they can reach past the bind-pose bounds
      mesh.boundingSphere = geo.boundingSphere.clone();
      mesh.boundingSphere.radius += reach * 2;
    }
  };
  for (const list of bins.values()) if (list.length > 1) bake(list, false);
  for (const list of skinBins.values()) if (list.length > 1) bake(list, true);
  batchGlows(ship);
  return ship;
}

// Additive glow sprites (engine flares, nav lights) as one instanced billboard draw per ship. Additive blending is
// order-independent, so this renders the same as the individual sprites it replaces.
const glowMat = new THREE.ShaderMaterial({
  uniforms: { map: { value: glow } },
  vertexShader: `
    attribute vec3 iPos;
    attribute float iScale;
    attribute vec4 iColor;
    varying vec2 vUv;
    varying vec4 vColor;
    void main() {
      vUv = uv;
      vColor = iColor;
      vec4 mvPosition = modelViewMatrix * vec4(iPos, 1.0);
      float sx = length(modelMatrix[0].xyz), sy = length(modelMatrix[1].xyz);
      mvPosition.xy += position.xy * vec2(sx, sy) * iScale;
      gl_Position = projectionMatrix * mvPosition;
    }`,
  fragmentShader: `
    uniform sampler2D map;
    varying vec2 vUv;
    varying vec4 vColor;
    void main() {
      vec4 t = texture2D(map, vUv);
      gl_FragColor = vec4(vColor.rgb * t.rgb, vColor.a * t.a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  transparent: true,
});
glowMat.userData.shared = true;
const glowQuad = new THREE.PlaneGeometry(1, 1);

function batchGlows(ship) {
  const g = ship.group, list = [];
  const take = (sp, maxScale) => {
    const m = sp.material;
    if (!sp.isSprite || sp.parent !== g || !sp.visible || m.map !== glow || m.blending !== THREE.AdditiveBlending || m.rotation || sp.center.x !== 0.5 || sp.center.y !== 0.5 || sp.scale.x !== sp.scale.y) return -1;
    list.push([sp, maxScale]);
    return list.length - 1;
  };
  const engines = ship.engines.map((e) => take(e.sprite, e.radius * 4.8));
  const lights = ship.navLights.map((l) => take(l.sp, l.size));
  if (list.length < 2) return;
  const n = list.length;
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = glowQuad.index;
  geo.setAttribute('position', glowQuad.attributes.position);
  geo.setAttribute('uv', glowQuad.attributes.uv);
  const pos = new Float32Array(n * 3), scale = new Float32Array(n), color = new Float32Array(n * 4);
  geo.setAttribute('iPos', new THREE.InstancedBufferAttribute(pos, 3));
  geo.setAttribute('iScale', new THREE.InstancedBufferAttribute(scale, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('iColor', new THREE.InstancedBufferAttribute(color, 4).setUsage(THREE.DynamicDrawUsage));
  geo.instanceCount = n;
  const sphere = new THREE.Sphere();
  const pts = list.map(([sp]) => sp.position);
  sphere.setFromPoints(pts);
  let r = 0;
  list.forEach(([sp, maxScale], i) => {
    sp.position.toArray(pos, i * 3);
    scale[i] = sp.scale.x;
    sp.material.color.toArray(color, i * 4);
    color[i * 4 + 3] = sp.material.opacity;
    r = Math.max(r, sp.position.distanceTo(sphere.center) + Math.max(maxScale, sp.scale.x));
    sp.removeFromParent();
    sp.material.dispose();
  });
  sphere.radius = r;
  geo.boundingSphere = sphere;
  const mesh = new THREE.Mesh(geo, glowMat);
  mesh.name = 'glows';
  g.add(mesh);
  ship.glow = { scale: geo.attributes.iScale, color: geo.attributes.iColor, engines, lights };
}

// per-frame cosmetic animation
export function animateShip(ship, dt, time, throttle) {
  const gl = ship.glow;
  ship.engines.forEach((e, i) => {
    const p = 0.2 + throttle * 0.95;
    e.plume.material.uniforms.uPower.value = p * (0.95 + Math.random() * 0.1);
    e.plume.material.uniforms.uTime.value = time;
    e.plume.scale.z = e.length * (0.3 + throttle * 0.95);
    const sc = e.radius * (2.2 + throttle * 2.6), op = 0.35 + throttle * 0.55, j = gl ? gl.engines[i] : -1;
    if (j < 0) { e.sprite.scale.setScalar(sc); e.sprite.material.opacity = op; return; }
    gl.scale.array[j] = sc;
    gl.color.array[j * 4 + 3] = op;
  });
  ship.navLights.forEach((l, i) => {
    if (!l.blink) return;
    const op = ((time * l.blink + l.phase) % 1) < 0.12 ? 1 : 0, j = gl ? gl.lights[i] : -1;
    if (j < 0) l.sp.material.opacity = op;
    else gl.color.array[j * 4 + 3] = op;
  });
  if (gl) { gl.scale.needsUpdate = true; gl.color.needsUpdate = true; }
  for (const t of ship.turrets) {
    for (let i = 0; i < t.barrels.length; i++) {
      t.recoil[i] = Math.max(0, t.recoil[i] - dt * 4);
      t.barrels[i].position.z = t.baseZ[i] - t.recoil[i] * t.recoilDist;
    }
    if (t.rotor) { t.rotor.rotation.z += dt * t.spin; t.spin = Math.max(0, t.spin - dt * 40); }
  }
}

// ---------------------------------------------------------------- Kestrel interceptor (~22 m)
export function buildKestrel(env, liv = 'kestrel') {
  return design(env, liv, DESIGNS.kestrel);
}

// ---------------------------------------------------------------- Warden destroyer (~66 m)
export function buildWarden(env, liv = 'warden') {
  return design(env, liv, DESIGNS.warden);
}

// ---------------------------------------------------------------- Paladin battlecruiser (~118 m)
export function buildPaladin(env, liv = 'paladin') {
  return design(env, liv, DESIGNS.paladin);
}

// ---------------------------------------------------------------- Mantis gunship (~38 m)
export function buildMantis(env, liv = 'mantis') {
  return design(env, liv, DESIGNS.mantis);
}

// ---------------------------------------------------------------- Corvid stealth corvette (~26 m)
export function buildCorvid(env, liv = 'corvid') {
  return design(env, liv, DESIGNS.corvid);
}

// ---------------------------------------------------------------- Bastion heavy cruiser (~96 m)
export function buildBastion(env, liv = 'bastion') {
  return design(env, liv, DESIGNS.bastion);
}

// ---------------------------------------------------------------- outfit models (utility modules face +Y, ~2.5 m across)
export function buildOutfitModel(id, M, style = '') {
  const k = new Kit();
  const up = [0, 0, 0];
  switch (id) {
    case 'shieldext':
      k.add('dark', G.rbox(2.4, 0.4, 2.4, 0.1), mat([0, 0.2, 0]));
      k.add('hull', G.cyl(0.8, 1.0, 1.0, 24), mat([0, 0.9, 0]));
      k.add('metal', G.lathe([[0.2, 0], [1.1, 0.25], [1.25, 0.45], [1.2, 0.5]], 32), mat([0, 1.4, 0]));
      for (let i = 0; i < 3; i++) k.add('coil', G.torus(0.85 - i * 0.2, 0.04, 6, 32), mat([0, 1.55 + i * 0.12, 0], [Math.PI / 2, 0, 0]));
      k.add('coil', G.sphere(0.18, 16, 10), mat([0, 1.95, 0]));
      break;
    case 'shieldbooster':
      k.add('dark', G.rbox(2.2, 0.4, 2.2, 0.1), mat([0, 0.2, 0]));
      k.add('hull', G.cyl(0.6, 0.75, 2.4, 20), mat([0, 1.6, 0]));
      for (let i = 0; i < 4; i++) {
        k.add('metal', G.torus(0.8, 0.1, 8, 28), mat([0, 0.8 + i * 0.5, 0], [Math.PI / 2, 0, 0]));
        k.add('coil', G.torus(0.72, 0.04, 6, 28), mat([0, 1.05 + i * 0.5, 0], [Math.PI / 2, 0, 0]));
      }
      k.add('accent', G.cyl(0.3, 0.6, 0.4, 20), mat([0, 3.0, 0]));
      break;
    case 'armorplate':
      for (let i = 0; i < 3; i++) {
        k.add(i === 1 ? 'accent' : 'hull', G.rbox(2.6 - i * 0.3, 0.32, 2.2 - i * 0.2, 0.08), mat([0, 0.2 + i * 0.36, 0], [0, i * 0.05, 0]));
        for (const [x, z] of [[1, 0.8], [-1, 0.8], [1, -0.8], [-1, -0.8]]) k.add('metal', G.cyl(0.07, 0.07, 0.1, 8), mat([x * (1 - i * 0.14), 0.4 + i * 0.36, z * (1 - i * 0.12)]));
      }
      k.add('dark', G.box(2.7, 0.12, 0.25), mat([0, 0.06, 0]));
      break;
    case 'capbattery':
      k.add('dark', G.rbox(2.6, 0.35, 1.8, 0.08), mat([0, 0.18, 0]));
      for (let i = 0; i < 4; i++) {
        const x = -0.9 + i * 0.6;
        k.add('metal', G.cyl(0.26, 0.26, 1.6, 18), mat([x, 0.65, 0], [Math.PI / 2, 0, 0]));
        k.add('coil', G.cyl(0.27, 0.27, 0.12, 18, true), mat([x, 0.65, 0.4], [Math.PI / 2, 0, 0]));
        k.add('accent', G.cyl(0.2, 0.2, 0.1, 18), mat([x, 0.65, 0.84], [Math.PI / 2, 0, 0]));
      }
      k.add('dark', G.box(2.5, 0.12, 0.2), mat([0, 0.95, 0]));
      break;
    case 'caprecharger':
      k.add('dark', G.rbox(1.4, 1.0, 1.4, 0.15), mat([0, 0.5, 0]));
      for (let i = 0; i < 7; i++) k.add('metal', G.box(2.6, 0.06, 1.2), mat([0, 1.1 + i * 0.14, 0]));
      k.add('coil', G.box(0.2, 0.9, 1.25), mat([0, 1.5, 0]));
      k.add('gun', G.cyl(0.08, 0.08, 1.4, 8), mat([0.9, 0.6, 0], [0, 0, Math.PI / 2]));
      break;
    case 'overdrive':
      k.add('dark', G.rbox(1.8, 0.35, 2.4, 0.08), mat([0, 0.18, 0]));
      k.add('hull', G.cyl(0.5, 0.6, 1.6, 20), mat([0, 0.75, 0.2], [Math.PI / 2, 0, 0]));
      k.add('nozzle', G.lathe([[0.45, 0.3], [0.5, 0], [0.62, -0.4], [0.7, -0.7]], 24), mat([0, 0.75, -0.6], [Math.PI / 2, 0, 0]));
      k.add('amber', G.cyl(0.45, 0.45, 0.04, 20), mat([0, 0.75, -0.62], [Math.PI / 2, 0, 0]));
      k.add('gun', G.cyl(0.08, 0.08, 1.4, 8), mat([0.55, 1.05, 0.1], [Math.PI / 2, 0, 0]));
      k.add('gun', G.cyl(0.08, 0.08, 1.4, 8), mat([-0.55, 1.05, 0.1], [Math.PI / 2, 0, 0]));
      k.add('accent', G.rbox(0.9, 0.3, 0.8, 0.06), mat([0, 1.25, 0.6]));
      break;
    case 'sensor':
      k.add('dark', G.rbox(1.6, 0.35, 1.6, 0.08), mat([0, 0.18, 0]));
      k.add('metal', G.cyl(0.12, 0.18, 1.6, 10), mat([0, 1.1, 0]));
      k.add('hull', G.lathe([[0.05, 0], [0.7, 0.25], [1.1, 0.55], [1.15, 0.62]], 32), mat([0, 1.8, 0.1], [0.5, 0, 0]));
      k.add('gun', G.cyl(0.03, 0.03, 0.8, 6), mat([0, 2.2, 0.35], [0.5, 0, 0]));
      k.add('coil', G.sphere(0.09, 10, 8), mat([0, 2.55, 0.55]));
      k.add('glass', G.sphere(0.3, 16, 10), mat([0.55, 0.55, 0.4]));
      break;
    case 'cargopod':
      k.add('dark', G.rbox(2.6, 0.3, 1.9, 0.06), mat([0, 0.15, 0]));
      k.add('accent', G.box(2.4, 1.2, 1.6), mat([0, 0.9, 0]));
      for (let i = 0; i < 5; i++) k.add('metal', G.box(0.06, 1.24, 1.64), mat([-1.0 + i * 0.5, 0.9, 0]));
      k.add('dark', G.box(2.5, 0.1, 1.7), mat([0, 1.55, 0]));
      k.add('amber', G.box(0.2, 0.08, 0.1), mat([1.0, 1.62, 0.7]));
      break;
    case 'bunkmod':
      k.add('dark', G.rbox(2.4, 0.3, 1.8, 0.06), mat([0, 0.15, 0]));
      k.add('hull', G.cyl(0.7, 0.7, 2.4, 20), mat([0, 0.95, 0], [0, 0, Math.PI / 2]));
      k.add('window', G.cyl(0.71, 0.71, 1.8, 20, true), mat([0, 0.95, 0], [0, 0, Math.PI / 2], [1, 1, 0.25]));
      k.add('metal', G.cyl(0.74, 0.74, 0.12, 20), mat([1.0, 0.95, 0], [0, 0, Math.PI / 2]));
      k.add('metal', G.cyl(0.74, 0.74, 0.12, 20), mat([-1.0, 0.95, 0], [0, 0, Math.PI / 2]));
      break;
    case 'engine': {
      // drive body on a short saddle; the bell overhangs the rear of the base plate so nothing intersects it
      const cy = 1.3;
      k.add('dark', G.rbox(2.0, 0.35, 1.9, 0.08), mat([0, 0.18, 0.5]));
      for (const z of [0.0, 1.0]) k.add('gun', G.rbox(1.1, cy - 0.35, 0.3, 0.05), mat([0, 0.35 + (cy - 0.35) / 2, z]));
      k.add('hull', G.cyl(0.7, 0.8, 2.0, 24), mat([0, cy, 0.4], [Math.PI / 2, 0, 0]));
      for (let i = 0; i < 3; i++) k.add('metal', G.torus(0.78, 0.06, 8, 28), mat([0, cy, -0.2 + i * 0.5]));
      k.add('nozzle', G.lathe([[0.55, 0.4], [0.6, 0], [0.8, -0.5], [0.9, -0.9]], 28), mat([0, cy, -0.7], [Math.PI / 2, 0, 0]));
      k.add('amber', G.cyl(0.55, 0.55, 0.04, 24), mat([0, cy, -0.72], [Math.PI / 2, 0, 0]));
      k.add('accent', G.rbox(0.8, 0.3, 0.9, 0.06), mat([0, cy + 0.8, 0.6]));
      break;
    }
    default:
      k.add('dark', G.box(1, 1, 1), mat(up));
  }
  dress(k, style, id, false);
  return k.build(M, { uvTile: { hull: 3, accent: 3, dark: 3 } });
}

function launcherAt(ship, x, y, z) {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  ship.group.add(o);
  ship.launchers.push(o);
}

// wing panel lying in the XZ plane, tilted about the ship's long axis by `roll`
const wingMat = (pos, roll) => mat(pos, [0, 0, roll]).multiply(mat([0, 0, 0], [Math.PI / 2, 0, 0]));

// ---------------------------------------------------------------- Hornet light fighter (~15 m)
export function buildHornet(env, liv = 'hornet') {
  return design(env, liv, DESIGNS.hornet);
}

// ---------------------------------------------------------------- Wisp pathfinder scout (~20 m)
export function buildWisp(env, liv = 'wisp') {
  return design(env, liv, DESIGNS.wisp);
}

// ---------------------------------------------------------------- Mule light freighter (~48 m)
export function buildMule(env, liv = 'mule') {
  const M = livery(liv, env);
  const ship = shipBase('Mule', M);
  const k = new Kit();
  const r = rng(233);
  const rotZtoX = [0, -Math.PI / 2, 0];
  const alongZ = [Math.PI / 2, 0, 0];
  // cab
  k.add('hull', G.extrude([[15, -1], [15, 5], [19, 5.2], [22.5, 3.6], [24.5, 1.2], [24, -0.6], [21, -1.4]], 6, 0.35, 2), mat([0, 0, 0], rotZtoX));
  k.add('glass', G.box(5.4, 1.2, 0.25), mat([0, 4.15, 21.9], [-0.75, 0, 0]));
  k.addMirrored('glass', G.box(0.2, 0.9, 2.4), mat([3.1, 3.4, 19.5]));
  k.add('dark', G.rbox(6.6, 1.2, 5, 0.3), mat([0, -1.2, 19.5]));
  // spine and container grid
  k.add('dark', G.rbox(2.4, 2.4, 36, 0.3), mat([0, 2, -2]));
  const keys = ['hull', 'accent', 'dark', 'hull'];
  for (const z of [11, 3, -5, -13]) {
    for (const x of [2.2, -2.2]) for (const y of [0, 4]) {
      k.add(keys[Math.floor(r() * keys.length)], G.rbox(3.9, 3.9, 7.4, 0.15), mat([x, y, z]));
      for (const e of [-3.65, 3.65]) k.add('dark', G.box(4.05, 4.05, 0.25), mat([x, y, z + e]));
      for (let i = 0; i < 4; i++) k.add('gun', G.box(x > 0 ? 0.08 : 0.08, 3.4, 0.12), mat([x + Math.sign(x) * 1.98, y, z - 2.4 + i * 1.6]));
    }
  }
  // drive section
  k.add('dark', G.rbox(7, 6, 6, 0.6), mat([0, 2, -19.5]));
  k.add('hull', G.rbox(7.2, 1.2, 5, 0.3), mat([0, 4.4, -19.5]));
  for (const x of [1.8, -1.8]) {
    k.add('nozzle', G.lathe([[1.2, 0.4], [1.3, 0], [1.5, -1.0], [1.6, -1.5]], 24), mat([x, 2, -22.6], alongZ));
    k.add('engine', G.cyl(1.2, 1.2, 0.06, 20), mat([x, 2, -22.7], alongZ));
  }
  for (let i = 0; i < 6; i++) k.addMirrored('metal', G.box(4, 0.18, 1.0), mat([5.2, 3.5, -17.5 - i * 0.9], [0, 0, 0.3]));
  k.add('metal', G.cyl(0.08, 0.14, 4, 6), mat([1.6, 7.0, 18]));
  scatterGreebles(k, r, 20, { x0: -2.2, x1: 2.2, z0: -22, z1: -17, y: 5.0, s: 0.5 });
  ship.group.add(k.build(M, { uvTile: { hull: 7, accent: 6, dark: 6 } }));
  for (const x of [1.8, -1.8]) addEngine(ship, M, new THREE.Vector3(x, 2, -22.8), 1.2, 14);
  addLight(ship, new THREE.Vector3(3.3, 0, 23), 0xff2015, 1.6, 0);
  addLight(ship, new THREE.Vector3(-3.3, 0, 23), 0x15ff40, 1.6, 0);
  addLight(ship, new THREE.Vector3(1.6, 9.1, 18), 0xffffff, 1.6, 1.0, 0);
  addLight(ship, new THREE.Vector3(0, 5.2, -16), 0xffa020, 1.4, 0.7, 0.4);
  ship.hardpoints = [{ p: [0, 5.3, 17], flip: 0, s: 0.85 }, { p: [0, 5.05, -20.5], flip: 0, s: 0.85 }];
  ship.cockpit.set(0, 4.6, 21);
  ship.radius = 25;
  ship.hitSpheres = [[0, 2, 20, 4], [0, 2, 11, 5], [0, 2, 3, 5], [0, 2, -5, 5], [0, 2, -13, 5], [0, 2, -19.5, 4.5]];
  return addGreebles(ship);
}

// ---------------------------------------------------------------- Atlas bulk freighter (~140 m)
export function buildAtlas(env, liv = 'atlas') {
  const M = livery(liv, env);
  const ship = shipBase('Atlas', M);
  const k = new Kit();
  const r = rng(239);
  const alongZ = [Math.PI / 2, 0, 0];
  // command module
  k.add('hull', G.lathe([[0.1, 74], [3, 72], [7, 66], [9, 58], [9, 48], [7.5, 46]], 32), mat([0, 0, 0], alongZ));
  k.add('dark', G.cyl(9.6, 9.6, 2.4, 32), mat([0, 0, 52], alongZ));
  k.add('accent', G.cyl(9.3, 9.3, 3, 32, true), mat([0, 0, 62], alongZ));
  k.add('hull', G.rbox(12, 4, 9, 0.6), mat([0, 9, 55]));
  k.add('glass', G.box(11.8, 1.0, 0.3), mat([0, 9.6, 59.6]));
  k.add('dark', G.rbox(13, 1.2, 10, 0.3), mat([0, 11.4, 54.5]));
  k.add('metal', G.cyl(0.25, 0.4, 10, 8), mat([3, 17, 52]));
  k.add('dark', G.cyl(2.6, 0.3, 0.6, 18), mat([-3, 13.2, 51], [0.6, 0, 0]));
  // truss spine
  for (const [x, y] of [[3, 3], [-3, 3], [3, -3], [-3, -3]]) k.add('metal', G.cyl(0.6, 0.6, 104, 8), mat([x, y, -2], alongZ));
  for (let z = -52; z <= 48; z += 8) k.add('dark', G.box(7.2, 7.2, 0.8), mat([0, 0, z]));
  // container racks
  const keys = ['hull', 'accent', 'dark', 'hull', 'accent'];
  for (let z = 40; z >= -44; z -= 12) {
    for (const x of [-5.2, 0, 5.2]) for (const y of [-5.2, 0, 5.2]) {
      if (x === 0 && y === 0) continue;
      if (y < 5 && r() < 0.15) continue;
      k.add(keys[Math.floor(r() * keys.length)], G.rbox(5, 5, 11, 0.2), mat([x, y, z]));
      for (const e of [-5.4, 5.4]) k.add('dark', G.box(5.1, 5.1, 0.3), mat([x, y, z + e]));
    }
  }
  // tanks, drive block and radiators
  k.addMirrored('hull', G.sphere(5, 24, 16), mat([7.5, 0, -50]));
  k.addMirrored('dark', G.cyl(5.1, 5.1, 1.2, 24), mat([7.5, 0, -50]));
  k.add('dark', G.rbox(22, 18, 14, 1.5), mat([0, 0, -57]));
  k.add('hull', G.rbox(22.4, 3, 10, 0.5), mat([0, 7.6, -56]));
  const nz = [[5.5, 4.5], [-5.5, 4.5], [5.5, -4.5], [-5.5, -4.5]];
  for (const [x, y] of nz) {
    k.add('nozzle', G.lathe([[3, 0.6], [3.2, 0], [3.7, -2], [4, -3]], 28), mat([x, y, -64.2], alongZ));
    k.add('engine', G.cyl(3, 3, 0.1, 24), mat([x, y, -64.4], alongZ));
  }
  k.addMirrored('metal', G.box(16, 0.4, 10), mat([19, 0, -52], [0, 0, 0.18]));
  for (let i = 0; i < 5; i++) k.addMirrored('dark', G.box(16.2, 0.5, 0.4), mat([19, 0, -56 + i * 2], [0, 0, 0.18]));
  ship.group.add(k.build(M, { uvTile: { hull: 12, accent: 8, dark: 8 } }));
  for (const [x, y] of nz) addEngine(ship, M, new THREE.Vector3(x, y, -64.6), 3, 34);
  addLight(ship, new THREE.Vector3(27, 1.5, -52), 0xff2015, 3.2, 0);
  addLight(ship, new THREE.Vector3(-27, 1.5, -52), 0x15ff40, 3.2, 0);
  addLight(ship, new THREE.Vector3(3, 22.2, 52), 0xffffff, 3.2, 0.9, 0);
  for (const z of [34, 10, -14, -38]) addLight(ship, new THREE.Vector3(0, 8, z), 0xffa020, 2.2, 0.6, z * 0.01);
  ship.hardpoints = [{ p: [0, 12.05, 53], flip: 0, s: 1.3 }, { p: [0, 9.15, -56], flip: 0, s: 1.3 }, { p: [0, -9.05, -57], flip: 1, s: 1.3 }];
  ship.cockpit.set(0, 11, 58);
  ship.radius = 72;
  ship.hitSpheres = [[0, 0, 64, 9], [0, 0, 50, 10], [0, 0, 34, 10], [0, 0, 16, 10], [0, 0, -2, 10], [0, 0, -20, 10], [0, 0, -38, 10], [0, 0, -56, 13], [19, 0, -52, 7], [-19, 0, -52, 7]];
  return addGreebles(ship);
}

// ---------------------------------------------------------------- Aurora passenger liner (~120 m)
export function buildAurora(env, liv = 'aurora') {
  return design(env, liv, DESIGNS.aurora);
}

// ---------------------------------------------------------------- Sabre light cruiser (~86 m)
export function buildSabre(env, liv = 'sabre') {
  return design(env, liv, DESIGNS.sabre);
}

// ---------------------------------------------------------------- Sovereign battleship (~185 m)
export function buildSovereign(env, liv = 'sovereign') {
  return design(env, liv, DESIGNS.sovereign);
}

// ---------------------------------------------------------------- Leviathan superheavy dreadnought (~270 m)
export function buildLeviathan(env, liv = 'leviathan') {
  return design(env, liv, DESIGNS.leviathan);
}
export function buildTalon(env, liv = 'talon') {
  return design(env, liv, DESIGNS.talon);
}
export function buildCourier(env, liv = 'courier') {
  return design(env, liv, DESIGNS.courier);
}
export function buildVanguard(env, liv = 'vanguard') {
  return design(env, liv, DESIGNS.vanguard);
}
export function buildMonarch(env, liv = 'monarch') {
  return design(env, liv, DESIGNS.monarch);
}
export function buildJackal(env, liv = 'jackal') {
  return design(env, liv, DESIGNS.jackal);
}
export function buildTern(env, liv = 'tern') {
  return design(env, liv, DESIGNS.tern);
}
export function buildOx(env, liv = 'ox') {
  return design(env, liv, DESIGNS.ox);
}
export function buildHarbinger(env, liv = 'harbinger') {
  return design(env, liv, DESIGNS.harbinger);
}
export function buildBuccaneer(env, liv = 'buccaneer') {
  return design(env, liv, DESIGNS.buccaneer);
}
export function buildLancer(env, liv = 'lancer') {
  return design(env, liv, DESIGNS.lancer);
}
export function buildHyena(env, liv = 'hyena') {
  return design(env, liv, DESIGNS.hyena);
}
export function buildHeron(env, liv = 'heron') {
  return design(env, liv, DESIGNS.heron);
}
export function buildCaravel(env, liv = 'caravel') {
  return design(env, liv, DESIGNS.caravel);
}
export function buildCitadel(env, liv = 'citadel') {
  return design(env, liv, DESIGNS.citadel);
}
export function buildVulture(env, liv = 'vulture') {
  return design(env, liv, DESIGNS.vulture);
}
export function buildOsprey(env, liv = 'osprey') {
  return design(env, liv, DESIGNS.osprey);
}
export function buildPelican(env, liv = 'pelican') {
  return design(env, liv, DESIGNS.pelican);
}
export function buildStarling(env, liv = 'starling') {
  return design(env, liv, DESIGNS.starling);
}
export function buildTempest(env, liv = 'tempest') {
  return design(env, liv, DESIGNS.tempest);
}
export function buildScorpion(env, liv = 'scorpion') {
  return design(env, liv, DESIGNS.scorpion);
}
export function buildBrigand(env, liv = 'brigand') {
  return design(env, liv, DESIGNS.brigand);
}
export function buildKite(env, liv = 'kite') {
  return design(env, liv, DESIGNS.kite);
}
export function buildWasp(env, liv = 'wasp') {
  return design(env, liv, DESIGNS.wasp);
}
export function buildProspector(env, liv = 'prospector') {
  return design(env, liv, DESIGNS.prospector);
}
export function buildMercy(env, liv = 'mercy') {
  return design(env, liv, DESIGNS.mercy);
}
export function buildWarlord(env, liv = 'warlord') {
  return design(env, liv, DESIGNS.warlord);
}
export function buildBulwark(env, liv = 'bulwark') {
  return design(env, liv, DESIGNS.bulwark);
}
export function buildRampart(env, liv = 'rampart') {
  return design(env, liv, DESIGNS.rampart);
}
export function buildGrapple(env, liv = 'grapple') {
  return design(env, liv, DESIGNS.grapple);
}
export function buildComet(env, liv = 'comet') {
  return design(env, liv, DESIGNS.comet);
}
export function buildRanger(env, liv = 'ranger') {
  return design(env, liv, DESIGNS.ranger);
}
export function buildMauler(env, liv = 'mauler') {
  return design(env, liv, DESIGNS.mauler);
}
export function buildJunker(env, liv = 'junker') {
  return design(env, liv, DESIGNS.junker);
}
export function buildPike(env, liv = 'pike') {
  return design(env, liv, DESIGNS.pike);
}
export function buildSpindle(env, liv = 'spindle') {
  return design(env, liv, DESIGNS.spindle);
}
export function buildPrism(env, liv = 'prism') {
  return design(env, liv, DESIGNS.prism);
}
export function buildAlbatross(env, liv = 'albatross') {
  return design(env, liv, DESIGNS.albatross);
}
export function buildWyvern(env, liv = 'wyvern') {
  return design(env, liv, DESIGNS.wyvern);
}
export function buildLantern(env, liv = 'lantern') {
  return design(env, liv, DESIGNS.lantern);
}
export function buildBasilisk(env, liv = 'basilisk') {
  return design(env, liv, DESIGNS.basilisk);
}
export function buildMagpie(env, liv = 'magpie') {
  return design(env, liv, DESIGNS.magpie);
}
export function buildAnvil(env, liv = 'anvil') {
  return design(env, liv, DESIGNS.anvil);
}
export function buildTribunal(env, liv = 'combine') {
  return design(env, liv, DESIGNS.tribunal);
}
export function buildMirage(env, liv = 'mirage') {
  return design(env, liv, DESIGNS.mirage);
}
export function buildPhalanx(env, liv = 'phalanx') {
  return design(env, liv, DESIGNS.phalanx);
}
export function buildFerry(env, liv = 'ferry') {
  return design(env, liv, DESIGNS.ferry);
}
export function buildHarpoon(env, liv = 'harpoon') {
  return design(env, liv, DESIGNS.harpoon);
}
export function buildRatchet(env, liv = 'ratchet') {
  return design(env, liv, DESIGNS.ratchet);
}
export function buildGalleon(env, liv = 'galleon') {
  return design(env, liv, DESIGNS.galleon);
}
export function buildWarrant(env, liv = 'combine') {
  return design(env, liv, DESIGNS.warrant);
}
export function buildMarlin(env, liv = 'marlin') {
  return design(env, liv, DESIGNS.marlin);
}
export function buildCarrack(env, liv = 'carrack') {
  return design(env, liv, DESIGNS.carrack);
}
export function buildCyclops(env, liv = 'cyclops') {
  return design(env, liv, DESIGNS.cyclops);
}
export function buildCondor(env, liv = 'condor') {
  return design(env, liv, DESIGNS.condor);
}
export function buildScarab(env, liv = 'scarab') {
  return design(env, liv, DESIGNS.scarab);
}
export function buildCricket(env, liv = 'cricket') {
  return design(env, liv, DESIGNS.cricket);
}
export function buildAssessor(env, liv = 'combine') {
  return design(env, liv, DESIGNS.assessor);
}
export function buildDragon(env, liv = 'dragon') {
  return design(env, liv, DESIGNS.dragon);
}
export function buildHellhound(env, liv = 'hellhound') {
  return design(env, liv, DESIGNS.hellhound);
}
export function buildWrecker(env, liv = 'wrecker') {
  return design(env, liv, DESIGNS.wrecker);
}
export function buildSpider(env, liv = 'spider') {
  return design(env, liv, DESIGNS.spider);
}
export function buildShark(env, liv = 'shark') {
  return design(env, liv, DESIGNS.shark);
}
export function buildHarpy(env, liv = 'harpy') {
  return design(env, liv, DESIGNS.harpy);
}
export function buildViper(env, liv = 'viper') {
  return design(env, liv, DESIGNS.viper);
}
export function buildEmpyrean(env, liv = 'empyrean') {
  return design(env, liv, DESIGNS.empyrean);
}
export function buildHive(env, liv = 'hive') {
  return design(env, liv, DESIGNS.hive);
}
export function buildBarnacle(env, liv = 'barnacle') {
  return design(env, liv, DESIGNS.barnacle);
}
export function buildFurnace(env, liv = 'furnace') {
  return design(env, liv, DESIGNS.furnace);
}
export function buildBinder(env, liv = 'combine') {
  return design(env, liv, DESIGNS.binder);
}
export function buildManta(env, liv = 'manta') {
  return design(env, liv, DESIGNS.manta);
}
export function buildZephyr(env, liv = 'zephyr') {
  return design(env, liv, DESIGNS.zephyr);
}
export function buildConvoy(env, liv = 'convoy') {
  return design(env, liv, DESIGNS.convoy);
}
export function buildCorona(env, liv = 'corona') {
  return design(env, liv, DESIGNS.corona);
}
export function buildTotem(env, liv = 'totem') {
  return design(env, liv, DESIGNS.totem);
}
export function buildKraken(env, liv = 'kraken') {
  return design(env, liv, DESIGNS.kraken);
}
export function buildHammerhead(env, liv = 'hammerhead') {
  return design(env, liv, DESIGNS.hammerhead);
}
export function buildOrchard(env, liv = 'orchard') {
  return design(env, liv, DESIGNS.orchard);
}
export function buildAegis(env, liv = 'aegis') {
  return design(env, liv, DESIGNS.aegis);
}
export function buildTrident(env, liv = 'trident') {
  return design(env, liv, DESIGNS.trident);
}
export function buildHermit(env, liv = 'hermit') {
  return design(env, liv, DESIGNS.hermit);
}
export function buildLeech(env, liv = 'leech') {
  return design(env, liv, DESIGNS.leech);
}
export function buildHalo(env, liv = 'halo') {
  return design(env, liv, DESIGNS.halo);
}
export function buildGemini(env, liv = 'gemini') {
  return design(env, liv, DESIGNS.gemini);
}
export function buildTriad(env, liv = 'triad') {
  return design(env, liv, DESIGNS.triad);
}
export function buildPearl(env, liv = 'pearl') {
  return design(env, liv, DESIGNS.pearl);
}
export function buildGantry(env, liv = 'gantry') {
  return design(env, liv, DESIGNS.gantry);
}
export function buildScythe(env, liv = 'scythe') {
  return design(env, liv, DESIGNS.scythe);
}
export function buildGladius(env, liv = 'gladius') {
  return design(env, liv, DESIGNS.gladius);
}
export function buildHalberd(env, liv = 'halberd') {
  return design(env, liv, DESIGNS.halberd);
}
export function buildNomad(env, liv = 'nomad') {
  return design(env, liv, DESIGNS.nomad);
}
export function buildSkiff(env, liv = 'skiff') {
  return design(env, liv, DESIGNS.skiff);
}
export function buildGorger(env, liv = 'gorger') {
  return design(env, liv, DESIGNS.gorger);
}
export function buildBanshee(env, liv = 'banshee') {
  return design(env, liv, DESIGNS.banshee);
}

// ---------------------------------------------------------------- Vanta Combine mass-production hulls
// every Combine hull is assembled from the same few stamped parts: chamfered box sections, square engine pods and hazard bands
const COMBINE = {
  unit: {
    name: 'Unit-7', radius: 8, cockpit: [0, 1.0, 4.2],
    segs: [[2.0, 1.4, 4, 2.5], [2.4, 1.6, 4, -1.5]], nose: [1.4, 0.9, 2.4, 5.6], bridge: [1.2, 0.5, 1.6, 3.2, 0.7],
    wings: { span: 8, t: 0.22, chord: 2.6, z: -1.5 }, engines: { R: 0.45, xs: [0.7, -0.7], ys: [0], z: -4.3 },
    hp: [{ p: [0, 0.72, 2.2], flip: 0, s: 0.5 }, { p: [0, -0.82, -1.5], flip: 1, s: 0.5 }],
  },
  enforcer: {
    name: 'Enforcer', radius: 18, cockpit: [0, 3.1, 9],
    segs: [[5, 3.4, 7, 9], [6, 4, 7, 2], [6, 4, 7, -5], [5, 3.6, 5, -11]], nose: [3.4, 2.2, 5, 14.5], bridge: [3, 1.2, 3, 9, 1.7],
    sponsons: { x: 3.9, w: 1.8, h: 2.4, l: 12, z: -2 }, engines: { R: 0.9, xs: [1.4, -1.4], ys: [1.0, -1.0], z: -14.2 },
    hp: [{ p: [0, 2.02, 4], flip: 0, s: 0.75 }, { p: [0, 2.02, -4], flip: 0, s: 0.75 }, { p: [0, -2.02, 0], flip: 1, s: 0.75 }],
  },
  compliance: {
    name: 'Compliance', radius: 50, cockpit: [0, 15, -9],
    segs: [[14, 10, 16, 30], [18, 12, 18, 13], [18, 12, 18, -6], [16, 11, 16, -24]], nose: [10, 6, 14, 44], bridge: [8, 8, 10, -10, 6], tower: true,
    sponsons: { x: 12, w: 5, h: 8, l: 40, z: -4 }, engines: { R: 2.2, xs: [5, 0, -5], ys: [2.6, -2.6], z: -34.5 },
    hp: [{ p: [0, 5.05, 30], flip: 0, s: 1.4 }, { p: [0, 6.05, 8], flip: 0, s: 1.6 }, { p: [12, 4.05, 6], flip: 0, s: 1.2 }, { p: [-12, 4.05, 6], flip: 0, s: 1.2 }, { p: [0, -6.05, 0], flip: 1, s: 1.4 }],
  },
  auditor: {
    name: 'Auditor', radius: 13, cockpit: [0, 2.3, 6.2],
    segs: [[3.6, 2.6, 5, 5.5], [4.4, 3.0, 5, 0.5], [3.8, 2.8, 4, -4]], nose: [2.6, 1.7, 3.6, 9.8], bridge: [2.2, 0.9, 2.2, 5.5, 1.3],
    wings: { span: 11, t: 0.28, chord: 3, z: 0 }, engines: { R: 0.7, xs: [1.0, -1.0], ys: [0], z: -6.4 },
    hp: [{ p: [0, 1.52, 2.6], flip: 0, s: 0.6 }, { p: [0, -1.52, 0.5], flip: 1, s: 0.6 }],
  },
  liquidator: {
    name: 'Liquidator', radius: 26, cockpit: [0, 4.0, 11.2],
    segs: [[6.4, 4.4, 8, 12], [7.4, 5, 8, 3.5], [7.4, 5, 8, -5], [6.4, 4.6, 7, -13]], nose: [4.4, 2.8, 5, 18.5], bridge: [3.6, 1.2, 3.6, 10, 2.2],
    sponsons: { x: 5.4, w: 2.2, h: 3, l: 16, z: -3 }, engines: { R: 1.1, xs: [1.8, -1.8], ys: [1.2, -1.2], z: -16.8 },
    hp: [{ p: [0, 2.52, 6], flip: 0, s: 0.85 }, { p: [0, 2.52, -6], flip: 0, s: 0.85 }, { p: [0, -2.52, -2], flip: 1, s: 0.8 }],
  },
  collector: {
    name: 'Collector', radius: 16, cockpit: [0, 3.0, 7.9],
    segs: [[5.4, 3.6, 6, 7], [7, 4.4, 7, 0.5], [7, 4.4, 6, -6], [5.6, 3.8, 5, -11.5]], nose: [3.6, 2.4, 4, 12], bridge: [3, 1.1, 3, 7, 1.8],
    sponsons: { x: 4.6, w: 2, h: 2.6, l: 14, z: -3 }, engines: { R: 1.0, xs: [1.6, -1.6], ys: [1.0, -1.0], z: -14.3 },
    hp: [{ p: [0, 2.22, 2], flip: 0, s: 0.75 }, { p: [0, 2.22, -6], flip: 0, s: 0.75 }, { p: [4.6, 1.32, -3], flip: 0, s: 0.55 }, { p: [-4.6, 1.32, -3], flip: 0, s: 0.55 }, { p: [0, -2.22, -2], flip: 1, s: 0.75 }],
  },
  arbiter: {
    name: 'Arbiter', radius: 34, cockpit: [0, 4.0, 15.2],
    segs: [[7.4, 5, 9, 16], [9, 6, 9, 7], [9, 6, 9, -2], [9, 6, 9, -11], [7.4, 5.4, 8, -19.5]], nose: [5, 3.2, 6, 23.5], bridge: [4, 1.4, 4, 14, 2.5],
    sponsons: { x: 6.2, w: 2.6, h: 3.4, l: 22, z: -4 }, engines: { R: 1.3, xs: [2.2, -2.2], ys: [1.4, -1.4], z: -23.8 },
    hp: [{ p: [0, 3.02, 8], flip: 0, s: 0.95 }, { p: [0, 3.02, -2], flip: 0, s: 0.95 }, { p: [0, 3.02, -12], flip: 0, s: 0.95 }, { p: [6.2, 1.72, -4], flip: 0, s: 0.7 }, { p: [-6.2, 1.72, -4], flip: 0, s: 0.7 }, { p: [0, -3.02, -6], flip: 1, s: 0.9 }, { p: [0, -3.02, 4], flip: 1, s: 0.85 }],
  },
  notary: {
    name: 'Notary', radius: 12, cockpit: [0, 1.25, 5.2],
    segs: [[2.8, 1.8, 5, 3.5], [3.4, 2.2, 5, -1.5]], nose: [2, 1.2, 2.6, 7.3], bridge: [1.6, 0.6, 2, 4, 0.9],
    wings: { span: 11, t: 0.26, chord: 3.4, z: -1.5 }, engines: { R: 0.6, xs: [1.0, -1.0], ys: [0], z: -4.8 },
    hp: [{ p: [0, -0.92, 3], flip: 1, s: 0.5 }, { p: [0, 1.12, -2], flip: 0, s: 0.55 }, { p: [0, -1.12, -2.5], flip: 1, s: 0.5 }],
  },
  bailiff: {
    name: 'Bailiff', radius: 18, cockpit: [0, 1.8, 7.0],
    segs: [[3.6, 2.6, 6, 6], [4.6, 3.2, 7, -0.5], [4, 2.8, 5, -6.5]], nose: [2.6, 1.8, 3, 10.5], bridge: [2, 0.8, 2.4, 6, 1.3],
    sponsons: { x: 3.1, w: 1.6, h: 2, l: 10, z: -2 }, engines: { R: 0.8, xs: [1.2, -1.2], ys: [0], z: -9.8 },
    hp: [{ p: [0, -1.32, 6], flip: 1, s: 0.6 }, { p: [0, 1.62, -0.5], flip: 0, s: 0.7 }, { p: [0, 1.42, -6.5], flip: 0, s: 0.7 }, { p: [3.1, 1.02, -2], flip: 0, s: 0.5 }, { p: [-3.1, 1.02, -2], flip: 0, s: 0.5 }],
  },
  executor: {
    name: 'Executor', radius: 44, cockpit: [0, 5.6, 22.6], tower: true,
    segs: [[9, 6.4, 10, 22], [11, 7.6, 10, 12], [11, 7.6, 10, 2], [11, 7.6, 10, -8], [11, 7.6, 10, -18], [9, 6.4, 8, -27]], nose: [6, 4, 7, 30.5], bridge: [5, 3, 6, 20, 3.2],
    sponsons: { x: 7.4, w: 3, h: 4, l: 30, z: -4 }, engines: { R: 1.6, xs: [2.8, -2.8], ys: [1.8, -1.8], z: -31.3 },
    hp: [{ p: [0, 3.82, 12], flip: 0, s: 1.0 }, { p: [0, 3.82, 2], flip: 0, s: 1.0 }, { p: [0, 3.82, -8], flip: 0, s: 1.0 }, { p: [0, 3.82, -18], flip: 0, s: 0.9 }, { p: [7.4, 2.02, 6], flip: 0, s: 0.7 }, { p: [-7.4, 2.02, 6], flip: 0, s: 0.7 }, { p: [7.4, 2.02, -14], flip: 0, s: 0.7 }, { p: [-7.4, 2.02, -14], flip: 0, s: 0.7 }, { p: [0, -3.82, -8], flip: 1, s: 1.0 }, { p: [0, -3.82, 6], flip: 1, s: 0.9 }],
  },
  monolith: {
    name: 'Monolith', radius: 18, cockpit: [0, 7.6, 13],
    segs: [[3.4, 14, 10, 10], [3.4, 14, 10, 0], [3.4, 14, 10, -10]], nose: [3, 10, 4, 17], bridge: [2.4, 1.2, 3, 12, 7.4],
    engines: { R: 1.1, xs: [0], ys: [4.5, 0, -4.5], z: -16.5 },
    hp: [{ p: [0, 7, 4], flip: 0, s: 0.6 }, { p: [0, 7, -6], flip: 0, s: 0.6 }, { p: [0, -7, 4], flip: 1, s: 0.6 }, { p: [0, -7, -6], flip: 1, s: 0.6 }],
  },
  ledger: {
    name: 'Ledger', radius: 15, cockpit: [0, 1.7, 4.6],
    segs: [[12, 2.2, 8, 8], [12, 2.2, 8, 0], [12, 2.2, 8, -8]], nose: [6, 1.8, 3, 13.5], bridge: [3, 1, 2.4, 4, 1.6],
    engines: { R: 0.8, xs: [4, 0, -4], ys: [0], z: -13.5 },
    hp: [{ p: [3.5, 1.1, -2], flip: 0, s: 0.55 }, { p: [-3.5, 1.1, -2], flip: 0, s: 0.55 }, { p: [3.5, -1.1, 4], flip: 1, s: 0.55 }, { p: [-3.5, -1.1, 4], flip: 1, s: 0.55 }, { p: [0, 1.1, -8], flip: 0, s: 0.6 }],
  },
  quota: {
    name: 'Quota', radius: 10, cockpit: [0, 5.4, 2.4],
    segs: [[9, 9, 9, 0]], nose: [5, 5, 2, 5.5], bridge: [3, 1.2, 3, 2, 5.1],
    engines: { R: 0.95, xs: [2.4, -2.4], ys: [2.4, -2.4], z: -5.6 },
    hp: [{ p: [2.2, 4.5, -1], flip: 0, s: 0.6 }, { p: [-2.2, 4.5, -1], flip: 0, s: 0.6 }, { p: [0, -4.5, 0], flip: 1, s: 0.6 }],
  },
  crate: {
    name: 'Crate', radius: 46, cockpit: [0, 5, 38],
    segs: [[10, 8, 10, 38], [12, 10, 8, -34]], spine: [3, 3, 66, 2], nose: [7, 5, 4, 44.5], bridge: [8, 0.8, 0.3, 42.6, 2.2],
    containers: { zs: [24, 12, 0, -12, -24], size: [6.4, 6.4, 11] }, engines: { R: 2.4, xs: [3, -3], ys: [0], z: -38.5 },
    hp: [{ p: [0, 4.05, 37], flip: 0, s: 1.1 }, { p: [0, 5.05, -34], flip: 0, s: 1.1 }],
  },
  commuter: {
    name: 'Commuter', radius: 58, cockpit: [0, 4.5, 50],
    segs: [[12, 10, 90, 0], [13, 11, 8, -49]], nose: [9, 7, 10, 50], bridge: [7, 1.4, 0.3, 54.6, 1.8], decks: true,
    engines: { R: 2.4, xs: [4, 0, -4], ys: [0], z: -53.5 },
    hp: [{ p: [0, 5.05, 32], flip: 0, s: 1.1 }, { p: [0, 5.05, -32], flip: 0, s: 1.1 }],
  },
};

export function buildCombine(env, variant, liv = 'combine') {
  const C = COMBINE[variant];
  const M = livery(liv, env);
  const ship = shipBase(C.name, M);
  const k = new Kit();
  const r = rng(241 + C.radius);
  const alongZ = [Math.PI / 2, 0, 0];
  const seg = (w, h, l, z, y = 0, key = 'hull') => {
    k.add(key, G.rbox(w, h, l, Math.min(w, h) * 0.08), mat([0, y, z]));
    for (const e of [-1, 1]) k.add('dark', G.box(w * 1.04, h * 1.04, Math.max(0.12, l * 0.05)), mat([0, y, z + e * l * 0.47]));
    k.add('accent', G.box(w * 1.01, h * 0.1, l * 0.36), mat([0, y + h * 0.3, z]));
    for (let i = 0; i < Math.round(l / (C.radius * 0.12)); i++) k.add('dark', G.box(w * 1.02, h * 0.04, l * 0.02), mat([0, y - h * 0.1, z - l * 0.4 + i * C.radius * 0.12]));
    ship.hitSpheres.push([0, y, z, Math.max(w, h) * 0.55]);
  };
  for (const [w, h, l, z] of C.segs) seg(w, h, l, z);
  if (C.spine) { const [w, h, l, z] = C.spine; k.add('dark', G.rbox(w, h, l, 0.3), mat([0, 0, z])); }
  const [nw, nh, nl, nz] = C.nose;
  k.add('hull', G.rbox(nw, nh, nl, Math.min(nw, nh) * 0.2), mat([0, -nh * 0.1, nz]));
  k.add('accent', G.box(nw * 0.3, nh * 0.2, nl * 0.9), mat([0, nh * 0.35, nz]));
  ship.hitSpheres.push([0, 0, nz, Math.max(nw, nh) * 0.55]);
  const [bw, bh, bl, bz, by] = C.bridge;
  if (C.tower) {
    k.add('dark', G.rbox(bw, bh, bl, 0.6), mat([0, by + bh / 2, bz]));
    k.add('glass', G.box(bw * 1.02, bh * 0.16, bl * 0.8), mat([0, by + bh * 0.8, bz]));
    k.add('metal', G.cyl(0.3, 0.5, 8, 6), mat([0, by + bh + 4, bz - 2]));
    ship.hitSpheres.push([0, by + bh / 2, bz, bh * 0.7]);
  } else if (bl < 1) k.add('glass', G.box(bw, bh, bl), mat([0, by, bz], [-0.5, 0, 0]));
  else { k.add('dark', G.rbox(bw * 1.2, bh, bl * 1.1, 0.1), mat([0, by - bh * 0.3, bz])); k.add('glass', G.rbox(bw, bh, bl, 0.1), mat([0, by, bz])); }
  if (C.wings) {
    const W = C.wings;
    k.addMirrored('hull', G.box(W.span / 2, W.t, W.chord), mat([W.span / 4 + 0.6, 0, W.z]));
    k.addMirrored('accent', G.box(0.5, W.t * 1.2, W.chord * 0.95), mat([W.span / 2 + 0.3, 0, W.z]));
    k.addMirrored('dark', G.box(0.6, 0.7, W.chord * 1.1), mat([W.span / 2 + 0.6, 0, W.z]));
    k.addMirrored('gun', G.cyl(0.08, 0.1, 2.6, 8), mat([W.span / 2 + 0.6, 0, W.z + 2.4], alongZ));
    ship.hitSpheres.push([W.span / 2, 0, W.z, 1.2], [-W.span / 2, 0, W.z, 1.2]);
  }
  if (C.sponsons) {
    const P = C.sponsons;
    k.addMirrored('hull', G.rbox(P.w, P.h, P.l, P.w * 0.15), mat([P.x, 0, P.z]));
    k.addMirrored('accent', G.box(P.w * 1.02, P.h * 0.12, P.l * 0.7), mat([P.x, P.h * 0.25, P.z]));
    k.addMirrored('dark', G.box(P.x - 2, P.h * 0.5, P.l * 0.4), mat([P.x / 2 + 1, 0, P.z]));
    for (let i = 0; i < 4; i++) k.addMirrored('dark', G.box(P.w * 1.06, P.h * 1.04, P.l * 0.03), mat([P.x, 0, P.z - P.l * 0.4 + i * P.l * 0.27]));
    ship.hitSpheres.push([P.x, 0, P.z, P.h * 0.7], [-P.x, 0, P.z, P.h * 0.7]);
  }
  if (C.containers) {
    const [cw, ch, cl] = C.containers.size;
    let i = 0;
    for (const z of C.containers.zs) for (const x of [cw / 2 + 0.2, -cw / 2 - 0.2]) for (const y of [ch / 2 + 0.2, -ch / 2 - 0.2]) {
      k.add(i++ % 3 === 0 ? 'accent' : 'hull', G.rbox(cw, ch, cl, 0.15), mat([x, y, z]));
      for (const e of [-1, 1]) k.add('dark', G.box(cw * 1.03, ch * 1.03, 0.25), mat([x, y, z + e * cl * 0.48]));
      for (let j = 0; j < 5; j++) k.add('gun', G.box(cw * 1.01, 0.1, 0.14), mat([x, y + Math.sign(y) * ch * 0.25, z - cl * 0.4 + j * cl * 0.2]));
    }
    for (const z of C.containers.zs) ship.hitSpheres.push([0, 0, z, ch * 1.2]);
  }
  if (C.decks) {
    const [w, h, l] = C.segs[0];
    for (const y of [2.6, 0.6, -1.4, -3.2]) k.addMirrored('window', G.box(0.12, 0.45, l * 0.86), mat([w / 2 + 0.02, y, 0]));
    for (let z = -l * 0.42; z < l * 0.45; z += 6) k.add('dark', G.box(w * 1.04, h * 1.04, 0.4), mat([0, 0, z]));
  }
  // identical square engine pods
  const E = C.engines;
  for (const x of E.xs) for (const y of E.ys) {
    k.add('dark', G.rbox(E.R * 2.5, E.R * 2.5, E.R * 3, E.R * 0.2), mat([x, y, E.z + E.R * 1.6]));
    k.add('accent', G.box(E.R * 2.56, E.R * 0.4, E.R * 1.2), mat([x, y, E.z + E.R * 1.9]));
    k.add('nozzle', G.lathe([[E.R, E.R * 0.35], [E.R * 1.06, 0], [E.R * 1.2, -E.R * 0.8], [E.R * 1.28, -E.R * 1.2]], 20), mat([x, y, E.z], alongZ));
    k.add('engine', G.cyl(E.R, E.R, 0.05, 16), mat([x, y, E.z - 0.05], alongZ));
  }
  const top = Math.max(...C.segs.map((s) => s[1])) / 2;
  k.add('metal', G.cyl(C.radius * 0.004, C.radius * 0.007, C.radius * 0.12, 6), mat([C.radius * 0.03, top + C.radius * 0.06, C.segs[0][3]]));
  ship.group.add(k.build(M, { uvTile: { hull: Math.max(4, C.radius / 7), accent: 4, dark: Math.max(4, C.radius / 9) } }));
  for (const x of E.xs) for (const y of E.ys) addEngine(ship, M, new THREE.Vector3(x, y, E.z - 0.1), E.R, E.R * 12);
  const half = C.sponsons ? C.sponsons.x + C.sponsons.w / 2 : Math.max(...C.segs.map((s) => s[0])) / 2;
  const ls = Math.max(0.9, C.radius * 0.1);
  addLight(ship, new THREE.Vector3(C.wings ? C.wings.span / 2 + 0.6 : half, 0, C.wings ? C.wings.z : 0), 0xff2015, ls, 0);
  addLight(ship, new THREE.Vector3(-(C.wings ? C.wings.span / 2 + 0.6 : half), 0, C.wings ? C.wings.z : 0), 0x15ff40, ls, 0);
  addLight(ship, new THREE.Vector3(0, top + 0.3, C.segs[C.segs.length - 1][3]), 0xffb020, ls * 1.1, 1.1, 0);
  if (C.radius > 20) for (let i = 0; i < 3; i++) launcherAt(ship, (i - 1) * C.radius * 0.08, -top - 0.5, C.segs[0][3] - i * 2);
  else launcherAt(ship, 0, -top - 0.3, C.segs[0][3]);
  ship.hardpoints = C.hp;
  ship.cockpit.set(...C.cockpit);
  ship.radius = C.radius;
  return addGreebles(ship);
}

// ---------------------------------------------------------------- lofted hull designs
// Each design is a set of superellipse lofts (see G.loft) plus engines, fins and mount slots.
// Slots are [x, z, side, scale]: side 1 sits on the top surface, -1 on the bottom, found by ray-casting the built hull.
const ALONG_Z = [Math.PI / 2, 0, 0];
const fullSec = (c) => [c[0], c[1], c[2], c[3], c[4] ?? 0, c[5] ?? 2.4];
function lerpSec(S, z) {
  if (z <= S[0][0]) return S[0];
  for (let i = 0; i < S.length - 1; i++) {
    if (z <= S[i + 1][0]) {
      const a = S[i], b = S[i + 1], t = (z - a[0]) / Math.max(b[0] - a[0], 1e-6);
      return a.map((v, j) => v + (b[j] - v) * t);
    }
  }
  return S[S.length - 1];
}
function halfWidthAt(c, y) {
  const h = y >= c[4] ? c[2] : c[3];
  const yr = Math.abs(y - c[4]) / Math.max(h, 1e-6);
  return yr >= 1 ? 0 : (c[1] / 2) * (1 - yr ** c[5]) ** (1 / c[5]);
}
// thin strip that rides the top centreline of a loft
function ridge(S0, z0, z1, w, t) {
  const S = S0.map(fullSec);
  const zs = [z0, ...S.map((c) => c[0]).filter((z) => z > z0 && z < z1), z1];
  return zs.map((z) => {
    const c = lerpSec(S, z);
    return [z, Math.min(w, c[1] * 0.5), t, t * 2, c[4] + c[2] - t * 0.6, 2.4];
  });
}

function design(env, liv, D) {
  const M = livery(liv, env);
  const ship = shipBase(D.name, M);
  ship.style = D.style || 'std';
  const k = new Kit();
  for (const P of D.parts) {
    const geo = G.loft(P.s.map(fullSec), P.seg || 28, !!P.flat);
    const m = mat(P.at || [0, 0, 0]);
    if (P.mirror) k.addMirrored(P.key || 'hull', geo, m); else k.add(P.key || 'hull', geo, m);
  }
  for (const F of D.fins || []) {
    const m = mat(F.at, [0, 0, F.roll || 0]).multiply(mat([0, 0, 0], [0, -Math.PI / 2, 0]));
    const geo = G.extrude(F.pts, F.t, Math.min(0.12, F.t * 0.3));
    if (F.mirror) k.addMirrored(F.key || 'hull', geo, m); else k.add(F.key || 'hull', geo, m);
  }
  for (const W of D.windows || []) {
    const S = D.parts[W.part].s.map(fullSec), at = D.parts[W.part].at || [0, 0, 0];
    for (const y of W.ys) {
      for (let z = W.z0; z <= W.z1; z += W.step) {
        const x = halfWidthAt(lerpSec(S, z), y);
        if (x < 1) continue;
        k.addMirrored('window', G.box(0.16, W.h, W.step * 0.55), mat([at[0] + x - 0.05, at[1] + y, at[2] + z]));
      }
    }
  }
  const engines = [];
  for (const E of D.engines) {
    for (const x of E.mirror ? [E.p[0], -E.p[0]] : [E.p[0]]) {
      const [y, z] = [E.p[1], E.p[2]], r = E.r;
      k.add('dark', G.cyl(r * 1.2, r * 1.14, r * 0.9, 24), mat([x, y, z + r * 0.4], ALONG_Z));
      k.add('nozzle', G.lathe([[r * 0.86, r * 0.25], [r * 0.95, 0], [r * 1.04, -r * 0.6], [r * 1.1, -r * 0.95]], 24), mat([x, y, z], ALONG_Z));
      k.add('metal', G.torus(r * 1.1, r * 0.05, 6, 28), mat([x, y, z - r * 0.95]));
      k.add('engine', G.cyl(r * 0.86, r * 0.86, 0.05, 24), mat([x, y, z + r * 0.2], ALONG_Z));
      engines.push([x, y, z - r * 0.95, r, E.len]);
    }
  }
  if (D.extra) D.extra(k, ship);
  ship.group.add(k.build(M, { uvTile: { hull: D.tile || 6, accent: 4, dark: 4 } }));
  const grid = surfaceGrid(ship.group);
  const snap = ([x, z, side, sc]) => {
    const h = grid && grid.cast(1, side, z, x);
    return { p: [x, h ? h.p.y - side * 0.04 * sc : 0, z], flip: side < 0 ? 1 : 0, s: sc, miss: !h };
  };
  ship.slots = { g: (D.slots.g || []).map(snap), t: (D.slots.t || []).map(snap), m: (D.slots.m || []).map(snap) };
  ship.hardpoints = [...ship.slots.g, ...ship.slots.t];
  for (const b of ship.slots.m) {
    const o = new THREE.Object3D(); o.position.fromArray(b.p); ship.group.add(o); ship.launchers.push(o);
  }
  for (const [x, y, z, r, len] of engines) addEngine(ship, M, new THREE.Vector3(x, y, z), r, len);
  const ls = D.radius * 0.06;
  addLight(ship, new THREE.Vector3(...D.nav), new THREE.Color(5, 0.4, 0.3), ls, 1.1, 0);
  addLight(ship, new THREE.Vector3(-D.nav[0], D.nav[1], D.nav[2]), new THREE.Color(0.3, 5, 0.6), ls, 1.1, 0);
  addLight(ship, new THREE.Vector3(...D.beacon), new THREE.Color(5, 5, 5), ls * 0.8, 0.7, 1.7);
  ship.cockpit.set(...D.cockpit);
  ship.radius = D.radius;
  const hs = [];
  for (const P of D.parts) {
    if (P.key === 'glass' || P.hit === false) continue;
    const S = P.s.map(fullSec), at = P.at || [0, 0, 0], z0 = S[0][0], z1 = S[S.length - 1][0];
    const n = Math.max(2, Math.min(10, Math.round((z1 - z0) / (D.radius * 0.2))));
    for (let i = 0; i <= n; i++) {
      const z = z0 + ((z1 - z0) * i) / n, c = lerpSec(S, z);
      const h = (c[2] + c[3]) / 2, w = c[1];
      if (w < 0.4) continue;
      const cols = Math.min(5, Math.max(1, Math.round(w / (2.4 * h + 0.01))));
      const rr = Math.max(h, w / (2 * cols));
      for (let j = 0; j < cols; j++) {
        const x = at[0] - w / 2 + ((j + 0.5) * w) / cols, y = at[1] + c[4] + (c[2] - c[3]) / 2;
        hs.push([x, y, at[2] + z, rr]);
        if (P.mirror) hs.push([-x, y, at[2] + z, rr]);
      }
    }
  }
  if (D.hs) hs.push(...D.hs);
  const step = Math.ceil(hs.length / 56);
  ship.hitSpheres = hs.filter((_, i) => i % step === 0);
  ship.decals = D.decals;
  return addGreebles(ship, surfaceGrid(ship.group));
}

// viper body: ten overlapping segments snaking back from the head ([x, y, z, r])
const VIPER_SEGS = Array.from({ length: 10 }, (_, i) => [+(0.6 * Math.sin(i * 0.8)).toFixed(3), 0, 1 - i * 1.6, +(1.5 - i * 0.09).toFixed(2)]);

const DESIGNS = {
  // pathfinder scout: needle fuselage, one oversized main drive and two outrigger engine pods
  wisp: {
    name: 'Wisp', style: 'sleek', radius: 11, cockpit: [0, 1.25, 4.2], nav: [5.3, -0.2, -4.5], beacon: [0, 3.4, -4.2],
    parts: [
      { s: [[-8.2, 1.3, 0.8, 0.7, 0.1, 2.2], [-6.5, 1.9, 1.05, 0.85, 0.1, 2.2], [-2, 2.1, 1.2, 0.9, 0, 2.2], [3, 1.6, 1.0, 0.7, 0, 2.2], [7, 0.95, 0.6, 0.45, 0, 2.2], [10.8, 0.12, 0.1, 0.08, 0, 2]] },
      { s: [[-7, 10.4, 0.16, 0.16, -0.2, 2], [-4.5, 10, 0.22, 0.2, -0.2, 2], [-1, 4.4, 0.26, 0.22, -0.2, 2], [2.5, 1.4, 0.18, 0.18, -0.2, 2]] },
      { at: [4.7, -0.2, 0], mirror: true, key: 'accent', s: [[-7.2, 0.95, 0.5, 0.5, 0, 2], [-5.5, 1.25, 0.62, 0.62, 0, 2], [-1.5, 1.05, 0.52, 0.52, 0, 2], [2.8, 0.25, 0.14, 0.14, 0, 2]] },
      { key: 'glass', s: [[1.6, 0.8, 0.05, 0, 0.85, 2], [3.6, 0.95, 0.42, 0, 0.75, 2], [6.2, 0.45, 0.18, 0, 0.45, 2]] },
      { key: 'accent', hit: false, s: ridge([[-8.2, 1.3, 0.8, 0.7, 0.1, 2.2], [-6.5, 1.9, 1.05, 0.85, 0.1, 2.2], [-2, 2.1, 1.2, 0.9, 0, 2.2], [3, 1.6, 1.0, 0.7, 0, 2.2]], -7.5, 1.2, 0.35, 0.06) },
    ],
    engines: [{ p: [0, 0.1, -8.2], r: 0.78, len: 11 }, { p: [4.7, -0.2, -7.2], r: 0.5, len: 7, mirror: true }],
    extra: (k) => {
      k.add('metal', G.cyl(0.05, 0.08, 1.8, 6), mat([0, 1.95, -4.2]));
      k.add('metal', G.lathe([[0.02, 0], [0.6, 0.18], [0.85, 0.4], [0.9, 0.44]], 18), mat([0, 2.85, -4.2], [-0.5, 0, 0]));
      k.add('metal', G.cyl(0.03, 0.03, 2.4, 6), mat([0, 0, 11.6], ALONG_Z));
    },
    slots: { g: [[0, 7.4, 1, 0.42]], t: [[0, -2.5, -1, 0.5]], m: [[0, 1.6, -1, 0.36]] },
  },
  // light fighter: blended bat wing, wingtip fins, two big drives
  hornet: {
    name: 'Hornet', style: 'sleek', radius: 9, cockpit: [0, 1.5, 2.6], nav: [6.1, 0.4, -4.4], beacon: [0, 1.5, -5.2],
    parts: [
      { s: [[-6.2, 1.8, 1.0, 0.8, 0.1, 2.4], [-4, 2.8, 1.35, 1.0, 0, 2.4], [0, 2.5, 1.3, 0.9, 0, 2.4], [4, 1.4, 0.8, 0.55, 0, 2.2], [7.8, 0.18, 0.12, 0.08, 0, 2]] },
      { s: [[-5.8, 11.6, 0.2, 0.2, 0, 2], [-4.2, 12.2, 0.26, 0.24, 0, 2], [-1.5, 7.4, 0.32, 0.26, 0, 2], [1.8, 2.0, 0.3, 0.24, 0, 2]] },
      { at: [1.1, 0.05, 0], mirror: true, key: 'dark', s: [[-6.4, 1.35, 0.72, 0.72, 0, 2], [-3.5, 1.4, 0.75, 0.75, 0, 2], [0, 0.7, 0.35, 0.35, 0, 2], [1.5, 0.1, 0.06, 0.06, 0, 2]] },
      { key: 'glass', s: [[0.4, 1.0, 0.05, 0, 1.0, 2], [2.4, 1.15, 0.55, 0, 0.9, 2], [4.8, 0.45, 0.18, 0, 0.55, 2]] },
    ],
    fins: [{ pts: [[-6, 0], [-4.4, 1.6], [-3.2, 1.6], [-3.6, 0]], t: 0.18, at: [5.85, 0.12, 0], roll: -0.25, mirror: true, key: 'accent' }],
    engines: [{ p: [1.1, 0.05, -6.4], r: 0.62, len: 9, mirror: true }],
    slots: { g: [[2.6, -2, 1, 0.42], [-2.6, -2, 1, 0.42]], t: [], m: [[0, -1.5, -1, 0.4]] },
  },
  // interceptor: slim pod slung between two huge engine nacelles
  kestrel: {
    name: 'Kestrel', style: 'sleek', radius: 12, cockpit: [0, 1.6, 4.8], nav: [7.9, -0.1, -6], beacon: [0, 1.2, -6.4],
    parts: [
      { s: [[-7.5, 1.5, 0.95, 0.8, 0, 2.3], [-3, 1.9, 1.15, 0.9, 0, 2.3], [3, 1.5, 0.95, 0.7, 0, 2.3], [8, 0.8, 0.5, 0.4, 0, 2.2], [11.8, 0.12, 0.08, 0.06, 0, 2]] },
      { at: [3.6, -0.1, 0], mirror: true, s: [[-10.2, 1.8, 1.0, 1.0, 0, 2], [-7.5, 2.15, 1.15, 1.15, 0, 2], [-2.5, 1.75, 0.95, 0.95, 0, 2], [3, 1.05, 0.55, 0.55, 0, 2], [7.5, 0.2, 0.12, 0.12, 0, 2]] },
      { key: 'dark', s: [[-8.5, 8.4, 0.24, 0.24, -0.1, 2], [-5, 8.6, 0.3, 0.28, -0.1, 2], [-1, 6.4, 0.3, 0.26, -0.1, 2], [2.5, 2.2, 0.22, 0.2, -0.1, 2]] },
      { key: 'glass', s: [[1.8, 0.85, 0.05, 0, 0.9, 2], [4.4, 1.0, 0.48, 0, 0.78, 2], [7.2, 0.45, 0.18, 0, 0.42, 2]] },
      { at: [3.6, -0.1, 0], mirror: true, key: 'accent', hit: false, s: ridge([[-10.2, 1.8, 1.0, 1.0, 0, 2], [-7.5, 2.15, 1.15, 1.15, 0, 2], [-2.5, 1.75, 0.95, 0.95, 0, 2], [3, 1.05, 0.55, 0.55, 0, 2]], -6, 2.6, 0.4, 0.07) },
    ],
    fins: [{ pts: [[-10, 0], [-8.2, 1.9], [-6.8, 1.9], [-6.6, 0]], t: 0.16, at: [3.6, 0.9, 0], roll: -0.18, mirror: true, key: 'accent' }],
    engines: [{ p: [3.6, -0.1, -10.2], r: 0.92, len: 13, mirror: true }, { p: [0, 0, -7.5], r: 0.5, len: 6 }],
    slots: { g: [[3.6, 1, 1, 0.42], [-3.6, 1, 1, 0.42]], t: [[0, -2, 1, 0.5]], m: [[0, -1, -1, 0.4]] },
  },
  // stealth corvette: faceted low-observable wedge with canted V-tails
  corvid: {
    name: 'Corvid', style: 'sleek', radius: 13, cockpit: [0, 1.5, 3.8], nav: [5.2, 0, -6], beacon: [0, 1.7, -3],
    parts: [
      { flat: true, seg: 8, s: [[-9, 6.5, 0.75, 0.55, 0, 1.4], [-5, 9.5, 0.95, 0.65, 0, 1.4], [-0.5, 7.5, 1.05, 0.65, 0, 1.4], [5, 3.8, 0.85, 0.5, 0, 1.4], [10.5, 0.4, 0.15, 0.1, 0, 1.4]] },
      { flat: true, seg: 8, key: 'dark', s: [[-7, 3, 0.6, 0.1, 0.75, 1.6], [-2, 3.4, 0.8, 0.1, 0.85, 1.6], [3, 1.6, 0.5, 0.1, 0.8, 1.6]] },
      { flat: true, seg: 8, key: 'glass', s: [[1, 1.1, 0.05, 0, 0.85, 1.6], [3.5, 1.3, 0.45, 0, 0.75, 1.6], [6.5, 0.5, 0.15, 0, 0.5, 1.6]] },
    ],
    fins: [{ pts: [[-9, 0], [-7.2, 2.6], [-5.8, 2.6], [-6, 0]], t: 0.14, at: [2.4, 0.6, 0], roll: -0.5, mirror: true, key: 'dark' }],
    engines: [{ p: [1.8, 0, -9], r: 0.58, len: 8, mirror: true }],
    slots: { g: [[1.4, 4, -1, 0.42], [-1.4, 4, -1, 0.42]], t: [[0, -3.5, -1, 0.5]], m: [[0, 0.5, -1, 0.38]] },
  },
  // heavy gunship: hunched body with forward-reaching gun sponsons
  mantis: {
    name: 'Mantis', radius: 20, cockpit: [0, 4.6, 3.6], nav: [9.1, -0.8, -2], beacon: [0, 5.2, -4],
    parts: [
      { s: [[-15, 6, 3, 2.4, 0, 3], [-9, 8.2, 3.8, 2.8, 0, 3], [0, 7.6, 3.6, 2.6, 0, 3], [8, 5, 2.6, 2, 0, 2.8], [14, 2.6, 1.5, 1.2, -0.2, 2.5], [16.5, 0.6, 0.4, 0.3, -0.3, 2]] },
      { at: [6.6, -0.8, 0], mirror: true, s: [[-7, 2.4, 1.4, 1.4, 0, 3], [2, 2.8, 1.6, 1.6, 0, 3], [11, 2.2, 1.2, 1.2, 0, 3], [15.5, 0.8, 0.5, 0.5, 0, 2.5]] },
      { key: 'dark', s: [[-6, 13, 0.5, 0.5, -0.8, 3], [8, 13, 0.5, 0.5, -0.8, 3]] },
      { key: 'accent', s: [[-6, 3.6, 1.4, 0.2, 3.2, 3], [-1, 4, 1.6, 0.2, 3.3, 3], [3, 2.6, 1.0, 0.2, 3.0, 3]] },
    ],
    extra: (k) => {
      k.add('glass', G.box(2.2, 0.45, 0.2), mat([0, 3.6, 3.05]));
      for (const z of [-9, -3]) k.addMirrored('dark', G.rbox(0.5, 3.6, 5, 0.12), mat([3.9, 0.3, z], [0, 0, -0.12]));
    },
    engines: [{ p: [0, 0.3, -15], r: 1.6, len: 12 }, { p: [6.6, -0.8, -7], r: 1.0, len: 8, mirror: true }],
    slots: { g: [[6.6, 12, 1, 0.55], [-6.6, 12, 1, 0.55]], t: [[0, -11, 1, 0.8], [0, 3, -1, 0.8]], m: [[6.6, 3, -1, 0.5], [-6.6, 3, -1, 0.5]] },
  },
  // destroyer: flat, wide armoured slab with bolted-on side skirts
  warden: {
    name: 'Warden', style: 'armor', radius: 34, cockpit: [0, 8.6, -14], nav: [12.8, 0, -14], beacon: [0, 9.6, -17], tile: 8,
    parts: [
      { s: [[-31, 18, 3.4, 3, 0, 5], [-22, 23, 4, 3.2, 0, 5], [2, 24, 4.2, 3.3, 0, 5], [16, 18, 3.6, 2.8, 0, 4], [26, 9, 2.4, 2, 0, 2.6], [32, 2.4, 0.9, 0.8, 0, 2]] },
      { key: 'dark', s: [[-25, 13, 1.8, 0.2, 3.6, 5], [-10, 15, 2.4, 0.2, 3.8, 5], [8, 11, 2.0, 0.2, 3.6, 5], [15, 5, 1.0, 0.2, 3.0, 3]] },
      { key: 'dark', s: [[-24, 8, 0.2, 2.0, -2.8, 4], [10, 7, 0.2, 1.8, -2.8, 4], [18, 3, 0.2, 1, -2.4, 3]] },
    ],
    extra: (k) => {
      k.add('hull', G.rbox(5, 3, 6, 0.3), mat([0, 7.2, -17]));
      k.add('glass', G.box(4.4, 0.5, 0.2), mat([0, 7.8, -13.95]));
      for (const z of [-22, -12, -2, 8]) k.addMirrored('dark', G.rbox(1.4, 5.4, 8.6, 0.25), mat([12.1, 0, z], [0, 0, -0.18]));
    },
    engines: [{ p: [3.6, 0, -31], r: 1.9, len: 14, mirror: true }, { p: [7.4, 0, -30.5], r: 1.25, len: 9, mirror: true }],
    slots: { g: [[2.5, 24, 1, 0.8], [-2.5, 24, 1, 0.8]], t: [[0, -5, 1, 1.1], [0, 7, 1, 1.1], [0, -6, -1, 1.0]], m: [[8.5, -6, 1, 0.8], [-8.5, -6, 1, 0.8]] },
  },
  // light cruiser: long blade hull, swept wings and a raked tail fin
  sabre: {
    name: 'Sabre', style: 'sleek', radius: 44, cockpit: [0, 5, 19], nav: [19.2, -0.6, -24], beacon: [0, 12.4, -33],
    parts: [
      { s: [[-40, 12, 4, 3.5, 0, 2.4], [-30, 12, 5, 4, 0, 2.2], [-10, 11, 5.2, 4, 0, 2.2], [10, 9, 4.4, 3.4, 0, 2.2], [28, 5, 2.6, 2.1, -0.3, 2.2], [40, 1.4, 0.8, 0.6, -0.5, 2], [44, 0.2, 0.12, 0.1, -0.5, 2]] },
      { s: [[-36, 34, 0.6, 0.6, -0.6, 2], [-28, 36, 0.7, 0.6, -0.6, 2], [-15, 22, 0.8, 0.7, -0.6, 2], [0, 9, 0.7, 0.6, -0.6, 2]] },
      { at: [17.6, -0.6, 0], mirror: true, key: 'dark', s: [[-36, 2.4, 1.2, 1.2, 0, 2], [-26, 2.8, 1.4, 1.4, 0, 2], [-12, 2.0, 1.0, 1.0, 0, 2], [-2, 0.4, 0.2, 0.2, 0, 2]] },
      { key: 'glass', s: [[14, 3, 0.05, 0, 3.9, 2.2], [18, 3.2, 0.9, 0, 3.6, 2.2], [24, 1.6, 0.4, 0, 2.6, 2]] },
      { key: 'accent', hit: false, s: ridge([[-30, 12, 5, 4, 0, 2.2], [-10, 11, 5.2, 4, 0, 2.2], [10, 9, 4.4, 3.4, 0, 2.2], [28, 5, 2.6, 2.1, -0.3, 2.2]], -22, 12, 1.2, 0.12) },
    ],
    fins: [{ pts: [[-40, 0], [-34, 8], [-30, 8.2], [-24, 0]], t: 0.6, at: [0, 4.2, 0], key: 'accent' }, { pts: [[-38, 0], [-34, -4.6], [-31, -4.6], [-28, 0]], t: 0.5, at: [0, -3.2, 0], key: 'dark' }],
    engines: [{ p: [0, 0.3, -40], r: 2.4, len: 20 }, { p: [4.4, -0.2, -39.5], r: 1.5, len: 12, mirror: true }, { p: [17.6, -0.6, -36], r: 1.0, len: 8, mirror: true }],
    slots: { g: [[2.2, 32, -1, 0.8], [-2.2, 32, -1, 0.8]], t: [[0, -16, 1, 1.2], [0, 2, 1, 1.0], [0, -4, -1, 1.0]], m: [[9, -20, 1, 0.7], [-9, -20, 1, 0.7]] },
  },
  // passenger liner: smooth white cigar, deck after deck of windows, glass observation blister
  aurora: {
    name: 'Aurora', style: 'sleek', radius: 62, cockpit: [0, 11, 40], nav: [21.4, -2, -40], beacon: [0, 21.4, -48], tile: 8,
    parts: [
      { s: [[-58, 14, 9, 8, 0, 2], [-50, 19, 12, 10, 0, 2], [-20, 23, 13, 11, 0, 2], [20, 22, 12.5, 10.5, 0, 2], [42, 16, 9.5, 8, 0, 2], [54, 8, 5, 4, -0.5, 2], [61, 1, 1, 0.8, -1, 2]] },
      { key: 'glass', s: [[22, 11, 1.7, 0, 10.2, 2], [32, 12, 4.7, 0, 8.0, 2], [44, 6, 1.4, 0, 7.4, 2]] },
      { at: [16, -2, 0], mirror: true, key: 'accent', s: [[-56, 4.6, 2.4, 2.4, 0, 2], [-46, 5.4, 2.8, 2.8, 0, 2], [-28, 4.4, 2.2, 2.2, 0, 2], [-18, 0.6, 0.3, 0.3, 0, 2]] },
      { key: 'accent', s: [[-50, 34, 0.6, 0.6, -2, 2.5], [-32, 30, 0.6, 0.6, -2, 2.5]] },
      { key: 'accent', hit: false, s: ridge([[-50, 19, 12, 10, 0, 2], [-20, 23, 13, 11, 0, 2], [20, 22, 12.5, 10.5, 0, 2]], -44, 18, 2.2, 0.15) },
    ],
    fins: [{ pts: [[-58, 0], [-50, 10], [-44, 10], [-36, 0]], t: 1, at: [0, 11, 0], key: 'accent' }],
    windows: [{ part: 0, ys: [-6, -2.5, 1, 4.5, 8], z0: -44, z1: 46, step: 2.4, h: 0.8 }],
    engines: [{ p: [0, 0, -58], r: 4, len: 26 }, { p: [16, -2, -56], r: 2.2, len: 16, mirror: true }],
    slots: { g: [], t: [[0, -30, 1, 1.2], [0, 8, -1, 1.2], [0, -36, -1, 1.0]], m: [] },
  },
  // heavy cruiser: faceted, stepped fortress hull with armour belts down both flanks
  bastion: {
    name: 'Bastion', style: 'armor', radius: 52, cockpit: [0, 13, -10], nav: [19.6, 0, -20], beacon: [0, 13.4, -24], tile: 8,
    parts: [
      { flat: true, seg: 16, s: [[-48, 26, 6, 5, 0, 4], [-36, 34, 7, 5.5, 0, 4], [0, 36, 7.5, 5.5, 0, 4], [24, 30, 6.5, 5, 0, 3.5], [38, 18, 4.5, 3.5, 0, 2.4], [46, 6, 1.6, 1.2, 0, 1.6]] },
      { flat: true, seg: 16, key: 'dark', s: [[-40, 22, 3.2, 0.2, 6, 4], [-20, 26, 3.8, 0.2, 6.5, 4], [12, 20, 3.2, 0.2, 6.2, 4], [22, 10, 1.6, 0.2, 5.5, 3]] },
      { flat: true, seg: 16, s: [[-34, 12, 3, 0.2, 9, 4], [-14, 13, 3.6, 0.2, 9.6, 4], [-4, 8, 2.0, 0.2, 9.4, 3]] },
      { flat: true, seg: 16, key: 'dark', s: [[-40, 14, 0.2, 3, -5, 4], [20, 12, 0.2, 2.6, -5, 4]] },
    ],
    extra: (k) => {
      k.add('glass', G.box(6.4, 0.6, 0.3), mat([0, 10.6, -3.95]));
      for (const z of [-36, -24, -12, 0, 12]) k.addMirrored('dark', G.rbox(2.2, 8, 11, 0.3), mat([18.2, 0, z], [0, 0, -0.25]));
    },
    engines: [{ p: [5, 0, -48], r: 2.6, len: 18, mirror: true }, { p: [10.5, 0, -47.5], r: 1.8, len: 12, mirror: true }],
    slots: { g: [[3, 40, 1, 1.0], [-3, 40, 1, 1.0]], t: [[15, -8, 1, 1.1], [-15, -8, 1, 1.1], [0, 6, 1, 1.3], [0, -10, -1, 1.2]], m: [[8, 24, 1, 0.9], [-8, 24, 1, 0.9]] },
  },
  // battlecruiser: refined long hull ending in a split spinal-lance bow, swept sponson wings
  paladin: {
    name: 'Paladin', style: 'sleek', radius: 62, cockpit: [0, 11.5, -10], nav: [28.5, -1, -34], beacon: [0, 17.8, -46], tile: 8,
    parts: [
      { s: [[-56, 16, 7, 6, 0, 2.6], [-44, 22, 9, 7, 0, 2.6], [-10, 24, 9.5, 7.5, 0, 2.6], [16, 18, 7.5, 6, 0, 2.6], [30, 12, 5, 4, 0, 2.4], [36, 6, 3, 2.4, 0, 2]] },
      { at: [6.5, -0.5, 0], mirror: true, s: [[18, 6, 4, 3.5, 0, 2.4], [40, 5, 3.2, 2.8, 0, 2.4], [56, 3, 1.8, 1.6, -0.4, 2.2], [64, 0.4, 0.3, 0.2, -0.6, 2]] },
      { key: 'dark', s: [[30, 2.4, 1.2, 1.2, -0.5, 2], [54, 1.4, 0.7, 0.7, -0.5, 2]] },
      { s: [[-46, 52, 1.0, 1.0, -1, 2.4], [-36, 54, 1.2, 1.0, -1, 2.4], [-22, 34, 1.2, 1.0, -1, 2.4], [-4, 18, 1, 1, -1, 2.4]] },
      { at: [26, -1, 0], mirror: true, key: 'dark', s: [[-48, 4, 2.0, 2.0, 0, 2], [-36, 4.6, 2.3, 2.3, 0, 2], [-22, 3.4, 1.6, 1.6, 0, 2], [-10, 0.6, 0.3, 0.3, 0, 2]] },
      { s: [[-34, 9, 4.5, 0.2, 8.5, 3], [-22, 10, 5.2, 0.2, 8.8, 3], [-12, 6, 3.2, 0.2, 8.6, 3]] },
      { key: 'accent', hit: false, s: ridge([[-44, 22, 9, 7, 0, 2.6], [-10, 24, 9.5, 7.5, 0, 2.6], [16, 18, 7.5, 6, 0, 2.6], [30, 12, 5, 4, 0, 2.4]], -8, 28, 2.4, 0.2) },
    ],
    fins: [{ pts: [[-56, 0], [-48, 9], [-42, 9], [-36, 0]], t: 0.8, at: [0, 8.5, 0], key: 'accent' }],
    extra: (k) => {
      k.add('glass', G.box(5.4, 0.7, 0.3), mat([0, 10.8, -11.9]));
      for (const z of [36, 42, 48]) k.add('coil', G.torus(1.3, 0.12, 6, 20), mat([0, -0.5, z]));
      k.add('coil', G.sphere(0.8, 14, 10), mat([0, -0.5, 54.6]));
    },
    engines: [{ p: [0, 0, -56], r: 3.2, len: 24 }, { p: [5.6, 0, -55.5], r: 2.2, len: 16, mirror: true }, { p: [26, -1, -48], r: 1.6, len: 10, mirror: true }],
    slots: { g: [[6.5, 50, 1, 1.0], [-6.5, 50, 1, 1.0], [6.5, 30, -1, 1.0], [-6.5, 30, -1, 1.0]], t: [[0, 0, 1, 1.4], [0, 14, 1, 1.3], [12, -28, 1, 1.1], [-12, -28, 1, 1.1]], m: [[0, -20, -1, 1.0], [0, 4, -1, 1.0]] },
  },
  // battleship: tiered arrowhead with flanking engine nacelles and a command tower
  sovereign: {
    name: 'Sovereign', radius: 92, cockpit: [0, 27, -32], nav: [29.4, -2, -60], beacon: [0, 29.4, -40], tile: 10,
    parts: [
      { s: [[-84, 30, 10, 8, 0, 3], [-66, 40, 12, 9, 0, 3], [-20, 42, 13, 9.5, 0, 3], [30, 30, 10, 8, 0, 2.8], [64, 14, 6, 5, 0, 2.4], [88, 3, 1.6, 1.4, 0, 2]] },
      { key: 'dark', s: [[-74, 26, 4, 0.2, 11, 3], [-40, 30, 5, 0.2, 12, 3], [10, 22, 4, 0.2, 11, 3], [40, 8, 2, 0.2, 8.5, 3]] },
      { s: [[-66, 14, 4, 0.2, 15.5, 3], [-40, 16, 5, 0.2, 16.4, 3], [-20, 10, 3, 0.2, 16, 3]] },
      { key: 'accent', s: [[-48, 8, 8, 0.2, 19, 3], [-38, 8, 9, 0.2, 19.5, 3], [-32, 5, 5, 0.2, 19.5, 3]] },
      { at: [24, -2, 0], mirror: true, s: [[-86, 9, 5, 5, 0, 2], [-72, 10, 5.6, 5.6, 0, 2], [-48, 8, 4.4, 4.4, 0, 2], [-32, 1, 0.6, 0.6, 0, 2]] },
      { key: 'dark', s: [[-70, 18, 0.2, 4, -8, 3], [20, 14, 0.2, 3.5, -7.5, 3], [44, 6, 0.2, 2, -5.5, 3]] },
      { key: 'accent', hit: false, s: ridge([[30, 30, 10, 8, 0, 2.8], [64, 14, 6, 5, 0, 2.4], [88, 3, 1.6, 1.4, 0, 2]], 42, 82, 3, 0.3) },
    ],
    extra: (k) => { k.add('glass', G.box(6, 1, 0.3), mat([0, 25.5, -31.9])); },
    windows: [{ part: 0, ys: [-3, 2], z0: -60, z1: 20, step: 3, h: 0.7 }],
    engines: [{ p: [0, 0, -84], r: 5, len: 34 }, { p: [9.5, 0, -83.5], r: 3.4, len: 22, mirror: true }, { p: [24, -2, -86], r: 4, len: 26, mirror: true }],
    slots: { g: [[4, 72, 1, 1.2], [-4, 72, 1, 1.2]], t: [[0, 0, 1, 1.8], [0, 24, 1, 1.6], [0, 46, 1, 1.5], [24, -54, 1, 1.3], [-24, -54, 1, 1.3], [14, -10, -1, 1.3], [-14, -10, -1, 1.3]], m: [[10, 30, 1, 1.1], [-10, 30, 1, 1.1], [0, -30, -1, 1.2]] },
  },
  // dreadnought: armoured spine, hammerhead prow, six-drive engine block and gun sponsons
  leviathan: {
    name: 'Leviathan', style: 'armor', radius: 130, cockpit: [0, 35, -44], nav: [39.4, -2, -60], beacon: [0, 37.6, -58], tile: 12,
    parts: [
      { s: [[-120, 40, 16, 14, 0, 4], [-96, 48, 18, 15, 0, 4], [-40, 40, 16, 13, 0, 4], [40, 34, 14, 12, 0, 4], [90, 30, 12, 10, 0, 4], [110, 46, 14, 12, 0, 3.4], [126, 40, 10, 8, -1, 2.6], [134, 16, 4, 3, -2, 2]] },
      { at: [30, -2, 0], mirror: true, s: [[-90, 14, 9, 9, 0, 4], [-60, 18, 11, 11, 0, 4], [30, 16, 10, 10, 0, 4], [60, 8, 5, 5, 0, 3]] },
      { key: 'dark', s: [[-100, 30, 5, 0.2, 16, 4], [-30, 28, 6, 0.2, 15.5, 4], [60, 22, 5, 0.2, 13.5, 4], [80, 10, 2, 0.2, 12, 3]] },
      { s: [[-70, 14, 14, 0.2, 20, 3], [-52, 14, 16, 0.2, 21, 3], [-44, 9, 9, 0.2, 21, 3]] },
      { at: [30, -2, 0], mirror: true, key: 'accent', hit: false, s: ridge([[-90, 14, 9, 9, 0, 4], [-60, 18, 11, 11, 0, 4], [30, 16, 10, 10, 0, 4]], -84, 24, 2.5, 0.3) },
    ],
    extra: (k) => {
      k.add('glass', G.box(7, 1.2, 0.4), mat([0, 28, -43.9]));
      for (const z of [-80, -40, 0, 40]) k.addMirrored('dark', G.rbox(3, 14, 20, 0.5), mat([39.5, -2, z], [0, 0, -0.15]));
    },
    engines: [{ p: [9, 6, -120], r: 5.6, len: 40, mirror: true }, { p: [9, -6, -120], r: 5.6, len: 40, mirror: true }, { p: [0, 0, -120], r: 3.6, len: 26 }, { p: [30, -2, -90], r: 5, len: 28, mirror: true }],
    slots: { g: [[14, 118, 1, 2.0], [-14, 118, 1, 2.0], [14, 118, -1, 1.8], [-14, 118, -1, 1.8]], t: [[0, -20, 1, 2.2], [0, 10, 1, 2.2], [0, 40, 1, 2.2], [0, 66, 1, 2.0], [30, -70, 1, 1.8], [-30, -70, 1, 1.8], [30, 0, -1, 1.6], [-30, 0, -1, 1.6]], m: [[14, 100, 1, 1.6], [-14, 100, 1, 1.6], [0, -60, -1, 1.8], [0, 20, -1, 1.8]] },
  },
  // strike fighter: dart fuselage on a cranked delta, twin canted tails, two big drives
  talon: {
    name: 'Talon', style: 'sleek', radius: 12, cockpit: [0, 1.3, 3.6], nav: [5.1, -0.2, -6], beacon: [0, 1.4, -6.5],
    parts: [
      { s: [[-9, 2.4, 1.1, 0.9, 0, 2.4], [-6, 3.0, 1.3, 1.0, 0, 2.4], [-1, 2.6, 1.2, 0.9, 0, 2.2], [4, 1.7, 0.9, 0.6, -0.1, 2.2], [9, 0.5, 0.3, 0.2, -0.2, 2], [11, 0.08, 0.05, 0.04, -0.2, 2]] },
      { s: [[-8, 11, 0.18, 0.18, -0.2, 2], [-5, 10.5, 0.22, 0.2, -0.2, 2], [-2, 5, 0.24, 0.2, -0.2, 2], [1.5, 1.6, 0.16, 0.16, -0.2, 2]] },
      { at: [1.9, -0.1, 0], mirror: true, key: 'dark', s: [[-9.5, 1.4, 0.75, 0.75, 0, 2], [-7, 1.6, 0.85, 0.85, 0, 2], [-3, 1.2, 0.6, 0.6, 0, 2], [0.5, 0.3, 0.15, 0.15, 0, 2]] },
      { key: 'glass', s: [[1, 0.9, 0.05, 0, 1.0, 2], [3.2, 1.0, 0.45, 0, 0.85, 2], [5.8, 0.5, 0.2, 0, 0.5, 2]] },
      { key: 'accent', hit: false, s: ridge([[-6, 3.0, 1.3, 1.0, 0, 2.4], [-1, 2.6, 1.2, 0.9, 0, 2.2], [4, 1.7, 0.9, 0.6, -0.1, 2.2]], -5.5, 0.5, 0.3, 0.05) },
    ],
    fins: [{ pts: [[-9, 0], [-7.4, 2.2], [-6.2, 2.2], [-5.6, 0]], t: 0.14, at: [1.9, 0.7, 0], roll: -0.3, mirror: true, key: 'accent' }],
    engines: [{ p: [1.9, -0.1, -9.5], r: 0.68, len: 12, mirror: true }],
    extra: (k) => {
      k.addMirrored('dark', G.box(1.6, 0.08, 0.7), mat([1.2, -0.25, 6]));
      k.add('metal', G.cyl(0.02, 0.05, 1.6, 6), mat([0, -0.2, 11.6], ALONG_Z));
    },
    slots: { g: [[3.4, -5, 1, 0.42], [-3.4, -5, 1, 0.42]], t: [], m: [[0, -2, -1, 0.4]] },
  },
  // express courier: slim liner hull with a dorsal priority-cargo pod and outboard drives
  courier: {
    name: 'Courier', style: 'sleek', radius: 17, cockpit: [0, 2.5, 9.6], nav: [5, -0.4, -10], beacon: [0, 4.2, -10],
    parts: [
      { s: [[-14, 4, 2, 1.8, 0, 2.4], [-10, 5, 2.4, 2, 0, 2.4], [0, 4.8, 2.3, 2, 0, 2.4], [8, 3.6, 1.8, 1.5, 0, 2.2], [13, 1.6, 0.9, 0.7, -0.2, 2], [16, 0.2, 0.1, 0.1, -0.3, 2]] },
      { key: 'accent', s: [[-11, 3.6, 1.6, 0.2, 2.2, 3], [-6, 4, 1.8, 0.2, 2.3, 3], [2, 3.6, 1.6, 0.2, 2.2, 3], [5, 2, 0.8, 0.2, 2.0, 3]] },
      { key: 'glass', s: [[6, 2.4, 0.05, 0, 1.9, 2], [9, 2.6, 0.8, 0, 1.6, 2], [12, 1.2, 0.3, 0, 1.0, 2]] },
      { at: [3.4, -0.4, 0], mirror: true, key: 'dark', s: [[-15, 1.8, 0.95, 0.95, 0, 2], [-11, 2.1, 1.1, 1.1, 0, 2], [-5, 1.6, 0.8, 0.8, 0, 2], [-1, 0.3, 0.15, 0.15, 0, 2]] },
      { s: [[-12, 10, 0.25, 0.22, -0.4, 2], [-8, 9.4, 0.3, 0.25, -0.4, 2], [-3, 4, 0.3, 0.25, -0.4, 2]] },
    ],
    windows: [{ part: 0, ys: [0.4], z0: -8, z1: 6, step: 2, h: 0.5 }],
    engines: [{ p: [0, 0, -14], r: 1.3, len: 14 }, { p: [3.4, -0.4, -15], r: 0.85, len: 11, mirror: true }],
    slots: { g: [], t: [[0, -9, 1, 0.55], [0, -1, -1, 0.6]], m: [] },
  },
  // armoured frigate: flat faceted slab with skirt armour and a dorsal command block
  vanguard: {
    name: 'Vanguard', style: 'armor', radius: 25, cockpit: [0, 6.2, -6], nav: [7.8, 0, -18], beacon: [0, 6.8, -9], tile: 8,
    parts: [
      { flat: true, seg: 16, s: [[-22, 14, 2.6, 2.2, 0, 4], [-14, 17, 3, 2.4, 0, 4], [4, 17, 3.1, 2.4, 0, 4], [14, 12, 2.6, 2, 0, 3.5], [21, 5, 1.4, 1.1, 0, 2.4], [24, 1.2, 0.4, 0.3, 0, 1.8]] },
      { flat: true, seg: 16, key: 'dark', s: [[-16, 8, 1.6, 0.2, 2.8, 4], [-4, 9, 2, 0.2, 3, 4], [6, 6, 1.6, 0.2, 2.9, 4], [10, 2.5, 0.8, 0.2, 2.6, 3]] },
      { flat: true, seg: 16, key: 'dark', s: [[-18, 6, 0.2, 1.6, -2.2, 4], [8, 5, 0.2, 1.4, -2.2, 4]] },
      { key: 'accent', hit: false, s: ridge([[-14, 17, 3, 2.4, 0, 4], [4, 17, 3.1, 2.4, 0, 4], [14, 12, 2.6, 2, 0, 3.5]], 8, 18, 2.2, 0.12) },
    ],
    extra: (k) => {
      k.add('hull', G.rbox(3, 2, 4, 0.2), mat([0, 5.4, -8]));
      k.add('glass', G.box(2.6, 0.4, 0.2), mat([0, 6, -5.95]));
      for (const z of [-16, -8, 0, 8]) k.addMirrored('dark', G.rbox(1.1, 3.6, 7, 0.2), mat([8.6, 0, z], [0, 0, -0.18]));
    },
    engines: [{ p: [3, 0, -22], r: 1.5, len: 12, mirror: true }, { p: [6.2, 0, -21.5], r: 1.0, len: 8, mirror: true }],
    slots: { g: [[2, 18, 1, 0.65], [-2, 18, 1, 0.65]], t: [[0, -14, 1, 0.9], [0, -2, -1, 0.85]], m: [[5, 6, 1, 0.65], [-5, 6, 1, 0.65]] },
  },
  // luxury yacht: smooth white teardrop with swept wings, a glass dome and a gold tail fin
  monarch: {
    name: 'Monarch', style: 'sleek', radius: 38, cockpit: [0, 4.2, 22], nav: [14.5, -1, -24], beacon: [0, 13.4, -26], tile: 8,
    parts: [
      { s: [[-34, 9, 5, 4.5, 0, 2], [-28, 12, 6.5, 5.5, 0, 2], [-6, 14, 7, 6, 0, 2], [16, 11, 5.6, 4.6, 0, 2], [28, 6, 3.2, 2.6, -0.3, 2], [36, 1, 0.6, 0.5, -0.6, 2]] },
      { key: 'glass', s: [[0, 6, 0.2, 0, 6.6, 2], [6, 7, 2.4, 0, 5.8, 2], [14, 3, 0.8, 0, 4.6, 2]] },
      { s: [[-30, 30, 0.45, 0.45, -1, 2.5], [-22, 28, 0.5, 0.45, -1, 2.5], [-10, 12, 0.5, 0.45, -1, 2.5], [0, 4, 0.4, 0.4, -1, 2]] },
      { at: [13, -1, 0], mirror: true, key: 'accent', s: [[-32, 3, 1.6, 1.6, 0, 2], [-26, 3.6, 1.9, 1.9, 0, 2], [-14, 2.8, 1.4, 1.4, 0, 2], [-6, 0.4, 0.2, 0.2, 0, 2]] },
      { key: 'accent', hit: false, s: ridge([[-28, 12, 6.5, 5.5, 0, 2], [-6, 14, 7, 6, 0, 2], [16, 11, 5.6, 4.6, 0, 2]], -24, -2, 1.4, 0.12) },
    ],
    fins: [{ pts: [[-34, 0], [-28, 7], [-24, 7], [-18, 0]], t: 0.6, at: [0, 6, 0], key: 'accent' }],
    windows: [{ part: 0, ys: [-2, 1.2, 3.8], z0: -24, z1: 22, step: 2, h: 0.6 }],
    engines: [{ p: [0, 0, -34], r: 2.6, len: 18 }, { p: [13, -1, -32], r: 1.3, len: 12, mirror: true }],
    slots: { g: [], t: [[0, -14, 1, 0.9], [0, -4, -1, 0.9], [0, 14, -1, 0.8]], m: [] },
  },
  // Clan scrap fighter: forward-swept salvage wings bolted to an oversized engine can, ram spikes on the tips
  jackal: {
    name: 'Jackal', style: 'pirate', radius: 12, cockpit: [0, 1.4, 3.2], nav: [5.4, -0.3, 2.5], beacon: [0, 2, -6],
    parts: [
      { s: [[-8, 3, 1.5, 1.3, 0, 3], [-5, 3.6, 1.7, 1.4, 0, 3], [1, 3, 1.4, 1.1, 0, 2.6], [6, 2, 1, 0.8, -0.1, 2.4], [9, 0.9, 0.5, 0.4, -0.2, 2]] },
      { key: 'dark', s: [[-10, 3.4, 1.6, 1.6, 0, 3], [-7, 3.8, 1.8, 1.8, 0, 3], [-4, 3.2, 1.5, 1.5, 0, 3]] },
      { s: [[-6, 6, 0.2, 0.2, -0.3, 2], [-2, 8, 0.2, 0.2, -0.3, 2], [2, 11, 0.2, 0.18, -0.3, 2], [3.5, 10.5, 0.16, 0.14, -0.3, 2]] },
      { key: 'glass', s: [[1, 1.2, 0.05, 0, 1.3, 2], [3, 1.3, 0.45, 0, 1.15, 2], [5, 0.6, 0.2, 0, 0.8, 2]] },
    ],
    extra: (k) => {
      k.addMirrored('metal', G.cyl(0.02, 0.14, 2.2, 6), mat([5.3, -0.3, 4], ALONG_Z));
      k.add('accent', G.box(1.6, 0.12, 2.4), mat([0.6, 1.75, -3], [0, 0.2, 0.1]));
      k.add('dark', G.box(1.2, 0.1, 1.4), mat([-3.2, -0.15, -1.5], [0, -0.3, 0.05]));
    },
    engines: [{ p: [0, 0, -10], r: 1.1, len: 11 }],
    slots: { g: [[4.2, 1.5, 1, 0.42], [-4.2, 1.5, 1, 0.42]], t: [[0, -1, -1, 0.45]], m: [] },
  },
  // passenger shuttle: stubby bubble hull, stub wings and two small pod drives
  tern: {
    name: 'Tern', style: 'sleek', radius: 9, cockpit: [0, 1.3, 3.8], nav: [3.5, -0.6, -3], beacon: [0, 1.6, -5],
    parts: [
      { s: [[-6, 3.0, 1.4, 1.2, 0, 2.2], [-3, 3.4, 1.6, 1.3, 0, 2.2], [1, 3.2, 1.5, 1.2, 0, 2.2], [4, 2.4, 1.1, 0.9, -0.1, 2.2], [6.5, 0.8, 0.4, 0.3, -0.2, 2]] },
      { key: 'glass', s: [[2, 2.0, 0.05, 0, 1.2, 2], [4, 1.8, 0.5, 0, 0.9, 2], [5.8, 0.6, 0.2, 0, 0.4, 2]] },
      { s: [[-5, 7, 0.16, 0.16, -0.6, 2], [-2.5, 6.4, 0.18, 0.16, -0.6, 2], [0, 3, 0.18, 0.16, -0.6, 2]] },
      { at: [2.6, -0.6, 0], mirror: true, key: 'dark', s: [[-6.5, 1.0, 0.5, 0.5, 0, 2], [-4.5, 1.2, 0.6, 0.6, 0, 2], [-2, 0.8, 0.4, 0.4, 0, 2]] },
      { key: 'accent', hit: false, s: ridge([[-3, 3.4, 1.6, 1.3, 0, 2.2], [1, 3.2, 1.5, 1.2, 0, 2.2], [4, 2.4, 1.1, 0.9, -0.1, 2.2]], -2.5, 1.5, 0.4, 0.05) },
    ],
    windows: [{ part: 0, ys: [0.3], z0: -4, z1: 2, step: 1.5, h: 0.4 }],
    engines: [{ p: [2.6, -0.6, -6.6], r: 0.5, len: 7, mirror: true }],
    slots: { g: [], t: [[0, -2, 1, 0.38]], m: [] },
  },
  // heavy hauler: long flat cargo spine carrying a row of containers, bridge block on the prow
  ox: {
    name: 'Ox', style: 'armor', radius: 40, cockpit: [0, 7.4, 32.2], nav: [5.2, 0, -30], beacon: [0, 8.4, -32], tile: 8,
    parts: [
      { flat: true, seg: 16, s: [[-36, 9, 4, 3.5, 0, 6], [-28, 10, 4.5, 4, 0, 6], [24, 10, 4.5, 4, 0, 6], [32, 8, 3.6, 3.2, 0, 4], [37, 4, 1.8, 1.6, 0.4, 3], [39, 1, 0.4, 0.4, 0.6, 2]] },
      { flat: true, seg: 16, key: 'dark', s: [[-30, 4, 0.2, 1.2, -4, 4], [26, 4, 0.2, 1.2, -4, 4]] },
    ],
    extra: (k) => {
      for (const z of [-19, -7, 5, 17]) for (const x of [-2.7, 2.7]) {
        k.add('dark', G.rbox(5, 5, 11, 0.15), mat([x, 7, z]));
        k.add('accent', G.box(5.08, 0.5, 11.08), mat([x, 8.6, z]));
      }
      k.add('hull', G.rbox(6, 4.6, 5, 0.3), mat([0, 5.2, 30]));
      k.add('glass', G.box(5.4, 0.6, 0.2), mat([0, 6.8, 32.55]));
      for (const z of [-26, 22]) k.addMirrored('dark', G.rbox(1, 2.4, 3, 0.2), mat([5.4, -1, z]));
    },
    engines: [{ p: [3, 0, -37], r: 2.2, len: 16, mirror: true }, { p: [0, 0, -37.2], r: 1.6, len: 12 }],
    slots: { g: [], t: [[0, 28, -1, 0.9], [0, -30, 1, 0.9]], m: [] },
  },
  // destroyer: long arrowhead hull with swept wings, a tall tail and a stepped bridge block
  harbinger: {
    name: 'Harbinger', style: 'armor', radius: 34, cockpit: [0, 5.4, -8.6], nav: [13, -0.5, -24], beacon: [0, 6, -14], tile: 8,
    parts: [
      { flat: true, seg: 16, s: [[-32, 9, 3, 2.6, 0, 4], [-24, 12, 3.6, 3, 0, 4], [0, 11, 3.4, 2.8, 0, 4], [18, 7, 2.6, 2.2, 0, 3.5], [28, 3.5, 1.4, 1.2, 0, 2.6], [33, 0.8, 0.3, 0.3, 0, 2]] },
      { flat: true, seg: 16, key: 'dark', s: [[-26, 6, 1.2, 0.2, 3.4, 4], [-8, 7, 1.6, 0.2, 3.3, 4], [6, 5, 1.2, 0.2, 3.1, 4], [14, 2, 0.6, 0.2, 2.6, 3]] },
      { s: [[-28, 26, 0.35, 0.35, -0.5, 3], [-22, 25, 0.4, 0.35, -0.5, 3], [-12, 12, 0.4, 0.35, -0.5, 3], [-4, 6, 0.3, 0.3, -0.5, 2]] },
      { key: 'accent', hit: false, s: ridge([[-24, 12, 3.6, 3, 0, 4], [0, 11, 3.4, 2.8, 0, 4], [18, 7, 2.6, 2.2, 0, 3.5]], -20, 16, 1.8, 0.12) },
    ],
    fins: [{ pts: [[-32, 0], [-28, 5], [-25, 5], [-20, 0]], t: 0.4, at: [0, 3, 0], key: 'accent' }],
    extra: (k) => {
      k.add('hull', G.rbox(3.4, 2.4, 6, 0.3), mat([0, 4.4, -12]));
      k.add('glass', G.box(3, 0.5, 0.2), mat([0, 5, -8.95]));
      k.addMirrored('dark', G.rbox(1.4, 2.4, 6, 0.2), mat([12.5, -0.5, -24]));
      k.addMirrored('metal', G.cyl(0.04, 0.1, 3, 6), mat([12.5, -0.5, -19.5], ALONG_Z));
    },
    engines: [{ p: [3.2, 0, -32], r: 1.8, len: 16, mirror: true }, { p: [0, 0, -32.5], r: 1.2, len: 10 }],
    slots: { g: [[1.2, 22, 1, 0.7], [-1.2, 22, 1, 0.7]], t: [[0, -20, 1, 1.0], [0, 6, 1, 1.0], [0, -6, -1, 0.95]], m: [[3.4, -2, 1, 0.7], [-3.4, -2, 1, 0.7]] },
  },
  // Clan boarding corvette: blunt welded hull, a ram prow with grapple arms, three salvaged drives
  buccaneer: {
    name: 'Buccaneer', style: 'pirate', radius: 20, cockpit: [0, 3, 6.6], nav: [7.8, -0.6, -12], beacon: [0, 3.4, -13],
    parts: [
      { s: [[-16, 6, 2.6, 2.4, 0, 3], [-10, 7.5, 3, 2.6, 0, 3], [2, 7, 2.8, 2.4, 0, 2.8], [10, 5, 2.2, 1.8, -0.1, 2.6], [15, 3, 1.4, 1.2, -0.2, 2.4]] },
      { key: 'dark', s: [[14, 2.4, 1.2, 1.2, -0.2, 3], [18, 1.6, 0.8, 0.8, -0.2, 3], [20, 0.2, 0.1, 0.1, -0.2, 2]] },
      { at: [5.6, -0.6, 0], mirror: true, key: 'dark', s: [[-17, 2.4, 1.3, 1.3, 0, 3], [-13, 2.8, 1.5, 1.5, 0, 3], [-6, 2.2, 1.1, 1.1, 0, 3], [-2, 0.4, 0.2, 0.2, 0, 2]] },
      { key: 'glass', s: [[4, 2, 0.05, 0, 2.6, 2], [6.5, 2.2, 0.5, 0, 2.3, 2], [9, 1, 0.2, 0, 1.8, 2]] },
    ],
    extra: (k) => {
      k.add('accent', G.box(2.4, 0.14, 4), mat([1.6, 2.75, -6], [0, 0.15, 0.12]));
      k.add('dark', G.box(2, 0.12, 3), mat([-1.6, 2.8, 0], [0, -0.2, -0.1]));
      k.addMirrored('metal', G.cyl(0.03, 0.18, 2.6, 6), mat([2.2, 0.2, 13.5], ALONG_Z));
      k.addMirrored('dark', G.box(0.3, 0.3, 3.2), mat([2.2, 0.2, 11.4], [0, 0.12, 0]));
    },
    engines: [{ p: [5.6, -0.6, -17.5], r: 1.2, len: 12, mirror: true }, { p: [0, 0, -16.5], r: 1.4, len: 12 }],
    slots: { g: [[1.5, 8, -1, 0.55], [-1.5, 8, -1, 0.55]], t: [[0, -6, 1, 0.7], [0, -2, -1, 0.65]], m: [[0, -11, 1, 0.6]] },
  },
  // interceptor: needle fuselage, thin cropped-delta wings, canted twin tails
  lancer: {
    name: 'Lancer', style: 'sleek', radius: 11, cockpit: [0, 1.1, 3.2], nav: [5.1, -0.2, -6.5], beacon: [0, 1.3, -6],
    parts: [
      { s: [[-7, 2.4, 1.1, 1.0, 0, 2.6], [-4, 2.8, 1.3, 1.1, 0, 2.6], [2, 2.2, 1.0, 0.9, 0, 2.4], [7, 1.2, 0.6, 0.5, -0.05, 2.2], [10, 0.3, 0.15, 0.12, -0.1, 2]] },
      { s: [[-7, 10, 0.14, 0.14, -0.2, 2], [-4, 9, 0.16, 0.14, -0.2, 2], [-1, 3, 0.16, 0.14, -0.2, 2]] },
      { key: 'glass', s: [[1, 1.0, 0.05, 0, 0.85, 2], [3, 1.1, 0.4, 0, 0.75, 2], [5, 0.5, 0.15, 0, 0.5, 2]] },
      { key: 'accent', hit: false, s: ridge([[-4, 2.8, 1.3, 1.1, 0, 2.6], [2, 2.2, 1.0, 0.9, 0, 2.4]], -6, 0, 0.35, 0.05) },
    ],
    fins: [{ pts: [[-7, 0], [-5.6, 2.2], [-4.6, 2.2], [-4.2, 0]], t: 0.14, at: [1.0, 0.8, 0], roll: -0.3, mirror: true, key: 'accent' }],
    extra: (k) => {
      k.addMirrored('dark', G.box(0.3, 0.3, 2.4), mat([4.6, -0.2, -5]));
      k.add('metal', G.cyl(0.02, 0.06, 1.6, 6), mat([0, 0, 10.4], ALONG_Z));
    },
    engines: [{ p: [0.8, 0, -7.3], r: 0.55, len: 9, mirror: true }],
    slots: { g: [[3.2, -3, 1, 0.36], [-3.2, -3, 1, 0.36]], t: [], m: [[0, -3, -1, 0.34]] },
  },
  // Clan interceptor: stubby scrap fuselage, a lopsided wing and bolted-on drives
  hyena: {
    name: 'Hyena', style: 'pirate', radius: 9, cockpit: [0, 1.05, 2.4], nav: [4.1, -0.2, -4], beacon: [0, 1.3, -4.5],
    parts: [
      { s: [[-6, 2.2, 1.2, 1.0, 0, 2.6], [-3, 2.6, 1.3, 1.1, 0, 2.6], [2, 1.8, 0.9, 0.8, -0.05, 2.4], [5, 1.0, 0.5, 0.4, -0.1, 2.2], [7, 0.3, 0.15, 0.12, -0.1, 2]] },
      { s: [[-5, 8, 0.12, 0.12, -0.2, 2], [-2, 7, 0.14, 0.12, -0.2, 2], [1, 2, 0.14, 0.12, -0.2, 2]] },
      { key: 'glass', s: [[0, 0.9, 0.05, 0, 0.9, 2], [2, 1.0, 0.35, 0, 0.7, 2], [3.6, 0.4, 0.12, 0, 0.45, 2]] },
    ],
    extra: (k) => {
      k.add('dark', G.box(2.6, 0.2, 2.2), mat([4.6, -0.15, -3.2], [0, 0.3, 0]));
      k.add('accent', G.box(1.2, 0.1, 1.8), mat([-0.6, 1.25, -2.6], [0, -0.2, 0.08]));
      k.add('metal', G.box(0.2, 1.4, 1.6), mat([-0.8, 1.5, -4.6], [0, 0, 0.25]));
      k.add('dark', G.box(1, 0.1, 1.2), mat([-2.6, 0.02, -1], [0, 0.4, 0]));
    },
    engines: [{ p: [0, 0, -6.4], r: 0.8, len: 10 }, { p: [1.6, 0, -5.8], r: 0.45, len: 6, mirror: true }],
    slots: { g: [[2.8, -2, 1, 0.34], [-2.8, -2, 1, 0.34], [0, 3, -1, 0.3]], t: [], m: [] },
  },
  // survey ship: slim white hull, twin pod drives and a big dorsal sensor dish
  heron: {
    name: 'Heron', style: 'sleek', radius: 16, cockpit: [0, 2.1, 8.6], nav: [5.4, -0.4, -10], beacon: [0, 3.5, -3],
    parts: [
      { s: [[-12, 4, 2, 1.8, 0, 2.4], [-8, 5, 2.4, 2, 0, 2.4], [0, 4.6, 2.2, 1.8, 0, 2.4], [7, 3.4, 1.6, 1.4, 0, 2.4], [11, 1.6, 0.8, 0.7, -0.1, 2.2], [13, 0.4, 0.2, 0.2, -0.1, 2]] },
      { at: [3.6, -0.4, 0], mirror: true, key: 'dark', s: [[-13, 1.6, 0.8, 0.8, 0, 2], [-10, 2, 1, 1, 0, 2], [-4, 1.4, 0.7, 0.7, 0, 2], [-2, 0.3, 0.15, 0.15, 0, 2]] },
      { s: [[-9, 9, 0.16, 0.16, -0.4, 2], [-6, 8, 0.18, 0.16, -0.4, 2], [-3, 3, 0.18, 0.16, -0.4, 2]] },
      { key: 'glass', s: [[6, 2.4, 0.05, 0, 1.4, 2], [8.5, 2.2, 0.5, 0, 1.1, 2], [10.6, 0.8, 0.2, 0, 0.6, 2]] },
      { key: 'accent', hit: false, s: ridge([[-8, 5, 2.4, 2, 0, 2.4], [0, 4.6, 2.2, 1.8, 0, 2.4], [7, 3.4, 1.6, 1.4, 0, 2.4]], -9, 5, 0.6, 0.06) },
    ],
    windows: [{ part: 0, ys: [0.4], z0: -8, z1: 4, step: 1.6, h: 0.4 }],
    extra: (k) => {
      k.add('dark', G.cyl(0.18, 0.22, 1.2, 8), mat([0, 2.4, -3]));
      k.add('metal', G.cyl(1.8, 0.25, 0.5, 20), mat([0, 3.1, -3]));
      k.add('dark', G.cyl(0.06, 0.06, 1.4, 6), mat([0, 3.6, -3]));
      k.add('metal', G.cyl(0.03, 0.03, 3.2, 6), mat([0, 1.6, 9.6], ALONG_Z));
    },
    engines: [{ p: [3.6, -0.4, -13.4], r: 0.7, len: 9, mirror: true }, { p: [0, 0, -12.4], r: 0.9, len: 9 }],
    slots: { g: [], t: [[0, 4, 1, 0.45], [0, -2, -1, 0.45]], m: [] },
  },
  // independent trader: round-bellied hull, two dorsal containers, a deck of windows and twin nacelles
  caravel: {
    name: 'Caravel', style: 'sleek', radius: 24, cockpit: [0, 3.4, 13.4], nav: [7, -0.8, -14], beacon: [0, 6.2, -11], tile: 8,
    parts: [
      { s: [[-20, 7, 3.2, 3, 0, 2.6], [-14, 8.5, 3.8, 3.4, 0, 2.6], [4, 8.5, 3.8, 3.4, 0, 2.6], [12, 6, 2.8, 2.4, -0.1, 2.4], [17, 3, 1.4, 1.2, -0.2, 2.2], [19.5, 0.6, 0.3, 0.3, -0.2, 2]] },
      { at: [5.2, -0.8, 0], mirror: true, key: 'dark', s: [[-21, 2.4, 1.2, 1.2, 0, 2.4], [-17, 2.8, 1.4, 1.4, 0, 2.4], [-8, 2, 1, 1, 0, 2.4], [-5, 0.4, 0.2, 0.2, 0, 2]] },
      { key: 'glass', s: [[10, 3, 0.05, 0, 2.6, 2], [13, 2.8, 0.6, 0, 2.2, 2], [16, 1, 0.2, 0, 1.2, 2]] },
    ],
    windows: [{ part: 0, ys: [0.3, -0.8], z0: -12, z1: 6, step: 1.6, h: 0.45 }],
    extra: (k) => {
      k.add('dark', G.rbox(4.4, 2.6, 7, 0.15), mat([0, 4.6, -11]));
      k.add('accent', G.rbox(4.4, 2.6, 7, 0.15), mat([0, 4.6, -3.5]));
      for (const z of [-14.4, -7.6, -7.2, 0.1]) k.add('metal', G.box(4.5, 2.7, 0.25), mat([0, 4.6, z]));
      k.addMirrored('dark', G.box(0.6, 0.4, 3), mat([4.4, 0.6, -10]));
    },
    engines: [{ p: [5.2, -0.8, -21.4], r: 1.0, len: 12, mirror: true }],
    slots: { g: [], t: [[0, 5, 1, 0.6], [0, -8, -1, 0.6]], m: [] },
  },
  // battlecruiser: broad armoured slab with belt armour, a deck spine and a stepped command tower aft
  citadel: {
    name: 'Citadel', style: 'armor', radius: 70, cockpit: [0, 14.6, -28.6], nav: [13.8, 0, -50], beacon: [0, 15.8, -34], tile: 10,
    parts: [
      { flat: true, seg: 16, s: [[-64, 22, 7, 6, 0, 4], [-50, 26, 8, 7, 0, 4], [10, 24, 7.6, 6.6, 0, 4], [40, 16, 6, 5, 0, 3.5], [56, 8, 3.4, 3, 0, 2.6], [66, 2, 0.8, 0.8, 0, 2]] },
      { flat: true, seg: 16, key: 'dark', s: [[-52, 14, 1.6, 0.2, 7.6, 4], [-10, 16, 1.8, 0.2, 7.4, 4], [24, 10, 1.4, 0.2, 6.6, 4]] },
      { flat: true, seg: 16, key: 'dark', s: [[-46, 12, 0.2, 1.4, -6.6, 4], [20, 10, 0.2, 1.2, -5.8, 4]] },
    ],
    fins: [{ pts: [[-64, 0], [-58, 7], [-54, 7], [-48, 0]], t: 0.8, at: [0, 9, 0], key: 'accent' }],
    extra: (k) => {
      for (const z of [-44, -28, -12, 4, 20]) k.addMirrored('dark', G.rbox(2.2, 6, 14, 0.3), mat([12.4, -0.5, z], [0, 0, -0.1]));
      k.add('hull', G.rbox(8, 6, 12, 0.4), mat([0, 10, -30]));
      k.add('hull', G.rbox(6, 3, 8, 0.3), mat([0, 14, -32]));
      k.add('glass', G.box(5.6, 0.8, 0.2), mat([0, 14.6, -27.95]));
      k.add('accent', G.box(8.1, 0.7, 12.1), mat([0, 11.4, -30]));
      k.addMirrored('metal', G.cyl(0.08, 0.2, 5, 6), mat([2.2, 17.5, -33]));
    },
    engines: [{ p: [7, 0, -64.5], r: 3, len: 24, mirror: true }, { p: [0, 0, -65], r: 2.6, len: 20 }],
    slots: {
      g: [[2.4, 50, 1, 1.1], [-2.4, 50, 1, 1.1]],
      t: [[0, 30, 1, 1.5], [0, -50, 1, 1.4], [8, 10, 1, 1.2], [-8, 10, 1, 1.2], [0, 0, -1, 1.5], [0, -36, -1, 1.3]],
      m: [[5, -16, 1, 1], [-5, -16, 1, 1], [0, 30, -1, 1]],
    },
  },
  // Clan gunship: hunched welded hull on two outrigger drive sponsons, spikes and patch plates
  vulture: {
    name: 'Vulture', style: 'pirate', radius: 26, cockpit: [0, 3.1, 10.6], nav: [9.2, -0.8, -14], beacon: [0, 4.4, -16],
    parts: [
      { s: [[-20, 8, 3.6, 3, 0, 2.8], [-12, 10, 4.2, 3.4, 0, 2.8], [2, 9, 3.8, 3, 0, 2.6], [12, 6, 2.6, 2.2, -0.2, 2.4], [18, 3, 1.4, 1.2, -0.4, 2.2], [21, 0.6, 0.3, 0.3, -0.4, 2]] },
      { at: [7.5, -0.8, 0], mirror: true, key: 'dark', s: [[-19, 3, 1.6, 1.6, 0, 3], [-14, 3.6, 1.8, 1.8, 0, 3], [0, 3, 1.5, 1.5, 0, 3], [6, 0.8, 0.4, 0.4, 0, 2]] },
      { key: 'glass', s: [[8, 2.6, 0.05, 0, 2.8, 2], [11, 2.6, 0.6, 0, 2.4, 2], [14, 1.2, 0.2, 0, 1.8, 2]] },
    ],
    extra: (k) => {
      k.add('accent', G.box(3.2, 0.16, 5), mat([1.8, 4.05, -14], [0, 0.12, 0.1]));
      k.add('dark', G.box(2.6, 0.14, 3.6), mat([-2.2, 3.9, -2], [0, -0.25, -0.12]));
      for (const z of [-10, -4, 2]) k.addMirrored('metal', G.cyl(0.02, 0.3, 2, 6), mat([4.6, 0.4, z], [0, 0, -1.2]));
      k.addMirrored('dark', G.box(2.4, 0.5, 1.2), mat([5.2, -0.6, -8]));
      k.add('metal', G.cyl(0.04, 0.2, 3, 6), mat([0, -1, 21.5], ALONG_Z));
    },
    engines: [{ p: [7.5, -0.8, -19.5], r: 1.3, len: 12, mirror: true }, { p: [0, 0, -20.4], r: 1.8, len: 14 }],
    slots: { g: [[0, 15, -1, 0.6]], t: [[0, -8, 1, 0.8], [0, 3, 1, 0.75], [0, -4, -1, 0.75]], m: [[7.5, -9, 1, 0.5], [-7.5, -9, 1, 0.5]] },
  },
  osprey: {
    name: 'Osprey', style: 'armor', radius: 14, cockpit: [0, 1.7, 5.4], nav: [5.4, -0.3, -6], beacon: [0, 2.1, -8],
    parts: [
      { s: [[-9, 4, 1.6, 1.4, 0, 2.6], [-5, 5, 1.9, 1.6, 0, 2.6], [2, 4.4, 1.7, 1.4, 0, 2.6], [7, 2.6, 1.1, 0.9, -0.1, 2.4], [11, 0.6, 0.3, 0.25, -0.15, 2]] },
      { at: [4.2, -0.3, 0], mirror: true, key: 'dark', s: [[-9, 1.6, 0.8, 0.8, 0, 2.4], [-6, 1.8, 0.9, 0.9, 0, 2.4], [3, 1.4, 0.7, 0.7, 0, 2.4], [6, 0.4, 0.2, 0.2, 0, 2]] },
      { at: [0, -0.3, 0], flat: true, hit: false, s: [[-7, 9, 0.14, 0.14, 0, 2], [-4, 9, 0.16, 0.14, 0, 2], [0, 4, 0.16, 0.14, 0, 2]] },
      { key: 'glass', s: [[3, 1.6, 0.05, 0, 1.4, 2], [5.5, 1.6, 0.5, 0, 1.1, 2], [8, 0.6, 0.15, 0, 0.6, 2]] },
    ],
    fins: [{ pts: [[-9, 0], [-7.6, 1.8], [-6.6, 1.8], [-6.2, 0]], t: 0.14, at: [1.4, 1.2, 0], roll: -0.3, mirror: true, key: 'accent' }],
    extra: (k) => {
      k.addMirrored('accent', G.box(0.9, 0.12, 2.4), mat([4.2, 0.45, -3]));
      k.addMirrored('metal', G.cyl(0.18, 0.18, 1.6, 10), mat([4.2, -0.3, 6.2], ALONG_Z));
      k.add('dark', G.box(2.2, 0.3, 3), mat([0, 1.75, -4]));
    },
    engines: [{ p: [4.2, -0.3, -9.4], r: 0.7, len: 9, mirror: true }, { p: [0, 0, -9.4], r: 0.9, len: 10 }],
    slots: { g: [[4.2, 4, 1, 0.4], [-4.2, 4, 1, 0.4]], t: [[0, -2, 1, 0.55], [0, -1, -1, 0.5]], m: [[0, -7, 1, 0.4]] },
  },
  pelican: {
    name: 'Pelican', style: 'sleek', radius: 26, cockpit: [0, 2.0, 17], nav: [3.6, 0, -20], beacon: [0, 3.2, -20],
    parts: [
      { s: [[8, 6, 2.6, 2.4, 0, 2.6], [14, 6, 2.6, 2.4, 0, 2.6], [18, 4, 1.8, 1.6, -0.1, 2.4], [21, 1.2, 0.5, 0.5, -0.2, 2]] },
      { key: 'dark', s: [[-18, 2, 1, 1, 0, 2], [9, 2, 1, 1, 0, 2]] },
      { s: [[-24, 7, 3, 2.8, 0, 2.6], [-17, 7, 3, 2.8, 0, 2.6], [-15, 4, 1.6, 1.6, 0, 2.4]] },
      { key: 'glass', s: [[15, 4.4, 0.05, 0, 2.2, 2], [17.5, 3.6, 0.5, 0, 1.8, 2], [19.5, 1.4, 0.2, 0, 1.0, 2]] },
    ],
    extra: (k) => {
      for (const z of [-10, -3, 4]) {
        k.addMirrored('hull', G.sphere(2.4, 20, 14), mat([2.6, 0, z]));
        k.addMirrored('accent', G.cyl(2.46, 2.46, 0.5, 24), mat([2.6, 0, z]));
        k.addMirrored('metal', G.cyl(0.22, 0.22, 2.6, 8), mat([1.3, 1.6, z], [0, 0, Math.PI / 2]));
      }
      for (const z of [-6.5, 0.5]) k.addMirrored('metal', G.cyl(0.3, 0.3, 2.2, 10), mat([2.6, 0, z], ALONG_Z));
      k.add('dark', G.box(3, 0.4, 4), mat([0, 3.1, -20]));
      k.addMirrored('dark', G.box(0.5, 2.2, 5), mat([3.7, 0, -20]));
    },
    engines: [{ p: [2, 0, -24.4], r: 1.1, len: 12, mirror: true }],
    slots: { t: [[0, 11, 1, 0.6], [0, -20, -1, 0.6]] },
  },
  starling: {
    name: 'Starling', style: 'sleek', radius: 12, cockpit: [0, 1.2, 1.5], nav: [4.1, -0.1, -9], beacon: [0, 1.4, -7],
    parts: [
      { s: [[-9, 3, 1.0, 0.9, 0, 2.4], [-5, 3.6, 1.2, 1.0, 0, 2.4], [3, 2.8, 1.0, 0.8, 0, 2.4], [8, 1.2, 0.5, 0.4, -0.05, 2.2], [11, 0.2, 0.1, 0.08, -0.05, 2]] },
      { flat: true, hit: false, s: [[-9, 8, 0.12, 0.12, -0.1, 2], [-6, 6, 0.14, 0.12, -0.1, 2], [-2, 2.6, 0.14, 0.12, -0.1, 2]] },
      { key: 'glass', s: [[-2, 1.4, 0.05, 0, 0.95, 2], [2, 1.6, 0.5, 0, 0.8, 2], [6, 0.8, 0.2, 0, 0.4, 2]] },
    ],
    fins: [{ pts: [[-9, 0], [-7.4, 1.8], [-6.4, 1.8], [-5.6, 0]], t: 0.12, at: [0, 0.9, 0], key: 'accent' }],
    extra: (k) => {
      k.addMirrored('accent', G.box(0.1, 0.06, 6), mat([1.45, 0.3, -1], [0, 0.04, 0]));
      k.add('metal', G.cyl(0.02, 0.08, 1.6, 6), mat([0, 0, 11.6], ALONG_Z));
    },
    engines: [{ p: [0, 0, -9.3], r: 0.7, len: 10 }, { p: [3.4, -0.1, -8.8], r: 0.35, len: 5, mirror: true }],
    slots: { t: [[0, -6, -1, 0.36]] },
  },
  tempest: {
    name: 'Tempest', style: 'armor', radius: 18, cockpit: [0, 2.1, 10.2], nav: [4.4, 0, -10], beacon: [0, 3.8, -12],
    parts: [
      { s: [[-14, 7, 2.4, 2.2, 0, 4], [-10, 8, 2.8, 2.4, 0, 4], [4, 7.4, 2.6, 2.2, 0, 4], [10, 5, 1.8, 1.6, -0.1, 3.2], [15, 2.2, 0.8, 0.7, -0.2, 2.4], [17, 0.6, 0.2, 0.2, -0.2, 2]] },
      { key: 'dark', hit: false, s: [[-11, 4.4, 0.9, 0.2, 2.4, 4], [2, 4.4, 0.9, 0.2, 2.2, 4]] },
      { key: 'glass', s: [[8, 3, 0.05, 0, 1.8, 2], [10.5, 2.8, 0.5, 0, 1.5, 2], [13, 1, 0.15, 0, 0.9, 2]] },
    ],
    extra: (k) => {
      k.addMirrored('dark', G.rbox(1.6, 1, 8, 0.1), mat([3.4, 2.5, -4]));
      for (const z of [-6.8, -4.6, -2.4, -0.2]) k.addMirrored('accent', G.box(1.2, 0.08, 1.6), mat([3.4, 3.02, z]));
      k.addMirrored('dark', G.box(0.4, 3, 12), mat([3.9, -0.4, -2]));
      k.add('metal', G.cyl(0.08, 0.1, 3, 6), mat([0, 4.8, -12]));
    },
    engines: [{ p: [2, 0, -14.4], r: 1.1, len: 12, mirror: true }],
    slots: { g: [[0, 14, -1, 0.45]], t: [[0, -10, 1, 0.7]], m: [[3.4, -6, 1, 0.5], [-3.4, -6, 1, 0.5], [3.4, -1.5, 1, 0.5], [-3.4, -1.5, 1, 0.5]] },
  },
  scorpion: {
    name: 'Scorpion', style: 'pirate', radius: 20, cockpit: [0, 2.5, 5.6], nav: [8.8, 0, -8], beacon: [0, 7.6, -14.4],
    parts: [
      { s: [[-14, 7, 2.6, 2.2, 0, 2.6], [-8, 9, 3, 2.4, 0, 2.6], [2, 8, 2.8, 2.2, 0, 2.6], [7, 5, 2, 1.6, -0.1, 2.4], [10, 1.4, 0.6, 0.5, -0.2, 2]] },
      { at: [4.4, -0.4, 0], mirror: true, key: 'dark', s: [[0, 1.6, 0.8, 0.8, 0, 2], [8, 1.4, 0.7, 0.7, 0, 2], [14, 0.8, 0.4, 0.4, 0, 2], [16, 0.2, 0.1, 0.1, 0, 2]] },
      { key: 'glass', s: [[3, 2.4, 0.05, 0, 2.4, 2], [5.5, 2.2, 0.5, 0, 1.9, 2], [8, 0.9, 0.15, 0, 1.5, 2]] },
    ],
    extra: (k) => {
      k.add('hull', G.rbox(1.6, 1.4, 10, 0.3), mat([0, 4.2, -10], [0.5, 0, 0]));
      for (let i = 0; i < 4; i++) k.add('accent', G.box(1.7, 0.1, 0.5), mat([0, 3.1 + i * 0.95, -6.6 - i * 1.8], [0.5, 0, 0]));
      k.add('metal', G.cyl(0.04, 0.35, 3, 6), mat([0, 7.2, -13], ALONG_Z));
      k.add('dark', G.box(2.4, 0.14, 3.4), mat([-1.8, 2.75, -9], [0, 0.2, 0.08]));
      for (const z of [-8, -2]) k.addMirrored('metal', G.cyl(0.02, 0.28, 1.8, 6), mat([3.7, 0.6, z], [0, 0, -1.2]));
      k.addMirrored('metal', G.cyl(0.03, 0.25, 1.4, 6), mat([4.4, -0.4, 16.6], ALONG_Z));
    },
    engines: [{ p: [2.2, 0, -14.4], r: 1.2, len: 12, mirror: true }],
    slots: { g: [[4.4, 10, 1, 0.45], [-4.4, 10, 1, 0.45]], t: [[0, -0.5, 1, 0.7], [0, -2, -1, 0.65]], m: [[0, -12, -1, 0.5]] },
  },
  brigand: {
    name: 'Brigand', style: 'pirate', radius: 20, cockpit: [0, 2.2, 11.2], nav: [3.2, 0, -12], beacon: [0, 2.9, -14],
    parts: [
      { s: [[-16, 5, 2.4, 2.2, 0, 2.6], [-10, 6, 2.8, 2.6, 0, 2.6], [6, 5.6, 2.6, 2.4, 0, 2.6], [12, 3.6, 1.8, 1.6, -0.1, 2.4], [16, 1.4, 0.6, 0.6, -0.2, 2], [17.5, 0.3, 0.1, 0.1, -0.2, 2]] },
      { key: 'glass', s: [[9, 2.6, 0.05, 0, 2.0, 2], [11.5, 2.4, 0.5, 0, 1.6, 2], [14, 1, 0.15, 0, 1.0, 2]] },
    ],
    extra: (k) => {
      for (const z of [-8, -1.6, 4.8]) {
        k.addMirrored('dark', G.rbox(2.2, 2.2, 5.6, 0.2), mat([1.6, -3.2, z]));
        k.addMirrored('accent', G.box(2.3, 2.3, 0.3), mat([1.6, -3.2, z + 1.8]));
      }
      k.add('dark', G.box(3, 0.16, 4), mat([1, 2.7, -4], [0, 0.15, -0.1]));
      k.add('accent', G.box(1.8, 0.14, 3), mat([-1.2, 2.6, 3], [0, -0.2, 0.1]));
      k.addMirrored('metal', G.cyl(0.05, 0.05, 6, 6), mat([2.6, 0.6, -8], [0, 0, 0.3]));
    },
    engines: [{ p: [1.6, 0, -16.4], r: 1.0, len: 11, mirror: true }],
    slots: { g: [[0, 15, -1, 0.4]], t: [[0, -6, 1, 0.6], [0, 2, 1, 0.6]] },
  },
  kite: {
    name: 'Kite', style: 'sleek', radius: 10, cockpit: [0, 0.9, 3.2], nav: [3.6, 0, -1.5], beacon: [0, 1.0, -6],
    parts: [
      { s: [[-7, 2.2, 0.8, 0.7, 0, 2.4], [-4, 2.6, 1.0, 0.8, 0, 2.4], [2, 2.2, 0.9, 0.7, 0, 2.4], [6, 1, 0.45, 0.35, -0.05, 2.2], [9, 0.15, 0.08, 0.06, -0.05, 2]] },
      { flat: true, hit: false, s: [[-6, 3, 0.1, 0.1, 0, 2], [-3, 7, 0.12, 0.1, 0, 2], [-1, 7.4, 0.12, 0.1, 0, 2], [0.5, 2.4, 0.12, 0.1, 0, 2]] },
      { key: 'glass', s: [[0, 1.2, 0.05, 0, 0.75, 2], [3, 1.2, 0.4, 0, 0.6, 2], [5, 0.5, 0.12, 0, 0.35, 2]] },
    ],
    fins: [{ pts: [[-7, 0], [-5.8, 1.4], [-5, 1.4], [-4.6, 0]], t: 0.1, at: [0.9, 0.7, 0], roll: -0.4, mirror: true, key: 'accent' }],
    extra: (k) => {
      k.add('metal', G.sphere(0.5, 12, 8), mat([0, -0.7, -2], [0, 0, 0], [1, 0.5, 1.6]));
      k.addMirrored('metal', G.cyl(0.02, 0.03, 2.4, 5), mat([3.6, 0.1, 0.4], ALONG_Z));
      k.addMirrored('accent', G.box(0.9, 0.04, 0.3), mat([2.6, 0.12, -1.6]));
    },
    engines: [{ p: [0, 0, -7.3], r: 0.6, len: 8 }],
    slots: { g: [[0, 5, -1, 0.32]], m: [[0, -4, 1, 0.3]] },
  },
  wasp: {
    name: 'Wasp', style: 'pirate', radius: 9, cockpit: [0, 1.0, 1.6], nav: [2.6, -0.2, -3], beacon: [0, 1.3, -5],
    parts: [
      { s: [[-6, 2, 1, 0.9, 0, 2.4], [-3, 2.6, 1.2, 1.0, 0, 2.4], [2, 2, 0.9, 0.8, 0, 2.4], [5, 0.8, 0.4, 0.35, -0.05, 2.2], [6.5, 0.1, 0.06, 0.05, -0.05, 2]] },
      { at: [1.9, -0.2, 0], mirror: true, key: 'dark', s: [[-4, 0.9, 0.4, 0.4, 0, 2], [-1, 1.0, 0.45, 0.45, 0, 2], [2, 0.7, 0.35, 0.35, 0, 2], [3.5, 0.2, 0.1, 0.1, 0, 2]] },
      { key: 'glass', s: [[0, 1.1, 0.05, 0, 0.85, 2], [2.5, 1.1, 0.4, 0, 0.7, 2], [4, 0.5, 0.12, 0, 0.45, 2]] },
    ],
    extra: (k) => {
      k.add('dark', G.box(1.4, 0.12, 1.8), mat([0.3, 1.18, -3.2], [0, 0.2, 0.06]));
      for (let i = 0; i < 3; i++) k.add('accent', G.box(2.7, 0.05, 0.4), mat([0, 0.5 + i * 0.25, -5 + i * 0.9], [-0.3, 0, 0]));
      k.addMirrored('metal', G.cyl(0.02, 0.2, 1.2, 6), mat([1.2, 0.3, -1], [0, 0, -1.1]));
    },
    engines: [{ p: [0, 0, -6.3], r: 0.85, len: 9 }],
    slots: { g: [[1.9, 0, 1, 0.32], [-1.9, 0, 1, 0.32]] },
  },
  prospector: {
    name: 'Prospector', style: 'armor', radius: 22, cockpit: [0, 2.4, 7.6], nav: [4.2, 0, -14], beacon: [0, 4.8, -8],
    parts: [
      { s: [[-16, 7, 2.8, 2.6, 0, 3.5], [-10, 8, 3.2, 2.8, 0, 3.5], [4, 8, 3.2, 2.8, 0, 3.5], [8, 6, 2.4, 2.2, 0, 3], [11, 3, 1.2, 1, 0, 2.4]] },
      { key: 'glass', s: [[6, 3.6, 0.05, 0, 2.6, 3], [8.5, 3.4, 0.5, 0, 2.2, 3], [10.5, 1.4, 0.15, 0, 1.2, 2]] },
    ],
    extra: (k) => {
      k.addMirrored('dark', G.box(1, 1, 14), mat([3.9, -1.4, 7]));
      k.addMirrored('dark', G.box(0.6, 2.2, 0.6), mat([3.9, -0.6, 4], [0, 0, 0.2]));
      k.addMirrored('metal', G.cyl(1.4, 1.4, 2.4, 16), mat([4.6, -1.4, 14.6], ALONG_Z));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        k.addMirrored('dark', G.box(0.32, 0.32, 2.6), mat([4.6 + Math.cos(a) * 1.45, -1.4 + Math.sin(a) * 1.45, 14.6], [0, 0, a]));
      }
      k.add('dark', G.rbox(5, 2, 10, 0.2), mat([0, 3.6, -6]));
      for (const z of [-9, -6, -3]) k.add('accent', G.box(5.1, 0.3, 0.6), mat([0, 4.1, z]));
      k.addMirrored('metal', G.cyl(0.3, 0.3, 9, 8), mat([3.2, 3.3, -6], ALONG_Z));
    },
    engines: [{ p: [2.4, 0, -16.4], r: 1.1, len: 11, mirror: true }],
    slots: { t: [[0, 2, 1, 0.6], [0, -8, -1, 0.6]] },
  },
  mercy: {
    name: 'Mercy', style: 'sleek', radius: 30, cockpit: [0, 2.5, 19.6], nav: [4.2, 0, -18], beacon: [0, 4.9, -8],
    parts: [
      { s: [[-26, 6, 2.6, 2.4, 0, 2.6], [-20, 8, 3.4, 3, 0, 2.6], [10, 8, 3.4, 3, 0, 2.6], [18, 6, 2.6, 2.4, -0.1, 2.4], [24, 3, 1.2, 1.1, -0.2, 2.2], [27, 0.6, 0.3, 0.3, -0.2, 2]] },
      { key: 'glass', s: [[16, 4, 0.05, 0, 2.9, 2], [20, 3.8, 0.6, 0, 2.3, 2], [23, 1.6, 0.2, 0, 1.5, 2]] },
    ],
    windows: [{ part: 0, ys: [0.4, -1.2], z0: -18, z1: 14, step: 1.2, h: 0.4 }],
    decals: [{ kind: '+', a: 0, mirror: true, u: 1.5, v: -12, size: 1.4 }, { kind: '+', a: 0, mirror: true, u: 1.5, v: 2, size: 1.4 }, { kind: '+', a: 1, s: 1, u: -6, v: 0, size: 3 }],
    extra: (k) => {
      k.add('hull', G.rbox(4, 1.6, 10, 0.4), mat([0, 3.9, -6]));
      k.addMirrored('metal', G.cyl(0.06, 0.06, 4, 6), mat([1.2, 5.6, -10]));
    },
    engines: [{ p: [1.6, 0, -26.4], r: 1.1, len: 13, mirror: true }],
    slots: { t: [[0, 6, 1, 0.6], [0, -14, -1, 0.6]] },
  },
  warlord: {
    name: 'Warlord', style: 'pirate', radius: 36, cockpit: [0, 4.0, 13], nav: [10.8, -1, -20], beacon: [0, 6, -26],
    parts: [
      { s: [[-30, 10, 4, 3.6, 0, 2.8], [-22, 13, 5, 4.4, 0, 2.8], [0, 13, 5, 4.4, 0, 2.8], [14, 10, 4, 3.6, -0.2, 2.6], [24, 6, 2.6, 2.4, -0.4, 2.4], [30, 2, 1, 1, -0.4, 2]] },
      { at: [0, -2.4, 0], key: 'dark', s: [[18, 6, 1.2, 1.4, 0, 2], [28, 4, 0.8, 1.0, 0, 2], [34, 1, 0.2, 0.3, 0, 2], [35, 0.1, 0.05, 0.05, 0, 2]] },
      { at: [8.6, -1, 0], mirror: true, key: 'dark', s: [[-28, 4, 2.2, 2.2, 0, 3], [-20, 4.4, 2.4, 2.4, 0, 3], [0, 3.6, 2, 2, 0, 3], [6, 1, 0.5, 0.5, 0, 2]] },
      { key: 'glass', s: [[10, 3.6, 0.05, 0, 4.1, 2], [14, 3.4, 0.6, 0, 3.6, 2], [18, 1.4, 0.2, 0, 3.0, 2]] },
    ],
    extra: (k) => {
      for (const z of [-18, -10, -2, 6]) k.addMirrored('metal', G.cyl(0.05, 0.5, 3, 6), mat([3.5, 6.0, z]));
      for (const z of [-20, -8]) k.addMirrored('accent', G.box(0.3, 2.4, 6), mat([6.4, 0, z]));
      k.add('dark', G.box(4, 0.2, 5), mat([-2.5, 4.9, -13], [0, 0.2, -0.1]));
      k.add('accent', G.box(3, 0.2, 4), mat([2.6, 4.85, 2], [0, -0.15, 0.1]));
      for (const z of [-24, -14, -4]) k.addMirrored('metal', G.cyl(0.04, 0.4, 2.4, 6), mat([10.6, -1, z], [0, 0, -Math.PI / 2]));
      k.addMirrored('metal', G.cyl(0.05, 0.45, 3, 6), mat([2.6, -2.4, 33], [Math.PI / 2, 0, -0.3]));
    },
    engines: [{ p: [8.6, -1, -28.4], r: 1.6, len: 14, mirror: true }, { p: [2.6, 0, -30.4], r: 1.9, len: 16, mirror: true }],
    slots: { g: [[8.6, 3, 1, 0.6], [-8.6, 3, 1, 0.6]], t: [[0, -16, 1, 0.95], [0, -4, 1, 0.95], [0, 4, 1, 0.9], [0, -10, -1, 0.9]], m: [[8.6, -16, 1, 0.6], [-8.6, -16, 1, 0.6]] },
  },
  bulwark: {
    name: 'Bulwark', style: 'armor', radius: 36, cockpit: [0, 6.3, -13.4], nav: [6.4, 0, -20], beacon: [0, 7.6, -17],
    parts: [
      { s: [[-28, 10, 4, 3.6, 0, 4], [-20, 12, 4.6, 4, 0, 4], [10, 11, 4.4, 3.8, 0, 4], [18, 8, 3.2, 3, -0.1, 3.2], [24, 4, 1.8, 1.6, -0.2, 2.4], [27, 1, 0.4, 0.4, -0.2, 2]] },
    ],
    extra: (k) => {
      k.add('dark', G.rbox(3.4, 3, 30, 0.3), mat([0, -4.6, 4]));
      k.add('metal', G.cyl(0.9, 0.9, 14, 16), mat([0, -4.6, 24], ALONG_Z));
      for (const z of [19, 22, 25, 28]) k.add('accent', G.cyl(1.05, 1.05, 0.5, 16), mat([0, -4.6, z], ALONG_Z));
      k.add('dark', G.cyl(1.4, 1.2, 2, 16), mat([0, -4.6, 31.4], ALONG_Z));
      k.add('hull', G.rbox(5, 3, 7, 0.4), mat([0, 5.6, -16]));
      k.add('glass', G.box(4.6, 0.6, 0.2), mat([0, 6.4, -12.45]));
      k.add('metal', G.cyl(0.08, 0.1, 3, 6), mat([1.4, 8.4, -17]));
      k.addMirrored('dark', G.box(0.6, 4, 22), mat([6.1, -0.4, -2]));
      for (const z of [-10, -2, 6]) k.addMirrored('accent', G.box(0.64, 0.5, 2), mat([6.12, 1.2, z]));
    },
    engines: [{ p: [2.8, 0, -28.4], r: 1.8, len: 15, mirror: true }],
    slots: { g: [[0, 20, 1, 0.9]], t: [[0, 6, 1, 0.9], [0, -4, 1, 0.9], [3.6, -22, 1, 0.8], [-3.6, -22, 1, 0.8]], m: [[0, -26, 1, 0.6]] },
  },
  rampart: {
    name: 'Rampart', style: 'armor', radius: 40, cockpit: [7, 10.2, -1.6], nav: [9, 5.2, -28], beacon: [7, 14.2, -8],
    parts: [
      { s: [[-32, 12, 4.4, 4, 0, 4], [-24, 14, 5, 4.6, 0, 4], [20, 14, 5, 4.6, 0, 4], [28, 10, 3.6, 3.4, -0.2, 3.2], [33, 4, 1.6, 1.4, -0.4, 2.4], [35, 1, 0.4, 0.4, -0.4, 2]] },
    ],
    extra: (k) => {
      k.add('dark', G.box(18, 0.6, 60), mat([0, 5.2, 0]));
      for (let z = -26; z <= 26; z += 6) k.add('accent', G.box(0.4, 0.06, 3), mat([-2, 5.53, z]));
      k.addMirrored('accent', G.box(0.2, 0.08, 58), mat([8.8, 5.52, 0]));
      k.add('accent', G.box(12, 0.06, 0.4), mat([-2, 5.53, 28]));
      k.add('hull', G.rbox(3, 6, 10, 0.3), mat([7, 8.5, -6]));
      k.add('glass', G.box(3.1, 0.8, 0.2), mat([7, 10.2, -0.95]));
      k.add('metal', G.cyl(0.08, 0.12, 3, 6), mat([7, 12.8, -8]));
      k.add('metal', G.box(2.4, 0.1, 0.4), mat([7, 13.4, -8]));
      k.addMirrored('dark', G.box(0.2, 2.4, 10), mat([7.02, 0.6, 4]));
      k.addMirrored('dark', G.box(0.2, 2.4, 10), mat([7.02, 0.6, -10]));
    },
    engines: [{ p: [3.6, 0, -32.4], r: 1.9, len: 16, mirror: true }],
    slots: { t: [[-6, 18, 1, 0.9], [-6, -18, 1, 0.9], [4, 22, 1, 0.9], [0, 10, -1, 0.9]], m: [[6, -20, -1, 0.6], [-6, -20, -1, 0.6]] },
  },
  grapple: {
    name: 'Grapple', style: 'armor', radius: 16, cockpit: [0, 2.3, 6.0], nav: [3.6, 0, -9], beacon: [0, 4.8, -5],
    parts: [
      { s: [[-11, 6, 2.6, 2.4, 0, 4], [-6, 7, 3, 2.8, 0, 4], [4, 7, 3, 2.8, 0, 4], [7, 5, 2.2, 2, 0, 3.4], [9, 2.4, 1, 0.9, 0, 2.4]] },
      { key: 'glass', s: [[4.5, 3.4, 0.05, 0, 2.6, 3], [6.5, 3.2, 0.45, 0, 2.2, 3], [8.5, 1.4, 0.15, 0, 1.1, 2]] },
    ],
    extra: (k) => {
      k.addMirrored('dark', G.box(0.9, 0.9, 6), mat([2.2, -1.6, 9]));
      k.addMirrored('metal', G.box(0.5, 2.4, 0.6), mat([2.2, -1.6, 12.2]));
      k.addMirrored('metal', G.box(0.4, 0.4, 2.4), mat([1.5, -0.6, 13.2], [0, 0.6, 0]));
      k.addMirrored('metal', G.box(0.4, 0.4, 2.4), mat([1.5, -2.6, 13.2], [0, 0.6, 0]));
      k.add('metal', G.cyl(1, 1, 4, 14), mat([0, 3.6, -5], [0, 0, Math.PI / 2]));
      for (const x of [-1.4, 1.4]) k.add('accent', G.cyl(1.08, 1.08, 0.3, 14), mat([x, 3.6, -5], [0, 0, Math.PI / 2]));
      k.add('metal', G.torus(0.6, 0.12, 6, 16), mat([0, -2.2, -10], [Math.PI / 2, 0, 0]));
      k.addMirrored('metal', G.cyl(0.25, 0.2, 0.4, 8), mat([1.6, 2.2, 7.2], ALONG_Z));
    },
    engines: [{ p: [1.8, 0, -11.4], r: 0.9, len: 9, mirror: true }],
    slots: { t: [[0, 0, 1, 0.55], [0, -6, -1, 0.55]] },
  },
  comet: {
    name: 'Comet', style: 'sleek', radius: 12, cockpit: [0, 0.8, 2.6], nav: [3.4, -0.3, -5.5], beacon: [0, 0.9, -6],
    parts: [
      { s: [[-8, 1.6, 0.7, 0.6, 0, 2.4], [-4, 2, 0.9, 0.7, 0, 2.4], [3, 1.6, 0.7, 0.6, 0, 2.4], [7, 0.7, 0.3, 0.25, -0.05, 2.2], [11, 0.1, 0.05, 0.04, -0.05, 2]] },
      { at: [3.4, -0.3, 0], mirror: true, key: 'dark', s: [[-9, 1.2, 0.6, 0.6, 0, 2], [-6, 1.4, 0.7, 0.7, 0, 2], [1, 1.1, 0.55, 0.55, 0, 2], [3, 0.3, 0.15, 0.15, 0, 2]] },
      { flat: true, hit: false, s: [[-7, 7.4, 0.08, 0.08, 0, 2], [-4, 7.4, 0.08, 0.08, 0, 2], [-2, 1.6, 0.08, 0.08, 0, 2]] },
      { key: 'glass', s: [[0, 0.9, 0.05, 0, 0.6, 2], [2.5, 0.9, 0.35, 0, 0.5, 2], [5, 0.4, 0.1, 0, 0.3, 2]] },
    ],
    fins: [{ pts: [[-8, 0], [-6.6, 1.6], [-5.8, 1.6], [-5.4, 0]], t: 0.08, at: [0, 0.6, 0], key: 'accent' }],
    extra: (k) => {
      for (const z of [-4, -1]) k.addMirrored('accent', G.cyl(0.62, 0.62, 0.4, 16), mat([3.4, -0.3, z], ALONG_Z));
      k.add('metal', G.cyl(0.02, 0.04, 2, 5), mat([0, -0.05, 11.5], ALONG_Z));
      k.addMirrored('accent', G.box(0.6, 0.04, 2), mat([1.6, 0.1, -5]));
    },
    engines: [{ p: [3.4, -0.3, -9.3], r: 0.55, len: 10, mirror: true }, { p: [0, 0, -8.3], r: 0.5, len: 8 }],
    slots: { g: [[0, 4, -1, 0.28]] },
  },
  ranger: {
    name: 'Ranger', style: 'sleek', radius: 16, cockpit: [0, 1.6, 7.2], nav: [5, 0, -5.5], beacon: [0, 2.2, -9],
    parts: [
      { s: [[-12, 4, 1.8, 1.6, 0, 2.6], [-8, 5, 2.2, 1.9, 0, 2.6], [4, 4.6, 2, 1.8, 0, 2.6], [9, 2.6, 1.2, 1.1, -0.1, 2.4], [13, 0.6, 0.3, 0.3, -0.1, 2]] },
      { at: [0, -1.4, 0], key: 'dark', s: [[-10, 1.2, 0.5, 1.4, 0, 2], [-4, 1.4, 0.6, 1.6, 0, 2], [4, 1, 0.4, 1.0, 0, 2], [7, 0.2, 0.1, 0.2, 0, 2]] },
      { flat: true, hit: false, s: [[-10, 3.4, 0.12, 0.1, 0, 2], [-7, 10, 0.14, 0.12, 0, 2], [-4, 10, 0.14, 0.12, 0, 2], [0, 4, 0.12, 0.1, 0, 2]] },
      { key: 'glass', s: [[4, 2.4, 0.05, 0, 1.95, 2], [7, 2.2, 0.4, 0, 1.5, 2], [10, 0.9, 0.12, 0, 1.0, 2]] },
    ],
    fins: [{ pts: [[-12, 0], [-10.4, 2], [-9.4, 2], [-8.6, 0]], t: 0.12, at: [1.2, 1.4, 0], roll: -0.3, mirror: true, key: 'accent' }],
    extra: (k) => {
      k.addMirrored('accent', G.box(0.1, 0.4, 6), mat([2.42, 0.3, -2]));
      k.add('metal', G.cyl(0.03, 0.05, 2.4, 6), mat([0.6, 2.9, -5]));
      k.add('metal', G.sphere(0.5, 12, 8), mat([0, 2.0, 1], [0, 0, 0], [1, 0.5, 1.4]));
    },
    engines: [{ p: [1.0, 0, -12.4], r: 0.75, len: 10, mirror: true }],
    slots: { g: [[0, 11, -1, 0.35]], t: [[0, -3, 1, 0.55], [0, 0, -1, 0.5]], m: [[3.6, -6, 1, 0.35], [-3.6, -6, 1, 0.35]] },
  },
  mauler: {
    name: 'Mauler', style: 'pirate', radius: 14, cockpit: [0, 1.5, 3.6], nav: [4.5, 0, -5], beacon: [0, 2.0, -8],
    parts: [
      { s: [[-10, 3.4, 1.6, 1.4, 0, 2.6], [-6, 4.2, 2, 1.7, 0, 2.6], [3, 3.8, 1.8, 1.6, 0, 2.6], [7, 1.8, 0.9, 0.8, -0.1, 2.4], [9.5, 0.3, 0.15, 0.15, -0.1, 2]] },
      { at: [2.6, -1.8, 0], mirror: true, key: 'dark', s: [[-7, 1.2, 0.6, 0.6, 0, 2], [-4, 1.4, 0.7, 0.7, 0, 2], [5, 1.3, 0.65, 0.65, 0, 2], [7.5, 0.3, 0.15, 0.15, 0, 2]] },
      { flat: true, hit: false, s: [[-8, 3.6, 0.12, 0.12, 0, 2], [-5, 9, 0.14, 0.12, 0, 2], [-2, 9, 0.14, 0.12, 0, 2], [1, 3.6, 0.12, 0.12, 0, 2]] },
      { key: 'glass', s: [[1, 1.8, 0.05, 0, 1.75, 2], [4, 1.7, 0.4, 0, 1.3, 2], [6.5, 0.7, 0.12, 0, 0.85, 2]] },
    ],
    extra: (k) => {
      k.addMirrored('accent', G.cyl(0.02, 0.55, 1.4, 10), mat([2.6, -1.8, 8.0], ALONG_Z));
      k.add('dark', G.box(1.6, 0.12, 2), mat([-0.4, 1.95, -4], [0, 0.2, 0.06]));
      for (let i = 0; i < 3; i++) k.addMirrored('accent', G.box(0.8, 0.05, 0.3), mat([3.4, 0.16, -6 + i * 0.9]));
      for (const z of [-7, -4.5]) k.add('metal', G.cyl(0.04, 0.3, 1.4, 6), mat([0, 2.1, z]));
    },
    engines: [{ p: [0, 0, -10.3], r: 1.0, len: 10 }, { p: [2.6, -1.8, -7.3], r: 0.5, len: 6, mirror: true }],
    slots: { g: [[0, 7, -1, 0.3]], t: [[0, -3, 1, 0.5]], m: [[2.6, 0, -1, 0.45], [-2.6, 0, -1, 0.45]] },
  },
  junker: {
    name: 'Junker', style: 'pirate', radius: 22, cockpit: [0, 1.7, 14.6], nav: [3, 0, -12], beacon: [0, 2.6, -8],
    parts: [
      { s: [[-16, 4, 2, 2, 0, 2], [-10, 4.4, 2.2, 2.2, 0, 2], [12, 4, 2, 2, 0, 2], [16, 2.6, 1.3, 1.3, 0, 2]] },
      { key: 'glass', s: [[12.5, 2.6, 0.05, 0, 1.85, 2], [14.5, 2.4, 0.5, 0, 1.4, 2], [16.5, 1, 0.15, 0, 0.8, 2]] },
    ],
    extra: (k) => {
      k.add('hull', G.rbox(6, 4, 6, 0.2), mat([0, 0, -6], [0, 0, 0.05]));
      k.add('dark', G.rbox(5, 5, 5, 0.3), mat([0.6, 0.4, 1.5], [0, 0.1, 0]));
      k.add('accent', G.rbox(4.4, 3.6, 6, 0.2), mat([-0.4, -0.2, 8]));
      k.add('metal', G.cyl(1.6, 1.6, 7, 12), mat([3.4, -1, 0], ALONG_Z));
      k.addMirrored('metal', G.box(0.3, 0.3, 28), mat([1.6, 2.1, 0]));
      k.add('dark', G.box(2, 0.12, 2.4), mat([-1.2, 2.25, 4.6], [0, 0.3, 0.08]));
      k.add('metal', G.cyl(0.06, 0.08, 3, 6), mat([-1.4, 3.4, -10]));
    },
    engines: [{ p: [0, 0, -16.4], r: 1.2, len: 11 }, { p: [3.4, -1, -3.9], r: 0.8, len: 7 }],
    slots: { g: [[0, 8, -1, 0.4]], t: [[0, -6, 1, 0.55], [0, 1.5, 1, 0.55]] },
  },
  gladius: {
    name: 'Gladius', style: 'sleek', radius: 13, cockpit: [0, 1.3, 3.2], nav: [4.7, 0, -4], beacon: [0, 1.4, -5],
    parts: [
      { s: [[-6, 2.2, 1.0, 0.9, 0, 2.4], [-3, 2.6, 1.2, 1.0, 0, 2.4], [4, 2.2, 1.0, 0.9, -0.05, 2.4], [7, 1.0, 0.45, 0.4, -0.1, 2.2], [9, 0.2, 0.08, 0.08, -0.1, 2]] },
      { at: [3.2, 0, 0], mirror: true, s: [[-9, 1.2, 0.6, 0.6, 0, 2], [-7, 1.4, 0.7, 0.7, 0, 2], [2, 1.2, 0.6, 0.6, 0, 2], [4.5, 0.3, 0.15, 0.15, 0, 2]] },
      { flat: true, hit: false, s: [[-6, 9.4, 0.1, 0.1, 0, 2], [-3, 9.4, 0.12, 0.1, 0, 2], [0, 6.6, 0.1, 0.1, 0, 2]] },
      { key: 'glass', s: [[1, 1.4, 0.05, 0, 1.0, 2], [3.5, 1.3, 0.35, 0, 0.85, 2], [6, 0.5, 0.1, 0, 0.5, 2]] },
    ],
    fins: [{ pts: [[-9, 0], [-7.6, 1.8], [-6.8, 1.8], [-6.4, 0]], t: 0.1, at: [3.2, 0.5, 0], roll: -0.1, mirror: true, key: 'accent' }],
    extra: (k) => {
      k.addMirrored('dark', G.box(0.6, 0.5, 1.6), mat([1.2, -0.6, 3]));
      k.addMirrored('metal', G.cyl(0.03, 0.05, 1.6, 6), mat([3.2, 0, 5.2], ALONG_Z));
      k.add('accent', G.box(9.6, 0.05, 0.3), mat([0, 0.12, -1.2]));
    },
    engines: [{ p: [3.2, 0, -9.3], r: 0.6, len: 9, mirror: true }, { p: [0, 0, -6.3], r: 0.75, len: 10 }],
    slots: { g: [[3.2, 1.5, -1, 0.3], [-3.2, 1.5, -1, 0.3]], t: [[0, -3, 1, 0.4]], m: [[0, -2, -1, 0.35]] },
  },
  halberd: {
    name: 'Halberd', style: 'armor', radius: 26, cockpit: [0, 4.5, 4.6], nav: [4.4, 0.6, -6], beacon: [0, 7.6, 1],
    parts: [
      { s: [[-22, 6, 2.4, 2.2, 0, 3], [-16, 7, 2.8, 2.6, 0, 3], [10, 6.6, 2.6, 2.4, 0, 3], [17, 4, 1.6, 1.5, -0.1, 2.6], [22, 1.2, 0.5, 0.5, -0.2, 2.2]] },
      { at: [0, -2.4, 0], key: 'dark', s: [[-18, 2, 0.6, 1.2, 0, 2], [-8, 2.4, 0.8, 1.4, 0, 2], [8, 2, 0.6, 1.0, 0, 2], [14, 0.4, 0.2, 0.3, 0, 2]] },
    ],
    extra: (k) => {
      k.add('hull', G.rbox(3, 2.8, 6, 0.3), mat([0, 3.8, 2]));
      k.add('glass', G.box(3.1, 0.6, 0.2), mat([0, 4.5, 5.02]));
      k.add('metal', G.cyl(0.06, 0.08, 2.4, 6), mat([0, 6.4, 1]));
      k.add('metal', G.box(2, 0.08, 0.3), mat([0, 7.4, 1]));
      k.addMirrored('hull', G.rbox(1.6, 1.4, 8, 0.2), mat([3.6, 0.6, -6]));
      k.addMirrored('accent', G.box(1.64, 0.2, 7), mat([3.6, 0.9, -6]));
      for (const z of [-19, -12, 6, 13]) k.addMirrored('dark', G.box(0.12, 1.2, 1.6), mat([3.3, 0, z]));
    },
    engines: [{ p: [2.3, 0, -22.4], r: 1.3, len: 13, mirror: true }, { p: [0, 1.3, -22.2], r: 0.75, len: 9 }],
    slots: { g: [[0, 18, -1, 0.6]], t: [[0, 10, 1, 0.8], [0, -8, 1, 0.8], [3.6, -6, 1, 0.45], [-3.6, -6, 1, 0.45], [0, -14, -1, 0.6]], m: [[1.6, 14, 1, 0.45], [-1.6, 14, 1, 0.45]] },
  },
  nomad: {
    name: 'Nomad', style: 'armor', radius: 22, cockpit: [0, 1.9, 18.6], nav: [7.9, 0, 4], beacon: [0, 2.2, -15],
    parts: [
      { s: [[-18, 3, 1.4, 1.4, 0, 2.4], [-12, 3.4, 1.6, 1.6, 0, 2.4], [10, 3.4, 1.6, 1.6, 0, 2.4], [14, 4.6, 2.2, 2.0, 0, 3], [18, 3.6, 1.8, 1.6, 0, 2.6], [21, 1.2, 0.6, 0.5, 0, 2.2]] },
      { key: 'glass', s: [[17, 3, 0.05, 0, 1.9, 2.4], [19, 2.6, 0.4, 0, 1.4, 2.4], [20.8, 1, 0.12, 0, 0.6, 2]] },
    ],
    extra: (k) => {
      k.add('hull', G.torus(7, 0.9, 10, 48), mat([0, 0, 4]));
      for (const z of [3.2, 4.8]) k.add('accent', G.torus(7.85, 0.14, 6, 48), mat([0, 0, z]));
      k.add('metal', G.box(12.4, 0.4, 0.6), mat([0, 0, 4]));
      k.add('metal', G.box(12.4, 0.4, 0.6), mat([0, 0, 4], [0, 0, Math.PI / 2]));
      k.add('dark', G.cyl(2.2, 2.2, 1.6, 16), mat([0, 0, 4], ALONG_Z));
      let i = 0;
      for (const z of [-11, -7, -3]) for (const [x, y] of [[2.8, 0], [-2.8, 0], [0, 2.8], [0, -2.8]]) k.add(i++ % 2 ? 'dark' : 'hull', G.rbox(2.2, 2.2, 3.6, 0.1), mat([x, y, z]));
      k.add('metal', G.cyl(0.05, 0.07, 2.6, 6), mat([0.8, 3.2, 12]));
    },
    engines: [{ p: [1.4, 0, -18.4], r: 0.9, len: 10, mirror: true }],
    slots: { t: [[0, 12, 1, 0.5], [0, -15, -1, 0.5]] },
  },
  skiff: {
    name: 'Skiff', style: 'std', radius: 8, cockpit: [0, 1.2, 2.2], nav: [2.4, -0.2, -2], beacon: [0, 1.3, -3],
    parts: [
      { s: [[-4, 2.2, 1.0, 0.9, 0, 3], [-2, 2.6, 1.2, 1.0, 0, 3], [2, 2.4, 1.1, 0.9, 0, 3], [4, 1.4, 0.7, 0.6, -0.05, 2.6], [5, 0.6, 0.3, 0.3, -0.1, 2.2]] },
      { at: [1.9, -0.2, 0], mirror: true, key: 'dark', s: [[-4.5, 0.8, 0.4, 0.4, 0, 2], [-3.5, 1.0, 0.5, 0.5, 0, 2], [1, 0.9, 0.45, 0.45, 0, 2], [2, 0.3, 0.15, 0.15, 0, 2]] },
    ],
    extra: (k) => {
      k.add('glass', G.sphere(0.9, 16, 10), mat([0, 0.95, 2.0], [0, 0, 0], [1, 0.7, 1.3]));
      k.addMirrored('metal', G.box(0.8, 0.2, 1.2), mat([1.3, -0.2, -2]));
      k.add('accent', G.box(2.64, 0.3, 0.3), mat([0, 0.3, -1]));
      k.add('metal', G.cyl(0.02, 0.03, 1, 5), mat([-0.5, 1.6, -2.4]));
    },
    engines: [{ p: [1.9, -0.2, -4.8], r: 0.4, len: 5, mirror: true }],
    slots: { g: [[0, 3, -1, 0.25]] },
  },
  gorger: {
    name: 'Gorger', style: 'pirate', radius: 16, cockpit: [0, 2.4, 2.6], nav: [3.1, 0, -6], beacon: [0, 2.8, -9],
    parts: [
      { s: [[-11, 4.6, 2.0, 1.8, 0, 3], [-6, 5.4, 2.4, 2.1, 0, 3], [4, 5.0, 2.2, 2.0, 0, 3], [7, 3.6, 1.6, 1.5, 0, 2.6]] },
      { key: 'glass', s: [[0, 2.4, 0.05, 0, 2.3, 2.4], [2.5, 2.2, 0.4, 0, 1.8, 2.4], [4.5, 1.0, 0.1, 0, 1.3, 2]] },
    ],
    extra: (k) => {
      k.add('metal', G.cyl(0.05, 1.8, 6, 12), mat([0, 0, 10], ALONG_Z));
      for (let i = 0; i < 6; i++) { const z = 7.6 + i * 0.9; k.add('dark', G.torus((1.8 * (13 - z)) / 6, 0.12, 6, 20), mat([0, 0, z])); }
      k.add('accent', G.cyl(2.0, 2.0, 0.6, 14), mat([0, 0, 7.2], ALONG_Z));
      k.addMirrored('dark', G.rbox(0.6, 3, 10, 0.1), mat([2.8, 0, -2], [0, 0.05, 0]));
      for (const z of [-8, -4, 0]) k.add('metal', G.cyl(0.02, 0.3, 1.2, 5), mat([0, 2.7, z]));
    },
    engines: [{ p: [1.4, 0, -11.4], r: 0.9, len: 9, mirror: true }],
    slots: { g: [[1.6, 5, -1, 0.35], [-1.6, 5, -1, 0.35]], t: [[0, -5, 1, 0.5]] },
  },
  banshee: {
    name: 'Banshee', style: 'pirate', radius: 12, cockpit: [0, 0.9, 2.4], nav: [3.4, 0, -4], beacon: [0, 0.9, -5],
    parts: [
      { s: [[-7, 6.4, 0.5, 0.4, 0, 1.4], [-4, 7, 0.8, 0.5, 0, 1.4], [2, 4, 0.7, 0.45, 0, 1.4], [6, 1.6, 0.35, 0.25, 0, 1.4], [9, 0.2, 0.05, 0.05, 0, 1.4]] },
      { key: 'glass', s: [[0.5, 1.2, 0.05, 0, 0.72, 2], [2.5, 1.0, 0.3, 0, 0.6, 2], [4.5, 0.4, 0.08, 0, 0.4, 2]] },
    ],
    fins: [{ pts: [[-7, 0], [-5.8, 1.4], [-5.2, 1.4], [-4.6, 0]], t: 0.08, at: [2.2, 0.3, 0], roll: -0.6, mirror: true, key: 'dark' }],
    extra: (k) => {
      k.addMirrored('dark', G.box(1.4, 0.2, 0.8), mat([1.2, 0.55, -1]));
      k.addMirrored('metal', G.cyl(0.02, 0.03, 1.4, 5), mat([1.0, 0, 7], ALONG_Z));
    },
    engines: [{ p: [1.3, 0, -7.2], r: 0.42, len: 6, mirror: true }],
    slots: { g: [[1.6, 2, -1, 0.25], [-1.6, 2, -1, 0.25]], m: [[0, -3, -1, 0.3]] },
  },
  halo: {
    name: 'Halo', style: 'sleek', radius: 11, cockpit: [0, 1.6, 4.2], nav: [10.3, 0, 0], beacon: [0, 1.6, -5], hs: [[9.0, 0, 0.0, 1.6], [6.36, 0, 6.36, 1.6], [0.0, 0, 9.0, 1.6], [-6.36, 0, 6.36, 1.6], [-9.0, 0, 0.0, 1.6], [-6.36, 0, -6.36, 1.6], [-0.0, 0, -9.0, 1.6], [6.36, 0, -6.36, 1.6]],
    parts: [
      { s: [[-7, 2.6, 1.3, 1.2, 0, 2.4], [-4, 3, 1.5, 1.4, 0, 2.4], [4, 2.8, 1.4, 1.3, 0, 2.4], [7, 1, 0.5, 0.5, -0.1, 2.2]] },
      { key: 'glass', s: [[2, 1.4, 0.05, 0, 1.4, 2], [4, 1.2, 0.4, 0, 1.2, 2], [6, 0.4, 0.1, 0, 0.8, 2]] },
    ],
    extra: (k) => {
      k.add('hull', G.torus(9, 1.3, 14, 72), mat([0, 0, 0], [Math.PI / 2, 0, 0]));
      k.add('accent', G.torus(9, 0.2, 6, 72), mat([0, 1.18, 0], [Math.PI / 2, 0, 0]));
      k.add('dark', G.box(15.6, 0.5, 0.8), mat([0, 0, 0]));
      k.add('dark', G.box(0.8, 0.5, 15.6), mat([0, -0.4, 0]));
      k.addMirrored('dark', G.rbox(1.8, 1.8, 3, 0.2), mat([9, 0, -1]));
    },
    engines: [{ p: [0, 0, -7.3], r: 0.9, len: 9 }, { p: [9, 0, -2.6], r: 0.7, len: 7, mirror: true }],
    slots: { g: [[0, 5, -1, 0.35]], t: [[9, 3, 1, 0.5], [-9, 3, 1, 0.5], [0, -9, 1, 0.5]], m: [[0, 9, 1, 0.4]] },
  },
  gemini: {
    name: 'Gemini', style: 'armor', radius: 22, cockpit: [0, 2.4, 8.6], nav: [8.2, 0, -4], beacon: [0, 2.8, 4], hs: [[0, 0.4, 2, 4], [0, 0.4, -6, 4]],
    parts: [
      { at: [6, 0, 0], mirror: true, s: [[-18, 3.6, 1.8, 1.8, 0, 2.6], [-12, 4.2, 2.2, 2, 0, 2.6], [10, 4, 2, 1.9, 0, 2.6], [15, 2.6, 1.3, 1.2, -0.1, 2.4], [19, 0.6, 0.3, 0.3, -0.2, 2.2]] },
    ],
    extra: (k) => {
      k.add('hull', G.rbox(8.4, 1.2, 14, 0.2), mat([0, 0.4, 2]));
      k.add('dark', G.rbox(3, 1.6, 5, 0.3), mat([0, 1.8, 6]));
      k.add('glass', G.box(3.04, 0.5, 0.2), mat([0, 2.2, 8.52]));
      k.add('dark', G.box(9, 0.6, 1.2), mat([0, 0, -12]));
      k.add('accent', G.box(8.44, 0.1, 10), mat([0, 1.0, 2]));
    },
    engines: [{ p: [6, 0, -18.4], r: 1.2, len: 12, mirror: true }],
    slots: { g: [[6, 12, -1, 0.5], [-6, 12, -1, 0.5]], t: [[6, 10, 1, 0.7], [-6, 10, 1, 0.7], [6, -8, 1, 0.7], [-6, -8, 1, 0.7], [0, -2, 1, 0.6]], m: [[0, -2, -1, 0.5]] },
  },
  triad: {
    name: 'Triad', style: 'std', radius: 16, cockpit: [0, 4.9, 7.6], nav: [4.4, -1.7, -4], beacon: [0, 5, -10],
    parts: [
      { at: [0, 3.4, 0], s: [[-14, 2.6, 1.3, 1.3, 0, 2.4], [-10, 3, 1.5, 1.5, 0, 2.4], [8, 2.6, 1.3, 1.3, 0, 2.4], [12, 1.2, 0.6, 0.6, 0, 2.2], [14, 0.3, 0.15, 0.15, 0, 2]] },
      { at: [2.95, -1.7, 0], mirror: true, s: [[-14, 2.6, 1.3, 1.3, 0, 2.4], [-10, 3, 1.5, 1.5, 0, 2.4], [8, 2.6, 1.3, 1.3, 0, 2.4], [12, 1.2, 0.6, 0.6, 0, 2.2], [14, 0.3, 0.15, 0.15, 0, 2]] },
      { key: 'dark', s: [[-10, 2, 1, 1, 0, 2.4], [10, 2, 1, 1, 0, 2.4], [13, 0.6, 0.3, 0.3, 0, 2]] },
      { at: [0, 3.4, 0], key: 'glass', s: [[6, 1.2, 0.05, 0, 1.3, 2], [8, 1.0, 0.3, 0, 1.1, 2], [10, 0.4, 0.08, 0, 0.8, 2]] },
    ],
    extra: (k) => {
      k.add('dark', G.box(0.3, 3.4, 16), mat([0, 1.7, -1]));
      k.addMirrored('dark', G.box(0.3, 3.4, 16), mat([1.47, -0.85, -1], [0, 0, -2.094]));
    },
    engines: [{ p: [0, 3.4, -14.3], r: 0.9, len: 10 }, { p: [2.95, -1.7, -14.3], r: 0.9, len: 10, mirror: true }],
    slots: { g: [[2.95, 6, -1, 0.4], [-2.95, 6, -1, 0.4]], t: [[0, 2, 1, 0.55], [2.95, -8, 1, 0.45], [-2.95, -8, 1, 0.45]], m: [[0, -6, 1, 0.5], [2.95, -4, -1, 0.45], [-2.95, -4, -1, 0.45]] },
  },
  pearl: {
    name: 'Pearl', style: 'std', radius: 18, cockpit: [0, 0.6, 9.4], nav: [9.1, 0, 0], beacon: [0, 9.8, 0],
    parts: [
      { seg: 40, s: [[-9, 0.6, 0.3, 0.3, 0, 2], [-8, 8.2, 4.1, 4.1, 0, 2], [-5, 15, 7.5, 7.5, 0, 2], [0, 18, 9, 9, 0, 2], [5, 15, 7.5, 7.5, 0, 2], [8, 8.2, 4.1, 4.1, 0, 2], [9, 0.6, 0.3, 0.3, 0, 2]] },
      { key: 'dark', s: [[-17, 3, 1.5, 1.5, 0, 2.4], [-14, 2.4, 1.2, 1.2, 0, 2.4], [-7, 2.2, 1.1, 1.1, 0, 2.4]] },
    ],
    extra: (k) => {
      k.add('accent', G.torus(9.02, 0.35, 8, 72), mat([0, 0, 0], [Math.PI / 2, 0, 0]));
      for (const y of [2.2, -2.2, 4.4]) k.add('window', G.torus(Math.sqrt(81 - y * y) + 0.02, 0.12, 4, 72), mat([0, y, 0], [Math.PI / 2, 0, 0]));
      k.add('glass', G.sphere(2.4, 24, 14), mat([0, 0.4, 8.4], [0, 0, 0], [1, 0.7, 0.6]));
      k.add('metal', G.cyl(0.08, 0.12, 2, 6), mat([0, 9.6, -1]));
      k.add('metal', G.cyl(1.2, 1.4, 0.6, 16), mat([0, -9.1, 0]));
    },
    engines: [{ p: [1.5, 0, -17.3], r: 0.9, len: 10, mirror: true }],
    slots: { t: [[0, 2, 1, 0.5], [0, 2, -1, 0.5]] },
  },
  gantry: {
    name: 'Gantry', style: 'pirate', radius: 16, cockpit: [0, 1.3, 12], nav: [2.7, 0, 0], beacon: [0, 2.8, -10], hs: [-10, -5, 0, 5].map((z) => [0, 0, z, 3.4]),
    parts: [
      { s: [[9, 3, 1.4, 1.4, 0, 2.4], [12, 2.6, 1.2, 1.2, 0, 2.4], [14.5, 1, 0.4, 0.4, 0, 2]] },
      { key: 'glass', s: [[10.5, 1.6, 0.05, 0, 1.3, 2], [12.5, 1.2, 0.3, 0, 1.1, 2], [14, 0.4, 0.08, 0, 0.6, 2]] },
    ],
    extra: (k) => {
      for (const [x, y] of [[2.4, 2.4], [-2.4, 2.4], [2.4, -2.4], [-2.4, -2.4]]) k.add(y > 0 ? 'hull' : 'dark', G.rbox(0.5, 0.5, 22, 0.08), mat([x, y, -1]));
      for (const z of [-10, -6, -2, 2, 6]) {
        for (const y of [2.4, -2.4]) k.add('dark', G.box(5.3, 0.4, 0.6), mat([0, y, z]));
        for (const x of [2.4, -2.4]) k.add('dark', G.box(0.4, 5.3, 0.6), mat([x, 0, z]));
      }
      let i = 0;
      for (const z of [-8, -4, 0, 4]) { k.addMirrored('metal', G.box(0.18, 6.2, 0.18), mat([2.45, 0, z], [i++ % 2 ? 0.69 : -0.69, 0, 0])); }
      k.add('dark', G.sphere(1.6, 18, 12), mat([0, 0, 0]));
      k.add('amber', G.torus(1.62, 0.08, 6, 32), mat([0, 0, 0], [Math.PI / 2, 0, 0]));
      k.add('accent', G.rbox(2.2, 2.2, 3, 0.1), mat([0, 0, -6.5]));
      k.add('hull', G.rbox(2.2, 2.2, 3, 0.1), mat([0, 0, 4.2]));
      k.add('dark', G.rbox(4.6, 2.4, 2.4, 0.2), mat([0, 0, -11.2]));
      k.add('dark', G.rbox(2.6, 2.6, 1.4, 0.2), mat([0, 0, 8.6]));
    },
    engines: [{ p: [1.4, 0, -12.4], r: 0.9, len: 9, mirror: true }],
    slots: { g: [[2.4, 8, -1, 0.35], [-2.4, 8, -1, 0.35]], t: [[2.4, 0, 1, 0.45], [-2.4, 0, 1, 0.45], [0, -6, 1, 0.45]], m: [[0, -6, -1, 0.4]] },
  },
  scythe: {
    name: 'Scythe', style: 'pirate', radius: 12, cockpit: [0, 1.1, 3], nav: [10.6, 0.3, -3.2], beacon: [0, 1.2, -4], hs: [[5, 0, 1, 2.5], [-5, 0, 1, 2.5], [8.5, 0, -1, 2], [-8.5, 0, -1, 2]],
    parts: [
      { s: [[-6, 2.2, 0.9, 0.7, 0, 2.4], [-3, 2.6, 1.1, 0.8, 0, 2.4], [3, 2, 0.9, 0.6, 0, 2.4], [6, 0.8, 0.4, 0.3, -0.1, 2.2], [7.5, 0.2, 0.1, 0.1, -0.1, 2]] },
      { at: [2.6, 0, 0], mirror: true, key: 'dark', s: [[-4, 1.4, 0.7, 0.7, 0, 2], [-2, 1.6, 0.8, 0.8, 0, 2], [3, 1.2, 0.6, 0.6, 0, 2], [4, 0.4, 0.2, 0.2, 0, 2]] },
      { key: 'glass', s: [[0.5, 1.2, 0.05, 0, 1.0, 2], [2.5, 1.0, 0.3, 0, 0.85, 2], [4.5, 0.4, 0.08, 0, 0.5, 2]] },
    ],
    extra: (k) => {
      k.add('hull', G.extrude([[-10.63, -3.15], [-9.53, -0.5], [-7.78, 1.78], [-5.5, 3.53], [-2.85, 4.63], [0.0, 5.0], [2.85, 4.63], [5.5, 3.53], [7.78, 1.78], [9.53, -0.5], [10.63, -3.15], [6.06, -4.0], [4.95, -2.55], [3.5, -1.44], [1.81, -0.74], [0.0, -0.5], [-1.81, -0.74], [-3.5, -1.44], [-4.95, -2.55], [-6.06, -4.0]], 0.5, 0.12), mat([0, 0, 0], [Math.PI / 2, 0, 0]));
      k.addMirrored('dark', G.box(0.2, 1.6, 1.6), mat([10.5, 0.6, -3.2], [0, 0, -0.3]));
    },
    engines: [{ p: [0, 0, -6.3], r: 0.7, len: 8 }, { p: [2.6, 0, -4.3], r: 0.6, len: 7, mirror: true }],
    slots: { g: [[5, 2, -1, 0.3], [-5, 2, -1, 0.3]], t: [[0, -3, 1, 0.4]], m: [[7.5, -1, -1, 0.35], [-7.5, -1, -1, 0.35]] },
  },
  hammerhead: {
    name: 'Hammerhead', style: 'armor', radius: 22, cockpit: [0, 2.2, 14.6], nav: [10.3, 0, 13], beacon: [0, 3.2, 13], hs: [[6, 0, 13, 2.4], [-6, 0, 13, 2.4], [0, 0, 13, 2.4]],
    parts: [
      { s: [[-18, 4, 1.8, 1.6, 0, 2.6], [-12, 4.6, 2.1, 1.9, 0, 2.6], [8, 4, 1.8, 1.6, 0, 2.6], [12, 3, 1.4, 1.2, 0, 2.4], [14, 2, 1, 0.8, 0, 2.2]] },
    ],
    extra: (k) => {
      k.add('hull', G.rbox(18, 2.2, 4.4, 0.3), mat([0, 0, 13]));
      k.add('accent', G.box(18.04, 0.4, 1.2), mat([0, 0, 14.6]));
      k.addMirrored('dark', G.rbox(2.6, 2.6, 6, 0.3), mat([9, 0, 12.6]));
      k.addMirrored('metal', G.cyl(0.35, 0.45, 1.6, 10), mat([9, 0, 16.4], ALONG_Z));
      k.add('hull', G.rbox(3.2, 1.4, 3, 0.2), mat([0, 1.6, 13.5]));
      k.add('glass', G.box(3.24, 0.4, 0.2), mat([0, 1.9, 15.02]));
      for (const z of [-14, -8, -2, 4]) k.addMirrored('dark', G.box(0.12, 1.4, 1.8), mat([2.1, 0, z]));
    },
    engines: [{ p: [1.4, 0, -18.3], r: 1.1, len: 12, mirror: true }],
    slots: { g: [[6, 14, -1, 0.5], [-6, 14, -1, 0.5]], t: [[0, 4, 1, 0.7], [0, -8, 1, 0.7], [5, 13, 1, 0.5], [-5, 13, 1, 0.5]], m: [[0, -13, 1, 0.5], [0, -4, -1, 0.5]] },
  },
  orchard: {
    name: 'Orchard', style: 'std', radius: 18, cockpit: [0, 1.4, 15.4], nav: [1.6, 0, -12], beacon: [0, 5.6, 0],
    parts: [
      { s: [[-16, 2.6, 1.3, 1.3, 0, 2.4], [-12, 3, 1.5, 1.5, 0, 2.4], [12, 3, 1.5, 1.5, 0, 2.4], [15, 2.2, 1.1, 1.1, 0, 2.4], [17, 0.8, 0.4, 0.4, 0, 2]] },
      { key: 'glass', s: [[13.5, 1.8, 0.05, 0, 1.2, 2], [15.5, 1.4, 0.35, 0, 1.0, 2], [16.8, 0.5, 0.1, 0, 0.5, 2]] },
    ],
    extra: (k) => {
      for (const z of [-7, 0, 7]) {
        k.add('hull', G.cyl(3.3, 3.5, 1.4, 28), mat([0, 1.4, z]));
        k.add('accent', G.cyl(3.0, 3.0, 0.3, 28), mat([0, 2.2, z]));
        k.add('glass', G.sphere(3.05, 28, 12), mat([0, 2.1, z], [0, 0, 0], [1, 0.75, 1]));
        k.add('metal', G.torus(3.1, 0.08, 6, 40), mat([0, 2.15, z], [Math.PI / 2, 0, 0]));
      }
      for (const z of [-11, 11]) k.addMirrored('dark', G.cyl(0.9, 0.9, 3.2, 14), mat([1.9, -0.6, z], ALONG_Z));
      k.addMirrored('dark', G.rbox(1.4, 1.4, 4, 0.2), mat([2.2, 0, -14]));
    },
    engines: [{ p: [0, 0, -16.3], r: 1.1, len: 10 }, { p: [2.2, 0, -16.3], r: 0.6, len: 7, mirror: true }],
    slots: { t: [[0, 11, 1, 0.45], [0, -11, -1, 0.45]] },
  },
  aegis: {
    name: 'Aegis', style: 'sleek', radius: 10, cockpit: [0, 1.9, 2.4], nav: [7.9, 0, 0], beacon: [0, 2.6, -1.5],
    parts: [
      { seg: 40, s: [[-8, 0.6, 0.15, 0.15, 0, 2], [-7, 7.7, 0.5, 0.4, 0, 2], [-4, 13.9, 0.9, 0.7, 0, 2], [0, 16, 1.1, 0.8, 0, 2], [4, 13.9, 0.9, 0.7, 0, 2], [7, 7.7, 0.5, 0.4, 0, 2], [8, 0.6, 0.15, 0.15, 0, 2]] },
    ],
    extra: (k) => {
      k.add('hull', G.sphere(2.6, 24, 12), mat([0, 0.8, 0], [0, 0, 0], [1, 0.55, 1.2]));
      k.add('glass', G.sphere(1.1, 18, 10), mat([0, 1.6, 2.2], [0, 0, 0], [1, 0.55, 1]));
      k.add('accent', G.torus(7.98, 0.2, 6, 72), mat([0, 0, 0], [Math.PI / 2, 0, 0]));
      k.add('accent', G.torus(4.6, 0.08, 4, 56), mat([0, 0.92, 0], [Math.PI / 2, 0, 0]));
      k.add('dark', G.rbox(5, 1.4, 3, 0.2), mat([0, 0, -8.6]));
      k.add('metal', G.cyl(0.04, 0.06, 1.4, 6), mat([0, 2, -1.5]));
    },
    engines: [{ p: [1.4, 0, -10.2], r: 0.65, len: 9, mirror: true }],
    slots: { g: [[0, 5.5, -1, 0.4]], t: [[4.5, 0, 1, 0.5], [-4.5, 0, 1, 0.5], [0, -4.5, 1, 0.5], [0, -2.5, -1, 0.5]], m: [[3, 3, -1, 0.4], [-3, 3, -1, 0.4]] },
  },
  trident: {
    name: 'Trident', style: 'sleek', radius: 15, cockpit: [0, 2.2, 0.6], nav: [2.5, -0.4, -6], beacon: [0, 2.4, -8],
    parts: [
      { s: [[-10, 4.2, 2, 1.8, 0, 2.6], [-6, 4.8, 2.3, 2.1, 0, 2.6], [1, 4.2, 2, 1.8, 0, 2.6], [3, 2.6, 1.3, 1.1, 0, 2.4]] },
      { at: [0, 1.6, 0], s: [[0, 1.2, 0.6, 0.6, 0, 2.2], [14, 1.0, 0.5, 0.5, 0, 2.2], [17, 0.3, 0.15, 0.15, 0, 2]] },
      { at: [1.8, -1.2, 0], mirror: true, s: [[0, 1.2, 0.6, 0.6, 0, 2.2], [14, 1.0, 0.5, 0.5, 0, 2.2], [17, 0.3, 0.15, 0.15, 0, 2]] },
      { key: 'glass', s: [[-3, 1.8, 0.05, 0, 2.1, 2], [-0.5, 1.5, 0.35, 0, 1.9, 2], [1.5, 0.6, 0.1, 0, 1.4, 2]] },
    ],
    extra: (k) => {
      k.add('coil', G.cyl(0.22, 0.22, 13, 8), mat([0, 0, 9.5], ALONG_Z));
      for (const z of [5, 9, 13]) k.add('metal', G.torus(0.6, 0.1, 6, 16), mat([0, 0, z]));
      for (const z of [6, 12]) { k.add('dark', G.box(0.2, 2.8, 0.4), mat([0, 0.2, z])); k.addMirrored('dark', G.box(1.9, 0.2, 0.4), mat([0.9, -1.2, z])); }
    },
    engines: [{ p: [1.4, 0, -10.3], r: 1.0, len: 11, mirror: true }],
    slots: { g: [[0, 12, 1, 0.35], [1.8, 12, -1, 0.35], [-1.8, 12, -1, 0.35]], t: [[0, -6, 1, 0.6], [0, -6, -1, 0.6]], m: [[1.6, -2, 1, 0.4], [-1.6, -2, 1, 0.4]] },
  },
  hermit: {
    name: 'Hermit', style: 'pirate', radius: 11, cockpit: [0, 1.4, 9], nav: [6.4, 0, 0], beacon: [0, 5.2, -1], hs: [[0, 0, 0, 6.2], [0, 0, 4, 4.5], [0, 0, -4, 4.5]],
    parts: [
      { s: [[5, 2.6, 1.3, 1.1, 0, 2.4], [8, 2.4, 1.2, 1.0, 0, 2.4], [10, 1.0, 0.5, 0.4, 0, 2]] },
      { key: 'glass', s: [[7, 1.4, 0.05, 0, 1.1, 2], [8.6, 1.2, 0.3, 0, 0.95, 2], [9.8, 0.4, 0.08, 0, 0.5, 2]] },
    ],
    extra: (k) => {
      k.add('hull', G.sphere(6, 11, 7), mat([0, 0, 0], [0, 0, 0], [1.1, 0.85, 1.3]));
      k.add('dark', G.sphere(2.6, 7, 5), mat([3.4, 2.2, -2.6], [0.4, 0.8, 0], [1, 0.8, 1.2]));
      k.add('dark', G.sphere(2.2, 7, 5), mat([-3.6, -1.8, 2.4], [0.9, 0.3, 0], [1.2, 0.8, 1]));
      k.add('accent', G.box(4, 0.3, 3), mat([0, 5.05, 0]));
      k.addMirrored('accent', G.box(0.3, 2.6, 2.4), mat([6.55, 0, 1]));
      k.addMirrored('dark', G.rbox(1.6, 1.6, 4, 0.2), mat([2.5, 0, -8]));
      k.addMirrored('metal', G.box(0.3, 0.3, 3), mat([1.6, 1, -6.6]));
      k.add('amber', G.box(0.6, 0.6, 0.2), mat([0, 3.4, 7.2]));
    },
    engines: [{ p: [2.5, 0, -10.3], r: 0.8, len: 9, mirror: true }],
    slots: { g: [[2, 4, -1, 0.35], [-2, 4, -1, 0.35]], t: [[0, -1, 1, 0.5], [3, -3.5, 1, 0.45], [-3, -3.5, 1, 0.45]], m: [[0, -3, -1, 0.4]] },
  },
  leech: {
    name: 'Leech', style: 'pirate', radius: 12, cockpit: [0, 1.5, 7.8], nav: [2.4, 0, 0], beacon: [0, 2.2, -8], hs: [-8, -4, 0, 4].map((z) => [0, 0, z, 2.3]),
    parts: [
      { s: [[5, 3.4, 1.6, 1.4, 0, 2.4], [8, 3.2, 1.5, 1.3, 0, 2.4], [10, 2.2, 1.0, 0.9, 0, 2.2]] },
      { key: 'glass', s: [[6.5, 1.6, 0.05, 0, 1.4, 2], [8, 1.4, 0.35, 0, 1.25, 2], [9.4, 0.5, 0.1, 0, 0.8, 2]] },
    ],
    extra: (k) => {
      let i = 0;
      for (const z of [-8, -4, 0, 4]) k.add(i++ % 2 ? 'dark' : 'hull', G.sphere(2.2, 16, 10), mat([0, 0, z], [0, 0, 0], [1, 0.85, 1.15]));
      for (const z of [-6, -2, 2]) k.add('accent', G.torus(1.5, 0.22, 6, 20), mat([0, 0, z]));
      k.addMirrored('metal', G.box(0.5, 0.6, 4), mat([1.4, 0, 11.2], [0, 0.35, 0]));
      k.addMirrored('metal', G.box(0.4, 0.5, 1.6), mat([0.5, 0, 13.2], [0, -0.6, 0]));
      k.add('dark', G.rbox(2.6, 2.2, 2.4, 0.2), mat([0, 0, -9.6]));
    },
    engines: [{ p: [0, 0, -10.9], r: 0.95, len: 10 }],
    slots: { g: [[0.9, 7, -1, 0.3], [-0.9, 7, -1, 0.3]], t: [[0, 0, 1, 0.4], [0, -8, 1, 0.4]], m: [[0, 5.5, 1, 0.35]] },
  },
  manta: {
    name: 'Manta', style: 'sleek', radius: 10, cockpit: [0, 1.5, 3.4], nav: [7.9, 0, -2], beacon: [0, 1.3, -5],
    parts: [
      { s: [[-8, 3, 0.5, 0.4, 0, 2.2], [-5, 14, 0.9, 0.6, 0, 2.2], [0, 16, 1.2, 0.8, 0, 2.2], [4, 9, 1.1, 0.8, 0, 2.2], [8, 3, 0.8, 0.6, 0, 2.2], [10, 1, 0.3, 0.3, 0, 2]] },
      { s: [[-16, 0.3, 0.15, 0.15, 0, 2], [-8, 1.2, 0.4, 0.4, 0, 2.2]] },
      { key: 'glass', s: [[1, 1.8, 0.05, 0, 0.95, 2], [3, 1.5, 0.4, 0, 0.95, 2], [5, 0.5, 0.1, 0, 0.8, 2]] },
    ],
    extra: (k) => {
      k.addMirrored('dark', G.rbox(1.8, 1.2, 3, 0.2), mat([2, 0, -6.4]));
      k.addMirrored('accent', G.box(0.3, 0.12, 9), mat([5.2, 0.62, -1.5], [0, 0.42, 0]));
      k.addMirrored('dark', G.box(1.2, 0.5, 0.3), mat([3.4, 0.4, 6.2]));
      k.add('dark', G.box(0.1, 0.9, 3), mat([0, 0.5, -11]));
    },
    engines: [{ p: [2, 0, -8.2], r: 0.6, len: 9, mirror: true }],
    slots: { g: [[4.5, 2, -1, 0.4], [-4.5, 2, -1, 0.4]], t: [[0, -2, 1, 0.5], [0, -2, -1, 0.5]], m: [[3.5, -3, 1, 0.4], [-3.5, -3, 1, 0.4]] },
  },
  zephyr: {
    name: 'Zephyr', style: 'sleek', radius: 12, cockpit: [0, 1.0, 8.6], nav: [9.6, 0, -1], beacon: [0, 1.4, -6], hs: [1, 3, 5, 7].map((i) => [Math.cos((i * Math.PI) / 4) * 5.6, Math.sin((i * Math.PI) / 4) * 5.6, -1, 4]),
    parts: [
      { s: [[-10, 1.6, 0.8, 0.8, 0, 2.4], [-6, 2.2, 1.1, 1.1, 0, 2.4], [6, 2.2, 1.1, 1.1, 0, 2.4], [9, 1.4, 0.7, 0.7, 0, 2.4], [11, 0.4, 0.2, 0.2, 0, 2]] },
      { key: 'glass', s: [[7, 1.4, 0.05, 0, 0.75, 2], [9, 1.1, 0.3, 0, 0.6, 2], [10.6, 0.3, 0.05, 0, 0.3, 2]] },
    ],
    extra: (k) => {
      for (const i of [1, 3, 5, 7]) {
        const a = (i * Math.PI) / 4, c = Math.cos(a), n = Math.sin(a), rot = [0, 0, a - Math.PI / 2];
        k.add('accent', G.box(0.05, 9, 10), mat([c * 5.6, n * 5.6, -1], rot));
        k.add('metal', G.cyl(0.07, 0.07, 9.4, 6), mat([c * 5.6, n * 5.6, 4.1], rot));
        k.add('metal', G.cyl(0.07, 0.07, 9.4, 6), mat([c * 5.6, n * 5.6, -6.1], rot));
        k.add('dark', G.box(0.12, 0.12, 10.4), mat([c * 10.15, n * 10.15, -1], rot));
      }
      k.add('dark', G.torus(1.25, 0.12, 6, 20), mat([0, 0, -1]));
    },
    engines: [{ p: [0, 0, -10.3], r: 0.75, len: 9 }],
    slots: { t: [[0, 3, 1, 0.4]] },
  },
  convoy: {
    name: 'Convoy', style: 'std', radius: 20, cockpit: [0, 1.6, 12.2], nav: [1.9, 0, -17], beacon: [0, 2.1, -21.5], hs: [[0, 0, 4, 2.6], [0, 0, -3, 2.6], [0, 0, -10, 2.6], [0, 0, -17, 2.6], [0, 0, -21.5, 1.8]],
    parts: [
      { s: [[7.6, 3.4, 1.8, 1.6, 0, 2.4], [11, 3.2, 1.7, 1.5, 0, 2.4], [13, 2.4, 1.2, 1.1, 0, 2.4], [14.5, 1, 0.5, 0.4, 0, 2]] },
      { key: 'glass', s: [[10.5, 2.2, 0.05, 0, 1.4, 2], [12.3, 1.8, 0.35, 0, 1.25, 2], [13.6, 0.6, 0.1, 0, 0.8, 2]] },
    ],
    extra: (k) => {
      let i = 0;
      for (const z of [4, -3, -10, -17]) {
        k.add(i++ % 2 ? 'accent' : 'hull', G.rbox(3.6, 3.6, 6, 0.2), mat([0, 0, z]));
        for (const e of [-1, 1]) k.add('dark', G.box(3.7, 3.7, 0.25), mat([0, 0, z + e * 2.9]));
        k.addMirrored('dark', G.box(0.06, 2.6, 4.6), mat([1.81, 0, z]));
      }
      for (const z of [0.5, -6.5, -13.5, -20.25]) k.add('metal', G.cyl(0.45, 0.45, 1.2, 10), mat([0, 0, z], ALONG_Z));
      for (const z of [0.5, -6.5, -13.5]) k.addMirrored('metal', G.cyl(0.08, 0.08, 1.4, 6), mat([1.3, 1.3, z], ALONG_Z));
      k.add('dark', G.rbox(3.4, 2.4, 3, 0.3), mat([0, 0, -21.5]));
    },
    engines: [{ p: [1.0, 0, -23.3], r: 0.75, len: 10, mirror: true }],
    slots: { t: [[0, 9, 1, 0.4], [0, -21.5, 1, 0.4]] },
  },
  corona: {
    name: 'Corona', style: 'armor', radius: 11, cockpit: [0, 1.5, 6], nav: [4.1, 0, -1], beacon: [0, 4.1, -1.2], hs: [[0, 0, 0, 4.2]],
    parts: [
      { s: [[2.5, 3, 1.4, 1.2, 0, 2.4], [5.5, 2.6, 1.2, 1.0, 0, 2.4], [7, 1, 0.5, 0.4, 0, 2]] },
      { key: 'glass', s: [[4.8, 1.6, 0.05, 0, 1.05, 2], [6, 1.3, 0.3, 0, 0.9, 2], [6.9, 0.4, 0.05, 0, 0.45, 2]] },
    ],
    extra: (k) => {
      k.add('hull', G.sphere(4, 28, 18), mat([0, 0, 0]));
      k.add('accent', G.torus(4.03, 0.22, 6, 48), mat([0, 0, 0]));
      k.add('dark', G.torus(3.5, 0.1, 6, 40), mat([0, 0, 1.9]));
      for (let i = 0; i < 8; i++) {
        const a = Math.PI / 8 + (i * Math.PI) / 4, c = Math.cos(a), n = Math.sin(a), rot = [0, 0, a - Math.PI / 2];
        k.add('metal', G.cyl(0.06, 0.45, 5, 8), mat([c * 6.2, n * 6.2, -0.5], rot));
        k.add('coil', G.sphere(0.22, 8, 6), mat([c * 8.75, n * 8.75, -0.5]));
      }
      k.add('dark', G.rbox(4, 2.4, 3, 0.3), mat([0, 0, -4.4]));
    },
    engines: [{ p: [1.2, 0, -6.3], r: 0.75, len: 10, mirror: true }],
    slots: { g: [[1.5, 2.5, -1, 0.4], [-1.5, 2.5, -1, 0.4]], t: [[0, 0, 1, 0.6], [0, 0.6, -1, 0.6], [2.4, -1.5, 1, 0.5], [-2.4, -1.5, 1, 0.5]], m: [[0, -2.5, 1, 0.45]] },
  },
  totem: {
    name: 'Totem', style: 'pirate', radius: 16, cockpit: [0, 1.5, 11.2], nav: [3.4, 0, -10], beacon: [0, 3.2, -3], hs: [[0, 0, 4, 3], [0.6, 0.4, -3, 3], [-0.4, -0.2, -10, 3.4], [2.6, 1.6, -6, 2]],
    parts: [
      { s: [[7.6, 3.4, 1.7, 1.5, 0, 2.4], [11, 3, 1.5, 1.3, 0, 2.4], [13.5, 1.2, 0.6, 0.5, 0, 2]] },
      { key: 'glass', s: [[9.4, 1.6, 0.05, 0, 1.3, 2], [11, 1.3, 0.3, 0, 1.15, 2], [12.6, 0.4, 0.05, 0, 0.7, 2]] },
    ],
    extra: (k) => {
      k.add('hull', G.rbox(5, 3.2, 8, 0.3), mat([0, 0, 4]));
      k.add('dark', G.rbox(4, 4, 6, 0.4), mat([0.6, 0.4, -3], [0, 0.12, 0]));
      k.add('hull', G.rbox(6, 2.6, 7, 0.3), mat([-0.4, -0.2, -10], [0, -0.08, 0.05]));
      k.add('accent', G.rbox(3, 2, 5, 0.2), mat([2.6, 1.6, -6], [0, 0.3, 0]));
      k.add('dark', G.rbox(2.4, 1.6, 4, 0.2), mat([-3.2, -0.6, -4], [0.2, -0.2, 0]));
      k.add('accent', G.box(5.04, 0.5, 1.2), mat([0, 0, 6.6]));
      for (const z of [1.5, 3, 4.5]) k.add('metal', G.box(0.1, 0.5, 0.8), mat([-2.53, 0.6, z]));
      k.add('metal', G.cyl(0.08, 0.08, 4, 5), mat([1.2, 3.4, -3], [0.3, 0, 0.1]));
      k.add('amber', G.box(0.5, 0.5, 0.2), mat([1.6, 1.4, 8.05]));
    },
    engines: [{ p: [1.8, 0.6, -14.2], r: 0.9, len: 10 }, { p: [-2, -0.4, -14.2], r: 1.0, len: 11 }],
    slots: { g: [[1, 6, -1, 0.45], [-1, 6, -1, 0.45]], t: [[0, 2, 1, 0.6], [0.6, -2, 1, 0.55], [-0.4, -10, 1, 0.6]], m: [[0, -10, -1, 0.5]] },
  },
  kraken: {
    name: 'Kraken', style: 'pirate', radius: 14, cockpit: [0, 1.8, 6.8], nav: [3, 0, -1], beacon: [0, 3.1, -3], hs: [1, 3, 5, 7].flatMap((i) => [0, 2, 4].map((j) => [Math.cos((i * Math.PI) / 4) * (2.2 + j * 0.55), Math.sin((i * Math.PI) / 4) * (2.2 + j * 0.55), -6 - j * 1.9, 1.1])),
    parts: [
      { s: [[-6, 5, 2.6, 2.4, 0, 2.2], [-2, 6, 3, 2.8, 0, 2.2], [3, 5, 2.6, 2.4, 0, 2.2], [6, 3, 1.6, 1.4, 0, 2.2], [8, 1, 0.5, 0.5, 0, 2]] },
      { key: 'glass', s: [[4.5, 1.8, 0.05, 0, 1.9, 2], [6.2, 1.4, 0.35, 0, 1.6, 2], [7.6, 0.4, 0.05, 0, 0.8, 2]] },
    ],
    extra: (k) => {
      for (const i of [1, 3, 5, 7]) {
        const a = (i * Math.PI) / 4, c = Math.cos(a), n = Math.sin(a);
        for (let j = 0; j < 6; j++) {
          const d = 2.2 + j * 0.55 + j * j * 0.06, z = -6 - j * 1.9, r = 1.1 - j * 0.13;
          k.add(j % 2 ? 'dark' : 'hull', G.sphere(r, 10, 8), mat([c * d, n * d, z], [0, 0, 0], [1, 1, 1.3]));
          if (j % 2 === 0) k.add('accent', G.torus(r * 0.98, 0.1, 5, 14), mat([c * d, n * d, z]));
        }
        k.add('coil', G.sphere(0.25, 8, 6), mat([c * 6.2, n * 6.2, -17.6]));
      }
      for (const z of [-3, 1]) k.add('accent', G.torus(2.75, 0.16, 6, 32), mat([0, 0, z], [0, 0, 0], [1, 0.95, 1]));
      k.addMirrored('amber', G.sphere(0.35, 10, 8), mat([2.1, 0.6, 4.4]));
      k.add('dark', G.cyl(1.4, 1.6, 2, 16), mat([0, 0, -6.4], ALONG_Z));
    },
    engines: [{ p: [0, 0, -7.6], r: 1.0, len: 10 }],
    slots: { g: [[1.2, 3, -1, 0.4], [-1.2, 3, -1, 0.4]], t: [[0, 0, 1, 0.55], [0, 0, -1, 0.55]], m: [[2, -3, 1, 0.4], [-2, -3, 1, 0.4]] },
  },
  pike: {
    name: 'Pike', style: 'sleek', radius: 9, cockpit: [0, 1.3, 3.2], nav: [4.2, 0, -3], beacon: [0, 1.2, -4], hs: [[0, -1.2, 6, 0.9], [0, -1.2, 10, 0.9]],
    parts: [
      { s: [[-5, 2.4, 1, 0.9, 0, 2.4], [-2, 3, 1.2, 1.1, 0, 2.4], [2, 2.6, 1.1, 1, 0, 2.4], [4, 1.6, 0.7, 0.6, 0, 2.4], [5, 0.6, 0.3, 0.3, 0, 2]] },
      { key: 'glass', s: [[2, 1.2, 0.05, 0, 0.9, 2], [3.3, 1, 0.3, 0, 0.85, 2], [4.4, 0.3, 0.05, 0, 0.5, 2]] },
    ],
    extra: (k) => {
      k.add('gun', G.cyl(0.22, 0.28, 12, 10), mat([0, -1.2, 6], ALONG_Z));
      k.add('dark', G.rbox(0.8, 0.8, 1.2, 0.1), mat([0, -1.2, 12.2]));
      for (const z of [4, 6.5, 9]) k.add('coil', G.torus(0.42, 0.1, 6, 14), mat([0, -1.2, z]));
      k.add('dark', G.box(0.4, 0.9, 2), mat([0, -0.7, 1]));
      k.addMirrored('hull', G.box(3.5, 0.18, 2.6), mat([2.6, 0, -2.5], [0, 0.35, 0]));
      k.addMirrored('accent', G.box(0.5, 0.2, 2.4), mat([4.2, 0, -3.1], [0, 0.35, 0]));
      k.add('hull', G.box(0.14, 1.6, 2), mat([0, 1.3, -4]));
    },
    engines: [{ p: [0, 0, -5.3], r: 0.75, len: 9 }],
    slots: { g: [[0, -3, -1, 0.45]], t: [[0, -2, 1, 0.35]], m: [[0.7, 1.5, 1, 0.3], [-0.7, 1.5, 1, 0.3]] },
  },
  spindle: {
    name: 'Spindle', style: 'sleek', radius: 10, cockpit: [0, 1.5, 6.6], nav: [2.65, 0, 0], beacon: [0, 2.6, -1], hs: [[0, 0, -5, 2], [0, 0, 0, 2.6], [0, 0, 5, 2.2]],
    parts: [],
    extra: (k) => {
      k.add('hull', G.lathe([[0.2, -9], [1.4, -7], [2.4, -3], [2.6, 0], [2.2, 4], [1.2, 8], [0.15, 10]], 32), mat([0, 0, 0], ALONG_Z));
      k.add('accent', G.torus(2.44, 0.14, 6, 40), mat([0, 0, -2.6]));
      k.add('accent', G.torus(2.25, 0.1, 6, 40), mat([0, 0, 3.4]));
      k.add('window', G.torus(2.57, 0.08, 4, 40), mat([0, 0, 0.8]));
      k.add('glass', G.sphere(1, 18, 10), mat([0, 1.35, 6.4], [0, 0, 0], [0.8, 0.5, 1.5]));
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        k.add('hull', G.box(0.12, 2, 3), mat([Math.cos(a) * 2.2, Math.sin(a) * 2.2, -6.5], [0, 0, a - Math.PI / 2]));
      }
    },
    engines: [{ p: [0, 0, -9.2], r: 0.8, len: 10 }],
    slots: { t: [[0, -2, 1, 0.4]] },
  },
  prism: {
    name: 'Prism', style: 'std', radius: 13, cockpit: [0, 3.1, 5.6], nav: [2.5, 0, -8], beacon: [0, 3.6, 4], hs: [[0, 0, -6, 2.8], [0, 0, 0, 2.8], [0, 0, 6, 2.8], [0, 0, 10, 2]],
    parts: [],
    extra: (k) => {
      k.add('hull', G.cyl(2.6, 2.6, 18, 6), mat([0, 0, -1], ALONG_Z));
      k.add('accent', G.cyl(2.66, 2.66, 1.4, 6), mat([0, 0, 2.5], ALONG_Z));
      k.add('accent', G.cyl(2.66, 2.66, 0.4, 6), mat([0, 0, -4], ALONG_Z));
      for (const z of [8, -10]) k.add('dark', G.cyl(2.8, 2.8, 0.4, 6), mat([0, 0, z], ALONG_Z));
      k.add('glass', G.sphere(2.2, 4, 2), mat([0, 0, 10.4], [0, 0, 0], [1, 1, 1.6]));
      k.add('coil', G.sphere(0.8, 12, 8), mat([0, 0, 10.2]));
      k.add('hull', G.rbox(2.4, 1.2, 3, 0.2), mat([0, 2.6, 5]));
      k.add('glass', G.box(2.2, 0.4, 0.2), mat([0, 2.9, 6.52]));
      k.addMirrored('metal', G.box(0.12, 0.12, 6), mat([2.5, 0, -3], [0, 0, 0.5]));
      k.addMirrored('dark', G.cyl(0.05, 0.05, 3, 5), mat([1.6, 3.4, -6]));
    },
    engines: [{ p: [1.2, 0, -10.6], r: 0.7, len: 9, mirror: true }],
    slots: { t: [[0, -4, 1, 0.45], [0.3, -6, -1, 0.45]] },
  },
  // long-range explorer: slim fuselage on a huge high-aspect wing with tip fuel pods
  albatross: {
    name: 'Albatross', style: 'sleek', radius: 20, cockpit: [0, 1.5, 9.3], nav: [16.3, 0.2, -1], beacon: [0, 3.7, -8.5],
    parts: [
      { s: [[-10, 2.2, 1.2, 1.0, 0, 2.3], [-6, 2.8, 1.5, 1.2, 0, 2.3], [4, 2.6, 1.4, 1.1, 0, 2.3], [9, 1.8, 1.0, 0.8, 0, 2.3], [12, 0.6, 0.4, 0.3, 0, 2]] },
      { s: [[-4, 34, 0.22, 0.2, 0.2, 2], [-2.5, 36, 0.3, 0.26, 0.2, 2], [0, 33, 0.3, 0.24, 0.2, 2], [1.5, 26, 0.2, 0.18, 0.2, 2]] },
      { key: 'glass', s: [[7, 1.4, 0.05, 0, 1.0, 2], [9, 1.3, 0.5, 0, 0.9, 2], [11, 0.4, 0.05, 0, 0.45, 2]] },
    ],
    windows: [{ part: 0, ys: [0.3], z0: -6, z1: 6, step: 2, h: 0.35 }],
    extra: (k) => {
      k.addMirrored('accent', G.lathe([[0.05, -3], [0.6, -2.4], [0.7, 0], [0.6, 2.4], [0.05, 3]], 16), mat([15.5, 0.2, -1], ALONG_Z));
      k.addMirrored('dark', G.box(9, 0.12, 1.6), mat([8.5, 0.45, -1.2]));
      k.add('hull', G.box(0.22, 2.6, 3), mat([0, 2.4, -8.5]));
      k.add('accent', G.box(0.26, 0.5, 3.04), mat([0, 3.5, -8.5]));
      k.add('metal', G.cyl(0.08, 0.1, 1.2, 6), mat([0, 1.9, -3]));
      k.add('metal', G.lathe([[0.02, 0], [0.7, 0.2], [1.0, 0.45], [1.05, 0.5]], 18), mat([0, 2.4, -3], [0.4, 0, 0]));
    },
    engines: [{ p: [0, 0, -10], r: 1.0, len: 12 }, { p: [15.5, 0.2, -4], r: 0.45, len: 6, mirror: true }],
    slots: { t: [[0, 2, 1, 0.4], [0, -3, -1, 0.4]] },
  },
  // assault frigate: drooping canards, dorsal hump bridge, splayed twin tails
  wyvern: {
    name: 'Wyvern', style: 'std', radius: 18, cockpit: [0, 3.0, 3.2], nav: [3.0, 0, -7], beacon: [0, 3.4, -8],
    parts: [
      { s: [[-13, 4.4, 2.0, 1.8, 0, 2.6], [-8, 5.6, 2.6, 2.2, 0, 2.6], [2, 5.2, 2.4, 2.0, 0, 2.6], [9, 3.4, 1.6, 1.3, 0, 2.4], [14, 1.4, 0.7, 0.6, 0, 2.2], [16, 0.3, 0.2, 0.2, 0, 2]] },
      { at: [0, 1.8, 0], s: [[-10, 2.6, 1.4, 0.4, 0, 2.4], [-4, 3.2, 1.8, 0.4, 0, 2.4], [2, 2.6, 1.4, 0.4, 0, 2.4], [5, 0.8, 0.4, 0.2, 0, 2]] },
      { key: 'glass', at: [0, 1.8, 0], s: [[1.6, 2.2, 0.05, 0, 1.2, 2.2], [3, 1.9, 0.5, 0, 1.0, 2.2], [4.4, 0.6, 0.05, 0, 0.4, 2.2]] },
    ],
    windows: [{ part: 0, ys: [0.4], z0: -6, z1: 8, step: 2, h: 0.4 }],
    extra: (k) => {
      k.addMirrored('hull', G.box(4.5, 0.25, 2.4), mat([3.6, -0.6, 8.5], [0, 0, -0.35]));
      k.addMirrored('accent', G.box(0.5, 0.32, 2.5), mat([5.55, -1.32, 8.5], [0, 0, -0.35]));
      k.addMirrored('hull', G.box(0.3, 3.6, 4), mat([1.6, 3.6, -10], [0, 0, -0.35]));
      k.addMirrored('accent', G.box(0.34, 0.5, 4.1), mat([2.15, 5.2, -10], [0, 0, -0.35]));
      k.addMirrored('dark', G.box(0.4, 1.4, 10), mat([2.75, 0, -2]));
    },
    engines: [{ p: [0, 0, -13], r: 1.5, len: 16 }, { p: [2.4, -0.4, -12.4], r: 0.9, len: 10, mirror: true }],
    slots: { g: [[0.8, 9, -1, 0.5], [-0.8, 9, -1, 0.5]], t: [[0, -5, 1, 0.65], [0, 7, 1, 0.55], [0, -3, -1, 0.65]], m: [[1.8, -6, 1, 0.5], [-1.8, -6, 1, 0.5]] },
  },
  // observation liner: a long glass gallery on top and a glass nose
  lantern: {
    name: 'Lantern', style: 'sleek', radius: 20, cockpit: [0, 1.6, 13.5], nav: [4.6, -1, -6], beacon: [0, 2.9, -12],
    parts: [
      { s: [[-14, 5, 2, 2.2, 0, 2.4], [-8, 6.4, 2.6, 2.6, 0, 2.4], [6, 6.2, 2.4, 2.4, 0, 2.4], [12, 4.4, 1.8, 1.8, 0, 2.4], [15, 2, 0.9, 0.9, 0, 2.2]] },
      { mirror: true, at: [3.6, -1, 0], s: [[-12, 1.6, 0.9, 0.9, 0, 2], [-8, 1.9, 1.0, 1.0, 0, 2], [0, 1.8, 1.0, 1, 0, 2], [3, 0.6, 0.3, 0.3, 0, 2]] },
      { key: 'glass', s: [[-9, 4.4, 0.05, 0, 2.1, 2.4], [-7, 4.8, 1.6, 0, 2.0, 2.4], [7, 4.6, 1.5, 0, 1.9, 2.4], [10, 3.6, 0.05, 0, 1.5, 2.4]] },
    ],
    windows: [{ part: 0, ys: [0.6, -0.8], z0: -8, z1: 10, step: 1.8, h: 0.5 }],
    extra: (k) => {
      k.add('glass', G.sphere(1.6, 18, 10), mat([0, 0, 14.4], [0, 0, 0], [1.2, 0.8, 1.2]));
      for (const z of [-6, -2, 2, 6]) k.add('metal', G.box(0.14, 0.14, 0.14), mat([0, 3.55, z]));
      k.add('accent', G.box(6.5, 0.3, 0.6), mat([0, 1.5, -10.5]));
      k.add('metal', G.cyl(0.05, 0.08, 1.6, 6), mat([0, 2.6, -12]));
    },
    engines: [{ p: [3.6, -1, -12], r: 0.8, len: 10, mirror: true }, { p: [0, 0, -14], r: 1.3, len: 12 }],
    slots: { t: [[0, -11.5, 1, 0.4], [0, 2, -1, 0.45]] },
  },
  // heavy gunboat: squat armoured brick with a prow shield and radiator fins
  basilisk: {
    name: 'Basilisk', style: 'armor', radius: 17, cockpit: [0, 4.4, -3.4], nav: [5.1, 0, -1], beacon: [0, 5, -6],
    parts: [
      { s: [[-11, 8, 3, 2.6, 0, 3.2], [-6, 9, 3.4, 3, 0, 3.2], [4, 8.6, 3.2, 2.8, 0, 3.2], [9, 6.4, 2.6, 2.2, 0, 3], [12, 4, 1.6, 1.4, 0, 2.6]] },
      { at: [0, 3, 0], s: [[-9, 3, 1.6, 0.4, 0, 2.6], [-5, 3.4, 1.8, 0.4, 0, 2.6], [-3, 2.4, 1.2, 0.4, 0, 2.4]] },
      { key: 'glass', at: [0, 3, 0], s: [[-4.6, 2.8, 0.05, 0, 1.2, 2.4], [-3.6, 2.4, 0.45, 0, 1.0, 2.4], [-2.8, 1, 0.05, 0, 0.5, 2.4]] },
    ],
    extra: (k) => {
      k.add('dark', G.rbox(7, 4.6, 2.2, 0.3), mat([0, 0.2, 10.4]));
      k.add('accent', G.box(7.1, 0.6, 2.3), mat([0, 1.6, 10.4]));
      k.addMirrored('dark', G.rbox(1, 4, 12, 0.2), mat([4.6, 0, -1]));
      k.addMirrored('metal', G.box(3, 0.15, 5), mat([5.4, 1.5, -8]));
      k.addMirrored('metal', G.box(3, 0.15, 5), mat([5.4, 0.9, -8]));
    },
    engines: [{ p: [2.4, 0, -11], r: 1.4, len: 14, mirror: true }],
    slots: { g: [[1.2, 10, 1, 0.7], [-1.2, 10, 1, 0.7]], t: [[0, 3, 1, 0.8], [0, -2, -1, 0.8], [0, 6, -1, 0.8]], m: [[2.6, -1, 1, 0.6]] },
  },
  // clan scavenger: a salvage crane with a magnet over the nose
  magpie: {
    name: 'Magpie', style: 'pirate', radius: 13, cockpit: [0, 2.0, 6.4], nav: [3.5, -0.4, -2], beacon: [0, 3.4, -3],
    parts: [
      { s: [[-8, 5, 2.4, 2.2, 0, 2.2], [-4, 6, 2.8, 2.6, 0, 2.2], [3, 5.4, 2.6, 2.3, 0, 2.2], [7, 3.4, 1.8, 1.6, 0, 2.2], [9, 1.4, 0.8, 0.7, 0, 2]] },
      { key: 'glass', s: [[5.4, 2.4, 0.05, 0, 1.8, 2], [6.8, 2, 0.4, 0, 1.5, 2], [8.4, 0.6, 0.05, 0, 0.7, 2]] },
    ],
    extra: (k) => {
      k.add('dark', G.cyl(1.0, 1.2, 0.8, 16), mat([0, 3.0, -3.6]));
      k.add('accent', G.box(0.5, 0.5, 10), mat([0, 4.78, 1.18], [-0.3, 0, 0]));
      k.add('metal', G.box(0.3, 3.2, 0.3), mat([0, 4.7, 6.0]));
      k.add('metal', G.cyl(1, 1, 0.3, 16), mat([0, 3.0, 6.0]));
      k.add('accent', G.rbox(1.6, 1.2, 2, 0.1), mat([2.2, 1.8, -6], [0, 0, -0.3]));
      k.add('dark', G.rbox(1.4, 1.4, 1.8, 0.1), mat([-2.1, 1.7, -5.2], [0, 0, 0.35]));
      k.addMirrored('dark', G.rbox(1.2, 2.2, 7, 0.15), mat([2.9, -0.4, -2]));
    },
    engines: [{ p: [1.6, 0, -8], r: 0.9, len: 10, mirror: true }],
    slots: { g: [[0, 8, -1, 0.4]], t: [[0, -1, -1, 0.5], [1.5, 1, 1, 0.5]], m: [[0, -6.5, -1, 0.45]] },
  },
  // clan ram: an armoured anvil prow with spikes on a short burner body
  anvil: {
    name: 'Anvil', style: 'pirate', radius: 14, cockpit: [0, 2.6, -2.4], nav: [4.8, 0, -4], beacon: [0, 2.8, 7.5],
    parts: [
      { s: [[-9, 4.6, 2.2, 2, 0, 2.4], [-5, 5.4, 2.6, 2.4, 0, 2.4], [2, 5, 2.4, 2.2, 0, 2.4], [5, 4, 2, 1.8, 0, 2.4]] },
      { mirror: true, at: [3.6, 0, 0], s: [[-10, 2.2, 1.1, 1.1, 0, 2], [-6, 2.4, 1.2, 1.2, 0, 2], [0, 2, 1, 1, 0, 2], [3, 0.8, 0.4, 0.4, 0, 2]] },
      { key: 'glass', s: [[-4, 2.2, 0.05, 0, 2.2, 2], [-2.8, 2, 0.45, 0, 2.0, 2], [-1.6, 0.6, 0.05, 0, 1.2, 2]] },
    ],
    extra: (k) => {
      k.add('dark', G.box(9, 5.4, 3.6), mat([0, 0, 6.6]));
      k.add('metal', G.rbox(8, 4.4, 1.2, 0.2), mat([0, 0, 8.8]));
      for (const y of [1.6, -1.6]) k.add('accent', G.box(9.1, 0.8, 3.7), mat([0, y, 6.6]));
      k.addMirrored('accent', G.cyl(0.05, 0.7, 3, 8), mat([3.2, 1.4, 10.6], ALONG_Z));
      k.addMirrored('accent', G.cyl(0.05, 0.7, 3, 8), mat([3.2, -1.4, 10.6], ALONG_Z));
      k.addMirrored('metal', G.cyl(0.2, 0.2, 4, 8), mat([1.6, 2.35, -5], ALONG_Z));
    },
    engines: [{ p: [0, 0, -9], r: 1.3, len: 14 }, { p: [3.6, 0, -10], r: 0.9, len: 10, mirror: true }],
    slots: { g: [[2.6, 7, 1, 0.55], [-2.6, 7, 1, 0.55]], t: [[0, 1.5, 1, 0.6], [0, -2, -1, 0.6]], m: [[0, -6, -1, 0.5]] },
  },
  // combine cruiser: three stepped slabs like a ziggurat
  tribunal: {
    name: 'Tribunal', style: 'armor', radius: 20, cockpit: [0, 7.4, -3.2], nav: [7.6, -0.4, 0], beacon: [0, 8.1, -6],
    hs: [[0, 0, -8, 6], [0, 0, 0, 6], [0, 0, 8, 6], [0, 4, -3, 5], [0, 0, 14, 4]],
    parts: [],
    extra: (k) => {
      k.add('hull', G.rbox(12, 4, 26, 0.3), mat([0, 0, 0]));
      k.add('hull', G.rbox(9, 3, 20, 0.3), mat([0, 3.2, -1]));
      k.add('hull', G.rbox(5.6, 2.4, 12, 0.3), mat([0, 5.6, -3]));
      k.add('dark', G.rbox(3.6, 1.4, 4, 0.2), mat([0, 7.3, -5]));
      k.add('glass', G.box(3.2, 0.4, 0.2), mat([0, 7.4, -3.05]));
      for (const z of [-8, 8]) k.add('accent', G.box(12.1, 0.5, 1.2), mat([0, 0, z]));
      k.add('accent', G.box(5.7, 0.4, 12.1), mat([0, 5.6, -3]));
      k.add('dark', G.rbox(10, 3, 4, 0.3), mat([0, -0.2, 14]));
      k.addMirrored('dark', G.rbox(2, 2.4, 14, 0.2), mat([6.6, -0.4, 0]));
    },
    engines: [{ p: [3.5, 1, -13], r: 0.9, len: 10, mirror: true }, { p: [3.5, -1, -13], r: 0.9, len: 10, mirror: true }],
    slots: { g: [[2.4, 14.5, 1, 0.5], [-2.4, 14.5, 1, 0.5]], t: [[5.3, 4, 1, 0.55], [-5.3, 4, 1, 0.55], [0, -8, -1, 0.65], [0, 6, -1, 0.65], [0, 7, 1, 0.6]], m: [[3, -10, 1, 0.5], [-3, -10, 1, 0.5]] },
  },
  // electronic-warfare fighter: forward-swept wings carrying long dipole antennas
  mirage: {
    name: 'Mirage', style: 'sleek', radius: 10, cockpit: [0, 1.0, 3.2], nav: [5.4, 0, 5.5], beacon: [0, 1.6, -4],
    parts: [
      { s: [[-7, 2.0, 0.9, 0.8, 0, 2.2], [-3, 2.6, 1.1, 0.9, 0, 2.2], [3, 2.2, 1.0, 0.8, 0, 2.2], [7, 1.0, 0.5, 0.4, 0, 2.2], [9, 0.2, 0.1, 0.1, 0, 2]] },
      { key: 'glass', s: [[1.5, 1.2, 0.05, 0, 0.8, 2], [3, 1.1, 0.45, 0, 0.7, 2], [4.6, 0.4, 0.05, 0, 0.4, 2]] },
    ],
    extra: (k) => {
      k.addMirrored('hull', G.box(5, 0.18, 1.6), mat([3.2, 0, -1.9], [0, -0.45, 0]));
      k.addMirrored('metal', G.cyl(0.04, 0.04, 8, 6), mat([5.4, 0, 1.5], ALONG_Z));
      k.addMirrored('accent', G.sphere(0.13, 8, 6), mat([5.4, 0, 5.5]));
      k.addMirrored('accent', G.sphere(0.13, 8, 6), mat([5.4, 0, -2.5]));
      k.add('metal', G.lathe([[0.02, 0], [0.5, 0.15], [0.7, 0.3]], 16), mat([0, 0.95, -4]));
      k.add('hull', G.box(0.16, 1.2, 1.8), mat([0, 1.3, -5.6]));
    },
    engines: [{ p: [0.6, 0, -7], r: 0.5, len: 8, mirror: true }],
    slots: { g: [[0.6, 4, -1, 0.4], [-0.6, 4, -1, 0.4]], m: [[0, -2, -1, 0.4]] },
  },
  // point-defence escort: a round hull ringed with turrets and four radial fins
  phalanx: {
    name: 'Phalanx', style: 'std', radius: 18, cockpit: [0, 4.3, 0.3], nav: [3.1, 0, 0], beacon: [0, 5.1, -2],
    parts: [
      { s: [[-14, 5, 2.5, 2.5, 0, 2], [-10, 6, 3, 3, 0, 2], [8, 6, 3, 3, 0, 2], [13, 4, 2, 2, 0, 2], [16, 1.4, 0.7, 0.7, 0, 2]] },
    ],
    windows: [{ part: 0, ys: [0], z0: -8, z1: 8, step: 2, h: 0.4 }],
    extra: (k) => {
      k.add('hull', G.rbox(2.4, 2.4, 4, 0.2), mat([0, 3.8, -2]));
      k.add('glass', G.box(2.0, 0.4, 0.2), mat([0, 4.3, 0.02]));
      for (const a of [Math.PI / 4, -Math.PI / 4, 3 * Math.PI / 4, -3 * Math.PI / 4]) {
        k.add('hull', G.box(0.3, 3, 8), mat([-Math.sin(a) * 4, Math.cos(a) * 4, -9], [0, 0, a]));
        k.add('accent', G.box(0.34, 0.5, 8.1), mat([-Math.sin(a) * 5.3, Math.cos(a) * 5.3, -9], [0, 0, a]));
      }
      for (const z of [4, -4]) k.add('accent', G.torus(3.02, 0.12, 8, 40), mat([0, 0, z]));
    },
    engines: [{ p: [1.4, 1.4, -14], r: 0.9, len: 12, mirror: true }, { p: [1.4, -1.4, -14], r: 0.9, len: 12, mirror: true }],
    slots: { g: [[0.8, 14, 1, 0.5], [-0.8, 14, 1, 0.5]], t: [[0, 7, 1, 0.6], [0, -5, 1, 0.6], [0, 7, -1, 0.6], [0, -5, -1, 0.6], [1.6, 2, 1, 0.5], [-1.6, 2, 1, 0.5]], m: [[0.9, -9, 1, 0.5], [-0.9, -9, 1, 0.5]] },
  },
  // double-decker ferry with a bow ramp and a funnel
  ferry: {
    name: 'Ferry', style: 'std', radius: 18, tile: 7, cockpit: [0, 4.0, 9.2], nav: [3.55, 0, 0], beacon: [0, 5.3, -6],
    parts: [
      { s: [[-12, 7, 3.4, 2.4, 0, 6], [10, 7, 3.4, 2.4, 0, 6], [13, 6, 2.6, 2.0, 0, 5]] },
    ],
    windows: [{ part: 0, ys: [1.4, -0.4], z0: -10, z1: 8, step: 1.6, h: 0.5 }],
    extra: (k) => {
      k.add('dark', G.box(5, 0.3, 4), mat([0, -1.6, 14.6], [0.35, 0, 0]));
      k.add('hull', G.rbox(4, 1.4, 3, 0.2), mat([0, 3.9, 8]));
      k.add('glass', G.box(3.6, 0.5, 0.15), mat([0, 4.0, 9.52]));
      k.add('accent', G.rbox(1.6, 2, 2.4, 0.3), mat([0, 4.2, -6]));
      k.add('dark', G.box(1.2, 0.2, 2.0), mat([0, 5.2, -6]));
    },
    engines: [{ p: [2.2, 0, -12], r: 1.0, len: 10, mirror: true }],
    slots: { t: [[0, -10, 1, 0.45], [0, 2, -1, 0.45]] },
  },
  // torpedo corvette: a slim hull riding on a long spear launcher
  harpoon: {
    name: 'Harpoon', style: 'sleek', radius: 12, cockpit: [0, 1.5, 5.0], nav: [3.8, 0, -6], beacon: [0, 3.2, -7],
    parts: [
      { s: [[-9, 3, 1.4, 1.2, 0, 2.4], [-5, 3.6, 1.6, 1.4, 0, 2.4], [4, 3.2, 1.4, 1.2, 0, 2.4], [8, 1.6, 0.8, 0.6, 0, 2.4], [10, 0.4, 0.2, 0.2, 0, 2]] },
      { key: 'glass', s: [[3, 1.6, 0.05, 0, 1.1, 2], [4.6, 1.4, 0.5, 0, 1.0, 2], [6.4, 0.5, 0.05, 0, 0.5, 2]] },
    ],
    extra: (k) => {
      k.add('dark', G.cyl(0.7, 0.7, 16, 16), mat([0, -2.0, 1], ALONG_Z));
      for (const z of [-5, 0, 4]) k.add('metal', G.box(0.5, 1.0, 2), mat([0, -1.3, z]));
      k.add('accent', G.cyl(0.02, 0.75, 2.4, 12), mat([0, -2, 10.2], ALONG_Z));
      k.addMirrored('accent', G.box(0.15, 0.15, 1.2), mat([0.6, -2, 9.4], [0, 0.5, 0]));
      k.addMirrored('hull', G.box(2.4, 0.15, 2.6), mat([2.6, 0, -6], [0, 0, -0.15]));
      k.add('hull', G.box(0.2, 1.8, 2.6), mat([0, 2.2, -7]));
    },
    engines: [{ p: [0.8, 0, -9], r: 0.6, len: 10, mirror: true }],
    slots: { g: [[0.5, 7.5, 1, 0.4], [-0.5, 7.5, 1, 0.4]], t: [[1.0, -3, -1, 0.45]], m: [[0, 9, -1, 0.5], [0, -3, 1, 0.5]] },
  },
  // clan saw fighter: a spoked circular saw ring bolted in front of the cockpit
  ratchet: {
    name: 'Ratchet', style: 'pirate', radius: 8, cockpit: [0, 1.2, 2.6], nav: [2.1, -0.3, -2], beacon: [0, 1.5, -4],
    parts: [
      { s: [[-6, 2.4, 1.2, 1.0, 0, 2.2], [-2, 3.0, 1.4, 1.2, 0, 2.2], [3, 2.6, 1.2, 1.0, 0, 2.2], [5, 1.6, 0.8, 0.7, 0, 2.2]] },
      { key: 'glass', s: [[1, 1.4, 0.05, 0, 1.0, 2], [2.4, 1.2, 0.4, 0, 0.9, 2], [3.8, 0.4, 0.05, 0, 0.5, 2]] },
    ],
    extra: (k) => {
      k.add('metal', G.torus(2.4, 0.18, 8, 40), mat([0, 0, 6.5]));
      for (const [x, y, a] of [[2.600, 0.000, 0.0000], [2.402, 0.995, 0.3927], [1.838, 1.838, 0.7854], [0.995, 2.402, 1.1781], [0.000, 2.600, 1.5708], [-0.995, 2.402, 1.9635], [-1.838, 1.838, 2.3562], [-2.402, 0.995, 2.7489], [-2.600, 0.000, 3.1416], [-2.402, -0.995, 3.5343], [-1.838, -1.838, 3.9270], [-0.995, -2.402, 4.3197], [-0.000, -2.600, 4.7124], [0.995, -2.402, 5.1051], [1.838, -1.838, 5.4978], [2.402, -0.995, 5.8905]]) k.add('accent', G.box(0.4, 0.5, 0.15), mat([x, y, 6.5], [0, 0, a]));
      k.add('dark', G.cyl(0.6, 0.6, 2.2, 12), mat([0, 0, 5.9], ALONG_Z));
      for (const a of [0, Math.PI / 2]) k.add('metal', G.box(0.25, 4.8, 0.2), mat([0, 0, 6.5], [0, 0, a]));
      k.addMirrored('dark', G.rbox(1, 1, 4, 0.15), mat([1.6, -0.3, -2]));
    },
    engines: [{ p: [0, 0, -6], r: 1.0, len: 12 }],
    slots: { g: [[0.7, 2, -1, 0.4], [-0.7, 2, -1, 0.4]] },
  },
  // clan flagship: a gun-decked hull with a stern castle and a sail on a mast
  galleon: {
    name: 'Galleon', style: 'pirate', radius: 22, cockpit: [0, 5, -8.7], nav: [4.5, 0.2, 0], beacon: [0, 11, 2],
    parts: [
      { s: [[-16, 7, 3, 3.4, 0, 3], [-10, 8, 3.2, 3.8, 0, 3], [6, 7.4, 3, 3.4, 0, 3], [13, 4.6, 2.2, 2.4, 0, 2.6], [17, 1.6, 1, 1.2, 0, 2.2]] },
    ],
    extra: (k) => {
      k.add('hull', G.rbox(6.4, 4, 7, 0.3), mat([0, 4, -12]));
      k.add('accent', G.box(6.5, 0.5, 7.1), mat([0, 5.6, -12]));
      k.add('glass', G.box(5, 0.5, 0.2), mat([0, 5, -8.45]));
      k.addMirrored('dark', G.rbox(1.2, 2, 18, 0.2), mat([3.9, 0.2, 0]));
      for (let z = -6; z <= 8; z += 2) k.addMirrored('metal', G.box(0.3, 0.5, 0.6), mat([4.55, 0.5, z]));
      k.add('metal', G.cyl(0.25, 0.3, 8, 8), mat([0, 6.8, 2]));
      k.add('metal', G.box(8, 0.25, 0.25), mat([0, 10, 2]));
      k.add('accent', G.box(7.6, 4.5, 0.08), mat([0, 7.6, 2.2]));
      k.add('accent', G.cyl(0.05, 0.8, 4, 8), mat([0, -0.5, 18.5], ALONG_Z));
    },
    engines: [{ p: [2.0, 0, -16], r: 1.3, len: 14, mirror: true }, { p: [0, -1.8, -16], r: 0.9, len: 10 }],
    slots: { g: [[0.8, 13, 1, 0.55], [-0.8, 13, 1, 0.55]], t: [[3.9, 4, 1, 0.7], [-3.9, 4, 1, 0.7], [3.9, -4, 1, 0.7], [-3.9, -4, 1, 0.7], [0, 8, 1, 0.6], [0, -4, -1, 0.7]], m: [[1.5, -5, 1, 0.5], [-1.5, -5, 1, 0.5]] },
  },
  // combine pursuit interceptor: a long block with four drive pods on X struts
  warrant: {
    name: 'Warrant', style: 'armor', radius: 9, cockpit: [0, 1.0, 3.5], nav: [3.6, 1.98, -4], beacon: [0, 0.9, -5],
    hs: [[0, 0, -3, 3.5], [0, 0, 3, 2], [0, 0, 7, 1.2]],
    parts: [],
    extra: (k) => {
      k.add('hull', G.rbox(2.4, 1.6, 12, 0.2), mat([0, 0, 0]));
      k.add('hull', G.rbox(1.6, 1.0, 3, 0.2), mat([0, -0.1, 7.2]));
      k.add('glass', G.box(1.4, 0.35, 1.6), mat([0, 0.9, 3.5]));
      k.add('accent', G.box(2.44, 0.3, 1), mat([0, 0.66, 0]));
      for (const a of [0.6, -0.6]) k.add('dark', G.box(7.0, 0.4, 1.2), mat([0, 0, -4], [0, 0, a]));
      for (const x of [2.89, -2.89]) for (const y of [1.98, -1.98]) k.add('hull', G.rbox(1.4, 1.4, 5, 0.2), mat([x, y, -4]));
    },
    engines: [{ p: [2.89, 1.98, -6.5], r: 0.55, len: 9, mirror: true }, { p: [2.89, -1.98, -6.5], r: 0.55, len: 9, mirror: true }],
    slots: { g: [[0.4, 7.5, 1, 0.4], [-0.4, 7.5, 1, 0.4]], t: [[0, -2, 1, 0.5]], m: [[0, -1, -1, 0.45]] },
  },
  // billfish interceptor: a long spear nose and a tall dorsal sail
  marlin: {
    name: 'Marlin', style: 'sleek', radius: 9, cockpit: [0, 0.9, 2.0], nav: [3.75, -0.2, -2.5], beacon: [0, 2.45, -1.5],
    parts: [
      { s: [[-6, 1.8, 0.9, 0.8, 0, 2.2], [-2, 2.2, 1.1, 0.9, 0, 2.2], [3, 1.8, 0.9, 0.7, 0, 2.2], [6, 0.8, 0.4, 0.35, 0, 2.2]] },
      { key: 'glass', s: [[0.5, 1.0, 0.05, 0, 0.75, 2], [2, 0.9, 0.4, 0, 0.7, 2], [3.6, 0.3, 0.05, 0, 0.4, 2]] },
    ],
    extra: (k) => {
      k.add('metal', G.cyl(0.03, 0.3, 7, 8), mat([0, 0, 9.3], ALONG_Z));
      k.add('accent', G.box(0.12, 1.6, 6), mat([0, 1.6, -1.5]));
      k.addMirrored('hull', G.box(3.2, 0.15, 2.2), mat([2.2, -0.2, -2.5], [0, 0.35, 0]));
      k.addMirrored('hull', G.box(0.12, 1.0, 1.4), mat([0.5, -0.9, -4.8], [0, 0, -0.5]));
    },
    engines: [{ p: [0, 0, -6], r: 0.7, len: 9 }],
    slots: { g: [[0.5, 3, -1, 0.4], [-0.5, 3, -1, 0.4]], m: [[0, -2, -1, 0.4]] },
  },
  // bulk trader with outrigger container racks on struts
  carrack: {
    name: 'Carrack', style: 'std', radius: 18, tile: 7, cockpit: [0, 2.8, 8.8], nav: [7.25, 0, 0], beacon: [0, 3.4, 8],
    parts: [
      { s: [[-12, 4, 2.2, 2, 0, 3], [-8, 4.6, 2.4, 2.2, 0, 3], [8, 4.4, 2.2, 2, 0, 3], [12, 3, 1.6, 1.4, 0, 2.6], [14, 1.2, 0.6, 0.6, 0, 2.2]] },
    ],
    windows: [{ part: 0, ys: [0.6], z0: 4, z1: 10, step: 1.5, h: 0.4 }],
    extra: (k) => {
      k.add('hull', G.rbox(3, 1.4, 3, 0.2), mat([0, 2.6, 8]));
      k.add('glass', G.box(2.6, 0.4, 0.15), mat([0, 2.8, 9.52]));
      for (const z of [-6, 0, 6]) k.addMirrored('metal', G.box(3, 0.4, 0.6), mat([3.6, 0, z]));
      k.addMirrored('dark', G.box(0.3, 0.3, 18), mat([5.2, 0, 0]));
      for (const [z, m] of [[-6, 'accent'], [-1.6, 'dark'], [2.8, 'accent']]) k.addMirrored(m, G.box(2, 2, 4), mat([6.2, 0, z]));
    },
    engines: [{ p: [1.6, 0, -12], r: 1.1, len: 12, mirror: true }],
    slots: { t: [[0, -4, 1, 0.45], [0, 4, -1, 0.45]] },
  },
  // gunship built behind one huge armoured sensor eye
  cyclops: {
    name: 'Cyclops', style: 'armor', radius: 16, cockpit: [0, 3.5, -2.6], nav: [3.1, 0, -4], beacon: [0, 4.1, -4], hs: [[0, 0, 5.5, 3.4]],
    parts: [
      { s: [[-12, 4, 2, 2, 0, 2.4], [-8, 5, 2.6, 2.6, 0, 2.4], [2, 5, 2.8, 2.8, 0, 2.4], [4, 4.6, 2.6, 2.6, 0, 2.4]] },
    ],
    extra: (k) => {
      k.add('hull', G.sphere(3.4, 24, 16), mat([0, 0, 5.5]));
      k.add('dark', G.cyl(1.6, 1.6, 0.6, 24), mat([0, 0, 8.7], ALONG_Z));
      k.add('glass', G.sphere(1.2, 16, 12), mat([0, 0, 8.9]));
      k.add('accent', G.torus(1.7, 0.12, 8, 32), mat([0, 0, 9.0]));
      k.add('hull', G.rbox(2, 1.6, 3, 0.2), mat([0, 3.3, -4]));
      k.add('glass', G.box(1.6, 0.35, 0.15), mat([0, 3.5, -2.48]));
      k.addMirrored('dark', G.rbox(1, 2.6, 10, 0.2), mat([2.6, 0, -4]));
      k.addMirrored('hull', G.box(0.2, 2.4, 3), mat([1.6, 2.2, -10.5], [0, 0, -0.4]));
    },
    engines: [{ p: [1.2, 1.0, -12], r: 0.9, len: 12, mirror: true }, { p: [1.2, -1.0, -12], r: 0.9, len: 12, mirror: true }],
    slots: { g: [[1.2, 5, 1, 0.55], [-1.2, 5, 1, 0.55]], t: [[0, -7, 1, 0.6], [0, -1, 1, 0.6], [0, -4, -1, 0.6]], m: [[1.4, -6.5, 1, 0.5], [-1.4, -6.5, 1, 0.5]] },
  },
  // heavy cruiser on inverted gull wings with drive pods at the knees
  condor: {
    name: 'Condor', style: 'std', radius: 20, cockpit: [0, 3.7, -4.1], nav: [12.2, 0.55, -5], beacon: [0, 4.4, -6],
    parts: [
      { s: [[-16, 4, 2.4, 2.2, 0, 2.4], [-10, 5, 3, 2.6, 0, 2.4], [8, 4.6, 2.8, 2.4, 0, 2.4], [14, 2.6, 1.6, 1.4, 0, 2.4], [17, 0.8, 0.5, 0.5, 0, 2]] },
    ],
    extra: (k) => {
      k.addMirrored('hull', G.box(5, 0.4, 8), mat([4.2, -1.0, -4], [0, 0, -0.4]));
      k.addMirrored('hull', G.box(6, 0.35, 6), mat([9.4, -1.23, -4], [0, 0, 0.25]));
      k.addMirrored('dark', G.cyl(0.8, 0.8, 7, 12), mat([6.5, -2.0, -3], ALONG_Z));
      k.addMirrored('accent', G.box(0.25, 2, 3), mat([12.2, -0.5, -5]));
      k.add('hull', G.rbox(2.6, 1.8, 4, 0.2), mat([0, 3.4, -6]));
      k.add('glass', G.box(2.2, 0.4, 0.15), mat([0, 3.7, -3.98]));
    },
    engines: [{ p: [1.4, 0, -16], r: 1.1, len: 14, mirror: true }, { p: [6.5, -2.0, -6.5], r: 0.75, len: 10, mirror: true }],
    slots: { g: [[0.9, 12, 1, 0.55], [-0.9, 12, 1, 0.55]], t: [[0, 4, 1, 0.65], [0, -12, 1, 0.6], [0, 0, -1, 0.65], [0, -9, -1, 0.6]], m: [[1.4, 8, -1, 0.5], [-1.4, 8, -1, 0.5], [0, -1, 1, 0.5]] },
  },
  // clan beetle: a round body under two raised shell plates, with six legs and mandibles
  scarab: {
    name: 'Scarab', style: 'pirate', radius: 10, cockpit: [0, 0.7, 8.6], nav: [3.75, -1.5, 3], beacon: [0, 2.0, -5.5],
    parts: [
      { s: [[-7, 3, 1.2, 1.0, 0, 2], [-4, 5, 2.2, 1.4, 0, 2], [3, 5, 2.2, 1.4, 0, 2], [6, 3.4, 1.4, 1.0, 0, 2], [8, 1.8, 0.8, 0.6, 0, 2]] },
    ],
    extra: (k) => {
      k.add('hull', G.sphere(1.1, 16, 12), mat([0, 0.1, 8.3]));
      k.add('glass', G.sphere(0.6, 12, 8), mat([0, 0.7, 8.6]));
      k.addMirrored('metal', G.box(0.3, 0.3, 2.4), mat([0.8, -0.2, 9.6], [0, -0.4, 0]));
      k.addMirrored('accent', G.rbox(2.4, 0.35, 8, 0.15), mat([1.4, 1.9, -0.5], [0, 0, -0.35]));
      for (const z of [-3, 0, 3]) k.addMirrored('dark', G.box(2.2, 0.25, 0.3), mat([2.8, -1.0, z], [0, 0, -0.5]));
    },
    engines: [{ p: [0.9, 0, -7], r: 0.6, len: 9, mirror: true }],
    slots: { g: [[0.6, 6, -1, 0.45], [-0.6, 6, -1, 0.45]], t: [[0, 4.5, 1, 0.5], [0, -2, -1, 0.55]], m: [[0, -5.5, 1, 0.45]] },
  },
  // clan hopper fighter with long folded hind legs and antennae
  cricket: {
    name: 'Cricket', style: 'pirate', radius: 7, cockpit: [0, 0.8, 1.6], nav: [0.9, -1.35, -0.6], beacon: [0, 0.85, -3],
    parts: [
      { s: [[-4, 1.6, 0.8, 0.7, 0, 2], [-1, 2.0, 1.0, 0.8, 0, 2], [2.5, 1.6, 0.8, 0.6, 0, 2], [4, 0.8, 0.4, 0.3, 0, 2]] },
      { key: 'glass', s: [[0.5, 1.0, 0.05, 0, 0.75, 2], [1.6, 0.9, 0.35, 0, 0.7, 2], [2.8, 0.3, 0.05, 0, 0.4, 2]] },
    ],
    extra: (k) => {
      k.addMirrored('accent', G.box(0.3, 0.35, 3.2), mat([0.85, 1.0, -2.0], [0.5, 0, 0]));
      k.addMirrored('dark', G.box(0.25, 0.25, 3.8), mat([0.9, 0.28, -2.2], [0.89, 0, 0]));
      k.addMirrored('dark', G.box(0.5, 0.15, 1.2), mat([0.9, -1.25, -0.6]));
      k.addMirrored('metal', G.cyl(0.02, 0.04, 3, 6), mat([0.3, 0.5, 5.2], [1.2, 0, -0.2]));
    },
    engines: [{ p: [0, 0, -4], r: 0.6, len: 8 }],
    slots: { g: [[0.5, 1.5, -1, 0.35], [-0.5, 1.5, -1, 0.35]] },
  },
  // combine sensor corvette with a stack of flat sensor plates on its back
  assessor: {
    name: 'Assessor', style: 'armor', radius: 10, cockpit: [0, 0.75, 8.5], nav: [2.45, -0.3, -5], beacon: [0, 2.8, -1],
    hs: [[0, 0, -3.5, 3], [0, 0, 3.5, 3], [0, 0, 8.2, 1.6]],
    parts: [],
    extra: (k) => {
      k.add('hull', G.rbox(2.6, 2, 14, 0.2), mat([0, 0, 0]));
      k.add('hull', G.rbox(2, 1.4, 3, 0.2), mat([0, 0, 8.2]));
      k.add('glass', G.box(1.4, 0.35, 1.4), mat([0, 0.75, 8.5]));
      k.add('accent', G.box(2.64, 0.3, 1), mat([0, 0.86, 4]));
      k.add('metal', G.box(0.4, 1.7, 0.4), mat([0, 1.85, -1]));
      for (let i = 0; i < 4; i++) k.add('dark', G.box(4.5, 0.12, 3), mat([0, 1.3 + i * 0.45, -1]));
      k.addMirrored('hull', G.rbox(1.2, 1.2, 5, 0.2), mat([1.85, -0.3, -5]));
    },
    engines: [{ p: [1.85, -0.3, -7.5], r: 0.5, len: 9, mirror: true }, { p: [0, 0, -7], r: 0.7, len: 10 }],
    slots: { g: [[0.5, 8, -1, 0.4], [-0.5, 8, -1, 0.4]], t: [[0, 4.5, 1, 0.5], [0, -5, 1, 0.5]], m: [[0, -2, -1, 0.45]] },
  },
  // clan flagship: a long-necked dragon with bat wings, horns, a spiked tail and a glowing maw
  dragon: {
    name: 'Dragon', style: 'pirate', radius: 24, cockpit: [0, 3.2, 5.5], nav: [17.2, 5.5, -1], beacon: [0, 3.05, -3.5],
    parts: [
      { s: [[-10, 5, 2.2, 2.0, 0, 2.4], [-6, 7, 3, 2.6, 0, 2.4], [2, 7, 3, 2.6, 0, 2.4], [6, 5, 2.4, 2.0, 0.4, 2.4], [9, 3, 1.4, 1.2, 1.0, 2.2]] },
      { s: [[8, 2.8, 1.3, 1.1, 1.2, 2.2], [12, 2.2, 1.1, 0.9, 2.0, 2.2], [15.5, 2.2, 1.1, 0.9, 2.6, 2.2]] },
      { s: [[15, 3.0, 1.2, 1.0, 2.8, 2.2], [18, 3.0, 1.0, 1.0, 2.7, 2.2], [21, 1.6, 0.6, 0.6, 2.5, 2], [22.5, 0.6, 0.2, 0.3, 2.4, 2]] },
      { key: 'dark', s: [[16, 2.4, 0.3, 0.6, 1.4, 2], [21, 1.4, 0.2, 0.4, 1.4, 2], [22, 0.6, 0.1, 0.2, 1.4, 2]] },
      { s: [[-26, 0.3, 0.2, 0.2, -0.5, 2], [-18, 1.4, 0.8, 0.7, 0, 2], [-10, 2.6, 1.4, 1.2, 0.4, 2.2]] },
      { key: 'glass', s: [[4, 1.4, 0.05, 0, 2.7, 2], [5.5, 1.2, 0.45, 0, 2.6, 2], [6.8, 0.4, 0.05, 0, 2.4, 2]] },
    ],
    fins: [{ pts: [[-7, 0], [3, 0], [5, 6], [2, 13], [-1, 15], [-2, 10], [-5, 12], [-6, 7], [-8, 5]], t: 0.25, at: [3.2, 1.2, 0], roll: -1.27, mirror: true, key: 'dark' }],
    extra: (k) => {
      k.add('amber', G.box(1.4, 0.3, 5.5), mat([0, 1.75, 18.7]));
      k.addMirrored('amber', G.sphere(0.3, 10, 8), mat([1.1, 3.4, 18.5]));
      k.addMirrored('metal', G.cyl(0.05, 0.3, 3, 8), mat([0.9, 4.25, 15.2], [-1.05, 0, 0]));
      for (const [z, y, h] of [[9, 2.6, 1.2], [12, 3.0, 1.2], [-12, 1.5, 1.2], [-15, 1.15, 1.0], [-18, 0.8, 0.8], [-21, 0.4, 0.6]]) k.add('accent', G.cyl(0.02, 0.35, h, 8), mat([0, y + h / 2 - 0.1, z]));
    },
    engines: [{ p: [2.2, 0, -10], r: 1.1, len: 14, mirror: true }],
    slots: { g: [[0.8, 19, -1, 0.5], [-0.8, 19, -1, 0.5]], t: [[0, 1, 1, 0.7], [0, -6, 1, 0.7], [0, -2, -1, 0.7], [0, -7, -1, 0.6]], m: [[2, -2, 1, 0.5], [-2, -2, 1, 0.5]] },
  },
  // clan gunship with three snarling heads, each carrying a gun
  hellhound: {
    name: 'Hellhound', style: 'pirate', radius: 11, cockpit: [0, 2.0, -1], nav: [2.75, 0, -2.5], beacon: [0, 1.75, -6],
    parts: [
      { s: [[-7, 3.6, 1.4, 1.2, 0, 2.4], [-4, 5.2, 1.9, 1.6, 0, 2.4], [1, 5.6, 1.8, 1.5, 0, 2.4], [3, 5.0, 1.4, 1.2, 0, 2.4]] },
      { s: [[2, 1.8, 1.0, 0.9, 0.1, 2.2], [5, 1.9, 0.9, 0.8, 0.1, 2.2], [7.5, 1.2, 0.5, 0.5, 0, 2], [8.8, 0.4, 0.15, 0.2, 0, 2]] },
      { at: [1.9, -0.2, 0], mirror: true, s: [[1.5, 1.6, 0.9, 0.8, 0, 2.2], [4, 1.7, 0.8, 0.7, 0, 2.2], [6.2, 1.1, 0.45, 0.45, 0, 2], [7.4, 0.4, 0.15, 0.2, 0, 2]] },
      { key: 'glass', s: [[-2.5, 1.6, 0.05, 0, 1.7, 2], [-1, 1.4, 0.45, 0, 1.6, 2], [0.5, 0.5, 0.05, 0, 1.45, 2]] },
    ],
    extra: (k) => {
      k.add('accent', G.torus(0.95, 0.12, 6, 20), mat([0, 0.1, 3.4]));
      k.addMirrored('accent', G.torus(0.85, 0.12, 6, 20), mat([1.9, -0.2, 3.4]));
      for (const [x, y] of [[0.5, 1.3], [-0.5, 1.3], [1.45, 0.9], [2.35, 0.9]]) k.addMirrored('dark', G.cyl(0.02, 0.25, 0.8, 6), mat([x, y, 3.6], [-0.4, 0, 0]));
      k.addMirrored('amber', G.sphere(0.14, 8, 6), mat([0.55, 0.55, 6.3]));
      for (const x of [1.4, 2.4]) k.addMirrored('amber', G.sphere(0.13, 8, 6), mat([x, 0.2, 5.2]));
      for (const z of [-6, -2.5]) k.add('dark', G.cyl(0.02, 0.3, 1.0, 6), mat([0, 1.9, z], [-0.5, 0, 0]));
    },
    engines: [{ p: [1.1, 0, -7], r: 0.7, len: 9, mirror: true }],
    slots: { g: [[0, 7, -1, 0.45], [1.9, 5.8, -1, 0.4], [-1.9, 5.8, -1, 0.4]], t: [[0, -4.5, 1, 0.55]], m: [[0, -3, -1, 0.45]] },
  },
  // clan brawler swinging a spiked wrecking ball on a chain from a forward boom
  wrecker: {
    name: 'Wrecker', style: 'pirate', radius: 13, cockpit: [0, 2.4, -3], nav: [2.25, 0.8, -6.2], beacon: [0, 3.95, 11],
    parts: [
      { s: [[-7, 4.2, 1.8, 1.6, 0, 3.2], [-3, 4.8, 2.2, 1.8, 0, 3.2], [3, 4.6, 2.0, 1.7, 0, 3.2], [5, 3.6, 1.4, 1.3, 0, 3]] },
      { key: 'glass', s: [[-4.5, 2.4, 0.05, 0, 2.15, 2.4], [-3, 2.2, 0.6, 0, 2.1, 2.4], [-1.5, 1.0, 0.1, 0, 1.9, 2.4]] },
    ],
    extra: (k) => {
      k.add('accent', G.box(0.6, 0.6, 10), mat([0, 2.9, 6.4], [-0.15, 0, 0]));
      k.addMirrored('metal', G.box(0.25, 0.25, 4), mat([0.5, 2.6, 4], [-0.35, 0.12, 0]));
      [3.2, 2.65, 2.1, 1.55, 1.0, 0.45].forEach((y, i) => k.add('metal', G.torus(0.35, 0.09, 5, 12), mat([0, y, 11.1], [0, i % 2 ? Math.PI / 2 : 0, 0], [0.7, 1, 1])));
      k.add('dark', G.sphere(1.6, 16, 12), mat([0, -1.4, 11.1]));
      for (const r of [[0, 0, -Math.PI / 2], [0, 0, Math.PI / 2], [Math.PI / 2, 0, 0], [-Math.PI / 2, 0, 0], [Math.PI, 0, 0]]) {
        const d = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(...r));
        k.add('metal', G.cyl(0.02, 0.25, 0.9, 6), mat([d.x * 1.9, -1.4 + d.y * 1.9, 11.1 + d.z * 1.9], r));
      }
      k.addMirrored('dark', G.rbox(0.3, 2.2, 7, 0.1), mat([2.35, -0.2, -1]));
    },
    engines: [{ p: [1.3, 0, -7], r: 0.8, len: 10, mirror: true }],
    slots: { g: [[0.8, 3.5, -1, 0.45], [-0.8, 3.5, -1, 0.45]], t: [[0, -6, 1, 0.55], [0, -3, -1, 0.55]] },
  },
  // clan boarding craft: a black abdomen and thorax on eight jointed legs, with fangs and a cluster of eyes
  spider: {
    name: 'Spider', style: 'pirate', radius: 10, cockpit: [0, 1.6, 2.4], nav: [2.3, 0.4, -3], beacon: [0, 2.05, -6],
    parts: [
      { s: [[-7, 2.4, 1.2, 1.0, 0.4, 2], [-5, 4.4, 2.2, 1.8, 0.4, 2], [-2, 4.6, 2.3, 1.9, 0.4, 2], [0, 3.0, 1.4, 1.2, 0.2, 2]] },
      { s: [[-0.5, 2.6, 1.2, 1.0, 0, 2.2], [2, 3.2, 1.4, 1.1, 0, 2.2], [4.5, 2.6, 1.1, 0.9, 0, 2.2], [6, 1.4, 0.6, 0.5, 0, 2]] },
      { key: 'glass', s: [[1, 1.4, 0.05, 0, 1.15, 2], [2.4, 1.3, 0.5, 0, 1.15, 2], [3.8, 0.6, 0.1, 0, 1.0, 2]] },
    ],
    extra: (k) => {
      const seg = (key, a, b, t) => {
        const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
        d.normalize();
        k.addMirrored(key, G.box(L + t, t, t), mat([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [0, Math.atan2(-d.z, d.x), Math.asin(d.y)]));
      };
      [[3.6, 1.6, 3.0], [2.2, 0.5, 1.0], [0.6, -0.5, -1.0], [-1.0, -1.6, -3.0]].forEach(([z, sk, sf]) => {
        const root = [1.0, 0.2, z], knee = [4.0, 2.1, z + sk], foot = [5.6, -2.0, z + sf];
        seg('hull', root, knee, 0.36);
        seg('dark', knee, foot, 0.3);
        k.addMirrored('accent', G.sphere(0.3, 8, 6), mat(knee));
      });
      k.addMirrored('metal', G.cyl(0.03, 0.15, 0.8, 6), mat([0.35, -0.58, 5.88], [2.36, 0, 0]));
      for (const p of [[0.3, 0.45, 5.6], [0.6, 0.3, 5.3], [0.25, 0.65, 5.2]]) k.addMirrored('amber', G.sphere(0.13, 8, 6), mat(p));
    },
    engines: [{ p: [0, 0.4, -7], r: 0.8, len: 9 }],
    slots: { g: [[0.5, 4.5, -1, 0.4], [-0.5, 4.5, -1, 0.4]], t: [[0, -3.5, 1, 0.5]], m: [[0, -3.5, -1, 0.45]] },
  },
  // clan raider shaped like a shark: dorsal fin, pectoral fins, a forked tail and gill slits
  shark: {
    name: 'Shark', style: 'pirate', radius: 12, cockpit: [0, 1.7, 2.6], nav: [4.9, -1.38, -3], beacon: [0, 4.75, -1.5],
    parts: [
      { s: [[-9, 0.9, 0.5, 0.5, 0.2, 2], [-6, 2.4, 1.2, 1.1, 0.1, 2.2], [-1, 3.4, 1.7, 1.5, 0, 2.2], [4, 3.0, 1.5, 1.3, 0, 2.2], [7, 1.8, 1.0, 0.9, -0.1, 2.2], [9.5, 0.4, 0.3, 0.3, -0.2, 2]] },
      { key: 'glass', s: [[1, 1.6, 0.05, 0, 1.4, 2], [2.6, 1.4, 0.45, 0, 1.35, 2], [4.2, 0.5, 0.05, 0, 1.2, 2]] },
    ],
    fins: [
      { pts: [[-4.5, 0], [-2, 3.4], [-1, 3.4], [0.5, 0]], t: 0.3, at: [0, 1.4, 0] },
      { pts: [[-1, 0], [-3.5, 3.6], [-2.5, 3.8], [2, 0]], t: 0.22, at: [1.4, -0.5, 0], roll: -1.82, mirror: true },
      { pts: [[-7.5, 0], [-11, 3.4], [-10, 3.4], [-6.5, 0]], t: 0.22, at: [0, 0.2, 0] },
      { pts: [[-7.5, 0], [-10.5, 2.2], [-9.6, 2.2], [-6.5, 0]], t: 0.22, at: [0, 0.2, 0], roll: Math.PI },
    ],
    extra: (k) => {
      for (const z of [4.6, 5.1, 5.6]) k.addMirrored('dark', G.box(0.12, 0.9, 0.12), mat([1.5 - (z - 4) * 0.2, 0, z], [0.3, 0, 0]));
      k.addMirrored('amber', G.sphere(0.16, 8, 6), mat([0.92, 0.35, 6.4]));
      k.add('dark', G.box(1.4, 0.12, 1.2), mat([0, -0.8, 7.6]));
      k.addMirrored('dark', G.rbox(0.9, 0.9, 3, 0.15), mat([1.35, -0.3, -4.2]));
    },
    engines: [{ p: [1.35, -0.3, -5.7], r: 0.5, len: 9, mirror: true }],
    slots: { g: [[0.6, 5, -1, 0.4], [-0.6, 5, -1, 0.4]], t: [[0, -6, 1, 0.5]], m: [[0, -3, -1, 0.45]] },
  },
  // clan fighter on forward-swept wings ending in talons
  harpy: {
    name: 'Harpy', style: 'pirate', radius: 8, cockpit: [0, 1.0, 1.5], nav: [5.2, 0.45, 1.2], beacon: [0, 0.9, -4.3],
    parts: [
      { s: [[-5, 1.4, 0.8, 0.7, 0, 2.2], [-2, 2.0, 1.0, 0.8, 0, 2.2], [2, 1.8, 0.9, 0.7, 0, 2.2], [4.5, 0.9, 0.5, 0.4, -0.05, 2], [6, 0.2, 0.1, 0.1, -0.1, 2]] },
      { key: 'glass', s: [[0, 1.0, 0.05, 0, 0.85, 2], [1.5, 0.9, 0.4, 0, 0.8, 2], [3, 0.3, 0.05, 0, 0.5, 2]] },
    ],
    fins: [
      { pts: [[-4, 0], [-1, 0], [2.6, 4.6], [1.4, 4.8]], t: 0.22, at: [0.8, 0, 0], roll: -1.47, mirror: true },
      { pts: [[-1, 0], [-3, 1.4], [-2.2, 1.5], [0, 0]], t: 0.15, at: [0, 0.8, -0.5], key: 'accent' },
      { pts: [[-5, 0], [-7, 1.6], [-6.3, 1.7], [-3.8, 0]], t: 0.15, at: [0.4, 0.5, 0], roll: -0.6, mirror: true, key: 'accent' },
    ],
    extra: (k) => {
      for (const [x, z] of [[5.3, 2.4], [4.8, 2.2], [5.7, 2.0]]) k.addMirrored('metal', G.cyl(0.02, 0.12, 1.0, 6), mat([x, 0.15, z + 0.43], [2.09, 0, 0]));
    },
    engines: [{ p: [0, 0, -5], r: 0.65, len: 8 }],
    slots: { g: [[2.5, -1, -1, 0.35], [-2.5, -1, -1, 0.35]], m: [[0, -1, -1, 0.35]] },
  },
  // clan torpedo boat: a snaking segmented body behind a hooded cobra head with fangs
  viper: {
    name: 'Viper', style: 'pirate', radius: 15, cockpit: [0, 1.4, 3.5], nav: [1.38, 0, 3.5], beacon: [0, 2.15, 1.5], hs: VIPER_SEGS,
    parts: [
      { s: [[0.5, 2.4, 1.2, 1.1, 0, 2.2], [3.5, 2.8, 1.1, 1.0, 0, 2.2], [6.5, 2.0, 0.75, 0.7, -0.05, 2.2], [8.6, 0.6, 0.25, 0.25, -0.1, 2]] },
      { key: 'glass', s: [[2, 1.4, 0.05, 0, 1.0, 2], [3.5, 1.3, 0.45, 0, 1.0, 2], [5, 0.5, 0.05, 0, 0.9, 2]] },
    ],
    extra: (k) => {
      VIPER_SEGS.forEach(([x, y, z, r], i) => {
        k.add(i % 2 ? 'dark' : 'hull', G.sphere(r, 14, 10), mat([x, y, z], [0, 0, 0], [1, 0.9, 1.25]));
        if (i % 2 === 0) k.add('accent', G.torus(r * 0.98, 0.09, 5, 16), mat([x, y, z], [0, 0, 0], [1, 0.9, 1]));
      });
      k.add('accent', G.sphere(1, 16, 10), mat([0, 0.2, 1.6], [-0.25, 0, 0], [2.6, 2.0, 0.3]));
      k.addMirrored('amber', G.sphere(0.3, 8, 6), mat([1.1, 0.6, 1.3], [-0.25, 0, 0], [1, 1, 0.4]));
      k.addMirrored('amber', G.sphere(0.15, 8, 6), mat([0.85, 0.45, 6.2]));
      k.addMirrored('metal', G.cyl(0.02, 0.1, 0.7, 6), mat([0.4, -0.85, 7.6], [Math.PI, 0, 0]));
    },
    engines: [{ p: [0.48, 0, -14.1], r: 0.55, len: 9 }],
    slots: { g: [[0.5, 5.5, -1, 0.4], [-0.5, 5.5, -1, 0.4]], t: [[-0.6, -8.6, 1, 0.5]], m: [[0.6, -2.2, 1, 0.5], [-0.03, -5.4, 1, 0.5]] },
  },
  empyrean: {
    name: 'Empyrean', style: 'sleek', radius: 46, tile: 9, cockpit: [0, 10.2, -9.4], nav: [15.6, -1, -27], beacon: [0, 12.6, -14],
    hs: [[0, 0, -30, 9], [0, 0, -14, 9], [0, 0, 2, 8], [0, 0, 16, 6], [4.6, 0, 32, 3], [-4.6, 0, 32, 3], [0, 7, -14, 4], [0, 0, -38, 11]],
    parts: [
      // arrowhead main hull ending in two prongs
      { s: [[-38, 7, 4, 3.4, 0, 2.6], [-28, 9.4, 5.2, 4.2, 0, 2.6], [-6, 8.6, 4.6, 3.8, 0, 2.6], [12, 6.6, 3.6, 3, 0, 2.6], [22, 4.6, 2.6, 2.2, 0, 2.6], [25, 2.4, 1.4, 1.2, 0, 2.4]], seg: 36 },
      { mirror: true, at: [4.6, 0, 0], s: [[18, 2.2, 1.8, 1.6, 0, 2.4], [30, 1.8, 1.5, 1.3, 0, 2.4], [40, 1.1, 0.9, 0.8, 0, 2.2], [46, 0.25, 0.2, 0.2, 0, 2]] },
      // command tower with a wraparound bridge window
      { at: [0, 6, 0], s: [[-19, 2.6, 2.8, 2.2, 0, 2.4], [-13, 3.4, 3.6, 2.6, 0, 2.4], [-9, 2.6, 2.6, 2.2, 0, 2.4], [-7.6, 1.2, 1.4, 1.2, 0, 2.2]] },
      { key: 'glass', at: [0, 6, 0], s: [[-10.6, 2.9, 0.05, 0, 3.0, 2.2], [-9.2, 2.3, 0.45, 0, 2.6, 2.2], [-8, 1.0, 0.05, 0, 1.7, 2.2]] },
    ],
    windows: [{ part: 0, ys: [1.6, -0.6], z0: -24, z1: 10, step: 2.4, h: 0.5 }],
    extra: (k) => {
      // spinal lance between the prongs
      k.add('dark', G.cyl(0.9, 1.1, 6, 16), mat([0, 0, 25], ALONG_Z));
      k.add('coil', G.cyl(0.45, 0.45, 18, 12), mat([0, 0, 36], ALONG_Z));
      for (let z = 28; z <= 44; z += 4) k.add('metal', G.torus(0.8, 0.14, 6, 18), mat([0, 0, z]));
      k.add('gun', G.cyl(0.95, 0.6, 1.4, 16), mat([0, 0, 45.4], ALONG_Z));
      k.addMirrored('metal', G.box(4.2, 0.4, 0.6), mat([2.4, 0, 30]));
      k.addMirrored('metal', G.box(4.2, 0.4, 0.6), mat([2.4, 0, 40]));
      // swept stern blades with blue leading edges and tip lights
      k.addMirrored('hull', G.box(9, 0.9, 16), mat([13, -1, -26], [0, 0.42, 0]));
      k.addMirrored('accent', G.box(0.6, 1.0, 16.4), mat([16.2, -1, -24.4], [0, 0.42, 0]));
      k.addMirrored('dark', G.rbox(3, 3, 9, 0.4), mat([15.6, -1, -30]));
      // stern halo ring on four struts
      k.add('accent', G.torus(11.5, 0.55, 8, 64), mat([0, 0, -34]));
      k.add('coil', G.torus(11.5, 0.16, 6, 64), mat([0, 0, -34.7]));
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        k.add('metal', G.box(0.5, 6.4, 0.9), mat([Math.cos(a) * 8.4, Math.sin(a) * 8.4, -34], [0, 0, a - Math.PI / 2]));
      }
      // gold-trimmed dorsal spine and tower masts
      k.add('dark', G.box(1.4, 0.3, 30), mat([0, 4.55, -4]));
      k.add('metal', G.cyl(0.06, 0.1, 3.4, 6), mat([1.2, 12.2, -15]));
      k.add('metal', G.cyl(0.06, 0.1, 2.4, 6), mat([-1.2, 11.8, -16]));
    },
    engines: [{ p: [0, 0, -38.4], r: 3, len: 30 }, { p: [5.4, 0, -37.6], r: 2.1, len: 24, mirror: true }, { p: [15.6, -1, -34.6], r: 1.2, len: 16, mirror: true }],
    slots: { g: [[4.6, 34, 1, 0.65], [-4.6, 34, 1, 0.65]], t: [[0, 10, 1, 0.85], [0, -1, 1, 0.85], [2.4, -27, 1, 0.75], [-2.4, -27, 1, 0.75], [0, 8, -1, 0.85], [0, -20, -1, 0.85], [4.6, 22, -1, 0.6], [-4.6, 22, -1, 0.6]], m: [[2, 15, 1, 0.6], [-2, 15, 1, 0.6], [0, -32, -1, 0.6]] },
  },
  hive: {
    name: 'Hive', style: 'armor', radius: 20, cockpit: [0, 3.6, 9.6], nav: [8.4, 0, -1], beacon: [0, 4.4, 7], hs: [-9, -3, 3, 9].flatMap((z) => [[5.4, 0, z, 3], [-5.4, 0, z, 3]]),
    parts: [
      { s: [[-16, 4, 2, 1.8, 0, 2.4], [-10, 5, 2.4, 2.2, 0, 2.4], [10, 5, 2.4, 2.2, 0, 2.4], [14, 3.6, 1.8, 1.6, 0, 2.4], [17, 1.4, 0.7, 0.6, 0, 2.2]] },
    ],
    extra: (k) => {
      k.addMirrored('dark', G.box(6, 0.4, 22), mat([5.4, 0, -1]));
      k.addMirrored('accent', G.box(0.3, 0.6, 22.2), mat([8.4, 0, -1]));
      for (const z of [-10, -4.5, 1, 6.5]) for (const y of [0.42, -0.42]) for (const x of [4.2, 6.6]) {
        k.addMirrored('hull', G.rbox(0.8, 0.44, 2.2, 0.1), mat([x, y, z]));
        k.addMirrored('dark', G.box(2, 0.08, 0.9), mat([x, y, z - 0.3]));
      }
      k.add('hull', G.rbox(2.6, 2, 3.4, 0.2), mat([0, 3, 8]));
      k.add('glass', G.box(2.4, 0.5, 0.2), mat([0, 3.4, 9.72]));
      k.add('metal', G.cyl(0.05, 0.08, 2, 6), mat([0, 4.8, 7]));
    },
    engines: [{ p: [1.5, 0, -16.3], r: 1.1, len: 12, mirror: true }],
    slots: { g: [[0, 15, -1, 0.45]], t: [[0, 0, 1, 0.6], [0, -8, 1, 0.6], [0, 0, -1, 0.6], [0, -8, -1, 0.6]], m: [[0, 12, 1, 0.5], [0, 4, -1, 0.5]] },
  },
  barnacle: {
    name: 'Barnacle', style: 'pirate', radius: 10, cockpit: [0, 2.4, 5.8], nav: [3.5, 0, -2], beacon: [0, 3.1, -5],
    parts: [
      { s: [[-7, 6, 2.6, 2.4, 0, 2.2], [-3, 7, 3, 2.8, 0, 2.2], [3, 6.6, 2.8, 2.6, 0, 2.2], [6, 4.6, 2, 1.8, 0, 2.2], [8, 1.8, 0.8, 0.7, 0, 2]] },
      { key: 'glass', s: [[4.6, 2, 0.05, 0, 2.0, 2], [6, 1.6, 0.35, 0, 1.7, 2], [7.4, 0.5, 0.05, 0, 1.0, 2]] },
    ],
    extra: (k) => {
      const B = [[0.3, -5], [0.9, -1], [2.2, -4], [2.8, 2], [3.6, -6], [4.2, 0], [5.2, -3], [5.9, 3], [0.5, 2.5], [2.5, -1.5], [3.3, 4], [5.6, -5.5], [1.0, -6], [2.1, 1]];
      B.forEach(([a, z], i) => k.add(i % 3 ? 'dark' : 'accent', G.cyl(0.25, 0.6, 1.1, 8), mat([Math.cos(a) * 3.3, Math.sin(a) * 2.75, z], [0, 0, a - Math.PI / 2])));
      k.addMirrored('dark', G.rbox(2, 2, 2.4, 0.2), mat([1.6, 0, -6.6]));
      k.addMirrored('metal', G.box(0.3, 0.3, 3), mat([3, -1.6, 4]));
      k.add('amber', G.box(0.6, 0.6, 0.2), mat([0, 2.8, -6.2]));
    },
    engines: [{ p: [1.6, 0, -7.9], r: 0.9, len: 10, mirror: true }],
    slots: { g: [[1, 6, -1, 0.4], [-1, 6, -1, 0.4]], t: [[0, 0, 1, 0.55], [0, -5, 1, 0.55], [0, -2, -1, 0.55]], m: [[0, 4, 1, 0.45]] },
  },
  furnace: {
    name: 'Furnace', style: 'pirate', radius: 13, cockpit: [0, 1.2, 7], nav: [2.3, 0, -8], beacon: [0, 2.1, -9], hs: [[0, 0, -1, 3.4]],
    parts: [
      { s: [[3, 2.6, 1.3, 1.2, 0, 2.4], [6, 2.6, 1.3, 1.1, 0, 2.4], [8, 1.8, 0.9, 0.8, 0, 2.4], [9.5, 0.6, 0.3, 0.3, 0, 2]] },
      { s: [[-11, 4, 1.8, 1.8, 0, 2.4], [-8, 4.4, 2, 2, 0, 2.4], [-5, 3.4, 1.6, 1.6, 0, 2.4]] },
      { key: 'glass', s: [[5.5, 1.6, 0.05, 0, 1.1, 2], [7.2, 1.3, 0.3, 0, 1.0, 2], [8.8, 0.4, 0.05, 0, 0.6, 2]] },
    ],
    extra: (k) => {
      k.add('coil', G.sphere(2.6, 20, 14), mat([0, 0, -1]));
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        k.add('metal', G.box(0.3, 0.3, 9), mat([Math.cos(a) * 3.2, Math.sin(a) * 3.2, -1], [0, 0, a]));
      }
      for (const z of [-4, -1, 2]) k.add('dark', G.torus(3.2, 0.18, 6, 24), mat([0, 0, z]));
      k.add('accent', G.box(4.44, 0.5, 1), mat([0, 0, -9.5]));
      k.addMirrored('metal', G.box(0.3, 0.8, 1.6), mat([0.9, -1.4, -8]));
    },
    engines: [{ p: [0, 0, -11.3], r: 1.5, len: 16 }],
    slots: { g: [[0, 7, -1, 0.35]], t: [[0, -8, 1, 0.5], [0, 4, 1, 0.45]], m: [[1.0, -8, -1, 0.45], [-1.0, -8, -1, 0.45]] },
  },
  binder: {
    name: 'Binder', style: 'armor', radius: 14, cockpit: [0, 1.0, 13.4], nav: [4.85, 0, 6], beacon: [0, 4.8, 0], hs: [-8, 0, 8].flatMap((z) => [[4.2, 0, z, 4], [-4.2, 0, z, 4]]).concat([[0, 0, 12.5, 2.6]]),
    parts: [],
    extra: (k) => {
      k.add('dark', G.rbox(2.4, 2.4, 24, 0.2), mat([0, 0, 0]));
      k.addMirrored('hull', G.rbox(1.2, 8, 22, 0.15), mat([4.2, 0, 0]));
      for (const z of [-8, 0, 8]) {
        for (const y of [4.3, -4.3]) k.add('accent', G.box(9.6, 0.6, 1.2), mat([0, y, z]));
        k.add('dark', G.box(6, 0.5, 0.8), mat([0, 0, z]));
      }
      for (const z of [-10.4, 10.4]) k.addMirrored('dark', G.box(1.3, 8.1, 0.4), mat([4.2, 0, z]));
      k.add('hull', G.rbox(5, 4, 3, 0.3), mat([0, 0, 12.5]));
      k.add('glass', G.box(3.6, 0.5, 0.2), mat([0, 1.0, 14.02]));
      k.addMirrored('dark', G.box(0.06, 5, 18), mat([4.81, 0, 0]));
    },
    engines: [{ p: [4.2, 2.5, -11.3], r: 0.7, len: 9, mirror: true }, { p: [4.2, -2.5, -11.3], r: 0.7, len: 9, mirror: true }],
    slots: { g: [[0, 12.5, -1, 0.4]], t: [[4.2, -4, 1, 0.5], [-4.2, -4, 1, 0.5], [4.2, 4, -1, 0.5], [-4.2, 4, -1, 0.5]], m: [[0, -4, 1, 0.5]] },
  },
};
