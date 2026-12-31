import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createThreadServer, buildDataPaths } from '../server/index.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'threados-api-'));
const dataDir = path.join(root, 'data');
const filesDir = path.join(root, 'files');
const app = createThreadServer({ dataDir, filesDir });
let base = '';

async function call(method, urlPath, body) {
  const response = await fetch(base + urlPath, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  let data = null;
  try { data = await response.json(); } catch { /* non-JSON response */ }
  return { status: response.status, body: data, headers: response.headers };
}

before(async () => {
  const port = await app.listen({ port: 0, host: '127.0.0.1' });
  base = `http://127.0.0.1:${port}`;
});

after(async () => {
  await app.close();
  fs.rmSync(root, { recursive: true, force: true });
});

test('data paths can be redirected with environment variables', () => {
  const paths = buildDataPaths({ THREADOS_DATA_DIR: '/tmp/threados-a', THREADOS_FILES_DIR: '/tmp/threados-b' });
  assert.equal(paths.dataDir, path.resolve('/tmp/threados-a'));
  assert.equal(paths.filesDir, path.resolve('/tmp/threados-b'));
});

test('health, desktop shell, and static asset security', async () => {
  const health = await call('GET', '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.ok, true);
  assert.equal(health.body.name, 'Thread OS');

  const home = await fetch(`${base}/`);
  assert.equal(home.status, 200);
  assert.match(home.headers.get('content-type'), /text\/html/);
  assert.match(home.headers.get('content-security-policy'), /default-src 'self'/);
  const html = await home.text();
  assert.match(html, /Thread OS/);
  assert.match(html, /id="raccoon"/);

  const logo = await fetch(`${base}/assets/logo.svg`);
  assert.equal(logo.status, 200);
  assert.match(logo.headers.get('content-type'), /image\/svg\+xml/);

  const traversal = await fetch(`${base}/..%2F..%2Fpackage.json`);
  assert.ok([403, 404].includes(traversal.status), `unexpected status ${traversal.status}`);

  const missingApi = await call('GET', '/api/does-not-exist');
  assert.equal(missingApi.status, 404);
  assert.ok(missingApi.body.error);
});

test('preferences start with defaults, validate input, and save changes', async () => {
  const initial = await call('GET', '/api/preferences');
  assert.equal(initial.status, 200);
  assert.equal(initial.body.wallpaper, 'aurora');
  assert.equal(initial.body.accent, 'sky');
  assert.equal(initial.body.animations, true);
  assert.equal(initial.body.pinnedApps.length, 8);
  assert.equal(initial.body.raccoon.enabled, true);

  const saved = await call('PATCH', '/api/preferences', {
    wallpaper: 'nebula',
    accent: 'violet',
    animations: false,
    pinnedApps: ['notes', 'browser', 'files'],
    quickNote: 'Remember the milk',
    raccoon: { enabled: true, x: 62.5, y: 71 }
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.wallpaper, 'nebula');
  assert.equal(saved.body.accent, 'violet');
  assert.equal(saved.body.animations, false);
  assert.deepEqual(saved.body.pinnedApps, ['notes', 'browser', 'files']);
  assert.equal(saved.body.quickNote, 'Remember the milk');
  assert.equal(saved.body.raccoon.x, 62.5);

  assert.equal((await call('PATCH', '/api/preferences', { wallpaper: 'neon' })).status, 400);
  assert.equal((await call('PATCH', '/api/preferences', { accent: 'black' })).status, 400);
  assert.equal((await call('PATCH', '/api/preferences', { animations: 'yes' })).status, 400);
  assert.equal((await call('PATCH', '/api/preferences', { pinnedApps: ['browser', 'paint'] })).status, 400);
  assert.equal((await call('PATCH', '/api/preferences', { raccoon: { x: 'left' } })).status, 400);

  const clamped = await call('PATCH', '/api/preferences', { raccoon: { x: 500, y: -20 } });
  assert.equal(clamped.status, 200);
  assert.equal(clamped.body.raccoon.x, 96);
  assert.equal(clamped.body.raccoon.y, 8);

  const unchanged = await call('GET', '/api/preferences');
  assert.equal(unchanged.body.wallpaper, 'nebula');
  assert.equal(unchanged.body.accent, 'violet');
});

test('notes support create, read, update, delete, and show in activity', async () => {
  const seeded = await call('GET', '/api/notes');
  assert.equal(seeded.status, 200);
  assert.ok(seeded.body.some((note) => note.title === 'Welcome to Thread OS'));

  const created = await call('POST', '/api/notes', { title: 'Groceries', body: 'Milk\nBread' });
  assert.equal(created.status, 201);
  assert.equal(created.body.title, 'Groceries');
  const id = created.body.id;

  const updated = await call('PUT', `/api/notes/${encodeURIComponent(id)}`, { title: 'Groceries and tea', body: 'Milk\nBread\nTea' });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.body, 'Milk\nBread\nTea');

  const listed = await call('GET', '/api/notes');
  assert.ok(listed.body.some((note) => note.id === id && note.title === 'Groceries and tea'));

  const activity = await call('GET', '/api/workspace');
  assert.ok(activity.body.activity.some((item) => item.text === 'Updated note “Groceries and tea”'));

  const removed = await call('DELETE', `/api/notes/${encodeURIComponent(id)}`);
  assert.equal(removed.status, 200);
  assert.equal(removed.body.removed, id);
  assert.equal((await call('DELETE', `/api/notes/${encodeURIComponent(id)}`)).status, 404);
});

test('files are sandboxed and support full text file management', async () => {
  const rootList = await call('GET', '/api/files');
  assert.equal(rootList.status, 200);
  const names = rootList.body.entries.map((entry) => entry.name);
  assert.ok(names.includes('Documents'));
  assert.ok(names.includes('Welcome.md'));

  const escape = await call('GET', '/api/files/content?path=..%2F..%2Fetc%2Fpasswd');
  assert.equal(escape.status, 400);
  assert.equal((await call('GET', '/api/files?path=..%2F..')).status, 400);
  assert.equal((await call('POST', '/api/files/folder', { path: '', name: '../escape' })).status, 400);

  const folder = await call('POST', '/api/files/folder', { path: 'Documents', name: 'Reports' });
  assert.equal(folder.status, 201);
  assert.equal(folder.body.path, 'Documents/Reports');

  const file = await call('POST', '/api/files/file', { path: 'Documents/Reports', name: 'week.md', content: '# Week\n' });
  assert.equal(file.status, 201);
  assert.equal(file.body.path, 'Documents/Reports/week.md');

  const saved = await call('PUT', '/api/files/content', { path: 'Documents/Reports/week.md', content: '# Week\n\nAll done.\n' });
  assert.equal(saved.status, 200);
  assert.ok(saved.body.size > 10);

  const read = await call('GET', `/api/files/content?path=${encodeURIComponent('Documents/Reports/week.md')}`);
  assert.equal(read.status, 200);
  assert.equal(read.body.content, '# Week\n\nAll done.\n');

  const workspace = await call('GET', '/api/workspace');
  assert.ok(workspace.body.activity.some((item) => item.text === 'Saved “week.md”'));
  assert.ok(workspace.body.activity.some((item) => item.text === 'Created folder “Reports”'));

  const renamed = await call('POST', '/api/files/rename', { path: 'Documents/Reports/week.md', name: 'summary.md' });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.path, 'Documents/Reports/summary.md');
  assert.equal((await call('GET', '/api/files/content?path=Documents%2FReports%2Fweek.md')).status, 404);

  const conflict = await call('POST', '/api/files/file', { path: 'Documents/Reports', name: 'summary.md', content: 'x' });
  assert.equal(conflict.status, 409);

  const folderDelete = await call('DELETE', `/api/files?path=${encodeURIComponent('Documents/Reports')}`);
  assert.equal(folderDelete.status, 200);
  assert.equal((await call('GET', '/api/files?path=Documents%2FReports')).status, 404);

  const rootFile = await call('PUT', '/api/files/content', { path: 'scratch.md', content: 'Root level note.\n' });
  assert.equal(rootFile.status, 200);
  assert.equal(rootFile.body.path, 'scratch.md');
  assert.equal((await call('GET', '/api/files/content?path=scratch.md')).body.content, 'Root level note.\n');

  const rootDelete = await call('DELETE', '/api/files?path=');
  assert.equal(rootDelete.status, 400);
});

test('workspace projects create real folders, record activity, and delete cleanly', async () => {
  const workspace = await call('GET', '/api/workspace');
  assert.equal(workspace.status, 200);
  assert.ok(workspace.body.projects.some((project) => project.id === 'welcome'));
  assert.ok(workspace.body.counts.notes >= 1);
  assert.ok(workspace.body.counts.files >= 1);

  const bad = await call('POST', '/api/projects', { name: '../bad' });
  assert.equal(bad.status, 400);
  assert.equal((await call('POST', '/api/projects', { name: '' })).status, 400);

  const created = await call('POST', '/api/projects', { name: 'Orbit Notes', type: 'Writing', description: 'A small writing space.' });
  assert.equal(created.status, 201);
  assert.equal(created.body.folder, 'Projects/Orbit Notes');
  assert.equal(created.body.itemCount, 2);

  const projectFiles = await call('GET', `/api/files?path=${encodeURIComponent('Projects/Orbit Notes')}`);
  assert.equal(projectFiles.status, 200);
  const projectFileNames = projectFiles.body.entries.map((entry) => entry.name).sort();
  assert.deepEqual(projectFileNames, ['README.md', 'notes.md']);
  const readme = await call('GET', `/api/files/content?path=${encodeURIComponent('Projects/Orbit Notes/README.md')}`);
  assert.match(readme.body.content, /# Orbit Notes/);

  assert.equal((await call('POST', '/api/projects', { name: 'orbit notes' })).status, 409);

  const afterCreate = await call('GET', '/api/workspace');
  assert.ok(afterCreate.body.projects.some((project) => project.name === 'Orbit Notes'));
  assert.ok(afterCreate.body.activity.some((item) => item.kind === 'project' && item.text === 'Created project “Orbit Notes”'));

  const removed = await call('DELETE', `/api/projects/${encodeURIComponent(created.body.id)}`);
  assert.equal(removed.status, 200);
  assert.equal((await call('GET', `/api/files?path=${encodeURIComponent('Projects/Orbit Notes')}`)).status, 404);
  assert.equal((await call('DELETE', `/api/projects/${encodeURIComponent(created.body.id)}`)).status, 404);
});

test('recent items, activity clearing, and workspace counts stay consistent', async () => {
  await call('POST', '/api/recent', { app: 'browser', type: 'web', title: 'Google', subtitle: 'https://www.google.com/', path: 'https://www.google.com/' });
  const duplicate = await call('POST', '/api/recent', { app: 'browser', type: 'web', title: 'Google again', path: 'https://www.google.com/' });
  assert.equal(duplicate.status, 201);
  assert.equal((await call('POST', '/api/recent', { app: 'browser', title: '' })).status, 400);

  let workspace = await call('GET', '/api/workspace');
  assert.equal(workspace.body.recent.filter((item) => item.path === 'https://www.google.com/').length, 1);
  assert.equal(workspace.body.recent[0].title, 'Google again');

  const cleared = await call('DELETE', '/api/recent');
  assert.equal(cleared.status, 200);
  workspace = await call('GET', '/api/workspace');
  assert.equal(workspace.body.recent.length, 0);

  assert.equal((await call('DELETE', '/api/activity')).status, 200);
  workspace = await call('GET', '/api/workspace');
  assert.equal(workspace.body.activity.length, 0);

  assert.equal(workspace.body.counts.projects, workspace.body.projects.length);
  assert.ok(workspace.body.counts.files >= 1);
  assert.ok(workspace.body.counts.notes >= 1);
});

test('focus sessions validate input, log totals, and can be cleared', async () => {
  const empty = await call('GET', '/api/focus');
  assert.equal(empty.status, 200);
  assert.equal(empty.body.totalSessions, 0);
  assert.deepEqual(empty.body.sessions, []);

  assert.equal((await call('POST', '/api/focus', { minutes: 0 })).status, 400);
  assert.equal((await call('POST', '/api/focus', { minutes: 500 })).status, 400);
  assert.equal((await call('POST', '/api/focus', { minutes: 12.5 })).status, 400);
  assert.equal((await call('POST', '/api/focus', { minutes: '25' })).status, 400);

  const first = await call('POST', '/api/focus', { minutes: 25, label: 'Write release notes' });
  assert.equal(first.status, 201);
  assert.equal(first.body.minutes, 25);
  assert.equal(first.body.label, 'Write release notes');
  assert.ok(first.body.completedAt);

  const second = await call('POST', '/api/focus', { minutes: 15 });
  assert.equal(second.status, 201);
  assert.equal(second.body.label, 'Focus session');

  const state = await call('GET', '/api/focus');
  assert.equal(state.body.totalSessions, 2);
  assert.equal(state.body.totalMinutes, 40);
  assert.equal(state.body.todaySessions, 2);
  assert.equal(state.body.todayMinutes, 40);
  assert.equal(state.body.sessions[0].minutes, 15);

  const workspace = await call('GET', '/api/workspace');
  assert.equal(workspace.body.counts.focusSessions, 2);
  assert.ok(workspace.body.activity.some((item) => item.kind === 'focus' && item.text === 'Completed a 25-minute focus session'));

  const cleared = await call('DELETE', '/api/focus');
  assert.equal(cleared.status, 200);
  assert.equal((await call('GET', '/api/focus')).body.totalSessions, 0);
});

test('global search finds notes, files, and projects with validation and snippets', async () => {
  assert.equal((await call('GET', '/api/search?q=')).status, 400);
  assert.equal((await call('GET', '/api/search?q=%20%20')).status, 400);

  const note = await call('POST', '/api/notes', { title: 'Quarterly Roadmap', body: 'Ship the scheduler and the palette before Friday.' });
  assert.equal(note.status, 201);
  await call('POST', '/api/files/file', { path: 'Documents', name: 'roadmap-notes.md', content: 'Milestones for the roadmap: scheduler, palette, focus timer.\n' });
  const project = await call('POST', '/api/projects', { name: 'Roadmap Lab', type: 'Planning', description: 'Planning space' });
  assert.equal(project.status, 201);

  const found = await call('GET', '/api/search?q=roadmap');
  assert.equal(found.status, 200);
  assert.equal(found.body.query, 'roadmap');
  assert.equal(found.body.notes[0].title, 'Quarterly Roadmap');
  assert.equal(found.body.notes[0].score, undefined);
  assert.ok(found.body.files.some((file) => file.path === 'Documents/roadmap-notes.md' && /roadmap/i.test(file.snippet)));
  assert.ok(found.body.projects.some((item) => item.id === project.body.id));
  assert.equal(found.body.total, found.body.notes.length + found.body.files.length + found.body.projects.length);

  const contentOnly = await call('GET', '/api/search?q=Friday');
  assert.equal(contentOnly.body.notes.length, 1);
  assert.match(contentOnly.body.notes[0].snippet, /Friday/);

  const none = await call('GET', '/api/search?q=zzzznomatchzzzz');
  assert.equal(none.status, 200);
  assert.equal(none.body.total, 0);

  await call('DELETE', `/api/notes/${encodeURIComponent(note.body.id)}`);
  await call('DELETE', `/api/projects/${encodeURIComponent(project.body.id)}`);
  await call('DELETE', `/api/files?path=${encodeURIComponent('Documents/roadmap-notes.md')}`);
});

test('system endpoint returns live readings from this machine', async () => {
  const first = await call('GET', '/api/system');
  assert.equal(first.status, 200);
  assert.equal(typeof first.body.cpu.usage, 'number');
  assert.ok(first.body.cpu.usage >= 0 && first.body.cpu.usage <= 100);
  assert.ok(first.body.cpu.cores.length >= 1);
  assert.ok(first.body.memory.total > 0);
  assert.ok(first.body.memory.percent >= 0 && first.body.memory.percent <= 100);
  assert.equal(typeof first.body.network.connected, 'boolean');
  assert.ok(Array.isArray(first.body.network.interfaces));
  assert.ok(first.body.system.hostname);
  assert.ok(first.body.system.osName);
  assert.ok(first.body.system.uptime > 0);
  assert.equal(first.body.storage.dataDir, dataDir);
  assert.equal(first.body.storage.filesDir, filesDir);

  await new Promise((resolve) => setTimeout(resolve, 120));
  const second = await call('GET', '/api/system');
  assert.equal(second.status, 200);
  assert.ok(second.body.time >= first.body.time);
  assert.ok(second.body.cpu.usage >= 0 && second.body.cpu.usage <= 100);
});

test('preferences, notes, files, and projects survive a service restart', async () => {
  const restartRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'threados-restart-'));
  const options = { dataDir: path.join(restartRoot, 'data'), filesDir: path.join(restartRoot, 'files') };

  const first = createThreadServer(options);
  const portA = await first.listen({ port: 0, host: '127.0.0.1' });
  const baseA = `http://127.0.0.1:${portA}`;
  const patch = await fetch(`${baseA}/api/preferences`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ wallpaper: 'graphite', accent: 'mint', quickNote: 'Still here after restart', pinnedApps: ['browser', 'notes'] })
  });
  assert.equal(patch.status, 200);
  const noteResponse = await fetch(`${baseA}/api/notes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Survivor note', body: 'Written before restart' })
  });
  assert.equal(noteResponse.status, 201);
  const projectResponse = await fetch(`${baseA}/api/projects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Survivor project', type: 'Design' })
  });
  assert.equal(projectResponse.status, 201);
  const fileResponse = await fetch(`${baseA}/api/files/file`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: '', name: 'kept.txt', content: 'kept across restart\n' })
  });
  assert.equal(fileResponse.status, 201);
  await first.close();

  // A brand new service instance reads the same folders, as after a real reboot.
  const second = createThreadServer(options);
  const portB = await second.listen({ port: 0, host: '127.0.0.1' });
  const baseB = `http://127.0.0.1:${portB}`;
  try {
    const prefs = await (await fetch(`${baseB}/api/preferences`)).json();
    assert.equal(prefs.wallpaper, 'graphite');
    assert.equal(prefs.accent, 'mint');
    assert.equal(prefs.quickNote, 'Still here after restart');
    assert.deepEqual(prefs.pinnedApps, ['browser', 'notes']);

    const notes = await (await fetch(`${baseB}/api/notes`)).json();
    assert.ok(notes.some((note) => note.title === 'Survivor note' && note.body === 'Written before restart'));

    const workspace = await (await fetch(`${baseB}/api/workspace`)).json();
    assert.ok(workspace.projects.some((project) => project.name === 'Survivor project'));

    const kept = await (await fetch(`${baseB}/api/files/content?path=kept.txt`)).json();
    assert.equal(kept.content, 'kept across restart\n');
  } finally {
    await second.close();
    fs.rmSync(restartRoot, { recursive: true, force: true });
  }
});
