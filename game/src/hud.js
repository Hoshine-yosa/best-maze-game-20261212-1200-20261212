// The side panel and overlay screens: the counted run made readable.
// Big tabular numbers for time, steps and score; oil as a burning bar;
// tool charges as buttons that work with the mouse as well as the keys.

/** Seconds to m:ss.t, the way the timer and best times read. */
export function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '—';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`;
}

/** Seconds to m:ss for par times. */
export function formatPar(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

export class Hud {
  constructor(callbacks) {
    this.el = {};
    for (const id of [
      'hud-level', 'hud-name', 'objective', 'hud-time', 'hud-par', 'hud-best',
      'hud-steps', 'hud-score', 'hud-embers', 'hud-key', 'oil-fill', 'oil-text',
      'compass-count', 'flare-count', 'dash-fill', 'toast',
      'btn-compass', 'btn-flare', 'btn-pause', 'btn-mute', 'btn-restart',
      'screen-title', 'screen-pause', 'screen-win', 'screen-over',
      'win-title', 'win-stats', 'over-stats', 'level-buttons',
    ]) {
      this.el[id] = document.getElementById(id);
    }
    this.toastTimer = null;
    const bind = (id, action) => {
      document.getElementById(id).addEventListener('click', () => callbacks[action]());
    };
    bind('btn-start', 'start');
    bind('btn-resume', 'resume');
    bind('btn-pause-restart', 'restart');
    bind('btn-next', 'next');
    bind('btn-replay', 'restart');
    bind('btn-retry', 'restart');
    bind('btn-compass', 'compass');
    bind('btn-flare', 'flare');
    bind('btn-pause', 'pause');
    bind('btn-mute', 'mute');
    bind('btn-restart', 'restart');
    this.callbacks = callbacks;
  }

  /** Level shortcut buttons on the title screen. */
  buildLevelButtons(count, names) {
    const box = this.el['level-buttons'];
    box.innerHTML = '';
    for (let level = 1; level <= count; level++) {
      const button = document.createElement('button');
      button.textContent = `${level} · ${names[level - 1]}`;
      button.addEventListener('click', () => this.callbacks.startLevel(level));
      box.appendChild(button);
    }
  }

  showScreen(name) {
    for (const key of ['title', 'pause', 'win', 'over']) {
      this.el[`screen-${key}`].classList.toggle('hidden', key !== name);
    }
  }

  toast(text, ms = 2400) {
    const el = this.el.toast;
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }

  /** Refresh every number from the game state. Cheap enough per frame. */
  update(state) {
    const el = this.el;
    el['hud-level'].textContent = `LEVEL ${state.level}`;
    el['hud-name'].textContent = state.def.name;
    el.objective.textContent = state.objective;
    el['hud-time'].textContent = formatTime(state.time);
    el['hud-par'].textContent = formatPar(state.def.parTime);
    el['hud-best'].textContent = state.bestTime ? formatTime(state.bestTime) : '—';
    el['hud-steps'].textContent = String(state.steps);
    el['hud-score'].textContent = String(Math.max(0, Math.round(state.score)));
    el['hud-embers'].textContent = `${state.embersTaken}/${state.def.embers}`;
    const key = el['hud-key'];
    if (!state.maze.gate) {
      key.textContent = '—';
      key.classList.remove('held');
    } else if (state.hasKey) {
      key.textContent = '🗝 held';
      key.classList.add('held');
    } else if (state.gateOpen) {
      key.textContent = 'open';
      key.classList.add('held');
    } else {
      key.textContent = 'find it';
      key.classList.remove('held');
    }
    const oil = Math.max(0, Math.min(100, state.oil));
    el['oil-fill'].style.width = `${oil}%`;
    el['oil-fill'].classList.toggle('low', oil < 28);
    el['oil-text'].textContent = String(Math.ceil(oil));
    el['compass-count'].textContent = `×${state.compassCharges}`;
    el['flare-count'].textContent = `×${state.flareCharges}`;
    el['btn-compass'].disabled = state.compassCharges <= 0;
    el['btn-flare'].disabled = state.flareCharges <= 0;
    el['dash-fill'].style.width = `${Math.round(state.player.stamina * 100)}%`;
  }

  /** Win screen: the run, counted. Rows are [label, value] pairs. */
  showWin(title, rows) {
    this.el['win-title'].textContent = title;
    this.el['win-stats'].innerHTML = rows
      .map(([label, value, total]) => `<div class="row${total ? ' total' : ''}"><span>${label}</span><b>${value}</b></div>`)
      .join('');
    this.showScreen('win');
  }

  showGameOver(rows) {
    this.el['over-stats'].innerHTML = rows
      .map(([label, value, total]) => `<div class="row${total ? ' total' : ''}"><span>${label}</span><b>${value}</b></div>`)
      .join('');
    this.showScreen('over');
  }
}
