import { PET_ACTIONS, appGlyph } from './config.js';
import { icon } from './icons.js';
import { $, escapeHtml, toast } from './ui.js';

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

export function initMascot(ctx) {
  const raccoon = $('#raccoon');
  const menu = $('#raccoonMenu');
  const grid = $('#petMenuGrid');
  const railPet = $('#railPet');
  let pos = { ...ctx.preferences.raccoon };
  let dragging = false;
  let justDragged = false;

  grid.innerHTML = PET_ACTIONS.map((action) => `<button class="pet-item${action.wide ? ' is-wide' : ''}" type="button" role="menuitem" data-pet-action="${action.id}">${appGlyph(action.icon)}<span>${escapeHtml(action.label)}${action.sub ? `<small>${escapeHtml(action.sub)}</small>` : ''}</span></button>`).join('');

  function setDisabledVisual(enabled) {
    raccoon.setAttribute('aria-disabled', String(!enabled));
    railPet.classList.toggle('is-off', !enabled);
    railPet.setAttribute('aria-label', enabled ? 'Hide Riff' : 'Show Riff');
    railPet.title = enabled ? 'Hide Riff' : 'Show Riff';
    if (!enabled) menu.hidden = true;
  }

  function applyPosition() {
    raccoon.style.left = `${pos.x}%`;
    raccoon.style.top = `${pos.y}%`;
  }

  function applyRaccoon(next) {
    pos = { enabled: next.enabled !== false, x: Number(next.x), y: Number(next.y) };
    setDisabledVisual(pos.enabled);
    if (!dragging) applyPosition();
  }

  function closeMenu() {
    menu.hidden = true;
  }

  function openMenu() {
    if (!ctx.preferences.raccoon.enabled) return;
    menu.hidden = false;
    const rect = raccoon.getBoundingClientRect();
    const taskbarTop = $('.taskbar').getBoundingClientRect().top;
    const width = menu.offsetWidth || 272;
    const height = menu.offsetHeight || 300;
    let left = rect.left + rect.width / 2 - width / 2;
    left = clamp(left, 12, Math.max(12, window.innerWidth - width - 12));
    let top = rect.top - height - 12;
    if (top < 12) top = Math.min(rect.bottom + 12, taskbarTop - height - 10);
    top = clamp(top, 12, Math.max(12, taskbarTop - height - 10));
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
  }

  async function savePosition() {
    try {
      await ctx.updatePreferences({ raccoon: { x: Number(pos.x.toFixed(1)), y: Number(pos.y.toFixed(1)) } });
    } catch (error) {
      toast(`Could not save Riff's new spot: ${error.message}`, { type: 'error' });
    }
  }

  function handlePointerDown(event) {
    if (event.button !== 0 || !ctx.preferences.raccoon.enabled) return;
    event.preventDefault();
    closeMenu();
    raccoon.focus({ preventScroll: true });
    const rect = raccoon.getBoundingClientRect();
    const start = { x: event.clientX, y: event.clientY, cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2 };
    let moved = false;
    dragging = false;

    const move = (ev) => {
      const dx = ev.clientX - start.x;
      const dy = ev.clientY - start.y;
      if (!moved && Math.hypot(dx, dy) > 4) {
        moved = true;
        dragging = true;
        raccoon.classList.add('is-dragging');
      }
      if (!moved) return;
      const halfW = rect.width / 2;
      const halfH = rect.height / 2;
      const cx = clamp(start.cx + dx, halfW + 2, window.innerWidth - halfW - 2);
      const cy = clamp(start.cy + dy, halfH + 2, window.innerHeight - halfH - 2);
      pos.x = clamp((cx / window.innerWidth) * 100, 5, 95);
      pos.y = clamp((cy / window.innerHeight) * 100, 8, 94);
      applyPosition();
    };

    const finish = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      raccoon.classList.remove('is-dragging');
      dragging = false;
      justDragged = moved;
      if (moved) savePosition();
      else openMenu();
      setTimeout(() => { justDragged = false; }, 0);
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  }

  const onKeyDown = (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      if (!ctx.preferences.raccoon.enabled) return;
      event.preventDefault();
      if (menu.hidden) openMenu(); else closeMenu();
    } else if (event.key === 'Escape' && !menu.hidden) {
      event.preventDefault();
      closeMenu();
      raccoon.focus({ preventScroll: true });
    }
  };

  const onMenuClick = (event) => {
    const item = event.target.closest('[data-pet-action]');
    if (!item) return;
    closeMenu();
    const action = item.dataset.petAction;
    if (action === 'google') ctx.openApp('browser', { url: 'https://www.google.com/' });
    else ctx.openApp(action);
  };

  const onDocPointer = (event) => {
    if (menu.hidden) return;
    if (menu.contains(event.target) || raccoon.contains(event.target)) return;
    closeMenu();
  };

  const onRailPet = async () => {
    try {
      await ctx.updatePreferences({ raccoon: { enabled: !ctx.preferences.raccoon.enabled } });
    } catch (error) {
      toast(`Could not update Riff: ${error.message}`, { type: 'error' });
    }
  };

  raccoon.addEventListener('pointerdown', handlePointerDown);
  raccoon.addEventListener('keydown', onKeyDown);
  menu.addEventListener('click', onMenuClick);
  $('#petMenuClose').addEventListener('click', closeMenu);
  $('#petHide').addEventListener('click', () => { closeMenu(); ctx.updatePreferences({ raccoon: { enabled: false } }).catch((error) => toast(error.message, { type: 'error' })); });
  railPet.addEventListener('click', onRailPet);
  document.addEventListener('pointerdown', onDocPointer, true);
  window.addEventListener('resize', closeMenu);
  const unsubscribe = ctx.onPreferencesChange((next) => applyRaccoon(next.raccoon));

  applyRaccoon(ctx.preferences.raccoon);

  return {
    openMenu, closeMenu, applyRaccoon,
    stop() {
      unsubscribe();
      raccoon.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('pointerdown', onDocPointer, true);
    }
  };
}
