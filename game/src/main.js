// Dawn Valley Run — the game itself. One job: own the loop, the states
// (title, flying, landed, crashed, paused), the score and the menus, and wire
// the world, the physics, the renderer, the cockpit, the input and the sound
// together. `?shot=<name>` stages a screenshot scene instead of the title.
import { CFG } from './config.js';
import { checkRing, freshPlane, nextRing, stepPlane } from './physics.js';
import { RINGS, buildTerrainMesh, groundHeight, makeTrees } from './world.js';
import { Renderer, drawFallback } from './render3d.js';
import { drawCockpit } from './cockpit.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { stageShot } from './shots.js';

const glCanvas = document.getElementById('gl');
const hudCanvas = document.getElementById('hud');
const hud = hudCanvas.getContext('2d');
const statusEl = document.getElementById('status');
const menuEl = document.getElementById('menu');
const overEl = document.getElementById('over');
const overTitle = document.getElementById('over-title');
const overText = document.getElementById('over-text');
const startBtn = document.getElementById('start-btn');
const againBtn = document.getElementById('again-btn');
const menuBest = document.getElementById('menu-best');

const trees = makeTrees();
const mesh = buildTerrainMesh(trees);
const renderer = new Renderer(glCanvas, mesh);
const sound = new Sound();

function freshRings() {
  return RINGS.map((r) => ({ ...r, taken: false }));
}

const game = {
  state: 'title',
  plane: freshPlane(),
  rings: freshRings(),
  score: 0,
  ringsTaken: 0,
  chase: false,
  paused: false,
  time: 0,
  message: '',
  messageUntil: 0,
  best: Number(window.localStorage.getItem('dawn-valley-best') || 0) || 0,
  nextRing: null,
  reset() {
    this.plane = freshPlane();
    this.rings = freshRings();
    this.score = 0;
    this.ringsTaken = 0;
    this.chase = false;
    this.paused = false;
    this.message = '';
    this.nextRing = this.rings[0];
  },
};
game.nextRing = game.rings[0];

function show(el, on) {
  el.classList.toggle('hidden', !on);
}
function announce(text) {
  statusEl.textContent = text;
}
function setMessage(text, seconds) {
  game.message = text;
  game.messageUntil = game.time + (seconds || 2.5);
}

function startGame() {
  sound.ensure();
  game.reset();
  game.state = 'flying';
  show(menuEl, false);
  show(overEl, false);
  setMessage('FLY THROUGH THE RINGS — THEN LAND ON THE STRIP', 4);
  announce('Flying. Fly through the rings, then land on the mountain runway.');
}

function endGame(landed) {
  game.state = landed ? 'landed' : 'crashed';
  const timeBonus = landed ? Math.max(0, Math.round(600 - game.time * 4)) : 0;
  const fuelBonus = landed ? Math.round(game.plane.fuel * 2) : 0;
  if (landed) {
    game.score += CFG.landingScore + timeBonus + fuelBonus;
    sound.land();
  } else {
    sound.crash();
  }
  if (game.score > game.best) {
    game.best = game.score;
    window.localStorage.setItem('dawn-valley-best', String(game.best));
  }
  overTitle.textContent = landed ? '✈ LANDED — VALLEY RUN COMPLETE' : '💥 CRASHED IN THE VALLEY';
  overText.textContent = landed
    ? `Rings ${game.ringsTaken}/5 · time bonus ${timeBonus} · fuel bonus ${fuelBonus} · SCORE ${game.score} (best ${game.best})`
    : `Rings ${game.ringsTaken}/5 · SCORE ${game.score} (best ${game.best}) — mind the mountains, keep your speed up.`;
  show(overEl, true);
  announce(overTitle.textContent + '. ' + overText.textContent);
}

const input = new Input(glCanvas, (action) => {
  if (action === 'flaps' && game.state === 'flying') {
    game.plane.flaps = !game.plane.flaps;
    setMessage(game.plane.flaps ? 'FLAPS DOWN — SLOWER, STEADIER' : 'FLAPS UP', 1.6);
    sound.blip(520, 0.12, 'sine', 0.12);
  }
  if (action === 'camera' && game.state === 'flying') {
    game.chase = !game.chase;
    setMessage(game.chase ? 'CHASE VIEW' : 'COCKPIT VIEW', 1.4);
  }
  if (action === 'restart' && game.state !== 'title') startGame();
  if (action === 'pause' && (game.state === 'flying' || game.state === 'paused')) {
    game.paused = !game.paused;
    game.state = game.paused ? 'paused' : 'flying';
    setMessage(game.paused ? 'PAUSED — P TO RESUME' : '', 1);
  }
  if (action === 'mute') {
    const muted = sound.toggleMute();
    setMessage(muted ? 'SOUND OFF' : 'SOUND ON', 1.2);
  }
  if (action === 'confirm' && game.state === 'title') startGame();
  if (action === 'confirm' && (game.state === 'landed' || game.state === 'crashed')) startGame();
});

startBtn.addEventListener('click', startGame);
againBtn.addEventListener('click', startGame);
menuBest.textContent = game.best > 0 ? `Best score: ${game.best}` : 'First flight? Fly the rings, then land.';

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 1); // cap pixel ratio: 1 CPU sandbox
  for (const c of [glCanvas, hudCanvas]) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    c.style.width = `${w}px`;
    c.style.height = `${h}px`;
  }
}
window.addEventListener('resize', resize);
resize();

// Screenshot staging: ?shot=start|play|approach|chase&seed=1
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
if (shotName) {
  stageShot(shotName, game);
  show(menuEl, game.state === 'title');
  show(overEl, false);
  // Freeze the sim after staging: the screenshot shows exactly the staged
  // frame, and the live loop cannot fly on and crash it.
  game.frozen = true;
}

let last = performance.now();
let acc = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  game.time += dt;
  if (game.message && game.time > game.messageUntil) game.message = '';

  if (game.state === 'flying' && !game.paused && !game.frozen) {
    acc += dt;
    while (acc >= CFG.step) {
      acc -= CFG.step;
      const stick = input.stick();
      const lever = input.leverThrottle();
      if (lever !== null) game.plane.throttle = lever;
      const event = stepPlane(game.plane, stick, CFG.step);
      const ring = checkRing(game.plane, game.rings);
      if (ring) {
        game.score += CFG.ringScore;
        game.ringsTaken += 1;
        game.nextRing = nextRing(game.rings);
        sound.ring();
        setMessage(`RING ${game.ringsTaken}/5  +${CFG.ringScore}`, 1.8);
      }
      if (event === 'landed') {
        endGame(true);
        break;
      }
      if (event === 'crashed') {
        endGame(false);
        break;
      }
    }
    // Throttle lever drag keeps the last value; keyboard W/S adjusts from it.
    const lever = input.leverThrottle();
    if (lever !== null) input.throttleValue = lever;
  }

  // ---- draw ----
  const w = hudCanvas.width;
  const h = hudCanvas.height;
  hud.clearRect(0, 0, w, h);
  if (renderer.ok) {
    renderer.render(game.plane, game.chase, game.time, game.rings);
  } else {
    drawFallback(hud, game.plane, w, h, game.time);
  }
  if (game.state !== 'title') {
    // Chase view shows the whole aeroplane: HUD only, no cockpit panel.
    drawCockpit(hud, w, h, game, game.time, !game.chase);
  } else {
    // Title screen: show the valley behind the menu, plus a thin HUD hint.
    hud.fillStyle = 'rgba(255, 233, 176, 0.9)';
    hud.font = 'bold 16px system-ui, sans-serif';
    hud.textAlign = 'center';
    hud.fillText('ARROWS fly · W/S throttle · F flaps · SPACE brake · C camera · M sound', w / 2, h - 24);
  }
  if (game.state === 'paused') {
    hud.fillStyle = 'rgba(8, 10, 16, 0.55)';
    hud.fillRect(0, 0, w, h);
    hud.fillStyle = '#ffe9b0';
    hud.font = 'bold 34px system-ui, sans-serif';
    hud.textAlign = 'center';
    hud.fillText('PAUSED', w / 2, h / 2);
  }
  sound.update(game.plane, game.state === 'flying' && !game.paused);
  window.__shotReady = true; // first frame rendered (used by the screenshot driver)
  window.requestAnimationFrame(frame);
}
window.requestAnimationFrame(frame);
