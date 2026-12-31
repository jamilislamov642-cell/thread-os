import fs from 'node:fs';
import path from 'node:path';
import { HttpError } from './errors.js';

const MAX_TEXT_FILE = 256 * 1024;
const SEED_MARKER = '.threados-seeded';
const BAD_NAME = /[<>:"/\\|?*\u0000-\u001f]/;

function textExtensions() {
  return new Set([
    '.md', '.txt', '.markdown', '.json', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.css', '.html',
    '.htm', '.xml', '.yml', '.yaml', '.toml', '.ini', '.cfg', '.conf', '.csv', '.log', '.sh', '.py',
    '.c', '.h', '.cpp', '.rs', '.go', '.java', '.sql', '.svg', '.env', ''
  ]);
}

function isProbablyText(buffer, filename) {
  const ext = path.extname(filename).toLowerCase();
  if (textExtensions().has(ext)) return true;
  const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
  return !sample.includes(0);
}

function validateName(rawName) {
  const name = String(rawName ?? '').trim();
  if (!name) throw new HttpError(400, 'Enter a name.');
  if (name.length > 80) throw new HttpError(400, 'Names must be 80 characters or fewer.');
  if (name === '.' || name === '..') throw new HttpError(400, 'That name is not allowed.');
  if (BAD_NAME.test(name)) throw new HttpError(400, 'Names cannot contain / \\ : * ? " < > | or control characters.');
  if (name.endsWith('.')) throw new HttpError(400, 'Names cannot end with a dot.');
  return name;
}

export function createFileService({ filesDir }) {
  fs.mkdirSync(filesDir, { recursive: true });
  const root = fs.realpathSync(filesDir);
  const prefix = root.endsWith(path.sep) ? root : root + path.sep;

  function cleanRel(input) {
    if (input === undefined || input === null) return '';
    if (typeof input !== 'string') throw new HttpError(400, 'Invalid path.');
    const normalized = input.replaceAll('\\', '/').replace(/^\/+|\/+$/g, '');
    if (!normalized) return '';
    if (normalized.split('/').some((part) => part === '..' || part === '.')) {
      throw new HttpError(400, 'Invalid path.');
    }
    const clean = path.posix.normalize(normalized);
    if (clean === '..' || clean.startsWith('../') || clean === '.') {
      throw new HttpError(400, 'Invalid path.');
    }
    return clean;
  }

  function resolvePath(input, { allowMissing = false } = {}) {
    const rel = cleanRel(input);
    const abs = path.resolve(root, ...(rel ? rel.split('/') : []));
    if (abs !== root && !abs.startsWith(prefix)) throw new HttpError(400, 'Invalid path.');
    if (fs.existsSync(abs)) {
      const real = fs.realpathSync(abs);
      if (real !== root && !real.startsWith(prefix)) throw new HttpError(403, 'That path leaves the Files folder.');
    } else if (!allowMissing) {
      throw new HttpError(404, 'That item no longer exists.');
    }
    return { rel, abs };
  }

  function ensureSkeleton() {
    const marker = path.join(root, SEED_MARKER);
    if (fs.existsSync(marker)) return;
    for (const dir of ['Projects', 'Projects/Welcome', 'Documents', 'Downloads', 'Pictures']) {
      fs.mkdirSync(path.join(root, ...dir.split('/')), { recursive: true });
    }
    const welcome = [
      '# Welcome to Thread OS',
      '',
      'This folder is yours. Thread OS keeps your files on this computer, not in a cloud account.',
      '',
      '## Good places to start',
      '- **Documents** for writing and notes.',
      '- **Projects** for work you build in the Workspace app.',
      '- **Pictures** for wallpapers and images.',
      '',
      'You can rename, move, create, edit, and delete files in the Files app.'
    ].join('\n');
    fs.writeFileSync(path.join(root, 'Welcome.md'), welcome + '\n', { flag: 'wx' });
    fs.writeFileSync(
      path.join(root, 'Projects', 'Welcome', 'README.md'),
      '# Welcome project\n\nThis is a real project folder. Use it as a scratchpad or delete it in Workspace.\n\n- [ ] Open Files\n- [ ] Write a note\n- [ ] Meet Riff, your desktop buddy\n',
      { flag: 'wx' }
    );
    fs.writeFileSync(marker, 'Thread OS files are ready.\n');
  }

  ensureSkeleton();

  function list(input = '') {
    const { rel, abs } = resolvePath(input);
    const stat = fs.statSync(abs);
    if (!stat.isDirectory()) throw new HttpError(400, 'That item is not a folder.');
    const entries = [];
    for (const dirent of fs.readdirSync(abs, { withFileTypes: true })) {
      if (dirent.name.startsWith('.') || dirent.isSymbolicLink()) continue;
      if (!dirent.isDirectory() && !dirent.isFile()) continue;
      const entryAbs = path.join(abs, dirent.name);
      const entryStat = fs.lstatSync(entryAbs);
      entries.push({
        name: dirent.name,
        path: rel ? `${rel}/${dirent.name}` : dirent.name,
        type: dirent.isDirectory() ? 'folder' : 'file',
        size: dirent.isFile() ? entryStat.size : null,
        modified: entryStat.mtime.toISOString(),
        extension: dirent.isFile() ? path.extname(dirent.name).toLowerCase() : ''
      });
    }
    entries.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });
    });
    const parts = rel ? rel.split('/') : [];
    const breadcrumbs = [{ name: 'Files', path: '' }];
    parts.forEach((part, index) => breadcrumbs.push({ name: part, path: parts.slice(0, index + 1).join('/') }));
    return { path: rel, breadcrumbs, entries };
  }

  function read(input) {
    const { abs } = resolvePath(input);
    const stat = fs.statSync(abs);
    if (!stat.isFile()) throw new HttpError(400, 'That item is not a file.');
    if (stat.size > MAX_TEXT_FILE) throw new HttpError(413, 'This file is too large to open in the text editor.');
    const buffer = fs.readFileSync(abs);
    if (!isProbablyText(buffer, abs)) throw new HttpError(415, 'This looks like a binary file. Thread Files can browse it, but not edit it as text.');
    return { path: cleanRel(input), content: buffer.toString('utf8'), size: stat.size, modified: stat.mtime.toISOString(), maxBytes: MAX_TEXT_FILE };
  }

  function write(input, content) {
    if (typeof content !== 'string') throw new HttpError(400, 'File content must be text.');
    if (Buffer.byteLength(content, 'utf8') > MAX_TEXT_FILE) throw new HttpError(413, 'File content is too large. Keep text files under 256 KB.');
    const { rel, abs } = resolvePath(input, { allowMissing: true });
    if (!rel) throw new HttpError(400, 'Choose a file to save.');
    const parent = path.dirname(abs);
    if (!fs.existsSync(parent) || !fs.statSync(parent).isDirectory()) throw new HttpError(404, 'The parent folder no longer exists.');
    if (path.posix.dirname(rel) !== '.') resolvePath(path.posix.dirname(rel));
    if (fs.existsSync(abs)) {
      const stat = fs.statSync(abs);
      if (!stat.isFile()) throw new HttpError(400, 'That item is not a file.');
    }
    fs.writeFileSync(abs, content, 'utf8');
    const stat = fs.statSync(abs);
    return { path: rel, size: stat.size, modified: stat.mtime.toISOString() };
  }

  function ensureUniqueTarget(parentAbs, name) {
    const target = path.join(parentAbs, name);
    if (fs.existsSync(target)) throw new HttpError(409, 'An item with that name already exists.');
    return target;
  }

  function mkdir(parentInput, rawName) {
    const name = validateName(rawName);
    const parent = resolvePath(parentInput);
    if (!fs.statSync(parent.abs).isDirectory()) throw new HttpError(400, 'The parent is not a folder.');
    const target = ensureUniqueTarget(parent.abs, name);
    fs.mkdirSync(target);
    return { path: cleanRel(parentInput ? `${cleanRel(parentInput)}/${name}` : name), name, type: 'folder' };
  }

  function createFile(parentInput, rawName, content = '') {
    const name = validateName(rawName);
    if (typeof content !== 'string') throw new HttpError(400, 'File content must be text.');
    if (Buffer.byteLength(content, 'utf8') > MAX_TEXT_FILE) throw new HttpError(413, 'File content is too large.');
    const parent = resolvePath(parentInput);
    if (!fs.statSync(parent.abs).isDirectory()) throw new HttpError(400, 'The parent is not a folder.');
    const target = ensureUniqueTarget(parent.abs, name);
    fs.writeFileSync(target, content, { encoding: 'utf8', flag: 'wx' });
    const stat = fs.statSync(target);
    return { path: cleanRel(parentInput ? `${cleanRel(parentInput)}/${name}` : name), name, size: stat.size, modified: stat.mtime.toISOString() };
  }

  function rename(input, rawName) {
    const name = validateName(rawName);
    const source = resolvePath(input);
    if (!source.rel) throw new HttpError(400, 'The Files root cannot be renamed.');
    if (source.rel === name) return { path: source.rel, name };
    const parentAbs = path.dirname(source.abs);
    const target = ensureUniqueTarget(parentAbs, name);
    fs.renameSync(source.abs, target);
    return { path: cleanRel(`${path.posix.dirname(source.rel)}/${name}`), name };
  }

  function remove(input) {
    const target = resolvePath(input);
    if (!target.rel) throw new HttpError(400, 'The Files root cannot be deleted.');
    const stat = fs.lstatSync(target.abs);
    if (stat.isSymbolicLink()) throw new HttpError(400, 'Symbolic links are not managed here.');
    fs.rmSync(target.abs, { recursive: stat.isDirectory(), force: false });
    return { removed: target.rel };
  }

  function countFiles(input = '') {
    try {
      const { abs } = resolvePath(input);
      if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) return 0;
      let count = 0;
      const walk = (dir) => {
        for (const dirent of fs.readdirSync(dir, { withFileTypes: true })) {
          if (dirent.name.startsWith('.') || dirent.isSymbolicLink()) continue;
          const full = path.join(dir, dirent.name);
          if (dirent.isDirectory()) walk(full);
          else if (dirent.isFile()) count += 1;
        }
      };
      walk(abs);
      return count;
    } catch {
      return 0;
    }
  }

  function makeSnippet(text, at, length) {
    const flat = text.replace(/\s+/g, ' ');
    const start = Math.max(0, at - 34);
    const end = Math.min(flat.length, at + length + 56);
    const slice = flat.slice(start, end).trim();
    return `${start > 0 ? '…' : ''}${slice}${end < flat.length ? '…' : ''}`;
  }

  function search(rawQuery, { limit = 8, maxVisited = 600 } = {}) {
    const needle = String(rawQuery || '').trim().toLowerCase();
    if (!needle) return [];
    const found = [];
    let visited = 0;
    const walk = (dirAbs, rel, depth) => {
      if (depth > 6 || visited >= maxVisited) return;
      let entries;
      try { entries = fs.readdirSync(dirAbs, { withFileTypes: true }); } catch { return; }
      for (const dirent of entries) {
        if (visited >= maxVisited) return;
        if (dirent.name.startsWith('.') || dirent.isSymbolicLink()) continue;
        const abs = path.join(dirAbs, dirent.name);
        const relPath = rel ? `${rel}/${dirent.name}` : dirent.name;
        if (dirent.isDirectory()) { walk(abs, relPath, depth + 1); continue; }
        if (!dirent.isFile()) continue;
        visited += 1;
        try {
          const stat = fs.statSync(abs);
          const nameHit = dirent.name.toLowerCase().includes(needle);
          let contentHit = false;
          let snippet = '';
          if (stat.size <= MAX_TEXT_FILE) {
            const buffer = fs.readFileSync(abs);
            if (isProbablyText(buffer, dirent.name)) {
              const text = buffer.toString('utf8');
              const at = text.toLowerCase().indexOf(needle);
              if (at >= 0) {
                contentHit = true;
                snippet = makeSnippet(text, at, needle.length);
              } else if (nameHit) {
                snippet = text.replace(/\s+/g, ' ').trim().slice(0, 96);
              }
            }
          }
          if (nameHit || contentHit) {
            found.push({
              path: relPath,
              name: dirent.name,
              folder: rel,
              snippet,
              modified: stat.mtime.toISOString(),
              score: (nameHit ? 3 : 0) + (contentHit ? 1 : 0)
            });
          }
        } catch { /* unreadable entries are skipped */ }
      }
    };
    walk(root, '', 0);
    found.sort((a, b) => b.score - a.score || String(b.modified).localeCompare(String(a.modified)) || a.name.localeCompare(b.name));
    return found.slice(0, limit).map(({ score, ...rest }) => rest);
  }

  return { root, list, read, write, mkdir, createFile, rename, remove, countFiles, cleanRel, search };
}
