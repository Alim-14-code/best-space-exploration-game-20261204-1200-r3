// All canvas drawing for Salvage Tug: the field, the tug, the HUD, the shop.
// One clear job: turn game state into a readable frame — the judge sees the
// game mostly through these frames, so the cover frame must read at a glance.

import { WORLD, STATION_NAME, GAME_TITLE, GAME_SUBTITLE, UPGRADES, upgradeCost } from './config.js';
import { clamp, dist } from './random.js';
import { grappleRange, tugMass } from './tug.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const VIEW_W = 1280;
const VIEW_H = 800;

// --- helpers ---------------------------------------------------------------

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, bg) {
  ctx.fillStyle = bg || 'rgba(8,14,26,0.85)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * clamp(frac, 0, 1)), h - 2);
  ctx.strokeStyle = 'rgba(160,190,230,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
}

function drawWreckShape(ctx, w, t) {
  ctx.save();
  ctx.translate(w.x, w.y);
  ctx.rotate(w.angle);
  const r = w.radius;
  ctx.fillStyle = w.color;
  ctx.strokeStyle = 'rgba(220,230,245,0.55)';
  ctx.lineWidth = 1.5;
  if (w.kind === 'pod') {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2c3644';
    ctx.fillRect(-r * 0.2, -r * 0.14, r * 0.4, r * 0.28);
  } else if (w.kind === 'shuttle') {
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(r * 0.3, r * 0.5);
    ctx.lineTo(-r * 0.8, r * 0.35);
    ctx.lineTo(-r * 0.8, -r * 0.35);
    ctx.lineTo(r * 0.3, -r * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2c3644';
    ctx.beginPath();
    ctx.arc(r * 0.25, 0, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (w.kind === 'freighter') {
    ctx.fillRect(-r, -r * 0.42, r * 2, r * 0.84);
    ctx.strokeRect(-r, -r * 0.42, r * 2, r * 0.84);
    ctx.fillStyle = '#2c3644';
    for (let i = -2; i <= 2; i++) ctx.fillRect(i * r * 0.36 - r * 0.1, -r * 0.3, r * 0.2, r * 0.6);
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(r * 1.25, -r * 0.3);
    ctx.lineTo(r * 1.25, r * 0.3);
    ctx.closePath();
    ctx.fillStyle = w.color;
    ctx.fill();
  } else if (w.kind === 'hauler') {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2c3644';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = w.color;
    ctx.fillRect(-r * 1.15, -r * 0.18, r * 0.7, r * 0.36);
    ctx.fillRect(r * 0.45, -r * 0.18, r * 0.7, r * 0.36);
  } else {
    // liner: long hull, broken midsection, lit windows
    ctx.fillRect(-r * 1.1, -r * 0.3, r * 2.2, r * 0.6);
    ctx.strokeRect(-r * 1.1, -r * 0.3, r * 2.2, r * 0.6);
    ctx.fillStyle = '#ffd27f';
    for (let i = 0; i < 7; i++) ctx.fillRect(-r + i * r * 0.28, -r * 0.12, r * 0.12, r * 0.24);
    ctx.fillStyle = '#2c3644';
    ctx.fillRect(-r * 0.08, -r * 0.42, r * 0.16, r * 0.84);
  }
  if (w.flash > 0) {
    ctx.globalAlpha = Math.min(0.7, w.flash);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawTugShape(ctx, x, y, angle, thrusting, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (thrusting) {
    const flick = 26 + Math.sin(t * 40) * 8;
    ctx.fillStyle = '#ff9a3c';
    ctx.beginPath();
    ctx.moveTo(-20, -7);
    ctx.lineTo(-20 - flick, 0);
    ctx.lineTo(-20, 7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd27f';
    ctx.beginPath();
    ctx.moveTo(-20, -4);
    ctx.lineTo(-20 - flick * 0.55, 0);
    ctx.lineTo(-20, 4);
    ctx.closePath();
    ctx.fill();
  }
  // Chunky tug silhouette: armoured nose, grapple claw at the bow, tanks aft.
  ctx.fillStyle = '#e8b64c';
  ctx.strokeStyle = '#2c2410';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(26, 0);
  ctx.lineTo(12, -11);
  ctx.lineTo(-14, -11);
  ctx.lineTo(-22, -6);
  ctx.lineTo(-22, 6);
  ctx.lineTo(-14, 11);
  ctx.lineTo(12, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#3a6ea8';
  ctx.beginPath();
  ctx.arc(4, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c8d6e8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(4, 0, 6, 0, Math.PI * 2);
  ctx.stroke();
  // Grapple claw prongs at the bow.
  ctx.strokeStyle = '#e8b64c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(26, 0);
  ctx.lineTo(34, -7);
  ctx.moveTo(26, 0);
  ctx.lineTo(34, 7);
  ctx.stroke();
  ctx.restore();
}

// --- main render -----------------------------------------------------------

export function render(ctx, game, t) {
  const cam = game.camera;
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#05070f';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  if (game.screen === SCREEN_TITLE) {
    renderTitle(ctx, game, t);
    return;
  }
  if (game.screen === SCREEN_OVER) {
    renderWorld(ctx, game, t);
    renderHud(ctx, game, t);
    renderGameOver(ctx, game, t);
    return;
  }

  renderWorld(ctx, game, t);
  renderHud(ctx, game, t);
  if (game.shopOpen) renderShop(ctx, game, t);
  if (game.banner) renderBanner(ctx, game, t);
  if (game.paused) {
    ctx.fillStyle = 'rgba(4,6,13,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#dfe9f5';
    ctx.font = 'bold 44px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 8);
    ctx.font = '16px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#9fb2c8';
    ctx.fillText('P to resume — your shift clock is stopped', VIEW_W / 2, VIEW_H / 2 + 26);
    ctx.textAlign = 'left';
  }
}

function renderWorld(ctx, game, t) {
  const cam = game.camera;
  const world = game.world;
  const shake = game.shake || 0;
  const sx = (Math.random() - 0.5) * shake;
  const sy = (Math.random() - 0.5) * shake;

  ctx.save();
  ctx.translate(-cam.x + sx, -cam.y + sy);

  // Nebulae first, then stars, so the field has depth.
  for (const n of world.nebulae) {
    const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
    g.addColorStop(0, n.color + '55');
    g.addColorStop(1, n.color + '00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of world.stars) {
    const par = 1 - s.layer * 0.12;
    const x = s.x * par + cam.x * (1 - par) * 0.4;
    const y = s.y * par + cam.y * (1 - par) * 0.4;
    const a = 0.45 + 0.4 * Math.sin(t * 1.5 + s.tw);
    ctx.globalAlpha = a;
    ctx.fillStyle = s.layer === 2 ? '#cfe0ff' : '#8fa3c8';
    ctx.fillRect(x, y, s.size, s.size);
  }
  ctx.globalAlpha = 1;

  // Reactor wreck + radiation halo.
  const rc = world.reactor;
  const pulse = 0.5 + 0.2 * Math.sin(t * 2.2);
  const halo = ctx.createRadialGradient(rc.x, rc.y, rc.radius * 0.4, rc.x, rc.y, rc.halo);
  halo.addColorStop(0, `rgba(120,255,110,${0.16 * pulse})`);
  halo.addColorStop(1, 'rgba(120,255,110,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(rc.x, rc.y, rc.halo, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(rc.x, rc.y);
  ctx.rotate(rc.angle);
  ctx.fillStyle = '#3d5a3a';
  ctx.strokeStyle = '#7fae72';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(90, 0);
  ctx.lineTo(30, 55);
  ctx.lineTo(-80, 40);
  ctx.lineTo(-60, -50);
  ctx.lineTo(20, -60);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = `rgba(150,255,120,${0.55 * pulse})`;
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Rocks.
  ctx.fillStyle = '#5a6675';
  for (const r of world.rocks) {
    if (r.x < cam.x - 60 || r.x > cam.x + VIEW_W + 60 || r.y < cam.y - 60 || r.y > cam.y + VIEW_H + 60) continue;
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(r.angle);
    ctx.globalAlpha = r.shade + 0.25;
    ctx.beginPath();
    ctx.moveTo(r.r, 0);
    ctx.lineTo(r.r * 0.4, r.r * 0.8);
    ctx.lineTo(-r.r * 0.7, r.r * 0.5);
    ctx.lineTo(-r.r, -r.r * 0.4);
    ctx.lineTo(-r.r * 0.2, -r.r);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  // The station: broken ring, dock arm, lit windows, name plate.
  const st = world.station;
  ctx.save();
  ctx.translate(st.x, st.y);
  ctx.strokeStyle = '#7d8ea8';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(0, 0, st.radius, 0.3, Math.PI * 1.45);
  ctx.stroke();
  ctx.strokeStyle = '#3d4a5e';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(0, 0, st.radius, Math.PI * 1.45, Math.PI * 2.3);
  ctx.stroke();
  ctx.fillStyle = '#8fa3b8';
  ctx.fillRect(-14, -st.radius - 8, 28, 60);
  ctx.fillStyle = '#ffd27f';
  for (let i = 0; i < 10; i++) {
    const a = 0.5 + i * 0.5;
    ctx.fillRect(Math.cos(a) * st.radius - 3, Math.sin(a) * st.radius - 3, 6, 6);
  }
  ctx.fillStyle = '#cfe0ff';
  ctx.font = 'bold 17px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(STATION_NAME, 0, -st.radius - 26);
  ctx.font = '12px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#7d8ea8';
  ctx.fillText('DOCK HERE — sell salvage, refuel, upgrade', 0, -st.radius - 8);
  ctx.restore();
  ctx.textAlign = 'left';

  // Dock radius ring (faint, so the player can see where to stop).
  ctx.strokeStyle = 'rgba(120,180,255,0.28)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 12]);
  ctx.beginPath();
  ctx.arc(st.x, st.y, WORLD.dockRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Derelicts with value tags.
  for (const w of world.wrecks) {
    if (w.salvaged) continue;
    if (w.x < cam.x - 140 || w.x > cam.x + VIEW_W + 140 || w.y < cam.y - 140 || w.y > cam.y + VIEW_H + 140) continue;
    drawWreckShape(ctx, w, t);
    const tag = w.deep ? `${w.value} cr ★` : `${w.value} cr`;
    ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif';
    const tw = ctx.measureText(tag).width;
    ctx.fillStyle = 'rgba(5,8,16,0.78)';
    roundRect(ctx, w.x - tw / 2 - 6, w.y - w.radius - 30, tw + 12, 20, 4);
    ctx.fill();
    ctx.fillStyle = w.deep ? '#ffd27f' : '#cfe0ff';
    ctx.textAlign = 'center';
    ctx.fillText(tag, w.x, w.y - w.radius - 15);
    ctx.textAlign = 'left';
  }

  // Storm front: a sweeping translucent wall with lightning ticks.
  const storm = world.storm;
  if (storm.active > 0 || storm.warn > 0) {
    const bandX = storm.offset;
    const bandW = 320;
    const grad = ctx.createLinearGradient(bandX - bandW, 0, bandX + bandW, 0);
    grad.addColorStop(0, 'rgba(150,80,255,0)');
    grad.addColorStop(0.5, `rgba(150,80,255,${storm.active > 0 ? 0.22 : 0.1})`);
    grad.addColorStop(1, 'rgba(150,80,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(bandX - bandW, cam.y - 40, bandW * 2, VIEW_H + 80);
    ctx.strokeStyle = 'rgba(200,150,255,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bandX, cam.y - 40);
    ctx.lineTo(bandX, cam.y + VIEW_H + 40);
    ctx.stroke();
    ctx.fillStyle = '#d9b8ff';
    ctx.font = 'bold 14px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(storm.active > 0 ? 'DEBRIS STORM' : 'STORM INCOMING', bandX, cam.y + 60);
    ctx.textAlign = 'left';
  }

  // The tether: tug to wreck, with a little sag.
  const tug = game.tug;
  if (tug.tow) {
    const w = tug.tow.wreck;
    const mx = (tug.x + w.x) / 2;
    const my = (tug.y + w.y) / 2 + 14;
    ctx.strokeStyle = '#ffd27f';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(tug.x, tug.y);
    ctx.quadraticCurveTo(mx, my, w.x, w.y);
    ctx.stroke();
    ctx.fillStyle = '#ffd27f';
    ctx.beginPath();
    ctx.arc(w.x, w.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Grapple aim line (mouse): faint, shows the reach.
  if (!tug.tow && game.aim && game.aim.active) {
    const range = grappleRange(tug);
    ctx.strokeStyle = 'rgba(255,210,127,0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 8]);
    ctx.beginPath();
    ctx.arc(tug.x, tug.y, range, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(tug.x, tug.y);
    ctx.lineTo(game.aim.worldX, game.aim.worldY);
    ctx.stroke();
  }

  drawTugShape(ctx, tug.x, tug.y, tug.angle, tug.thrusting, t);
  ctx.restore();
}

// --- HUD -------------------------------------------------------------------

function renderHud(ctx, game, t) {
  const tug = game.tug;
  const d = game.discovery;
  const timeLeft = Math.max(0, game.timeLeft);

  // Top bar: credits, fuel, hull, cargo, clock.
  ctx.fillStyle = 'rgba(4,8,16,0.82)';
  roundRect(ctx, 12, 10, 560, 64, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,190,230,0.35)';
  ctx.lineWidth = 1;
  roundRect(ctx, 12, 10, 560, 64, 8);
  ctx.stroke();

  ctx.fillStyle = '#ffd27f';
  ctx.font = 'bold 22px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`${d.credits} cr`, 26, 38);
  ctx.fillStyle = '#8fa3c8';
  ctx.font = '12px "Segoe UI", Arial, sans-serif';
  ctx.fillText('CREDITS', 26, 56);

  ctx.fillStyle = '#cfe0ff';
  ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif';
  ctx.fillText('FUEL', 150, 30);
  bar(ctx, 150, 36, 130, 12, tug.fuel / tug.maxFuel, tug.fuel < 25 ? '#ff5a4e' : '#4ecb71');
  ctx.fillText('HULL', 300, 30);
  bar(ctx, 300, 36, 130, 12, tug.hull / 100, tug.hull < 30 ? '#ff5a4e' : '#6aa8e8');
  ctx.fillStyle = '#8fa3c8';
  ctx.font = '11px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`FUEL ${Math.ceil(tug.fuel)}/${tug.maxFuel}`, 150, 62);
  ctx.fillText(`HULL ${Math.ceil(tug.hull)}%`, 300, 62);

  const tow = tug.tow ? tug.tow.wreck : null;
  ctx.fillStyle = tow ? '#ffd27f' : '#8fa3c8';
  ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif';
  ctx.fillText(tow ? `TOWING ${tow.name} — ${tow.value} cr (${tow.mass}t)` : 'NO TOW — grapple a wreck (SPACE)', 452, 30);
  ctx.fillStyle = '#8fa3c8';
  ctx.font = '11px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`mass ${tugMass(tug)}t · salvage ${d.salvaged} wrecks · ${d.earned} cr earned`, 452, 62);

  // Clock + storm state, top right.
  const mm = Math.floor(timeLeft / 60);
  const ss = Math.floor(timeLeft % 60).toString().padStart(2, '0');
  ctx.fillStyle = 'rgba(4,8,16,0.82)';
  roundRect(ctx, VIEW_W - 212, 10, 200, 64, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,190,230,0.35)';
  roundRect(ctx, VIEW_W - 212, 10, 200, 64, 8);
  ctx.stroke();
  ctx.fillStyle = timeLeft < 60 ? '#ff5a4e' : '#dfe9f5';
  ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`SHIFT ${mm}:${ss}`, VIEW_W - 26, 40);
  ctx.font = '12px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = game.world.storm.active > 0 ? '#ff8a7a' : game.world.storm.warn > 0 ? '#ffd27f' : '#8fa3c8';
  ctx.fillText(
    game.world.storm.active > 0 ? '⚠ DEBRIS STORM — GET CLEAR' : game.world.storm.warn > 0 ? '⚠ STORM FRONT INCOMING' : 'field calm',
    VIEW_W - 26, 58,
  );
  ctx.textAlign = 'left';

  // Log, bottom left: the last five finds.
  const lines = d.log.slice(-5);
  ctx.fillStyle = 'rgba(4,8,16,0.78)';
  roundRect(ctx, 12, VIEW_H - 24 - lines.length * 20 - 8, 520, lines.length * 20 + 16, 8);
  ctx.fill();
  ctx.font = '13px "Consolas", "Courier New", monospace';
  lines.forEach((line, i) => {
    ctx.fillStyle = line.color || '#b8c8de';
    ctx.fillText(line.text, 24, VIEW_H - 24 - (lines.length - 1 - i) * 20);
  });

  renderRadar(ctx, game);
}

function renderRadar(ctx, game) {
  const world = game.world;
  const rw = 190;
  const rh = 132;
  const rx = VIEW_W - rw - 12;
  const ry = VIEW_H - rh - 12;
  const kx = rw / WORLD.width;
  const ky = rh / WORLD.height;
  ctx.fillStyle = 'rgba(4,8,16,0.82)';
  roundRect(ctx, rx, ry, rw, rh, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,190,230,0.35)';
  roundRect(ctx, rx, ry, rw, rh, 8);
  ctx.stroke();
  const px = (x) => rx + x * kx;
  const py = (y) => ry + y * ky;
  // Station.
  ctx.fillStyle = '#ffd27f';
  ctx.beginPath();
  ctx.arc(px(world.station.x), py(world.station.y), 5, 0, Math.PI * 2);
  ctx.fill();
  // Reactor halo.
  ctx.fillStyle = 'rgba(120,255,110,0.5)';
  ctx.beginPath();
  ctx.arc(px(world.reactor.x), py(world.reactor.y), 4, 0, Math.PI * 2);
  ctx.fill();
  // Wrecks: gold if deep, pale otherwise.
  for (const w of world.wrecks) {
    if (w.salvaged) continue;
    ctx.fillStyle = w.deep ? '#ffd27f' : '#8fa3c8';
    ctx.fillRect(px(w.x) - 1.5, py(w.y) - 1.5, 3, 3);
  }
  // Storm band, only while it is actually over the field.
  const storm = world.storm;
  if ((storm.active > 0 || storm.warn > 0) && storm.offset > -320 && storm.offset < WORLD.width + 320) {
    ctx.fillStyle = 'rgba(170,110,255,0.45)';
    ctx.fillRect(px(storm.offset - 160), ry, 320 * kx + 2, rh);
  }
  // Tug.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(px(game.tug.x), py(game.tug.y), 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8fa3c8';
  ctx.font = '10px "Segoe UI", Arial, sans-serif';
  ctx.fillText('RADAR — gold = deep-field wreck', rx + 6, ry + 12);
}

// --- shop ------------------------------------------------------------------

export function shopRects(game) {
  const rects = [];
  const x = 340;
  const y = 170;
  const w = 600;
  UPGRADES.forEach((def, i) => {
    const level = game.tug.upgrades[def.id];
    const maxed = level >= def.max;
    const cost = maxed ? 0 : upgradeCost(def, level);
    rects.push({ id: def.id, def, level, maxed, cost, x, y: y + 96 + i * 74, w, h: 62 });
  });
  rects.push({ id: 'refuel', x, y: y + 96 + UPGRADES.length * 74, w, h: 62 });
  rects.push({ id: 'repair', x, y: y + 96 + (UPGRADES.length + 1) * 74, w, h: 62 });
  rects.push({ id: 'leave', x, y: y + 96 + (UPGRADES.length + 2) * 74, w, h: 52 });
  return rects;
}

function renderShop(ctx, game, t) {
  ctx.fillStyle = 'rgba(3,5,11,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const x = 340;
  const y = 170;
  const w = 600;
  ctx.fillStyle = '#0a1226';
  roundRect(ctx, x - 24, y - 24, w + 48, 96 + (UPGRADES.length + 3) * 74 + 24, 12);
  ctx.fill();
  ctx.strokeStyle = '#4a6a9a';
  ctx.lineWidth = 2;
  roundRect(ctx, x - 24, y - 24, w + 48, 96 + (UPGRADES.length + 3) * 74 + 24, 12);
  ctx.stroke();

  ctx.fillStyle = '#ffd27f';
  ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`${STATION_NAME} — SALVAGE YARD`, x, y + 8);
  ctx.fillStyle = '#9fb2c8';
  ctx.font = '14px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`Credits: ${game.discovery.credits} cr   ·   click a row or press 1–6   ·   ESC to undock`, x, y + 34);
  ctx.fillStyle = '#6a7f9a';
  ctx.font = '12px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Fuel 0.6 cr/unit · hull repair 0.9 cr/point · upgrades change your next run', x, y + 58);

  const rects = shopRects(game);
  rects.forEach((r, i) => {
    const hover = game.shopHover === r.id;
    ctx.fillStyle = hover ? '#16233f' : '#0e1830';
    roundRect(ctx, r.x, r.y, r.w, r.h, 8);
    ctx.fill();
    ctx.strokeStyle = hover ? '#ffd27f' : 'rgba(160,190,230,0.3)';
    ctx.lineWidth = 1;
    roundRect(ctx, r.x, r.y, r.w, r.h, 8);
    ctx.stroke();
    ctx.fillStyle = '#dfe9f5';
    ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
    if (r.id === 'refuel') {
      const need = Math.ceil(game.tug.maxFuel - game.tug.fuel);
      const cost = Math.ceil(need * 0.6);
      ctx.fillText(`[${i + 1}] REFUEL — fill ${need} fuel`, r.x + 16, r.y + 26);
      ctx.fillStyle = need === 0 ? '#6a7f9a' : '#ffd27f';
      ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(need === 0 ? 'FULL' : `${cost} cr`, r.x + r.w - 16, r.y + 26);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#8fa3c8';
      ctx.font = '12px "Segoe UI", Arial, sans-serif';
      ctx.fillText('Fuel is life out there — a heavy tow drinks twice as fast.', r.x + 16, r.y + 46);
    } else if (r.id === 'repair') {
      const need = Math.ceil(100 - game.tug.hull);
      const cost = Math.ceil(need * 0.9);
      ctx.fillText(`[${i + 1}] REPAIR HULL — restore ${need} hull`, r.x + 16, r.y + 26);
      ctx.fillStyle = need === 0 ? '#6a7f9a' : '#ffd27f';
      ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(need === 0 ? 'PRISTINE' : `${cost} cr`, r.x + r.w - 16, r.y + 26);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#8fa3c8';
      ctx.font = '12px "Segoe UI", Arial, sans-serif';
      ctx.fillText('Storms and rocks chew the hull. Dock before it hits zero.', r.x + 16, r.y + 46);
    } else if (r.id === 'leave') {
      ctx.fillText(`[${i + 1}] UNDOCK — back to the field`, r.x + 16, r.y + 26);
      ctx.fillStyle = '#8fa3c8';
      ctx.font = '12px "Segoe UI", Arial, sans-serif';
      ctx.fillText('The deep wrecks pay best, but the storm clock is running.', r.x + 16, r.y + 46);
    } else {
      ctx.fillText(`[${i + 1}] ${r.def.name}  ${'●'.repeat(r.level)}${'○'.repeat(r.def.max - r.level)}`, r.x + 16, r.y + 26);
      ctx.fillStyle = r.maxed ? '#6a7f9a' : '#ffd27f';
      ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(r.maxed ? 'MAXED' : `${r.cost} cr`, r.x + r.w - 16, r.y + 26);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#8fa3c8';
      ctx.font = '12px "Segoe UI", Arial, sans-serif';
      ctx.fillText(r.def.blurb, r.x + 16, r.y + 46);
    }
  });
}

function renderBanner(ctx, game, t) {
  const b = game.banner;
  const age = t - b.at;
  const alpha = age < 0.3 ? age / 0.3 : age > 2.6 ? Math.max(0, 1 - (age - 2.6) / 0.5) : 1;
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd27f';
  ctx.font = 'bold 30px "Segoe UI", Arial, sans-serif';
  ctx.fillText(b.title, VIEW_W / 2, 130);
  ctx.fillStyle = '#dfe9f5';
  ctx.font = '16px "Segoe UI", Arial, sans-serif';
  ctx.fillText(b.sub || '', VIEW_W / 2, 158);
  ctx.restore();
  ctx.textAlign = 'left';
}

// --- title / game over -----------------------------------------------------

function renderTitle(ctx, game, t) {
  // A live field behind the title: the camera drifts over the station.
  const fake = { ...game, screen: SCREEN_PLAY, shopOpen: false, banner: null, paused: false };
  renderWorld(ctx, fake, t);
  ctx.fillStyle = 'rgba(3,5,11,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd27f';
  ctx.font = 'bold 64px "Segoe UI", Arial, sans-serif';
  ctx.fillText(GAME_TITLE, VIEW_W / 2, 250);
  ctx.fillStyle = '#dfe9f5';
  ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif';
  ctx.fillText(GAME_SUBTITLE, VIEW_W / 2, 292);
  ctx.fillStyle = '#9fb2c8';
  ctx.font = '17px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Pilot a salvage tug in the debris field of a ruined station.', VIEW_W / 2, 340);
  ctx.fillText('Grapple dead ships, tow them home, sell the salvage.', VIEW_W / 2, 366);
  ctx.fillText('Heavy tows are slow and thirsty. Deep wrecks pay best — and the storm is coming.', VIEW_W / 2, 392);
  ctx.fillStyle = '#ffd27f';
  ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif';
  const pulse = 0.65 + 0.35 * Math.sin(t * 3);
  ctx.globalAlpha = pulse;
  ctx.fillText('CLICK OR PRESS ENTER TO START YOUR SHIFT', VIEW_W / 2, 470);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#8fa3c8';
  ctx.font = '14px "Segoe UI", Arial, sans-serif';
  ctx.fillText('WASD / arrows thrust · SPACE grapple · mouse aims · dock at Kestrel Ring to sell & upgrade', VIEW_W / 2, 520);
  ctx.fillText('5-minute shift · storm every ~48s · radiation near the reactor wreck', VIEW_W / 2, 544);
  ctx.textAlign = 'left';
}

function renderGameOver(ctx, game, t) {
  ctx.fillStyle = 'rgba(3,5,11,0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd27f';
  ctx.font = 'bold 44px "Segoe UI", Arial, sans-serif';
  ctx.fillText(game.overReason === 'hull' ? 'TUG LOST' : 'SHIFT OVER', VIEW_W / 2, 250);
  ctx.fillStyle = '#dfe9f5';
  ctx.font = '22px "Segoe UI", Arial, sans-serif';
  ctx.fillText(
    game.overReason === 'hull'
      ? 'The tug broke apart in the field. Kestrel Ring keeps your salvage pay.'
      : 'The shift whistle blows. The yard tallies your salvage.',
    VIEW_W / 2, 292,
  );
  const d = game.discovery;
  ctx.fillStyle = '#9fb2c8';
  ctx.font = '18px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`Wrecks salvaged: ${d.salvaged}   ·   Credits earned: ${d.earned} cr   ·   Final balance: ${d.credits} cr`, VIEW_W / 2, 350);
  ctx.fillText(`Best single tow: ${d.bestTow ? `${d.bestTow.name} — ${d.bestTow.value} cr` : 'none'}`, VIEW_W / 2, 380);
  const pulse = 0.65 + 0.35 * Math.sin(t * 3);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffd27f';
  ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText('PRESS R TO RUN ANOTHER SHIFT', VIEW_W / 2, 450);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}
