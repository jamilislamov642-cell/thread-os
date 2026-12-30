import { icon } from '../icons.js';
import { cpuGraphSvg } from '../charts.js';
import { escapeHtml, formatBytes, formatUptime, formatShortDate } from '../ui.js';

export function mount(root, ctx) {
  root.innerHTML = `
    <div class="app monitor-app">
      <header class="monitor-head">
        <div>
          <p class="eyebrow">LIVE TELEMETRY</p>
          <h2>System Monitor</h2>
          <p>Real readings from this computer. Fresh data arrives every two seconds.</p>
        </div>
        <span class="live-pill"><span></span>LIVE</span>
      </header>
      <div class="monitor-cards">
        <div class="stat-card">
          <div class="stat-label">${icon('chip')}CPU usage</div>
          <div class="stat-value" id="monCpu">—</div>
          <div class="stat-sub" id="monCpuSub">Waiting for a sample</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">${icon('hard-drive')}Memory</div>
          <div class="stat-value" id="monMem">—</div>
          <div class="stat-meter"><span id="monMemBar"></span></div>
          <div class="stat-sub" id="monMemSub">Waiting for a sample</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">${icon('clock')}Uptime</div>
          <div class="stat-value" id="monUptime">—</div>
          <div class="stat-sub" id="monUptimeSub">Since this computer started</div>
        </div>
      </div>
      <section class="monitor-graph-card">
        <div class="monitor-graph-head"><strong>CPU usage over time</strong><span id="monGraphCaption">Last 48 samples</span></div>
        <div class="monitor-graph" id="monCpuGraph" role="img" aria-label="CPU usage graph"></div>
        <div class="monitor-graph-axis"><span>older</span><span>now</span></div>
      </section>
      <div class="monitor-cores" id="monCores" aria-label="CPU cores"></div>
      <div class="monitor-facts" id="monFacts"></div>
    </div>`;

  const cpuEl = root.querySelector('#monCpu');
  const cpuSub = root.querySelector('#monCpuSub');
  const memEl = root.querySelector('#monMem');
  const memBar = root.querySelector('#monMemBar');
  const memSub = root.querySelector('#monMemSub');
  const uptimeEl = root.querySelector('#monUptime');
  const uptimeSub = root.querySelector('#monUptimeSub');
  const graphEl = root.querySelector('#monCpuGraph');
  const coresEl = root.querySelector('#monCores');
  const factsEl = root.querySelector('#monFacts');
  const captionEl = root.querySelector('#monGraphCaption');
  let lastCoreCount = -1;

  function render(sample, history) {
    if (!sample) return;
    const { cpu, memory, system } = sample;
    cpuEl.innerHTML = `${cpu.usage}<small>%</small>`;
    cpuSub.textContent = `${cpu.count} logical processor${cpu.count === 1 ? '' : 's'}${cpu.speedMhz ? ` · ${(cpu.speedMhz / 1000).toFixed(2)} GHz` : ''}`;
    memEl.innerHTML = `${memory.percent}<small>%</small>`;
    memBar.style.width = `${Math.min(100, memory.percent)}%`;
    memSub.textContent = `${formatBytes(memory.used)} of ${formatBytes(memory.total)} in use`;
    uptimeEl.textContent = formatUptime(system.uptime);
    uptimeSub.textContent = `Thread OS session: ${formatUptime(system.appUptime)}`;
    graphEl.innerHTML = cpuGraphSvg(history, { variant: 'monitor', windowSize: 48 });
    if (captionEl) captionEl.textContent = `${history.length} sample${history.length === 1 ? '' : 's'} captured · 48-sample window`;

    if (cpu.cores.length !== lastCoreCount) {
      lastCoreCount = cpu.cores.length;
      coresEl.innerHTML = cpu.cores.map((_, index) => `<div class="core-row"><span>Core ${index + 1}</span><div class="core-bar"><span data-core-bar="${index}"></span></div><strong data-core-value="${index}">0%</strong></div>`).join('');
    }
    cpu.cores.forEach((value, index) => {
      const bar = coresEl.querySelector(`[data-core-bar="${index}"]`);
      const label = coresEl.querySelector(`[data-core-value="${index}"]`);
      if (bar) bar.style.width = `${value}%`;
      if (label) label.textContent = `${value}%`;
    });

    const net = sample.network || { connected: false, interfaces: [] };
    const networkText = !net.connected ? 'Offline' : ctx.networkLabel(sample);
    const facts = [
      ['Processor', cpu.model],
      ['Operating system', system.osName],
      ['Architecture', system.arch],
      ['Hostname', system.hostname],
      ['Network', `${networkText}${net.interfaces?.[0] ? ` · ${net.interfaces[0].name}` : ''}`],
      ['Kernel', system.release],
      ['Thread OS', `Version ${sample.version || '1.0.0'}`],
      ['Today', formatShortDate(sample.time)]
    ];
    factsEl.innerHTML = facts.map(([label, value]) => `<div class="fact"><span>${escapeHtml(label)}</span><strong title="${escapeHtml(value)}">${escapeHtml(value)}</strong></div>`).join('');
  }

  const initial = ctx.getSystemState();
  if (initial.latest) render(initial.latest, initial.history);
  const unsubscribe = ctx.onSystem((sample, history) => render(sample, history));

  return () => unsubscribe();
}
