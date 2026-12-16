import * as THREE from 'three';
import { VASE_OUTER_KNOTS, VASE_PROFILES } from '../VaseConstraint';
import { createRng, rngRange } from './prng';
import {
  createBlueBowlTexture,
  createBlushPorcelainTexture,
  createDripGlazeTexture,
  createTerracottaTexture,
} from './textures';
import type { VaseId } from '../../types/bouquet';

/**
 * Generates a smooth thick-walled LatheGeometry from outer wall knots,
 * wrapping cleanly over the top rim and down into the inner cavity.
 */
function buildLatheVesselGeometry(
  outerKnots: ReadonlyArray<readonly [number, number]>,
  wallThickness: number,
  bottomY: number,
  radialSegments = 56
): THREE.LatheGeometry {
  const splinePts = outerKnots.map(([y, r]) => new THREE.Vector2(r, y));
  const outerCurve = new THREE.SplineCurve(splinePts);
  const sampledOuter = outerCurve.getPoints(36);

  const pts: THREE.Vector2[] = [];
  // Bottom center to outer base
  pts.push(new THREE.Vector2(0.001, 0));
  for (const p of sampledOuter) {
    pts.push(new THREE.Vector2(Math.max(0.01, p.x), p.y));
  }

  // Smooth rounded rim over the top edge
  const topOuter = sampledOuter[sampledOuter.length - 1];
  const rimInnerR = Math.max(0.05, topOuter.x - wallThickness);
  const rimMidR = (topOuter.x + rimInnerR) * 0.5;
  pts.push(new THREE.Vector2(rimMidR, topOuter.y + wallThickness * 0.35));
  pts.push(new THREE.Vector2(rimInnerR, topOuter.y - wallThickness * 0.05));

  // Inner cavity wall descending to bottomY
  for (let i = sampledOuter.length - 2; i >= 1; i--) {
    const p = sampledOuter[i];
    if (p.y < bottomY) continue;
    pts.push(new THREE.Vector2(Math.max(0.04, p.x - wallThickness), p.y));
  }
  pts.push(new THREE.Vector2(0.001, bottomY));

  const geom = new THREE.LatheGeometry(pts, radialSegments);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds an interior water column matching the vessel's inner profile up to waterLevel.
 */
function buildWaterMesh(vaseId: VaseId): THREE.Mesh {
  const profile = VASE_PROFILES[vaseId];
  const steps = 16;
  const pts: THREE.Vector2[] = [new THREE.Vector2(0.001, profile.bottomY + 0.008)];
  for (let i = 0; i <= steps; i++) {
    const y = profile.bottomY + 0.01 + ((profile.waterLevel - profile.bottomY - 0.01) * i) / steps;
    const r = Math.max(0.04, profile.innerRadiusAt(y) - 0.006);
    pts.push(new THREE.Vector2(r, y));
  }
  pts.push(new THREE.Vector2(0.001, profile.waterLevel));

  const geom = new THREE.LatheGeometry(pts, 40);
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#d6eef5'),
    transparent: true,
    opacity: 0.36,
    roughness: 0.06,
    metalness: 0.0,
    reflectivity: 0.7,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.renderOrder = 2;
  return mesh;
}

/**
 * Builds twine collar + rustic bow around the neck of the Mason Jar.
 */
function buildTwineBow(neckY: number, radius: number): THREE.Group {
  const group = new THREE.Group();
  const twineMat = new THREE.MeshStandardMaterial({
    color: '#c8a87c',
    roughness: 0.92,
    metalness: 0.0,
  });

  // 3 stacked twine wraps
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius + 0.014, 0.013, 10, 42),
      twineMat
    );
    ring.rotation.x = Math.PI / 2 + (i - 1) * 0.025;
    ring.position.y = neckY - 0.14 + i * 0.026;
    group.add(ring);
  }

  // Front knot + twin loops + hanging tails
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), twineMat);
  knot.position.set(0, neckY - 0.115, radius + 0.026);
  group.add(knot);

  for (const dir of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.011, 8, 22), twineMat);
    loop.scale.set(1.3, 0.72, 0.7);
    loop.position.set(dir * 0.082, neckY - 0.105, radius + 0.036);
    loop.rotation.z = dir * 0.25;
    loop.rotation.y = dir * -0.25;
    group.add(loop);

    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(dir * 0.012, neckY - 0.12, radius + 0.03),
      new THREE.Vector3(dir * 0.055, neckY - 0.24, radius + 0.055),
      new THREE.Vector3(dir * 0.085, neckY - 0.37, radius + 0.075),
    ]);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 12, 0.009, 6, false), twineMat);
    group.add(tail);
  }

  return group;
}

/**
 * Builds subtle brass kenzan frog seated inside the blue ceramic bowl.
 */
function buildKenzanFrog(bottomY: number): THREE.Group {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({
    color: '#6e767a',
    roughness: 0.55,
    metalness: 0.4,
  });
  const pinMat = new THREE.MeshStandardMaterial({
    color: '#c9b078',
    roughness: 0.35,
    metalness: 0.65,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.045, 28), baseMat);
  base.position.y = bottomY + 0.022;
  group.add(base);

  const pinGeom = new THREE.ConeGeometry(0.008, 0.055, 5);
  const rings = [0.06, 0.13, 0.19];
  for (const r of rings) {
    const count = Math.round(r * 70);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const pin = new THREE.Mesh(pinGeom, pinMat);
      pin.position.set(Math.cos(a) * r, bottomY + 0.06, Math.sin(a) * r);
      group.add(pin);
    }
  }

  return group;
}

export function createVaseMesh(vaseId: VaseId, bouquetSeed: number): THREE.Group {
  const group = new THREE.Group();
  group.name = `vase:${vaseId}`;

  const profile = VASE_PROFILES[vaseId];
  const knots = VASE_OUTER_KNOTS[vaseId];

  if (vaseId === 'pink-bulbous') {
    const geom = buildLatheVesselGeometry(knots, 0.045, profile.bottomY);
    const tex = createBlushPorcelainTexture(bouquetSeed);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.42,
      metalness: 0.03,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  } else if (vaseId === 'drip-cylinder') {
    const geom = buildLatheVesselGeometry(knots, 0.05, profile.bottomY);
    const tex = createDripGlazeTexture(bouquetSeed);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.38,
      metalness: 0.04,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  } else if (vaseId === 'mason-jar') {
    // Translucent water inside jar (renders before glass shell)
    group.add(buildWaterMesh('mason-jar'));

    // Glass jar body (outer + inner shell, depthWrite false so underwater stems remain clearly visible!)
    const geom = buildLatheVesselGeometry(knots, 0.032, profile.bottomY);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#f4fbfd'),
      transparent: true,
      opacity: 0.34,
      roughness: 0.08,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      ior: 1.48,
      reflectivity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const jarMesh = new THREE.Mesh(geom, glassMat);
    jarMesh.renderOrder = 4;
    group.add(jarMesh);

    // Thick refractive optical glass bottom puck so the Mason Jar visibly rests solidly on the cushion!
    const basePuck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.43, 0.055, 48),
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#c5d8de'),
        transparent: true,
        opacity: 0.58,
        roughness: 0.14,
        clearcoat: 1.0,
        ior: 1.5,
      })
    );
    basePuck.position.y = 0.028;
    basePuck.castShadow = true;
    basePuck.receiveShadow = true;
    basePuck.renderOrder = 3;
    group.add(basePuck);

    // Subtle glass rim specular rings + screw thread hints
    const rimMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.52,
      roughness: 0.06,
      clearcoat: 1.0,
      depthWrite: false,
    });
    for (const dy of [-0.04, -0.09]) {
      const thread = new THREE.Mesh(new THREE.TorusGeometry(0.375, 0.01, 10, 44), rimMat);
      thread.rotation.x = Math.PI / 2;
      thread.position.y = profile.neckY + dy;
      thread.renderOrder = 5;
      group.add(thread);
    }

    // Subtle interior glass condensation water droplets just above the water line
    const dropRng = createRng('jarDrops', bouquetSeed);
    const dropMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.58,
      roughness: 0.04,
      clearcoat: 1.0,
      ior: 1.33,
      depthWrite: false,
    });
    const dropGeom = new THREE.SphereGeometry(0.011, 8, 6);
    for (let i = 0; i < 20; i++) {
      const y = rngRange(dropRng, profile.waterLevel + 0.03, profile.neckY - 0.16);
      const a = rngRange(dropRng, 0, Math.PI * 2);
      const r = Math.max(0.1, profile.innerRadiusAt(y) - 0.004);
      const drop = new THREE.Mesh(dropGeom, dropMat);
      drop.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      const s = rngRange(dropRng, 0.55, 1.35);
      drop.scale.set(s * 0.7, s * 1.15, s * 0.7);
      drop.renderOrder = 5;
      group.add(drop);
    }

    // Rustic twine bow
    group.add(buildTwineBow(profile.neckY, 0.365));
  } else if (vaseId === 'blue-bowl') {
    const geom = buildLatheVesselGeometry(knots, 0.055, profile.bottomY);
    const tex = createBlueBowlTexture(bouquetSeed);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.44,
      metalness: 0.04,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    // Subtle water sheen & kenzan frog seated inside the wide bowl
    group.add(buildKenzanFrog(profile.bottomY));
    group.add(buildWaterMesh('blue-bowl'));
  } else if (vaseId === 'ribbed-glass') {
    // Soft translucent water column inside
    group.add(buildWaterMesh('ribbed-glass'));

    // Fluted vertical-ribbed translucent frosted glass body
    const geom = buildLatheVesselGeometry(knots, 0.036, profile.bottomY, 96);
    const pos = geom.attributes.position;
    const ribs = 24;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      if (r > 0.14 && y > 0.06 && y < profile.neckY - 0.02) {
        const theta = Math.atan2(z, x);
        // Gentle sinusoidal vertical fluting fading softly at rim & base
        const env = Math.sin(Math.min(1, Math.max(0, (y - 0.06) / (profile.neckY - 0.08))) * Math.PI);
        const amp = 0.024 * Math.pow(env, 0.55);
        const nr = r + Math.cos(theta * ribs) * amp;
        const scale = nr / r;
        pos.setX(i, x * scale);
        pos.setZ(i, z * scale);
      }
    }
    geom.computeVertexNormals();

    const frostedMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#f7f4fb'),
      transparent: true,
      opacity: 0.56,
      roughness: 0.34,
      metalness: 0.02,
      clearcoat: 0.45,
      clearcoatRoughness: 0.28,
      ior: 1.46,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geom, frostedMat);
    mesh.renderOrder = 4;
    group.add(mesh);

    // Thick frosted glass base foot for solid grounded weight & soft shadow casting
    const glassBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.39, 0.35, 0.055, 48),
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#ddd6e6'),
        transparent: true,
        opacity: 0.72,
        roughness: 0.32,
      })
    );
    glassBase.position.y = 0.028;
    glassBase.castShadow = true;
    glassBase.receiveShadow = true;
    glassBase.renderOrder = 3;
    group.add(glassBase);

    // Crisp glass lip highlight ring
    const lip = new THREE.Mesh(
      new THREE.TorusGeometry(0.295, 0.014, 10, 48),
      new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.65,
        roughness: 0.15,
        depthWrite: false,
      })
    );
    lip.rotation.x = Math.PI / 2;
    lip.position.y = profile.neckY + 0.01;
    lip.renderOrder = 5;
    group.add(lip);
  } else if (vaseId === 'terracotta-pitcher') {
    const geom = buildLatheVesselGeometry(knots, 0.052, profile.bottomY);
    const tex = createTerracottaTexture(bouquetSeed);
    const clayMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.84,
      metalness: 0.01,
    });
    const body = new THREE.Mesh(geom, clayMat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Graceful curved ceramic pitcher handle on +X side
    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.32, 1.40, 0),
      new THREE.Vector3(0.66, 1.38, 0),
      new THREE.Vector3(0.84, 1.06, 0),
      new THREE.Vector3(0.76, 0.74, 0),
      new THREE.Vector3(0.58, 0.64, 0),
    ]);
    const handle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 24, 0.044, 10, false), clayMat);
    handle.scale.set(1, 1, 0.72);
    handle.castShadow = true;
    handle.receiveShadow = true;
    group.add(handle);

    // Subtle pouring lip spout on opposite -X side
    const spout = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.16, 12), clayMat);
    spout.position.set(-0.34, 1.50, 0);
    spout.rotation.z = 0.85;
    spout.scale.set(0.8, 1.1, 0.75);
    spout.castShadow = true;
    group.add(spout);
  }

  return group;
}
