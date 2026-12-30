import { icon } from './icons.js';

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function debounce(fn, wait = 300) {
  let timer = null;
  const wrapped = (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => { timer = null; fn(...args); }, wait);
  };
  wrapped.cancel = () => { clearTimeout(timer); timer = null; };
  wrapped.flush = (...args) => { clearTimeout(timer); timer = null; fn(...args); };
  return wrapped;
}

export function formatBytes(bytes) {
  if (bytes === null || bytes === undefined || Number.isNaN(Number(bytes))) return '—';
  const value = Number(bytes);
  if (value < 1024) return `${value} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let n = value / 1024;
  let index = 0;
  while (n >= 1024 && index < units.length - 1) { n /= 1024; index += 1; }
  return `${n >= 100 ? Math.round(n) : n.toFixed(n >= 10 ? 1 : 2)} ${units[index]}`;
}

export function formatUptime(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
  return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`;
}

export function formatRelative(iso) {
  const time = Date.parse(iso || '');
  if (!Number.isFinite(time)) return '';
  const diff = Math.max(0, Date.now() - time);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(time));
}

export function formatShortDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

export function clockParts(date = new Date()) {
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }).format(date);
  const shortDate = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).format(date);
  const longDate = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(date);
  const hour = date.getHours();
  const greeting = hour < 5 ? 'Still up?' : hour < 12 ? 'Good morning.' : hour < 18 ? 'Good afternoon.' : 'Good evening.';
  return { time, shortDate, longDate, greeting };
}

export function initials(name) {
  const words = String(name || '').trim().split(/[\s._-]+/).filter(Boolean);
  if (!words.length) return 'P';
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]).toUpperCase();
}

export function appLabelFromRecent(item) {
  const map = { browser: 'Browser', files: 'Files', notes: 'Notes', calculator: 'Calculator', monitor: 'System Monitor', settings: 'Settings', workspace: 'Workspace' };
  return map[item.app] || 'Thread OS';
}

/* ---------- Toasts ---------- */
export function toast(message, { type = 'info', duration = 3400 } = {}) {
  const stack = $('#toastStack');
  if (!stack) return;
  const node = document.createElement('div');
  node.className = `toast${type === 'error' ? ' is-error' : ''}`;
  node.setAttribute('role', type === 'error' ? 'alert' : 'status');
  node.innerHTML = `${icon(type === 'error' ? 'alert' : type === 'warn' ? 'alert' : 'check-circle')}<span>${escapeHtml(message)}</span>`;
  stack.appendChild(node);
  while (stack.children.length > 3) stack.firstElementChild.remove();
  setTimeout(() => {
    node.classList.add('is-leaving');
    setTimeout(() => node.remove(), 240);
  }, duration);
}

/* ---------- Modal dialogs ---------- */
function openModal(build, { onKey } = {}) {
  const root = $('#modalRoot');
  const previousFocus = document.activeElement;
  const scrim = document.createElement('div');
  scrim.className = 'modal-scrim';
  root.appendChild(scrim);
  let closed = false;
  const close = (value) => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', keyHandler, true);
    scrim.remove();
    if (previousFocus && typeof previousFocus.focus === 'function') {
      try { previousFocus.focus({ preventScroll: true }); } catch { /* focus target is gone */ }
    }
    return value;
  };
  const keyHandler = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(null);
    } else if (event.key === 'Tab') {
      const focusable = [...scrim.querySelectorAll('button, input, select, textarea, [href], [tabindex]:not([tabindex="-1"])')].filter((el) => !el.disabled && el.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    if (onKey) onKey(event, close, scrim);
  };
  document.addEventListener('keydown', keyHandler, true);
  build(scrim, close);
  return close;
}

export function confirmDialog({ title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false, iconName = 'alert' }) {
  return new Promise((resolve) => {
    openModal((scrim, close) => {
      scrim.innerHTML = `
        <section class="modal" role="alertdialog" aria-modal="true" aria-labelledby="modalTitle" aria-describedby="modalMessage">
          <div class="modal-icon${danger ? ' is-danger' : ''}">${icon(iconName)}</div>
          <h2 id="modalTitle">${escapeHtml(title)}</h2>
          <p id="modalMessage">${escapeHtml(message)}</p>
          <div class="modal-actions">
            <button class="btn btn-ghost" type="button" data-modal="cancel">${escapeHtml(cancelLabel)}</button>
            <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" data-modal="confirm">${escapeHtml(confirmLabel)}</button>
          </div>
        </section>`;
      const finish = (value) => { close(); resolve(value); };
      scrim.querySelector('[data-modal="cancel"]').addEventListener('click', () => finish(false));
      scrim.querySelector('[data-modal="confirm"]').addEventListener('click', () => finish(true));
      scrim.addEventListener('pointerdown', (event) => { if (event.target === scrim) finish(false); });
      (danger ? scrim.querySelector('[data-modal="cancel"]') : scrim.querySelector('[data-modal="confirm"]')).focus();
    });
  });
}

export function promptDialog({ title, message = '', label = 'Name', placeholder = '', value = '', confirmLabel = 'Create', iconName = 'plus', validate = () => '' }) {
  return new Promise((resolve) => {
    openModal((scrim, close) => {
      scrim.innerHTML = `
        <section class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
          <div class="modal-icon">${icon(iconName)}</div>
          <h2 id="modalTitle">${escapeHtml(title)}</h2>
          ${message ? `<p>${escapeHtml(message)}</p>` : ''}
          <form novalidate>
            <div class="modal-field">
              <label for="modalInput">${escapeHtml(label)}</label>
              <input class="text-input" id="modalInput" type="text" maxlength="80" autocomplete="off" spellcheck="false" placeholder="${escapeHtml(placeholder)}" value="${escapeHtml(value)}">
            </div>
            <p class="modal-error" role="alert" hidden></p>
            <div class="modal-actions">
              <button class="btn btn-ghost" type="button" data-modal="cancel">Cancel</button>
              <button class="btn btn-primary" type="submit">${escapeHtml(confirmLabel)}</button>
            </div>
          </form>
        </section>`;
      const form = scrim.querySelector('form');
      const input = scrim.querySelector('#modalInput');
      const error = scrim.querySelector('.modal-error');
      const finish = (result) => { close(); resolve(result); };
      scrim.querySelector('[data-modal="cancel"]').addEventListener('click', () => finish(null));
      scrim.addEventListener('pointerdown', (event) => { if (event.target === scrim) finish(null); });
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const nextValue = input.value.trim();
        const problem = validate(nextValue);
        if (problem) {
          error.textContent = problem;
          error.hidden = false;
          input.focus();
          return;
        }
        finish(nextValue);
      });
      input.focus();
      if (value) {
        const dot = value.lastIndexOf('.');
        input.setSelectionRange(0, dot > 0 ? dot : value.length);
      }
    });
  });
}

export function wireDropdownClose(root, trigger, menu) {
  const setOpen = (open) => {
    menu.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
  };
  trigger.addEventListener('click', (event) => {
    event.stopPropagation();
    setOpen(menu.hidden);
  });
  document.addEventListener('pointerdown', (event) => {
    if (menu.hidden) return;
    if (!root.contains(event.target)) setOpen(false);
  });
  return setOpen;
}
