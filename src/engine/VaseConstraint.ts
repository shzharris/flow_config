import * as THREE from 'three';
import { ASSET_MAP } from '../data/catalog';
import { createRng } from './procedural/prng';
import type {
  AssetId,
  StemInstance,
  StemPose,
  VaseGeometryProfile,
  VaseId,
} from '../types/bouquet';

const TWO_PI = Math.PI * 2;
const STEM_CLEARANCE = 0.032;
const OUTER_CLEARANCE = 0.055;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function wrapAngle(a: number): number {
  const r = a % TWO_PI;
  return r < 0 ? r + TWO_PI : r;
}

/**
 * Piecewise linear interpolation over (y, radius) profile knots.
 */
function sampleProfile(knots: ReadonlyArray<readonly [number, number]>, y: number): number {
  if (y <= knots[0][0]) return knots[0][1];
  const last = knots[knots.length - 1];
  if (y >= last[0]) return last[1];
  for (let i = 0; i < knots.length - 1; i++) {
    const [y0, r0] = knots[i];
    const [y1, r1] = knots[i + 1];
    if (y >= y0 && y <= y1) {
      const t = (y - y0) / Math.max(1e-5, y1 - y0);
      return r0 + (r1 - r0) * t;
    }
  }
  return last[1];
}

// Shared lathe profiles (outer wall) so geometry & constraint solver stay 100% in sync!
export const VASE_OUTER_KNOTS: Record<VaseId, ReadonlyArray<readonly [number, number]>> = {
  'pink-bulbous': [
    [0.0, 0.34],
    [0.06, 0.44],
    [0.24, 0.62],
    [0.52, 0.72],
    [0.82, 0.67],
    [1.06, 0.47],
    [1.24, 0.25],
    [1.46, 0.22],
    [1.60, 0.27],
  ],
  'drip-cylinder': [
    [0.0, 0.43],
    [0.08, 0.46],
    [0.45, 0.46],
    [1.0, 0.47],
    [1.42, 0.48],
    [1.54, 0.49],
  ],
  'mason-jar': [
    [0.0, 0.44],
    [0.08, 0.50],
    [0.32, 0.53],
    [0.92, 0.53],
    [1.14, 0.47],
    [1.28, 0.36],
    [1.44, 0.37],
    [1.48, 0.39],
  ],
  'blue-bowl': [
    [0.0, 0.42],
    [0.08, 0.58],
    [0.26, 0.74],
    [0.48, 0.80],
    [0.64, 0.74],
    [0.72, 0.69],
  ],
  'ribbed-glass': [
    [0.0, 0.36],
    [0.08, 0.44],
    [0.36, 0.52],
    [0.76, 0.50],
    [1.14, 0.36],
    [1.42, 0.28],
    [1.62, 0.31],
  ],
  'terracotta-pitcher': [
    [0.0, 0.40],
    [0.08, 0.49],
    [0.34, 0.62],
    [0.72, 0.63],
    [1.08, 0.48],
    [1.34, 0.31],
    [1.56, 0.34],
  ],
};

function makeInnerProfile(
  outerKnots: ReadonlyArray<readonly [number, number]>,
  wallThickness: number
): (y: number) => number {
  return (y: number) => Math.max(0.08, sampleProfile(outerKnots, y) - wallThickness);
}

function makeOuterProfile(
  outerKnots: ReadonlyArray<readonly [number, number]>
): (y: number) => number {
  return (y: number) => sampleProfile(outerKnots, y);
}

export const VASE_PROFILES: Record<VaseId, VaseGeometryProfile> = {
  'pink-bulbous': {
    id: 'pink-bulbous',
    neckY: 1.58,
    neckRadius: 0.19,
    bottomY: 0.08,
    waterLevel: 0.95,
    mouthType: 'narrow',
    anchorMode: 'neck',
    kenzanHeight: 0,
    kenzanRadius: 0.19,
    maxTilt: 0.78,
    minHeight: 0.52,
    maxHeight: 2.35,
    defaultHeight: 1.48,
    isTransparent: false,
    innerRadiusAt: makeInnerProfile(VASE_OUTER_KNOTS['pink-bulbous'], 0.045),
    outerRadiusAt: makeOuterProfile(VASE_OUTER_KNOTS['pink-bulbous']),
  },
  'drip-cylinder': {
    id: 'drip-cylinder',
    neckY: 1.52,
    neckRadius: 0.41,
    bottomY: 0.09,
    waterLevel: 1.0,
    mouthType: 'medium',
    anchorMode: 'neck',
    kenzanHeight: 0,
    kenzanRadius: 0.41,
    maxTilt: 0.88,
    minHeight: 0.52,
    maxHeight: 2.35,
    defaultHeight: 1.45,
    isTransparent: false,
    innerRadiusAt: makeInnerProfile(VASE_OUTER_KNOTS['drip-cylinder'], 0.05),
    outerRadiusAt: makeOuterProfile(VASE_OUTER_KNOTS['drip-cylinder']),
  },
  'mason-jar': {
    id: 'mason-jar',
    neckY: 1.46,
    neckRadius: 0.31,
    bottomY: 0.07,
    waterLevel: 1.02,
    mouthType: 'medium',
    anchorMode: 'neck',
    kenzanHeight: 0,
    kenzanRadius: 0.31,
    maxTilt: 0.86,
    minHeight: 0.50,
    maxHeight: 2.30,
    defaultHeight: 1.42,
    isTransparent: true,
    innerRadiusAt: makeInnerProfile(VASE_OUTER_KNOTS['mason-jar'], 0.036),
    outerRadiusAt: makeOuterProfile(VASE_OUTER_KNOTS['mason-jar']),
  },
  'blue-bowl': {
    id: 'blue-bowl',
    neckY: 0.71,
    neckRadius: 0.62,
    bottomY: 0.09,
    waterLevel: 0.50,
    mouthType: 'wide',
    anchorMode: 'kenzan',
    kenzanHeight: 0.06,
    kenzanRadius: 0.24,
    maxTilt: 0.84,
    minHeight: 1.10,
    maxHeight: 2.50,
    defaultHeight: 1.72,
    isTransparent: false,
    innerRadiusAt: makeInnerProfile(VASE_OUTER_KNOTS['blue-bowl'], 0.055),
    outerRadiusAt: makeOuterProfile(VASE_OUTER_KNOTS['blue-bowl']),
  },
  'ribbed-glass': {
    id: 'ribbed-glass',
    neckY: 1.60,
    neckRadius: 0.25,
    bottomY: 0.08,
    waterLevel: 1.05,
    mouthType: 'narrow',
    anchorMode: 'neck',
    kenzanHeight: 0,
    kenzanRadius: 0.25,
    maxTilt: 0.82,
    minHeight: 0.52,
    maxHeight: 2.35,
    defaultHeight: 1.48,
    isTransparent: true,
    innerRadiusAt: makeInnerProfile(VASE_OUTER_KNOTS['ribbed-glass'], 0.042),
    outerRadiusAt: makeOuterProfile(VASE_OUTER_KNOTS['ribbed-glass']),
  },
  'terracotta-pitcher': {
    id: 'terracotta-pitcher',
    neckY: 1.54,
    neckRadius: 0.27,
    bottomY: 0.09,
    waterLevel: 0.96,
    mouthType: 'narrow',
    anchorMode: 'neck',
    kenzanHeight: 0,
    kenzanRadius: 0.27,
    maxTilt: 0.82,
    minHeight: 0.52,
    maxHeight: 2.35,
    defaultHeight: 1.46,
    isTransparent: false,
    innerRadiusAt: makeInnerProfile(VASE_OUTER_KNOTS['terracotta-pitcher'], 0.052),
    outerRadiusAt: makeOuterProfile(VASE_OUTER_KNOTS['terracotta-pitcher']),
  },
};

export function getAnchorPivot(pose: StemPose, vase: VaseGeometryProfile): THREE.Vector3 {
  const usableR =
    vase.anchorMode === 'kenzan'
      ? Math.max(0.05, vase.kenzanRadius - STEM_CLEARANCE)
      : Math.max(0.05, vase.neckRadius - STEM_CLEARANCE);
  const r = clamp(pose.anchorR, 0, 1) * usableR;
  const x = Math.cos(pose.anchorTheta) * r;
  const z = Math.sin(pose.anchorTheta) * r;
  const y = vase.anchorMode === 'kenzan' ? vase.bottomY + vase.kenzanHeight : vase.neckY;
  return new THREE.Vector3(x, y, z);
}

/**
 * Computes the maximum physically valid tilt angle (radians) at a given anchor & azimuth
 * so that:
 * - In 'neck' mode: the underwater stem descending from neckY to bottomY stays strictly inside innerRadiusAt(y).
 * - In 'kenzan' mode: the stem ascending from kenzan clears the bowl rim inside neckRadius.
 */
export function computeMaxAllowedTilt(
  anchorR: number,
  anchorTheta: number,
  azimuth: number,
  vase: VaseGeometryProfile
): number {
  const usableR =
    vase.anchorMode === 'kenzan'
      ? Math.max(0.05, vase.kenzanRadius - STEM_CLEARANCE)
      : Math.max(0.05, vase.neckRadius - STEM_CLEARANCE);
  const r = clamp(anchorR, 0, 1) * usableR;
  const ax = Math.cos(anchorTheta) * r;
  const az = Math.sin(anchorTheta) * r;
  const dx = Math.cos(azimuth);
  const dz = Math.sin(azimuth);

  let maxTan = Math.tan(vase.maxTilt);

  if (vase.anchorMode === 'neck') {
    // Stem descends below neckY along (-dx * tan(tilt), -1, -dz * tan(tilt))
    const samples = 10;
    const minY = vase.bottomY + 0.04;
    for (let i = 1; i <= samples; i++) {
      const y = vase.neckY - ((vase.neckY - minY) * i) / samples;
      const dy = vase.neckY - y;
      const allowedR = Math.max(0.04, vase.innerRadiusAt(y) - STEM_CLEARANCE);
      // Solve |a - s * d|^2 <= allowedR^2 where s = dy * tan(tilt)
      // s^2 - 2*(a·d)*s + (|a|^2 - allowedR^2) <= 0
      const aDotD = ax * dx + az * dz;
      const aSq = ax * ax + az * az;
      const disc = aDotD * aDotD - (aSq - allowedR * allowedR);
      if (disc <= 0) {
        maxTan = Math.min(maxTan, 0.05);
      } else {
        const maxS = aDotD + Math.sqrt(disc);
        const tanLimit = Math.max(0.04, maxS / Math.max(0.05, dy));
        maxTan = Math.min(maxTan, tanLimit);
      }
    }
    // Also ensure rim clearance right at neck when stem rises slightly
    const neckAllowed = Math.max(0.05, vase.neckRadius - STEM_CLEARANCE * 0.6);
    if (r > neckAllowed) {
      maxTan = Math.min(maxTan, 0.35);
    }
  } else {
    // Kenzan mode: stem rises from kenzanY through inner bowl & exits cleanly inside rim at neckY
    const kenzanY = vase.bottomY + vase.kenzanHeight;
    const samples = 6;
    for (let i = 1; i <= samples; i++) {
      const y = kenzanY + ((vase.neckY - kenzanY) * i) / samples;
      const dy = Math.max(0.08, y - kenzanY);
      const allowedR = Math.max(0.08, vase.innerRadiusAt(y) - STEM_CLEARANCE * 1.8);
      // Solve |a + s * d|^2 <= allowedR^2 where s = dy * tan(tilt)
      const aDotD = ax * dx + az * dz;
      const aSq = ax * ax + az * az;
      const disc = aDotD * aDotD - (aSq - allowedR * allowedR);
      if (disc <= 0) {
        maxTan = Math.min(maxTan, 0.12);
      } else {
        const maxS = -aDotD + Math.sqrt(disc);
        const tanLimit = Math.max(0.12, maxS / dy);
        maxTan = Math.min(maxTan, tanLimit);
      }
    }
  }

  return clamp(Math.atan(maxTan), 0.05, vase.maxTilt);
}

/**
 * Non-destructive resolver: computes the physically valid `resolved` pose for `vase`
 * from the user's `desired` intent pose without mutating `desired`.
 */
export function resolveStemPose(
  desired: StemPose,
  assetId: AssetId,
  vase: VaseGeometryProfile
): StemPose {
  const asset = ASSET_MAP[assetId];
  const anchorR = clamp(Number.isFinite(desired.anchorR) ? desired.anchorR : 0.3, 0, 1);
  const anchorTheta = wrapAngle(Number.isFinite(desired.anchorTheta) ? desired.anchorTheta : 0);
  const azimuth = wrapAngle(Number.isFinite(desired.azimuth) ? desired.azimuth : anchorTheta);
  const maxTilt = computeMaxAllowedTilt(anchorR, anchorTheta, azimuth, vase);
  const tilt = clamp(Number.isFinite(desired.tilt) ? desired.tilt : 0.25, 0.0, maxTilt);

  // Height adapts smoothly when moving between deep vase (neck) and low bowl (kenzan)
  const height = clamp(
    Number.isFinite(desired.height) ? desired.height : vase.defaultHeight,
    vase.minHeight,
    vase.maxHeight
  );
  const bend = clamp(
    Number.isFinite(desired.bend) ? desired.bend : asset.defaultBend,
    -0.25,
    asset.maxBend
  );
  const roll = wrapAngle(Number.isFinite(desired.roll) ? desired.roll : 0);
  const maxPalette = Math.max(0, asset.palettes.length - 1);
  const colorShift = clamp(Math.round(desired.colorShift || 0), 0, maxPalette);

  return {
    anchorR,
    anchorTheta,
    height,
    tilt,
    azimuth,
    bend,
    roll,
    colorShift,
  };
}

export interface StemCurveResult {
  curve: THREE.CatmullRomCurve3;
  pivot: THREE.Vector3;
  bottomPoint: THREE.Vector3;
  headPosition: THREE.Vector3;
  headTangent: THREE.Vector3;
  leanDir: THREE.Vector3;
  /** Normalized parameter t in [0, 1] along curve corresponding to the pivot */
  pivotT: number;
  /** Normalized parameter t in [0, 1] where the stem exits above the vase mouth (neckY) */
  exitT: number;
}

/**
 * Builds the complete 3D stem curve from submerged bottom tip -> pivot -> arched upper stem -> flower head,
 * enforcing both inner-wall containment below neckY and outer-wall pushout for drooping/bent stems.
 */
export function buildStemCurve(
  resolved: StemPose,
  assetId: AssetId,
  vase: VaseGeometryProfile
): StemCurveResult {
  const asset = ASSET_MAP[assetId];
  const pivot = getAnchorPivot(resolved, vase);

  const sinT = Math.sin(resolved.tilt);
  const cosT = Math.cos(resolved.tilt);
  const leanX = Math.cos(resolved.azimuth);
  const leanZ = Math.sin(resolved.azimuth);
  const leanDir = new THREE.Vector3(leanX, 0, leanZ);

  const axisDir = new THREE.Vector3(leanX * sinT, cosT, leanZ * sinT).normalize();
  const points: THREE.Vector3[] = [];

  // 1. Underwater / inside-vase segment
  let bottomPoint: THREE.Vector3;
  if (vase.anchorMode === 'neck') {
    const targetBottomY = vase.bottomY + 0.04;
    const dyTotal = Math.max(0.12, pivot.y - targetBottomY);
    const subSteps = 3;
    const tanTilt = Math.tan(resolved.tilt);

    const subPoints: THREE.Vector3[] = [];
    for (let i = subSteps; i >= 1; i--) {
      const frac = i / subSteps;
      const y = pivot.y - dyTotal * frac;
      let x = pivot.x - leanX * tanTilt * (dyTotal * frac);
      let z = pivot.z - leanZ * tanTilt * (dyTotal * frac);
      // Secondary clamp strictly inside inner wall
      const maxR = Math.max(0.03, vase.innerRadiusAt(y) - STEM_CLEARANCE);
      const r = Math.hypot(x, z);
      if (r > maxR && r > 1e-5) {
        const s = maxR / r;
        x *= s;
        z *= s;
      }
      subPoints.push(new THREE.Vector3(x, y, z));
    }
    bottomPoint = subPoints[0].clone();
    points.push(...subPoints);
  } else {
    // Kenzan mode: short base seated right into the kenzan pin bed
    bottomPoint = new THREE.Vector3(pivot.x, vase.bottomY + 0.02, pivot.z);
    points.push(bottomPoint);
  }

  const pivotIdx = points.length;
  points.push(pivot.clone());

  // 2. Exposed upper stem with graceful parabolic arch / droop
  const upperSteps = 8;
  const L = resolved.height;
  const bend = resolved.bend;
  const isKenzan = vase.anchorMode === 'kenzan';
  // In 'kenzan' mode, the stem must rise cleanly from the kenzan pin bed up past neckY
  // BEFORE gravity bend/droop or outer-wall pushout can engage.
  const rimClearY = vase.neckY + 0.06;
  const climbY = Math.max(0.1, rimClearY - pivot.y);
  const rimExitT = isKenzan
    ? clamp(climbY / Math.max(0.15, L * Math.max(0.25, axisDir.y)), 0.18, 0.78)
    : 0;
  const bendLen = isKenzan ? L * Math.max(0.22, 1 - rimExitT) : L;
  let hasClearedRim = !isKenzan;

  for (let i = 1; i <= upperSteps; i++) {
    const t = i / upperSteps;
    // Base straight extension along axisDir
    const p = pivot.clone().addScaledVector(axisDir, L * t);

    // Only bend the cantilevered upper portion AFTER clearing the bowl rim
    const bendT = isKenzan ? Math.max(0, (t - rimExitT) / Math.max(0.15, 1 - rimExitT)) : t;
    const bendQuad = bendT * bendT;
    const droopStrength = asset.isDrooping ? (isKenzan ? 1.42 : 1.15) : 0.62;
    const outwardArc = bend * bendLen * (isKenzan ? 0.56 : 0.42) * bendQuad;
    const gravityDrop = Math.max(0, bend) * bendLen * droopStrength * Math.pow(bendT, 2.2);

    p.x += leanX * outwardArc;
    p.z += leanZ * outwardArc;
    p.y -= gravityDrop;

    // Prevent drooping ivy / high-bend stems from penetrating the table floor
    if (p.y < 0.08) {
      p.y = 0.08;
    }

    if (!hasClearedRim) {
      // Stem is still ascending INSIDE the bowl cavity (below neckY): keep strictly INSIDE innerRadiusAt(y)!
      if (p.y >= vase.neckY + 0.04) {
        hasClearedRim = true;
      } else {
        const innerMaxR = Math.max(0.05, vase.innerRadiusAt(p.y) - STEM_CLEARANCE * 1.5);
        const hr = Math.hypot(p.x, p.z);
        if (hr > innerMaxR && hr > 1e-5) {
          const s = innerMaxR / hr;
          p.x *= s;
          p.z *= s;
        }
      }
    } else if (p.y <= vase.neckY + 0.08 && t > 0.12) {
      // Stem has already exited above the rim and is now arching/drooping back down outside:
      // push radially OUTSIDE outerRadiusAt(y) so trailing ivy drapes over the lip without piercing!
      const outerClear = isKenzan ? OUTER_CLEARANCE * 1.45 : OUTER_CLEARANCE;
      const outerR = vase.outerRadiusAt(p.y) + outerClear;
      const hr = Math.hypot(p.x, p.z);
      if (hr < outerR) {
        const dirX = hr > 1e-4 ? p.x / hr : leanX;
        const dirZ = hr > 1e-4 ? p.z / hr : leanZ;
        if (p.y > vase.neckY - 0.05) {
          p.y = Math.max(p.y, vase.neckY + 0.055);
          if (isKenzan && asset.isDrooping) {
            const rimOuter = vase.outerRadiusAt(vase.neckY) + outerClear;
            const pushedR = Math.max(hr, Math.min(rimOuter, hr + 0.14));
            p.x = dirX * pushedR;
            p.z = dirZ * pushedR;
          }
        } else {
          p.x = dirX * outerR;
          p.z = dirZ * outerR;
        }
      }
    }

    points.push(p);
  }

  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.35);
  const headPosition = points[points.length - 1].clone();
  const headTangent = curve.getTangent(1).normalize();
  const pivotT = pivotIdx / (points.length - 1);

  // Locate normalized curve parameter where stem cleanly exits above the vessel mouth (neckY)
  let exitT = pivotT;
  if (isKenzan) {
    exitT = Math.min(0.82, pivotT + (1 - pivotT) * rimExitT);
    const probeSteps = 32;
    for (let s = 0; s <= probeSteps; s++) {
      const u = pivotT + ((1 - pivotT) * s) / probeSteps;
      if (curve.getPoint(u).y >= vase.neckY + 0.05) {
        exitT = Math.min(0.84, u);
        break;
      }
    }
  }

  return {
    curve,
    pivot,
    bottomPoint,
    headPosition,
    headTangent,
    leanDir,
    pivotT,
    exitT,
  };
}

/**
 * Effective 3D collision radius for bloom-vs-bloom separation:
 * Flowers reserve their full lush petal volume; delicate greens use a soft smaller core
 * so foliage can still weave naturally around flowers without forcefully scattering blooms.
 */
function getCollisionRadius(assetId: AssetId): number {
  const asset = ASSET_MAP[assetId];
  if (asset.category === 'green') {
    return 0.16;
  }
  if (assetId === 'babys-breath' || assetId === 'lavender') {
    return asset.headRadius * 0.62;
  }
  return asset.headRadius * 0.96;
}

/**
 * Generates an aesthetically balanced, collision-free initial pose for a newly added stem by
 * evaluating 24 deterministic candidate pockets around the bouquet and picking the one with
 * the best 3D clearance from all existing flower heads!
 */
export function createInitialStemPose(
  assetId: AssetId,
  existingStems: ReadonlyArray<StemInstance>,
  vase: VaseGeometryProfile,
  seed: number
): StemPose {
  const asset = ASSET_MAP[assetId];
  const rng = createRng('spawn', assetId, seed, existingStems.length);
  const idx = existingStems.length;
  const goldenAngle = 2.399963229728653;
  const isGreen = asset.category === 'green';
  const myRadius = getCollisionRadius(assetId);

  // Precompute existing head positions & collision radii
  const existingHeads = existingStems.map((s) => ({
    pos: buildStemCurve(s.resolved, s.assetId, vase).headPosition,
    radius: getCollisionRadius(s.assetId),
    isFlower: ASSET_MAP[s.assetId].category === 'flower',
  }));

  const candidateCount = existingStems.length === 0 ? 1 : 24;
  let bestPose: StemPose | null = null;
  let bestScore = -Infinity;

  for (let c = 0; c < candidateCount; c++) {
    const baseTheta = wrapAngle((idx + c) * goldenAngle + (rng() - 0.5) * 0.32);
    const tier = c % 4;
    const ringFrac =
      idx === 0
        ? 0.14
        : clamp(0.24 + (tier / 3) * 0.64 + (rng() - 0.5) * 0.1, 0.12, 0.9);
    const anchorR = isGreen ? clamp(ringFrac + 0.16, 0.32, 0.92) : ringFrac;
    const azimuth = wrapAngle(baseTheta + (rng() - 0.5) * 0.25);

    const baseTilt = asset.isDrooping
      ? 0.62
      : isGreen
        ? 0.34 + ringFrac * 0.34
        : idx === 0
          ? 0.08
          : 0.14 + (tier / 3) * 0.52;

    const heightScale = idx === 0 ? 1.06 : 0.78 + ((c % 5) / 4) * 0.42 + (rng() - 0.5) * 0.08;
    const height = vase.defaultHeight * asset.defaultHeightScale * heightScale;

    const candidateDesired: StemPose = {
      anchorR,
      anchorTheta: baseTheta,
      height,
      tilt: baseTilt,
      azimuth,
      bend: clamp(asset.defaultBend + (rng() - 0.5) * 0.08, -0.1, asset.maxBend),
      roll: wrapAngle(rng() * TWO_PI),
      colorShift: 0,
    };

    const resolved = resolveStemPose(candidateDesired, assetId, vase);
    const headPos = buildStemCurve(resolved, assetId, vase).headPosition;

    let minClearance = 1.5;
    for (const ex of existingHeads) {
      // Only enforce strict clearance against flowers (or between two greens)
      if (!isGreen && !ex.isFlower) continue;
      const dist = headPos.distanceTo(ex.pos);
      const clearance = dist - (myRadius + ex.radius);
      if (clearance < minClearance) {
        minClearance = clearance;
      }
    }

    // Prefer positive clearance (zero overlap) and natural mid-bouquet balance
    const balanceBonus = -Math.abs(heightScale - 0.98) * 0.18 - Math.abs(ringFrac - 0.52) * 0.08;
    const score = (minClearance < 0 ? minClearance * 4.0 : Math.min(minClearance, 0.45)) + balanceBonus;

    if (score > bestScore) {
      bestScore = score;
      bestPose = resolved;
    }
  }

  return bestPose!;
}

/**
 * Bouquet-wide iterative 3D bloom-head collision separation solver (deterministic & non-destructive):
 * Prevents large blooms (e.g. Peony + Sunflower, Hydrangea + Rose) from intersecting each other
 * when added, dragged close together, duplicated, or squeezed into a narrower vase!
 * Preserves each stem's `desired` intent while outputting collision-free `resolved` poses.
 */
export function resolveBouquetStems(
  stems: ReadonlyArray<StemInstance>,
  vase: VaseGeometryProfile,
  pinnedStemId?: string | null
): StemInstance[] {
  if (stems.length === 0) return [];

  // 1. Start from each stem's individual vase-clamped resolved pose
  const working: StemPose[] = stems.map((s) => resolveStemPose(s.desired, s.assetId, vase));
  if (stems.length === 1) {
    return [{ ...stems[0], resolved: working[0] }];
  }

  const radii = stems.map((s) => getCollisionRadius(s.assetId));
  const isFlower = stems.map((s) => ASSET_MAP[s.assetId].category === 'flower');

  const iterations = 10;
  for (let iter = 0; iter < iterations; iter++) {
    const heads = working.map((pose, idx) =>
      buildStemCurve(pose, stems[idx].assetId, vase).headPosition
    );
    let anyOverlap = false;

    for (let i = 0; i < stems.length; i++) {
      for (let j = i + 1; j < stems.length; j++) {
        // Focus collision separation strictly on flower-flower pairs (so leaves can nestle softly!)
        if (!isFlower[i] || !isFlower[j]) continue;

        const minDist = radii[i] + radii[j] + 0.02;
        const delta = heads[j].clone().sub(heads[i]);
        const dist = delta.length();

        if (dist >= minDist) continue;
        anyOverlap = true;

        const overlap = minDist - dist;
        if (dist < 1e-4) {
          // Deterministic separation axis if two heads ever coincide exactly
          const fallbackA = ((i * 2.399 + j * 1.17) % TWO_PI);
          delta.set(Math.cos(fallbackA), 0.35, Math.sin(fallbackA)).normalize();
        } else {
          delta.divideScalar(dist);
        }

        // If user is actively dragging/editing one stem, let the neighbor yield more (75% vs 25%)
        const iPinned = pinnedStemId && stems[i].id === pinnedStemId;
        const jPinned = pinnedStemId && stems[j].id === pinnedStemId;
        const weightI = iPinned ? 0.28 : jPinned ? 0.72 : 0.5;
        const weightJ = 1 - weightI;

        // Nudge both stems apart along natural polar directions (azimuth + tilt + vertical tiering)
        const applyNudge = (idx: number, pushDir: THREE.Vector3, amount: number) => {
          const pose = working[idx];
          const head = heads[idx];
          const horizR = Math.max(0.22, Math.hypot(head.x, head.z));

          // Radial unit vector & tangent unit vector at current head azimuth
          const radX = Math.cos(pose.azimuth);
          const radZ = Math.sin(pose.azimuth);
          const tanX = -radZ;
          const tanZ = radX;

          const radialPush = pushDir.x * radX + pushDir.z * radZ;
          const tangentPush = pushDir.x * tanX + pushDir.z * tanZ;
          const verticalPush = pushDir.y;

          const nextAzimuth = wrapAngle(pose.azimuth + (tangentPush * amount * 0.92) / horizR);
          const nextAnchorTheta = wrapAngle(pose.anchorTheta + (tangentPush * amount * 0.35) / horizR);
          const nextTilt = pose.tilt + (radialPush * amount * 0.75) / Math.max(0.6, pose.height);

          // Gentle vertical layering when horizontally crowded inside narrow necks!
          const verticalBoost =
            Math.abs(verticalPush) > 0.15
              ? verticalPush * amount * 0.65
              : (idx % 2 === 0 ? 1 : -1) * amount * 0.28;
          const nextHeight = pose.height + verticalBoost;

          const nextAnchorR = clamp(pose.anchorR + radialPush * amount * 0.18, 0.08, 0.94);

          working[idx] = resolveStemPose(
            {
              ...pose,
              anchorR: nextAnchorR,
              anchorTheta: nextAnchorTheta,
              azimuth: nextAzimuth,
              tilt: nextTilt,
              height: nextHeight,
            },
            stems[idx].assetId,
            vase
          );
        };

        const stepMag = overlap * 0.68;
        applyNudge(i, delta.clone().negate(), stepMag * weightI);
        applyNudge(j, delta, stepMag * weightJ);
      }
    }

    if (!anyOverlap) break;
  }

  return stems.map((s, idx) => ({
    ...s,
    resolved: working[idx],
  }));
}

/**
 * Decoupled deterministic head-drag solver:
 * Keeps `height` fixed and stabilizes `(anchorR, anchorTheta)` with high damping
 * (only shifting anchor gently when tilt hits the mouth boundary), solving `azimuth`
 * and `tilt` cleanly from a target 3D head point so dragging never jitters.
 */
export function solveHeadDragPose(
  currentDesired: StemPose,
  currentResolved: StemPose,
  targetWorldHead: THREE.Vector3,
  assetId: AssetId,
  vase: VaseGeometryProfile
): { desired: StemPose; resolved: StemPose } {
  const pivot = getAnchorPivot(currentResolved, vase);
  const delta = targetWorldHead.clone().sub(pivot);

  const horiz = Math.hypot(delta.x, delta.z);
  const azimuth = horiz > 0.03 ? wrapAngle(Math.atan2(delta.z, delta.x)) : currentResolved.azimuth;

  // Approximate the tilt that places the bent stem's tip near the dragged direction
  const rawAngle = Math.atan2(horiz, Math.max(0.08, delta.y));
  const asset = ASSET_MAP[assetId];
  // Compensate slightly for bend outward displacement so head tracks cursor naturally
  const bendCompensation = Math.max(0, currentResolved.bend) * (asset.isDrooping ? 0.32 : 0.22);
  const wantedTilt = clamp(rawAngle - bendCompensation, 0.02, vase.maxTilt);

  let anchorR = currentDesired.anchorR;
  let anchorTheta = currentDesired.anchorTheta;

  // High-damping anchor assist: if wantedTilt exceeds what's allowed at current anchor,
  // gently slide anchor toward the drag side (never jumping) to give extra natural reach.
  const limitNow = computeMaxAllowedTilt(anchorR, anchorTheta, azimuth, vase);
  if (wantedTilt > limitNow - 0.04) {
    // Move anchor slightly in the direction that maximizes underwater clearance
    const assistTheta = vase.anchorMode === 'neck' ? azimuth : wrapAngle(azimuth + Math.PI);
    const curX = Math.cos(anchorTheta) * anchorR;
    const curZ = Math.sin(anchorTheta) * anchorR;
    const tgtX = Math.cos(assistTheta) * 0.72;
    const tgtZ = Math.sin(assistTheta) * 0.72;
    const damp = 0.08;
    const nx = curX + (tgtX - curX) * damp;
    const nz = curZ + (tgtZ - curZ) * damp;
    anchorR = clamp(Math.hypot(nx, nz), 0, 0.92);
    anchorTheta = wrapAngle(Math.atan2(nz, nx));
  }

  const nextDesired: StemPose = {
    ...currentDesired,
    anchorR,
    anchorTheta,
    azimuth,
    tilt: wantedTilt,
    // Keep height locked during head drag per PRD §3.3!
    height: currentResolved.height,
  };

  const nextResolved = resolveStemPose(nextDesired, assetId, vase);
  return { desired: nextDesired, resolved: nextResolved };
}
