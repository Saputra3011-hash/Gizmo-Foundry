// Gizmo Foundry HUD: the DOM around the canvas — parts toolbar, level picker,
// run controls, result panel, pause menu and tutorial hints.

import { PARTS } from '../parts/catalog.js';
import { LEVELS } from '../levels/levels.js';
import { bestFor, totalStars } from '../storage/scores.js';

const HINT_OFF_KEY = 'gizmo-foundry-hint-off';

export class Hud {
  constructor(game) {
    this.game = game;
    this.toolbar = document.getElementById('toolbar');
    this.levelSelect = document.getElementById('level-select');
    this.modeLabel = document.getElementById('mode-label');
    this.statsLabel = document.getElementById('stats-label');
    this.hintBar = document.getElementById('hint-bar');
    this.resultPanel = document.getElementById('result-panel');
    this.pauseMenu = document.getElementById('pause-menu');
    // The tutorial hint is dismissed for good once the player says so;
    // it also hides while a run is going, so it never covers a screenshot.
    try {
      this.hintDismissed = localStorage.getItem(HINT_OFF_KEY) === '1';
    } catch {
      this.hintDismissed = false;
    }
    this.buildToolbar();
    this.buildLevelOptions();
    this.bindButtons();
  }

  buildToolbar() {
    for (const part of PARTS) {
      const btn = document.createElement('button');
      btn.className = 'part-btn';
      btn.dataset.part = part.id;
      btn.title = `${part.name} — ${part.hint}`;
      btn.innerHTML = `<span class="key">${part.key}</span><span class="swatch" style="background:${part.color}"></span>${part.short}`;
      btn.addEventListener('click', () => this.game.selectPart(part.id));
      this.toolbar.appendChild(btn);
    }
    this.refreshToolbar();
  }

  buildLevelOptions() {
    for (const level of LEVELS) {
      const opt = document.createElement('option');
      opt.value = level.id;
      this.levelSelect.appendChild(opt);
    }
    this.refreshLevelOptions();
    this.levelSelect.addEventListener('change', () => {
      this.game.loadLevel(this.levelSelect.value);
    });
  }

  /** Level picker shows each level's best stars and par time, so the
   *  time-trial meta-goal is visible before the player even starts.
   *  A level whose best time beats its par also shows a BEAT PAR badge,
   *  so beating par is a visible reward, not just a number. */
  refreshLevelOptions() {
    for (const opt of this.levelSelect.querySelectorAll('option')) {
      const level = LEVELS.find((l) => l.id === opt.value);
      if (!level) continue;
      const best = bestFor(level.id);
      const stars = best ? ` ${'★'.repeat(best.stars)}${'☆'.repeat(3 - best.stars)}` : '';
      const par = level.par ? ` · par ${level.par}s` : '';
      const beat = best && typeof best.time === 'number' && level.par && best.time < level.par
        ? ' · 🏆 BEAT PAR' : '';
      opt.textContent = `${level.name}${stars}${par}${beat}`;
    }
  }

  bindButtons() {
    document.getElementById('btn-run').addEventListener('click', () => this.game.toggleRun());
    document.getElementById('btn-reset').addEventListener('click', () => this.game.resetRun());
    document.getElementById('btn-undo').addEventListener('click', () => this.game.undo());
    document.getElementById('btn-redo').addEventListener('click', () => this.game.redo());
    document.getElementById('btn-example').addEventListener('click', () => this.game.loadExample());
    document.getElementById('btn-mute').addEventListener('click', () => this.game.toggleMute());
    document.getElementById('btn-theme').addEventListener('click', () => this.game.toggleTheme());
    document.getElementById('btn-pause').addEventListener('click', () => this.game.togglePause());
    document.getElementById('btn-ghost').addEventListener('click', () => this.game.toggleGhost());
    document.getElementById('btn-slowmo').addEventListener('click', () => this.game.toggleSlowmo());
    document.getElementById('btn-crate').addEventListener('click', () => this.game.spawnProp('crate'));
    document.getElementById('btn-ball').addEventListener('click', () => this.game.spawnProp('ball'));
    document.getElementById('btn-bomb').addEventListener('click', () => this.game.spawnProp('bomb'));
    document.getElementById('btn-demo').addEventListener('click', () => this.game.startDemolition());
    document.getElementById('btn-continue').addEventListener('click', () => this.game.closeResult());
    document.getElementById('btn-retry').addEventListener('click', () => this.game.retryLevel());
    document.getElementById('btn-next').addEventListener('click', () => this.game.nextLevel());
    document.getElementById('btn-resume').addEventListener('click', () => this.game.togglePause());
    document.getElementById('btn-restart-level').addEventListener('click', () => {
      this.game.togglePause();
      this.game.loadLevel(this.game.level.id);
    });
    document.getElementById('btn-quit-build').addEventListener('click', () => {
      this.game.togglePause();
      this.game.toBuildMode();
    });
    document.getElementById('btn-dismiss-hint').addEventListener('click', () => {
      this.hintDismissed = true;
      try {
        localStorage.setItem(HINT_OFF_KEY, '1');
      } catch { /* storage unavailable */ }
      this.hintBar.classList.add('hidden');
    });
  }

  refreshToolbar() {
    for (const btn of this.toolbar.querySelectorAll('.part-btn')) {
      btn.classList.toggle('active', btn.dataset.part === this.game.selectedPart);
    }
    const part = PARTS.find((p) => p.id === this.game.selectedPart);
    if (part && !this.hintBar.classList.contains('hidden')) {
      this.hintBar.querySelector('.hint-text').textContent = `${part.name}: ${part.hint}`;
    }
  }

  refresh() {
    const g = this.game;
    const demoPct = g.demo ? Math.round(100 * Math.min(1, g.demo.totalBeams > 0 ? g.brokenBeams / g.demo.totalBeams : 0)) : 0;
    this.modeLabel.textContent = g.demo ? `💥 DEMOLITION — ${demoPct}% destroyed — Space to stop`
      : g.mode === 'run' ? (g.slowmo ? 'RUNNING — 0.25× slow-mo — Space to stop' : 'RUNNING — Space to stop')
      : g.mode === 'celebrate' ? '★ Level Complete!'
      : g.paused ? 'PAUSED' : 'BUILD — Space to run';
    this.modeLabel.className = g.mode === 'run' ? 'mode-run' : 'mode-build';
    const parts = g.world.constraints.length;
    const mass = g.world.totalMass().toFixed(0);
    const stress = g.mode === 'run' ? ` · max stress ${Math.round(g.world.maxStress * 100)}%` : '';
    const demoStats = g.demo ? ` · ${g.brokenBeams}/${g.demo.totalBeams} beams broken` : '';
    this.statsLabel.textContent = `${parts} beams · ${mass} kg${stress}${demoStats}`;
    document.getElementById('btn-run').textContent = g.mode === 'run' ? '■ Stop' : '▶ Run';
    // The Demolition Test lives in the Sandbox only.
    document.getElementById('btn-demo').style.display = g.level.id === 'sandbox' ? '' : 'none';
    this.updateSlowmoButton();
    // Total stars across the five challenge levels (max 15).
    const totalEl = document.getElementById('total-stars');
    if (totalEl) totalEl.textContent = `★ ${totalStars()}/15`;
    this.refreshLevelOptions();
    // The hint bar never covers a run (or a screenshot of one), and once
    // dismissed it stays dismissed across sessions.
    this.hintBar.classList.toggle('hidden', g.mode !== 'build' || this.hintDismissed);
  }

  showResult(result) {
    const best = bestFor(this.game.level.id);
    const stars = '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars);
    document.getElementById('result-title').textContent = result.title;
    document.getElementById('result-stars').textContent = stars;
    document.getElementById('result-distance').textContent = `${Math.round(result.distance)} units`;
    document.getElementById('result-mass').textContent = `${Math.round(result.mass)} kg`;
    document.getElementById('result-broken').textContent = `${result.broken} beams`;
    const parEl = document.getElementById('result-par');
    if (parEl) {
      parEl.textContent = this.game.level.par
        ? `${this.game.level.par}s${typeof result.time === 'number' ? ` · you: ${result.time.toFixed(1)}s` : ''}`
        : '—';
    }
    const demoEl = document.getElementById('result-destroyed');
    if (demoEl) {
      demoEl.textContent = result.demoPct != null
        ? `${Math.round(result.demoPct * 100)}% of ${result.demoTotal} beams`
        : '—';
    }
    // BEAT PAR is display only: stars and win logic never change. A win
    // faster than par earns a gold badge in the panel (and the picker),
    // so the tightened pars are a reward to chase, not just numbers.
    const beatEl = document.getElementById('result-beatpar');
    if (beatEl) {
      const beat = result.won && this.game.level.par
        && typeof result.time === 'number' && result.time < this.game.level.par;
      beatEl.classList.toggle('hidden', !beat);
      if (beat) beatEl.textContent = `🏆 BEAT PAR! ${result.time.toFixed(1)}s beats par ${this.game.level.par}s`;
    }
    const bestEl = document.getElementById('result-best');
    if (result.demoPct != null) {
      bestEl.textContent = result.demoRating;
    } else {
      bestEl.textContent = best
        ? `Best: ${'★'.repeat(best.stars)}${'☆'.repeat(3 - best.stars)} · ${Math.round(best.distance)} units${typeof best.time === 'number' ? ` · best time ${best.time.toFixed(1)}s` : ''}`
        : 'First run on this level — saved as your best.';
    }
    document.getElementById('btn-next').style.display = result.won ? '' : 'none';
    this.resultPanel.classList.remove('hidden');
  }

  hideResult() {
    this.resultPanel.classList.add('hidden');
  }

  showPause(show) {
    this.pauseMenu.classList.toggle('hidden', !show);
    if (show) this.updateGhostButton();
  }

  updateGhostButton() {
    document.getElementById('btn-ghost').textContent = this.game.showGhost
      ? '👻 Best ghost: on'
      : '👻 Best ghost: off';
  }

  updateSlowmoButton() {
    document.getElementById('btn-slowmo').textContent = this.game.slowmo
      ? '🐢 Slow-mo: on (0.25×)'
      : '🐢 Slow-mo: off';
  }
}
