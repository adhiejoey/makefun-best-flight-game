// Dawn Valley Run — the 3D renderer. One job: draw the dawn valley in WebGL
// (flat-shaded low-poly terrain, sky dome, rings, chase-view plane) and fall
// back to a 2D canvas picture of the same scene when WebGL is missing.
import { CFG } from './config.js';
import { clamp, lerp, smoothstep } from './random.js';
import { RINGS, groundHeight, riverX } from './world.js';

/* ---- tiny mat4 helpers (column-major, like WebGL expects) ---- */
function mat4Identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}
function mat4Multiply(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      let s = 0;
      for (let k = 0; k < 4; k += 1) s += a[k * 4 + r] * b[c * 4 + k];
      out[c * 4 + r] = s;
    }
  }
  return out;
}
function mat4Perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}
function mat4LookAt(eye, target, up) {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len;
  zy /= len;
  zz /= len;
  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len;
  xy /= len;
  xz /= len;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  // Rows are the camera axes (view-space x = dot(x-axis, point - eye)).
  const out = mat4Identity();
  out[0] = xx;
  out[4] = xy;
  out[8] = xz;
  out[1] = yx;
  out[5] = yy;
  out[9] = yz;
  out[2] = zx;
  out[6] = zy;
  out[10] = zz;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  return out;
}
function mat4RotateY(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
}
function mat4RotateX(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
}
function mat4RotateZ(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}
function mat4Translate(x, y, z) {
  const out = mat4Identity();
  out[12] = x;
  out[13] = y;
  out[14] = z;
  return out;
}

const VERT = `
attribute vec3 aPos;
attribute vec3 aNormal;
attribute vec3 aColor;
uniform mat4 uMVP;
uniform mat4 uModel;
uniform vec3 uSun;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uSky;
varying vec3 vColor;
varying float vFog;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vec4 view = uMVP * world;
  gl_Position = view;
  float depth = max(0.0, -view.z);
  vFog = clamp((depth - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
  vec3 lit;
  if (uSky > 0.5) {
    // The sky dome carries its own gradient colours: no lighting, no fog.
    lit = aColor;
  } else {
    vec3 n = normalize((uModel * vec4(aNormal, 0.0)).xyz);
    float diff = max(dot(n, normalize(uSun)), 0.0);
    lit = aColor * (0.42 + 0.75 * diff);
    // Warm sun tint on lit faces, cool shade.
    lit = mix(lit, lit * vec3(1.12, 0.92, 0.72), diff * 0.55);
    lit = mix(lit, lit * vec3(0.82, 0.88, 1.08), (1.0 - diff) * 0.4);
  }
  vColor = mix(lit, uFogColor, vFog * (1.0 - uSky));
  gl_Position.z = gl_Position.z * (1.0 - uSky * 0.999);
}
`;
const FRAG = `
precision mediump float;
varying vec3 vColor;
varying float vFog;
void main() {
  gl_FragColor = vec4(vColor, 1.0);
}
`;

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error('shader: ' + gl.getShaderInfoLog(sh));
  }
  return sh;
}

function makeBuffer(gl, data, usage) {
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, data, usage || gl.STATIC_DRAW);
  return buf;
}
function makeIndexBuffer(gl, data) {
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data, gl.STATIC_DRAW);
  return buf;
}

/** A torus ring mesh, centred on the origin in the XY plane. */
function buildRingGeometry(radius, tube, segments) {
  const pos = [];
  const col = [];
  const idx = [];
  const c = [1.0, 0.62, 0.15];
  for (let i = 0; i <= segments; i += 1) {
    const a = (i / segments) * Math.PI * 2;
    const cx = Math.cos(a) * radius;
    const cy = Math.sin(a) * radius;
    for (let j = 0; j <= 3; j += 1) {
      const b = (j / 4) * Math.PI * 2;
      pos.push(cx + Math.cos(a) * Math.cos(b) * tube, cy + Math.sin(a) * Math.cos(b) * tube, Math.sin(b) * tube);
      col.push(c[0], c[1], c[2]);
    }
  }
  const ring = segments + 1;
  for (let i = 0; i < segments; i += 1) {
    for (let j = 0; j < 4; j += 1) {
      const a = i * 5 + j;
      const b2 = (i + 1) * 5 + j;
      idx.push(a, b2, a + 1, a + 1, b2, b2 + 1);
    }
  }
  void ring;
  return { positions: new Float32Array(pos), colors: new Float32Array(col), indices: new Uint16Array(idx) };
}

/** A simple bush plane: fuselage, wings, tail, propeller. Built once. */
function buildPlaneGeometry() {
  const pos = [];
  const col = [];
  const idx = [];
  const red = [0.78, 0.16, 0.12];
  const cream = [0.94, 0.9, 0.78];
  const dark = [0.16, 0.16, 0.18];
  function v(x, y, z, c) {
    pos.push(x, y, z);
    col.push(c[0], c[1], c[2]);
    return pos.length / 3 - 1;
  }
  function tri(a, b, d) {
    idx.push(a, b, d);
  }
  function quad(a, b, d, e) {
    tri(a, b, d);
    tri(a, d, e);
  }
  // Fuselage: a tapered box, nose at +Z.
  const n0 = v(0, 0.35, 2.6, red);
  const n1 = v(-0.55, -0.1, 2.2, red);
  const n2 = v(0.55, -0.1, 2.2, red);
  const n3 = v(0, 0.9, 2.2, red);
  const b0 = v(0, 0.5, -2.4, red);
  const b1 = v(-0.5, -0.25, -2.4, red);
  const b2 = v(0.5, -0.25, -2.4, red);
  const b3 = v(0, 1.0, -2.4, red);
  quad(n1, b1, b0, n0);
  quad(n2, n0, b0, b2);
  quad(n3, b3, b0, n0);
  quad(n1, n0, b0, b1);
  tri(n0, n1, n3);
  tri(n0, n3, n2);
  tri(n0, n2, n1);
  tri(b0, b3, b1);
  tri(b0, b1, b2);
  tri(b0, b2, b3);
  // Wings: high wing, slightly dihedral.
  const w0 = v(-4.4, 1.05, 0.9, cream);
  const w1 = v(4.4, 1.05, 0.9, cream);
  const w2 = v(4.4, 1.0, -0.5, cream);
  const w3 = v(-4.4, 1.0, -0.5, cream);
  const w4 = v(-0.6, 1.0, 0.9, cream);
  const w5 = v(0.6, 1.0, 0.9, cream);
  const w6 = v(0.6, 0.95, -0.5, cream);
  const w7 = v(-0.6, 0.95, -0.5, cream);
  quad(w0, w1, w2, w3);
  quad(w4, w7, w6, w5);
  // Tail: horizontal + vertical stabilisers.
  const t0 = v(-1.6, 0.7, -2.3, cream);
  const t1 = v(1.6, 0.7, -2.3, cream);
  const t2 = v(1.6, 0.65, -3.0, cream);
  const t3 = v(-1.6, 0.65, -3.0, cream);
  quad(t0, t1, t2, t3);
  const f0 = v(0, 0.6, -2.2, red);
  const f1 = v(0, 2.0, -2.4, red);
  const f2 = v(0, 1.9, -3.0, red);
  const f3 = v(0, 0.6, -2.9, red);
  quad(f0, f1, f2, f3);
  // Propeller hub + two blades (spun by the model matrix at draw time).
  const p0 = v(0, 0.35, 2.75, dark);
  const p1 = v(-0.12, 1.7, 2.75, dark);
  const p2 = v(0.12, 1.7, 2.75, dark);
  const p3 = v(-0.12, -1.0, 2.75, dark);
  const p4 = v(0.12, -1.0, 2.75, dark);
  quad(p1, p2, p4, p3);
  void p0;
  // Normals: flat shading from faces (compute per-vertex from the triangles).
  const normals = new Float32Array(pos.length);
  for (let k = 0; k < idx.length; k += 3) {
    const i0 = idx[k];
    const i1 = idx[k + 1];
    const i2 = idx[k + 2];
    const ax = pos[i1 * 3] - pos[i0 * 3];
    const ay = pos[i1 * 3 + 1] - pos[i0 * 3 + 1];
    const az = pos[i1 * 3 + 2] - pos[i0 * 3 + 2];
    const bx = pos[i2 * 3] - pos[i0 * 3];
    const by = pos[i2 * 3 + 1] - pos[i0 * 3 + 1];
    const bz = pos[i2 * 3 + 2] - pos[i0 * 3 + 2];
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
  for (let i = 0; i < normals.length; i += 3) {
    const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= len;
    normals[i + 1] /= len;
    normals[i + 2] /= len;
  }
  return {
    positions: new Float32Array(pos),
    normals,
    colors: new Float32Array(col),
    indices: new Uint16Array(idx),
  };
}

/** Sky dome: a big hemisphere with dawn gradient vertex colours. */
function buildSkyGeometry() {
  const pos = [];
  const col = [];
  const idx = [];
  const top = CFG.skyTop;
  const mid = CFG.skyMid;
  const hor = CFG.skyHorizon;
  const R = 4200;
  const rings = 6;
  const segs = 24;
  for (let i = 0; i <= rings; i += 1) {
    const phi = (i / rings) * Math.PI * 0.5; // 0 = horizon, PI/2 = zenith
    const y = Math.sin(phi) * R;
    const r = Math.cos(phi) * R;
    // Gradient compressed toward the horizon: blue arrives low in the sky.
    const s = Math.pow(i / rings, 0.5);
    const c = [
      lerp(lerp(hor[0], mid[0], smoothstep(0, 0.45, s)), top[0], smoothstep(0.45, 1, s)),
      lerp(lerp(hor[1], mid[1], smoothstep(0, 0.45, s)), top[1], smoothstep(0.45, 1, s)),
      lerp(lerp(hor[2], mid[2], smoothstep(0, 0.45, s)), top[2], smoothstep(0.45, 1, s)),
    ];
    // Warm patch toward the rising sun (east, +X).
    for (let j = 0; j <= segs; j += 1) {
      const th = (j / segs) * Math.PI * 2;
      const x = Math.cos(th) * r;
      const z = Math.sin(th) * r;
      pos.push(x, y - 40, z);
      const sunAmt = clamp(Math.cos(th) * 0.5 + 0.5, 0, 1) * (1 - s);
      col.push(
        clamp(c[0] + sunAmt * 0.25, 0, 1),
        clamp(c[1] + sunAmt * 0.05, 0, 1),
        clamp(c[2] - sunAmt * 0.12, 0, 1),
      );
    }
  }
  for (let i = 0; i < rings; i += 1) {
    for (let j = 0; j < segs; j += 1) {
      const a = i * (segs + 1) + j;
      const b = a + segs + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return {
    positions: new Float32Array(pos),
    colors: new Float32Array(col),
    indices: new Uint16Array(idx),
  };
}

export class Renderer {
  constructor(canvas, mesh) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: true });
    this.ok = !!this.gl;
    if (!this.ok) return;
    const gl = this.gl;
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error('program: ' + gl.getProgramInfoLog(program));
    }
    gl.useProgram(program);
    this.program = program;
    this.u = {
      mvp: gl.getUniformLocation(program, 'uMVP'),
      model: gl.getUniformLocation(program, 'uModel'),
      sun: gl.getUniformLocation(program, 'uSun'),
      fogColor: gl.getUniformLocation(program, 'uFogColor'),
      fogNear: gl.getUniformLocation(program, 'uFogNear'),
      fogFar: gl.getUniformLocation(program, 'uFogFar'),
      sky: gl.getUniformLocation(program, 'uSky'),
    };
    this.a = {
      pos: gl.getAttribLocation(program, 'aPos'),
      normal: gl.getAttribLocation(program, 'aNormal'),
      color: gl.getAttribLocation(program, 'aColor'),
    };
    gl.enableVertexAttribArray(this.a.pos);
    gl.enableVertexAttribArray(this.a.normal);
    gl.enableVertexAttribArray(this.a.color);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(CFG.fogColor[0], CFG.fogColor[1], CFG.fogColor[2], 1);
    this.terrain = this.uploadMesh(mesh.terrain);
    this.trees = this.uploadMesh(mesh.trees);
    const sky = buildSkyGeometry();
    this.sky = this.uploadMesh({ ...sky, normals: new Float32Array(sky.positions.length) });
    const ring = buildRingGeometry(13, 0.7, 20);
    this.ring = this.uploadMesh({ ...ring, normals: new Float32Array(ring.positions.length) });
    const plane = buildPlaneGeometry();
    this.plane = this.uploadMesh(plane);
  }

  uploadMesh(m) {
    const gl = this.gl;
    return {
      pos: makeBuffer(gl, m.positions),
      normal: makeBuffer(gl, m.normals),
      color: makeBuffer(gl, m.colors),
      index: makeIndexBuffer(gl, m.indices),
      count: m.indices.length,
    };
  }

  bindMesh(m) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, m.pos);
    gl.vertexAttribPointer(this.a.pos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.normal);
    gl.vertexAttribPointer(this.a.normal, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.color);
    gl.vertexAttribPointer(this.a.color, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.index);
  }

  drawMesh(m, model, mvp, skyFlag) {
    const gl = this.gl;
    this.bindMesh(m);
    gl.uniformMatrix4fv(this.u.model, false, model);
    gl.uniformMatrix4fv(this.u.mvp, false, mvp);
    gl.uniform1f(this.u.sky, skyFlag ? 1 : 0);
    gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
  }

  /** Camera: cockpit (inside the nose) or chase (behind and above). */
  cameraFor(plane, chase) {
    const fx = Math.sin(plane.heading);
    const fz = Math.cos(plane.heading);
    const rx = Math.cos(plane.heading);
    const rz = -Math.sin(plane.heading);
    if (chase) {
      // Chase camera: 11 m behind and 3.4 m above the plane, looking ahead.
      const eye = [
        plane.x - fx * 11,
        plane.y + 3.4,
        plane.z - fz * 11,
      ];
      const target = [plane.x + fx * 14, plane.y + 1.4, plane.z + fz * 14];
      return { eye, target, up: [0, 1, 0], roll: plane.roll * 0.35 };
    }
    const eye = [plane.x + fx * 0.6, plane.y + 0.9, plane.z + fz * 0.6];
    const target = [
      plane.x + fx * 60 + Math.sin(plane.pitch) * 0,
      plane.y + Math.sin(plane.pitch) * 60 - 0.4,
      plane.z + fz * 60,
    ];
    // Roll the view with the bank.
    const up = [Math.sin(plane.roll) * 0.9, Math.cos(plane.roll), 0];
    return { eye, target, up, roll: plane.roll };
  }

  render(plane, chase, time, rings) {
    const gl = this.gl;
    const w = this.canvas.width;
    const h = this.canvas.height;
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const cam = this.cameraFor(plane, chase);
    const view = mat4LookAt(cam.eye, cam.target, cam.up);
    const proj = mat4Perspective((62 * Math.PI) / 180, w / h, 0.5, 9000);
    const vp = mat4Multiply(proj, view);
    gl.uniform3fv(this.u.sun, new Float32Array(CFG.sunDir));
    gl.uniform3fv(this.u.fogColor, new Float32Array(CFG.fogColor));
    gl.uniform1f(this.u.fogNear, CFG.fogNear);
    gl.uniform1f(this.u.fogFar, CFG.fogFar);
    const identity = mat4Identity();
    // Sky dome follows the camera (no depth, drawn first).
    gl.disable(gl.DEPTH_TEST);
    const skyModel = mat4Translate(cam.eye[0], 0, cam.eye[2]);
    this.drawMesh(this.sky, skyModel, vp, true);
    gl.enable(gl.DEPTH_TEST);
    // Terrain and trees.
    this.drawMesh(this.terrain, identity, vp, false);
    this.drawMesh(this.trees, identity, vp, false);
    // Rings, gently pulsing, skipped once taken.
    const ringList = rings || RINGS;
    for (const ring of ringList) {
      if (ring.taken) continue;
      const pulse = 1 + Math.sin(time * 2.2 + ring.z) * 0.04;
      let model = mat4Translate(ring.x, ring.y, ring.z);
      model = mat4Multiply(model, mat4RotateY(0));
      model = mat4Multiply(
        model,
        new Float32Array([pulse, 0, 0, 0, 0, pulse, 0, 0, 0, 0, pulse, 0, 0, 0, 0, 1]),
      );
      this.drawMesh(this.ring, model, vp, false);
    }
    // Chase view shows the whole aeroplane.
    if (chase) {
      let model = mat4Translate(plane.x, plane.y, plane.z);
      model = mat4Multiply(model, mat4RotateY(plane.heading));
      model = mat4Multiply(model, mat4RotateX(-plane.pitch));
      model = mat4Multiply(model, mat4RotateZ(plane.roll));
      this.drawMesh(this.plane, model, vp, false);
    }
  }
}

/* ---- 2D fallback: the same valley as layered silhouettes ---- */
export function drawFallback(ctx, plane, w, h, time) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#2a3a78');
  g.addColorStop(0.45, '#8a7a9e');
  g.addColorStop(0.62, '#ff9d5c');
  g.addColorStop(0.66, '#e8b48a');
  g.addColorStop(1, '#5a6a4a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Sun.
  ctx.fillStyle = 'rgba(255, 214, 150, 0.95)';
  ctx.beginPath();
  ctx.arc(w * 0.68, h * 0.52, 34, 0, Math.PI * 2);
  ctx.fill();
  // Ridges: sample the ground height across the view, far to near.
  const horizon = h * 0.62;
  for (let layer = 0; layer < 3; layer += 1) {
    const z = plane.z + 400 + layer * 500;
    const shade = ['#6a6a86', '#4c4c68', '#33334a'][layer];
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) {
      const wx = plane.x + (x / w - 0.5) * (900 - layer * 250);
      const gh = groundHeight(wx, z);
      const y = horizon - (gh - 40) * (1.1 - layer * 0.25);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  }
  // River glint and runway strip.
  ctx.strokeStyle = 'rgba(90, 160, 210, 0.8)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let z = plane.z + 200; z < plane.z + 1200; z += 60) {
    const sx = w / 2 + (riverX(z) - plane.x) * 0.35;
    const sy = horizon + (z - plane.z) * 0.12;
    if (z === plane.z + 200) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(240, 240, 235, 0.9)';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('WEBGL UNAVAILABLE — 2D FALLBACK VIEW', 16, 28);
  void time;
}
