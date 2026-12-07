// World generation for the Kestrel Ring debris field.
// One clear job: build the station, the drifting wrecks, the rocks, the reactor
// wreck and the storm schedule from a seed — and nothing else.

import { WORLD, WRECK_CLASSES, WRECK_NAMES, WRECK_PREFIXES, DEEP_BONUS_PER_PX } from './config.js';
import { mulberry32, range, pick, dist } from './random.js';

let wreckSerial = 100;
const usedWreckNames = new Set();

export function makeWreck(rng, far) {
  const cls = pick(rng, WRECK_CLASSES);
  // Nicknames are unique per field: two wrecks never share a name in one shift.
  let nick = '';
  for (let tries = 0; tries < 12; tries++) {
    const candidate = pick(rng, WRECK_NAMES);
    if (!usedWreckNames.has(candidate)) {
      nick = candidate;
      break;
    }
  }
  if (!nick) nick = pick(rng, WRECK_NAMES);
  usedWreckNames.add(nick);
  const name = `${pick(rng, WRECK_PREFIXES)}-${100 + Math.floor(rng() * 800)} '${nick}'`;
  const angle = rng() * Math.PI * 2;
  const d = far
    ? range(rng, 2400, 3050)
    : range(rng, cls.minDist, cls.maxDist);
  const x = WORLD.stationX + Math.cos(angle) * d;
  const y = WORLD.stationY + Math.sin(angle) * d;
  const value = Math.round(cls.value + Math.max(0, d - 2400) * DEEP_BONUS_PER_PX);
  return {
    id: wreckSerial++,
    name,
    kind: cls.kind,
    mass: cls.mass,
    value,
    color: cls.color,
    x: Math.max(120, Math.min(WORLD.width - 120, x)),
    y: Math.max(120, Math.min(WORLD.height - 120, y)),
    vx: range(rng, -6, 6),
    vy: range(rng, -6, 6),
    angle: rng() * Math.PI * 2,
    spin: range(rng, -0.12, 0.12),
    radius: 22 + cls.mass * 0.55,
    deep: d > 2400,
    salvaged: false,
    flash: 0, // hit-highlight timer
  };
}

export function buildWorld(seed) {
  const rng = mulberry32(seed);
  wreckSerial = 100;
  usedWreckNames.clear();

  // Starfield: three parallax layers, fixed in world space.
  const stars = [];
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < 260; i++) {
      stars.push({
        x: rng() * WORLD.width,
        y: rng() * WORLD.height,
        layer,
        size: layer === 0 ? 1 : layer === 1 ? 1.6 : 2.4,
        tw: rng() * Math.PI * 2,
      });
    }
  }

  // Nebula blobs: soft colour washes so the field reads as a place, not void.
  const nebulae = [];
  const nebColors = ['#1c2f5e', '#3a1c4e', '#123f3a', '#4e2a1c'];
  for (let i = 0; i < 9; i++) {
    nebulae.push({
      x: rng() * WORLD.width,
      y: rng() * WORLD.height,
      r: range(rng, 500, 1100),
      color: nebColors[i % nebColors.length],
    });
  }

  // The station: a broken ring with a dock arm, at the field's heart.
  const station = {
    x: WORLD.stationX,
    y: WORLD.stationY,
    radius: WORLD.stationRadius,
    angle: 0,
  };

  // The reactor wreck: a hot, glowing hulk off the ring's port side.
  // Its radiation halo drains hull unless the tug has shielding.
  const reactor = {
    x: WORLD.stationX - 620,
    y: WORLD.stationY + 430,
    radius: 150,
    halo: 330,
    angle: 0.6,
  };

  // Derelicts: a mix of near, mid and deep-field wrecks.
  const wrecks = [];
  for (let i = 0; i < 16; i++) wrecks.push(makeWreck(rng, i >= 11));

  // Tumbling rocks: small hazards that drift and bump the tug.
  const rocks = [];
  for (let i = 0; i < 90; i++) {
    const angle = rng() * Math.PI * 2;
    const d = range(rng, 420, 3100);
    rocks.push({
      x: WORLD.stationX + Math.cos(angle) * d,
      y: WORLD.stationY + Math.sin(angle) * d,
      vx: range(rng, -9, 9),
      vy: range(rng, -9, 9),
      r: range(rng, 4, 15),
      angle: rng() * Math.PI * 2,
      spin: range(rng, -0.4, 0.4),
      shade: range(rng, 0.25, 0.55),
    });
  }

  return {
    seed,
    stars,
    nebulae,
    station,
    reactor,
    wrecks,
    rocks,
    // Storm state: a front sweeps the field on a timer; warn first, then hit.
    storm: {
      nextIn: WORLD.stormEverySeconds,
      warn: 0,
      active: 0,
      dirX: 1,
      dirY: 0,
      offset: -3200,
      speed: 260,
    },
    elapsed: 0,
  };
}

// Spawn a replacement wreck somewhere fresh after one is sold.
export function respawnWreck(world, rng) {
  const w = makeWreck(rng, rng() < 0.35);
  world.wrecks.push(w);
  return w;
}

export function wreckDistanceToStation(w) {
  return dist(w.x, w.y, WORLD.stationX, WORLD.stationY);
}
