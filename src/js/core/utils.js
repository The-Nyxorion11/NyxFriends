/* Shared formatting, parsing and small DOM-free helpers. */

export const EMPTY = '—';

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const escapeAttr = escapeHtml;

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function toNumber(value, fallback = null) {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
  const parsed = Number(String(value).replace(/,/g, '').trim());
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function toBool(value, fallback = false) {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  const text = String(value).trim().toLowerCase();
  if (['true', 'yes', 'on', '1', 'enabled', 'enable'].includes(text)) return true;
  if (['false', 'no', 'off', '0', 'disabled', 'disable'].includes(text)) return false;
  return fallback;
}

export function formatNumber(value, options = {}) {
  const number = toNumber(value);
  if (number === null) return EMPTY;
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0, ...options }).format(number);
}

export function formatPercent(value, digits = 0) {
  const number = toNumber(value);
  if (number === null) return EMPTY;
  return `${number.toFixed(digits)}%`;
}

export function formatBytes(bytes, digits = 1) {
  const value = toNumber(bytes);
  if (value === null) return EMPTY;
  if (value === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const index = clamp(Math.floor(Math.log(Math.abs(value)) / Math.log(1024)), 0, units.length - 1);
  const number = value / 1024 ** index;
  const decimals = number >= 100 || index === 0 ? 0 : digits;
  return `${number.toFixed(decimals)} ${units[index]}`;
}

export function formatMemoryMb(mb) {
  const value = toNumber(mb);
  if (value === null) return EMPTY;
  return value >= 1024 ? `${(value / 1024).toFixed(value >= 10240 ? 0 : 1)} GB` : `${Math.round(value)} MB`;
}

export function formatDuration(seconds) {
  const value = toNumber(seconds);
  if (value === null || value < 0) return EMPTY;
  if (value < 1) return '<1s';
  const days = Math.floor(value / 86400);
  const hours = Math.floor((value % 86400) / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const secs = Math.floor(value % 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${secs}s`;
  return `${secs}s`;
}

export function formatUptime(seconds) {
  const value = toNumber(seconds);
  if (value === null || value < 0) return EMPTY;
  const days = Math.floor(value / 86400);
  const hours = Math.floor((value % 86400) / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes && parts.length < 2) parts.push(`${minutes}m`);
  if (!parts.length) parts.push(`${Math.floor(value)}s`);
  return parts.join(' ');
}

export function parseTimestamp(value) {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    const ms = value < 1e11 ? value * 1000 : value;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const text = String(value).trim();
  if (!text) return null;
  if (/^-?\d+(\.\d+)?$/.test(text)) return parseTimestamp(Number(text));
  const direct = new Date(text);
  if (!Number.isNaN(direct.getTime())) return direct;
  const normalized = new Date(text.replace(' ', 'T'));
  return Number.isNaN(normalized.getTime()) ? null : normalized;
}

export function formatDateTime(value) {
  const date = parseTimestamp(value);
  if (!date) return EMPTY;
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function formatDate(value) {
  const date = parseTimestamp(value);
  if (!date) return EMPTY;
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

export function formatRelativeTime(value) {
  const date = parseTimestamp(value);
  if (!date) return EMPTY;
  const diff = date.getTime() - Date.now();
  const abs = Math.abs(diff);
  const units = [
    ['year', 31536000000],
    ['month', 2592000000],
    ['week', 604800000],
    ['day', 86400000],
    ['hour', 3600000],
    ['minute', 60000],
    ['second', 1000],
  ];
  for (const [unit, ms] of units) {
    if (abs >= ms || unit === 'second') {
      const amount = Math.round(diff / ms);
      try {
        return new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(amount, unit);
      } catch {
        return `${Math.abs(amount)} ${unit}${Math.abs(amount) === 1 ? '' : 's'} ${amount < 0 ? 'ago' : 'from now'}`;
      }
    }
  }
  return 'just now';
}

export function humanizeKey(key) {
  const text = String(key ?? '');
  const known = {
    motd: 'MOTD',
    pvp: 'PvP',
    tps: 'TPS',
    ram: 'RAM',
    cpu: 'CPU',
    ip: 'IP',
    uuid: 'UUID',
    eula: 'EULA',
    api: 'API',
    ftp: 'FTP',
    ssh: 'SSH',
    rcon: 'RCON',
    java: 'Java',
    jvm: 'JVM',
    op: 'Operator',
    ops: 'Operators',
    id: 'ID',
    url: 'URL',
    dns: 'DNS',
    json: 'JSON',
    yaml: 'YAML',
    modrinth: 'Modrinth',
    curseforge: 'CurseForge',
    doDaylightCycle: 'Do daylight cycle',
    doWeatherCycle: 'Do weather cycle',
    doMobSpawning: 'Do mob spawning',
    doFireTick: 'Do fire tick',
    doInsomnia: 'Do insomnia',
    doImmediateRespawn: 'Do immediate respawn',
    doMobLoot: 'Do mob loot',
    doTileDrops: 'Do tile drops',
    doEntityDrops: 'Do entity drops',
    keepInventory: 'Keep inventory',
    mobGriefing: 'Mob griefing',
    naturalRegeneration: 'Natural regeneration',
    randomTickSpeed: 'Random tick speed',
    sendCommandFeedback: 'Send command feedback',
    showDeathMessages: 'Show death messages',
    announceAdvancements: 'Announce advancements',
    commandBlockOutput: 'Command block output',
    logAdminCommands: 'Log admin commands',
    reducedDebugInfo: 'Reduced debug info',
    spawnRadius: 'Spawn radius',
    spectatorsGenerateChunks: 'Spectators generate chunks',
    maxCommandChainLength: 'Max command chain length',
    maxEntityCramming: 'Max entity cramming',
    disableElytraMovementCheck: 'Disable elytra movement check',
    forgiveDeadPlayers: 'Forgive dead players',
    universalAnger: 'Universal anger',
    playersSleepingPercentage: 'Players sleeping percentage',
    levelName: 'Level name',
    levelSeed: 'Level seed',
    maxPlayers: 'Max players',
    onlineMode: 'Online mode',
    viewDistance: 'View distance',
    simulationDistance: 'Simulation distance',
    spawnProtection: 'Spawn protection',
    allowFlight: 'Allow flight',
    generateStructures: 'Generate structures',
    allowNether: 'Allow Nether',
    allowEnd: 'Allow End',
    enableCommandBlock: 'Enable command blocks',
    enforceWhitelist: 'Enforce whitelist',
    opPermissionLevel: 'Operator permission level',
    playerIdleTimeout: 'Player idle timeout',
    autoStart: 'Start on launch',
    restartOnCrash: 'Restart on crash',
    memoryMb: 'Memory',
    jvmArgs: 'JVM arguments',
    javaPath: 'Java path',
    serverDir: 'Server directory',
    backupDir: 'Backup directory',
    includeWorlds: 'Include worlds',
    lastBackupAt: 'Last backup',
    createdAt: 'Created',
    updatedAt: 'Updated',
    sizeBytes: 'Size',
    type: 'Type',
    tps: 'TPS',
  };
  if (known[key] !== undefined) return known[key];
  const spaced = text
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[_.-]+/g, ' ')
    .trim();
  if (!spaced) return EMPTY;
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function initials(name, max = 2) {
  const text = String(name ?? '').trim();
  if (!text) return '?';
  const words = text.split(/[\s._-]+/).filter(Boolean);
  if (words.length === 1) return [...words[0]].slice(0, max).join('').toUpperCase();
  return words
    .slice(0, max)
    .map((word) => [...word][0] || '')
    .join('')
    .toUpperCase();
}

export function hashString(value) {
  const text = String(value ?? '');
  let hash = 5381;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 33) ^ text.charCodeAt(index);
  }
  return hash >>> 0;
}

export function hueFor(value) {
  return 236 + (hashString(value) % 106);
}

export function avatarGradient(seed) {
  const hue = hueFor(seed);
  const hue2 = (hue + 52) % 360;
  return `linear-gradient(140deg, hsl(${hue} 70% 56%), hsl(${hue2} 68% 44%))`;
}

export function debounce(fn, wait = 200) {
  let timer = null;
  const debounced = (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
  debounced.cancel = () => clearTimeout(timer);
  return debounced;
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let uidCounter = 0;
export function uid(prefix = 'id') {
  uidCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${uidCounter}`;
}

export function copyText(text) {
  const value = String(text ?? '');
  if (!value) return Promise.resolve(false);
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard
      .writeText(value)
      .then(() => true)
      .catch(() => fallbackCopy(value));
  }
  return Promise.resolve(fallbackCopy(value));
}

function fallbackCopy(value) {
  try {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

export function stripMinecraftColors(text) {
  return String(text ?? '').replace(/[§&][0-9a-fk-or]/gi, '');
}

const MC_COLORS = {
  0: '#000000',
  1: '#0000aa',
  2: '#00aa00',
  3: '#00aaaa',
  4: '#aa0000',
  5: '#aa00aa',
  6: '#ffaa00',
  7: '#aaaaaa',
  8: '#555555',
  9: '#5555ff',
  a: '#55ff55',
  b: '#55ffff',
  c: '#ff5555',
  d: '#ff55ff',
  e: '#ffff55',
  f: '#ffffff',
};

/** Convert Minecraft § formatting into safe HTML for MOTD previews. */
export function motdToHtml(text) {
  const input = String(text ?? '').replace(/\\n/g, '\n');
  if (!input) return '';
  const parts = input.split(/([§&][0-9a-fk-or])/gi);
  let state = { color: null, bold: false, italic: false, underline: false, strike: false };
  return parts
    .map((part) => {
      if (/^[§&][0-9a-fk-or]$/i.test(part)) {
        const code = part[1].toLowerCase();
        if (MC_COLORS[code]) {
          state = { ...state, color: MC_COLORS[code], bold: false, italic: false, underline: false, strike: false };
        } else if (code === 'l') state.bold = true;
        else if (code === 'o') state.italic = true;
        else if (code === 'n') state.underline = true;
        else if (code === 'm') state.strike = true;
        else if (code === 'r') state = { color: null, bold: false, italic: false, underline: false, strike: false };
        return '';
      }
      const escaped = escapeHtml(part).replace(/\n/g, '<br>');
      if (!escaped) return '';
      const styles = [];
      if (state.color) styles.push(`color:${state.color}`);
      if (state.bold) styles.push('font-weight:700');
      if (state.italic) styles.push('font-style:italic');
      if (state.underline) styles.push('text-decoration:underline');
      if (state.strike) styles.push('text-decoration:line-through');
      return styles.length ? `<span style="${styles.join(';')}">${escaped}</span>` : escaped;
    })
    .join('');
}

const ANSI_FG = {
  30: '#4c4f69',
  31: '#ef476f',
  32: '#2ec4b6',
  33: '#f4a261',
  34: '#7aa2f7',
  35: '#c77dff',
  36: '#5eead4',
  37: '#d7d0e5',
  90: '#7f7396',
  91: '#ff8097',
  92: '#6ee7d8',
  93: '#ffc98a',
  94: '#9db8ff',
  95: '#dfa6ff',
  96: '#8df5e8',
  97: '#ffffff',
};

const ANSI_BG = {
  40: '#241c38',
  41: '#7f1d3a',
  42: '#145c56',
  43: '#7a4a1c',
  44: '#1e3a8a',
  45: '#5b247a',
  46: '#155e63',
  47: '#b9b1c9',
  100: '#362952',
  101: '#a52a50',
  102: '#1f7a72',
  103: '#a8662e',
  104: '#2b4fae',
  105: '#74329b',
  106: '#1f7d82',
  107: '#f3effa',
};

/** Convert ANSI SGR sequences into safe HTML. Based on MC server output. */
export function ansiToHtml(input) {
  const text = String(input ?? '').replace(/\r/g, '');
  if (!text) return '';
  if (!text.includes('\x1b[')) return escapeHtml(text);
  const regex = /\x1b\[([0-9;]*)m/g;
  let result = '';
  let lastIndex = 0;
  let state = { fg: null, bg: null, bold: false, dim: false, italic: false, underline: false };
  let match = regex.exec(text);

  const wrap = (chunk) => {
    if (!chunk) return '';
    const escaped = escapeHtml(chunk);
    const styles = [];
    if (state.fg) styles.push(`color:${state.fg}`);
    if (state.bg) styles.push(`background:${state.bg}`);
    if (state.bold) styles.push('font-weight:700');
    if (state.dim) styles.push('opacity:.72');
    if (state.italic) styles.push('font-style:italic');
    if (state.underline) styles.push('text-decoration:underline');
    return styles.length ? `<span style="${styles.join(';')}">${escaped}</span>` : escaped;
  };

  while (match) {
    result += wrap(text.slice(lastIndex, match.index));
    const codes = match[1] === '' ? ['0'] : match[1].split(';');
    for (let index = 0; index < codes.length; index += 1) {
      const code = Number(codes[index]);
      if (code === 0) state = { fg: null, bg: null, bold: false, dim: false, italic: false, underline: false };
      else if (code === 1) state.bold = true;
      else if (code === 2) state.dim = true;
      else if (code === 3) state.italic = true;
      else if (code === 4) state.underline = true;
      else if (code === 22) {
        state.bold = false;
        state.dim = false;
      } else if (code === 23) state.italic = false;
      else if (code === 24) state.underline = false;
      else if (code === 39) state.fg = null;
      else if (code === 49) state.bg = null;
      else if (ANSI_FG[code]) state.fg = ANSI_FG[code];
      else if (ANSI_BG[code]) state.bg = ANSI_BG[code];
      else if (code === 38 && codes[index + 1] === '5') {
        const color = ansi256(Number(codes[index + 2]));
        if (color) state.fg = color;
        index += 2;
      } else if (code === 48 && codes[index + 1] === '5') {
        const color = ansi256(Number(codes[index + 2]));
        if (color) state.bg = color;
        index += 2;
      }
    }
    lastIndex = regex.lastIndex;
    match = regex.exec(text);
  }
  result += wrap(text.slice(lastIndex));
  return result;
}

function ansi256(value) {
  if (!Number.isFinite(value)) return null;
  if (value < 16) {
    const base = [30, 31, 32, 33, 34, 35, 36, 37, 90, 91, 92, 93, 94, 95, 96, 97][value];
    return ANSI_FG[base] || null;
  }
  if (value >= 232) {
    const level = 8 + (value - 232) * 10;
    return `rgb(${level} ${level} ${level})`;
  }
  const index = value - 16;
  const r = Math.floor(index / 36);
  const g = Math.floor((index % 36) / 6);
  const b = index % 6;
  const scale = (n) => (n === 0 ? 0 : 55 + n * 40);
  return `rgb(${scale(r)} ${scale(g)} ${scale(b)})`;
}

export function fileExt(name) {
  const text = String(name ?? '');
  const base = text.split(/[\\/]/).pop() || '';
  if (base.startsWith('.') && !base.slice(1).includes('.')) return base.slice(1).toLowerCase();
  const index = base.lastIndexOf('.');
  return index > 0 ? base.slice(index + 1).toLowerCase() : '';
}

const TEXT_EXTENSIONS = new Set([
  'txt', 'properties', 'json', 'json5', 'yml', 'yaml', 'toml', 'ini', 'cfg', 'conf', 'config', 'md', 'markdown',
  'log', 'log1', 'sh', 'bash', 'bat', 'cmd', 'ps1', 'xml', 'html', 'htm', 'css', 'js', 'mjs', 'ts', 'tsx', 'jsx',
  'mcmeta', 'snbt', 'csv', 'tsv', 'env', 'gitignore', 'editorconfig', 'lua', 'py', 'rb', 'java', 'kt', 'gradle',
  'sql', 'lang', 'accesswidener', 'mixins', 'jsonc', 'lock', 'service', 'desktop', 'url', 'gitattributes',
]);

export function isTextFile(name) {
  const ext = fileExt(name);
  const base = String(name ?? '').split(/[\\/]/).pop() || '';
  if (!ext) return ['README', 'LICENSE', 'CHANGELOG', 'Makefile', 'Dockerfile', 'Procfile'].includes(base);
  return TEXT_EXTENSIONS.has(ext);
}

export function basename(path) {
  const text = String(path ?? '').replace(/[/\\]+$/, '');
  const parts = text.split(/[/\\]/);
  return parts[parts.length - 1] || text;
}

export function splitPath(path) {
  const raw = String(path ?? '');
  const normalized = raw.replace(/\\/g, '/').replace(/\/+/g, '/');
  return normalized.split('/').filter((part) => part !== '' && part !== '.');
}

export function parentPath(path) {
  const raw = String(path ?? '');
  const separator = raw.includes('\\') && !raw.includes('/') ? '\\' : '/';
  const trimmed = raw.replace(/[/\\]+$/, '');
  const index = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));
  return index > 0 ? trimmed.slice(0, index) : '';
}

export function joinPath(base, name) {
  const parent = String(base ?? '');
  const child = String(name ?? '');
  if (!parent) return child;
  if (/^[a-zA-Z]:[\\/]/.test(child) || child.startsWith('/')) return child;
  const separator = parent.includes('\\') && !parent.includes('/') ? '\\' : '/';
  return parent.endsWith('/') || parent.endsWith('\\') ? `${parent}${child}` : `${parent}${separator}${child}`;
}

export function truncate(text, max = 80) {
  const value = String(text ?? '');
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export function pluralize(count, singular, plural = `${singular}s`) {
  return `${formatNumber(count)} ${Number(count) === 1 ? singular : plural}`;
}

export function statusMeta(status) {
  const map = {
    online: { label: 'Online', tone: 'success', pulse: true },
    offline: { label: 'Offline', tone: 'neutral', pulse: false },
    starting: { label: 'Starting', tone: 'warning', pulse: true },
    stopping: { label: 'Stopping', tone: 'warning', pulse: true },
    installing: { label: 'Installing', tone: 'accent', pulse: true },
    updating: { label: 'Updating', tone: 'accent', pulse: true },
    error: { label: 'Crashed', tone: 'danger', pulse: false },
    unknown: { label: 'Unknown', tone: 'neutral', pulse: false },
  };
  return map[status] || { label: humanizeKey(status || 'unknown'), tone: 'neutral', pulse: false };
}

export function isOnline(status) {
  return status === 'online' || status === 'stopping';
}

export function isTransitional(status) {
  return ['starting', 'stopping', 'installing', 'updating'].includes(status);
}

export function parseJsonish(value, fallback = null) {
  if (typeof value !== 'string') return value ?? fallback;
  const text = value.trim();
  if (!text) return fallback;
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

export function iconUrl(value) {
  if (!value) return null;
  const text = String(value);
  if (/^data:image\/(png|jpe?g|gif|webp|svg\+xml);/i.test(text)) return text;
  return null;
}

export function percent(part, total) {
  const value = toNumber(part);
  const max = toNumber(total);
  if (value === null || max === null || max <= 0) return null;
  return clamp((value / max) * 100, 0, 100);
}
