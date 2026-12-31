// Thread OS icon set. One stroke style, one grid, one visual voice.
const P = (d, extra = '') =>
  `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;

const icons = {
  launcher: `<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>`,
  workspace: `<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M3.5 9h17M9 9v10.5"/>`,
  layers: `<path d="m12 3.5 8.5 4.5L12 12.5 3.5 8 12 3.5Z"/><path d="m4.5 12 7.5 4 7.5-4M4.5 16l7.5 4 7.5-4"/>`,
  browser: `<circle cx="12" cy="12" r="8.5"/><path d="M3.6 9.5h16.8M3.6 14.5h16.8M12 3.5c2.4 2.4 3.6 5.3 3.6 8.5s-1.2 6.1-3.6 8.5c-2.4-2.4-3.6-5.3-3.6-8.5S9.6 5.9 12 3.5Z"/>`,
  folder: `<path d="M3.5 7.5A2.5 2.5 0 0 1 6 5h4l2 2.2h6a2.5 2.5 0 0 1 2.5 2.5v6.8A2.5 2.5 0 0 1 18 19H6a2.5 2.5 0 0 1-2.5-2.5v-9Z"/>`,
  note: `<path d="M6 3.8h8.6L19 8.2v12H6a1.8 1.8 0 0 1-1.8-1.8V5.6A1.8 1.8 0 0 1 6 3.8Z"/><path d="M14.3 3.8v4.7H19M8 12h7.5M8 15.6h5"/>`,
  calculator: `<rect x="5" y="3.5" width="14" height="17" rx="3"/><path d="M8.2 7.5h7.6M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 15.6h.01M12 15.6h.01M15.5 15.6h.01"/>`,
  monitor: `<rect x="3" y="4.5" width="18" height="13" rx="3"/><path d="M7 12.2h2.4l1.6-3.5 2.5 6 1.6-2.5H17M9 20.5h6M12 17.7v2.8"/>`,
  activity: `<path d="M3 12.5h4l2.3-6 4.3 12 2.6-7.2L18 12.5h3"/>`,
  settings: `<path d="M4 7h9M17 7h3M4 17h3M11 17h9M4 12h4M12 12h8"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/><circle cx="10" cy="12" r="2"/>`,
  search: `<circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.5 15.5 4.5 4.5"/>`,
  plus: `<path d="M12 5v14M5 12h14"/>`,
  x: `<path d="m6 6 12 12M18 6 6 18"/>`,
  minus: `<path d="M5 12h14"/>`,
  maximize: `<rect x="5" y="5" width="14" height="14" rx="2.2"/>`,
  restore: `<rect x="4.5" y="8" width="11.5" height="11.5" rx="2"/><path d="M8 8V6.5A2 2 0 0 1 10 4.5h7.5a2 2 0 0 1 2 2V14a2 2 0 0 1-2 2H16"/>`,
  'chevron-left': `<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>`,
  'chevron-right': `<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>`,
  'chevron-down': `<path d="m5.5 9 6.5 6.5L18.5 9"/>`,
  'chevron-up': `<path d="m5.5 15 6.5-6.5L18.5 15"/>`,
  'arrow-left': `<path d="M19 12H5M11 6l-6 6 6 6"/>`,
  'arrow-right': `<path d="M5 12h14M13 6l6 6-6 6"/>`,
  'arrow-up': `<path d="M12 19V5M6 11l6-6 6 6"/>`,
  'arrow-up-right': `<path d="M7 17 17 7M8 7h9v9"/>`,
  refresh: `<path d="M20 11a8 8 0 0 0-14.7-3.6L3.5 9M3.5 5.5V9H7M4 13a8 8 0 0 0 14.7 3.6l1.8-1.6M20.5 18.5V15H17"/>`,
  home: `<path d="m3.5 11 8.5-7 8.5 7M5.5 9.5v9a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5v-9M9.7 20v-5.8h4.6V20"/>`,
  trash: `<path d="M4.5 7h15M9.5 7V4.8h5V7M6.5 7l.8 11.7a1.8 1.8 0 0 0 1.8 1.7h5.8a1.8 1.8 0 0 0 1.8-1.7L17.5 7M10 11v5.5M14 11v5.5"/>`,
  edit: `<path d="M4 20l1-4.5L16.8 3.7a2 2 0 0 1 2.9 0l.6.6a2 2 0 0 1 0 2.9L8.5 19 4 20ZM14.8 5.8l3.4 3.4"/>`,
  check: `<path d="m5 12.5 4.6 4.5L19 6.8"/>`,
  'check-circle': `<circle cx="12" cy="12" r="8.5"/><path d="m8.2 12.2 2.6 2.6 5-5.3"/>`,
  alert: `<path d="M12 4 2.9 19.2a.9.9 0 0 0 .8 1.3h16.6a.9.9 0 0 0 .8-1.3L12 4Z"/><path d="M12 9.5v5M12 17.3h.01"/>`,
  info: `<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.3M12 7.8h.01"/>`,
  'file-text': `<path d="M6 3.8h8.2L19 8.5v11.7H6a1.8 1.8 0 0 1-1.8-1.8V5.6A1.8 1.8 0 0 1 6 3.8Z"/><path d="M14.2 3.8v4.7H19M8 12h7M8 15.6h7M8 8.6h2.5"/>`,
  'file-plus': `<path d="M6 3.8h8.2L19 8.5v11.7H6a1.8 1.8 0 0 1-1.8-1.8V5.6A1.8 1.8 0 0 1 6 3.8Z"/><path d="M14.2 3.8v4.7H19M12.5 11.5v6M9.5 14.5h6"/>`,
  image: `<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="8.6" cy="9.4" r="1.5"/><path d="m4.5 17 4.7-4.7 3.2 3.1 2.5-2.3 4.6 4.1"/>`,
  download: `<path d="M12 4v11M7.5 10.8 12 15.3l4.5-4.5M4.5 19.5h15"/>`,
  power: `<path d="M12 3.5v8M7 6.3a7.6 7.6 0 1 0 10 0"/>`,
  restart: `<path d="M20 11a8 8 0 1 0-2.3 6.2M20 5v6h-6"/>`,
  eye: `<path d="M2.8 12S6.2 5.8 12 5.8 21.2 12 21.2 12 17.8 18.2 12 18.2 2.8 12 2.8 12Z"/><circle cx="12" cy="12" r="2.7"/>`,
  'eye-off': `<path d="M4 4l16 16M9.9 6.2A9.8 9.8 0 0 1 12 5.8c5.8 0 9.2 6.2 9.2 6.2a16 16 0 0 1-2.9 3.6M6.3 7.6A16 16 0 0 0 2.8 12s3.4 6.2 9.2 6.2c1.3 0 2.5-.3 3.6-.8M9.9 9.9a3 3 0 0 0 4.2 4.2"/>`,
  paw: `<path d="M8.2 10.2c-1.6.8-3.2 2.5-2.8 4.7.3 1.7 2 2.6 3.7 2.3.8-.1 1.9-.5 2.9-.5s2.1.4 2.9.5c1.7.3 3.4-.6 3.7-2.3.4-2.2-1.2-3.9-2.8-4.7-1.3-.6-2.5-1.3-3.8-1.3s-2.5.7-3.8 1.3Z"/><ellipse cx="5.7" cy="7.8" rx="1.7" ry="2.2"/><ellipse cx="10.2" cy="5.2" rx="1.7" ry="2.2"/><ellipse cx="14.5" cy="5.6" rx="1.7" ry="2.2"/><ellipse cx="18.2" cy="8.8" rx="1.7" ry="2.2"/>`,
  sparkles: `<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3ZM19 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2ZM5.2 15l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6.6-1.5Z"/>`,
  wifi: `<path d="M3.2 9.2a13.2 13.2 0 0 1 17.6 0M6.3 12.5a8.7 8.7 0 0 1 11.4 0M9.4 15.7a4.2 4.2 0 0 1 5.2 0M12 19h.01"/>`,
  'wifi-off': `<path d="M4 4l16 16M9.4 15.7a4.2 4.2 0 0 1 5.2 0M6.3 12.5a8.7 8.7 0 0 1 2.2-1.6M15.6 11a8.7 8.7 0 0 1 2.1 1.5M3.2 9.2a13.2 13.2 0 0 1 3.4-2.3M11.2 6.3a13.3 13.3 0 0 1 9.6 2.9M12 19h.01"/>`,
  clock: `<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3.1 2"/>`,
  chip: `<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M9.5 3.5V7M14.5 3.5V7M9.5 17v3.5M14.5 17v3.5M3.5 9.5H7M3.5 14.5H7M17 9.5h3.5M17 14.5h3.5"/>`,
  'hard-drive': `<rect x="3.5" y="5" width="17" height="14" rx="3"/><path d="M3.8 13.5h16.4M7 16.5h.01M10.3 16.5h.01"/>`,
  'panel-right': `<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M14.5 4.8v14.4"/>`,
  'panel-left': `<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M9.5 4.8v14.4"/>`,
  'more-horizontal': `<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>`,
  at: `<circle cx="12" cy="12" r="4"/><path d="M16 8v5a2.4 2.4 0 0 0 4.7.8A9 9 0 1 0 17 19.2"/>`,
  star: `<path d="m12 3.5 2.6 5.3 5.9.8-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.8L12 3.5Z"/>`,
  send: `<path d="M20.5 3.5 3.8 10l6.4 2.8 2.8 6.4 7.5-15.7ZM10.2 12.8l5-5"/>`,
  'external-link': `<path d="M14 4h6v6M20 4l-9 9M18 14.5v3.7a1.8 1.8 0 0 1-1.8 1.8H5.6a1.8 1.8 0 0 1-1.8-1.8V7.6a1.8 1.8 0 0 1 1.8-1.8h3.7"/>`,
  terminal: `<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="m7 9.5 3.2 3L7 15.5M12.5 15.5h4.5"/>`,
  timer: `<circle cx="12" cy="13.2" r="8"/><path d="M12 9.2v4l2.6 1.6M9.4 3h5.2M18.6 6.6l1.8 1.8"/>`,
  play: `<path d="M8 5.4v13.2L18.6 12 8 5.4Z"/>`,
  pause: `<path d="M8.6 5.5v13M15.4 5.5v13"/>`,
  'rotate-ccw': `<path d="M4 4.5V10h5.5M4.6 10a8 8 0 1 1 1.9 8.4"/>`,
  equals: `<path d="M5 9.2h14M5 14.8h14"/>`,
  moon: `<path d="M20 14.2A8.4 8.4 0 0 1 9.8 4 8.5 8.5 0 1 0 20 14.2Z"/>`,
  sun: `<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"/>`,
  cpu: `<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M9.5 3.5V7M14.5 3.5V7M9.5 17v3.5M14.5 17v3.5M3.5 9.5H7M3.5 14.5H7M17 9.5h3.5M17 14.5h3.5"/>`,
  'corner-down-left': `<path d="M9 10 4.5 14.5 9 19M4.5 14.5H15a4.5 4.5 0 0 0 4.5-4.5V4.5"/>`
};

const googleIcon = `<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.3-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.3 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.3-.4-3.5z"/></svg>`;

export function icon(name, className = '') {
  if (name === 'google') return googleIcon;
  const body = icons[name] || icons.info;
  return `<svg class="ico ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}

export function mountIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((node) => {
    const name = node.getAttribute('data-icon');
    if (name === 'google') {
      node.innerHTML = googleIcon;
    } else {
      const span = document.createElement('span');
      span.className = 'ico-wrap';
      span.innerHTML = icon(name);
      node.replaceChildren(...span.childNodes);
    }
    node.removeAttribute('data-icon');
    node.classList.add('icon-mounted');
  });
}
