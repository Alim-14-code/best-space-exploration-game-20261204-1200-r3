// The salvage tug itself: thrust, drift, fuel, hull and the grapple tether.
// One clear job: move the tug and whatever it is towing, and pay the fuel.

import { TUG, WORLD, UPGRADES, upgradeCost } from './config.js';
import { clamp, dist, angleDiff } from './random.js';

export function makeTug() {
  return {
    // Start clear of the dock ring (580px out) so the first seconds of the
    // shift are flying, not an accidental shop pop-up.
    x: WORLD.stationX + 520,
    y: WORLD.stationY + 260,
    vx: 0,
    vy: 0,
    angle: -Math.PI * 0.75,
    fuel: TUG.maxFuel,
    maxFuel: TUG.maxFuel,
    hull: TUG.maxHull,
    thrusting: false,
    turning: 0,
    // Grapple state: null, or { wreck, slack } while a wreck is on the line.
    tow: null,
    grappleCooldown: 0,
    upgrades: { grapple: 0, shield: 0, tank: 0, engine: 0 },
    invulnerable: 0,
  };
}

export function tugMass(tug) {
  return TUG.baseMass + (tug.tow ? tug.tow.wreck.mass : 0);
}

export function grappleRange(tug) {
  return TUG.grappleRange + tug.upgrades.grapple * 90;
}

export function grappleMaxMass(tug) {
  return TUG.grappleMaxMass + tug.upgrades.grapple * 35;
}

export function engineThrust(tug) {
  return TUG.thrust * (1 + tug.upgrades.engine * 0.28);
}

export function shieldFactor(tug) {
  return tug.upgrades.shield > 0 ? 0.5 : 1;
}

export function upgradeLevelCost(id, level) {
  const def = UPGRADES.find((u) => u.id === id);
  return upgradeCost(def, level);
}

// Step the tug one frame: thrust, turn, drag, fuel, and the towed wreck.
export function stepTug(tug, input, dt) {
  const mass = tugMass(tug);
  const massFactor = TUG.baseMass / mass;

  tug.turning = 0;
  if (input.left) tug.turning -= 1;
  if (input.right) tug.turning += 1;
  tug.angle += tug.turning * TUG.turnRate * dt;

  tug.thrusting = false;
  if ((input.up || input.down) && tug.fuel > 0) {
    const dir = input.up ? 1 : -0.55;
    const accel = engineThrust(tug) * massFactor * dir;
    tug.vx += Math.cos(tug.angle) * accel * dt;
    tug.vy += Math.sin(tug.angle) * accel * dt;
    tug.thrusting = dir > 0;
    const burn = TUG.fuelBurnThrust * (dir > 0 ? 1 : 0.5) * (mass / TUG.baseMass) * dt;
    tug.fuel = Math.max(0, tug.fuel - burn);
  }
  tug.fuel = Math.max(0, tug.fuel - TUG.fuelBurnIdle * dt);

  const damp = Math.exp(-TUG.drag * dt);
  tug.vx *= damp;
  tug.vy *= damp;
  tug.x += tug.vx * dt;
  tug.y += tug.vy * dt;
  tug.x = clamp(tug.x, 60, WORLD.width - 60);
  tug.y = clamp(tug.y, 60, WORLD.height - 60);

  if (tug.grappleCooldown > 0) tug.grappleCooldown -= dt;
  if (tug.invulnerable > 0) tug.invulnerable -= dt;

  // The tether: a spring between tug and wreck, with damping, so a heavy tow
  // lags, swings and costs fuel — mass is a real decision, not a number.
  if (tug.tow) {
    const w = tug.tow.wreck;
    const dx = tug.x - w.x;
    const dy = tug.y - w.y;
    const d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
    const rest = 90;
    const stretch = d - rest;
    if (stretch > 0) {
      const pull = TUG.towSpring * stretch / d;
      w.vx += dx * pull * dt * (TUG.baseMass / w.mass);
      w.vy += dy * pull * dt * (TUG.baseMass / w.mass);
      // The wreck drags the tug back a little: heavy tows really are slow.
      tug.vx -= dx * pull * dt * 0.12;
      tug.vy -= dy * pull * dt * 0.12;
    }
    const rvx = w.vx - tug.vx;
    const rvy = w.vy - tug.vy;
    w.vx -= rvx * TUG.towDamp * 0.06 * dt * 10;
    w.vy -= rvy * TUG.towDamp * 0.06 * dt * 10;
    w.x += w.vx * dt;
    w.y += w.vy * dt;
    w.angle += w.spin * dt;
    if (d > grappleRange(tug) + 260) {
      // Line snapped: too far, the wreck is cut loose.
      return 'snap';
    }
  }
  return null;
}

// Try to grapple the nearest wreck near the aim point (mouse) or ahead of the tug.
export function tryGrapple(tug, wrecks, aimX, aimY) {
  if (tug.tow || tug.grappleCooldown > 0) return null;
  let best = null;
  let bestD = Infinity;
  for (const w of wrecks) {
    if (w.salvaged) continue;
    const dAim = dist(aimX, aimY, w.x, w.y);
    const dTug = dist(tug.x, tug.y, w.x, w.y);
    if (dTug > grappleRange(tug) + 40) continue;
    if (dAim < w.radius + 26 && dAim < bestD) {
      best = w;
      bestD = dAim;
    }
  }
  if (!best) {
    // No wreck under the aim: grapple the closest wreck ahead of the tug instead.
    for (const w of wrecks) {
      if (w.salvaged) continue;
      const dTug = dist(tug.x, tug.y, w.x, w.y);
      if (dTug < grappleRange(tug) && dTug < bestD) {
        best = w;
        bestD = dTug;
      }
    }
  }
  if (!best) {
    tug.grappleCooldown = 0.35;
    return 'miss';
  }
  if (best.mass > grappleMaxMass(tug)) return 'too-heavy';
  tug.tow = { wreck: best, slack: 0 };
  tug.grappleCooldown = 0.5;
  return 'hit';
}

export function releaseTow(tug) {
  if (!tug.tow) return null;
  const w = tug.tow.wreck;
  tug.tow = null;
  tug.grappleCooldown = 0.4;
  return w;
}
