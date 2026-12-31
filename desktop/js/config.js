import { icon } from './icons.js';

export const APPS = {
  workspace: {
    name: 'Workspace',
    tagline: 'Projects and recent work',
    icon: 'layers',
    window: false
  },
  browser: {
    name: 'Browser',
    tagline: 'Search Google and open sites',
    icon: 'browser',
    window: true,
    width: 980,
    height: 640,
    minWidth: 640,
    minHeight: 460
  },
  files: {
    name: 'Files',
    tagline: 'Browse and manage local files',
    icon: 'folder',
    window: true,
    width: 980,
    height: 590,
    minWidth: 660,
    minHeight: 420
  },
  notes: {
    name: 'Notes',
    tagline: 'Write and save quick notes',
    icon: 'note',
    window: true,
    width: 790,
    height: 540,
    minWidth: 560,
    minHeight: 400
  },
  calculator: {
    name: 'Calculator',
    tagline: 'Everyday calculations',
    icon: 'calculator',
    window: true,
    width: 368,
    height: 540,
    minWidth: 310,
    minHeight: 450
  },
  terminal: {
    name: 'Terminal',
    tagline: 'Thread Shell command line',
    icon: 'terminal',
    window: true,
    width: 760,
    height: 480,
    minWidth: 520,
    minHeight: 340
  },
  focus: {
    name: 'Focus',
    tagline: 'Pomodoro timer and session log',
    icon: 'timer',
    window: true,
    width: 520,
    height: 670,
    minWidth: 420,
    minHeight: 480
  },
  monitor: {
    name: 'System Monitor',
    tagline: 'Live CPU, memory, and network',
    icon: 'monitor',
    window: true,
    width: 790,
    height: 620,
    minWidth: 600,
    minHeight: 460
  },
  settings: {
    name: 'Settings',
    tagline: 'Desktop, Riff, and system',
    icon: 'settings',
    window: true,
    width: 810,
    height: 600,
    minWidth: 600,
    minHeight: 460
  }
};

export const PINNABLE_APPS = ['browser', 'files', 'notes', 'calculator', 'monitor', 'focus', 'terminal', 'settings'];
export const LAUNCHER_ORDER = ['workspace', 'browser', 'files', 'notes', 'calculator', 'terminal', 'focus', 'monitor', 'settings'];

export const WALLPAPERS = [
  { id: 'aurora', name: 'Aurora' },
  { id: 'midnight', name: 'Midnight' },
  { id: 'nebula', name: 'Nebula' },
  { id: 'graphite', name: 'Graphite' },
  { id: 'ember', name: 'Ember' },
  { id: 'glacier', name: 'Glacier' }
];

export const ACCENTS = [
  { id: 'sky', name: 'Sky', color: '#7cc8ff' },
  { id: 'violet', name: 'Violet', color: '#b4a1ff' },
  { id: 'mint', name: 'Mint', color: '#74e6c0' },
  { id: 'rose', name: 'Rose', color: '#ff9ab8' },
  { id: 'amber', name: 'Amber', color: '#ffc46b' },
  { id: 'orchid', name: 'Orchid', color: '#f08cff' }
];

export const DEFAULT_PREFERENCES = {
  wallpaper: 'aurora',
  accent: 'sky',
  animations: true,
  pinnedApps: [...PINNABLE_APPS],
  quickNote: '',
  raccoon: { enabled: true, x: 88.5, y: 80 }
};

export const PET_ACTIONS = [
  { id: 'google', label: 'Google', sub: 'Search the web', icon: 'google', wide: true },
  { id: 'browser', label: 'Browser', icon: 'browser' },
  { id: 'files', label: 'Files', icon: 'folder' },
  { id: 'notes', label: 'Notes', icon: 'note' },
  { id: 'calculator', label: 'Calculator', icon: 'calculator' },
  { id: 'terminal', label: 'Terminal', icon: 'terminal' },
  { id: 'focus', label: 'Focus', icon: 'timer' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
  { id: 'monitor', label: 'Monitor', icon: 'monitor' }
];

export function appGlyph(appId) {
  const app = APPS[appId];
  if (appId === 'google') {
    return `<span class="app-glyph" data-app="google" aria-hidden="true">${icon('google')}</span>`;
  }
  const iconName = app?.icon || 'sparkles';
  return `<span class="app-glyph" data-app="${appId}" aria-hidden="true">${icon(iconName)}</span>`;
}

export function appName(appId) {
  return APPS[appId]?.name || appId.charAt(0).toUpperCase() + appId.slice(1);
}
