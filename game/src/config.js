// Dawn Valley Run — tuning constants. One job: every number the flight model,
// the world and the renderer agree on, in one place.
export const CFG = {
  // World: the valley runs along +Z. x in [-700, 700], z in [-300, 3200].
  worldSeed: 20261126,
  valleyHalfWidth: 700,
  valleyFloorHalf: 250,
  mountainHeight: 200,
  snowLine: 120,
  rockLine: 55,

  // Flight model (arcade, fixed step 1/60).
  step: 1 / 60,
  minSpeed: 16,
  maxSpeed: 78,
  stallClean: 34,
  stallFlaps: 25,
  cruiseThrottle: 0.62,
  pitchRate: 0.85,
  rollRate: 1.9,
  turnRate: 0.55,
  climbFactor: 0.9,
  dragBase: 0.35,
  brakeDrag: 1.6,
  flapDrag: 0.55,
  fuelMax: 100,
  fuelBurn: 0.32, // per second at full throttle
  fuelBurnIdle: 0.05,

  // Runway: a short mountain strip at the valley's far end.
  runway: { x: 0, z0: 2620, z1: 2920, width: 34, elevation: 9, heading: 0 },

  // Rings: five target rings down the valley. x, y (altitude), z, radius.
  rings: [
    { x: -30, y: 95, z: 520, r: 13 },
    { x: 55, y: 120, z: 1020, r: 13 },
    { x: -70, y: 105, z: 1520, r: 13 },
    { x: 40, y: 140, z: 2020, r: 13 },
    { x: 0, y: 80, z: 2380, r: 13 },
  ],
  ringScore: 250,
  landingScore: 500,

  // Start: on the valley floor, heading down the valley (+Z).
  start: { x: 0, y: 110, z: -40, heading: 0, pitch: 0, roll: 0, speed: 52, throttle: 0.62 },

  // Dawn light: low sun from the east, warm key + cool ambient.
  sunDir: [0.62, 0.28, -0.72],
  skyTop: [0.16, 0.22, 0.48],
  skyMid: [0.55, 0.48, 0.62],
  skyHorizon: [1.0, 0.62, 0.38],
  fogColor: [0.93, 0.72, 0.55],
  fogNear: 350,
  fogFar: 2400,

  // Colours (0..1) for the terrain vertex painter.
  colors: {
    snow: [0.93, 0.94, 0.98],
    rock: [0.42, 0.38, 0.36],
    pine: [0.13, 0.28, 0.16],
    meadow: [0.32, 0.45, 0.22],
    river: [0.25, 0.5, 0.68],
    sand: [0.72, 0.64, 0.5],
    asphalt: [0.23, 0.23, 0.25],
    line: [0.92, 0.9, 0.82],
    trunk: [0.32, 0.22, 0.14],
    needle: [0.1, 0.26, 0.14],
  },
};
