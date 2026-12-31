import { api } from './api.js';
import { APPS, LAUNCHER_ORDER, appGlyph } from './config.js';
import { icon } from './icons.js';
import { $, $$, debounce, escapeHtml, confirmDialog, toast } from './ui.js';

/* ---------- Inline math (no eval): + - * / ^ and parentheses ---------- */
function tokenizeMath(source) {
  const tokens = [];
  const text = source.replaceAll('×', '*').replaceAll('÷', '/').replaceAll('−', '-').replace(/\s+/g, '');
  let index = 0;
  while (index < text.length) {
    const char = text[index];
    if (/[0-9.]/.test(char)) {
      let number = '';
      while (index < text.length && /[0-9.]/.test(text[index])) number += text[index++];
      if ((number.match(/\./g) || []).length > 1 || number === '.') return null;
      tokens.push({ type: 'number', value: Number(number) });
    } else if ('+-*/^()'.includes(char)) {
      tokens.push({ type: char });
      index += 1;
    } else {
      return null;
    }
  }
  return tokens;
}

function parseMath(tokens) {
  let position = 0;
  const peek = () => tokens[position];
  const take = (type) => {
    if (peek()?.type !== type) throw new Error('unexpected');
    return tokens[position++];
  };
  function expression() {
    let value = term();
    while (peek()?.type === '+' || peek()?.type === '-') {
      const op = tokens[position++].type;
      const right = term();
      value = op === '+' ? value + right : value - right;
    }
    return value;
  }
  function term() {
    let value = power();
    while (peek()?.type === '*' || peek()?.type === '/') {
      const op = tokens[position++].type;
      const right = power();
      if (op === '/' && right === 0) throw new Error('divide by zero');
      value = op === '*' ? value * right : value / right;
    }
    return value;
  }
  function power() {
    const base = unary();
    if (peek()?.type === '^') {
      position += 1;
      return base ** unary();
    }
    return base;
  }
  function unary() {
    if (peek()?.type === '-') { position += 1; return -unary(); }
    if (peek()?.type === '+') { position += 1; return unary(); }
    return primary();
  }
  function primary() {
    if (peek()?.type === 'number') return tokens[position++].value;
    if (peek()?.type === '(') {
      position += 1;
      const value = expression();
      take(')');
      return value;
    }
    throw new Error('unexpected');
  }
  const result = expression();
  if (position !== tokens.length) throw new Error('trailing input');
  return result;
}

function formatMathResult(value) {
  if (!Number.isFinite(value)) return null;
  const rounded = Number.parseFloat(value.toPrecision(12));
  if (Math.abs(rounded) >= 1e15 || (rounded !== 0 && Math.abs(rounded) < 1e-9)) {
    return rounded.toExponential(6).replace(/\.?0+e/, 'e');
  }
  return String(rounded);
}

export function computeAnswer(raw) {
  const text = String(raw ?? '').trim();
  if (text.length < 3 || !/\d/.test(text) || !/[+\-*/^×÷−]/.test(text)) return null;
  if (!/^[\d\s+\-*/^().×÷−]+$/.test(text)) return null;
  const tokens = tokenizeMath(text);
  if (!tokens) return null;
  try {
    return formatMathResult(parseMath(tokens));
  } catch {
    return null;
  }
}

export function initLauncher(ctx) {
  const layer = $('#launcher');
  const search = $('#launcherSearch');
  const grid = $('#launcherGrid');
  const hitsEl = $('#launcherHits');
  const empty = $('#launcherEmpty');
  const emptyQuery = $('#launcherQuery');
  const emptyText = $('#launcherEmptyText');
  const sectionTitle = $('#launcherSectionTitle');
  const hint = $('#launcherHint');
  const scrim = $('#launcherScrim');
  const buttons = [$('#launcherBtn'), $('#railBrand')];
  const powerWrap = $('#powerWrap');
  const powerBtn = $('#powerBtn');
  const powerMenu = $('#powerMenu');
  let query = '';
  let filtered = [...LAUNCHER_ORDER];
  let answer = null;
  let searchState = { query: '', notes: [], files: [], projects: [], loading: false, error: '' };
  let searchSeq = 0;
  let selected = 0;
  let open = false;

  function setExpanded(value) {
    open = value;
    buttons.forEach((button) => button.setAttribute('aria-expanded', String(value)));
  }

  function selectables() {
    return [...grid.querySelectorAll('.launcher-item'), ...hitsEl.querySelectorAll('.launcher-hit')];
  }

  function updateSelection({ scroll = false } = {}) {
    const items = selectables();
    if (selected >= items.length) selected = Math.max(0, items.length - 1);
    items.forEach((item, index) => {
      const active = index === selected;
      item.classList.toggle('is-selected', active);
      item.setAttribute('aria-selected', String(active));
      if (active) {
        search.setAttribute('aria-activedescendant', item.id);
        if (scroll) item.scrollIntoView({ block: 'nearest' });
      }
    });
    if (!items.length) search.removeAttribute('aria-activedescendant');
  }

  function syncChrome() {
    const q = query.trim();
    const hitCount = searchState.query === q
      ? searchState.notes.length + searchState.files.length + searchState.projects.length
      : 0;
    const total = filtered.length + hitCount + (answer !== null ? 1 : 0);
    sectionTitle.textContent = q ? 'Search results' : 'All apps';
    if (q) {
      if (searchState.loading || (searchState.query !== q && searchState.loading)) hint.textContent = 'Searching your things…';
      else hint.textContent = `${total} result${total === 1 ? '' : 's'} · ↑ ↓ and Enter`;
    } else {
      hint.textContent = 'Use ↑ ↓ and Enter';
    }
    const none = !filtered.length && !answer && hitCount === 0 && !searchState.loading;
    empty.hidden = !none;
    if (none) {
      emptyQuery.textContent = q;
      if (emptyText) emptyText.textContent = 'No apps, notes, files, or projects match.';
    }
    updateSelection();
  }

  function renderGrid() {
    const q = query.trim().toLowerCase();
    filtered = LAUNCHER_ORDER.filter((id) => {
      const app = APPS[id];
      return !q || `${app.name} ${app.tagline}`.toLowerCase().includes(q);
    });
    if (!filtered.length) {
      grid.innerHTML = '';
      grid.hidden = true;
      return;
    }
    grid.hidden = false;
    grid.innerHTML = filtered.map((id) => {
      const app = APPS[id];
      return `<button class="launcher-item" id="launcherItem-${id}" type="button" role="option" aria-selected="false" data-launch="${id}">
        ${appGlyph(id)}
        <span class="launcher-item-copy"><strong>${escapeHtml(app.name)}</strong><small>${escapeHtml(app.tagline)}</small></span>
      </button>`;
    }).join('');
  }

  function hitMarkup(data, kind, iconName, primary, secondary, attrs) {
    return `<button class="launcher-hit" id="launcherHit-${kind}-${data}" type="button" role="option" aria-selected="false" data-kind="${kind}" ${attrs}>
      <span class="launcher-hit-icon">${icon(iconName)}</span>
      <span class="launcher-hit-copy"><strong>${escapeHtml(primary)}</strong>${secondary ? `<small>${escapeHtml(secondary)}</small>` : ''}</span>
      <span class="launcher-hit-go">${icon('corner-down-left')}</span>
    </button>`;
  }

  function renderHits() {
    const q = query.trim();
    if (!q) {
      hitsEl.hidden = true;
      hitsEl.innerHTML = '';
      return;
    }
    const state = searchState.query === q ? searchState : null;
    const sections = [];
    if (answer !== null) {
      sections.push(`<div class="launcher-hit-section" data-section="answer">
        <p class="launcher-hit-label">${icon('equals')}<span>Instant answer</span></p>
        ${hitMarkup('answer', 'calc', 'equals', answer, `${q} = ${answer} · click to copy`, `data-value="${escapeHtml(answer)}"`)}
      </div>`);
    }
    if (state?.notes?.length) {
      sections.push(`<div class="launcher-hit-section" data-section="notes">
        <p class="launcher-hit-label">${icon('note')}<span>Notes</span></p>
        ${state.notes.map((note) => hitMarkup(note.id, 'note', 'note', note.title, note.snippet || 'Note', `data-note-id="${escapeHtml(note.id)}"`)).join('')}
      </div>`);
    }
    if (state?.files?.length) {
      sections.push(`<div class="launcher-hit-section" data-section="files">
        <p class="launcher-hit-label">${icon('folder')}<span>Files</span></p>
        ${state.files.map((file, index) => hitMarkup(index, 'file', 'file-text', file.name, file.snippet || (file.folder || 'Files'), `data-file-path="${escapeHtml(file.path)}"`)).join('')}
      </div>`);
    }
    if (state?.projects?.length) {
      sections.push(`<div class="launcher-hit-section" data-section="projects">
        <p class="launcher-hit-label">${icon('layers')}<span>Projects</span></p>
        ${state.projects.map((project) => hitMarkup(project.id, 'project', 'layers', project.name, `${project.type} project · ${project.itemCount} file${project.itemCount === 1 ? '' : 's'}`, `data-folder="${escapeHtml(project.folder)}"`)).join('')}
      </div>`);
    }
    if (state?.error) {
      sections.push(`<p class="launcher-hits-note">${escapeHtml(state.error)}</p>`);
    }
    hitsEl.innerHTML = sections.join('');
    hitsEl.hidden = !sections.length;
  }

  function render() {
    const q = query.trim();
    answer = q ? computeAnswer(q) : null;
    if (searchState.query !== q) {
      searchState = { query: q, notes: [], files: [], projects: [], loading: true, error: '' };
    }
    renderGrid();
    renderHits();
    syncChrome();
  }

  const runSearch = debounce(async () => {
    const q = query.trim();
    if (!q) return;
    const seq = ++searchSeq;
    try {
      const data = await api.search(q);
      if (seq !== searchSeq || query.trim() !== q) return;
      searchState = { query: q, notes: data.notes || [], files: data.files || [], projects: data.projects || [], loading: false, error: '' };
    } catch (error) {
      if (seq !== searchSeq || query.trim() !== q) return;
      searchState = { query: q, notes: [], files: [], projects: [], loading: false, error: `Search is unavailable: ${error.message}` };
    }
    if (open) {
      renderHits();
      syncChrome();
    }
  }, 140);

  function openLauncher() {
    layer.hidden = false;
    setExpanded(true);
    query = '';
    selected = 0;
    search.value = '';
    searchState = { query: '', notes: [], files: [], projects: [], loading: false, error: '' };
    runSearch.cancel();
    searchSeq += 1;
    render();
    requestAnimationFrame(() => {
      search.focus({ preventScroll: true });
      updateSelection({ scroll: true });
    });
  }

  function closeLauncher({ returnFocus = true } = {}) {
    if (!open) return;
    layer.hidden = true;
    setExpanded(false);
    runSearch.cancel();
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

  async function activateHit(element) {
    if (!element) return;
    const kind = element.dataset.kind;
    if (kind === 'calc') {
      const value = element.dataset.value || '';
      closeLauncher({ returnFocus: false });
      try {
        await navigator.clipboard.writeText(value);
        toast(`Copied ${value} to the clipboard.`);
      } catch {
        toast(`Answer: ${value}`);
      }
      return;
    }
    if (kind === 'note') {
      const noteId = element.dataset.noteId;
      closeLauncher({ returnFocus: false });
      ctx.openApp('notes', { noteId });
      return;
    }
    if (kind === 'file') {
      const file = element.dataset.filePath;
      closeLauncher({ returnFocus: false });
      ctx.openApp('files', { file });
      return;
    }
    if (kind === 'project') {
      const folder = element.dataset.folder;
      closeLauncher({ returnFocus: false });
      ctx.recordRecent({ app: 'files', type: 'folder', title: element.querySelector('strong')?.textContent || folder, subtitle: 'Project folder', path: folder });
      ctx.openApp('files', { folder });
    }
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
    render();
    if (query.trim()) runSearch();
    else { runSearch.cancel(); searchSeq += 1; }
  });

  search.addEventListener('keydown', (event) => {
    const items = selectables();
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!items.length) return;
      selected = (selected + 1) % items.length;
      updateSelection({ scroll: true });
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!items.length) return;
      selected = (selected - 1 + items.length) % items.length;
      updateSelection({ scroll: true });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const item = items[selected];
      if (!item) return;
      if (item.dataset.launch) launch(item.dataset.launch);
      else activateHit(item);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeLauncher();
    } else if (event.key === 'Home') {
      if (!items.length) return;
      event.preventDefault();
      selected = 0;
      updateSelection({ scroll: true });
    } else if (event.key === 'End') {
      if (!items.length) return;
      event.preventDefault();
      selected = items.length - 1;
      updateSelection({ scroll: true });
    }
  });

  grid.addEventListener('click', (event) => {
    const item = event.target.closest('[data-launch]');
    if (item) launch(item.dataset.launch);
  });
  hitsEl.addEventListener('click', (event) => {
    const hit = event.target.closest('.launcher-hit');
    if (hit) activateHit(hit);
  });

  const keepFocus = (event) => {
    // Keep focus on the search field so keyboard and mouse stay in sync.
    if (event.target === scrim) return;
    event.preventDefault();
  };
  grid.addEventListener('pointerdown', keepFocus);
  hitsEl.addEventListener('pointerdown', keepFocus);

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
