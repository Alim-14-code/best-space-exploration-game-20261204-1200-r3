// Salvage Tug: Kestrel Ring — tuning, fiction and economy.
// One clear job: every number and name the rest of the game reads.

export const WORLD = {
  width: 6400,
  height: 4400,
  stationX: 3200,
  stationY: 2200,
  stationRadius: 170,
  dockRadius: 250,
  shiftSeconds: 300, // one 5-minute shift
  stormEverySeconds: 48,
  stormWarnSeconds: 9,
  stormDurationSeconds: 16,
};

export const TUG = {
  baseMass: 22,
  thrust: 150, // px/s^2 at full throttle, before mass and engine upgrades
  turnRate: 3.4, // rad/s
  drag: 0.12, // per-second velocity damping
  maxFuel: 100,
  fuelBurnThrust: 2.6, // fuel per second at full thrust, scaled by total mass
  fuelBurnIdle: 0.12,
  maxHull: 100,
  grappleRange: 300,
  grappleMaxMass: 60,
  towSpring: 26, // how stiff the tether pulls the wreck
  towDamp: 4.5,
};

export const ECONOMY = {
  fuelPrice: 0.6, // credits per unit of fuel at the dock
  repairPrice: 0.9, // credits per hull point at the dock
  startCredits: 40,
};

// Derelict classes: mass, base value, where they spawn, silhouette kind.
export const WRECK_CLASSES = [
  { kind: 'pod', mass: 8, value: 60, minDist: 500, maxDist: 1500, color: '#8fa3b8' },
  { kind: 'shuttle', mass: 18, value: 130, minDist: 700, maxDist: 2100, color: '#b8a06a' },
  { kind: 'freighter', mass: 38, value: 260, minDist: 1200, maxDist: 2600, color: '#7fa38a' },
  { kind: 'hauler', mass: 58, value: 430, minDist: 1800, maxDist: 3000, color: '#a87f9a' },
  { kind: 'liner', mass: 85, value: 720, minDist: 2400, maxDist: 3100, color: '#6a8fb8' },
];

// Deep-field wrecks (beyond 2400) pay a distance bonus on top of class value.
export const DEEP_BONUS_PER_PX = 0.12;

// Upgrade shop rows: id, name, blurb, base cost, cost growth per level, max level.
export const UPGRADES = [
  { id: 'grapple', name: 'Grapple Mk II+', blurb: '+90 range, +35 max tow mass', base: 150, growth: 1.7, max: 3 },
  { id: 'shield', name: 'Storm Shielding', blurb: 'storm & radiation damage halved', base: 200, growth: 1.8, max: 2 },
  { id: 'tank', name: 'Aux Fuel Tank', blurb: '+45 max fuel', base: 120, growth: 1.6, max: 3 },
  { id: 'engine', name: 'Ion Drive Tune', blurb: '+28% thrust', base: 180, growth: 1.7, max: 3 },
];

export function upgradeCost(def, level) {
  return Math.round(def.base * Math.pow(def.growth, level));
}

// Original fiction: names of the dead ships drifting around Kestrel Ring.
export const WRECK_NAMES = [
  'Pale Gull', 'Ashen Choir', 'Nine Bells', 'Dormant Saint', "Widow's Lantern",
  'Salt Meridian', 'Copper Psalm', 'Vesper Moth', 'Long Silence', 'Brass Heron',
  'Hollow Ember', 'Second Winter', 'Gallowglass', 'Quiet Ledger', 'Rust Cathedral',
  'Paper Comet', 'Iron Litany', 'Slow Avalanche', 'Cinder Wake', 'Last Post',
];

export const WRECK_PREFIXES = ['KSV', 'MV', 'HLF', 'FTV', 'SSV', 'DRV'];

export const STATION_NAME = 'KESTREL RING';
export const STATION_FACTION = 'Helion Combine salvage yard';
export const GAME_TITLE = 'SALVAGE TUG';
export const GAME_SUBTITLE = 'Kestrel Ring debris field';
