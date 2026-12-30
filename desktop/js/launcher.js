import { APPS, LAUNCHER_ORDER, appGlyph } from './config.js';
import { $, $$, escapeHtml, confirmDialog, toast } from './ui.js';

export function initLauncher(ctx) {
  const layer = $('#launcher');
  const panel = layer.querySelector('.launcher-panel');
  const search = $('#launcherSearch');
  const grid = $('#launcherGrid');
  const empty = $('#launcherEmpty');
  const emptyQuery = $('#launcherQuery');
  const sectionTitle = $('#launcherSectionTitle');
  const hint = $('#launcherHint');
  const scrim = $('#launcherScrim');
  const buttons = [$('#launcherBtn'), $('#railBrand')];
  const powerWrap = $('#powerWrap');
  const powerBtn = $('#powerBtn');
  const powerMenu = $('#powerMenu');
  let query = '';
  let filtered = [...LAUNCHER_ORDER];
  let selected = 0;
  let open = false;

  function setExpanded(value) {
    open = value;
    buttons.forEach((button) => button.setAttribute('aria-expanded', String(value)));
  }

  function updateSelection({ scroll = false } = {}) {
    $$('.launcher-item', grid).forEach((item, index) => {
      const active = index === selected;
      item.classList.toggle('is-selected', active);
      item.setAttribute('aria-selected', String(active));
      if (active) {
        search.setAttribute('aria-activedescendant', item.id);
        if (scroll) item.scrollIntoView({ block: 'nearest' });
      }
    });
    if (!filtered.length) search.removeAttribute('aria-activedescendant');
  }

  function renderGrid() {
    const q = query.trim().toLowerCase();
    filtered = LAUNCHER_ORDER.filter((id) => {
      const app = APPS[id];
      return !q || `${app.name} ${app.tagline}`.toLowerCase().includes(q);
    });
    sectionTitle.textContent = q ? 'Search results' : 'All apps';
    hint.textContent = q ? `${filtered.length} app${filtered.length === 1 ? '' : 's'} found` : 'Use ↑ ↓ and Enter';
    if (!filtered.length) {
      grid.innerHTML = '';
      grid.hidden = true;
      empty.hidden = false;
      emptyQuery.textContent = query.trim();
      updateSelection();
      return;
    }
    grid.hidden = false;
    empty.hidden = true;
    grid.innerHTML = filtered.map((id) => {
      const app = APPS[id];
      return `<button class="launcher-item" id="launcherItem-${id}" type="button" role="option" aria-selected="false" data-launch="${id}">
        ${appGlyph(id)}
        <span class="launcher-item-copy"><strong>${escapeHtml(app.name)}</strong><small>${escapeHtml(app.tagline)}</small></span>
      </button>`;
    }).join('');
    selected = Math.min(selected, filtered.length - 1);
    updateSelection();
  }

  function openLauncher() {
    layer.hidden = false;
    setExpanded(true);
    query = '';
    selected = 0;
    search.value = '';
    renderGrid();
    requestAnimationFrame(() => {
      search.focus({ preventScroll: true });
      updateSelection({ scroll: true });
    });
  }

  function closeLauncher({ returnFocus = true } = {}) {
    if (!open) return;
    layer.hidden = true;
    setExpanded(false);
    powerMenu.hidden = true;
    powerBtn.setAttribute('aria-expanded', 'false');
    if (returnFocus) {
      const target = document.activeElement?.closest('.launcher-panel') ? buttons[0] : null;
      if (target) target.focus({ preventScroll: true });
    }
  }

  function toggleLauncher() {
    if (open) closeLauncher(); else openLauncher();
  }

  function launch(appId) {
    if (!APPS[appId]) return;
    closeLauncher({ returnFocus: false });
    ctx.openApp(appId);
  }

  async function runPower(action) {
    powerMenu.hidden = true;
    powerBtn.setAttribute('aria-expanded', 'false');
    if (!window.threadOS?.canPower) return;
    const restart = action === 'restart';
    const ok = await confirmDialog({
      title: restart ? 'Restart Thread OS?' : 'Shut down Thread OS?',
      message: restart
        ? 'Open apps will close and the computer will restart. Saved notes, files, and settings are kept.'
        : 'Open apps will close and the computer will power off. Saved notes, files, and settings are kept.',
      confirmLabel: restart ? 'Restart' : 'Shut down',
      danger: !restart,
      iconName: restart ? 'restart' : 'power'
    });
    if (!ok) return;
    try {
      toast(restart ? 'Restarting Thread OS…' : 'Shutting down Thread OS…', { duration: 5000 });
      await window.threadOS.power(action);
    } catch (error) {
      toast(`The power action failed: ${error.message || 'unknown error'}`, { type: 'error' });
    }
  }

  search.addEventListener('input', () => {
    query = search.value;
    selected = 0;
    renderGrid();
  });

  search.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!filtered.length) return;
      selected = (selected + 1) % filtered.length;
      updateSelection({ scroll: true });
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!filtered.length) return;
      selected = (selected - 1 + filtered.length) % filtered.length;
      updateSelection({ scroll: true });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (filtered[selected]) launch(filtered[selected]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeLauncher();
    } else if (event.key === 'Home') {
      if (!filtered.length) return;
      event.preventDefault();
      selected = 0;
      updateSelection({ scroll: true });
    } else if (event.key === 'End') {
      if (!filtered.length) return;
      event.preventDefault();
      selected = filtered.length - 1;
      updateSelection({ scroll: true });
    }
  });

  grid.addEventListener('click', (event) => {
    const item = event.target.closest('[data-launch]');
    if (item) launch(item.dataset.launch);
  });

  grid.addEventListener('pointerdown', (event) => {
    // Keep focus on the search field so keyboard and mouse stay in sync.
    event.preventDefault();
  });

  scrim.addEventListener('click', () => closeLauncher());
  buttons.forEach((button) => button.addEventListener('click', toggleLauncher));

  powerBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    powerMenu.hidden = !powerMenu.hidden;
    powerBtn.setAttribute('aria-expanded', String(!powerMenu.hidden));
  });
  powerMenu.addEventListener('click', (event) => {
    const item = event.target.closest('[data-power]');
    if (item) runPower(item.dataset.power);
  });
  document.addEventListener('pointerdown', (event) => {
    if (!powerMenu.hidden && !powerWrap.contains(event.target)) {
      powerMenu.hidden = true;
      powerBtn.setAttribute('aria-expanded', 'false');
    }
  });

  if (window.threadOS?.canPower) powerWrap.hidden = false;
  const userLine = $('#launcherUserLine');
  if (userLine) userLine.textContent = window.threadOS?.isElectron ? 'Thread OS session' : 'Local workspace';
  setTimeout(() => {
    const sample = ctx.getSystemState().latest;
    if (sample && userLine) userLine.textContent = `${sample.system.hostname} · local`;
  }, 1500);

  return {
    open: openLauncher,
    close: closeLauncher,
    toggle: toggleLauncher,
    isOpen: () => open
  };
}
