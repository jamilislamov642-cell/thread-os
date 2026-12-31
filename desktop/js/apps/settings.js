import { icon } from '../icons.js';
import { ACCENTS, WALLPAPERS, PINNABLE_APPS, appGlyph, appName } from '../config.js';
import { escapeHtml, formatBytes, formatUptime, toast } from '../ui.js';

export function mount(root, ctx) {
  root.innerHTML = `
    <div class="app settings-app">
      <nav class="settings-nav" aria-label="Settings sections">
        <button class="settings-tab is-active" type="button" data-stab="appearance">${icon('sparkles')}<span>Appearance</span></button>
        <button class="settings-tab" type="button" data-stab="pet">${icon('paw')}<span>Riff</span></button>
        <button class="settings-tab" type="button" data-stab="taskbar">${icon('layers')}<span>Taskbar</span></button>
        <button class="settings-tab" type="button" data-stab="system">${icon('info')}<span>System</span></button>
        <p class="settings-nav-note">Changes save automatically to this computer.</p>
      </nav>
      <section class="settings-content" id="settingsContent">
        <div data-spane="appearance">
          <h2>Appearance</h2>
          <p class="settings-lead">Set the mood of your desktop. Every change applies right away.</p>
          <div class="set-group">
            <h3>Wallpaper</h3>
            <p>Six calm, dark backdrops drawn for Thread OS — pick the mood.</p>
            <div class="wallpaper-grid">
              ${WALLPAPERS.map((item) => `<button class="wallpaper-option" type="button" data-wallpaper-choice="${item.id}" aria-pressed="false"><span class="swatch"></span><span class="swatch-label">${item.name}</span></button>`).join('')}
            </div>
          </div>
          <div class="set-group">
            <h3>Accent colour</h3>
            <p>Used for highlights, links, buttons, and the live graphs.</p>
            <div class="accent-row">
              ${ACCENTS.map((item) => `<button class="accent-choice" type="button" data-accent-choice="${item.id}" aria-label="${item.name} accent" title="${item.name}" aria-pressed="false"></button>`).join('')}
            </div>
          </div>
          <div class="set-group">
            <h3>Motion</h3>
            <div class="set-row">
              <div class="set-row-copy"><strong>Desktop animations</strong><small>Window transitions, floating Riff, and gentle glow effects.</small></div>
              <button class="switch" id="setAnimations" type="button" role="switch" aria-checked="true" aria-label="Desktop animations"></button>
            </div>
          </div>
          <div class="settings-save-note">${icon('check-circle')}Saved to preferences.json on this computer</div>
        </div>

        <div data-spane="pet" hidden>
          <h2>Riff, your desktop buddy</h2>
          <p class="settings-lead">A small raccoon who floats nearby and keeps your favorite apps close.</p>
          <div class="set-group">
            <div class="pet-setting-grid">
              <div class="pet-mini"><img src="/assets/raccoon.svg" alt="Riff the raccoon"><span>Riff</span></div>
              <div>
                <div class="set-row" style="border-top:0;padding-top:0">
                  <div class="set-row-copy"><strong>Show Riff on the desktop</strong><small>Turn Riff off to keep the desktop quiet. You can bring Riff back here or from the left rail.</small></div>
                  <button class="switch" id="setPetEnabled" type="button" role="switch" aria-checked="true" aria-label="Show Riff on the desktop"></button>
                </div>
              </div>
            </div>
          </div>
          <div class="set-group">
            <h3>Position</h3>
            <p>Drag Riff anywhere on the desktop, or fine-tune the spot here. The position is saved.</p>
            <div class="range-row"><label for="setPetX">X</label><input id="setPetX" type="range" min="6" max="94" step="0.5" value="88.5"><output id="setPetXOut" for="setPetX">88.5</output></div>
            <div class="range-row" style="margin-top:10px"><label for="setPetY">Y</label><input id="setPetY" type="range" min="12" max="90" step="0.5" value="80"><output id="setPetYOut" for="setPetY">80</output></div>
            <div style="margin-top:12px"><button class="btn btn-ghost btn-small" id="setPetReset" type="button">${icon('restart')}Reset to bottom right</button></div>
          </div>
          <div class="set-group">
            <h3>Quick access</h3>
            <p>Click Riff to open shortcuts for Google, Browser, Files, Notes, Calculator, Settings, and System Monitor.</p>
          </div>
        </div>

        <div data-spane="taskbar" hidden>
          <h2>Taskbar</h2>
          <p class="settings-lead">Choose which apps are pinned, and in what order they sit on the taskbar.</p>
          <div class="set-group">
            <h3>Pinned apps</h3>
            <p>Use the arrows to reorder pinned apps. Use the switch to pin or unpin.</p>
            <div class="pin-list" id="pinList"></div>
          </div>
        </div>

        <div data-spane="system" hidden>
          <h2>System</h2>
          <p class="settings-lead">What Thread OS is running on, and where your things are kept.</p>
          <div class="set-group">
            <h3>This computer</h3>
            <div class="settings-facts" id="settingsFacts"></div>
          </div>
          <div class="set-group">
            <h3>Local storage</h3>
            <p>Your preferences, notes, and files never leave this computer.</p>
            <div class="path-box" id="settingsPaths">Loading storage paths…</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:11px">
              <button class="btn btn-primary btn-small" type="button" id="settingsOpenFiles">${icon('folder')}Open Files</button>
              <button class="btn btn-ghost btn-small" type="button" id="settingsOpenMonitor">${icon('monitor')}Open System Monitor</button>
            </div>
          </div>
          <div class="settings-save-note">${icon('info')}Hardware support comes from the Linux foundation underneath Thread Desktop.</div>
        </div>
      </section>
    </div>`;

  const content = root.querySelector('#settingsContent');
  const nav = root.querySelector('.settings-nav');
  const pinList = root.querySelector('#pinList');
  const factsEl = root.querySelector('#settingsFacts');
  const pathsEl = root.querySelector('#settingsPaths');
  let prefs = structuredClone(ctx.preferences);
  let activeTab = 'appearance';

  function syncControls() {
    content.querySelectorAll('[data-wallpaper-choice]').forEach((button) => {
      const active = button.dataset.wallpaperChoice === prefs.wallpaper;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    content.querySelectorAll('[data-accent-choice]').forEach((button) => {
      const active = button.dataset.accentChoice === prefs.accent;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    const anim = root.querySelector('#setAnimations');
    if (anim) anim.setAttribute('aria-checked', String(prefs.animations));
    const petSwitch = root.querySelector('#setPetEnabled');
    if (petSwitch) petSwitch.setAttribute('aria-checked', String(prefs.raccoon.enabled));
    const x = root.querySelector('#setPetX');
    const y = root.querySelector('#setPetY');
    if (x) x.value = String(prefs.raccoon.x);
    if (y) y.value = String(prefs.raccoon.y);
    const xo = root.querySelector('#setPetXOut');
    const yo = root.querySelector('#setPetYOut');
    if (xo) xo.textContent = Number(prefs.raccoon.x).toFixed(1);
    if (yo) yo.textContent = Number(prefs.raccoon.y).toFixed(1);

    const ordered = [...prefs.pinnedApps, ...PINNABLE_APPS.filter((id) => !prefs.pinnedApps.includes(id))];
    pinList.innerHTML = ordered.map((id) => {
      const pinned = prefs.pinnedApps.includes(id);
      const index = prefs.pinnedApps.indexOf(id);
      return `<div class="pin-row${pinned ? '' : ' is-off'}" data-pin-row="${id}">
        ${appGlyph(id)}
        <span class="pin-row-name">${escapeHtml(appName(id))}</span>
        <div class="pin-order">
          <button class="icon-btn" type="button" data-pin-move="up" data-app-id="${id}" aria-label="Move ${escapeHtml(appName(id))} up" title="Move up" ${!pinned || index === 0 ? 'disabled' : ''}>${icon('chevron-up')}</button>
          <button class="icon-btn" type="button" data-pin-move="down" data-app-id="${id}" aria-label="Move ${escapeHtml(appName(id))} down" title="Move down" ${!pinned || index === prefs.pinnedApps.length - 1 ? 'disabled' : ''}>${icon('chevron-down')}</button>
        </div>
        <button class="switch switch-small" type="button" role="switch" aria-checked="${pinned}" aria-label="Pin ${escapeHtml(appName(id))} to the taskbar" data-pin-toggle="${id}"></button>
      </div>`;
    }).join('');
  }

  function renderSystem(sample) {
    if (!sample || !factsEl) return;
    const facts = [
      ['Thread OS', `Version ${sample.version || '1.0.0'}`],
      ['Operating system', sample.system.osName],
      ['Architecture', sample.system.arch],
      ['Hostname', sample.system.hostname],
      ['Processor', sample.cpu.model],
      ['Memory', `${formatBytes(sample.memory.total)} (${formatBytes(sample.memory.used)} in use)`],
      ['Kernel', sample.system.release],
      ['Desktop session', `Up ${formatUptime(sample.system.appUptime)}`]
    ];
    factsEl.innerHTML = facts.map(([label, value]) => `<div class="settings-fact"><span>${escapeHtml(label)}</span><strong title="${escapeHtml(value)}">${escapeHtml(value)}</strong></div>`).join('');
    if (sample.storage) {
      pathsEl.innerHTML = `<strong>Files</strong> · ${escapeHtml(sample.storage.filesDir)}<br><strong>Preferences &amp; notes</strong> · ${escapeHtml(sample.storage.dataDir)}`;
    }
  }

  async function update(patch) {
    try {
      const next = await ctx.updatePreferences(patch);
      prefs = structuredClone(next);
      syncControls();
    } catch (error) {
      toast(`Could not save that preference: ${error.message}`, { type: 'error' });
      syncControls();
    }
  }

  function showTab(tab) {
    activeTab = tab;
    nav.querySelectorAll('[data-stab]').forEach((button) => button.classList.toggle('is-active', button.dataset.stab === tab));
    content.querySelectorAll('[data-spane]').forEach((panel) => { panel.hidden = panel.dataset.spane !== tab; });
    content.scrollTop = 0;
    if (tab === 'system') renderSystem(ctx.getSystemState().latest);
  }

  const onTabClick = (event) => {
    const button = event.target.closest('[data-stab]');
    if (button) showTab(button.dataset.stab);
  };

  const onContentClick = (event) => {
    const wallpaper = event.target.closest('[data-wallpaper-choice]');
    if (wallpaper) { update({ wallpaper: wallpaper.dataset.wallpaperChoice }); return; }
    const accent = event.target.closest('[data-accent-choice]');
    if (accent) { update({ accent: accent.dataset.accentChoice }); return; }
    if (event.target.closest('#setAnimations')) { update({ animations: !prefs.animations }); return; }
    if (event.target.closest('#setPetEnabled')) { update({ raccoon: { enabled: !prefs.raccoon.enabled } }); return; }
    if (event.target.closest('#setPetReset')) { update({ raccoon: { x: 88.5, y: 80, enabled: true } }); return; }
    if (event.target.closest('#settingsOpenFiles')) { ctx.openApp('files'); return; }
    if (event.target.closest('#settingsOpenMonitor')) { ctx.openApp('monitor'); return; }

    const toggle = event.target.closest('[data-pin-toggle]');
    if (toggle) {
      const id = toggle.dataset.pinToggle;
      const pins = [...prefs.pinnedApps];
      const at = pins.indexOf(id);
      if (at >= 0) pins.splice(at, 1);
      else pins.push(id);
      update({ pinnedApps: pins });
      return;
    }
    const move = event.target.closest('[data-pin-move]');
    if (move) {
      const id = move.dataset.appId;
      const direction = move.dataset.pinMove;
      const pins = [...prefs.pinnedApps];
      const at = pins.indexOf(id);
      const swapWith = direction === 'up' ? at - 1 : at + 1;
      if (at < 0 || swapWith < 0 || swapWith >= pins.length) return;
      [pins[at], pins[swapWith]] = [pins[swapWith], pins[at]];
      update({ pinnedApps: pins });
    }
  };

  const onContentInput = (event) => {
    const target = event.target;
    if (target.id === 'setPetX' || target.id === 'setPetY') {
      const x = Number(root.querySelector('#setPetX').value);
      const y = Number(root.querySelector('#setPetY').value);
      root.querySelector('#setPetXOut').textContent = x.toFixed(1);
      root.querySelector('#setPetYOut').textContent = y.toFixed(1);
    }
  };

  const onContentChange = (event) => {
    const target = event.target;
    if (target.id === 'setPetX' || target.id === 'setPetY') {
      const x = Number(root.querySelector('#setPetX').value);
      const y = Number(root.querySelector('#setPetY').value);
      update({ raccoon: { x, y } });
    }
  };

  nav.addEventListener('click', onTabClick);
  content.addEventListener('click', onContentClick);
  content.addEventListener('input', onContentInput);
  content.addEventListener('change', onContentChange);

  const unsubscribePreferences = ctx.onPreferencesChange((next) => {
    prefs = structuredClone(next);
    // Do not move a slider while the user is holding it.
    if (document.activeElement && document.activeElement.id && document.activeElement.id.startsWith('setPet')) return;
    syncControls();
  });
  const unsubscribeSystem = ctx.onSystem((sample) => {
    if (activeTab === 'system') renderSystem(sample);
  });

  syncControls();
  renderSystem(ctx.getSystemState().latest);

  return () => {
    nav.removeEventListener('click', onTabClick);
    content.removeEventListener('click', onContentClick);
    content.removeEventListener('input', onContentInput);
    content.removeEventListener('change', onContentChange);
    unsubscribePreferences();
    unsubscribeSystem();
  };
}
