// Dawn Valley Run — screenshot staging. One job: play the real rules forward
// from a fresh world for a fixed number of steps, steered by a simple autopilot,
// so each ?shot= scene is what a short game really looks like and the same
// seed always gives the same frame.
import { CFG } from './config.js';
import { clamp } from './random.js';
import { checkRing, nextRing, stepPlane } from './physics.js';
import { RUNWAY } from './world.js';

const STEP = CFG.step;

/** Wrap an angle to [-PI, PI]. */
function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Steer toward a target point at a target speed. Returns a stick object. */
function autopilot(plane, target, targetSpeed, gentle) {
  let tx = target.x;
  let ty = target.y;
  let tz = target.z;
  // Corridor: if the plane drifts toward a wall, fly back to the centreline
  // before chasing the next ring.
  if (Math.abs(plane.x) > 85 && tz > plane.z) {
    tx = 0;
    ty = plane.y + 12;
    tz = plane.z + 500;
  }
  const dx = tx - plane.x;
  const dz = tz - plane.z;
  const dy = ty - plane.y;
  const wantHeading = Math.atan2(dx, dz);
  const headingErr = wrapAngle(wantHeading - plane.heading);
  const roll = clamp(headingErr * (gentle ? 1.0 : 1.2), -1, 1);
  const pitchGain = gentle ? 0.004 : 0.012;
  const pitchClamp = gentle ? 0.08 : 0.3;
  const wantPitch = clamp(dy * pitchGain, -pitchClamp, pitchClamp);
  const pitch = clamp(wantPitch / 0.42, -1, 1);
  const throttleDelta = plane.speed < targetSpeed ? 1 : plane.speed > targetSpeed + 6 ? -1 : 0;
  return { pitch, roll, throttleDelta, brake: plane.speed > targetSpeed + 12, flapsToggle: false };
}

/** Run the sim for `seconds`, steering at each step; returns the last event. */
function runFor(game, seconds, targetFn) {
  let event = '';
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const target = targetFn(game);
    const stick = autopilot(game.plane, target.point, target.speed, target.gentle);
    if (target.flaps && !game.plane.flaps) stick.flapsToggle = true;
    event = stepPlane(game.plane, stick, STEP);
    const ring = checkRing(game.plane, game.rings);
    if (ring) {
      game.score += CFG.ringScore;
      game.ringsTaken += 1;
    }
    if (event === 'landed' || event === 'crashed') break;
  }
  return event;
}

/**
 * Set `game` to the named scene and return the screen state to draw.
 * Scenes: start (title over the valley), play (mid-flight, rings ahead),
 * approach (final approach to the runway), chase (banking chase view).
 */
export function stageShot(name, game) {
  game.reset();
  if (name === 'approach') {
    // This scene is the end of a run: all five rings are already collected,
    // so the autopilot aims at the runway, never back at a ring behind us.
    for (const r of game.rings) r.taken = true;
    game.ringsTaken = 5;
    game.score = 5 * CFG.ringScore;
    game.nextRing = null;
    const p = game.plane;
    p.x = 4;
    p.y = 78;
    p.z = 1900;
    p.heading = 0;
    p.pitch = -0.04;
    p.roll = 0;
    p.speed = 46;
    p.throttle = 0.42;
    p.flaps = true;
    runFor(game, 10, () => ({ point: { x: 0, y: 22, z: RUNWAY.z0 + 80 }, speed: 40, flaps: true, gentle: true }));
    game.state = 'flying';
    game.message = '';
    return;
  }
  if (name === 'chase' || name === 'play') {
    const seconds = name === 'chase' ? 13 : 16;
    game.chase = name === 'chase';
    runFor(game, seconds, (g) => {
      const ring = nextRing(g.rings);
      if (ring) return { point: ring, speed: 55, flaps: false };
      return { point: { x: 0, y: 60, z: RUNWAY.z0 }, speed: 50, flaps: false };
    });
    game.state = 'flying';
    game.message = '';
    return;
  }
  // start: a few seconds of level dawn flight under the title screen.
  runFor(game, 4, () => ({ point: { x: 0, y: 110, z: 800 }, speed: 52, flaps: false }));
  game.state = 'title';
  game.message = '';
}
