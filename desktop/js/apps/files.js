import { api } from '../api.js';
import { icon, mountIcons } from '../icons.js';
import { escapeHtml, formatBytes, confirmDialog, promptDialog, toast, $ } from '../ui.js';

const PLACES = [
  { name: 'Files', path: '', icon: 'home' },
  { name: 'Documents', path: 'Documents', icon: 'file-text' },
  { name: 'Projects', path: 'Projects', icon: 'layers' },
  { name: 'Downloads', path: 'Downloads', icon: 'download' },
  { name: 'Pictures', path: 'Pictures', icon: 'image' }
];

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.ico']);

function shortDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) }).format(date);
}

function validateName(name) {
  if (!name) return 'Enter a name.';
  if (name.length > 80) return 'Names must be 80 characters or fewer.';
  if (/[<>:"/\\|?*\u0000-\u001f]/.test(name)) return 'Names cannot contain / \\ : * ? " < > |.';
  if (name === '.' || name === '..' || name.endsWith('.')) return 'That name is not allowed.';
  return '';
}

function parentOf(path) {
  if (!path) return '';
  const index = path.lastIndexOf('/');
  return index > 0 ? path.slice(0, index) : '';
}

function baseName(path) {
  if (!path) return 'Files';
  return path.slice(path.lastIndexOf('/') + 1);
}

export function mount(root, ctx, host) {
  root.innerHTML = `
    <div class="app files-app">
      <div class="files-top">
        <button class="icon-btn" id="filesUp" type="button" aria-label="Go up one folder" title="Up one folder"><span data-icon="arrow-up"></span></button>
        <button class="icon-btn" id="filesRefresh" type="button" aria-label="Refresh folder" title="Refresh"><span data-icon="refresh"></span></button>
        <nav class="files-path" id="filesPath" aria-label="Current folder"></nav>
        <label class="files-search" for="filesSearch">
          <span data-icon="search"></span>
          <input id="filesSearch" type="search" placeholder="Filter files" autocomplete="off" aria-label="Filter files in this folder">
        </label>
      </div>
      <div class="files-body">
        <aside class="files-side" aria-label="Places">
          <p class="files-side-title">Places</p>
          <div id="filesPlaces"></div>
          <div class="files-tip">Double-click a text file to open its editor. Use the toolbar to create, rename, or delete items.</div>
        </aside>
        <section class="files-list-wrap">
          <div class="files-toolbar">
            <button class="btn btn-ghost" id="filesNewFolder" type="button"><span data-icon="folder"></span>New folder</button>
            <button class="btn btn-ghost" id="filesNewFile" type="button"><span data-icon="file-plus"></span>New file</button>
            <button class="btn btn-ghost" id="filesRename" type="button" disabled><span data-icon="edit"></span>Rename</button>
            <button class="btn btn-ghost" id="filesDelete" type="button" disabled><span data-icon="trash"></span>Delete</button>
            <span class="files-count" id="filesCount"></span>
          </div>
          <div class="files-list" id="filesList" role="listbox" aria-label="Files in this folder"></div>
        </section>
        <aside class="files-preview" id="filesPreview" aria-label="File preview"></aside>
      </div>
    </div>`;
  mountIcons(root);

  const pathEl = root.querySelector('#filesPath');
  const placesEl = root.querySelector('#filesPlaces');
  const listEl = root.querySelector('#filesList');
  const previewEl = root.querySelector('#filesPreview');
  const searchEl = root.querySelector('#filesSearch');
  const countEl = root.querySelector('#filesCount');
  const upBtn = root.querySelector('#filesUp');
  const refreshBtn = root.querySelector('#filesRefresh');
  const renameBtn = root.querySelector('#filesRename');
  const deleteBtn = root.querySelector('#filesDelete');

  const state = {
    path: '',
    breadcrumbs: [{ name: 'Files', path: '' }],
    entries: [],
    selected: null,
    filter: '',
    loading: true,
    preview: null,
    previewSeq: 0,
    error: null
  };

  function activePlace() {
    let match = PLACES[0];
    for (const place of PLACES) {
      if (place.path && (state.path === place.path || state.path.startsWith(`${place.path}/`))) {
        if (place.path.length > match.path.length) match = place;
      }
    }
    return match;
  }

  function renderPlaces() {
    const active = activePlace();
    placesEl.innerHTML = PLACES.map((place) => `<button class="files-place${place.path === active.path ? ' is-active' : ''}" type="button" data-place="${escapeHtml(place.path)}">${icon(place.icon)}<span>${escapeHtml(place.name)}</span></button>`).join('');
  }

  function renderPath() {
    pathEl.innerHTML = state.breadcrumbs.map((crumb, index) => `${index ? icon('chevron-right') : ''}<button class="crumb" type="button" data-crumb="${escapeHtml(crumb.path)}">${escapeHtml(crumb.name)}</button>`).join('');
    pathEl.scrollLeft = pathEl.scrollWidth;
  }

  function fileVisual(entry) {
    if (entry.type === 'folder') return { cls: 'is-folder', icon: 'folder' };
    if (IMAGE_EXT.has(entry.extension)) return { cls: 'is-image', icon: 'image' };
    return { cls: 'is-file', icon: 'file-text' };
  }

  function toolbarState() {
    upBtn.disabled = !state.path;
    refreshBtn.disabled = state.loading;
    const hasSelection = Boolean(state.selected);
    renameBtn.disabled = !hasSelection;
    deleteBtn.disabled = !hasSelection;
  }

  function renderList() {
    if (state.loading) {
      listEl.innerHTML = '<div class="app-loading" style="padding:34px 0"><span class="spinner"></span>Opening folder…</div>';
      countEl.textContent = '';
      toolbarState();
      return;
    }
    if (state.error) {
      listEl.innerHTML = `<div class="empty-state files-empty"><span class="empty-icon">${icon('alert')}</span><strong>Folder could not open</strong><span>${escapeHtml(state.error)}</span><button class="btn btn-ghost btn-small" type="button" data-files-retry style="margin-top:8px">Try again</button></div>`;
      countEl.textContent = '';
      toolbarState();
      return;
    }
    const q = state.filter.trim().toLowerCase();
    const visible = q ? state.entries.filter((entry) => entry.name.toLowerCase().includes(q)) : state.entries;
    countEl.textContent = q ? `${visible.length} of ${state.entries.length}` : `${state.entries.length} item${state.entries.length === 1 ? '' : 's'}`;
    if (!state.entries.length) {
      listEl.innerHTML = `<div class="empty-state files-empty"><span class="empty-icon">${icon('folder')}</span><strong>This folder is empty</strong><span>Create a file or folder to get started.</span></div>`;
    } else if (!visible.length) {
      listEl.innerHTML = `<div class="empty-state files-empty"><span class="empty-icon">${icon('search')}</span><strong>No matches</strong><span>No files in this folder match “${escapeHtml(q)}”.</span></div>`;
    } else {
      listEl.innerHTML = visible.map((entry) => {
        const visual = fileVisual(entry);
        const selected = state.selected?.path === entry.path;
        return `<button class="file-row${selected ? ' is-selected' : ''}" type="button" role="option" aria-selected="${selected}" data-path="${escapeHtml(entry.path)}" data-type="${entry.type}">
          <span class="file-icon ${visual.cls}">${icon(visual.icon)}</span>
          <span class="file-name">${escapeHtml(entry.name)}</span>
          <span class="file-date">${shortDate(entry.modified)}</span>
          <span class="file-size">${entry.type === 'folder' ? '—' : formatBytes(entry.size)}</span>
          <span class="row-arrow">${icon(entry.type === 'folder' ? 'chevron-right' : 'edit')}</span>
        </button>`;
      }).join('');
    }
    toolbarState();
  }

  function setPreviewState(el, stateName, label) {
    if (!el) return;
    el.dataset.state = stateName;
    const icons = { saved: 'check', saving: 'clock', error: 'alert', unsaved: 'edit' };
    el.innerHTML = `${icon(icons[stateName] || 'check')}<span>${escapeHtml(label)}</span>`;
  }

  function renderPreview(entry, { record = false, focusEditor = false } = {}) {
    const seq = ++state.previewSeq;
    state.preview = null;
    if (!entry) {
      previewEl.innerHTML = `<div class="preview-empty"><span class="tile tile-muted">${icon('file-text')}</span>Select a file to preview it or edit its text. Folders open with a double-click.</div>`;
      return;
    }
    const visual = fileVisual(entry);
    const head = `<div class="preview-head"><span class="tile ${entry.type === 'folder' ? 'tile-amber' : 'tile-violet'}">${icon(visual.icon)}</span><span class="preview-head-copy"><span class="preview-name">${escapeHtml(entry.name)}</span><span class="preview-meta">${entry.type === 'folder' ? 'Folder' : `${formatBytes(entry.size)} · ${shortDate(entry.modified)}`}</span></span></div>`;
    if (entry.type === 'folder') {
      previewEl.innerHTML = `${head}<div class="preview-info"><span class="tile tile-amber">${icon('folder')}</span><strong>${escapeHtml(entry.name)}</strong><br>Double-click this folder in the list, or open it here.<div style="margin-top:10px"><button class="btn btn-primary btn-small" type="button" data-preview-open="${escapeHtml(entry.path)}">Open folder</button></div></div>`;
      return;
    }
    if (IMAGE_EXT.has(entry.extension)) {
      previewEl.innerHTML = `${head}<div class="preview-info"><span class="tile tile-mint">${icon('image')}</span><strong>Image file</strong><br>Images can be previewed in Files, but this build does not include an image viewer or editor.</div>`;
      return;
    }
    previewEl.innerHTML = `${head}<div class="app-loading"><span class="spinner"></span>Opening file…</div>`;
    api.readFile(entry.path).then((result) => {
      if (seq !== state.previewSeq || !root.isConnected) return;
      previewEl.innerHTML = `${head}
        <textarea class="preview-editor" id="previewEditor" spellcheck="false" aria-label="Edit ${escapeHtml(entry.name)}"></textarea>
        <div class="preview-actions">
          <span class="save-state" id="previewSaveState" data-state="saved">${icon('check')}<span>Saved</span></span>
          <button class="btn btn-primary btn-small" id="previewSave" type="button" disabled>Save</button>
        </div>`;
      const editor = previewEl.querySelector('#previewEditor');
      editor.value = result.content;
      state.preview = { entry, content: result.content, textarea: editor, saving: false };
      const saveBtn = previewEl.querySelector('#previewSave');
      const saveState = previewEl.querySelector('#previewSaveState');
      const markDirty = () => {
        if (!state.preview) return;
        const dirty = editor.value !== state.preview.content;
        saveBtn.disabled = !dirty;
        setPreviewState(saveState, dirty ? 'unsaved' : 'saved', dirty ? 'Unsaved changes' : 'Saved');
      };
      editor.addEventListener('input', markDirty);
      editor.addEventListener('keydown', (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
          event.preventDefault();
          savePreview();
        }
      });
      saveBtn.addEventListener('click', savePreview);
      if (record) {
        ctx.recordRecent({ app: 'files', type: 'file', title: entry.name, subtitle: `Edited in ${state.path || 'Files'}`, path: entry.path });
      }
      if (focusEditor) {
        editor.focus();
        editor.setSelectionRange(editor.value.length, editor.value.length);
      }
    }).catch((error) => {
      if (seq !== state.previewSeq || !root.isConnected) return;
      previewEl.innerHTML = `${head}<div class="preview-info"><span class="tile tile-amber">${icon('file-text')}</span><strong>No text preview</strong><br>${escapeHtml(error.message)}</div>`;
    });
  }

  function selectEntry(entry, options = {}) {
    state.selected = entry;
    root.querySelectorAll('.file-row').forEach((row) => {
      const on = row.dataset.path === entry.path;
      row.classList.toggle('is-selected', on);
      row.setAttribute('aria-selected', String(on));
    });
    renderPreview(entry, options);
    toolbarState();
  }

  async function savePreview() {
    const preview = state.preview;
    if (!preview || preview.saving) return;
    const editor = preview.textarea;
    if (editor.value === preview.content) return;
    preview.saving = true;
    const saveBtn = previewEl.querySelector('#previewSave');
    const saveState = previewEl.querySelector('#previewSaveState');
    if (saveBtn) saveBtn.disabled = true;
    setPreviewState(saveState, 'saving', 'Saving…');
    try {
      const saved = await api.saveFile(preview.entry.path, editor.value);
      preview.content = editor.value;
      preview.entry.size = saved.size;
      preview.entry.modified = saved.modified;
      preview.saving = false;
      setPreviewState(saveState, 'saved', 'Saved');
      ctx.recordRecent({ app: 'files', type: 'file', title: preview.entry.name, subtitle: `Edited in ${state.path || 'Files'}`, path: preview.entry.path });
      renderList();
      selectEntry(state.entries.find((entry) => entry.path === preview.entry.path) || preview.entry);
      const newEditor = previewEl.querySelector('#previewEditor');
      if (newEditor) { newEditor.value = preview.content; state.preview = { entry: preview.entry, content: preview.content, textarea: newEditor, saving: false }; }
    } catch (error) {
      preview.saving = false;
      setPreviewState(saveState, 'error', 'Not saved');
      toast(`Could not save the file: ${error.message}`, { type: 'error' });
    }
  }

  async function load(path = '', { selectFile = null, focusEditor = false } = {}) {
    state.loading = true;
    state.error = null;
    state.filter = '';
    searchEl.value = '';
    renderList();
    try {
      const data = await api.files(path);
      state.path = data.path;
      state.breadcrumbs = data.breadcrumbs;
      state.entries = data.entries;
      state.loading = false;
      const wanted = selectFile !== null ? selectFile : state.selected?.path;
      state.selected = state.entries.find((entry) => entry.path === wanted) || null;
      renderPlaces();
      renderPath();
      renderList();
      renderPreview(state.selected, { focusEditor, record: Boolean(state.selected && selectFile) });
    } catch (error) {
      state.loading = false;
      state.error = error.message;
      state.entries = [];
      state.selected = null;
      renderList();
      renderPreview(null);
    }
  }

  async function activateEntry(entry) {
    if (entry.type === 'folder') {
      ctx.recordRecent({ app: 'files', type: 'folder', title: entry.name, subtitle: 'Folder', path: entry.path });
      await load(entry.path);
      return;
    }
    renderPreview(entry, { record: true, focusEditor: true });
  }

  async function newFolder() {
    const name = await promptDialog({
      title: 'New folder',
      message: `Create a folder in ${state.path || 'Files'}.`,
      label: 'Folder name',
      placeholder: 'Folder name',
      confirmLabel: 'Create folder',
      iconName: 'folder',
      validate: validateName
    });
    if (name === null) return;
    try {
      const made = await api.makeFolder(state.path, name);
      toast(`Created folder “${name}”.`);
      await load(state.path, { selectFile: made.path });
    } catch (error) {
      toast(error.message, { type: 'error' });
    }
  }

  async function newFile() {
    const name = await promptDialog({
      title: 'New text file',
      message: `Create a file in ${state.path || 'Files'}. You can edit it as soon as it opens.`,
      label: 'File name',
      placeholder: 'untitled.md',
      value: 'untitled.md',
      confirmLabel: 'Create file',
      iconName: 'file-plus',
      validate: validateName
    });
    if (name === null) return;
    try {
      const made = await api.makeFile(state.path, name, '');
      toast(`Created “${name}”.`);
      await load(state.path, { selectFile: made.path, focusEditor: true });
    } catch (error) {
      toast(error.message, { type: 'error' });
    }
  }

  async function renameSelected() {
    const entry = state.selected;
    if (!entry) return;
    const name = await promptDialog({
      title: entry.type === 'folder' ? 'Rename folder' : 'Rename file',
      message: 'Use a new name in the same folder.',
      label: 'New name',
      value: entry.name,
      confirmLabel: 'Rename',
      iconName: 'edit',
      validate: validateName
    });
    if (name === null || name === entry.name) return;
    try {
      const renamed = await api.renameFile(entry.path, name);
      toast(`Renamed to “${name}”.`);
      await load(state.path, { selectFile: renamed.path });
    } catch (error) {
      toast(error.message, { type: 'error' });
    }
  }

  async function deleteSelected() {
    const entry = state.selected;
    if (!entry) return;
    const isFolder = entry.type === 'folder';
    const ok = await confirmDialog({
      title: isFolder ? 'Delete this folder?' : 'Delete this file?',
      message: isFolder
        ? `“${entry.name}” and everything inside it will be removed from this computer. This cannot be undone.`
        : `“${entry.name}” will be removed from this computer. This cannot be undone.`,
      confirmLabel: isFolder ? 'Delete folder' : 'Delete file',
      danger: true,
      iconName: 'trash'
    });
    if (!ok) return;
    try {
      await api.deleteFile(entry.path);
      toast(`Deleted “${entry.name}”.`);
      state.selected = null;
      await load(state.path);
      ctx.refreshWorkspace();
    } catch (error) {
      toast(error.message, { type: 'error' });
    }
  }

  const onPlacesClick = (event) => {
    const button = event.target.closest('[data-place]');
    if (!button) return;
    load(button.dataset.place);
  };

  const onPathClick = (event) => {
    const button = event.target.closest('[data-crumb]');
    if (!button) return;
    load(button.dataset.crumb);
  };

  const onListClick = (event) => {
    if (event.target.closest('[data-files-retry]')) { load(state.path); return; }
    const row = event.target.closest('.file-row');
    if (!row) return;
    const entry = state.entries.find((item) => item.path === row.dataset.path);
    if (entry) selectEntry(entry);
  };

  const onListDouble = (event) => {
    const row = event.target.closest('.file-row');
    if (!row) return;
    const entry = state.entries.find((item) => item.path === row.dataset.path);
    if (entry) activateEntry(entry);
  };

  const onPreviewClick = (event) => {
    const open = event.target.closest('[data-preview-open]');
    if (open) {
      const entry = state.entries.find((item) => item.path === open.dataset.previewOpen);
      if (entry) activateEntry(entry);
    }
  };

  upBtn.addEventListener('click', () => { if (state.path) load(parentOf(state.path)); });
  refreshBtn.addEventListener('click', () => load(state.path, { selectFile: state.selected?.path || null }));
  root.querySelector('#filesNewFolder').addEventListener('click', newFolder);
  root.querySelector('#filesNewFile').addEventListener('click', newFile);
  renameBtn.addEventListener('click', renameSelected);
  deleteBtn.addEventListener('click', deleteSelected);
  searchEl.addEventListener('input', () => { state.filter = searchEl.value; renderList(); });
  placesEl.addEventListener('click', onPlacesClick);
  pathEl.addEventListener('click', onPathClick);
  listEl.addEventListener('click', onListClick);
  listEl.addEventListener('dblclick', onListDouble);
  previewEl.addEventListener('click', onPreviewClick);

  const onOpen = (event) => {
    const detail = event.detail || {};
    if (detail.file) {
      load(parentOf(detail.file), { selectFile: detail.file, focusEditor: Boolean(detail.edit) });
    } else if (detail.folder !== undefined) {
      load(detail.folder);
    } else if (detail.path !== undefined) {
      load(detail.path);
    }
  };
  host.window.addEventListener('app:open', onOpen);

  // Focus the editor when a new file is created from the toolbar.

  load();

  return () => {
    state.previewSeq += 1;
    placesEl.removeEventListener('click', onPlacesClick);
    pathEl.removeEventListener('click', onPathClick);
    listEl.removeEventListener('click', onListClick);
    listEl.removeEventListener('dblclick', onListDouble);
    previewEl.removeEventListener('click', onPreviewClick);
    host.window.removeEventListener('app:open', onOpen);
  };
}
