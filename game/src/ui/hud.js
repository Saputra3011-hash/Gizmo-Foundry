// Gizmo Foundry HUD: the DOM around the canvas — parts toolbar, level picker,
// run controls, result panel, pause menu and tutorial hints.

import { PARTS } from '../parts/catalog.js';
import { LEVELS } from '../levels/levels.js';
import { bestFor } from '../storage/scores.js';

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
      opt.textContent = level.name;
      this.levelSelect.appendChild(opt);
    }
    this.levelSelect.addEventListener('change', () => {
      this.game.loadLevel(this.levelSelect.value);
    });
  }

  bindButtons() {
    document.getElementById('btn-run').addEventListener('click', () => this.game.toggleRun());
    document.getElementById('btn-reset').addEventListener('click', () => this.game.resetRun());
    document.getElementById('btn-undo').addEventListener('click', () => this.game.builder.undo());
    document.getElementById('btn-redo').addEventListener('click', () => this.game.builder.redo());
    document.getElementById('btn-example').addEventListener('click', () => this.game.loadExample());
    document.getElementById('btn-mute').addEventListener('click', () => this.game.toggleMute());
    document.getElementById('btn-theme').addEventListener('click', () => this.game.toggleTheme());
    document.getElementById('btn-pause').addEventListener('click', () => this.game.togglePause());
    document.getElementById('btn-ghost').addEventListener('click', () => this.game.toggleGhost());
    document.getElementById('btn-crate').addEventListener('click', () => this.game.spawnProp('crate'));
    document.getElementById('btn-ball').addEventListener('click', () => this.game.spawnProp('ball'));
    document.getElementById('btn-bomb').addEventListener('click', () => this.game.spawnProp('bomb'));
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
    this.modeLabel.textContent = g.mode === 'run' ? 'RUNNING — Space to stop' : g.paused ? 'PAUSED' : 'BUILD — Space to run';
    this.modeLabel.className = g.mode === 'run' ? 'mode-run' : 'mode-build';
    const parts = g.world.constraints.length;
    const mass = g.world.totalMass().toFixed(0);
    const stress = g.mode === 'run' ? ` · max stress ${Math.round(g.world.maxStress * 100)}%` : '';
    this.statsLabel.textContent = `${parts} beams · ${mass} kg${stress}`;
    document.getElementById('btn-run').textContent = g.mode === 'run' ? '■ Stop' : '▶ Run';
  }

  showResult(result) {
    const best = bestFor(this.game.level.id);
    const stars = '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars);
    document.getElementById('result-title').textContent = result.title;
    document.getElementById('result-stars').textContent = stars;
    document.getElementById('result-distance').textContent = `${Math.round(result.distance)} m`;
    document.getElementById('result-mass').textContent = `${Math.round(result.mass)} kg`;
    document.getElementById('result-broken').textContent = `${result.broken} beams`;
    document.getElementById('result-best').textContent = best
      ? `Best: ${'★'.repeat(best.stars)}${'☆'.repeat(3 - best.stars)} · ${Math.round(best.distance)} m`
      : 'First run on this level — saved as your best.';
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
}
