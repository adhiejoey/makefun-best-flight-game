// Dawn Valley Run — the flight model. One job: turn stick, throttle and flaps
// into a moving aeroplane, and decide crashes, ring pickups and landings.
import { CFG } from './config.js';
import { clamp, lerp } from './random.js';
import { groundHeight, ringDistance, RUNWAY } from './world.js';

export function freshPlane() {
  const s = CFG.start;
  return {
    x: s.x,
    y: s.y,
    z: s.z,
    heading: s.heading,
    pitch: s.pitch,
    roll: s.roll,
    speed: s.speed,
    throttle: s.throttle,
    flaps: false,
    brake: false,
    fuel: CFG.fuelMax,
    verticalSpeed: 0,
    rpm: 0.7,
  };
}

/**
 * Advance the plane one fixed step. `stick` is { pitch, roll, throttleDelta,
 * brake, flapsToggle } with pitch/roll in [-1, 1]. Returns an event string:
 * 'ring', 'landed', 'crashed' or ''.
 */
export function stepPlane(p, stick, dt) {
  // Throttle and flaps.
  p.throttle = clamp(p.throttle + stick.throttleDelta * dt * 0.5, 0, 1);
  if (stick.flapsToggle) p.flaps = !p.flaps;
  p.brake = stick.brake;

  // Fuel: full throttle drinks, idle sips; empty tanks mean a glider.
  const burn = p.fuel > 0 ? CFG.fuelBurnIdle + (CFG.fuelBurn - CFG.fuelBurnIdle) * p.throttle : 0;
  p.fuel = Math.max(0, p.fuel - burn * dt);
  const thrust = p.fuel > 0 ? p.throttle : 0;

  // Attitude follows the stick, with a little lag so it feels flown.
  const targetPitch = clamp(stick.pitch * 0.42, -0.42, 0.42);
  const targetRoll = clamp(stick.roll * 1.1, -1.1, 1.1);
  p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 3.2);
  p.roll += (targetRoll - p.roll) * Math.min(1, dt * 2.6);

  // Banking turns the nose; pitch changes climb. Positive roll banks right,
  // and a right bank turns the heading to the right (toward +X).
  p.heading += p.roll * CFG.turnRate * dt * (0.4 + 0.6 * (p.speed / CFG.maxSpeed));
  const stall = p.flaps ? CFG.stallFlaps : CFG.stallClean;

  // Speed chases the throttle, drag grows with speed, flaps and brake.
  const targetSpeed = CFG.minSpeed + thrust * (CFG.maxSpeed - CFG.minSpeed);
  let drag = CFG.dragBase + (p.flaps ? CFG.flapDrag : 0) + (p.brake ? CFG.brakeDrag : 0);
  drag += Math.abs(p.roll) * 0.25;
  p.speed += (targetSpeed - p.speed) * Math.min(1, dt * drag * 0.55);

  // Climb from pitch, minus a sink when slow (a stall mushes, it never spins).
  let climb = Math.sin(p.pitch) * p.speed * CFG.climbFactor;
  if (p.speed < stall) {
    const short = (stall - p.speed) / stall;
    climb -= short * short * 26;
  }
  // Gentle valley wind, stronger with altitude.
  const gust = Math.sin(p.z * 0.01 + p.x * 0.02) * 1.5 * (p.y / 160);
  const prevY = p.y;
  p.x += Math.sin(p.heading) * Math.cos(p.pitch) * p.speed * dt + gust * dt;
  p.z += Math.cos(p.heading) * Math.cos(p.pitch) * p.speed * dt;
  p.y += climb * dt;
  p.verticalSpeed = (p.y - prevY) / dt;
  p.rpm = lerp(p.rpm, 0.25 + thrust * 0.75, dt * 2);

  // Valley walls: soft push back, never a hard wall.
  if (p.x < -660) p.x = -660;
  if (p.x > 660) p.x = 660;
  if (p.z < -260) p.z = -260;
  if (p.z > 3160) p.z = 3160;

  const ground = groundHeight(p.x, p.z);
  const onRunway =
    Math.abs(p.x - RUNWAY.x) < RUNWAY.width / 2 &&
    p.z > RUNWAY.z0 &&
    p.z < RUNWAY.z1;
  const clearance = p.y - ground;

  // Touchdown: gentle, slow, wings near level on the strip = a landing.
  if (clearance <= 1.5) {
    if (onRunway && p.verticalSpeed > -3.2 && Math.abs(p.roll) < 0.25 && p.speed < 46) {
      p.y = ground + 1.5;
      return 'landed';
    }
    return 'crashed';
  }
  // Mountain strike.
  if (clearance <= 0.5) return 'crashed';
  return '';
}

/** Which ring is next (first not yet taken). */
export function nextRing(rings) {
  for (const r of rings) if (!r.taken) return r;
  return null;
}

/** Collect a ring the plane just flew through; returns the ring or null. */
export function checkRing(p, rings) {
  for (const r of rings) {
    if (r.taken) continue;
    if (ringDistance(p, r) < r.r + 2) {
      r.taken = true;
      return r;
    }
  }
  return null;
}
