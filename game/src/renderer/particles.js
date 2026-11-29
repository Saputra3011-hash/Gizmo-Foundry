// Gizmo Foundry effects: sparks, splinters, dust, debris and motion trails.
// All particles are plain data; the renderer draws them, the game steps them.

export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Effects {
  constructor() {
    this.items = [];
    this.shake = 0;
    this.slowmo = 0;
  }

  burst(x, y, options = {}) {
    const count = options.count ?? 14;
    const rng = options.rng ?? Math.random;
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2;
      const speed = (options.speed ?? 260) * (0.3 + rng() * 0.9);
      this.items.push({
        kind: options.kind ?? 'spark',
        x, y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 60,
        life: 0.35 + rng() * 0.5,
        maxLife: 0.85,
        size: (options.size ?? 3) * (0.6 + rng() * 0.8),
        color: options.color ?? '#ffcf4d',
      });
    }
  }

  splinters(x, y, angle, rng) {
    for (let i = 0; i < 8; i++) {
      const a = angle + (rng() - 0.5) * 1.6;
      const speed = 120 + rng() * 260;
      this.items.push({
        kind: 'splinter', x, y,
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 80,
        life: 0.5 + rng() * 0.6, maxLife: 1.1,
        size: 2 + rng() * 4, color: '#a06a2e', angle: rng() * Math.PI, spin: (rng() - 0.5) * 12,
      });
    }
  }

  dust(x, y, count = 6) {
    for (let i = 0; i < count; i++) {
      this.items.push({
        kind: 'dust', x: x + (Math.random() - 0.5) * 20, y: y + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 40, vy: -20 - Math.random() * 40,
        life: 0.6 + Math.random() * 0.5, maxLife: 1.1,
        size: 4 + Math.random() * 7, color: '#cbb89a',
      });
    }
  }

  addShake(amount) {
    this.shake = Math.min(14, this.shake + amount);
  }

  triggerSlowmo(seconds) {
    this.slowmo = Math.max(this.slowmo, seconds);
  }

  step(dt) {
    this.shake = Math.max(0, this.shake - dt * 26);
    this.slowmo = Math.max(0, this.slowmo - dt);
    for (const it of this.items) {
      it.life -= dt;
      it.x += it.vx * dt;
      it.y += it.vy * dt;
      it.vy += 500 * dt;
      if (it.kind === 'splinter') it.angle += it.spin * dt;
    }
    this.items = this.items.filter((it) => it.life > 0);
  }
}
