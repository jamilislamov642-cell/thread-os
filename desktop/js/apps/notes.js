import { api } from '../api.js';
import { icon, mountIcons } from '../icons.js';
import { escapeHtml, debounce, formatRelative, confirmDialog, toast, $ } from '../ui.js';

function saveMarkup(state) {
  if (state === 'saving') return `${icon('clock')}<span>Saving…</span>`;
  if (state === 'error') return `${icon('alert')}<span>Not saved</span>`;
  if (state === 'unsaved') return `${icon('edit')}<span>Unsaved</span>`;
  return `${icon('check')}<span>Saved</span>`;
}

export function mount(root, ctx, host) {
  root.innerHTML = `
    <div class="app notes-app">
      <aside class="notes-sidebar" aria-label="Notes list">
        <div class="notes-side-head">
          <button class="btn btn-primary" id="notesNew" type="button"><span data-icon="plus"></span>New note</button>
          <label class="notes-search" for="notesSearch">
            <span data-icon="search"></span>
            <input id="notesSearch" type="search" placeholder="Search notes" autocomplete="off" aria-label="Search notes">
          </label>
        </div>
        <div class="notes-list" id="notesList" role="listbox" aria-label="Saved notes"></div>
      </aside>
      <section class="notes-editor" id="notesEditor">
        <div class="app-loading"><span class="spinner"></span>Opening your notes…</div>
      </section>
    </div>`;
  mountIcons(root);

  const listEl = root.querySelector('#notesList');
  const editorEl = root.querySelector('#notesEditor');
  const searchEl = root.querySelector('#notesSearch');
  let notes = [];
  let activeId = null;
  let query = '';
  let pendingOpenId = null;
  let editorBuilt = false;
  let destroyed = false;

  const titleEl = () => editorEl.querySelector('#noteTitle');
  const bodyEl = () => editorEl.querySelector('#noteBody');
  const stateEl = () => editorEl.querySelector('#noteSaveState');
  const metaEl = () => editorEl.querySelector('#noteMeta');

  function activeNote() {
    return notes.find((note) => note.id === activeId) || null;
  }

  function setSaveState(state) {
    const el = stateEl();
    if (!el) return;
    el.dataset.state = state;
    el.innerHTML = saveMarkup(state);
  }

  function visibleNotes() {
    const q = query.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter((note) => `${note.title} ${note.body}`.toLowerCase().includes(q));
  }

  function renderList() {
    const visible = visibleNotes();
    if (!notes.length) {
      listEl.innerHTML = '<p class="notes-list-empty">No notes yet. Create one to start writing.</p>';
      return;
    }
    if (!visible.length) {
      listEl.innerHTML = '<p class="notes-list-empty">No notes match that search.</p>';
      return;
    }
    listEl.innerHTML = visible.map((note) => {
      const preview = note.body.replace(/\s+/g, ' ').trim().slice(0, 80) || 'No text yet';
      return `<button class="note-row${note.id === activeId ? ' is-active' : ''}" type="button" role="option" aria-selected="${note.id === activeId}" data-note-id="${escapeHtml(note.id)}">
        <strong>${escapeHtml(note.title || 'Untitled note')}</strong>
        <span>${escapeHtml(preview)}</span>
      </button>`;
    }).join('');
  }

  function buildEditor() {
    editorEl.innerHTML = `
      <input class="note-title-input" id="noteTitle" type="text" maxlength="120" placeholder="Note title" aria-label="Note title" spellcheck="false">
      <div class="note-toolbar">
        <span class="save-state" id="noteSaveState" data-state="saved">${saveMarkup('saved')}</span>
        <span id="noteMeta"></span>
        <span class="spacer"></span>
        <button class="icon-btn is-danger" id="noteDelete" type="button" aria-label="Delete note" title="Delete note"><span data-icon="trash"></span></button>
      </div>
      <textarea class="note-body-input" id="noteBody" placeholder="Start writing…" aria-label="Note text"></textarea>`;
    mountIcons(editorEl);

    const title = titleEl();
    const body = bodyEl();
    title.addEventListener('input', onEdit);
    body.addEventListener('input', onEdit);
    editorEl.querySelector('#noteDelete').addEventListener('click', removeActive);
    editorBuilt = true;
  }

  function renderEditor() {
    const note = activeNote();
    if (!note) {
      editorBuilt = false;
      editorEl.innerHTML = `
        <div class="notes-empty">
          <span class="tile tile-violet"><span data-icon="note"></span></span>
          <strong>${notes.length ? 'Pick a note' : 'A blank page, ready when you are'}</strong>
          <p>${notes.length ? 'Choose a note from the list to read or edit it.' : 'Notes are saved on this computer and stay here after you restart Thread OS.'}</p>
          ${notes.length ? '' : '<button class="btn btn-primary" id="notesEmptyNew" type="button"><span data-icon="plus"></span>New note</button>'}
        </div>`;
      mountIcons(editorEl);
      return;
    }
    if (!editorBuilt) buildEditor();
    titleEl().value = note.title;
    bodyEl().value = note.body;
    const meta = metaEl();
    if (meta) meta.textContent = `Edited ${formatRelative(note.updatedAt)}`;
    setSaveState('saved');
  }

  async function saveNote(noteId, title, body) {
    if (destroyed) { /* still finish the request so work is not lost on close */ }
    const target = notes.find((note) => note.id === noteId);
    const cleanTitle = title.trim() || 'Untitled note';
    if (target && target.title === cleanTitle && target.body === body && target.updatedAt) {
      setSaveState('saved');
      return;
    }
    if (noteId === activeId && !pending) setSaveState('saving');
    try {
      const saved = await api.saveNote(noteId, { title: cleanTitle, body });
      const index = notes.findIndex((note) => note.id === noteId);
      // If the user typed again while this request was in flight, keep the newer draft pending.
      const newerDraft = pending && pending.id === noteId && (pending.title !== saved.title || pending.body !== saved.body);
      if (index >= 0 && !newerDraft) notes[index] = saved;
      if (noteId === activeId && !newerDraft) {
        setSaveState('saved');
        if (metaEl()) metaEl().textContent = `Edited ${formatRelative(saved.updatedAt)}`;
      }
      if (query) renderList();
    } catch (error) {
      if (noteId === activeId) setSaveState('error');
      toast(`Could not save the note: ${error.message}`, { type: 'error' });
    }
  }

  let pending = null;
  const debouncedSave = debounce(() => {
    if (!pending) return;
    const { id, title, body } = pending;
    pending = null;
    saveNote(id, title, body);
  }, 650);

  function flushPending() {
    if (!pending) return;
    const { id, title, body } = pending;
    pending = null;
    debouncedSave.cancel();
    return saveNote(id, title, body);
  }

  function onEdit() {
    const note = activeNote();
    if (!note) return;
    // Keep the saved note object unchanged until the server confirms the write. This lets
    // saveNote tell a real edit from a no-op, and avoids showing a failed draft as saved.
    const nextTitle = titleEl().value.trim() || 'Untitled note';
    const nextBody = bodyEl().value;
    pending = { id: note.id, title: nextTitle, body: nextBody };
    setSaveState('saving');
    if (metaEl()) metaEl().textContent = 'Saving changes…';
    const preview = nextBody.replace(/\s+/g, ' ').trim().slice(0, 80) || 'No text yet';
    const row = listEl.querySelector(`[data-note-id="${CSS.escape(note.id)}"]`);
    if (row) {
      row.querySelector('strong').textContent = nextTitle;
      row.querySelector('span').textContent = preview;
    }
    debouncedSave();
  }

  function selectNote(id, { record = true } = {}) {
    if (pending && pending.id !== id) flushPending();
    activeId = id;
    renderList();
    renderEditor();
    const note = activeNote();
    if (note && record) {
      ctx.recordRecent({ app: 'notes', type: 'note', title: note.title, subtitle: 'Note', noteId: note.id });
    }
  }

  async function createNote() {
    if (pending) await flushPending();
    try {
      const note = await api.createNote({ title: 'Untitled note', body: '' });
      notes.unshift(note);
      query = '';
      searchEl.value = '';
      selectNote(note.id, { record: true });
      titleEl()?.focus();
      titleEl()?.select();
      ctx.refreshWorkspace();
    } catch (error) {
      toast(`Could not create the note: ${error.message}`, { type: 'error' });
    }
  }

  async function removeActive() {
    const note = activeNote();
    if (!note) return;
    const ok = await confirmDialog({
      title: 'Delete this note?',
      message: `“${note.title}” will be removed from this computer. This cannot be undone.`,
      confirmLabel: 'Delete note',
      danger: true,
      iconName: 'trash'
    });
    if (!ok) return;
    try {
      debouncedSave.cancel();
      pending = null;
      await api.deleteNote(note.id);
      notes = notes.filter((item) => item.id !== note.id);
      activeId = null;
      const next = visibleNotes()[0] || notes[0] || null;
      activeId = next ? next.id : null;
      renderList();
      renderEditor();
      ctx.refreshWorkspace();
    } catch (error) {
      toast(`Could not delete the note: ${error.message}`, { type: 'error' });
    }
  }

  async function load() {
    editorEl.innerHTML = '<div class="app-loading"><span class="spinner"></span>Opening your notes…</div>';
    try {
      notes = await api.notes();
      if (query) searchEl.value = query;
      const target = pendingOpenId && notes.find((note) => note.id === pendingOpenId);
      pendingOpenId = null;
      activeId = target ? target.id : (notes.find((note) => note.id === activeId)?.id || notes[0]?.id || null);
      renderList();
      renderEditor();
    } catch (error) {
      editorBuilt = false;
      editorEl.innerHTML = `<div class="notes-empty"><span class="tile tile-rose"><span data-icon="alert"></span></span><strong>Notes could not load</strong><p>${escapeHtml(error.message)}</p><button class="btn btn-primary" id="notesRetry" type="button">Try again</button></div>`;
      mountIcons(editorEl);
    }
  }

  const onClick = (event) => {
    const row = event.target.closest('[data-note-id]');
    if (row) { selectNote(row.dataset.noteId); return; }
    if (event.target.closest('#notesNew, #notesEmptyNew')) { createNote(); return; }
    if (event.target.closest('#notesRetry')) { load(); return; }
  };

  const onKey = (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      if (!host.window.classList.contains('is-active')) return;
      event.preventDefault();
      flushPending?.();
    }
  };

  const onOpen = (event) => {
    const noteId = event.detail?.noteId;
    if (!noteId) return;
    if (notes.some((note) => note.id === noteId)) selectNote(noteId);
    else pendingOpenId = noteId;
  };

  searchEl.addEventListener('input', () => { query = searchEl.value; renderList(); });
  root.addEventListener('click', onClick);
  window.addEventListener('keydown', onKey);
  host.window.addEventListener('app:open', onOpen);
  load();

  return () => {
    destroyed = true;
    if (pending) {
      const { id, title, body } = pending;
      pending = null;
      debouncedSave.cancel();
      api.saveNote(id, { title, body }).catch(() => {});
    }
    debouncedSave.cancel();
    root.removeEventListener('click', onClick);
    window.removeEventListener('keydown', onKey);
    host.window.removeEventListener('app:open', onOpen);
  };
}
