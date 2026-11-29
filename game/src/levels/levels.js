// Gizmo Foundry levels: one free sandbox plus five challenges. Each level
// names its ground, platforms, spawn zone, target and win test; the game
// evaluates the test every frame while running.

export const LEVELS = [
  {
    id: 'sandbox',
    name: 'Sandbox',
    short: 'Free build + Demolition Test. Spawn crates, balls and bombs to stress-test.',
    worldWidth: 2400,
    ground: { x1: 0, y1: 620, x2: 2400, y2: 620 },
    platforms: [],
    spawnZone: { x: 200, y: 260, w: 700, h: 340 },
    target: null,
    core: null,
    goal: 'Build anything — then run the 💥 Demolition Test to see how much of it breaks!',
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
    // Par time (seconds) for the time-trial meta-goal: the proven
    // example wins in ~7.4 s, so 8 s is a par you have to chase, not
    // a gift.
    par: 8,
    stars: { three: 'no beams broken', two: 'at most 2 beams broken', one: 'core delivered' },
  },
  {
    id: 'lift',
    name: 'Reach the High Platform',
    short: 'Lift a load onto the ledge 240 units up. Balloons and rockets help.',
    worldWidth: 2400,
    ground: { x1: 0, y1: 620, x2: 2400, y2: 620 },
    // The ledge is the goal: the win test requires the core to land and
    // stay on it (see main.js checkWin, lift branch). The target zone
    // above the ledge is only a visual marker, not the win test.
    // v4: the full-height left wall is gone. It used to run x=850,
    // y 380–620 and caught anything hanging below the core (a motor on
    // a beam always dangles below it), so no balloon rig could ever set
    // down — the level was unwinnable. In its place is a short fence,
    // y 460–620: it holds a rising rig at x≈850 until the core is high
    // enough to clear the platform top (y=380), then lets it through
    // onto the ledge. The right wall stays, so a core that lands cannot
    // roll off the far side.
    platforms: [
      { x1: 850, y1: 380, x2: 1250, y2: 380, kind: 'platform' },
      { x1: 850, y1: 460, x2: 850, y2: 620, kind: 'wall' },
      { x1: 1250, y1: 380, x2: 1250, y2: 620, kind: 'wall' },
    ],
    spawnZone: { x: 200, y: 260, w: 500, h: 340 },
    target: { x: 800, y: 280, w: 300, h: 100 },
    core: { x: 500, y: 560 },
    goal: 'Get the glowing core onto the high platform.',
    // Par: the proven balloon rig wins in ~5.9 s; 7 s is a par to chase.
    par: 7,
    stars: { three: 'no beams broken', two: 'at most 2 beams broken', one: 'core delivered' },
  },
  {
    id: 'shelter',
    name: 'Survive the Drop',
    short: 'An 8 kg weight falls in 3 seconds. Shield the core underneath.',
    worldWidth: 2400,
    ground: { x1: 0, y1: 620, x2: 2400, y2: 620 },
    platforms: [],
    spawnZone: { x: 200, y: 260, w: 700, h: 340 },
    target: { x: 1150, y: 480, w: 200, h: 140 },
    core: { x: 1250, y: 560 },
    dropWeight: { x: 1250, y: 60, delay: 3 },
    goal: 'Keep the core alive for 8 seconds after the weight lands.',
    // Par is the fixed survive time: drop delay 3 s + survive 8 s. The
    // timer finishes at 11.017 s (661 steps — one float overshoot past
    // 11.0), so a par of 11 is impossible: even a perfect run misses.
    // 11.1 is the smallest beatable par for this level.
    par: 11.1,
    stars: { three: 'no beams broken', two: 'at most 2 beams broken', one: 'core survived in zone' },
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
    // Par: the proven tower holds from t=0, so the run takes ~5 s;
    // 6 s is a par to chase.
    par: 6,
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
    // Par: the proven rover wins in ~18.3 s; 20 s is a par to chase.
    par: 20,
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
