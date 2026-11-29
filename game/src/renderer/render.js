// Gizmo Foundry renderer: everything the player sees on the canvas.
// Beams are painted by the stress heatmap (blue -> yellow -> red); the sky,
// hills and grid parallax behind the world; camera follows the build.

export function stressColor(stress) {
  const t = Math.max(0, Math.min(1, stress));
  if (t < 0.5) {
    const u = t / 0.5;
    return `rgb(${Math.round(70 + 185 * u)}, ${Math.round(140 + 75 * u)}, ${Math.round(220 - 180 * u)})`;
  }
  const u = (t - 0.5) / 0.5;
  return `rgb(${Math.round(255)}, ${Math.round(215 - 165 * u)}, ${Math.round(40 - 40 * u)})`;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camX = 0;
    this.camY = 0;
    // World-to-screen scale. Normal play is 1; the flight screenshot zooms
    // onto the rover so the contraption fills the frame.
    this.zoom = 1;
    this.theme = 'day';
    this.showGrid = true;
  }

  resize(w, h) {
    this.canvas.width = w;
    this.canvas.height = h;
  }

  follow(focusX, focusY, viewW, viewH, worldW) {
    const tx = Math.max(0, Math.min(worldW - viewW, focusX - viewW * 0.45));
    const ty = Math.max(-140, Math.min(220, focusY - viewH * 0.55));
    // Snap when the focus jumps far (a vehicle driving off a cliff), or the
    // camera lags a full second behind a fast fall.
    if (Math.abs(tx - this.camX) > 350 || Math.abs(ty - this.camY) > 300) {
      this.camX = tx;
      this.camY = ty;
      return;
    }
    this.camX += (tx - this.camX) * 0.12;
    this.camY += (ty - this.camY) * 0.12;
  }

  draw(game) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const shakeX = game.fx.shake > 0 ? (Math.random() - 0.5) * game.fx.shake : 0;
    const shakeY = game.fx.shake > 0 ? (Math.random() - 0.5) * game.fx.shake : 0;
    const ox = -this.camX + shakeX;

    this.drawSky(ctx, W, H);
    this.drawHills(ctx, W, H, ox);
    // World space, scaled about the centre of the view: at zoom 1 this is
    // exactly the old translate(-camX, -camY); at zoom z the visible world
    // window is W/z by H/z with its top-left corner at (camX, camY).
    const z = this.zoom || 1;
    const vw = W / z;
    const vh = H / z;
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(z, z);
    ctx.translate(-(this.camX + vw / 2) + shakeX, -(this.camY + vh / 2) + shakeY);
    if (this.showGrid && game.mode === 'build') this.drawGrid(ctx, W, H);
    this.drawLevelMarks(ctx, game);
    this.drawStatics(ctx, game);
    this.drawTrails(ctx, game);
    this.drawConstraints(ctx, game);
    this.drawParticles(ctx, game);
    this.drawTargetLabels(ctx, game);
    this.drawEffects(ctx, game);
    this.drawBestGhost(ctx, game);
    this.drawGhost(ctx, game);
    ctx.restore();
    this.drawVignette(ctx, W, H);
  }

  drawSky(ctx, W, H) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    if (this.theme === 'dusk') {
      g.addColorStop(0, '#2b3a67');
      g.addColorStop(0.55, '#c96f4a');
      g.addColorStop(1, '#f2b25c');
    } else {
      g.addColorStop(0, '#7ec3ee');
      g.addColorStop(0.6, '#bfe3f7');
      g.addColorStop(1, '#e8f4d8');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = this.theme === 'dusk' ? 'rgba(255,214,140,0.9)' : 'rgba(255,246,200,0.95)';
    ctx.beginPath();
    ctx.arc(W - 150, 90, 34, 0, Math.PI * 2);
    ctx.fill();
  }

  drawHills(ctx, W, H, ox) {
    const layers = [
      { factor: 0.25, color: this.theme === 'dusk' ? '#4a4a72' : '#8ec8a0', base: H * 0.78, amp: 46 },
      { factor: 0.5, color: this.theme === 'dusk' ? '#3a3a5c' : '#6fb184', base: H * 0.86, amp: 60 },
    ];
    for (const layer of layers) {
      ctx.fillStyle = layer.color;
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 16) {
        const wx = x + ox * layer.factor;
        const y = layer.base + Math.sin(wx * 0.004) * layer.amp + Math.sin(wx * 0.0013) * 30;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawGrid(ctx, W, H) {
    const vw = W / this.zoom;
    const vh = H / this.zoom;
    const x0 = Math.floor(this.camX / 20) * 20;
    const y0 = Math.floor(this.camY / 20) * 20;
    ctx.strokeStyle = 'rgba(40,60,90,0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = x0; x < this.camX + vw + 20; x += 20) {
      ctx.moveTo(x, this.camY - 20);
      ctx.lineTo(x, this.camY + vh + 20);
    }
    for (let y = y0; y < this.camY + vh + 20; y += 20) {
      ctx.moveTo(this.camX - 20, y);
      ctx.lineTo(this.camX + vw + 20, y);
    }
    ctx.stroke();
  }

  drawLevelMarks(ctx, game) {
    const level = game.level;
    if (level.target) {
      const t = level.target;
      const pulse = 0.5 + 0.5 * Math.sin(game.elapsed * 3);
      ctx.save();
      ctx.globalAlpha = 0.25 + 0.2 * pulse;
      ctx.fillStyle = '#ffd94d';
      ctx.fillRect(t.x, t.y, t.w, t.h);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#e8a91c';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(t.x, t.y, t.w, t.h);
      ctx.setLineDash([]);
      ctx.restore();
    }
    if (level.spawnZone && game.mode === 'build') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.strokeRect(level.spawnZone.x, level.spawnZone.y, level.spawnZone.w, level.spawnZone.h);
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BUILD ZONE', level.spawnZone.x + level.spawnZone.w / 2, level.spawnZone.y - 8);
      ctx.restore();
    }
  }

  /** The TARGET label is drawn last, over beams and weights, on a dark
   *  pill so it stays readable: in v4 the tower top and the shelter
   *  weight covered it ("ARGET", "TA…T"). */
  drawTargetLabels(ctx, game) {
    const level = game.level;
    if (!level.target) return;
    const t = level.target;
    ctx.save();
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = 'TARGET';
    const w = ctx.measureText(label).width + 18;
    const cx = t.x + t.w / 2;
    const cy = t.y - 12;
    ctx.fillStyle = 'rgba(28,35,51,0.85)';
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, cy - 11, w, 22, 11);
    ctx.fill();
    ctx.strokeStyle = '#e8a91c';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffd94d';
    ctx.fillText(label, cx, cy + 1);
    ctx.restore();
  }

  drawStatics(ctx, game) {
    for (const s of game.world.statics) {
      ctx.save();
      if (s.kind === 'ground') {
        ctx.strokeStyle = '#5d4630';
        ctx.lineWidth = 14;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.x1, s.y1);
        ctx.lineTo(s.x2, s.y2);
        ctx.stroke();
        ctx.strokeStyle = '#7fae62';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(s.x1, s.y1 - 7);
        ctx.lineTo(s.x2, s.y2 - 7);
        ctx.stroke();
      } else if (s.kind === 'platform') {
        ctx.fillStyle = '#8a6f4d';
        ctx.strokeStyle = '#5d4630';
        ctx.lineWidth = 3;
        const w = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
        const a = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
        ctx.translate(s.x1, s.y1);
        ctx.rotate(a);
        ctx.fillRect(0, -6, w, 12);
        ctx.strokeRect(0, -6, w, 12);
      } else if (s.kind === 'wall') {
        ctx.strokeStyle = '#6b5a49';
        ctx.lineWidth = 12;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.x1, s.y1);
        ctx.lineTo(s.x2, s.y2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawTrails(ctx, game) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const p of game.world.particles) {
      if (p.trail.length < 2) continue;
      const speed = Math.hypot(p.vx, p.vy);
      if (speed < 320) continue;
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.trail[0].x, p.trail[0].y);
      for (const t of p.trail) ctx.lineTo(t.x, t.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawConstraints(ctx, game) {
    for (const c of game.world.constraints) {
      if (c.broken) continue;
      const a = c.a;
      const b = c.b;
      if (c.kind === 'spring') {
        this.drawSpring(ctx, a, b);
        continue;
      }
      if (c.kind === 'hinge') {
        ctx.fillStyle = '#7fb3d5';
        ctx.beginPath();
        ctx.arc(a.x, a.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2c4a63';
        ctx.beginPath();
        ctx.arc(a.x, a.y, 3, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      if (c.kind === 'link') {
        ctx.strokeStyle = 'rgba(60,50,40,0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        continue;
      }
      const heat = game.mode === 'run' || game.showStress ? c.stress : 0;
      const width = c.material === 'steel' ? 7 : 9;
      ctx.strokeStyle = heat > 0.02 ? stressColor(heat) : (c.material === 'steel' ? '#8fa3b5' : '#b07a3e');
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.strokeStyle = c.material === 'steel' ? '#5d7080' : '#7d5426';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      if (heat > 0.65) {
        ctx.fillStyle = 'rgba(255,80,30,0.85)';
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        ctx.beginPath();
        ctx.arc(mx, my, 3 + Math.random() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawSpring(ctx, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const coils = 7;
    ctx.strokeStyle = '#c9a227';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    for (let i = 1; i < coils; i++) {
      const t = i / coils;
      const off = (i % 2 === 0 ? 1 : -1) * 8;
      ctx.lineTo(a.x + dx * t + nx * off, a.y + dy * t + ny * off);
    }
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  drawParticles(ctx, game) {
    for (const p of game.world.particles) {
      if (p.kind === 'core') {
        const pulse = 0.6 + 0.4 * Math.sin(game.elapsed * 4);
        ctx.save();
        ctx.globalAlpha = 0.35 * pulse;
        ctx.fillStyle = '#ffe066';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#ffd94d';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff3b0';
        ctx.beginPath();
        ctx.arc(p.x - 4, p.y - 4, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }
      if (p.kind === 'wheel' || p.kind === 'motor') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = p.kind === 'motor' ? '#d97b2b' : '#3a3f47';
        ctx.beginPath();
        ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#c8ccd2';
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
        const spin = game.elapsed * (p.powered ? 6 : 2) * (p.vx >= 0 ? 1 : -1);
        ctx.strokeStyle = '#23262c';
        ctx.lineWidth = 3;
        for (let i = 0; i < 3; i++) {
          const a = spin + (i * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * p.radius * 0.9, Math.sin(a) * p.radius * 0.9);
          ctx.stroke();
        }
        ctx.restore();
        continue;
      }
      if (p.kind === 'thruster') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = '#d94f30';
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(9, 8);
        ctx.lineTo(-9, 8);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f2f2f2';
        ctx.beginPath();
        ctx.arc(0, 2, 4, 0, Math.PI * 2);
        ctx.fill();
        if (game.mode === 'run') {
          const fl = 14 + Math.random() * 16;
          const grad = ctx.createLinearGradient(0, 8, 0, 8 + fl);
          grad.addColorStop(0, '#ffe066');
          grad.addColorStop(0.5, '#ff8c1a');
          grad.addColorStop(1, 'rgba(255,60,20,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(-6, 8);
          ctx.lineTo(6, 8);
          ctx.lineTo(0, 8 + fl);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
        continue;
      }
      if (p.kind === 'balloon') {
        ctx.save();
        ctx.strokeStyle = 'rgba(60,50,40,0.8)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y + 16);
        ctx.lineTo(p.x, p.y + 34);
        ctx.stroke();
        const wob = Math.sin(game.elapsed * 2 + p.id) * 2;
        ctx.fillStyle = '#e35d8f';
        ctx.beginPath();
        ctx.ellipse(p.x + wob, p.y, 18, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath();
        ctx.ellipse(p.x + wob - 6, p.y - 8, 5, 8, -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }
      if (p.kind === 'weight') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = '#5b6470';
        ctx.beginPath();
        ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#3a4048';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = '#c8ccd2';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${Math.round(p.mass)} kg`, 0, 0);
        ctx.restore();
        continue;
      }
      if (p.kind === 'anchor') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = '#9aa5b1';
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#4d565e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-5, -5);
        ctx.lineTo(5, 5);
        ctx.moveTo(5, -5);
        ctx.lineTo(-5, 5);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      if (p.kind === 'bomb') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = '#22242a';
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffcf4d';
        ctx.beginPath();
        ctx.arc(0, 0, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }
      if (p.kind === 'crate') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = '#c08a4a';
        ctx.fillRect(-11, -11, 22, 22);
        ctx.strokeStyle = '#7d5426';
        ctx.lineWidth = 2;
        ctx.strokeRect(-11, -11, 22, 22);
        ctx.beginPath();
        ctx.moveTo(-11, -11);
        ctx.lineTo(11, 11);
        ctx.moveTo(11, -11);
        ctx.lineTo(-11, 11);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      ctx.fillStyle = p.fixed ? '#9aa5b1' : '#efe6d4';
      ctx.strokeStyle = '#6b5a49';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(5, p.radius), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  drawEffects(ctx, game) {
    for (const it of game.fx.items) {
      const alpha = Math.max(0, it.life / it.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (it.kind === 'splinter') {
        ctx.translate(it.x, it.y);
        ctx.rotate(it.angle);
        ctx.fillStyle = it.color;
        ctx.fillRect(-it.size / 2, -1.5, it.size, 3);
      } else if (it.kind === 'dust') {
        ctx.fillStyle = it.color;
        ctx.beginPath();
        ctx.arc(it.x, it.y, it.size * (1 - alpha * 0.5), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = it.color;
        ctx.beginPath();
        ctx.arc(it.x, it.y, it.size * alpha, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /** The best run's path, replayed translucently under the live run: the
   *  core glows gold, the rest of the contraption is pale dots, one frame
   *  per 0.1 s of run time. Only while running, only with a saved ghost. */
  drawBestGhost(ctx, game) {
    if (!game.showGhost || game.mode !== 'run') return;
    const frames = game.bestGhost;
    if (!frames || frames.length === 0) return;
    const frame = frames[Math.min(frames.length - 1, Math.floor(game.runTime / 0.1))];
    if (!frame) return;
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    for (const [x, y] of frame.p) {
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (frame.c) {
      ctx.fillStyle = 'rgba(255, 217, 77, 0.55)';
      ctx.beginPath();
      ctx.arc(frame.c[0], frame.c[1], 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawGhost(ctx, game) {
    const b = game.builder;
    if (game.mode !== 'build' || !b.dragStart || !b.dragCurrent) return;
    const part = game.selectedPartDef;
    const x1 = b.dragStart.x;
    const y1 = b.dragStart.y;
    const x2 = b.dragCurrent.x;
    const y2 = b.dragCurrent.y;
    ctx.save();
    ctx.globalAlpha = 0.55;
    if (part.place === 'drag') {
      ctx.strokeStyle = part.color;
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.strokeStyle = part.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x2, y2, part.radius ?? 14, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x1, y1, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawVignette(ctx, W, H) {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(20,20,40,0.22)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
}
