import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { HttpError } from './errors.js';

export const APP_IDS = ['browser', 'files', 'notes', 'calculator', 'monitor', 'focus', 'terminal', 'settings'];
export const WALLPAPERS = ['aurora', 'midnight', 'nebula', 'graphite', 'ember', 'glacier'];
export const ACCENTS = ['sky', 'violet', 'mint', 'rose', 'amber', 'orchid'];
export const PROJECT_TYPES = ['Starter', 'Writing', 'Design'];

const DEFAULT_PREFERENCES = Object.freeze({
  wallpaper: 'aurora',
  accent: 'sky',
  animations: true,
  pinnedApps: [...APP_IDS],
  quickNote: '',
  raccoon: { enabled: true, x: 88.5, y: 80 }
});

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function cleanString(value, max) {
  return String(value ?? '').replace(/\u0000/g, '').trim().slice(0, max);
}

function atomicWrite(file, value) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, file);
}

function readJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) return structuredClone(fallback);
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    console.error(`[threados] Could not read ${path.basename(file)}: ${error.message}. Using defaults.`);
    return structuredClone(fallback);
  }
}

function validateProjectName(rawName) {
  const name = cleanString(rawName, 60);
  if (!name) throw new HttpError(400, 'Give the project a name.');
  if (name.length > 40) throw new HttpError(400, 'Project names must be 40 characters or fewer.');
  if (/[<>:"/\\|?*\u0000-\u001f]/.test(name)) throw new HttpError(400, 'Project names cannot contain / \\ : * ? " < > |.');
  if (name === '.' || name === '..' || name.endsWith('.')) throw new HttpError(400, 'That project name is not allowed.');
  return name;
}

export function createStore({ dataDir, files }) {
  fs.mkdirSync(dataDir, { recursive: true });
  const file = (name) => path.join(dataDir, name);
  const now = () => new Date().toISOString();

  // ---------- preferences ----------
  function readPreferencesRaw() {
    const raw = readJson(file('preferences.json'), DEFAULT_PREFERENCES);
    return raw && typeof raw === 'object' ? raw : structuredClone(DEFAULT_PREFERENCES);
  }

  function getPreferences() {
    const raw = readPreferencesRaw();
    const raccoon = raw.raccoon && typeof raw.raccoon === 'object' ? raw.raccoon : {};
    const pins = Array.isArray(raw.pinnedApps) ? raw.pinnedApps.filter((id) => APP_IDS.includes(id)) : DEFAULT_PREFERENCES.pinnedApps;
    return {
      wallpaper: WALLPAPERS.includes(raw.wallpaper) ? raw.wallpaper : DEFAULT_PREFERENCES.wallpaper,
      accent: ACCENTS.includes(raw.accent) ? raw.accent : DEFAULT_PREFERENCES.accent,
      animations: raw.animations !== false,
      pinnedApps: [...new Set(pins)],
      quickNote: typeof raw.quickNote === 'string' ? raw.quickNote.slice(0, 4000) : '',
      raccoon: {
        enabled: raccoon.enabled !== false,
        x: Number.isFinite(Number(raccoon.x)) ? clamp(Number(raccoon.x), 0, 100) : DEFAULT_PREFERENCES.raccoon.x,
        y: Number.isFinite(Number(raccoon.y)) ? clamp(Number(raccoon.y), 0, 100) : DEFAULT_PREFERENCES.raccoon.y
      }
    };
  }

  function savePreferences(patch) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new HttpError(400, 'Send a preferences object.');
    const next = getPreferences();
    if ('wallpaper' in patch) {
      if (!WALLPAPERS.includes(patch.wallpaper)) throw new HttpError(400, 'Unknown wallpaper.');
      next.wallpaper = patch.wallpaper;
    }
    if ('accent' in patch) {
      if (!ACCENTS.includes(patch.accent)) throw new HttpError(400, 'Unknown accent colour.');
      next.accent = patch.accent;
    }
    if ('animations' in patch) {
      if (typeof patch.animations !== 'boolean') throw new HttpError(400, 'animations must be true or false.');
      next.animations = patch.animations;
    }
    if ('quickNote' in patch) {
      if (typeof patch.quickNote !== 'string') throw new HttpError(400, 'quickNote must be text.');
      next.quickNote = patch.quickNote.slice(0, 4000);
    }
    if ('pinnedApps' in patch) {
      if (!Array.isArray(patch.pinnedApps)) throw new HttpError(400, 'pinnedApps must be a list.');
      const pins = patch.pinnedApps.filter((id) => APP_IDS.includes(id));
      if (pins.length !== patch.pinnedApps.length) throw new HttpError(400, 'One or more pinned apps are unknown.');
      next.pinnedApps = [...new Set(pins)];
    }
    if ('raccoon' in patch) {
      if (!patch.raccoon || typeof patch.raccoon !== 'object') throw new HttpError(400, 'raccoon must be an object.');
      if ('enabled' in patch.raccoon) {
        if (typeof patch.raccoon.enabled !== 'boolean') throw new HttpError(400, 'raccoon.enabled must be true or false.');
        next.raccoon.enabled = patch.raccoon.enabled;
      }
      if ('x' in patch.raccoon) {
        const x = Number(patch.raccoon.x);
        if (!Number.isFinite(x)) throw new HttpError(400, 'raccoon.x must be a number.');
        next.raccoon.x = clamp(x, 4, 96);
      }
      if ('y' in patch.raccoon) {
        const y = Number(patch.raccoon.y);
        if (!Number.isFinite(y)) throw new HttpError(400, 'raccoon.y must be a number.');
        next.raccoon.y = clamp(y, 8, 92);
      }
    }
    atomicWrite(file('preferences.json'), next);
    return next;
  }

  // ---------- notes ----------
  const seedNotes = () => [{
    id: randomUUID(),
    title: 'Welcome to Thread OS',
    body: 'This note is saved on your computer.\n\nTry this:\n• Drag Riff, the raccoon, somewhere new.\n• Pin your favorite apps in Settings.\n• Create a project in Workspace.\n• Open Google from Riff\'s quick menu.\n\nYour notes stay here after you restart Thread OS.',
    createdAt: now(),
    updatedAt: now()
  }];

  function ensureNotes() {
    const notesFile = file('notes.json');
    if (!fs.existsSync(notesFile)) atomicWrite(notesFile, seedNotes());
    const list = readJson(notesFile, []);
    return Array.isArray(list) ? list : [];
  }

  function listNotes() {
    ensureNotes();
    const list = readJson(file('notes.json'), []);
    return [...list].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  }

  function saveNotes(list) {
    atomicWrite(file('notes.json'), list);
  }

  function createNote(input = {}) {
    const title = cleanString(input.title, 120) || 'Untitled note';
    const body = typeof input.body === 'string' ? input.body.slice(0, 200000) : '';
    const list = ensureNotes();
    const note = { id: randomUUID(), title, body, createdAt: now(), updatedAt: now() };
    list.push(note);
    saveNotes(list);
    recordActivity('note', `Created note “${note.title}”`);
    return note;
  }

  function updateNote(id, input = {}) {
    const list = ensureNotes();
    const note = list.find((item) => item.id === id);
    if (!note) throw new HttpError(404, 'That note no longer exists.');
    if ('title' in input) {
      if (typeof input.title !== 'string') throw new HttpError(400, 'Title must be text.');
      note.title = cleanString(input.title, 120) || 'Untitled note';
    }
    if ('body' in input) {
      if (typeof input.body !== 'string') throw new HttpError(400, 'Note body must be text.');
      note.body = input.body.slice(0, 200000);
    }
    note.updatedAt = now();
    saveNotes(list);
    recordActivity('note', `Updated note “${note.title}”`);
    return note;
  }

  function deleteNote(id) {
    const list = ensureNotes();
    const index = list.findIndex((item) => item.id === id);
    if (index < 0) throw new HttpError(404, 'That note no longer exists.');
    const [removed] = list.splice(index, 1);
    saveNotes(list);
    recordActivity('note', `Deleted note “${removed.title}”`);
    return { removed: removed.id };
  }

  // ---------- activity + recent ----------
  function loadList(name) {
    const value = readJson(file(name), []);
    return Array.isArray(value) ? value : [];
  }

  function recordActivity(kind, text) {
    const list = loadList('activity.json');
    const newest = list[0];
    if (newest && newest.kind === kind && newest.text === text && Date.now() - Date.parse(newest.time || 0) < 45000) return;
    list.unshift({ id: randomUUID(), kind: cleanString(kind, 24), text: cleanString(text, 180), time: now() });
    atomicWrite(file('activity.json'), list.slice(0, 40));
  }

  function addRecent(input = {}) {
    const app = cleanString(input.app, 24);
    if (!app) throw new HttpError(400, 'Recent items need an app.');
    const title = cleanString(input.title, 120);
    if (!title) throw new HttpError(400, 'Recent items need a title.');
    const item = {
      id: randomUUID(),
      app,
      type: cleanString(input.type || 'app', 24),
      title,
      subtitle: cleanString(input.subtitle, 160),
      path: cleanString(input.path, 300),
      noteId: cleanString(input.noteId, 80),
      time: now()
    };
    const list = loadList('recent.json').filter((entry) => {
      const sameSlot = entry.app === item.app && (
        (item.path && entry.path === item.path) ||
        (item.noteId && entry.noteId === item.noteId) ||
        (!item.path && !item.noteId && entry.title === item.title)
      );
      return !sameSlot;
    });
    list.unshift(item);
    atomicWrite(file('recent.json'), list.slice(0, 10));
    return item;
  }

  // ---------- projects + workspace ----------
  function ensureProjects() {
    const projectsFile = file('projects.json');
    if (!fs.existsSync(projectsFile)) {
      const ts = now();
      atomicWrite(projectsFile, [{
        id: 'welcome',
        name: 'Welcome',
        type: 'Starter',
        description: 'A real starter folder. Open it, edit it, or delete it.',
        folder: 'Projects/Welcome',
        createdAt: ts,
        updatedAt: ts
      }]);
    }
    return loadList('projects.json');
  }

  function decorateProject(project) {
    return { ...project, itemCount: files.countFiles(project.folder), exists: files.countFiles(project.folder) > 0 || fs.existsSync(path.join(files.root, ...String(project.folder).split('/'))) };
  }

  function listProjects() {
    return ensureProjects().map(decorateProject).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }

  function createProject(input = {}) {
    const name = validateProjectName(input.name);
    const type = PROJECT_TYPES.includes(input.type) ? input.type : 'Starter';
    const description = cleanString(input.description, 160);
    const projects = ensureProjects();
    if (projects.some((project) => project.name.toLowerCase() === name.toLowerCase())) {
      throw new HttpError(409, 'A project with that name already exists.');
    }
    let folder;
    try {
      folder = files.mkdir('Projects', name);
    } catch (error) {
      if (error instanceof HttpError && error.status === 409) throw new HttpError(409, 'A folder with that project name already exists.');
      throw error;
    }
    const notesByType = {
      Starter: 'ideas.md',
      Writing: 'notes.md',
      Design: 'palette.md'
    };
    try {
      const readme = [
        `# ${name}`,
        '',
        description || `${type} project in Thread OS.`,
        '',
        '## Notes',
        '- Created in the Thread OS Workspace.',
        '- Open the Files app to add or edit files in this folder.'
      ].join('\n') + '\n';
      files.createFile(folder.path, 'README.md', readme);
      const extra = notesByType[type];
      const extraBody = type === 'Design'
        ? '# Palette\n\n- Background: #070A14\n- Surface: #111629\n- Accent: #7CC8FF\n- Text: #EDF2FF\n'
        : type === 'Writing'
          ? '# Notes\n\nStart writing here.\n'
          : '# Ideas\n\n- First idea\n- Second idea\n';
      files.createFile(folder.path, extra, extraBody);
    } catch (error) {
      try { files.remove(folder.path); } catch { /* rollback is best-effort */ }
      throw error;
    }
    const ts = now();
    const project = { id: randomUUID(), name, type, description, folder: folder.path, createdAt: ts, updatedAt: ts };
    projects.push(project);
    atomicWrite(file('projects.json'), projects);
    recordActivity('project', `Created project “${name}”`);
    return decorateProject(project);
  }

  function deleteProject(id) {
    const projects = ensureProjects();
    const index = projects.findIndex((project) => project.id === id);
    if (index < 0) throw new HttpError(404, 'That project no longer exists.');
    const [removed] = projects.splice(index, 1);
    try {
      if (removed.folder && removed.folder.startsWith('Projects/')) files.remove(removed.folder);
    } catch (error) {
      // Keep the project record if its folder could not be removed, so no data disappears silently.
      throw new HttpError(error.status || 500, error.message || 'Could not remove the project folder.');
    }
    atomicWrite(file('projects.json'), projects);
    recordActivity('project', `Deleted project “${removed.name}”`);
    return { removed: removed.id };
  }

  function workspace() {
    const projects = listProjects();
    return {
      projects,
      recent: loadList('recent.json'),
      activity: loadList('activity.json'),
      counts: {
        projects: projects.length,
        notes: listNotes().length,
        files: files.countFiles(''),
        pinned: getPreferences().pinnedApps.length,
        focusSessions: listFocus().length
      }
    };
  }

  function clearRecent() {
    atomicWrite(file('recent.json'), []);
    return { ok: true };
  }

  function clearActivity() {
    atomicWrite(file('activity.json'), []);
    return { ok: true };
  }

  // ---------- focus sessions ----------
  function listFocus() {
    return loadList('focus.json').filter((item) => item && typeof item === 'object');
  }

  function focusState() {
    const sessions = listFocus();
    const today = now().slice(0, 10);
    const todaySessions = sessions.filter((item) => String(item.completedAt || '').startsWith(today));
    return {
      sessions: sessions.slice(0, 12),
      totalSessions: sessions.length,
      totalMinutes: sessions.reduce((sum, item) => sum + (Number(item.minutes) || 0), 0),
      todaySessions: todaySessions.length,
      todayMinutes: todaySessions.reduce((sum, item) => sum + (Number(item.minutes) || 0), 0)
    };
  }

  function addFocus(input = {}) {
    const minutes = input.minutes;
    if (typeof minutes !== 'number' || !Number.isInteger(minutes) || minutes < 1 || minutes > 180) {
      throw new HttpError(400, 'Focus sessions must be a whole number of minutes between 1 and 180.');
    }
    const label = cleanString(input.label, 60) || 'Focus session';
    const session = { id: randomUUID(), label, minutes, completedAt: now() };
    const list = loadList('focus.json');
    list.unshift(session);
    atomicWrite(file('focus.json'), list.slice(0, 100));
    recordActivity('focus', `Completed a ${minutes}-minute focus session`);
    return session;
  }

  function clearFocus() {
    atomicWrite(file('focus.json'), []);
    return { ok: true };
  }

  // ---------- global search ----------
  function makeSnippet(text, at, length) {
    const flat = String(text).replace(/\s+/g, ' ');
    const start = Math.max(0, at - 34);
    const end = Math.min(flat.length, at + length + 56);
    const slice = flat.slice(start, end).trim();
    return `${start > 0 ? '…' : ''}${slice}${end < flat.length ? '…' : ''}`;
  }

  function searchAll(rawQuery) {
    const query = cleanString(rawQuery, 80);
    if (query.length < 1) throw new HttpError(400, 'Type something to search for.');
    const needle = query.toLowerCase();

    const notes = listNotes().map((note) => {
      const title = String(note.title || '');
      const body = String(note.body || '');
      const titleHit = title.toLowerCase().includes(needle);
      const at = body.toLowerCase().indexOf(needle);
      if (!titleHit && at < 0) return null;
      return {
        id: note.id,
        title: title || 'Untitled note',
        snippet: at >= 0 ? makeSnippet(body, at, needle.length) : body.replace(/\s+/g, ' ').trim().slice(0, 96),
        updatedAt: note.updatedAt,
        score: (titleHit ? 3 : 0) + (at >= 0 ? 1 : 0)
      };
    }).filter(Boolean).sort((a, b) => b.score - a.score || String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0, 6)
      .map(({ score, ...rest }) => rest);

    const fileHits = files.search(needle, { limit: 6 });

    const projects = listProjects().filter((project) => `${project.name} ${project.type} ${project.description || ''}`.toLowerCase().includes(needle))
      .slice(0, 4)
      .map((project) => ({ id: project.id, name: project.name, type: project.type, folder: project.folder, itemCount: project.itemCount }));

    return { query, notes, files: fileHits, projects, total: notes.length + fileHits.length + projects.length };
  }

  return {
    dataDir, filesDir: files.root, root: files.root,
    getPreferences, savePreferences,
    listNotes, createNote, updateNote, deleteNote,
    addRecent, clearRecent, recordActivity, clearActivity,
    listProjects, createProject, deleteProject, workspace,
    listFocus, focusState, addFocus, clearFocus,
    searchAll
  };
}
