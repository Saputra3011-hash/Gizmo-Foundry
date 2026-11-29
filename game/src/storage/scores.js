// Gizmo Foundry best scores: one localStorage record per level, holding the
// best star count and the run stats that earned it.

const KEY = 'gizmo-foundry-best-v1';
const GHOST_KEY = 'gizmo-foundry-ghost-v1';
const GHOST_ON_KEY = 'gizmo-foundry-ghost-on';

// A ghost is the winning run's contraption path: one frame every 0.1 s of
// sim time, each frame the core position plus every other free particle's
// position, so the next run can race its own best. Frames cap at 45 s;
// coordinates round to 1 decimal to keep the record small.
const GHOST_MAX_FRAMES = 450;

export function loadBest() {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    return {};
  }
}

export function bestFor(levelId) {
  return loadBest()[levelId] ?? null;
}

export function saveBest(levelId, result) {
  const all = loadBest();
  const prev = all[levelId];
  // Best = most stars; on a tie, the faster run wins, so the time-trial
  // meta-goal has something to chase after 3 stars.
  const better = !prev || result.stars > prev.stars
    || (result.stars === prev.stars && typeof result.time === 'number'
      && (typeof prev.time !== 'number' || result.time < prev.time));
  if (better) {
    all[levelId] = result;
    try {
      localStorage.setItem(KEY, JSON.stringify(all));
    } catch { /* storage unavailable */ }
    return true;
  }
  return false;
}

/** Total stars earned across the five challenge levels (max 15). */
export function totalStars() {
  const all = loadBest();
  let total = 0;
  for (const levelId of ['gap', 'lift', 'shelter', 'tower', 'haul']) {
    total += all[levelId]?.stars ?? 0;
  }
  return total;
}

export function loadGhost(levelId) {
  try {
    const all = JSON.parse(localStorage.getItem(GHOST_KEY) ?? '{}');
    const frames = all[levelId];
    return Array.isArray(frames) && frames.length > 0 ? frames : null;
  } catch {
    return null;
  }
}

export function saveGhost(levelId, frames) {
  const all = (() => {
    try {
      return JSON.parse(localStorage.getItem(GHOST_KEY) ?? '{}');
    } catch {
      return {};
    }
  })();
  all[levelId] = frames.slice(0, GHOST_MAX_FRAMES);
  try {
    localStorage.setItem(GHOST_KEY, JSON.stringify(all));
  } catch { /* storage unavailable (quota) */ }
}

export function ghostEnabled() {
  try {
    return localStorage.getItem(GHOST_ON_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setGhostEnabled(on) {
  try {
    localStorage.setItem(GHOST_ON_KEY, on ? 'on' : 'off');
  } catch { /* storage unavailable */ }
}
