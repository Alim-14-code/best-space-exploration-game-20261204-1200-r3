// Demo staging for screenshots. Each ?shot= scene stages a readable moment of
// the real game (same world, same rules, same HUD) — nothing is faked:
// the tug, the tow, the station, the storm and the shop are all live state,
// and every log line names a wreck that is actually in the world.
// Screenshots are taken from these live frames.

import { WORLD } from './config.js';
import { SCREEN_PLAY } from './render.js';

function parkTow(game, wreck, tugX, tugY, angle) {
  const tug = game.tug;
  tug.x = tugX;
  tug.y = tugY;
  tug.vx = 24;
  tug.vy = -6;
  tug.angle = angle;
  tug.thrusting = true;
  tug.tow = { wreck, slack: 0 };
  wreck.flash = 0;
}

function fillLog(game, logLine, lines) {
  for (const [text, color] of lines) logLine(game, text, color);
}

// Banner that stays put for the capture: main.js freezes time on ?shot=,
// so pin the banner half a second into its life (fully opaque).
function bannerStaged(game, showBanner, title, sub) {
  showBanner(game, title, sub);
  if (game.banner) game.banner.at = game.time - 0.6;
}

/** Stage the named demo scene on a fresh game and return the screen to draw. */
export function stageShot(name, game, helpers) {
  const { logLine, showBanner } = helpers;
  const world = game.world;
  const tug = game.tug;
  const st = world.station;
  game.screen = SCREEN_PLAY;

  const near = world.wrecks.filter((w) => !w.deep);
  const deep = world.wrecks.filter((w) => w.deep);
  const hauler = deep.find((w) => w.kind === 'hauler') || deep[0];
  const freighter = near.find((w) => w.kind === 'freighter') || near[0];
  const liner = deep.find((w) => w.kind === 'liner') || deep[deep.length - 1];
  const secondNear = near.find((w) => w !== freighter) || near[0];

  if (name === 'storm') {
    // Mid-tow as the storm band rolls in: warning up, hull chipped, log full.
    tug.fuel = 61;
    tug.hull = 74;
    game.discovery.credits = 386;
    game.discovery.earned = 346;
    game.discovery.salvaged = 2;
    parkTow(game, freighter, st.x + 640, st.y - 260, Math.PI * 0.9);
    freighter.x = tug.x + 210;
    freighter.y = tug.y + 150;
    // Frame the tug: the frozen capture never runs the camera follow.
    game.camera.x = Math.max(0, Math.min(WORLD.width - 1280, tug.x - 640));
    game.camera.y = Math.max(0, Math.min(WORLD.height - 800, tug.y - 400));
    // The band itself, close enough to read in the frame.
    world.storm.warn = 6;
    world.storm.dirX = -1;
    world.storm.offset = tug.x + 520;
    world.storm.nextIn = 48;
    fillLog(game, logLine, [
      [`GRAPPLED ${freighter.name} — ${freighter.value} cr, ${freighter.mass}t. Tow it to the ring.`, '#ffd27f'],
      ['Storm front forming — 9 seconds to impact. Plan your return.', '#ffd27f'],
      ['Heavy tow — thrust is slow, fuel drinks fast. Watch the gauge.', '#b8c8de'],
      ['Gold tags pay best — deep-field wrecks, far from the ring.', '#b8c8de'],
    ]);
    bannerStaged(game, showBanner, 'STORM INCOMING', '9 seconds — finish the tow or run for the ring');
    return SCREEN_PLAY;
  }

  if (name === 'dock') {
    // Docked at Kestrel Ring: shop open, a Grapple Mk II+ already bought.
    tug.fuel = 34;
    tug.hull = 82;
    game.discovery.credits = 512;
    game.discovery.earned = 622;
    game.discovery.salvaged = 3;
    game.discovery.bestTow = { name: freighter.name, value: freighter.value };
    tug.x = st.x + 90;
    tug.y = st.y + 40;
    tug.vx = 0;
    tug.vy = 0;
    tug.angle = Math.PI;
    tug.upgrades.grapple = 1;
    game.dockedStation = st;
    game.shopOpen = true;
    fillLog(game, logLine, [
      ['DOCKED — Kestrel Ring yard. Sell, refuel, upgrade.', '#7fe08a'],
      ['Bought Grapple Mk II+ (level 1) — 150 cr.', '#7fe08a'],
      [`New contact: ${deep[0].name} drifting DEEP FIELD — ${deep[0].value} cr.`, '#b8c8de'],
      ['Heavy tows drink fuel twice as fast — fill up before the deep run.', '#b8c8de'],
    ]);
    // No banner here: the shop panel itself is the headline, and a banner
    // would print over its title.
    return SCREEN_PLAY;
  }

  if (name === 'deep') {
    // Deep field: the big liner on the line, gold tag, radar full of contacts.
    tug.fuel = 48;
    tug.hull = 91;
    game.discovery.credits = 640;
    game.discovery.earned = 600;
    game.discovery.salvaged = 3;
    tug.upgrades.grapple = 1;
    tug.upgrades.engine = 1;
    parkTow(game, liner, liner.x - 260, liner.y - 90, 0.25);
    liner.x = tug.x + 240;
    liner.y = tug.y + 110;
    game.camera.x = Math.max(0, Math.min(WORLD.width - 1280, tug.x - 640));
    game.camera.y = Math.max(0, Math.min(WORLD.height - 800, tug.y - 400));
    fillLog(game, logLine, [
      [`GRAPPLED ${liner.name} — ${liner.value} cr, ${liner.mass}t. Tow it to the ring.`, '#ffd27f'],
      ['Heavy tow — thrust is slow, fuel drinks fast. Watch the gauge.', '#b8c8de'],
      ['Deep-field bonus — the further from the ring, the more it pays.', '#b8c8de'],
      [`Gold tags pay best — deep-field wrecks, far from the ring.`, '#b8c8de'],
    ]);
    bannerStaged(game, showBanner, 'DEEP FIELD — BIG TOW ON THE LINE', 'The long tow home starts now');
    return SCREEN_PLAY;
  }

  // cover: the money frame — tug mid-tow on a heavy freighter, the ring in
  // view, a gold deep wreck ahead, full HUD, log lines, storm calm.
  tug.fuel = 72;
  tug.hull = 88;
  game.discovery.credits = 294;
  game.discovery.earned = 254;
  game.discovery.salvaged = 1;
  parkTow(game, freighter, st.x + 430, st.y - 180, Math.PI * 0.85);
  freighter.x = tug.x + 200;
  freighter.y = tug.y + 140;
  hauler.x = st.x + 850;
  hauler.y = st.y - 100;
  game.camera.x = Math.max(0, Math.min(WORLD.width - 1280, tug.x - 640));
  game.camera.y = Math.max(0, Math.min(WORLD.height - 800, tug.y - 400));
  fillLog(game, logLine, [
    [`GRAPPLED ${freighter.name} — ${freighter.value} cr, ${freighter.mass}t. Tow it to the ring.`, '#ffd27f'],
    ['Heavy tow — thrust is slow, fuel drinks fast. Watch the gauge.', '#b8c8de'],
    [`New contact: ${hauler.name} drifting DEEP FIELD — ${hauler.value} cr.`, '#b8c8de'],
    ['Gold tags pay best — deep-field wrecks, far from the ring.', '#b8c8de'],
  ]);
  bannerStaged(game, showBanner, 'TOW UNDER WAY', 'Heavy load — thrust is slow, fuel drinks fast');
  return SCREEN_PLAY;
}
