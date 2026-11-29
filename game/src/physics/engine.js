// Gizmo Foundry physics: a small verlet engine. Point masses are joined by
// breakable distance constraints (beams, springs, hinges). Fixed timestep,
// substeps and several solver passes keep structures stable at 60 fps.

export const GRAVITY = 1500; // world units per second squared
export const STEP = 1 / 60;

let nextParticleId = 1;
let nextConstraintId = 1;

/** One point mass. prev holds the previous position for verlet integration. */
export class Particle {
  constructor(x, y, mass = 1, fixed = false) {
    this.id = nextParticleId++;
    this.x = x;
    this.y = y;
    this.px = x;
    this.py = y;
    this.mass = mass;
    this.invMass = fixed ? 0 : 1 / mass;
    this.fixed = fixed;
    this.radius = 6;
    this.kind = 'node';
    this.vx = 0;
    this.vy = 0;
    this.trail = [];
  }
}

/** A link between two particles. Beams break when their load passes the limit. */
export class Constraint {
  constructor(a, b, kind, options = {}) {
    this.id = nextConstraintId++;
    this.a = a;
    this.b = b;
    this.kind = kind; // 'beam' | 'spring' | 'hinge' | 'link'
    this.rest = options.rest ?? Math.hypot(b.x - a.x, b.y - a.y);
    this.stiffness = options.stiffness ?? 1;
    this.breakStrain = options.breakStrain ?? 0;
    this.material = options.material ?? 'wood';
    this.stress = 0;
    this.strain = 0;
    this.load = 0;
    this.broken = false;
    this.overloadFrames = 0;
  }
}

/** A static line segment (ground, platform, wall) particles collide with. */
export class StaticSegment {
  constructor(x1, y1, x2, y2, options = {}) {
    this.x1 = x1;
    this.y1 = y1;
    this.x2 = x2;
    this.y2 = y2;
    this.friction = options.friction ?? 0.4;
    this.bouncy = options.bouncy ?? 0;
    this.kind = options.kind ?? 'ground';
  }
}

export class World {
  constructor() {
    this.particles = [];
    this.constraints = [];
    this.statics = [];
    this.time = 0;
    this.brokenThisStep = 0;
    this.maxStress = 0;
    this.onBreak = null;
    this.onImpact = null;
    // Solver budget: substeps split the step (smaller gravity error per
    // substep) and passes relax the constraints. Raising either stiffens
    // long pin-jointed trusses (less sag) at a linear fps cost. 50 passes
    // over 4 substeps halves the bridge sag versus 25 over 2 (23 -> 12
    // units) while the game still holds 60 fps headless.
    this.substeps = 4;
    this.solverPasses = 50;
  }

  addParticle(p) {
    this.particles.push(p);
    return p;
  }

  addConstraint(c) {
    this.constraints.push(c);
    return c;
  }

  addStatic(s) {
    this.statics.push(s);
    return s;
  }

  removeParticle(p) {
    this.constraints = this.constraints.filter((c) => c.a !== p && c.b !== p);
    this.particles = this.particles.filter((q) => q !== p);
  }

  removeConstraint(c) {
    this.constraints = this.constraints.filter((q) => q !== c);
  }

  /** Nearest particle within radius, or null. Used to weld beams together. */
  nearestParticle(x, y, radius, exclude = null) {
    let best = null;
    let bestD = radius;
    for (const p of this.particles) {
      if (p === exclude || p.kind === 'debris') continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  applyForce(p, fx, fy, dt) {
    if (p.invMass === 0) return;
    p.x += (fx * p.invMass * dt * dt);
    p.y += (fy * p.invMass * dt * dt);
  }

  step(dt, forces) {
    this.brokenThisStep = 0;
    for (const c of this.constraints) c.load = 0;
    const sub = this.substeps;
    const h = dt / sub;
    for (let s = 0; s < sub; s++) {
      this.integrate(h, forces);
      for (let i = 0; i < this.solverPasses; i++) this.solveConstraints(i === 0);
      this.collideStatics();
      this.collideBeams();
      this.collideParticles();
    }
    this.measureStress();
    this.time += dt;
  }

  integrate(h, forces) {
    for (const p of this.particles) {
      if (p.invMass === 0) continue;
      const vx = (p.x - p.px) * 0.995;
      const vy = (p.y - p.py) * 0.995;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + GRAVITY * h * h;
      if (forces) forces(p, h);
      p.vx = vx / h;
      p.vy = vy / h;
    }
  }

  solveConstraints(measureLoad) {
    for (const c of this.constraints) {
      if (c.broken) continue;
      const a = c.a;
      const b = c.b;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const diff = (dist - c.rest) / dist;
      const w = a.invMass + b.invMass;
      if (w === 0) continue;
      const k = c.stiffness;
      const offX = dx * diff * k;
      const offY = dy * diff * k;
      // Only the first solver pass counts toward load: later passes correct
      // the solver's own residuals, not the weight the beam carries.
      if (measureLoad) c.load += Math.hypot(offX, offY);
      a.x += offX * (a.invMass / w);
      a.y += offY * (a.invMass / w);
      b.x -= offX * (b.invMass / w);
      b.y -= offY * (b.invMass / w);
    }
  }

  collideStatics() {
    for (const p of this.particles) {
      if (p.invMass === 0) continue;
      for (const s of this.statics) {
        this.collideSegment(p, s);
      }
    }
  }

  collideSegment(p, s) {
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    const len2 = dx * dx + dy * dy || 0.0001;
    let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = s.x1 + dx * t;
    const cy = s.y1 + dy * t;
    let ox = p.x - cx;
    let oy = p.y - cy;
    const dist = Math.hypot(ox, oy);
    const r = p.radius;
    if (dist >= r) return;
    const nx = dist === 0 ? 0 : ox / dist;
    const ny = dist === 0 ? -1 : oy / dist;
    p.x = cx + nx * r;
    p.y = cy + ny * r;
    const vn = (p.x - p.px) * nx + (p.y - p.py) * ny;
    if (vn < 0) {
      const bounce = -vn * s.bouncy;
      p.px += nx * (vn + bounce) * 0.5;
      p.py += ny * (vn + bounce) * 0.5;
      const impact = -(p.vx * nx + p.vy * ny);
      if (impact > 260 && this.onImpact) this.onImpact(p, impact, cx, cy);
    }
    const tx = -ny;
    const ty = nx;
    const vt = (p.x - p.px) * tx + (p.y - p.py) * ty;
    // Friction is a per-frame effect, so the per-substep cut scales with
    // the substep count: doubling the substeps for a stiffer solver must
    // not double the drag on everything rolling on the ground.
    const fk = (s.friction * 0.4) / this.substeps;
    p.px += tx * vt * fk;
    p.py += ty * vt * fk;
  }

  /** Free particles rest on beams: a crate, ball, bomb, weight, core or wheel
   *  landing on a beam span is pushed out of the beam, and a quarter of the
   *  push goes into the beam's endpoints, so the beam feels the load. */
  collideBeams() {
    const freeKinds = new Set(['ball', 'bomb', 'weight', 'core', 'crate', 'wheel', 'motor']);
    for (const p of this.particles) {
      if (!freeKinds.has(p.kind) || p.invMass === 0) continue;
      for (const c of this.constraints) {
        if (c.broken || (c.kind !== 'beam' && c.kind !== 'spring')) continue;
        if (p === c.a || p === c.b) continue;
        const dx = c.b.x - c.a.x;
        const dy = c.b.y - c.a.y;
        const len2 = dx * dx + dy * dy || 0.0001;
        let t = ((p.x - c.a.x) * dx + (p.y - c.a.y) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = c.a.x + dx * t;
        const cy = c.a.y + dy * t;
        let ox = p.x - cx;
        let oy = p.y - cy;
        const dist = Math.hypot(ox, oy);
        if (dist >= p.radius) continue;
        const nx = dist === 0 ? 0 : ox / dist;
        const ny = dist === 0 ? -1 : oy / dist;
        const push = p.radius - dist;
        p.x = cx + nx * p.radius;
        p.y = cy + ny * p.radius;
        const w = c.a.invMass + c.b.invMass;
        if (w > 0) {
          c.a.x -= nx * push * 0.5 * (c.a.invMass / w);
          c.a.y -= ny * push * 0.5 * (c.a.invMass / w);
          c.b.x -= nx * push * 0.5 * (c.b.invMass / w);
          c.b.y -= ny * push * 0.5 * (c.b.invMass / w);
        }
        const impact = -(p.vx * nx + p.vy * ny);
        if (impact > 260 && this.onImpact) this.onImpact(p, impact, cx, cy);
      }
    }
  }

  collideParticles() {
    const list = this.particles;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (a.invMass === 0 && b.invMass === 0) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.radius + b.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) / d;
        const w = a.invMass + b.invMass;
        const ax = dx * push * 0.5 * (a.invMass / w);
        const ay = dy * push * 0.5 * (a.invMass / w);
        const bx = dx * push * 0.5 * (b.invMass / w);
        const by = dy * push * 0.5 * (b.invMass / w);
        a.x -= ax;
        a.y -= ay;
        b.x += bx;
        b.y += by;
        // Hard particle hits: a bomb detonates on any hard impact, and a very
        // hard hit between other parts kicks up dust and a thud.
        const nx = dx / d;
        const ny = dy / d;
        const rel = Math.abs((b.vx - a.vx) * nx + (b.vy - a.vy) * ny);
        if (rel > 300 && this.onImpact) {
          const bomb = a.kind === 'bomb' ? a : b.kind === 'bomb' ? b : null;
          if (bomb) this.onImpact(bomb, rel, (a.x + b.x) / 2, (a.y + b.y) / 2);
          else if (rel > 700) {
            const faster = Math.hypot(a.vx, a.vy) > Math.hypot(b.vx, b.vy) ? a : b;
            this.onImpact(faster, rel, (a.x + b.x) / 2, (a.y + b.y) / 2);
          }
        }
      }
    }
  }

  // Stress is the solver load: how hard the constraint worked this step to
  // hold its rest length. A stiff solver keeps strain near zero, so strain
  // alone would never show a load; the correction distance does.
  measureStress() {
    this.maxStress = 0;
    for (const c of this.constraints) {
      if (c.broken || c.breakStrain === 0) {
        c.stress = 0;
        continue;
      }
      c.strain = c.load / (c.rest * 100);
      // Calibrated: a wood deck beam under three 6 kg weights carries a load
      // near 15, an empty bridge near 3. The factor 2.5 puts the loaded beam
      // just past 1 (it breaks) and the empty one near 0.2 (it holds).
      c.stress = Math.min(1.5, c.load / (c.rest * c.breakStrain * 2.5));
      if (c.stress > this.maxStress) this.maxStress = c.stress;
      if (c.stress >= 1) {
        c.overloadFrames++;
        if (c.overloadFrames >= 3 || c.stress > 2.5) this.breakConstraint(c);
      } else {
        c.overloadFrames = 0;
      }
    }
  }

  breakConstraint(c) {
    c.broken = true;
    this.brokenThisStep++;
    if (this.onBreak) this.onBreak(c);
  }

  /** Radial explosion: shove particles away, snap weak beams, report the blast. */
  explode(x, y, radius, power) {
    let snapped = 0;
    for (const p of this.particles) {
      if (p.invMass === 0) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > radius) continue;
      const fall = 1 - d / radius;
      const kick = power * fall;
      p.px -= (dx / d) * kick * 0.016;
      p.py -= (dy / d) * kick * 0.016;
    }
    for (const c of this.constraints) {
      if (c.broken || c.breakStrain === 0) continue;
      const mx = (c.a.x + c.b.x) / 2;
      const my = (c.a.y + c.b.y) / 2;
      if (Math.hypot(mx - x, my - y) < radius * 0.7 && c.material === 'wood') {
        this.breakConstraint(c);
        snapped++;
      }
    }
    return snapped;
  }

  totalMass() {
    let m = 0;
    for (const p of this.particles) if (!p.fixed) m += p.mass;
    return m;
  }
}
