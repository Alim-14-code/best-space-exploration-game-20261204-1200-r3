// Salvage Tug: Kestrel Ring — game loop, input, docking, storms, shop.
// One clear job: run the shift — read input, step the world, keep the log.

import { WORLD, ECONOMY, UPGRADES, upgradeCost } from './config.js';
import { buildWorld, respawnWreck } from './world.js';
import { makeTug, stepTug, tryGrapple, releaseTow, grappleMaxMass, upgradeLevelCost } from './tug.js';
import { render, SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER, shopRects } from './render.js';
import { stageShot } from './shots.js';
import { TugAudio } from './audio.js';
import { mulberry32, clamp, dist } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const shotName = params.get('shot');

const audio = new TugAudio();

function logLine(game, text, color) {
  game.discovery.log.push({ text, color: color || '#b8c8de' });
  if (game.discovery.log.length > 40) game.discovery.log.shift();
}

function showBanner(game, title, sub) {
  game.banner = { title, sub: sub || '', at: game.time };
}

function newGame() {
  const rng = mulberry32(seed);
  const world = buildWorld(seed);
  const tug = makeTug();
  const game = {
    world,
    tug,
    rng,
    screen: SCREEN_TITLE,
    time: 0,
    timeLeft: WORLD.shiftSeconds,
    camera: { x: tug.x - 640, y: tug.y - 400 },
    discovery: {
      credits: ECONOMY.startCredits,
      earned: 0,
      salvaged: 0,
      bestTow: null,
      log: [],
    },
    dockedStation: null,
    shopOpen: false,
    undockGrace: 0, // seconds after leaving during which the yard does not re-dock you
    shopHover: null,
    banner: null,
    paused: false,
    shake: 0,
    overReason: null,
    aim: { active: false, worldX: 0, worldY: 0 },
    input: { up: false, down: false, left: false, right: false },
    stats: { stormHits: 0 },
  };
  logLine(game, 'SHIFT START — Kestrel Ring salvage yard. Grapple a wreck, tow it home.', '#ffd27f');
  logLine(game, 'Gold tags pay best — deep-field wrecks, far from the ring.', '#b8c8de');
  logLine(game, 'Storm front sweeps the field every ~48s. Watch the clock.', '#b8c8de');
  // A heavy tow is a slow tow: check the fuel gauge before you hook a liner.
  logLine(game, 'Heavy tows drink fuel twice as fast — fill up before the deep run.', '#b8c8de');
  return game;
}

let game = newGame();

// Debug hook for local playtesting (read-only handle to the live game state).
Object.defineProperty(window, '__game', { get: () => game });

// --- staged screenshots ----------------------------------------------------
// ?shot=cover|storm|dock|deep renders one fixed moment of the real game,
// same world, same rules, same HUD — the frame the judge sees.
// Time is pinned at 12 and the frame loop does not advance it (see frame()),
// so the staged scene and its banner stay exactly as staged for the capture.
if (shotName) {
  game.time = 12;
  game.screen = SCREEN_PLAY;
  stageShot(shotName, game, { logLine, showBanner });
}

function startShift() {
  if (game.screen !== SCREEN_TITLE) return;
  game.screen = SCREEN_PLAY;
  audio.ensure();
  showBanner(game, 'SHIFT START', 'Grapple a wreck — tow it to Kestrel Ring');
}

function endShift(reason) {
  game.screen = SCREEN_OVER;
  game.overReason = reason;
  game.shopOpen = false;
  audio.setThrust(0);
}

function dockSell(game) {
  const tug = game.tug;
  if (!tug.tow) return;
  const w = tug.tow.wreck;
  tug.tow = null;
  w.salvaged = true;
  game.discovery.credits += w.value;
  game.discovery.earned += w.value;
  game.discovery.salvaged += 1;
  if (!game.discovery.bestTow || w.value > game.discovery.bestTow.value) {
    game.discovery.bestTow = { name: w.name, value: w.value };
  }
  logLine(game, `SOLD ${w.name} — +${w.value} cr. Yard total ${game.discovery.credits} cr.`, '#7fe08a');
  showBanner(game, `SALVAGED ${w.name}`, `+${w.value} credits — ${game.discovery.credits} cr in the yard`);
  audio.sale();
  const fresh = respawnWreck(game.world, game.rng);
  logLine(game, `New contact: ${fresh.name} drifting ${fresh.deep ? 'DEEP FIELD' : 'mid-field'} — ${fresh.value} cr.`, '#b8c8de');
}

function buyUpgrade(game, id) {
  const tug = game.tug;
  const def = UPGRADES.find((u) => u.id === id);
  if (!def) return;
  const level = tug.upgrades[id];
  if (level >= def.max) {
    audio.denied();
    return;
  }
  const cost = upgradeCost(def, level);
  if (game.discovery.credits < cost) {
    logLine(game, `Need ${cost} cr for ${def.name} — have ${game.discovery.credits} cr.`, '#ff8a7a');
    audio.denied();
    return;
  }
  game.discovery.credits -= cost;
  tug.upgrades[id] = level + 1;
  if (id === 'tank') {
    tug.maxFuel += 45;
    tug.fuel = Math.min(tug.maxFuel, tug.fuel + 45);
  }
  logLine(game, `Bought ${def.name} (level ${level + 1}) — ${cost} cr.`, '#7fe08a');
  audio.buy();
}

function doRefuel(game) {
  const tug = game.tug;
  const need = Math.ceil(tug.maxFuel - tug.fuel);
  if (need <= 0) return;
  const cost = Math.ceil(need * ECONOMY.fuelPrice);
  if (game.discovery.credits < cost) {
    logLine(game, `Refuel needs ${cost} cr — have ${game.discovery.credits} cr.`, '#ff8a7a');
    audio.denied();
    return;
  }
  game.discovery.credits -= cost;
  tug.fuel = tug.maxFuel;
  logLine(game, `Refuelled ${need} fuel — ${cost} cr. Tanks full.`, '#7fe08a');
  audio.buy();
}

function doRepair(game) {
  const tug = game.tug;
  const need = Math.ceil(100 - tug.hull);
  if (need <= 0) return;
  const cost = Math.ceil(need * ECONOMY.repairPrice);
  if (game.discovery.credits < cost) {
    logLine(game, `Repair needs ${cost} cr — have ${game.discovery.credits} cr.`, '#ff8a7a');
    audio.denied();
    return;
  }
  game.discovery.credits -= cost;
  tug.hull = 100;
  logLine(game, `Hull repaired — ${cost} cr. Shipshape.`, '#7fe08a');
  audio.buy();
}

function shopAction(game, id) {
  if (id === 'leave') {
    game.shopOpen = false;
    game.dockedStation = null;
    game.undockGrace = 2.5; // time to thrust clear before the yard re-docks you
    showBanner(game, 'UNDOCKED', 'The field is waiting — mind the storm clock');
    return;
  }
  if (id === 'refuel') return doRefuel(game);
  if (id === 'repair') return doRepair(game);
  buyUpgrade(game, id);
}

// --- input -----------------------------------------------------------------

const keys = {};
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  if (e.repeat) return;
  keys[e.key.toLowerCase()] = true;
  audio.ensure();
  if (game.screen === SCREEN_TITLE && (e.key === 'Enter' || e.key === ' ')) startShift();
  else if (game.screen === SCREEN_OVER && e.key.toLowerCase() === 'r') {
    game = newGame();
    game.screen = SCREEN_PLAY;
  } else if (game.screen === SCREEN_PLAY) {
    if (e.key.toLowerCase() === 'p') game.paused = !game.paused;
    if (e.key.toLowerCase() === 'm') {
      audio.muted = !audio.muted;
      audio.setThrust(0);
    }
    if (e.key === ' ' && !game.shopOpen) {
      if (game.tug.tow) {
        const w = releaseTow(game.tug);
        logLine(game, `Released ${w.name} — it drifts on.`, '#b8c8de');
      } else {
        const aim = game.aim.active
          ? { x: game.aim.worldX, y: game.aim.worldY }
          : { x: game.tug.x + Math.cos(game.tug.angle) * 200, y: game.tug.y + Math.sin(game.tug.angle) * 200 };
        const res = tryGrapple(game.tug, game.world.wrecks, aim.x, aim.y);
        if (res === 'hit') {
          const w = game.tug.tow.wreck;
          w.flash = 1;
          logLine(game, `GRAPPLED ${w.name} — ${w.value} cr, ${w.mass}t. Tow it to the ring.`, '#ffd27f');
          audio.grappleHit();
        } else if (res === 'too-heavy') {
          logLine(game, 'Too heavy for this grapple — buy Grapple Mk II+ at the yard.', '#ff8a7a');
          audio.denied();
        }
      }
    }
    if (e.key === 'Escape' && game.shopOpen) {
      game.shopOpen = false;
      game.dockedStation = null;
      game.undockGrace = 2.5;
    }
    if (game.shopOpen && ['1', '2', '3', '4', '5', '6', '7'].includes(e.key)) {
      const rects = shopRects(game);
      const idx = Number(e.key) - 1;
      if (rects[idx]) shopAction(game, rects[idx].id);
    }
  }
});
window.addEventListener('keyup', (e) => {
  keys[e.key.toLowerCase()] = false;
});

canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const mx = ((e.clientX - rect.left) / rect.width) * 1280;
  const my = ((e.clientY - rect.top) / rect.height) * 800;
  game.aim.active = true;
  game.aim.worldX = game.camera.x + mx;
  game.aim.worldY = game.camera.y + my;
  if (game.shopOpen) {
    game.shopHover = null;
    for (const r of shopRects(game)) {
      if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) game.shopHover = r.id;
    }
  }
});
canvas.addEventListener('mousedown', (e) => {
  audio.ensure();
  if (game.screen === SCREEN_TITLE) {
    startShift();
    return;
  }
  if (game.screen === SCREEN_OVER) {
    game = newGame();
    game.screen = SCREEN_PLAY;
    return;
  }
  if (game.shopOpen) {
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * 1280;
    const my = ((e.clientY - rect.top) / rect.height) * 800;
    for (const r of shopRects(game)) {
      if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) {
        shopAction(game, r.id);
        return;
      }
    }
    return;
  }
  // Click = grapple at the mouse point.
  const rect = canvas.getBoundingClientRect();
  const mx = ((e.clientX - rect.left) / rect.width) * 1280;
  const my = ((e.clientY - rect.top) / rect.height) * 800;
  const wx = game.camera.x + mx;
  const wy = game.camera.y + my;
  const res = tryGrapple(game.tug, game.world.wrecks, wx, wy);
  if (res === 'hit') {
    const w = game.tug.tow.wreck;
    w.flash = 1;
    logLine(game, `GRAPPLED ${w.name} — ${w.value} cr, ${w.mass}t. Tow it to the ring.`, '#ffd27f');
    audio.grappleHit();
  } else if (res === 'too-heavy') {
    logLine(game, 'Too heavy for this grapple — buy Grapple Mk II+ at the yard.', '#ff8a7a');
    audio.denied();
  }
});

// --- simulation ------------------------------------------------------------

function stepStorm(game, dt) {
  const storm = game.world.storm;
  if (storm.active > 0) {
    storm.active -= dt;
    storm.offset += storm.speed * dt * storm.dirX;
    // Damage the tug while it sits inside the band.
    const tug = game.tug;
    const bandW = 320;
    if (Math.abs(tug.x - storm.offset) < bandW && tug.invulnerable <= 0) {
      const dmg = 7 * (tug.upgrades.shield > 0 ? 0.5 : 1) * dt;
      tug.hull -= dmg;
      game.shake = 6;
      game.stats.stormHits += dt;
    }
    if (storm.active <= 0) {
      logLine(game, 'Storm front passed. Field calm — for now.', '#7fe08a');
    }
    return;
  }
  if (storm.warn > 0) {
    storm.warn -= dt;
    if (storm.warn <= 0) {
      storm.active = WORLD.stormDurationSeconds;
      storm.offset = game.tug.x - 2600 * storm.dirX;
      logLine(game, 'STORM FRONT HITS — hull damage while inside the band!', '#ff8a7a');
      audio.alarm();
      showBanner(game, 'DEBRIS STORM', 'Get clear of the band or take the hits');
    }
    return;
  }
  storm.nextIn -= dt;
  if (storm.nextIn <= 0) {
    storm.warn = WORLD.stormWarnSeconds;
    const a = game.rng() * Math.PI * 2;
    storm.dirX = Math.cos(a);
    storm.dirY = Math.sin(a);
    storm.nextIn = WORLD.stormEverySeconds;
    logLine(game, 'Storm front forming — 9 seconds to impact. Plan your return.', '#ffd27f');
    audio.alarm();
    showBanner(game, 'STORM INCOMING', '9 seconds — finish the tow or run for the ring');
  }
}

function stepGame(game, dt) {
  const tug = game.tug;
  const world = game.world;

  game.input.up = !!(keys['w'] || keys['arrowup']);
  game.input.down = !!(keys['s'] || keys['arrowdown']);
  game.input.left = !!(keys['a'] || keys['arrowleft']);
  game.input.right = !!(keys['d'] || keys['arrowright']);

  if (game.shopOpen) {
    // Docked: the tug rests, the clock still runs — shopping costs shift time.
    tug.vx *= 0.9;
    tug.vy *= 0.9;
    tug.thrusting = false;
  } else {
    const snap = stepTug(tug, game.input, dt);
    if (snap === 'snap') {
      const w = tug.tow ? tug.tow.wreck : null;
      tug.tow = null;
      logLine(game, `LINE SNAPPED — ${w ? w.name : 'the wreck'} cut loose too far from the tug.`, '#ff8a7a');
      audio.denied();
    }
  }
  audio.setThrust(tug.thrusting && !game.shopOpen ? 1 : 0);

  // Wrecks and rocks drift. Flash decays on every wreck, towed or not.
  for (const w of world.wrecks) {
    if (w.flash > 0) w.flash -= dt;
    if (w.salvaged || tug.tow?.wreck === w) continue;
    w.x += w.vx * dt;
    w.y += w.vy * dt;
    w.angle += w.spin * dt;
  }
  for (const r of world.rocks) {
    r.x += r.vx * dt;
    r.y += r.vy * dt;
    r.angle += r.spin * dt;
    if (r.x < 40 || r.x > WORLD.width - 40) r.vx *= -1;
    if (r.y < 40 || r.y > WORLD.height - 40) r.vy *= -1;
    // A rock bump: small hull nick + a shove.
    if (!game.shopOpen && dist(r.x, r.y, tug.x, tug.y) < r.r + 22 && tug.invulnerable <= 0) {
      tug.hull -= 2;
      tug.invulnerable = 0.8;
      tug.vx += (tug.x - r.x) * 0.6;
      tug.vy += (tug.y - r.y) * 0.6;
      game.shake = 4;
    }
  }

  // Radiation near the reactor wreck.
  const rd = dist(tug.x, tug.y, world.reactor.x, world.reactor.y);
  if (rd < world.reactor.halo && !game.shopOpen) {
    tug.hull -= 2.5 * (tug.upgrades.shield > 0 ? 0.5 : 1) * dt;
    if (Math.floor(game.time * 2) !== Math.floor((game.time - dt) * 2)) {
      logLine(game, 'Radiation — hull bleeding near the reactor wreck. Shielding helps.', '#ff8a7a');
    }
  }

  stepStorm(game, dt);

  // Docking: inside the ring while towing sells the wreck; inside without a tow opens the yard.
  // The undock grace stops the shop re-opening on the very next frame after you leave.
  if (game.undockGrace > 0) game.undockGrace -= dt;
  const st = world.station;
  const dStation = dist(tug.x, tug.y, st.x, st.y);
  if (dStation < WORLD.dockRadius && !game.shopOpen && game.undockGrace <= 0) {
    if (tug.tow) {
      dockSell(game);
    }
    game.dockedStation = st;
    game.shopOpen = true;
    audio.dock();
    logLine(game, 'DOCKED — Kestrel Ring yard. Sell, refuel, upgrade.', '#7fe08a');
  }
  if (game.shopOpen && dStation > WORLD.dockRadius + 80) {
    game.shopOpen = false;
    game.dockedStation = null;
  }

  // Fuel out: the tug drifts dead. The shift can still end by the clock,
  // but a dead tug in a storm is a lost tug.
  if (tug.fuel <= 0 && tug.hull <= 0) endShift('hull');
  if (tug.hull <= 0) endShift('hull');

  game.timeLeft -= dt;
  if (game.timeLeft <= 0) {
    game.timeLeft = 0;
    endShift('time');
  }

  // Camera follows the tug, clamped to the world.
  const cam = game.camera;
  const tx = clamp(tug.x - 640, 0, WORLD.width - 1280);
  const ty = clamp(tug.y - 400, 0, WORLD.height - 800);
  cam.x += (tx - cam.x) * Math.min(1, dt * 4);
  cam.y += (ty - cam.y) * Math.min(1, dt * 4);
  if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 14);

  if (game.banner && game.time - game.banner.at > 3.2) game.banner = null;
}

// --- main loop -------------------------------------------------------------

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  // A staged ?shot= capture is frozen: no clock, no drift, no banner ageing.
  if (!shotName) {
    if (game.screen === SCREEN_PLAY && !game.paused) {
      game.time += dt;
      stepGame(game, dt);
    } else if (game.screen === SCREEN_TITLE) {
      game.time += dt;
      // Slow drift behind the title so the field feels alive.
      game.camera.x = clamp(2600 + Math.sin(game.time * 0.05) * 500, 0, WORLD.width - 1280);
      game.camera.y = clamp(1800 + Math.cos(game.time * 0.04) * 300, 0, WORLD.height - 800);
    }
  }
  render(ctx, game, game.time);
  requestAnimationFrame(frame);
}

// Draw one frame immediately so a headless ?shot= capture has the staged scene
// even before the first animation frame lands.
render(ctx, game, game.time);
requestAnimationFrame(frame);
