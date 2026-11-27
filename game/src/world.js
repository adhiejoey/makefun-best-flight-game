// Dawn Valley Run — the valley itself. One job: terrain heights, the river, the
// pine forest, the runway and the rings, plus the static mesh the renderer draws.
// Everything here is a pure function of the seed, so the world never changes.
import { CFG } from './config.js';
import { clamp, lerp, makeNoise2D, mulberry32, smoothstep } from './random.js';

const noise = makeNoise2D(CFG.worldSeed);
const treeRand = mulberry32(CFG.worldSeed + 7);

export const RUNWAY = CFG.runway;
export const RINGS = CFG.rings.map((r) => ({ ...r, taken: false }));

/** The river meanders down the valley floor, west of the centreline. */
export function riverX(z) {
  return -46 + 26 * Math.sin(z * 0.0016 + 0.7) + 10 * Math.sin(z * 0.0042);
}

/** Height of the ground at (x, z). The single source of truth for mesh + collision. */
export function groundHeight(x, z) {
  const ax = Math.abs(x);
  // Valley walls rise from the floor to the peaks.
  const wall = smoothstep(CFG.valleyFloorHalf, 760, ax);
  let h = 6 + wall * wall * CFG.mountainHeight;
  // Ridged noise, strongest on the walls, gentle on the floor.
  const n = noise(x * 0.004, z * 0.004);
  const ridge = 1 - Math.abs(n);
  h += ridge * ridge * (18 + wall * 90);
  h += noise(x * 0.02, z * 0.02) * (2 + wall * 14);
  // Carve the river channel.
  const rx = riverX(z);
  const dRiver = Math.abs(x - rx);
  h -= smoothstep(26, 0, dRiver) * 7;
  // Flatten a pad for the runway.
  const dx = Math.abs(x - RUNWAY.x);
  const dz = z < RUNWAY.z0 ? RUNWAY.z0 - z : z > RUNWAY.z1 ? z - RUNWAY.z1 : 0;
  const dPad = Math.max(dx - RUNWAY.width / 2 - 26, dz - 40);
  const pad = smoothstep(60, 0, Math.max(dPad, 0));
  h = lerp(h, RUNWAY.elevation, pad);
  return h;
}

function paint(x, z, h) {
  const c = CFG.colors;
  const ax = Math.abs(x);
  // River water.
  if (Math.abs(x - riverX(z)) < 13 && h < 14) return c.river;
  if (Math.abs(x - riverX(z)) < 22 && h < 16) return c.sand;
  // Runway asphalt with a pale centreline.
  if (ax <= RUNWAY.width / 2 + 1 && z >= RUNWAY.z0 - 2 && z <= RUNWAY.z1 + 2) {
    const dash = Math.floor((z - RUNWAY.z0) / 26) % 2 === 0;
    if (Math.abs(x - RUNWAY.x) < 1.6 && dash) return c.line;
    return c.asphalt;
  }
  // Snow, rock, forest floor, meadow by height and slope.
  if (h > CFG.snowLine) return c.snow;
  if (h > CFG.rockLine) return c.rock;
  if (ax > CFG.valleyFloorHalf - 20) return c.pine;
  return c.meadow;
}

/** Pine forest: seeded scatter on the lower slopes, clear of runway and river. */
export function makeTrees() {
  const trees = [];
  let guard = 0;
  while (trees.length < 620 && guard < 9000) {
    guard += 1;
    const x = (treeRand() * 2 - 1) * 560;
    const z = -260 + treeRand() * 3400;
    const ax = Math.abs(x);
    if (ax < 150) continue;
    if (z > RUNWAY.z0 - 90 && z < RUNWAY.z1 + 90 && ax < 90) continue;
    if (Math.abs(x - riverX(z)) < 30) continue;
    const h = groundHeight(x, z);
    if (h < 12 || h > 105) continue;
    const s = 5 + treeRand() * 9;
    trees.push({ x, y: h, z, s });
  }
  return trees;
}

/** Build the static terrain + tree mesh: positions, normals, colours, indices. */
export function buildTerrainMesh(trees) {
  const NX = 96;
  const NZ = 128;
  const x0 = -CFG.valleyHalfWidth;
  const x1 = CFG.valleyHalfWidth;
  const z0 = -300;
  const z1 = 3200;
  const dx = (x1 - x0) / NX;
  const dz = (z1 - z0) / NZ;
  const positions = [];
  const colors = [];
  const indices = [];
  const heights = [];
  for (let iz = 0; iz <= NZ; iz += 1) {
    for (let ix = 0; ix <= NX; ix += 1) {
      const x = x0 + ix * dx;
      const z = z0 + iz * dz;
      const h = groundHeight(x, z);
      heights.push(h);
      positions.push(x, h, z);
      const col = paint(x, z, h);
      colors.push(col[0], col[1], col[2]);
    }
  }
  const stride = NX + 1;
  for (let iz = 0; iz < NZ; iz += 1) {
    for (let ix = 0; ix < NX; ix += 1) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  // Face normals, accumulated per vertex.
  const normals = new Float32Array(positions.length);
  function addNormal(i0, i1, i2) {
    const ax = positions[i1 * 3] - positions[i0 * 3];
    const ay = positions[i1 * 3 + 1] - positions[i0 * 3 + 1];
    const az = positions[i1 * 3 + 2] - positions[i0 * 3 + 2];
    const bx = positions[i2 * 3] - positions[i0 * 3];
    const by = positions[i2 * 3 + 1] - positions[i0 * 3 + 1];
    const bz = positions[i2 * 3 + 2] - positions[i0 * 3 + 2];
    let nx = ay * bz - az * by;
    let ny = az * bx - ax * bz;
    let nz = ax * by - ay * bx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    for (const i of [i0, i1, i2]) {
      normals[i * 3] += nx;
      normals[i * 3 + 1] += ny;
      normals[i * 3 + 2] += nz;
    }
  }
  for (let k = 0; k < indices.length; k += 3) addNormal(indices[k], indices[k + 1], indices[k + 2]);
  for (let i = 0; i < normals.length; i += 3) {
    const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= len;
    normals[i + 1] /= len;
    normals[i + 2] /= len;
  }
  // Trees: a cone (needle green) on a short trunk, baked into the same buffer.
  const tPos = [];
  const tCol = [];
  const tIdx = [];
  const c = CFG.colors;
  function pushTreeVertex(list, x, y, z, col) {
    list.push(x, y, z);
    tCol.push(col[0], col[1], col[2]);
    return list.length / 3 - 1;
  }
  for (const t of trees) {
    const base = tPos.length / 3;
    const s = t.s;
    // Trunk: a squat 4-sided pyramid.
    const trunkTop = pushTreeVertex(tPos, t.x, t.y + s * 0.35, t.z, c.trunk);
    const trunkBase = [];
    for (let k = 0; k < 4; k += 1) {
      const a = (k / 4) * Math.PI * 2 + 0.6;
      trunkBase.push(pushTreeVertex(tPos, t.x + Math.cos(a) * s * 0.12, t.y, t.z + Math.sin(a) * s * 0.12, c.trunk));
    }
    for (let k = 0; k < 4; k += 1) {
      tIdx.push(trunkTop, trunkBase[k], trunkBase[(k + 1) % 4]);
    }
    // Cone: 6-sided, two tiers for a pine silhouette.
    const tiers = [
      { y: t.y + s * 0.3, r: s * 0.55 },
      { y: t.y + s * 0.62, r: s * 0.36 },
    ];
    let prevRing = null;
    let apex = null;
    for (const tier of tiers) {
      const ring = [];
      for (let k = 0; k < 6; k += 1) {
        const a = (k / 6) * Math.PI * 2;
        ring.push(pushTreeVertex(tPos, t.x + Math.cos(a) * tier.r, tier.y, t.z + Math.sin(a) * tier.r, c.needle));
      }
      if (prevRing) {
        for (let k = 0; k < 6; k += 1) {
          tIdx.push(prevRing[k], ring[k], ring[(k + 1) % 6]);
          tIdx.push(prevRing[k], ring[(k + 1) % 6], prevRing[(k + 1) % 6]);
        }
      }
      prevRing = ring;
    }
    apex = pushTreeVertex(tPos, t.x, t.y + s, t.z, c.needle);
    for (let k = 0; k < 6; k += 1) {
      tIdx.push(prevRing[k], apex, prevRing[(k + 1) % 6]);
    }
    void base;
  }
  const tNormals = new Float32Array(tPos.length);
  for (let k = 0; k < tIdx.length; k += 3) {
    const i0 = tIdx[k];
    const i1 = tIdx[k + 1];
    const i2 = tIdx[k + 2];
    const ax = tPos[i1 * 3] - tPos[i0 * 3];
    const ay = tPos[i1 * 3 + 1] - tPos[i0 * 3 + 1];
    const az = tPos[i1 * 3 + 2] - tPos[i0 * 3 + 2];
    const bx = tPos[i2 * 3] - tPos[i0 * 3];
    const by = tPos[i2 * 3 + 1] - tPos[i0 * 3 + 1];
    const bz = tPos[i2 * 3 + 2] - tPos[i0 * 3 + 2];
    let nx = ay * bz - az * by;
    let ny = az * bx - ax * bz;
    let nz = ax * by - ay * bx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    for (const i of [i0, i1, i2]) {
      tNormals[i * 3] += nx;
      tNormals[i * 3 + 1] += ny;
      tNormals[i * 3 + 2] += nz;
    }
  }
  for (let i = 0; i < tNormals.length; i += 3) {
    const len = Math.hypot(tNormals[i], tNormals[i + 1], tNormals[i + 2]) || 1;
    tNormals[i] /= len;
    tNormals[i + 1] /= len;
    tNormals[i + 2] /= len;
  }
  return {
    terrain: {
      positions: new Float32Array(positions),
      normals,
      colors: new Float32Array(colors),
      indices: new Uint16Array(indices),
    },
    trees: {
      positions: new Float32Array(tPos),
      normals: tNormals,
      colors: new Float32Array(tCol),
      indices: new Uint16Array(tIdx),
    },
  };
}

/** Distance from the plane to a ring centre, for the collection check. */
export function ringDistance(plane, ring) {
  const dx = plane.x - ring.x;
  const dy = plane.y - ring.y;
  const dz = plane.z - ring.z;
  return Math.hypot(dx, dy, dz);
}

export function clampToWorld(p) {
  p.x = clamp(p.x, -CFG.valleyHalfWidth + 10, CFG.valleyHalfWidth - 10);
  p.z = clamp(p.z, -280, 3180);
}
