import { APPS } from './config.js';
import { icon, mountIcons } from './icons.js';

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

/**
 * One-instance window manager for Thread OS apps.
 * Handles focus, drag, resize, minimize, maximize, close, and taskbar state.
 */
export class WindowManager {
  constructor({ layer, template, modules, ctx, onChange }) {
    this.layer = layer;
    this.template = template;
    this.modules = modules;
    this.ctx = ctx;
    this.onChange = onChange || (() => {});
    this.windows = new Map();
    this.activeId = null;
    this.zCounter = 10;
    this.cascade = 0;
    this._onViewportResize = () => this.handleViewportResize();
    window.addEventListener('resize', this._onViewportResize);
  }

  bounds() {
    const taskbar = document.querySelector('.taskbar');
    const taskbarTop = taskbar ? taskbar.getBoundingClientRect().top : window.innerHeight - 90;
    return { left: 6, top: 6, right: window.innerWidth - 6, bottom: Math.max(260, taskbarTop - 8) };
  }

  maxGeometry() {
    const b = this.bounds();
    return { x: b.left, y: b.top, w: b.right - b.left, h: b.bottom - b.top };
  }

  defaultGeometry(meta) {
    const b = this.bounds();
    const availW = b.right - b.left;
    const availH = b.bottom - b.top;
    const w = Math.round(Math.min(meta.width || 800, availW));
    const h = Math.round(Math.min(meta.height || 560, availH));
    const step = (this.cascade % 4) * 22;
    const x = Math.round(clamp(b.left + (availW - w) / 2 + step, b.left, b.right - w));
    const y = Math.round(clamp(b.top + (availH - h) / 2 + step * 0.65, b.top, b.bottom - h));
    this.cascade += 1;
    return { x, y, w, h };
  }

  applyGeometry(win) {
    const g = win.geometry;
    win.element.style.left = `${g.x}px`;
    win.element.style.top = `${g.y}px`;
    win.element.style.width = `${g.w}px`;
    win.element.style.height = `${g.h}px`;
  }

  has(appId) {
    return this.windows.has(appId);
  }

  isActive(appId) {
    return this.activeId === appId;
  }

  list() {
    return [...this.windows.values()].map((win) => ({
      id: win.id, title: win.title, minimized: win.minimized, active: win.id === this.activeId
    }));
  }

  open(appId, options = {}) {
    const existing = this.windows.get(appId);
    if (existing) {
      this.restoreAndFocus(existing);
      if (options && Object.keys(options).length) {
        queueMicrotask(() => existing.element.dispatchEvent(new CustomEvent('app:open', { detail: options })));
      }
      return existing;
    }
    const meta = APPS[appId];
    const module = this.modules[appId];
    if (!meta || !module) return null;

    const fragment = this.template.content.cloneNode(true);
    const element = fragment.querySelector('.window');
    mountIcons(element);
    element.dataset.app = appId;
    element.setAttribute('aria-label', `${meta.name} window`);
    element.querySelector('.window-icon').innerHTML = icon(meta.icon);
    element.querySelector('.window-title').textContent = meta.name;
    element.querySelector('[data-win="close"]').setAttribute('aria-label', `Close ${meta.name}`);
    element.querySelector('[data-win="minimize"]').setAttribute('aria-label', `Minimize ${meta.name}`);
    element.querySelector('[data-win="maximize"]').setAttribute('aria-label', `Maximize ${meta.name}`);
    this.layer.appendChild(element);

    const win = {
      id: appId,
      title: meta.name,
      meta,
      element,
      body: element.querySelector('.window-body'),
      geometry: this.defaultGeometry(meta),
      restore: null,
      maximized: false,
      minimized: false,
      closed: false,
      cleanup: null
    };
    this.applyGeometry(win);
    this.windows.set(appId, win);
    this.bindWindow(win);

    const host = {
      appId,
      window: element,
      setTitle: (title) => this.setTitle(appId, title),
      close: () => this.close(appId),
      focus: () => this.focus(appId)
    };
    try {
      const cleanup = module.mount(win.body, this.ctx, host);
      win.cleanup = typeof cleanup === 'function' ? cleanup : null;
    } catch (error) {
      console.error(`[threados] ${appId} failed to open`, error);
      win.body.innerHTML = `<div class="app"><div class="empty-state" style="margin:auto"><span class="empty-icon">${icon('alert')}</span><strong>${meta.name} could not open</strong><span>The app stopped while starting. Close this window and try again.</span></div></div>`;
    }

    this.focus(appId);
    if (options && Object.keys(options).length) {
      queueMicrotask(() => element.dispatchEvent(new CustomEvent('app:open', { detail: options })));
    }
    return win;
  }

  bindWindow(win) {
    const { element } = win;
    element.addEventListener('pointerdown', () => {
      if (this.activeId !== win.id) this.focus(win.id);
    });
    const bar = element.querySelector('.window-bar');
    bar.addEventListener('pointerdown', (event) => this.startDrag(event, win));
    bar.addEventListener('dblclick', (event) => {
      if (!event.target.closest('button')) this.toggleMaximize(win.id);
    });
    element.querySelectorAll('[data-win]').forEach((button) => {
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        const action = button.dataset.win;
        if (action === 'minimize') this.minimize(win.id);
        else if (action === 'maximize') this.toggleMaximize(win.id);
        else if (action === 'close') this.close(win.id);
      });
    });
    element.querySelectorAll('[data-resize]').forEach((handle) => {
      handle.addEventListener('pointerdown', (event) => this.startResize(event, win, handle.dataset.resize));
    });
  }

  setTitle(appId, title) {
    const win = this.windows.get(appId);
    if (!win) return;
    const clean = String(title || win.meta.name).slice(0, 80);
    win.title = clean;
    win.element.querySelector('.window-title').textContent = clean;
    win.element.setAttribute('aria-label', `${clean} window`);
    this.onChange();
  }

  focus(appId) {
    const win = this.windows.get(appId);
    if (!win || win.closed) return;
    if (win.minimized) this.restore(win);
    this.activeId = appId;
    this.zCounter += 1;
    win.element.style.zIndex = String(10 + this.zCounter);
    this.syncClasses();
    this.onChange();
    if (!win.element.contains(document.activeElement)) {
      try { win.element.focus({ preventScroll: true }); } catch { /* focus can fail while animating */ }
    }
  }

  restoreAndFocus(win) {
    this.activeId = win.id;
    this.zCounter += 1;
    win.element.style.zIndex = String(10 + this.zCounter);
    if (win.minimized) this.restore(win);
    this.syncClasses();
    this.onChange();
    if (!win.element.contains(document.activeElement)) {
      try { win.element.focus({ preventScroll: true }); } catch { /* focus can fail while animating */ }
    }
  }

  syncClasses() {
    for (const win of this.windows.values()) {
      win.element.classList.toggle('is-active', win.id === this.activeId);
      win.element.classList.toggle('is-inactive', win.id !== this.activeId);
    }
  }

  restore(win) {
    if (!win.minimized) return;
    win.minimized = false;
    win.element.style.display = 'flex';
    win.element.classList.remove('is-minimizing');
    win.element.classList.add('is-opening');
    setTimeout(() => {
      if (!win.closed) win.element.classList.remove('is-opening');
    }, 240);
    this.onChange();
  }

  minimize(appId) {
    const win = this.windows.get(appId);
    if (!win || win.closed || win.minimized) return;
    win.minimized = true;
    win.element.classList.remove('is-opening');
    win.element.classList.add('is-minimizing');
    if (this.activeId === appId) this.activeId = null;
    this.pickNextVisible();
    this.syncClasses();
    this.onChange();
    setTimeout(() => {
      if (win.closed || !win.minimized) return;
      win.element.style.display = 'none';
      win.element.classList.remove('is-minimizing');
    }, 170);
  }

  close(appId) {
    const win = this.windows.get(appId);
    if (!win || win.closed) return;
    win.closed = true;
    if (win.cleanup) {
      try { win.cleanup(); } catch (error) { console.error(`[threados] cleanup for ${appId} failed`, error); }
      win.cleanup = null;
    }
    win.element.classList.remove('is-opening', 'is-minimizing');
    win.element.classList.add('is-closing');
    setTimeout(() => win.element.remove(), 190);
    this.windows.delete(appId);
    if (this.activeId === appId) this.activeId = null;
    this.pickNextVisible();
    if (!this.windows.size) this.cascade = 0;
    this.syncClasses();
    this.onChange();
  }

  pickNextVisible(excludeId = null) {
    const candidates = [...this.windows.values()].filter((win) => !win.closed && !win.minimized && win.id !== excludeId);
    if (!candidates.length) {
      if (this.activeId && this.activeId !== excludeId) {
        const current = this.windows.get(this.activeId);
        if (current && !current.minimized && !current.closed) return;
      }
      this.activeId = null;
      return;
    }
    candidates.sort((a, b) => Number(b.element.style.zIndex || 0) - Number(a.element.style.zIndex || 0));
    this.activeId = candidates[0].id;
  }

  focusNext() {
    const ids = [...this.windows.keys()];
    if (!ids.length) return;
    const index = ids.indexOf(this.activeId);
    for (let step = 1; step <= ids.length; step += 1) {
      const nextId = ids[(index + step + ids.length) % ids.length];
      const win = this.windows.get(nextId);
      if (!win || win.closed) continue;
      this.restoreAndFocus(win);
      return;
    }
  }

  setMaximized(win, maximized) {
    if (win.maximized === maximized) return;
    if (maximized) {
      win.restore = { ...win.geometry };
      win.geometry = this.maxGeometry();
      win.maximized = true;
    } else {
      win.maximized = false;
      win.geometry = { ...(win.restore || win.geometry) };
      win.restore = null;
    }
    win.element.classList.toggle('is-maximized', win.maximized);
    const button = win.element.querySelector('[data-win="maximize"]');
    button.innerHTML = icon(win.maximized ? 'restore' : 'maximize');
    button.setAttribute('aria-label', win.maximized ? `Restore ${win.meta.name}` : `Maximize ${win.meta.name}`);
    button.title = win.maximized ? 'Restore' : 'Maximize';
    this.applyGeometry(win);
  }

  toggleMaximize(appId) {
    const win = this.windows.get(appId);
    if (!win) return;
    this.setMaximized(win, !win.maximized);
    this.focus(appId);
  }

  startDrag(event, win) {
    if (event.button !== 0 || win.closed) return;
    if (event.target.closest('button, input, select, textarea, a')) return;
    if (win.minimized) return;
    event.preventDefault();
    this.focus(win.id);

    let startGeometry;
    if (win.maximized) {
      const old = win.geometry;
      const ratio = clamp((event.clientX - old.x) / old.w, 0.08, 0.92);
      const restored = { ...(win.restore || win.geometry) };
      this.setMaximized(win, false);
      win.geometry = {
        x: Math.round(event.clientX - restored.w * ratio),
        y: Math.round(Math.max(6, event.clientY - 22)),
        w: restored.w,
        h: restored.h
      };
      this.applyGeometry(win);
    }
    startGeometry = { ...win.geometry };
    const startX = event.clientX;
    const startY = event.clientY;
    win.element.classList.add('is-dragging');

    const move = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      const g = win.geometry;
      g.x = Math.round(clamp(startGeometry.x + dx, 120 - startGeometry.w, window.innerWidth - 120));
      g.y = Math.round(clamp(startGeometry.y + dy, 2, window.innerHeight - 64));
      this.applyGeometry(win);
    };
    const finish = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      win.element.classList.remove('is-dragging');
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  }

  startResize(event, win, direction) {
    if (event.button !== 0 || win.closed || win.maximized) return;
    event.preventDefault();
    event.stopPropagation();
    this.focus(win.id);
    const start = { ...win.geometry };
    const startX = event.clientX;
    const startY = event.clientY;
    const bounds = this.bounds();
    const minW = Math.min(win.meta.minWidth || 360, window.innerWidth - 12);
    const minH = Math.min(win.meta.minHeight || 280, bounds.bottom - bounds.top);
    win.element.classList.add('is-resizing');

    const move = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      let x = start.x;
      let y = start.y;
      let w = start.w;
      let h = start.h;
      if (direction.includes('e')) w = clamp(start.w + dx, minW, Math.max(minW, window.innerWidth - 4 - start.x));
      if (direction.includes('s')) h = clamp(start.h + dy, minH, Math.max(minH, bounds.bottom - start.y));
      if (direction.includes('w')) {
        const nx = clamp(start.x + dx, 4, start.x + start.w - minW);
        x = nx;
        w = start.w - (nx - start.x);
      }
      if (direction.includes('n')) {
        const ny = clamp(start.y + dy, 2, start.y + start.h - minH);
        y = ny;
        h = start.h - (ny - start.y);
      }
      win.geometry = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
      this.applyGeometry(win);
    };
    const finish = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      win.element.classList.remove('is-resizing');
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  }

  handleViewportResize() {
    const max = this.maxGeometry();
    for (const win of this.windows.values()) {
      if (win.maximized) {
        win.geometry = { ...max };
      } else {
        const g = win.geometry;
        const width = Math.min(g.w, window.innerWidth - 8);
        const height = Math.min(g.h, Math.max(260, max.h));
        g.w = width;
        g.h = height;
        g.x = clamp(g.x, 120 - width, window.innerWidth - 120);
        g.y = clamp(g.y, 2, Math.max(2, window.innerHeight - 64));
      }
      this.applyGeometry(win);
    }
  }

  broadcast(appId, detail) {
    const win = this.windows.get(appId);
    if (win) win.element.dispatchEvent(new CustomEvent('app:open', { detail }));
  }

  destroy() {
    window.removeEventListener('resize', this._onViewportResize);
  }
}
