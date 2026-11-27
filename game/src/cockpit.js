// Dawn Valley Run — cockpit and HUD. One job: everything drawn in 2D over the
// 3D view — the lit instrument panel, the nose and wing roots, and the HUD text
// (altitude, speed, heading, rings, score, fuel and messages).
import { CFG } from './config.js';
import { clamp } from './random.js';
import { RUNWAY, groundHeight } from './world.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function dial(ctx, cx, cy, r, label, valueText, subText) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#10141c';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#c8b98a';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 5, 0, Math.PI * 2);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(200, 185, 138, 0.5)';
  ctx.stroke();
  ctx.fillStyle = '#ffe9b0';
  ctx.font = `bold ${Math.round(r * 0.34)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = '#ffb347';
  ctx.shadowBlur = 12;
  ctx.fillText(valueText, cx, cy - r * 0.08);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#9fb4c8';
  ctx.font = `${Math.round(r * 0.2)}px system-ui, sans-serif`;
  ctx.fillText(label, cx, cy + r * 0.48);
  if (subText) {
    ctx.fillStyle = '#c8d4de';
    ctx.font = `${Math.round(r * 0.18)}px system-ui, sans-serif`;
    ctx.fillText(subText, cx, cy + r * 0.72);
  }
  ctx.restore();
}

function needle(ctx, cx, cy, r, angle, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, r * 0.12);
  ctx.lineTo(0, -r * 0.82);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function tickRing(ctx, cx, cy, r, count, majorEvery) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#d8d2c0';
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    const major = i % majorEvery === 0;
    ctx.lineWidth = major ? 2.5 : 1;
    ctx.beginPath();
    ctx.moveTo(Math.sin(a) * r * (major ? 0.82 : 0.88), -Math.cos(a) * r * (major ? 0.82 : 0.88));
    ctx.lineTo(Math.sin(a) * r * 0.96, -Math.cos(a) * r * 0.96);
    ctx.stroke();
  }
  ctx.restore();
}

function horizon(ctx, cx, cy, r, pitch, roll) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-roll);
  const dy = clamp(pitch, -0.5, 0.5) * r * 1.6;
  ctx.fillStyle = '#7fb2e0';
  ctx.fillRect(-r, -r + dy, r * 2, r);
  ctx.fillStyle = '#c98a4a';
  ctx.fillRect(-r, dy, r * 2, r);
  ctx.fillStyle = '#e8e2d0';
  ctx.fillRect(-r, dy - 2, r * 2, 4);
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#c8b98a';
  ctx.stroke();
  ctx.restore();
  // Fixed wings marker.
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#ffe9b0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-r * 0.55, 0);
  ctx.lineTo(-r * 0.15, 0);
  ctx.moveTo(r * 0.15, 0);
  ctx.lineTo(r * 0.55, 0);
  ctx.stroke();
  ctx.fillStyle = '#ffe9b0';
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Draw the cockpit panel, nose, instruments and HUD over the 3D frame.
 *  With showPanel false (chase view) only the HUD is drawn. */
export function drawCockpit(ctx, w, h, game, time, showPanel = true) {
  const p = game.plane;
  const alt = Math.max(0, Math.round(p.y - groundHeight(p.x, p.z)));
  const spd = Math.round(p.speed * 1.94); // knots
  const hdg = Math.round(((p.heading * 180) / Math.PI) % 360 + 360) % 360;
  const panelH = Math.round(h * 0.3);
  const panelY = h - panelH;

  if (showPanel) {
    // ---- nose, spinner and wing roots (the aircraft in frame) ----
    ctx.save();
    // Propeller blur disc.
    const spin = time * (6 + p.rpm * 26);
    ctx.translate(w / 2, h * 0.62);
    ctx.save();
    ctx.rotate(spin % Math.PI);
    ctx.fillStyle = 'rgba(220, 225, 235, 0.13)';
    ctx.fillRect(-4, -h * 0.24, 8, h * 0.48);
    ctx.restore();
    ctx.fillStyle = '#8c1f16';
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d8d2c0';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Wing roots sweeping in from the sides.
    ctx.fillStyle = '#a33327';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.66);
    ctx.lineTo(w * 0.2, h * 0.86);
    ctx.lineTo(0, h * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w, h * 0.66);
    ctx.lineTo(w * 0.8, h * 0.86);
    ctx.lineTo(w, h * 0.8);
    ctx.closePath();
    ctx.fill();

    // ---- dashboard panel ----
    const grad = ctx.createLinearGradient(0, panelY, 0, h);
    grad.addColorStop(0, '#232833');
    grad.addColorStop(0.12, '#161a22');
    grad.addColorStop(1, '#0b0d12');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, panelY + 26);
    ctx.quadraticCurveTo(w / 2, panelY - 14, w, panelY + 26);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(200, 185, 138, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const cy = panelY + panelH * 0.52;
    const r = Math.min(panelH * 0.36, 52);
    const gap = Math.min(w * 0.14, 150);
    const cx = w / 2;

    // Airspeed, artificial horizon, altimeter.
    dial(ctx, cx - gap * 1.5, cy, r, 'KT', String(spd), 'AIRSPEED');
    tickRing(ctx, cx - gap * 1.5, cy, r, 12, 3);
    needle(ctx, cx - gap * 1.5, cy, r, ((spd % 120) / 120) * Math.PI * 2 - Math.PI, '#ffb347');
    horizon(ctx, cx, cy, r * 0.92, p.pitch, p.roll);
    dial(ctx, cx + gap * 1.5, cy, r, 'ALT', String(alt), 'METRES');
    tickRing(ctx, cx + gap * 1.5, cy, r, 12, 3);
    needle(ctx, cx + gap * 1.5, cy, r, ((alt % 1000) / 1000) * Math.PI * 2 - Math.PI, '#ffb347');

    // Fuel + RPM small gauges, left and right of centre.
    dial(ctx, cx - gap * 0.62, cy + r * 0.1, r * 0.52, 'FUEL', `${Math.round(p.fuel)}`, p.fuel < 20 ? 'LOW' : 'L');
    needle(ctx, cx - gap * 0.62, cy + r * 0.1, r * 0.52, -Math.PI * 0.75 + (p.fuel / 100) * Math.PI * 1.5, p.fuel < 20 ? '#ff5a4a' : '#7ee2a0');
    dial(ctx, cx + gap * 0.62, cy + r * 0.1, r * 0.52, 'RPM', `${Math.round(p.rpm * 2700)}`, p.flaps ? 'FLAPS' : '');
    needle(ctx, cx + gap * 0.62, cy + r * 0.1, r * 0.52, -Math.PI * 0.75 + p.rpm * Math.PI * 1.5, '#7ec8ff');

    // Throttle lever (right edge of the panel): drag it with the mouse.
    const leverX = w - 52;
    const leverTop = panelY + 18;
    const leverH = panelH - 36;
    ctx.fillStyle = 'rgba(10, 14, 20, 0.7)';
    roundRect(ctx, leverX - 12, leverTop, 24, leverH, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200, 185, 138, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const leverY = leverTop + leverH - p.throttle * leverH;
    ctx.fillStyle = '#ffb347';
    ctx.shadowColor = '#ffb347';
    ctx.shadowBlur = 10;
    roundRect(ctx, leverX - 16, leverY - 7, 32, 14, 5);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#9fb4c8';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('THR', leverX, leverTop + leverH + 14);
  }

  const cx = w / 2;

  // ---- HUD: heading tape, big readouts, rings, score ----
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const tapeY = 46;
  ctx.fillStyle = 'rgba(10, 14, 20, 0.55)';
  roundRect(ctx, cx - 190, tapeY - 26, 380, 34, 8);
  ctx.fill();
  ctx.fillStyle = '#ffe9b0';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(`${String(hdg).padStart(3, '0')}°`, cx, tapeY);
  ctx.fillStyle = '#9fb4c8';
  ctx.font = '13px system-ui, sans-serif';
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  for (let k = -2; k <= 2; k += 1) {
    const d = ((Math.round(hdg / 45) + k) % 8 + 8) % 8;
    ctx.fillText(dirs[d], cx + k * 64, tapeY + 44);
  }
  ctx.fillStyle = '#ff5a4a';
  ctx.beginPath();
  ctx.moveTo(cx - 7, tapeY + 12);
  ctx.lineTo(cx + 7, tapeY + 12);
  ctx.lineTo(cx, tapeY + 22);
  ctx.closePath();
  ctx.fill();

  // Big ALT / SPD / HDG blocks, top corners.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(10, 14, 20, 0.55)';
  roundRect(ctx, 14, 14, 250, 64, 10);
  ctx.fill();
  roundRect(ctx, w - 264, 14, 250, 64, 10);
  ctx.fill();
  ctx.fillStyle = '#8fa8bd';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('ALTITUDE', 28, 36);
  ctx.fillText('SPEED', 28, 62);
  ctx.fillStyle = '#ffe9b0';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`${alt} m`, 120, 38);
  ctx.fillText(`${spd} kt`, 120, 64);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#8fa8bd';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('SCORE', w - 28, 36);
  ctx.fillText('RINGS', w - 28, 62);
  ctx.fillStyle = '#ffe9b0';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(String(game.score), w - 110, 38);
  ctx.fillText(`${game.ringsTaken} / ${CFG.rings.length}`, w - 110, 64);

  // Centre reticle + next-ring cue.
  ctx.strokeStyle = 'rgba(255, 233, 176, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, h * 0.42, 14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 22, h * 0.42);
  ctx.lineTo(cx - 8, h * 0.42);
  ctx.moveTo(cx + 8, h * 0.42);
  ctx.lineTo(cx + 22, h * 0.42);
  ctx.moveTo(cx, h * 0.42 - 22);
  ctx.lineTo(cx, h * 0.42 - 8);
  ctx.moveTo(cx, h * 0.42 + 8);
  ctx.lineTo(cx, h * 0.42 + 22);
  ctx.stroke();

  const next = game.nextRing;
  if (next) {
    const dx = next.x - p.x;
    const dz = next.z - p.z;
    const dist = Math.round(Math.hypot(dx, dz));
    const rel = Math.atan2(dx, dz) - p.heading;
    const off = clamp(Math.sin(rel) * w * 0.3, -w * 0.3, w * 0.3);
    const label = `◉ NEXT RING ${dist}m ${rel > 0.25 ? '→' : rel < -0.25 ? '←' : '▲'}`;
    ctx.font = 'bold 15px system-ui, sans-serif';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(10, 14, 20, 0.6)';
    roundRect(ctx, cx + off - tw / 2 - 10, h * 0.3 - 20, tw + 20, 26, 8);
    ctx.fill();
    ctx.fillStyle = '#ffb347';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx + off, h * 0.3);
  } else if (game.state === 'flying') {
    const dist = Math.round(Math.hypot(RUNWAY.x - p.x, RUNWAY.z0 - p.z));
    const label = `✈ RUNWAY AHEAD — ${dist}m — LINE UP AND LAND`;
    ctx.font = 'bold 15px system-ui, sans-serif';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(10, 14, 20, 0.6)';
    roundRect(ctx, cx - tw / 2 - 10, h * 0.3 - 20, tw + 20, 26, 8);
    ctx.fill();
    ctx.fillStyle = '#7ee2a0';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, h * 0.3);
  }

  // Warnings.
  if (p.fuel < 20 && game.state === 'flying') {
    ctx.fillStyle = Math.sin(time * 6) > 0 ? '#ff5a4a' : '#ffb347';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ LOW FUEL', cx, h * 0.2);
  }
  if (p.speed < (p.flaps ? CFG.stallFlaps : CFG.stallClean) + 4 && game.state === 'flying') {
    ctx.fillStyle = '#ff5a4a';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ STALL — THROTTLE UP', cx, h * 0.2 + 26);
  }
  if (game.message) {
    ctx.fillStyle = '#ffe9b0';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 6;
    ctx.fillText(game.message, cx, h * 0.16);
    ctx.shadowBlur = 0;
  }
}
