import { api } from '../api.js';
import { APPS, WALLPAPERS, ACCENTS } from '../config.js';
import { computeAnswer } from '../launcher.js';
import { formatBytes, formatUptime, confirmDialog } from '../ui.js';

const commands = {};
let historyList = [];
let historyCursor = 0;

const ART = [
  '  ___  _  _ ___  ___  ___  ___',
  ' |_ _|| || | _ \\| _ \\| __|| _ \\',
  '  | | | __ ||   /|   /| _| |   /',
  '  |_| |_||_||_|_\\|_|_\\|___||_|_\\'
];

function splitArgs(text) {
  const out = [];
  let current = '';
  let quote = null;
  for (const char of text) {
    if (quote) {
      if (char === quote) quote = null;
      else current += char;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (/\s/.test(char)) {
      if (current) { out.push(current); current = ''; }
    } else {
      current += char;
    }
  }
  if (current) out.push(current);
  return out;
}

function parentOf(path) {
  if (!path) return '';
  const index = path.lastIndexOf('/');
  return index > 0 ? path.slice(0, index) : '';
}

function baseName(path) {
  return path.slice(path.lastIndexOf('/') + 1);
}

export function mount(root, ctx, host) {
  root.innerHTML = `
    <div class="app term-app">
      <div class="term-screen" id="termScreen" role="log" aria-live="polite" aria-label="Terminal output">
        <div class="term-lines" id="termLines"></div>
      </div>
      <form class="term-input-row" id="termForm" autocomplete="off" novalidate>
        <span class="term-prompt" id="termPrompt">thread@threados ~ $</span>
        <input class="term-input" id="termInput" type="text" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Command input" placeholder="Type help and press Enter">
      </form>
    </div>`;

  const screenEl = root.querySelector('#termScreen');
  const linesEl = root.querySelector('#termLines');
  const promptEl = root.querySelector('#termPrompt');
  const input = root.querySelector('#termInput');
  const form = root.querySelector('#termForm');
  let cwd = '';

  function hostname() {
    return ctx.getSystemState().latest?.system?.hostname || 'threados';
  }

  function promptText() {
    return `thread@${hostname()} ${cwd ? `~/${cwd}` : '~'} $`;
  }

  function refreshPrompt() {
    promptEl.textContent = promptText();
  }

  function scrollBottom() {
    screenEl.scrollTop = screenEl.scrollHeight;
  }

  function print(text = '', cls = 'out') {
    const line = document.createElement('div');
    line.className = `term-line term-${cls}`;
    line.textContent = String(text);
    linesEl.appendChild(line);
    while (linesEl.children.length > 400) linesEl.firstElementChild.remove();
    scrollBottom();
  }

  function printBanner() {
    const sample = ctx.getSystemState().latest;
    print('');
    for (const row of ART) print(row, 'art');
    print('  Thread Shell 1.0 · Thread OS desktop', 'muted');
    print(`  ${sample?.system?.hostname || 'threados'} · ${sample ? `${formatBytes(sample.memory.total)} RAM · ${sample.system.osName}` : 'local workspace'}`, 'muted');
    print('  Type "help" for commands, Tab completes, ↑ ↓ walks history.', 'muted');
    print('');
  }

  function resolvePath(raw, base = cwd) {
    const text = String(raw ?? '').trim();
    if (!text) return base;
    if (text === '~') return '';
    let combined;
    if (text.startsWith('~/')) combined = text.slice(2);
    else if (text.startsWith('/')) combined = text.replace(/^\/ThreadOS\/?/, '').replace(/^\//, '');
    else combined = base ? `${base}/${text}` : text;
    const parts = [];
    for (const part of combined.replaceAll('\\', '/').split('/')) {
      if (!part || part === '.') continue;
      if (part === '..') { parts.pop(); continue; }
      parts.push(part);
    }
    return parts.join('/');
  }

  function fail(message) {
    print(message, 'err');
  }

  function define(name, usage, description, run) {
    commands[name] = { name, usage, description, run };
  }

  define('help', 'help', 'Show this list of commands', async () => {
    print('Available commands', 'accent');
    for (const command of Object.values(commands)) {
      print(`  ${command.usage.padEnd(24)} ${command.description}`);
    }
    print('');
    print('Tips: "cd", "ls", "cat", "mkdir", "touch", "write", "rm" work on real files in ~/ThreadOS.', 'muted');
  });

  define('clear', 'clear', 'Clear the screen', async () => {
    linesEl.innerHTML = '';
  });

  define('about', 'about', 'Show the Thread Shell banner', async () => {
    printBanner();
  });

  define('echo', 'echo <text>', 'Print text back', async (_args, after) => {
    print(after);
  });

  define('date', 'date', 'Show the current date and time', async () => {
    print(new Date().toString());
  });

  define('whoami', 'whoami', 'Show the current user and host', async () => {
    const sample = ctx.getSystemState().latest;
    print(`${sample?.system?.user || 'thread'}@${hostname()}`);
  });

  define('uptime', 'uptime', 'Show how long this computer has been running', async () => {
    const sample = ctx.getSystemState().latest;
    if (!sample) { fail('System readings are not available yet.'); return; }
    print(`up ${formatUptime(sample.system.uptime)} · Thread Desktop session up ${formatUptime(sample.system.appUptime)}`);
  });

  define('neofetch', 'neofetch', 'Show system facts next to the Thread OS logo', async () => {
    const sample = ctx.getSystemState().latest;
    if (!sample) { fail('System readings are not available yet.'); return; }
    const prefs = ctx.preferences || {};
    const facts = [
      `thread@${sample.system.hostname}`,
      '-----------------------',
      `OS: Thread OS ${sample.version || '1.0'} Desktop`,
      `Host OS: ${sample.system.osName} (${sample.system.arch})`,
      `Kernel: ${sample.system.release}`,
      `Uptime: ${formatUptime(sample.system.uptime)}`,
      `CPU: ${sample.cpu.model} (${sample.cpu.count} cores)`,
      `Memory: ${formatBytes(sample.memory.used)} / ${formatBytes(sample.memory.total)}`,
      `Theme: ${prefs.wallpaper || 'aurora'} · ${prefs.accent || 'sky'} accent`,
      `Network: ${ctx.networkLabel(sample)}`
    ];
    const pad = Math.max(...ART.map((row) => row.length)) + 3;
    const rows = Math.max(ART.length, facts.length);
    for (let index = 0; index < rows; index += 1) {
      const left = (ART[index] || '').padEnd(pad);
      const right = facts[index] || '';
      print(left + right, index < ART.length ? 'art' : 'out');
    }
  });

  define('pwd', 'pwd', 'Print the current folder', async () => {
    print(`~/ThreadOS${cwd ? `/${cwd}` : ''}`);
  });

  define('ls', 'ls [path]', 'List files and folders', async (args) => {
    const target = resolvePath(args[0] ?? '', cwd);
    const data = await api.files(target);
    if (!data.entries.length) {
      print('(empty folder)', 'muted');
      return;
    }
    for (const entry of data.entries) {
      const name = entry.type === 'folder' ? `${entry.name}/` : entry.name;
      const meta = entry.type === 'folder' ? 'folder' : formatBytes(entry.size);
      print(`${entry.type === 'folder' ? 'drwxr-xr-x' : '-rw-r--r--'}  ${name.padEnd(34)} ${meta}`, entry.type === 'folder' ? 'dir' : 'out');
    }
    print(`${data.entries.length} item${data.entries.length === 1 ? '' : 's'} in ~/ThreadOS${data.path ? `/${data.path}` : ''}`, 'muted');
  });

  define('cd', 'cd [path]', 'Change the current folder', async (args) => {
    const target = args[0] === undefined || args[0] === '~' ? '' : resolvePath(args[0], cwd);
    const data = await api.files(target);
    cwd = data.path;
    refreshPrompt();
  });

  define('cat', 'cat <file>', 'Print the text of a file', async (args) => {
    if (!args[0]) { fail('Usage: cat <file>'); return; }
    const data = await api.readFile(resolvePath(args[0], cwd));
    print(data.content.replace(/\n$/, ''), 'pre');
  });

  define('mkdir', 'mkdir <name>', 'Create a folder in the current folder', async (args) => {
    if (!args[0]) { fail('Usage: mkdir <name>'); return; }
    const made = await api.makeFolder(cwd, args[0]);
    print(`Created folder ~/ThreadOS/${made.path}`, 'accent');
    ctx.refreshWorkspace();
  });

  define('touch', 'touch <name>', 'Create an empty file', async (args) => {
    if (!args[0]) { fail('Usage: touch <name>'); return; }
    const made = await api.makeFile(cwd, args[0], '');
    print(`Created file ~/ThreadOS/${made.path}`, 'accent');
    ctx.refreshWorkspace();
  });

  define('write', 'write <file> <text>', 'Create or overwrite a text file', async (args, after) => {
    if (!args[0]) { fail('Usage: write <file> <text>'); return; }
    const name = args[0];
    const text = after.slice(after.indexOf(name) + name.length).trim();
    const target = resolvePath(name, cwd);
    const saved = await api.saveFile(target, `${text}\n`);
    print(`Saved ~/ThreadOS/${saved.path} (${formatBytes(saved.size)})`, 'accent');
    ctx.refreshWorkspace();
  });

  define('rm', 'rm <path>', 'Delete a file or folder (asks first)', async (args) => {
    if (!args[0]) { fail('Usage: rm <path>'); return; }
    const target = resolvePath(args[0], cwd);
    if (!target) { fail('The Files root cannot be removed.'); return; }
    const ok = await confirmDialog({
      title: 'Delete from Terminal?',
      message: `“${target}” will be removed from ~/ThreadOS. This cannot be undone.`,
      confirmLabel: 'Delete',
      danger: true,
      iconName: 'trash'
    });
    if (!ok) { print('Cancelled.', 'muted'); return; }
    await api.deleteFile(target);
    print(`Removed ~/ThreadOS/${target}`, 'accent');
    if (cwd === target || cwd.startsWith(`${target}/`)) { cwd = parentOf(cwd); refreshPrompt(); }
    ctx.refreshWorkspace();
  });

  define('notes', 'notes', 'List your saved notes', async () => {
    const notes = await api.notes();
    if (!notes.length) { print('No notes yet. Try "note My first note".', 'muted'); return; }
    for (const note of notes) print(`• ${note.title}  (${note.id.slice(0, 8)})`);
  });

  define('note', 'note <title>', 'Create a new note', async (args) => {
    const title = args.join(' ').trim() || 'Untitled note';
    const note = await api.createNote({ title, body: '' });
    print(`Created note “${note.title}”. Open Notes to write in it.`, 'accent');
    ctx.refreshWorkspace();
  });

  define('projects', 'projects', 'List Workspace projects', async () => {
    const workspace = await api.workspace();
    if (!workspace.projects.length) { print('No projects yet. Create one in Workspace.', 'muted'); return; }
    for (const project of workspace.projects) {
      print(`${project.name.padEnd(24)} ${project.type.padEnd(9)} ${project.itemCount} file${project.itemCount === 1 ? '' : 's'}`);
    }
  });

  define('search', 'search <words>', 'Search notes, files, and projects', async (args) => {
    if (!args.length) { fail('Usage: search <words>'); return; }
    const data = await api.search(args.join(' '));
    if (!data.total) { print('No matches.', 'muted'); return; }
    if (data.notes.length) {
      print('Notes', 'accent');
      for (const note of data.notes) print(`  ${note.title} — ${note.snippet}`);
    }
    if (data.files.length) {
      print('Files', 'accent');
      for (const file of data.files) print(`  ~/ThreadOS/${file.path}${file.snippet ? ` — ${file.snippet}` : ''}`);
    }
    if (data.projects.length) {
      print('Projects', 'accent');
      for (const project of data.projects) print(`  ${project.name} (${project.type}) → ~/ThreadOS/${project.folder}`);
    }
  });

  define('calc', 'calc <expression>', 'Evaluate math, e.g. calc (12+8)*4', async (args) => {
    const expression = args.join(' ');
    if (!expression) { fail('Usage: calc <expression>'); return; }
    const value = computeAnswer(expression) ?? computeAnswer(`0+${expression}`);
    if (value === null) { fail(`Could not evaluate “${expression}”.`); return; }
    print(`${expression} = ${value}`, 'accent');
  });

  define('open', 'open <app>', 'Open a Thread OS app', async (args) => {
    const id = (args[0] || '').toLowerCase();
    if (!APPS[id]) { fail(`Unknown app “${args[0] || ''}”. Try: ${Object.keys(APPS).join(', ')}`); return; }
    ctx.openApp(id);
    print(`Opening ${APPS[id].name}…`, 'accent');
  });

  define('theme', 'theme <wallpaper> [accent]', 'Change wallpaper and accent colour', async (args) => {
    const [wallpaper, accent] = args.map((value) => value?.toLowerCase());
    if (!wallpaper) {
      const prefs = ctx.preferences || {};
      print(`Current theme: ${prefs.wallpaper} · ${prefs.accent}`, 'muted');
      print(`Wallpapers: ${WALLPAPERS.map((item) => item.id).join(', ')}`);
      print(`Accents: ${ACCENTS.map((item) => item.id).join(', ')}`);
      return;
    }
    if (!WALLPAPERS.some((item) => item.id === wallpaper)) {
      fail(`Unknown wallpaper “${wallpaper}”. Choose: ${WALLPAPERS.map((item) => item.id).join(', ')}`);
      return;
    }
    const patch = { wallpaper };
    if (accent) {
      if (!ACCENTS.some((item) => item.id === accent)) {
        fail(`Unknown accent “${accent}”. Choose: ${ACCENTS.map((item) => item.id).join(', ')}`);
        return;
      }
      patch.accent = accent;
    }
    const next = await ctx.updatePreferences(patch);
    print(`Theme set to ${next.wallpaper} · ${next.accent}`, 'accent');
  });

  define('history', 'history', 'Show commands from this session', async () => {
    if (!historyList.length) { print('No commands yet.', 'muted'); return; }
    historyList.forEach((line, index) => print(`${String(index + 1).padStart(4)}  ${line}`));
  });

  define('exit', 'exit', 'Close the Terminal window', async () => {
    print('Closing…', 'muted');
    host.close();
  });

  async function run(rawLine) {
    const line = rawLine.trim();
    if (!line) return;
    historyList.push(line);
    historyCursor = historyList.length;
    print(`${promptText()} ${line}`, 'input');
    const match = line.match(/^(\S+)(?:\s+([\s\S]*))?$/);
    const name = match[1].toLowerCase();
    const after = (match[2] || '').trim();
    const args = splitArgs(after);
    const command = commands[name];
    if (!command) {
      fail(`thread: command not found: ${match[1]}`);
      print('Type "help" to see what this shell can do.', 'muted');
      return;
    }
    try {
      await command.run(args, after, line);
    } catch (error) {
      fail(error?.message || 'That command failed.');
    }
    refreshPrompt();
    scrollBottom();
  }

  let running = false;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (running) return;
    const value = input.value;
    input.value = '';
    running = true;
    try { await run(value); } finally { running = false; input.focus({ preventScroll: true }); }
  });

  input.addEventListener('keydown', async (event) => {
    if (event.key === 'ArrowUp') {
      if (!historyList.length) return;
      event.preventDefault();
      historyCursor = Math.max(0, historyCursor - 1);
      input.value = historyList[historyCursor] || '';
      requestAnimationFrame(() => input.setSelectionRange(input.value.length, input.value.length));
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      historyCursor = Math.min(historyList.length, historyCursor + 1);
      input.value = historyList[historyCursor] || '';
    } else if (event.key === 'Tab') {
      event.preventDefault();
      await complete();
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'l') {
      event.preventDefault();
      linesEl.innerHTML = '';
    }
  });

  async function complete() {
    const value = input.value;
    if (!value) return;
    if (!value.includes(' ')) {
      const matches = Object.keys(commands).filter((name) => name.startsWith(value.toLowerCase()));
      if (matches.length === 1) {
        input.value = `${matches[0]} `;
      } else if (matches.length > 1) {
        print(`${promptText()} ${value}`, 'input');
        print(matches.join('   '), 'muted');
      }
      return;
    }
    const [cmd] = splitArgs(value);
    if (!['cd', 'ls', 'cat', 'rm'].includes(cmd)) return;
    const partial = value.slice(value.lastIndexOf(' ') + 1);
    const slash = partial.lastIndexOf('/');
    const dirPart = slash >= 0 ? partial.slice(0, slash) : '';
    const namePart = (slash >= 0 ? partial.slice(slash + 1) : partial).toLowerCase();
    try {
      const data = await api.files(dirPart ? resolvePath(dirPart, cwd) : cwd);
      const names = data.entries
        .map((entry) => (entry.type === 'folder' ? `${entry.name}/` : entry.name))
        .filter((name) => name.toLowerCase().startsWith(namePart));
      if (names.length === 1) {
        input.value = value.slice(0, value.length - partial.length) + (dirPart ? `${dirPart}/` : '') + names[0];
      } else if (names.length > 1) {
        print(`${promptText()} ${value}`, 'input');
        print(names.join('   '), 'muted');
      }
    } catch { /* completion is best-effort */ }
  }

  const onWindowFocus = () => {
    refreshPrompt();
    input.focus({ preventScroll: true });
  };
  const onWindowClick = (event) => {
    if (window.getSelection()?.toString()) return;
    if (!event.target.closest('input, button')) input.focus({ preventScroll: true });
  };
  host.window.addEventListener('app:focus', onWindowFocus);
  root.addEventListener('click', onWindowClick);

  refreshPrompt();
  printBanner();
  requestAnimationFrame(() => input.focus({ preventScroll: true }));

  return () => {
    host.window.removeEventListener('app:focus', onWindowFocus);
    root.removeEventListener('click', onWindowClick);
  };
}
