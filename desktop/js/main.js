import { api } from './api.js';
import { APPS, appGlyph, appName } from './config.js';
import { icon, mountIcons } from './icons.js';
import { cpuGraphSvg, sparklineSvg } from './charts.js';
import {
  $, $$, debounce, escapeHtml, formatBytes, formatUptime, clockParts, toast
} from './ui.js';
import { WindowManager } from './window-manager.js';
import * as appModules from './apps/index.js';
import { initHub } from './hub.js';
import { initMascot } from './mascot.js';
import { initLauncher } from './launcher.js';

const state = {
  preferences: null,
  system: { latest: null, history: [], listeners: new Set() },
  booted: false
};
const preferenceListeners = new Set();
const quickDebounce = { fn: null };

const networkLabel = (sample) => {
  const net = sample?.network;
  if (!net || !net.connected) return 'Offline';
  const browserOnline = navigator.onLine !== false;
  if (!browserOnline) return 'No internet';
  return net.defaultRoute ? 'Online' : 'Connected';
};

const ctx = {
  preferences: null,
  openApp,
  showWorkspace,
  recordRecent,
  refreshWorkspace: (...args) => refreshWorkspaceDebounced(...args),
  updatePreferences,
  onPreferencesChange(listener) {
    preferenceListeners.add(listener);
    return () => preferenceListeners.delete(listener);
  },
  getSystemState: () => ({ latest: state.system.latest, history: [...state.system.history] }),
  onSystem(listener) {
    state.system.listeners.add(listener);
    return () => state.system.listeners.delete(listener);
  },
  networkLabel
};

let wm;
let hub;
let mascot;
let launcher;
let quickNoteEl;
let quickNoteCount;
let quickNoteState;
let sideColumn;
let widgetsBtn;

/* ---------- Preferences ---------- */
function applyPreferences(next, { initial = false } = {}) {
  state.preferences = next;
  ctx.preferences = next;
  document.body.dataset.wallpaper = next.wallpaper;
  document.body.dataset.accent = next.accent;
  document.body.classList.toggle('no-motion', !next.animations);
  document.body.classList.toggle('pet-hidden', !next.raccoon.enabled);
  if (initial && quickNoteEl) {
    quickNoteEl.value = next.quickNote || '';
    updateQuickNoteCount();
    setQuickNoteState('saved', 'Saved');
  } else if (quickNoteEl) {
    // The textarea is the source of truth while the user types.
    state.preferences.quickNote = quickNoteEl.value;
    ctx.preferences = state.preferences;
  }
  syncTaskbar();
  for (const listener of preferenceListeners) {
    try { listener(next); } catch (error) { console.error('[threados] preference listener failed', error); }
  }
}

async function updatePreferences(patch) {
  const next = await api.savePreferences(patch);
  applyPreferences(next);
  return next;
}

/* ---------- Quick note ---------- */
function updateQuickNoteCount() {
  if (!quickNoteEl || !quickNoteCount) return;
  quickNoteCount.textContent = `${quickNoteEl.value.length} / 4000`;
}

function setQuickNoteState(stateName, label) {
  if (!quickNoteState) return;
  quickNoteState.dataset.state = stateName;
  const icons = { saved: 'check', saving: 'clock', error: 'alert' };
  quickNoteState.innerHTML = `${icon(icons[stateName] || 'check')}<span>${label}</span>`;
}

async function saveQuickNote(value) {
  if (!state.preferences) return;
  setQuickNoteState('saving', 'Saving…');
  try {
    const saved = await api.savePreferences({ quickNote: value });
    state.preferences.quickNote = saved.quickNote;
    ctx.preferences = state.preferences;
    if (!quickNoteEl || quickNoteEl.value === value) setQuickNoteState('saved', 'Saved');
  } catch (error) {
    if (quickNoteEl && quickNoteEl.value === value) setQuickNoteState('error', 'Not saved');
    toast(`Could not save the quick note: ${error.message}`, { type: 'error' });
  }
}

function initQuickNote() {
  quickNoteEl = $('#quickNote');
  quickNoteCount = $('#quickNoteCount');
  quickNoteState = $('#quickNoteState');
  const save = debounce((value) => saveQuickNote(value), 650);
  quickDebounce.fn = save;
  quickNoteEl.addEventListener('input', () => {
    updateQuickNoteCount();
    setQuickNoteState('saving', 'Saving…');
    save(quickNoteEl.value);
  });
  quickNoteEl.addEventListener('blur', () => {
    if (quickNoteEl.value !== (state.preferences.quickNote ?? '')) save.flush(quickNoteEl.value);
  });
  updateQuickNoteCount();
}

/* ---------- Taskbar + rail state ---------- */
function syncTaskbar() {
  if (!wm || !state.preferences) return;
  const pinnedEl = $('#tbPinned');
  const runningEl = $('#tbRunning');
  const pinned = state.preferences.pinnedApps;
  const activeId = wm.activeId;
  pinnedEl.innerHTML = pinned.map((appId) => {
    const app = APPS[appId];
    const running = wm.has(appId);
    const active = activeId === appId;
    const status = active ? 'active window' : running ? 'open window' : 'pinned app';
    return `<button class="tb-app${running ? ' is-running' : ''}${active ? ' is-active' : ''}" type="button" data-app="${appId}" aria-label="${escapeHtml(app.name)}, ${status}" title="${escapeHtml(app.name)} · ${status}">${appGlyph(appId)}</button>`;
  }).join('');
  const extras = wm.list().filter((win) => !pinned.includes(win.id));
  runningEl.innerHTML = extras.map((win) => `<button class="tb-app${win.active ? ' is-running is-active' : ' is-running'}" type="button" data-app="${win.id}" aria-label="${escapeHtml(win.title)}, ${win.active ? 'active window' : 'open window'}" title="${escapeHtml(win.title)}">${appGlyph(win.id)}<span class="tb-app-label">${escapeHtml(appName(win.id))}</span></button>`).join('');
  $$('.rail-btn[data-app]').forEach((button) => {
    const appId = button.dataset.app;
    const isWorkspace = appId === 'workspace';
    button.classList.toggle('is-open', !isWorkspace && wm.has(appId));
    button.classList.toggle('is-active', isWorkspace ? !activeId : activeId === appId);
  });
}

async function onTaskbarClick(event) {
  const button = event.target.closest('.tb-app[data-app]');
  if (!button) return;
  const appId = button.dataset.app;
  launcher?.close({ returnFocus: false });
  mascot?.closeMenu();
  if (!wm.has(appId)) {
    openApp(appId);
  } else if (wm.isActive(appId)) {
    wm.minimize(appId);
  } else {
    wm.open(appId);
  }
}

/* ---------- App launching and recent items ---------- */
const refreshWorkspaceDebounced = debounce(() => { hub?.refresh(); }, 350);

async function recordRecent(item) {
  try {
    await api.recordRecent(item);
    refreshWorkspaceDebounced();
  } catch (error) {
    console.warn('[threados] Could not record recent item:', error.message);
  }
}

function showWorkspace() {
  launcher?.close({ returnFocus: false });
  mascot?.closeMenu();
  closeWidgets();
  if (wm) {
    for (const win of wm.list()) {
      if (!win.minimized) wm.minimize(win.id);
    }
  }
}

function openApp(appId, options = {}) {
  if (appId === 'workspace') { showWorkspace(); return null; }
  if (!APPS[appId] || !APPS[appId].window) return null;
  const win = wm.open(appId, options);
  if (win) {
    const app = APPS[appId];
    recordRecent({ app: appId, type: 'app', title: app.name, subtitle: app.tagline, path: '' });
  }
  return win;
}

/* ---------- Side widgets drawer ---------- */
function closeWidgets() {
  sideColumn?.classList.remove('is-open');
  widgetsBtn?.setAttribute('aria-expanded', 'false');
  widgetsBtn?.setAttribute('aria-label', 'Show quick notes and system activity');
}
function toggleWidgets() {
  if (!sideColumn) return;
  const open = !sideColumn.classList.contains('is-open');
  sideColumn.classList.toggle('is-open', open);
  widgetsBtn.setAttribute('aria-expanded', String(open));
  widgetsBtn.setAttribute('aria-label', open ? 'Hide quick notes and system activity' : 'Show quick notes and system activity');
}

/* ---------- Clock + system polling ---------- */
function tickClock() {
  const parts = clockParts();
  const map = {
    tbTime: parts.time,
    tbDate: parts.shortDate,
    hubTime: parts.time,
    hubDateLong: parts.longDate,
    hubGreeting: parts.greeting
  };
  for (const [id, value] of Object.entries(map)) {
    const el = document.getElementById(id);
    if (el && el.textContent !== value) el.textContent = value;
  }
}

function renderSystem(sample, history) {
  if (!sample) return;
  const cpu = $('#sideCpu');
  if (cpu) cpu.innerHTML = `${sample.cpu.usage}<small>%</small>`;
  const up = $('#sideUptime');
  if (up) up.textContent = `Up ${formatUptime(sample.system.uptime)}`;
  const graph = $('#sideCpuGraph');
  if (graph) graph.innerHTML = cpuGraphSvg(history, { variant: 'side', windowSize: 48 });
  const ram = $('#sideRam');
  if (ram) ram.textContent = `${sample.memory.percent}%`;
  const meter = $('#sideRamMeter');
  if (meter) {
    meter.setAttribute('aria-valuenow', String(sample.memory.percent));
    const fill = meter.querySelector('span');
    if (fill) fill.style.width = `${sample.memory.percent}%`;
  }
  const ramSub = $('#sideRamSub');
  if (ramSub) ramSub.textContent = `${formatBytes(sample.memory.used)} of ${formatBytes(sample.memory.total)}`;
  const netEl = $('#sideNet');
  const netLabelText = networkLabel(sample);
  if (netEl) netEl.textContent = netLabelText;
  const netPill = $('#netLabel');
  if (netPill) netPill.textContent = netLabelText;
  const dot = $('#netDot');
  if (dot) dot.classList.toggle('is-offline', netLabelText === 'Offline' || netLabelText === 'No internet');
  const host = $('#sideHost');
  if (host) {
    const address = sample.network?.interfaces?.[0];
    host.textContent = address ? `${sample.system.hostname} · ${address.address}` : `${sample.system.hostname} · no network address`;
  }
  const spark = $('#tbSpark');
  if (spark) spark.innerHTML = sparklineSvg(history);
}

let systemFailures = 0;
let systemWarned = false;
async function pollSystem() {
  try {
    const sample = await api.system();
    systemFailures = 0;
    systemWarned = false;
    state.system.latest = sample;
    state.system.history.push(sample.cpu.usage);
    if (state.system.history.length > 48) state.system.history = state.system.history.slice(-48);
    const history = [...state.system.history];
    renderSystem(sample, history);
    for (const listener of state.system.listeners) {
      try { listener(sample, history); } catch (error) { console.error('[threados] system listener failed', error); }
    }
  } catch (error) {
    systemFailures += 1;
    if (systemFailures >= 2 && !systemWarned) {
      systemWarned = true;
      toast('Live system readings stopped. Is the local Thread OS service still running?', { type: 'error', duration: 5000 });
    }
    if (!state.system.latest) {
      const cpu = $('#sideCpu');
      if (cpu) cpu.innerHTML = '—';
      const net = $('#sideNet');
      if (net) net.textContent = 'Unavailable';
      const netPill = $('#netLabel');
      if (netPill) netPill.textContent = 'Offline';
    }
  }
}

/* ---------- Boot ---------- */
function showBootError(error) {
  const boot = $('#boot');
  boot.classList.add('has-error');
  const status = $('#bootStatus');
  if (status) status.textContent = 'Thread OS could not start';
  const tag = boot.querySelector('.boot-tag');
  if (tag) tag.textContent = error.message || 'The local service did not answer.';
  if (!boot.querySelector('#bootRetry')) {
    const button = document.createElement('button');
    button.id = 'bootRetry';
    button.type = 'button';
    button.className = 'btn btn-primary';
    button.style.marginTop = '18px';
    button.innerHTML = `${icon('refresh')}Try again`;
    button.addEventListener('click', () => window.location.reload());
    boot.querySelector('.boot-inner').appendChild(button);
  }
}

function finishBoot(startedAt) {
  const boot = $('#boot');
  const minimum = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 200 : 1250;
  const wait = Math.max(0, minimum - (performance.now() - startedAt));
  setTimeout(() => {
    boot.classList.add('is-done');
    document.body.classList.remove('booting');
    document.body.setAttribute('aria-busy', 'false');
    state.booted = true;
    setTimeout(() => boot.remove(), 800);
  }, wait);
}

async function start() {
  const startedAt = performance.now();
  mountIcons(document);

  let health;
  let preferences;
  try {
    const status = $('#bootStatus');
    const [healthResult, preferencesResult] = await Promise.all([api.health(), api.preferences()]);
    health = healthResult;
    preferences = preferencesResult;
    if (status) status.textContent = 'Preparing your desktop';
    document.title = `Thread OS${health?.version ? ` ${health.version}` : ''}`;
  } catch (error) {
    showBootError(error);
    return;
  }

  try {
    // Initial paint of preferences happens before the desktop appears.
    quickNoteEl = $('#quickNote');
    initQuickNote();
    applyPreferences(preferences, { initial: true });
    sideColumn = $('#sideColumn');
    widgetsBtn = $('#tbWidgets');
  } catch (error) {
    console.error('[threados] Preference setup failed', error);
    showBootError(new Error('The saved preferences could not be applied.'));
    return;
  }

  wm = new WindowManager({
    layer: $('#windowLayer'),
    template: $('#tpl-window'),
    modules: appModules,
    ctx,
    onChange: () => { syncTaskbar(); }
  });
  window.threadOSWM = wm; // Useful for diagnostics and the automated UI test.

  // Clicking a window body should not hide the side widgets drawer by accident.
  sideColumn.addEventListener('pointerdown', (event) => event.stopPropagation());

  syncTaskbar();
  hub = initHub(ctx);
  mascot = initMascot(ctx);
  launcher = initLauncher(ctx);

  $('.taskbar').addEventListener('click', onTaskbarClick);
  $('#tbStatus').addEventListener('click', () => openApp('monitor'));
  widgetsBtn.addEventListener('click', (event) => { event.stopPropagation(); toggleWidgets(); });
  $$('.rail-btn[data-app]').forEach((button) => {
    button.addEventListener('click', () => {
      launcher.close({ returnFocus: false });
      mascot.closeMenu();
      const appId = button.dataset.app;
      if (appId === 'workspace') showWorkspace();
      else openApp(appId);
    });
  });
  document.addEventListener('pointerdown', (event) => {
    if (!sideColumn.classList.contains('is-open')) return;
    if (sideColumn.contains(event.target) || widgetsBtn.contains(event.target)) return;
    closeWidgets();
  });

  document.addEventListener('keydown', (event) => {
    if (document.querySelector('.modal-scrim')) return;
    if (event.altKey && (event.code === 'Space' || event.key === ' ')) {
      event.preventDefault();
      launcher.toggle();
      return;
    }
    if (event.altKey && event.key === 'Tab') {
      event.preventDefault();
      launcher.close({ returnFocus: false });
      mascot.closeMenu();
      wm.focusNext();
      return;
    }
    if (event.key === 'Escape') {
      if (launcher.isOpen()) { event.preventDefault(); launcher.close(); return; }
      if (!$('#raccoonMenu').hidden) { mascot.closeMenu(); $('#raccoon')?.focus({ preventScroll: true }); return; }
      if (sideColumn.classList.contains('is-open')) closeWidgets();
    }
  });

  window.addEventListener('online', pollSystem);
  window.addEventListener('offline', pollSystem);
  window.addEventListener('beforeunload', () => {
    if (quickDebounce.fn && quickNoteEl && quickNoteEl.value !== (state.preferences?.quickNote ?? '')) {
      quickDebounce.fn.flush(quickNoteEl.value);
    }
  });

  tickClock();
  setInterval(tickClock, 1000);
  pollSystem();
  setInterval(() => { if (!document.hidden) pollSystem(); }, 2000);

  const status = $('#bootStatus');
  if (status) status.textContent = 'Almost there';
  finishBoot(startedAt);
}

start();
