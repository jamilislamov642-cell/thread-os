import os from 'node:os';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

function cpuSnapshot() {
  return os.cpus().map((cpu) => {
    const total = Object.values(cpu.times).reduce((sum, value) => sum + value, 0);
    return { idle: cpu.times.idle, total };
  });
}

function readOsName() {
  try {
    const text = fs.readFileSync('/etc/os-release', 'utf8');
    const match = text.match(/^PRETTY_NAME="?([^"\n]+)"?/m);
    if (match) return match[1];
  } catch { /* Non-Linux hosts do not have /etc/os-release. */ }
  return `${os.type()} ${os.release()}`;
}

function networkSnapshot() {
  const interfaces = [];
  for (const [name, addresses] of Object.entries(os.networkInterfaces())) {
    for (const address of addresses || []) {
      if (address.internal) continue;
      interfaces.push({ name, address: address.address, family: address.family, mac: address.mac });
    }
  }
  return { connected: interfaces.length > 0, interfaces };
}

function hasDefaultRoute() {
  try {
    const routes = fs.readFileSync('/proc/net/route', 'utf8').trim().split('\n').slice(1);
    return routes.some((line) => {
      const cols = line.trim().split(/\s+/);
      return cols[1] === '00000000' && cols[7] === '00000000' && cols[0] !== 'lo';
    });
  } catch {
    return false;
  }
}

export function createSystemSampler({ version = '1.0.0' } = {}) {
  let previous = cpuSnapshot();
  const startedAt = Date.now();

  function readCpu() {
    const current = cpuSnapshot();
    let idleSum = 0;
    let totalSum = 0;
    const cores = current.map((cpu, index) => {
      const before = previous[index] || { idle: 0, total: 0 };
      const idle = Math.max(0, cpu.idle - before.idle);
      const total = Math.max(0, cpu.total - before.total);
      idleSum += idle;
      totalSum += total;
      return total > 0 ? Math.round(Math.min(100, Math.max(0, (1 - idle / total) * 100))) : 0;
    });
    previous = current;
    const usage = totalSum > 0 ? Math.round(Math.min(100, Math.max(0, (1 - idleSum / totalSum) * 100))) : 0;
    return { usage, cores, count: current.length };
  }

  return {
    sample() {
      const cpu = readCpu();
      const totalMem = os.totalmem();
      const freeMem = os.freemem();
      const usedMem = Math.max(0, totalMem - freeMem);
      const network = networkSnapshot();
      const cpuInfo = os.cpus()[0] || {};
      return {
        time: new Date().toISOString(),
        version,
        cpu: { ...cpu, model: cpuInfo.model || 'Unknown processor', speedMhz: cpuInfo.speed || null },
        memory: {
          total: totalMem,
          free: freeMem,
          used: usedMem,
          percent: totalMem ? Math.round((usedMem / totalMem) * 100) : 0
        },
        network: { ...network, defaultRoute: hasDefaultRoute() },
        system: {
          hostname: os.hostname(),
          osName: readOsName(),
          platform: os.platform(),
          arch: os.arch(),
          release: os.release(),
          uptime: os.uptime(),
          appUptime: (Date.now() - startedAt) / 1000,
          user: os.userInfo().username
        }
      };
    }
  };
}

// Some hosts report an empty product name (common in lightweight VMs).
export function friendlyCpuName(name) {
  if (!name || name === 'unknown' || name === 'Unknown processor') {
    try {
      const text = execFileSync('sh', ['-c', 'grep -m1 "model name" /proc/cpuinfo 2>/dev/null || true'], { encoding: 'utf8', timeout: 800 });
      const value = text.split(':')[1]?.trim();
      if (value) return value;
    } catch { /* keep fallback */ }
    return 'x86_64 processor';
  }
  return name;
}
