import { api } from '../api.js';
import { icon, mountIcons } from '../icons.js';
import { escapeHtml, formatRelative, confirmDialog, toast } from '../ui.js';

const PRESETS = [
  { minutes: 15, name: 'Quick', note: 'Clear the small stuff' },
  { minutes: 25, name: 'Classic', note: 'One pomodoro' },
  { minutes: 45, name: 'Deep', note: 'Real momentum' },
  { minutes: 60, name: 'Marathon', note: 'Long haul' }
];
const RING_RADIUS = 86;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

// The timer survives closing and reopening the window while the desktop is running.
const session = {
  minutes: 25,
  remaining: 25 * 60,
  running: false,
  endsAt: 0,
  label: ''
};

let instanceTimer = null;

function formatClock(totalSeconds) {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function formatMinutes(total) {
  const value = Math.max(0, Math.round(Number(total) || 0));
  if (value < 60) return `${value} min`;
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
}

function chime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const audio = new AudioCtx();
    const now = audio.currentTime;
    [523.25, 659.25, 783.99].forEach((frequency, index) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, now + index * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.09, now + index * 0.16 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.16 + 0.5);
      osc.connect(gain).connect(audio.destination);
      osc.start(now + index * 0.16);
      osc.stop(now + index * 0.16 + 0.55);
    });
    setTimeout(() => { try { audio.close(); } catch { /* already closed */ } }, 1400);
  } catch { /* audio is a nicety, not a requirement */ }
}

function stopInstanceTimer() {
  if (instanceTimer !== null) {
    clearInterval(instanceTimer);
    instanceTimer = null;
  }
}

export function mount(root, ctx, host) {
  root.innerHTML = `
    <div class="app focus-app">
      <header class="focus-head">
        <p class="eyebrow">DEEP WORK</p>
        <h1>Focus timer</h1>
        <p class="focus-lead">Pick a block, start the clock, and let Thread OS keep score of what you finish.</p>
      </header>

      <div class="focus-presets" role="group" aria-label="Session length">
        ${PRESETS.map((preset) => `<button class="focus-preset" type="button" data-focus-minutes="${preset.minutes}">
          <strong>${preset.minutes}<small>min</small></strong>
          <span>${escapeHtml(preset.name)}</span>
        </button>`).join('')}
      </div>

      <section class="focus-stage">
        <div class="focus-ring-wrap">
          <svg class="focus-ring" viewBox="0 0 200 200" role="img" aria-label="Session progress">
            <circle class="focus-ring-track" cx="100" cy="100" r="${RING_RADIUS}"></circle>
            <circle class="focus-ring-bar" id="focusRingBar" cx="100" cy="100" r="${RING_RADIUS}" stroke-dasharray="${RING_CIRCUMFERENCE.toFixed(2)}" stroke-dashoffset="${RING_CIRCUMFERENCE.toFixed(2)}"></circle>
          </svg>
          <div class="focus-ring-copy">
            <strong id="focusClock" aria-live="off">25:00</strong>
            <span id="focusStatus" data-state="idle">Ready when you are</span>
          </div>
        </div>
        <div class="focus-controls">
          <label class="focus-task" for="focusTask">
            <span>Working on</span>
            <input id="focusTask" type="text" maxlength="60" placeholder="What are you focusing on?" spellcheck="false" autocomplete="off">
          </label>
          <div class="focus-buttons">
            <button class="btn btn-primary focus-toggle" id="focusToggle" type="button">${icon('play')}<span>Start focus</span></button>
            <button class="btn btn-ghost" id="focusReset" type="button" title="Reset timer">${icon('rotate-ccw')}<span>Reset</span></button>
          </div>
          <p class="focus-tip">Space starts or pauses while this window is active. Finished sessions are saved automatically.</p>
        </div>
      </section>

      <section class="focus-stats" aria-label="Focus statistics">
        <div class="focus-stat"><span>Today</span><strong id="focusToday">—</strong></div>
        <div class="focus-stat"><span>All time</span><strong id="focusTotal">—</strong></div>
        <div class="focus-stat"><span>Current block</span><strong id="focusBlock">25 min</strong></div>
      </section>

      <section class="focus-history-wrap">
        <header class="focus-history-head">
          <h2>Recent sessions</h2>
          <button class="icon-btn is-danger" id="focusClearHistory" type="button" aria-label="Clear focus history" title="Clear focus history">${icon('trash')}</button>
        </header>
        <div class="focus-history" id="focusHistory"><p class="focus-history-empty">No sessions yet. Your first finished block will show up here.</p></div>
      </section>
    </div>`;
  mountIcons(root);

  const clockEl = root.querySelector('#focusClock');
  const statusEl = root.querySelector('#focusStatus');
  const ringBar = root.querySelector('#focusRingBar');
  const toggleBtn = root.querySelector('#focusToggle');
  const resetBtn = root.querySelector('#focusReset');
  const taskInput = root.querySelector('#focusTask');
  const todayEl = root.querySelector('#focusToday');
  const totalEl = root.querySelector('#focusTotal');
  const blockEl = root.querySelector('#focusBlock');
  const historyEl = root.querySelector('#focusHistory');
  const clearBtn = root.querySelector('#focusClearHistory');

  taskInput.value = session.label;

  function sync() {
    const totalSeconds = session.minutes * 60;
    const remaining = session.running ? Math.max(0, Math.round((session.endsAt - Date.now()) / 1000)) : session.remaining;
    clockEl.textContent = formatClock(remaining);
    const progress = Math.min(1, Math.max(0, 1 - remaining / totalSeconds));
    ringBar.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - progress));
    root.querySelectorAll('[data-focus-minutes]').forEach((button) => {
      const active = Number(button.dataset.focusMinutes) === session.minutes;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
      button.disabled = session.running;
    });
    const paused = !session.running && session.remaining > 0 && session.remaining < totalSeconds;
    const stage = root.querySelector('.focus-stage');
    stage.classList.toggle('is-running', session.running);
    stage.classList.toggle('is-paused', paused);
    statusEl.dataset.state = session.running ? 'running' : paused ? 'paused' : 'idle';
    statusEl.textContent = session.running ? 'Focusing — stay with it' : paused ? 'Paused — pick it back up' : 'Ready when you are';
    toggleBtn.innerHTML = session.running ? `${icon('pause')}<span>Pause</span>` : `${icon('play')}<span>${paused ? 'Resume focus' : 'Start focus'}</span>`;
    blockEl.textContent = `${session.minutes} min`;
    host.setTitle(session.running ? `Focus · ${formatClock(remaining)}` : 'Focus');
  }

  function ensureTicker() {
    stopInstanceTimer();
    if (session.running) {
      instanceTimer = setInterval(tick, 250);
    }
  }

  function startTickerOnly() {
    stopInstanceTimer();
    instanceTimer = setInterval(tick, 250);
  }

  function tick() {
    if (!session.running) return;
    session.remaining = Math.max(0, Math.round((session.endsAt - Date.now()) / 1000));
    if (session.remaining <= 0) {
      complete();
      return;
    }
    if (root.isConnected) sync();
  }

  async function complete() {
    const finishedMinutes = session.minutes;
    const finishedLabel = session.label.trim() || 'Focus session';
    session.running = false;
    session.remaining = session.minutes * 60;
    session.endsAt = 0;
    stopInstanceTimer();
    chime();
    if (root.isConnected) {
      sync();
      toast(`Focus session complete — ${finishedMinutes} minutes logged. Take a breather.`, { type: 'success', duration: 5200 });
    }
    try {
      await api.addFocus({ minutes: finishedMinutes, label: finishedLabel });
      ctx.refreshWorkspace();
      if (root.isConnected) await loadStats();
    } catch (error) {
      toast(`Could not save the focus session: ${error.message}`, { type: 'error' });
    }
  }

  function toggle() {
    if (session.running) {
      session.remaining = Math.max(1, Math.round((session.endsAt - Date.now()) / 1000));
      session.running = false;
      session.endsAt = 0;
      ensureTicker();
    } else {
      const totalSeconds = session.minutes * 60;
      if (session.remaining <= 0 || session.remaining > totalSeconds) session.remaining = totalSeconds;
      session.endsAt = Date.now() + session.remaining * 1000;
      session.running = true;
      session.label = taskInput.value.trim();
      ensureTicker();
    }
    sync();
  }

  function choosePreset(minutes) {
    if (session.running) return;
    session.minutes = minutes;
    session.remaining = minutes * 60;
    ensureTicker();
    sync();
  }

  function reset() {
    session.running = false;
    session.endsAt = 0;
    session.remaining = session.minutes * 60;
    ensureTicker();
    sync();
  }

  function renderHistory(state) {
    const sessions = state?.sessions || [];
    todayEl.textContent = state ? `${state.todaySessions} session${state.todaySessions === 1 ? '' : 's'} · ${formatMinutes(state.todayMinutes)}` : '—';
    totalEl.textContent = state ? `${state.totalSessions} session${state.totalSessions === 1 ? '' : 's'} · ${formatMinutes(state.totalMinutes)}` : '—';
    clearBtn.disabled = !sessions.length;
    if (!sessions.length) {
      historyEl.innerHTML = '<p class="focus-history-empty">No sessions yet. Your first finished block will show up here.</p>';
      return;
    }
    historyEl.innerHTML = sessions.map((item) => `<div class="focus-history-row">
      <span class="focus-history-badge">${icon('timer')}</span>
      <span class="focus-history-copy"><strong>${escapeHtml(item.label || 'Focus session')}</strong><small>${escapeHtml(formatRelative(item.completedAt))}</small></span>
      <span class="focus-history-min">${Number(item.minutes) || 0} min</span>
    </div>`).join('');
  }

  let statsSeq = 0;
  async function loadStats() {
    const seq = ++statsSeq;
    try {
      const state = await api.focusState();
      if (seq !== statsSeq || !root.isConnected) return;
      renderHistory(state);
    } catch (error) {
      if (!root.isConnected) return;
      historyEl.innerHTML = `<p class="focus-history-empty">Could not load focus history: ${escapeHtml(error.message)}</p>`;
    }
  }

  const onClick = async (event) => {
    const preset = event.target.closest('[data-focus-minutes]');
    if (preset) { choosePreset(Number(preset.dataset.focusMinutes)); return; }
    if (event.target.closest('#focusToggle')) { toggle(); return; }
    if (event.target.closest('#focusReset')) { reset(); return; }
    if (event.target.closest('#focusClearHistory')) {
      if (!session.running && !clearBtn.disabled) {
        const ok = await confirmDialog({
          title: 'Clear focus history?',
          message: 'This removes your saved focus sessions and statistics. The timer itself keeps working.',
          confirmLabel: 'Clear history',
          danger: true,
          iconName: 'trash'
        });
        if (!ok) return;
      }
      try {
        await api.clearFocus();
        ctx.refreshWorkspace();
        await loadStats();
      } catch (error) {
        toast(`Could not clear focus history: ${error.message}`, { type: 'error' });
      }
    }
  };

  const onInput = () => { session.label = taskInput.value; sync(); };

  const onKey = (event) => {
    if (!host.window.classList.contains('is-active')) return;
    if (event.code !== 'Space' && event.key !== ' ') return;
    const target = event.target;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'BUTTON' || target.tagName === 'SELECT')) return;
    event.preventDefault();
    toggle();
  };

  const onVisible = () => { if (root.isConnected) sync(); };
  const onFocusWindow = () => { if (root.isConnected) { sync(); taskInput.focus({ preventScroll: true }); } };

  root.addEventListener('click', onClick);
  taskInput.addEventListener('input', onInput);
  window.addEventListener('keydown', onKey);
  host.window.addEventListener('app:focus', onFocusWindow);
  const poll = setInterval(onVisible, 1000);

  sync();
  if (session.running) { startTickerOnly(); tick(); }
  loadStats();

  return () => {
    stopInstanceTimer();
    clearInterval(poll);
    root.removeEventListener('click', onClick);
    taskInput.removeEventListener('input', onInput);
    window.removeEventListener('keydown', onKey);
    host.window.removeEventListener('app:focus', onFocusWindow);
  };
}
