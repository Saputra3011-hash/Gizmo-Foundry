// Gizmo Foundry main: wires physics, parts, rendering, audio, levels and HUD
// into one playable game. Fixed-timestep loop, build/run modes, undo/redo,
// challenges with star ratings, and ?shot= staging for screenshots.

import { World, Particle, Constraint, StaticSegment, STEP } from './physics/engine.js';
import { Builder, snapToGrid } from './parts/builder.js';
import { partById, partByKey, PARTS } from './parts/catalog.js';
import { Renderer } from './renderer/render.js';
import { Effects, makeRng } from './renderer/particles.js';
import { SoundEngine } from './audio/sound.js';
import { LEVELS, levelById, starsFor } from './levels/levels.js';
import { Hud } from './ui/hud.js';
import { saveBest, bestFor, saveGhost, loadGhost, ghostEnabled, setGhostEnabled } from './storage/scores.js';

const WORLD_GROUND_Y = 620;

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.world = new World();
    this.builder = new Builder(this.world);
    this.renderer = new Renderer(canvas);
    this.fx = new Effects();
    this.sound = new SoundEngine();
    this.hud = new Hud(this);
    this.mode = 'build';
    this.paused = false;
    this.elapsed = 0;
    this.runTime = 0;
    this.showStress = false;
    this.selectedPart = 'wood';
    this.level = LEVELS[0];
    this.core = null;
    this.coreStartX = 0;
    this.maxDistance = 0;
    this.brokenBeams = 0;
    this.buildSnapshot = null;
    this.dropTimer = -1;
    this.dropSpawned = false;
    this.holdTimer = 0;
    this.surviveTimer = -1;
    this.result = null;
    this.fps = 60;
    this.rng = makeRng(29);
    // Best-run ghost: the winning run's path, replayed translucently under
    // the live run so the player can race their own best.
    this.showGhost = ghostEnabled();
    this.bestGhost = null;
    this.ghostFrames = [];
    this.ghostStep = 0;
    this.shot = new URLSearchParams(location.search).get('shot');
    this.seed = Number(new URLSearchParams(location.search).get('seed') ?? 29);
    this.rng = makeRng(this.seed);
    this.world.onBreak = (c) => this.onBeamBreak(c);
    this.world.onImpact = (p, impact, x, y) => this.onImpact(p, impact, x, y);
    this.bindInput();
    this.loadLevel(this.shot ? 'gap' : 'sandbox');
    if (this.shot) this.stageShot();
  }

  get selectedPartDef() {
    return partById(this.selectedPart);
  }

  selectPart(id) {
    this.selectedPart = id;
    this.sound.ensure();
    this.sound.click();
    this.hud.refreshToolbar();
  }

  loadLevel(id) {
    this.level = levelById(id);
    this.world = new World();
    this.builder = new Builder(this.world);
    this.world.onBreak = (c) => this.onBeamBreak(c);
    this.world.onImpact = (p, impact, x, y) => this.onImpact(p, impact, x, y);
    this.mode = 'build';
    this.paused = false;
    this.result = null;
    this.brokenBeams = 0;
    this.runTime = 0;
    this.maxDistance = 0;
    this.dropTimer = -1;
    this.dropSpawned = false;
    this.holdTimer = 0;
    this.surviveTimer = -1;
    this.bestGhost = loadGhost(id);
    this.ghostFrames = [];
    this.ghostStep = 0;
    const g = this.level.ground;
    this.world.addStatic(new StaticSegment(g.x1, g.y1, g.x2, g.y2, { kind: 'ground' }));
    for (const p of this.level.platforms) {
      this.world.addStatic(new StaticSegment(p.x1, p.y1, p.x2, p.y2, { kind: p.kind }));
    }
    this.core = null;
    if (this.level.core) {
      const c = new Particle(this.level.core.x, this.level.core.y, 1.5, false);
      c.radius = 13;
      c.kind = 'core';
      this.world.addParticle(c);
      this.core = c;
      this.coreStartX = c.x;
    }
    this.renderer.camX = 0;
    this.renderer.camY = 0;
    this.hud.hideResult();
    this.hud.showPause(false);
    this.hud.levelSelect.value = this.level.id;
    this.hud.refresh();
    document.getElementById('level-goal').textContent = this.level.goal;
    document.getElementById('level-name').textContent = this.level.name;
  }

  toBuildMode() {
    if (this.buildSnapshot) this.builder.restore(this.buildSnapshot);
    this.mode = 'build';
    this.result = null;
    this.hud.hideResult();
    this.hud.refresh();
  }

  toggleRun() {
    if (this.mode === 'build') {
      this.buildSnapshot = this.builder.snapshot();
      this.mode = 'run';
      this.runTime = 0;
      this.brokenBeams = 0;
      this.maxDistance = 0;
      this.ghostFrames = [];
      this.ghostStep = 0;
      this.dropTimer = this.level.dropWeight ? this.level.dropWeight.delay : -1;
      this.dropSpawned = false;
      this.holdTimer = 0;
      this.surviveTimer = -1;
      this.sound.ensure();
      this.sound.click();
    } else {
      this.finishRun('summary');
    }
    this.hud.refresh();
  }

  resetRun() {
    if (this.mode === 'run' && this.buildSnapshot) {
      this.builder.restore(this.buildSnapshot);
    }
    this.mode = 'build';
    this.result = null;
    this.brokenBeams = 0;
    this.runTime = 0;
    this.dropTimer = -1;
    this.dropSpawned = false;
    this.holdTimer = 0;
    this.surviveTimer = -1;
    this.hud.hideResult();
    this.hud.refresh();
  }

  retryLevel() {
    this.hud.hideResult();
    this.loadLevel(this.level.id);
  }

  nextLevel() {
    const idx = LEVELS.findIndex((l) => l.id === this.level.id);
    this.loadLevel(LEVELS[(idx + 1) % LEVELS.length].id);
  }

  closeResult() {
    this.hud.hideResult();
    this.toBuildMode();
  }

  toggleGhost() {
    this.showGhost = !this.showGhost;
    setGhostEnabled(this.showGhost);
    this.hud.updateGhostButton();
  }

  togglePause() {
    this.paused = !this.paused;
    this.hud.showPause(this.paused);
    this.hud.refresh();
  }

  toggleMute() {
    this.sound.ensure();
    this.sound.setMuted(!this.sound.muted);
    document.getElementById('btn-mute').textContent = this.sound.muted ? '🔇 Muted' : '🔊 Sound';
  }

  toggleTheme() {
    this.renderer.theme = this.renderer.theme === 'day' ? 'dusk' : 'day';
    document.getElementById('btn-theme').textContent = this.renderer.theme === 'day' ? '☀ Day' : '🌙 Dusk';
  }

  onBeamBreak(c) {
    this.brokenBeams++;
    const mx = (c.a.x + c.b.x) / 2;
    const my = (c.a.y + c.b.y) / 2;
    const angle = Math.atan2(c.b.y - c.a.y, c.b.x - c.a.x);
    this.fx.burst(mx, my, { count: 10, color: '#ffcf4d', rng: this.rng });
    if (c.material === 'wood') this.fx.splinters(mx, my, angle, this.rng);
    this.fx.addShake(3);
    this.sound.snap();
    if (this.world.brokenThisStep >= 3) this.fx.triggerSlowmo(0.9);
  }

  onImpact(p, impact, x, y) {
    if (p.kind === 'bomb') {
      this.detonate(p);
      return;
    }
    if (impact > 500) {
      this.fx.dust(x, y, 5);
      this.fx.addShake(2);
    }
    this.sound.thud(Math.min(1, impact / 900));
  }

  detonate(bomb) {
    if (!this.world.particles.includes(bomb)) return;
    const x = bomb.x;
    const y = bomb.y;
    this.world.removeParticle(bomb);
    this.world.explode(x, y, 260, 2600);
    this.fx.burst(x, y, { count: 34, speed: 520, color: '#ff8c1a', rng: this.rng });
    this.fx.burst(x, y, { count: 18, speed: 300, color: '#ffd94d', rng: this.rng });
    this.fx.addShake(12);
    this.fx.triggerSlowmo(0.8);
    this.sound.boom();
  }

  spawnProp(kind) {
    if (this.mode !== 'build') return;
    const x = this.renderer.camX + 300 + this.rng() * 500;
    const y = 120;
    this.builder.checkpoint();
    if (kind === 'ball') {
      const p = new Particle(x, y, 1, false);
      p.radius = 12;
      p.kind = 'ball';
      this.world.addParticle(p);
    } else if (kind === 'bomb') {
      const p = new Particle(x, y, 2, false);
      p.radius = 12;
      p.kind = 'bomb';
      this.world.addParticle(p);
    } else {
      const s = 22;
      const pts = [
        new Particle(x - s, y - s, 1, false),
        new Particle(x + s, y - s, 1, false),
        new Particle(x + s, y + s, 1, false),
        new Particle(x - s, y + s, 1, false),
      ];
      for (const p of pts) {
        p.radius = 5;
        p.kind = 'crate';
        this.world.addParticle(p);
      }
      const link = (a, b) => this.world.addConstraint(new Constraint(a, b, 'beam', {
        stiffness: 1, breakStrain: 0.2, material: 'wood',
      }));
      link(pts[0], pts[1]);
      link(pts[1], pts[2]);
      link(pts[2], pts[3]);
      link(pts[3], pts[0]);
      link(pts[0], pts[2]);
    }
    this.hud.refresh();
  }

  beamBetween(x1, y1, x2, y2, material = 'wood') {
    const a = this.builder.nodeAt(x1, y1);
    const b = this.builder.nodeAt(x2, y2);
    if (a === b) return;
    const def = partById(material);
    this.world.addConstraint(new Constraint(a, b, 'beam', {
      stiffness: def.stiffness, breakStrain: def.breakStrain, material,
    }));
  }

  loadExample() {
    if (this.mode !== 'build') return;
    this.builder.checkpoint();
    if (this.level.id === 'gap') {
      this.buildBridgeExample();
    } else if (this.level.id === 'tower') {
      this.buildTowerExample();
    } else {
      this.buildRoverExample();
    }
    this.hud.refresh();
  }

  buildBridgeExample() {
    // Pin the truss to both cliff edges with fixed anchors, or the whole
    // bridge falls into the gap as one rigid piece.
    for (const ax of [900, 1500]) {
      const anchor = new Particle(ax, 620, 0, true);
      anchor.kind = 'anchor';
      anchor.radius = 2;
      this.world.addParticle(anchor);
    }
    // Deck flush with the ground (y=620) so wheels roll straight onto it,
    // with the truss hanging BELOW the deck: diagonals above the deck would
    // stand across the roadway and trap the wheels in the triangles.
    const deckY = 620;
    const botY = 684;
    for (let x = 900; x < 1500; x += 60) {
      this.beamBetween(x, deckY, x + 60, deckY, 'wood');
      this.beamBetween(x, deckY, x + 30, botY, 'wood');
      this.beamBetween(x + 30, botY, x + 60, deckY, 'wood');
    }
  }

  buildRoverExample() {
    // A light two-motor rover with a bulldozer plate up front, built LEFT
    // of the core's spawn (500, 560): the old rover sat on top of the core
    // and its sloped chassis launched the core over the cab instead of
    // pushing it. The plate spans the core's height so the core cannot be
    // passed or popped over, and it is braced to TWO chassis points (wheel
    // hub and apex) so it cannot swing down and drag on the dirt — a plate
    // hung from the hub alone rotated down and the rover crawled.
    const wheelY = 604;
    for (const x of [360, 480]) {
      const w = new Particle(x, wheelY, 2.4, false);
      w.radius = 16;
      w.kind = 'motor';
      w.powered = true;
      this.world.addParticle(w);
    }
    this.beamBetween(360, wheelY, 480, wheelY, 'steel');
    this.beamBetween(360, wheelY, 420, 540, 'wood');
    this.beamBetween(480, wheelY, 420, 540, 'wood');
    // Pusher plate ahead of the front wheel: vertical, its bottom 8 units
    // above the ground, braced to the hub and to the apex.
    for (const [px, py] of [[540, 570], [540, 612]]) {
      const p = new Particle(px, py, 1, false);
      p.radius = 3;
      this.world.addParticle(p);
    }
    this.beamBetween(480, wheelY, 540, 570, 'steel');
    this.beamBetween(480, wheelY, 540, 612, 'steel');
    this.beamBetween(420, 540, 540, 612, 'steel');
    this.beamBetween(540, 570, 540, 612, 'steel');
  }

  buildTowerExample() {
    // A wide double-column steel tower, X-braced and pinned to the ground
    // with two anchors. A single 60-wide zigzag compresses ~54 units under
    // its own weight, so its top sagged out of the hold band; the double
    // tower shares the load across twice the bracing, and its top is built
    // to y=160 so it settles near the middle of the band (160-220).
    const left = 1150;
    const right = 1270;
    this.builder.placePointPart('anchor', left, 620);
    this.builder.placePointPart('anchor', right, 620);
    for (let y = 620; y > 160; y -= 60) {
      this.beamBetween(left, y, right, y, 'steel');
      this.beamBetween(left, y, right, y - 60, 'steel');
      this.beamBetween(right, y, left, y - 60, 'steel');
    }
    this.beamBetween(left, 160, right, 160, 'steel');
  }

  /** Stage a composed, deterministic scene for screenshots (?shot=...). */
  stageShot() {
    const shot = this.shot;
    document.getElementById('hint-bar').classList.add('hidden');
    if (shot === 'build') {
      this.buildBridgeExample();
      this.mode = 'build';
      this.builder.dragStart = { x: 1050, y: 620 };
      this.builder.dragCurrent = { x: 1170, y: 684 };
      this.selectedPart = 'wood';
      this.renderer.camX = 620;
      this.renderer.camY = 0;
      this.hud.refreshToolbar();
    } else if (shot === 'flight') {
      // No core in this scene: it would get flung into the ravine and end
      // the run before the rover crosses.
      if (this.core) {
        this.world.removeParticle(this.core);
        this.core = null;
      }
      this.buildRoverExample();
      this.toggleRun();
      // Zoom onto the rover and track it across the gap, so the cover shot
      // shows the contraption large and centred mid-flight instead of a
      // small rover in a wide empty sky.
      this.renderer.zoom = 1.9;
      this.shotTrack = 'rover';
    } else if (shot === 'collapse') {
      this.buildBridgeExample();
      for (const x of [1110, 1230, 1350, 1470]) {
        const w = new Particle(x, 470, 10, false);
        w.radius = 14;
        w.kind = 'weight';
        this.world.addParticle(w);
      }
      // A bomb dropped on the deck detonates on landing and snaps the wood.
      const bomb = new Particle(1200, 280, 2, false);
      bomb.radius = 12;
      bomb.kind = 'bomb';
      this.world.addParticle(bomb);
      this.toggleRun();
      this.renderer.camX = 620;
    } else if (shot === 'result') {
      this.buildRoverExample();
      this.toggleRun();
      if (this.core) {
        this.core.x = this.level.target.x + 40;
        this.core.y = this.level.target.y + 40;
        this.core.px = this.core.x;
        this.core.py = this.core.y;
      }
      this.renderer.camX = 620;
    }
    this.hud.refresh();
  }

  forces(p, h) {
    if (this.mode !== 'run') return;
    if (p.kind === 'thruster') {
      this.world.applyForce(p, 0, -3200, h);
    } else if (p.kind === 'balloon') {
      this.world.applyForce(p, 0, -2600, h);
    } else if (p.powered) {
      this.world.applyForce(p, 3500, 0, h);
    }
  }

  checkWin() {
    const level = this.level;
    if (level.id === 'sandbox') return;
    if (this.core && this.core.y > 900 && !this.shot) {
      this.finishRun('fail');
      return;
    }
    if (this.core && level.target && !level.dropWeight && !level.holdSeconds) {
      const t = level.target;
      if (this.core.x > t.x && this.core.x < t.x + t.w && this.core.y > t.y && this.core.y < t.y + t.h) {
        this.finishRun('win');
      }
    }
    if (level.id === 'tower' && level.target) {
      const t = level.target;
      const inBand = this.world.particles.some((p) => !p.fixed && p.y > t.y && p.y < t.y + t.h && p.x > t.x && p.x < t.x + t.w);
      if (inBand) {
        this.holdTimer += STEP;
        if (this.holdTimer >= (level.holdSeconds ?? 5)) this.finishRun('win');
      } else {
        this.holdTimer = 0;
      }
    }
    if (level.id === 'shelter') {
      if (this.surviveTimer > 0) {
        this.surviveTimer -= STEP;
        if (this.surviveTimer <= 0 && this.core && this.core.y < 800) this.finishRun('win');
      }
    }
  }

  finishRun(kind) {
    if (this.mode !== 'run') return;
    this.mode = 'build';
    const distance = this.maxDistance;
    const mass = this.world.totalMass();
    const broken = this.brokenBeams;
    let stars = 0;
    let title = 'Run Summary';
    let won = false;
    if (kind === 'win') {
      stars = starsFor(broken);
      title = 'Level Complete!';
      won = true;
      this.sound.chime(stars);
    } else if (kind === 'timeout') {
      title = 'Out of Time';
    } else if (kind === 'fail') {
      title = 'Core Lost!';
    }
    const result = { title, stars, distance, mass, broken, won };
    this.result = result;
    if (this.level.id !== 'sandbox' && kind === 'win') {
      // A win that matches or beats the best earns its ghost: the next run
      // of this level races the path this run took.
      const prev = bestFor(this.level.id);
      saveBest(this.level.id, result);
      if ((!prev || result.stars >= prev.stars) && this.ghostFrames.length >= 10) {
        saveGhost(this.level.id, this.ghostFrames);
        this.bestGhost = this.ghostFrames;
      }
    }
    if (this.buildSnapshot) this.builder.restore(this.buildSnapshot);
    this.sound.setCreak(0, false);
    this.sound.setMotorHum(false);
    this.hud.showResult(result);
    this.hud.refresh();
  }

  step(dt) {
    if (this.mode === 'run' && !this.paused) {
      this.runTime += dt;
      if (this.dropTimer > 0) {
        this.dropTimer -= dt;
        if (this.dropTimer <= 0 && !this.dropSpawned && this.level.dropWeight) {
          this.dropSpawned = true;
          const d = this.level.dropWeight;
          const w = new Particle(d.x, d.y, 8, false);
          w.radius = 18;
          w.kind = 'weight';
          this.world.addParticle(w);
          this.surviveTimer = this.level.surviveSeconds ?? 8;
          this.sound.whoosh();
        }
      }
      this.world.step(dt, (p, h) => this.forces(p, h));
      if (this.core) {
        this.maxDistance = Math.max(this.maxDistance, this.core.x - this.coreStartX);
      }
      // Record the run for the best-run ghost: one frame every 6 steps
      // (0.1 s), the core plus every other free particle, rounded.
      if (this.ghostFrames.length < 450 && ++this.ghostStep >= 6) {
        this.ghostStep = 0;
        const round = (v) => Math.round(v * 10) / 10;
        const frame = { c: null, p: [] };
        for (const p of this.world.particles) {
          if (p.fixed) continue;
          if (p.kind === 'core') frame.c = [round(p.x), round(p.y)];
          else frame.p.push([round(p.x), round(p.y)]);
        }
        this.ghostFrames.push(frame);
      }
      if (this.world.brokenThisStep >= 3) this.fx.triggerSlowmo(0.9);
      this.checkWin();
      if (this.level.id !== 'sandbox' && this.runTime > 45) this.finishRun('timeout');
      const anyMotor = this.world.particles.some((p) => p.powered);
      this.sound.setMotorHum(anyMotor);
      this.sound.setCreak(this.world.maxStress, true);
    } else {
      this.sound.setCreak(0, false);
      this.sound.setMotorHum(false);
    }
    this.fx.step(dt);
    for (const p of this.world.particles) {
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > 320) {
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 12) p.trail.shift();
      } else if (p.trail.length > 0) {
        p.trail.shift();
      }
    }
  }

  frame(now) {
    const dt = Math.min(0.1, (now - this.lastNow) / 1000 || 0.016);
    this.lastNow = now;
    this.fps = this.fps * 0.95 + (1 / Math.max(dt, 0.001)) * 0.05;
    const scale = this.fx.slowmo > 0 ? 0.35 : 1;
    this.accumulator += dt * scale;
    let guard = 0;
    while (this.accumulator >= STEP && guard < 5) {
      this.step(STEP);
      this.accumulator -= STEP;
      guard++;
    }
    this.elapsed += dt;
    if (this.shotTrack === 'rover') {
      // Keep the rover centred in the zoomed view: the average wheel
      // position, a touch below centre so the arc has headroom above.
      const wheels = this.world.particles.filter((p) => p.kind === 'motor' || p.kind === 'wheel');
      if (wheels.length > 0) {
        let cx = 0;
        let cy = 0;
        for (const w of wheels) { cx += w.x; cy += w.y; }
        cx /= wheels.length;
        cy /= wheels.length;
        const vw = this.canvas.width / this.renderer.zoom;
        const vh = this.canvas.height / this.renderer.zoom;
        this.renderer.camX = cx - vw / 2;
        this.renderer.camY = cy - vh / 2 - 30;
      }
    } else if (this.shotCam) {
      this.renderer.camX = this.shotCam.x;
      this.renderer.camY = this.shotCam.y;
    } else {
      const focus = this.focusPoint();
      this.renderer.follow(focus.x, focus.y, this.canvas.width, this.canvas.height, this.level.worldWidth);
    }
    this.renderer.draw(this);
    this.hud.refresh();
    requestAnimationFrame((t) => this.frame(t));
  }

  focusPoint() {
    // Ignore anything that fell out of the world, or one lost core drags
    // the camera into the void.
    const pts = this.world.particles.filter((p) => !p.fixed && p.y < 900);
    if (pts.length === 0) return { x: 600, y: 400 };
    let x = 0;
    let y = 0;
    for (const p of pts) {
      x += p.x;
      y += p.y;
    }
    return { x: x / pts.length, y: y / pts.length };
  }

  bindInput() {
    const toWorld = (e) => {
      const r = this.canvas.getBoundingClientRect();
      const z = this.renderer.zoom || 1;
      return {
        x: (e.clientX - r.left) / z + this.renderer.camX,
        y: (e.clientY - r.top) / z + this.renderer.camY,
      };
    };
    this.canvas.addEventListener('mousedown', (e) => {
      this.sound.ensure();
      if (this.mode !== 'build' || this.paused) return;
      const w = toWorld(e);
      if (e.button === 2) {
        this.builder.deleteAt(w.x, w.y);
        this.sound.click();
        return;
      }
      if (e.button !== 0) return;
      const part = this.selectedPartDef;
      if (part.place === 'point') {
        this.builder.placePointPart(part.id, w.x, w.y);
        this.sound.click();
      } else {
        this.builder.dragStart = w;
        this.builder.dragCurrent = w;
      }
    });
    this.canvas.addEventListener('mousemove', (e) => {
      if (!this.builder.dragStart) return;
      this.builder.dragCurrent = toWorld(e);
    });
    window.addEventListener('mouseup', (e) => {
      if (!this.builder.dragStart) return;
      const w = toWorld(e);
      this.builder.placeDragPart(this.selectedPart, this.builder.dragStart.x, this.builder.dragStart.y, w.x, w.y);
      this.builder.dragStart = null;
      this.builder.dragCurrent = null;
      this.sound.click();
    });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (!this.result) this.toggleRun();
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        this.resetRun();
        return;
      }
      if (e.key === 'm' || e.key === 'M') {
        this.toggleMute();
        return;
      }
      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        if (this.result) {
          this.closeResult();
        } else {
          this.togglePause();
        }
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        this.showStress = !this.showStress;
        return;
      }
      if (e.key === 'g' || e.key === 'G') {
        this.toggleGhost();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        this.builder.undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        this.builder.redo();
        return;
      }
      const part = partByKey(e.key);
      if (part) this.selectPart(part.id);
    });
  }

  start() {
    this.lastNow = performance.now();
    this.accumulator = 0;
    const fit = () => {
      const bar = document.getElementById('topbar').offsetHeight + document.getElementById('toolbar-row').offsetHeight;
      this.renderer.resize(window.innerWidth, window.innerHeight - bar - 4);
    };
    fit();
    window.addEventListener('resize', fit);
    requestAnimationFrame((t) => this.frame(t));
  }
}

const canvas = document.getElementById('game-canvas');
const game = new Game(canvas);
window.__game = game;
game.start();
