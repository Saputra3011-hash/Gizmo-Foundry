// Gizmo Foundry levels: one free sandbox plus five challenges. Each level
// names its ground, platforms, spawn zone, target and win test; the game
// evaluates the test every frame while running.

export const LEVELS = [
  {
    id: 'sandbox',
    name: 'Sandbox',
    short: 'Free build, no goal. Spawn crates, balls and bombs to stress-test.',
    worldWidth: 2400,
    ground: { x1: 0, y1: 620, x2: 2400, y2: 620 },
    platforms: [],
    spawnZone: { x: 200, y: 260, w: 700, h: 340 },
    target: null,
    core: null,
    goal: 'Build anything. Press Space to run it, R to reset.',
    stars: null,
  },
  {
    id: 'gap',
    name: 'Cross the Gap',
    short: 'Bridge the ravine and get the glowing core to the far side.',
    worldWidth: 2400,
    ground: { x1: 0, y1: 620, x2: 900, y2: 620 },
    platforms: [
      { x1: 1500, y1: 620, x2: 2400, y2: 620, kind: 'ground' },
      { x1: 900, y1: 620, x2: 900, y2: 900, kind: 'wall' },
      { x1: 1500, y1: 620, x2: 1500, y2: 900, kind: 'wall' },
    ],
    spawnZone: { x: 200, y: 260, w: 600, h: 340 },
    target: { x: 1900, y: 480, w: 160, h: 140 },
    core: { x: 500, y: 560 },
    goal: 'Carry the glowing core into the yellow target zone.',
    stars: { three: 'no beams broken', two: 'at most 2 beams broken', one: 'core delivered' },
  },
  {
    id: 'lift',
    name: 'Reach the High Platform',
    short: 'Lift a load onto the ledge 240 units up. Balloons and rockets help.',
    worldWidth: 2400,
    ground: { x1: 0, y1: 620, x2: 2400, y2: 620 },
    // The ledge sits close and the target zone is tall: a balloon-and-motor
    // rig climbs steeply and its exact path varies with how the balloons
    // happen to link up, so the zone catches the usual four-balloon flight
    // (which crosses x=800 near y=360) while three balloons stay below it
    // and five fly over the top. The ledge starts at x=850, right of the
    // zone's left edge, so the rig flies into the zone before it has to
    // clear the ledge's wall.
    platforms: [
      { x1: 850, y1: 380, x2: 1250, y2: 380, kind: 'platform' },
      { x1: 850, y1: 380, x2: 850, y2: 620, kind: 'wall' },
      { x1: 1250, y1: 380, x2: 1250, y2: 620, kind: 'wall' },
    ],
    spawnZone: { x: 200, y: 260, w: 500, h: 340 },
    target: { x: 800, y: 280, w: 300, h: 100 },
    core: { x: 500, y: 560 },
    goal: 'Get the glowing core onto the high platform.',
    stars: { three: 'no beams broken', two: 'at most 2 beams broken', one: 'core delivered' },
  },
  {
    id: 'shelter',
    name: 'Survive the Drop',
    short: 'A 5-ton weight falls in 3 seconds. Shield the core underneath.',
    worldWidth: 2400,
    ground: { x1: 0, y1: 620, x2: 2400, y2: 620 },
    platforms: [],
    spawnZone: { x: 200, y: 260, w: 700, h: 340 },
    target: { x: 1150, y: 480, w: 200, h: 140 },
    core: { x: 1250, y: 560 },
    dropWeight: { x: 1250, y: 60, delay: 3 },
    goal: 'Keep the core alive for 8 seconds after the weight lands.',
    stars: { three: 'core unmoved and no beams broken', two: 'core alive', one: 'core alive' },
    surviveSeconds: 8,
  },
  {
    id: 'tower',
    name: 'Tower to the Sky',
    short: 'Build a tower 420 units tall that stands for 5 seconds.',
    worldWidth: 2400,
    ground: { x1: 0, y1: 620, x2: 2400, y2: 620 },
    platforms: [],
    spawnZone: { x: 900, y: 200, w: 600, h: 400 },
    target: { x: 1000, y: 160, w: 400, h: 60 },
    core: null,
    goal: 'Raise any part of your structure into the yellow band and hold it.',
    stars: { three: 'no beams broken', two: 'at most 2 beams broken', one: 'tower held' },
    holdSeconds: 5,
  },
  {
    id: 'haul',
    name: 'Haul the Crate',
    short: 'Drag the heavy crate up the ramp and into the target pen.',
    worldWidth: 2400,
    ground: { x1: 0, y1: 620, x2: 900, y2: 620 },
    platforms: [
      { x1: 900, y1: 620, x2: 1500, y2: 420, kind: 'ground' },
      { x1: 1500, y1: 420, x2: 2400, y2: 420, kind: 'ground' },
    ],
    spawnZone: { x: 200, y: 260, w: 600, h: 340 },
    target: { x: 1900, y: 280, w: 200, h: 140 },
    core: { x: 500, y: 560 },
    goal: 'Push or carry the glowing core up the ramp into the pen.',
    stars: { three: 'no beams broken', two: 'at most 2 beams broken', one: 'core delivered' },
  },
];

export function levelById(id) {
  return LEVELS.find((l) => l.id === id) ?? LEVELS[0];
}

/** Stars from a finished run: broken beams decide 3 vs 2 vs 1. */
export function starsFor(brokenBeams) {
  if (brokenBeams === 0) return 3;
  if (brokenBeams <= 2) return 2;
  return 1;
}
