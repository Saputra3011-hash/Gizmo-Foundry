// Gizmo Foundry builder: turns mouse drags and clicks into world geometry.
// Beams weld to nearby particles so structures join up; every edit pushes a
// snapshot onto the undo stack, so Ctrl+Z / Ctrl+Y just restore snapshots.

import { Constraint, Particle } from '../physics/engine.js';
import { partById } from './catalog.js';

const SNAP_RADIUS = 26;
const GRID = 20;

export function snapToGrid(v) {
  return Math.round(v / GRID) * GRID;
}

export class Builder {
  constructor(world) {
    this.world = world;
    this.selectedPart = 'wood';
    this.undoStack = [];
    this.redoStack = [];
    this.dragStart = null;
    this.dragCurrent = null;
  }

  snapshot() {
    const data = {
      particles: this.world.particles.map((p) => ({
        x: p.x, y: p.y, mass: p.mass, fixed: p.fixed,
        radius: p.radius, kind: p.kind, powered: p.powered === true,
      })),
      constraints: this.world.constraints.map((c) => ({
        a: this.world.particles.indexOf(c.a),
        b: this.world.particles.indexOf(c.b),
        kind: c.kind, rest: c.rest, stiffness: c.stiffness,
        breakStrain: c.breakStrain, material: c.material,
      })),
    };
    return JSON.stringify(data);
  }

  restore(json) {
    const data = JSON.parse(json);
    this.world.particles = [];
    this.world.constraints = [];
    const made = data.particles.map((d) => {
      const p = new Particle(d.x, d.y, d.mass, d.fixed);
      p.radius = d.radius;
      p.kind = d.kind;
      if (d.powered) p.powered = true;
      this.world.addParticle(p);
      return p;
    });
    for (const d of data.constraints) {
      const c = new Constraint(made[d.a], made[d.b], d.kind, {
        rest: d.rest, stiffness: d.stiffness,
        breakStrain: d.breakStrain, material: d.material,
      });
      this.world.addConstraint(c);
    }
  }

  checkpoint() {
    this.undoStack.push(this.snapshot());
    if (this.undoStack.length > 60) this.undoStack.shift();
    this.redoStack = [];
  }

  undo() {
    if (this.undoStack.length === 0) return false;
    this.redoStack.push(this.snapshot());
    this.restore(this.undoStack.pop());
    return true;
  }

  redo() {
    if (this.redoStack.length === 0) return false;
    this.undoStack.push(this.snapshot());
    this.restore(this.redoStack.pop());
    return true;
  }

  clear() {
    this.checkpoint();
    this.world.particles = [];
    this.world.constraints = [];
  }

  /** Find or create a node at a world point (welding to a nearby one first). */
  nodeAt(x, y, mass = 1) {
    const near = this.world.nearestParticle(x, y, SNAP_RADIUS);
    if (near) return near;
    const p = new Particle(snapToGrid(x), snapToGrid(y), mass, false);
    this.world.addParticle(p);
    return p;
  }

  placeDragPart(partId, x1, y1, x2, y2) {
    const part = partById(partId);
    if (Math.hypot(x2 - x1, y2 - y1) < 24) return false;
    this.checkpoint();
    if (part.id === 'hinge') {
      const a = this.nodeAt(x1, y1);
      const b = this.nodeAt(x2, y2);
      if (a === b) {
        this.undoStack.pop();
        return false;
      }
      this.world.addConstraint(new Constraint(a, b, 'hinge', {
        rest: 0, stiffness: 1, breakStrain: 0, material: 'hinge',
      }));
      return true;
    }
    const a = this.nodeAt(x1, y1);
    const b = this.nodeAt(x2, y2);
    if (a === b) {
      this.undoStack.pop();
      return false;
    }
    const kind = part.id === 'spring' ? 'spring' : 'beam';
    this.world.addConstraint(new Constraint(a, b, kind, {
      stiffness: part.stiffness,
      breakStrain: part.breakStrain,
      material: part.id,
    }));
    return true;
  }

  placePointPart(partId, x, y) {
    const part = partById(partId);
    this.checkpoint();
    if (part.id === 'anchor') {
      // A pin, not a boulder: radius 2, so a wheel or a pusher plate can
      // roll over an anchor set into the deck instead of wedging against
      // it. (Drawn larger; only the collision radius matters here.)
      const p = new Particle(snapToGrid(x), snapToGrid(y), 0, true);
      p.kind = 'anchor';
      p.radius = 2;
      this.world.addParticle(p);
      return true;
    }
    if (part.id === 'wheel' || part.id === 'motor' || part.id === 'weight' || part.id === 'bomb') {
      const p = new Particle(snapToGrid(x), snapToGrid(y), part.mass, false);
      p.radius = part.radius;
      p.kind = part.id;
      if (part.id === 'motor') p.powered = true;
      this.world.addParticle(p);
      return true;
    }
    if (part.id === 'thruster' || part.id === 'balloon') {
      const anchor = this.world.nearestParticle(x, y, 90);
      const p = new Particle(snapToGrid(x), snapToGrid(y), part.mass, false);
      p.radius = part.id === 'balloon' ? 18 : 9;
      p.kind = part.id;
      this.world.addParticle(p);
      if (anchor) {
        this.world.addConstraint(new Constraint(anchor, p, 'link', {
          rest: Math.hypot(p.x - anchor.x, p.y - anchor.y),
          // Finite: a balloon/thruster link can snap under overload,
          // so four balloons cannot simply fly the core straight into
          // the target. (Engine breaks constraints at stress >= 1.)
          stiffness: 1, breakStrain: 0.15, material: 'link',
        }));
      }
      return true;
    }
    this.undoStack.pop();
    return false;
  }

  /** Delete the nearest particle (and its links) or beam midpoint. */
  deleteAt(x, y) {
    const p = this.world.nearestParticle(x, y, 30);
    if (p) {
      this.checkpoint();
      this.world.removeParticle(p);
      return true;
    }
    let best = null;
    let bestD = 30;
    for (const c of this.world.constraints) {
      if (c.broken) continue;
      const mx = (c.a.x + c.b.x) / 2;
      const my = (c.a.y + c.b.y) / 2;
      const d = Math.hypot(mx - x, my - y);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    if (best) {
      this.checkpoint();
      this.world.removeConstraint(best);
      return true;
    }
    return false;
  }
}
