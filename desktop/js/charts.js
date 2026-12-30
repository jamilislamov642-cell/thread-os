// Real-data line charts. No synthetic values: the caller passes only samples from /api/system.
let uid = 0;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function coordinates(values, { width, height, left, right, top, bottom, windowSize }) {
  if (!values.length) return [];
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const yFor = (value) => top + (1 - clamp(Number(value) || 0, 0, 100) / 100) * plotH;
  // A single reading is drawn as a flat line at that value, with the live point on the right.
  if (values.length === 1) return [{ x: left + 2, y: yFor(values[0]) }, { x: left + plotW, y: yFor(values[0]) }];
  // Early samples spread across the chart instead of bunching at the right edge.
  const domain = Math.max(2, Math.min(windowSize, values.length));
  const offset = domain - values.length;
  const span = Math.max(1, domain - 1);
  return values.map((value, index) => ({
    x: left + ((offset + index) / span) * plotW,
    y: yFor(value)
  }));
}

function smoothPath(points, top, bottom) {
  if (!points.length) return '';
  if (points.length === 1) return `M${(points[0].x - 14).toFixed(2)} ${points[0].y.toFixed(2)} L${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  let d = `M${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] || points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = clamp(p1.y + (p2.y - p0.y) / 6, top, bottom);
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = clamp(p2.y - (p3.y - p1.y) / 6, top, bottom);
    d += ` C${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

/**
 * Thin glowing line graph with soft area fill.
 * @param {number[]} values CPU percentages, oldest first.
 * @param {{variant?: 'side'|'monitor', windowSize?: number, grid?: boolean}} options
 */
export function cpuGraphSvg(values = [], { variant = 'side', windowSize = 48, grid = true } = {}) {
  const id = `g${++uid}`;
  const dims = variant === 'monitor'
    ? { width: 600, height: 140, left: 6, right: 10, top: 14, bottom: 12 }
    : { width: 280, height: 84, left: 4, right: 8, top: 9, bottom: 8 };
  const { width, height, left, right, top, bottom } = dims;
  const baseline = height - bottom;
  const samples = (Array.isArray(values) ? values : []).filter((v) => Number.isFinite(Number(v))).map((v) => clamp(Number(v), 0, 100));
  const points = coordinates(samples, { width, height, left, right, top, bottom, windowSize });
  const line = smoothPath(points, top, baseline);
  const area = points.length
    ? `${line} L${points[points.length - 1].x.toFixed(2)} ${baseline} L${points[0].x.toFixed(2)} ${baseline} Z`
    : '';
  const last = points[points.length - 1];
  const strokeWidth = variant === 'monitor' ? 2.2 : 1.8;
  const gridLines = grid
    ? [25, 50, 75].map((percent) => {
        const y = top + (1 - percent / 100) * (height - top - bottom);
        return `<line x1="${left}" y1="${y.toFixed(1)}" x2="${width - right}" y2="${y.toFixed(1)}" style="stroke:rgba(255,255,255,.06);stroke-width:1;stroke-dasharray:2 5" vector-effect="non-scaling-stroke"/>`;
      }).join('')
    : '';
  const emptyLine = samples.length === 0
    ? `<line x1="${left + 2}" y1="${baseline}" x2="${width - right - 2}" y2="${baseline}" style="stroke:var(--text-3);stroke-width:1.5;stroke-linecap:round;opacity:.6" vector-effect="non-scaling-stroke"/>`
    : '';
  return `<svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" style="stop-color:var(--accent);stop-opacity:.34"/>
        <stop offset="0.7" style="stop-color:var(--accent);stop-opacity:.06"/>
        <stop offset="1" style="stop-color:var(--accent);stop-opacity:0"/>
      </linearGradient>
      <linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" style="stop-color:var(--accent-2)"/>
        <stop offset="0.55" style="stop-color:var(--accent)"/>
        <stop offset="1" style="stop-color:#e4f6ff"/>
      </linearGradient>
      <filter id="${id}g" x="-20%" y="-40%" width="140%" height="180%">
        <feGaussianBlur stdDeviation="${variant === 'monitor' ? 3 : 2.2}" result="blur"/>
        <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>
    ${gridLines}
    ${emptyLine}
    ${area ? `<path d="${area}" fill="url(#${id}f)"/>` : ''}
    ${line ? `<path d="${line}" fill="none" stroke="url(#${id}s)" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" filter="url(#${id}g)" vector-effect="non-scaling-stroke"/>` : ''}
    ${last ? `<circle cx="${last.x.toFixed(2)}" cy="${last.y.toFixed(2)}" r="${variant === 'monitor' ? 3.2 : 2.5}" style="fill:#f5fbff;stroke:var(--accent);stroke-width:1.8" vector-effect="non-scaling-stroke"/>` : ''}
  </svg>`;
}

/** Very small taskbar sparkline. */
export function sparklineSvg(values = [], windowSize = 24) {
  const id = `s${++uid}`;
  const width = 54;
  const height = 24;
  const left = 1.5;
  const right = 2.5;
  const top = 4;
  const bottom = 4;
  const samples = (Array.isArray(values) ? values : []).filter((v) => Number.isFinite(Number(v))).slice(-windowSize);
  const baseline = height - bottom;
  const points = coordinates(samples, { width, height, left, right, top, bottom, windowSize });
  const line = smoothPath(points, top, baseline);
  const area = points.length > 1 ? `${line} L${points[points.length - 1].x.toFixed(2)} ${baseline} L${points[0].x.toFixed(2)} ${baseline} Z` : '';
  const last = points[points.length - 1];
  if (!samples.length) {
    return `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true" focusable="false"><line x1="${left}" y1="${baseline}" x2="${width - right}" y2="${baseline}" style="stroke:var(--text-3);stroke-width:1.2;stroke-linecap:round;opacity:.6"/></svg>`;
  }
  return `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" style="stop-color:var(--accent);stop-opacity:.3"/>
        <stop offset="1" style="stop-color:var(--accent);stop-opacity:0"/>
      </linearGradient>
      <filter id="${id}f" x="-20%" y="-40%" width="140%" height="180%">
        <feGaussianBlur stdDeviation="1.4" result="blur"/>
        <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>
    ${area ? `<path d="${area}" fill="url(#${id})"/>` : ''}
    <path d="${line}" fill="none" stroke="url(#${id}s)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" filter="url(#${id}f)" vector-effect="non-scaling-stroke"/>
    <linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" style="stop-color:var(--accent-2)"/>
      <stop offset="1" style="stop-color:var(--accent)"/>
    </linearGradient>
    ${last ? `<circle cx="${last.x.toFixed(2)}" cy="${last.y.toFixed(2)}" r="2" style="fill:#fff;stroke:var(--accent);stroke-width:1.3" vector-effect="non-scaling-stroke"/>` : ''}
  </svg>`;
}
