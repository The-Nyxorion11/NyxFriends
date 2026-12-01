/* Normalizers: Tauri payloads can be arrays, wrapped objects, snake_case or camelCase.
   Every API response goes through one of these, so the UI never crashes on a shape
   change and the backend only has to return the data it already has. */

import {
  toNumber,
  toBool,
  parseJsonish,
  joinPath,
  parentPath,
  basename,
  fileExt,
  iconUrl,
  isTextFile,
  statusMeta,
} from './utils.js';

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function first(source, keys, fallback = undefined) {
  if (!isObject(source)) return fallback;
  for (const key of keys) {
    const value = source[key];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return fallback;
}

function firstFrom(sources, keys, fallback = undefined) {
  for (const source of sources) {
    const value = first(source, keys, undefined);
    if (value !== undefined) return value;
  }
  return fallback;
}

function unwrap(raw, keys, depth = 0) {
  const value = parseJsonish(raw, raw);
  if (depth > 4 || !isObject(value)) return value;
  for (const key of keys) {
    if (value[key] !== undefined && value[key] !== null) return unwrap(value[key], keys, depth + 1);
  }
  return value;
}

function unwrapList(raw, keys, depth = 0) {
  const value = parseJsonish(raw, raw);
  if (Array.isArray(value)) return value;
  if (depth > 4 || !isObject(value)) return [];
  for (const key of keys) {
    if (value[key] !== undefined && value[key] !== null) {
      const found = unwrapList(value[key], keys, depth + 1);
      if (found.length) return found;
    }
  }
  return [];
}

function bytesToMb(value) {
  const number = toNumber(value);
  return number === null ? null : number / (1024 * 1024);
}

function bytesToGb(value) {
  const number = toNumber(value);
  return number === null ? null : number / (1024 * 1024 * 1024);
}

/** Resolve a value that may arrive as MB, bytes or GB into MB. */
function firstMb(primary, bytes, gb) {
  const mb = toNumber(primary);
  if (mb !== null) return mb;
  const fromBytes = bytesToMb(bytes);
  if (fromBytes !== null) return fromBytes;
  const fromGb = toNumber(gb);
  return fromGb === null ? null : fromGb * 1024;
}

/** Resolve a file/world size that may arrive as bytes, MB or GB into bytes. */
function firstBytes(primary, mb, gb) {
  const bytes = toNumber(primary);
  if (bytes !== null) return bytes;
  const fromMb = toNumber(mb);
  if (fromMb !== null) return fromMb * 1024 * 1024;
  const fromGb = toNumber(gb);
  return fromGb === null ? null : fromGb * 1024 * 1024 * 1024;
}

export function normalizeDurationSeconds(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? Math.max(0, value) : null;
  const text = String(value).trim().toLowerCase();
  if (/^\d+(\.\d+)?$/.test(text)) return Number(text);
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(text)) {
    const parts = text.split(':').map(Number);
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  let seconds = 0;
  let matched = false;
  const regex = /(\d+(?:\.\d+)?)\s*(d|day|days|h|hr|hrs|hour|hours|m|min|mins|minute|minutes|s|sec|secs|second|seconds)/g;
  let match = regex.exec(text);
  while (match) {
    matched = true;
    const amount = Number(match[1]);
    const unit = match[2];
    if (unit.startsWith('d')) seconds += amount * 86400;
    else if (unit.startsWith('h')) seconds += amount * 3600;
    else if (unit.startsWith('m')) seconds += amount * 60;
    else seconds += amount;
    match = regex.exec(text);
  }
  return matched ? seconds : null;
}

export function normalizeStatus(value, raw = {}) {
  if (isObject(raw)) {
    if (raw.online === true || raw.running === true || raw.isRunning === true || raw.is_running === true) return 'online';
    if (raw.installing === true) return 'installing';
    if (raw.starting === true) return 'starting';
    if (raw.stopping === true) return 'stopping';
  }
  if (value === true) return 'online';
  if (value === false) return 'offline';
  const text = String(value ?? '').trim().toLowerCase();
  if (!text) return 'unknown';
  if (/install|download|provision|setup/.test(text)) return 'installing';
  if (/updat/.test(text)) return 'updating';
  if (/crash|error|fail|fatal|dead|unhealthy/.test(text)) return 'error';
  if (/stopping|shutting|saving|closing|terminating/.test(text)) return 'stopping';
  if (/starting|booting|loading|preparing|launching|warming/.test(text)) return 'starting';
  if (/offline|stopped|exited|inactive|closed|down|idle|sleep|not running/.test(text)) return 'offline';
  if (/online|running|started|ready|healthy|active|up/.test(text)) return 'online';
  return statusMeta(text).tone === 'neutral' ? 'unknown' : text;
}

function normalizeAddress(raw, port) {
  let address = first(raw, [
    'address',
    'joinAddress',
    'join_address',
    'connectionAddress',
    'connection_address',
    'hostname',
    'domain',
    'ip',
    'host',
    'bindAddress',
    'bind_address',
  ]);
  if (address !== undefined && address !== null && address !== '') {
    address = String(address);
    const hasPort = (address.match(/:/g) || []).length === 1 || /^\[.+\]:\d+$/.test(address);
    if (port !== null && !hasPort && !/^[a-z]+:\/\//i.test(address)) address = `${address}:${port}`;
    return address;
  }
  if (port !== null) return `localhost:${port}`;
  return null;
}

function normalizeUptime(raw) {
  const millis = first(raw, ['uptimeMs', 'uptime_ms', 'uptimeMillis', 'uptime_millis']);
  if (millis !== undefined) {
    const value = toNumber(millis);
    if (value !== null) return value / 1000;
  }
  const seconds = firstFrom(
    [raw, isObject(raw.stats) ? raw.stats : {}, isObject(raw.metrics) ? raw.metrics : {}],
    ['uptimeSecs', 'uptime_secs', 'uptimeSeconds', 'uptime_seconds', 'uptime'],
  );
  if (seconds !== undefined) {
    if (typeof seconds === 'number') return Math.max(0, seconds);
    return normalizeDurationSeconds(seconds);
  }
  const startedAt = first(raw, ['startedAt', 'started_at', 'startTime', 'start_time']);
  if (startedAt) {
    const date = typeof startedAt === 'number' ? new Date(startedAt < 1e11 ? startedAt * 1000 : startedAt) : new Date(startedAt);
    if (!Number.isNaN(date.getTime())) return Math.max(0, (Date.now() - date.getTime()) / 1000);
  }
  return null;
}

export function normalizeServer(rawInput) {
  const raw = isObject(parseJsonish(rawInput, rawInput)) ? parseJsonish(rawInput, rawInput) : {};
  const resources = [
    isObject(raw.resources) ? raw.resources : {},
    isObject(raw.metrics) ? raw.metrics : {},
    isObject(raw.stats) ? raw.stats : {},
    isObject(raw.usage) ? raw.usage : {},
  ];
  const memory = [isObject(raw.memory) ? raw.memory : {}, ...resources, raw];
  const players = isObject(raw.players) ? raw.players : {};
  const playerList = Array.isArray(raw.players) ? raw.players : Array.isArray(players.list) ? players.list : [];

  const idValue = first(raw, ['id', 'serverId', 'server_id', 'uuid', 'key', 'slug', 'name'], '');
  const name = String(first(raw, ['name', 'serverName', 'server_name', 'displayName', 'display_name', 'slug'], 'Unnamed server'));
  let port = toNumber(first(raw, ['port', 'serverPort', 'server_port', 'gamePort', 'game_port']));
  if (port === null) {
    const address = String(first(raw, ['address', 'joinAddress', 'join_address'], ''));
    const match = address.match(/:(\d{2,5})$/);
    if (match) port = Number(match[1]);
  }

  const memoryUsedMb = firstMb(
    firstFrom(memory, ['usedMb', 'used_mb', 'used', 'usedMemoryMb', 'used_memory_mb', 'memoryUsedMb', 'memory_used_mb', 'usageMb', 'usage_mb']),
    firstFrom(memory, ['usedBytes', 'used_bytes', 'usedMemoryBytes', 'used_memory_bytes']),
    firstFrom(memory, ['usedGb', 'used_gb']),
  );
  const memoryMaxMb = firstMb(
    firstFrom(memory, ['maxMb', 'max_mb', 'totalMb', 'total_mb', 'limitMb', 'limit_mb', 'memoryMaxMb', 'memory_max_mb', 'memoryLimitMb', 'memory_limit_mb', 'max', 'total']),
    firstFrom(memory, ['maxBytes', 'max_bytes', 'totalBytes', 'total_bytes']),
    firstFrom(memory, ['maxGb', 'max_gb', 'totalGb']),
  );

  const status = normalizeStatus(first(raw, ['status', 'state', 'runState', 'run_state', 'serverStatus', 'server_status', 'phase']), raw);
  const loader = String(first(raw, ['loader', 'serverType', 'server_type', 'software', 'flavor', 'type'], 'Unknown'));
  const version = String(first(raw, ['version', 'mcVersion', 'mc_version', 'minecraftVersion', 'minecraft_version', 'gameVersion'], '—'));
  const playersOnline =
    toNumber(first(raw, ['playersOnline', 'players_online', 'onlinePlayers', 'online_players', 'playerCount', 'player_count', 'online'])) ??
    toNumber(first(players, ['online', 'count', 'onlineCount', 'online_count'])) ??
    (playerList.length || null);
  const playersMax =
    toNumber(first(raw, ['playersMax', 'players_max', 'maxPlayers', 'max_players', 'slots'])) ??
    toNumber(first(players, ['max', 'maxPlayers', 'max_players', 'slots']));

  const cpuPercent =
    toNumber(firstFrom([raw, ...resources], ['cpuPercent', 'cpu_percent', 'cpuUsage', 'cpu_usage', 'cpu'])) ??
    (isObject(raw.cpu) ? toNumber(first(raw.cpu, ['percent', 'usage', 'load'])) : null);

  const world = first(raw, ['world', 'levelName', 'level_name', 'activeWorld', 'active_world']);
  const motd = first(raw, ['motd', 'description', 'serverDescription', 'server_description', 'message']);
  const address = normalizeAddress(raw, port);
  const startedAt = first(raw, ['startedAt', 'started_at', 'startTime', 'start_time']);

  return {
    id: String(idValue ?? name ?? ''),
    name,
    status,
    statusDetail: first(raw, ['statusMessage', 'status_message', 'message', 'statusText', 'status_text'], ''),
    loader,
    version,
    loaderVersion: first(raw, ['loaderVersion', 'loader_version']),
    playersOnline,
    playersMax,
    playerList,
    cpuPercent,
    memoryUsedMb,
    memoryMaxMb,
    memoryPercent: memoryUsedMb !== null && memoryMaxMb ? Math.min(100, (memoryUsedMb / memoryMaxMb) * 100) : null,
    diskUsedMb: firstMb(
      first(raw, ['diskUsedMb', 'disk_used_mb']),
      first(raw, ['diskUsedBytes', 'disk_used_bytes']),
      first(raw, ['diskUsedGb', 'disk_used_gb']),
    ),
    diskMaxMb: firstMb(
      first(raw, ['diskMaxMb', 'disk_max_mb']),
      first(raw, ['diskMaxBytes', 'disk_max_bytes']),
      first(raw, ['diskMaxGb', 'disk_max_gb']),
    ),
    uptimeSecs: normalizeUptime(raw),
    startedAt,
    tps: toNumber(firstFrom([raw, ...resources], ['tps', 'TPS'])),
    mspt: toNumber(firstFrom([raw, ...resources], ['mspt', 'MSPT', 'tickTime'])),
    port,
    address,
    addressKnown: Boolean(address),
    motd: motd === undefined ? null : String(motd),
    icon: iconUrl(first(raw, ['icon', 'iconUrl', 'icon_url', 'favicon', 'image'])),
    world: world === undefined ? null : String(world),
    path: first(raw, ['path', 'directory', 'dir', 'serverDir', 'server_dir', 'folder']),
    javaVersion: first(raw, ['javaVersion', 'java_version', 'java']),
    javaPath: first(raw, ['javaPath', 'java_path']),
    autoStart: toBool(first(raw, ['autoStart', 'auto_start', 'startOnLaunch', 'start_on_launch']), false),
    favorite: toBool(first(raw, ['favorite', 'pinned', 'starred']), false),
    createdAt: first(raw, ['createdAt', 'created_at', 'created']),
    updatedAt: first(raw, ['updatedAt', 'updated_at', 'updated']),
    lastStartedAt: first(raw, ['lastStartedAt', 'last_started_at']),
    lastBackupAt: first(raw, ['lastBackupAt', 'last_backup_at']),
    installProgress: toNumber(first(raw, ['installProgress', 'install_progress'])),
    versionLatest: first(raw, ['versionLatest', 'version_latest', 'latestVersion', 'latest_version']),
    tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
    raw,
  };
}

export function normalizeServerList(raw) {
  const list = unwrapList(raw, ['servers', 'data', 'items', 'list', 'result', 'results']);
  return list.filter((item) => isObject(item) || typeof item === 'string').map((item) => normalizeServer(item));
}

export function normalizeServerResponse(raw) {
  const payload = parseJsonish(raw, raw);
  if (isObject(payload)) {
    for (const key of ['server', 'data', 'result', 'item']) {
      if (isObject(payload[key]) && !payload.id && !payload.name && !payload.status) {
        return normalizeServer(payload[key]);
      }
    }
  }
  return normalizeServer(payload);
}

export function normalizeServerId(raw) {
  if (typeof raw === 'string' || typeof raw === 'number') return String(raw);
  if (!isObject(raw)) return null;
  const value = first(raw, ['id', 'serverId', 'server_id', 'uuid', 'name']);
  return value === undefined ? null : String(value);
}

export function normalizeStatusEvent(raw) {
  const payload = isObject(raw) ? raw : {};
  const id = normalizeServerId(payload);
  return {
    id,
    status: normalizeStatus(first(payload, ['status', 'state', 'runState', 'run_state']), payload),
    detail: first(payload, ['message', 'statusMessage', 'status_message'], ''),
  };
}

export function normalizeStats(raw, fallbackId = null) {
  const payload = isObject(parseJsonish(raw, raw)) ? parseJsonish(raw, raw) : {};
  const source = isObject(payload.stats) ? payload.stats : isObject(payload.data) ? payload.data : isObject(payload.metrics) ? payload.metrics : payload;
  const resources = [
    isObject(source.resources) ? source.resources : {},
    isObject(source.metrics) ? source.metrics : {},
  ];
  const memory = [isObject(source.memory) ? source.memory : {}, ...resources, source];
  const players = isObject(source.players) ? source.players : {};
  const usedMb =
    toNumber(firstFrom(memory, ['usedMb', 'used_mb', 'used', 'usedMemoryMb', 'used_memory_mb', 'memoryUsedMb', 'memory_used_mb'])) ??
    bytesToMb(firstFrom(memory, ['usedBytes', 'used_bytes', 'usedMemoryBytes', 'used_memory_bytes'])) ??
    null;
  const maxMb =
    toNumber(firstFrom(memory, ['maxMb', 'max_mb', 'totalMb', 'total_mb', 'limitMb', 'limit_mb', 'memoryMaxMb', 'memory_max_mb', 'memoryLimitMb', 'memory_limit_mb', 'max', 'total'])) ??
    bytesToMb(firstFrom(memory, ['maxBytes', 'max_bytes', 'totalBytes', 'total_bytes'])) ??
    null;
  const cpu =
    toNumber(firstFrom([source, ...resources], ['cpuPercent', 'cpu_percent', 'cpuUsage', 'cpu_usage', 'cpu'])) ??
    (isObject(source.cpu) ? toNumber(first(source.cpu, ['percent', 'usage', 'load'])) : null);
  const memoryPercent = toNumber(first(source, ['memoryPercent', 'memory_percent'])) ?? (usedMb !== null && maxMb ? (usedMb / maxMb) * 100 : null);

  return {
    id: normalizeServerId(payload) || fallbackId,
    cpuPercent: cpu,
    memoryUsedMb: usedMb,
    memoryMaxMb: maxMb,
    memoryPercent: memoryPercent === null ? null : Math.min(100, memoryPercent),
    playersOnline:
      toNumber(first(source, ['playersOnline', 'players_online', 'onlinePlayers', 'online_players', 'playerCount'])) ??
      toNumber(first(players, ['online', 'count'])),
    playersMax: toNumber(first(source, ['playersMax', 'players_max', 'maxPlayers'])) ?? toNumber(first(players, ['max'])),
    uptimeSecs: normalizeUptime(source),
    tps: toNumber(firstFrom([source, ...resources], ['tps', 'TPS'])),
    mspt: toNumber(firstFrom([source, ...resources], ['mspt', 'MSPT', 'tickTime'])),
    diskUsedMb:
      toNumber(first(source, ['diskUsedMb', 'disk_used_mb'])) ??
      bytesToMb(first(source, ['diskUsedBytes', 'disk_used_bytes'])) ??
      null,
    diskMaxMb:
      toNumber(first(source, ['diskMaxMb', 'disk_max_mb'])) ??
      bytesToMb(first(source, ['diskMaxBytes', 'disk_max_bytes'])) ??
      null,
    networkInKbps: toNumber(first(source, ['networkInKbps', 'network_in_kbps', 'rxKbps'])),
    networkOutKbps: toNumber(first(source, ['networkOutKbps', 'network_out_kbps', 'txKbps'])),
    timestamp: first(payload, ['timestamp', 'at', 'time', 'collectedAt'], null) ?? Date.now(),
    raw: payload,
  };
}

export function normalizeLogLevel(value, message = '') {
  const text = String(value ?? '').toLowerCase();
  if (/fatal|severe|error/.test(text)) return 'error';
  if (/warn/.test(text)) return 'warn';
  if (/debug|trace|verbose/.test(text)) return 'debug';
  if (/command|cmd/.test(text)) return 'command';
  if (/^>\s*/.test(String(message ?? ''))) return 'command';
  if (/info|notice|log/.test(text)) return 'info';
  const match = String(message).match(/\b(FATAL|SEVERE|ERROR|WARN(?:ING)?|INFO|DEBUG|TRACE)\b/i);
  if (match) {
    const found = match[1].toLowerCase();
    if (found === 'fatal' || found === 'severe' || found === 'error') return 'error';
    if (found.startsWith('warn')) return 'warn';
    if (found === 'debug' || found === 'trace') return 'debug';
    return 'info';
  }
  return 'info';
}

function extractLogTimestamp(message) {
  const text = String(message ?? '');
  const full = text.match(/^\[?(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})\]?/);
  if (full) return `${full[1]}T${full[2]}`;
  const time = text.match(/^\[?(\d{2}:\d{2}:\d{2})\]?/);
  if (time) {
    const date = new Date();
    const [hours, minutes, seconds] = time[1].split(':').map(Number);
    date.setHours(hours, minutes, seconds, 0);
    return date.getTime();
  }
  return null;
}

export function normalizeLogLine(value, index = 0) {
  const raw = parseJsonish(value, value);
  if (typeof raw === 'string') {
    const message = raw.replace(/\r/g, '');
    const timestamp = extractLogTimestamp(message);
    const level = normalizeLogLevel('', message);
    return {
      id: `${timestamp ?? ''}:${index}:${message}`,
      message,
      timestamp,
      level,
    };
  }
  const entry = isObject(raw) ? raw : {};
  const message = String(
    first(entry, ['line', 'message', 'text', 'content', 'msg', 'log', 'output'], ''),
  ).replace(/\r/g, '');
  const timestamp =
    first(entry, ['timestamp', 'time', 'at', 'date', 'createdAt', 'created_at']) ??
    extractLogTimestamp(message);
  return {
    id: String(first(entry, ['id', 'seq', 'lineNumber', 'line_number', 'index'], `${timestamp ?? ''}:${index}:${message}`)),
    message,
    timestamp,
    level: normalizeLogLevel(first(entry, ['level', 'severity', 'type', 'logLevel', 'log_level'], ''), message),
    thread: first(entry, ['thread', 'source']),
    raw: entry,
  };
}

export function normalizeLogs(raw) {
  const payload = parseJsonish(raw, raw);
  let source = payload;
  if (isObject(payload)) {
    source = first(payload, ['logs', 'lines', 'entries', 'data', 'output', 'content'], payload);
  }
  if (typeof source === 'string') {
    const lines = source.replace(/\r/g, '').split('\n');
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    return lines.map((line, index) => normalizeLogLine(line, index));
  }
  if (Array.isArray(source)) return source.map((line, index) => normalizeLogLine(line, index)).filter((line) => line.message !== '');
  return [];
}

function personName(entry) {
  if (typeof entry === 'string') return entry;
  return String(first(entry, ['name', 'username', 'player', 'playerName', 'player_name', 'user'], ''));
}

function normalizePerson(entry, flags = {}) {
  if (typeof entry === 'string') {
    return {
      id: entry,
      name: entry,
      uuid: null,
      online: Boolean(flags.online),
      op: Boolean(flags.op),
      whitelisted: Boolean(flags.whitelist),
      banned: Boolean(flags.banned),
      raw: entry,
    };
  }
  const raw = isObject(entry) ? entry : {};
  const name = String(first(raw, ['name', 'username', 'player', 'playerName', 'player_name'], ''));
  const uuid = first(raw, ['uuid', 'id', 'playerId', 'player_id']);
  return {
    id: String(uuid ?? name),
    name: name || String(uuid ?? 'Unknown player'),
    uuid: uuid ? String(uuid) : null,
    online: toBool(first(raw, ['online', 'isOnline', 'is_online']), Boolean(flags.online)),
    op: toBool(first(raw, ['op', 'operator', 'isOp', 'is_op', 'admin']), Boolean(flags.op)),
    whitelisted: toBool(first(raw, ['whitelisted', 'whitelist', 'isWhitelisted', 'is_whitelisted']), Boolean(flags.whitelist)),
    banned: toBool(first(raw, ['banned', 'isBanned', 'is_banned']), Boolean(flags.banned)),
    lastSeen: first(raw, ['lastSeen', 'last_seen', 'lastOnline', 'last_online']),
    playtimeSecs: normalizeDurationSeconds(first(raw, ['playtimeSecs', 'playtime_secs', 'playtime', 'onlineTime'])),
    ping: toNumber(first(raw, ['ping', 'latency'])),
    ip: first(raw, ['ip', 'address']),
    gamemode: first(raw, ['gamemode', 'gameMode', 'game_mode']),
    dimension: first(raw, ['dimension', 'world']),
    health: toNumber(first(raw, ['health'])),
    level: toNumber(first(raw, ['level', 'xpLevel'])),
    raw,
  };
}

function mergePeople(target, people) {
  const map = new Map(target.map((person) => [person.name.toLowerCase(), person]));
  for (const person of people) {
    const key = person.name.toLowerCase();
    const existing = map.get(key);
    if (!existing) {
      map.set(key, person);
      continue;
    }
    existing.online ||= person.online;
    existing.op ||= person.op;
    existing.whitelisted ||= person.whitelisted;
    existing.banned ||= person.banned;
    existing.lastSeen ??= person.lastSeen;
    existing.playtimeSecs ??= person.playtimeSecs;
    existing.ping ??= person.ping;
    existing.ip ??= person.ip;
    existing.gamemode ??= person.gamemode;
    existing.dimension ??= person.dimension;
  }
  return [...map.values()];
}

export function normalizePlayers(raw) {
  const payload = parseJsonish(raw, raw);
  const source = isObject(payload) && isObject(payload.players) ? { ...payload, ...payload.players } : payload;
  const flags = {
    online: { online: true },
    whitelist: { whitelist: true },
    operators: { op: true },
    banned: { banned: true },
  };
  const keys = {
    online: ['online', 'onlinePlayers', 'online_players', 'playing', 'current'],
    whitelist: ['whitelist', 'whitelisted', 'whitelistPlayers', 'whitelistedPlayers', 'whitelisted_players'],
    operators: ['operators', 'ops', 'operator', 'admins'],
    banned: ['banned', 'bans', 'bannedPlayers', 'banned_players', 'banList', 'ban_list'],
  };
  let flat = [];
  if (Array.isArray(source)) flat = source;
  else if (isObject(source)) flat = first(source, ['players', 'data', 'items', 'list', 'all'], []);

  const categories = { online: [], whitelist: [], operators: [], banned: [] };
  if (isObject(source)) {
    for (const category of Object.keys(keys)) {
      const list = first(source, keys[category]);
      if (Array.isArray(list)) {
        categories[category] = list
          .map((entry) => normalizePerson(entry, flags[category]))
          .filter((person) => person.name && person.name !== 'Unknown player');
      }
    }
  }
  const flatPeople = Array.isArray(flat)
    ? flat.map((entry) => normalizePerson(entry, { online: Boolean(isObject(source) && typeof source.online === 'number' && source.online > 0) }))
    : [];
  for (const person of flatPeople) {
    if (person.online && !categories.online.some((item) => item.name.toLowerCase() === person.name.toLowerCase())) categories.online.push(person);
    if (person.whitelisted) categories.whitelist.push(person);
    if (person.op) categories.operators.push(person);
    if (person.banned) categories.banned.push(person);
  }
  const all = mergePeople([], [
    ...categories.online,
    ...categories.whitelist,
    ...categories.operators,
    ...categories.banned,
    ...flatPeople,
  ]);
  return {
    online: mergePeople([], categories.online),
    whitelist: mergePeople([], categories.whitelist),
    operators: mergePeople([], categories.operators),
    banned: mergePeople([], categories.banned),
    all,
  };
}

export function normalizeFiles(raw) {
  const payload = parseJsonish(raw, raw);
  const basePath = String(first(isObject(payload) ? payload : {}, ['path', 'directory', 'dir', 'currentPath', 'current_path'], '') ?? '');
  let entries = payload;
  if (isObject(payload)) {
    entries = first(payload, ['entries', 'files', 'children', 'items', 'content', 'data', 'list'], []);
  }
  if (isObject(entries)) {
    const nested = first(entries, ['entries', 'files', 'children', 'items', 'data', 'list']);
    if (Array.isArray(nested)) entries = nested;
    else {
      entries = Object.entries(entries).map(([name, value]) => ({ name, ...(isObject(value) ? value : {}) }));
    }
  }
  if (!Array.isArray(entries)) entries = [];
  const normalized = entries
    .map((entry) => {
      if (typeof entry === 'string') {
        const isDir = /[/\\]$/.test(entry);
        const name = entry.replace(/[/\\]+$/, '').split(/[/\\]/).pop() || entry;
        return {
          name,
          path: basePath ? joinPath(basePath, name) : entry.replace(/[/\\]+$/, ''),
          isDir,
          sizeBytes: null,
          modifiedAt: null,
          hidden: name.startsWith('.'),
          raw: entry,
        };
      }
      const file = isObject(entry) ? entry : {};
      const name = String(first(file, ['name', 'fileName', 'file_name', 'basename'], basename(first(file, ['path'], ''))) || '');
      const type = String(first(file, ['type', 'kind', 'fileType', 'file_type'], '')).toLowerCase();
      const isDir = toBool(
        first(file, ['isDir', 'is_dir', 'directory', 'isDirectory', 'is_directory', 'folder']),
        ['directory', 'dir', 'folder', 'd'].includes(type) || Boolean(file.children),
      );
      const sizeValue = first(file, ['sizeBytes', 'size_bytes', 'size', 'bytes', 'length']);
      const sizeBytes =
        file.sizeBytes !== undefined || file.size_bytes !== undefined
          ? toNumber(sizeValue)
          : typeof sizeValue === 'string'
            ? null
            : toNumber(sizeValue);
      return {
        name,
        path: String(first(file, ['path', 'fullPath', 'full_path', 'absolutePath', 'absolute_path'], basePath ? joinPath(basePath, name) : name)),
        isDir,
        sizeBytes,
        sizeLabelRaw: typeof sizeValue === 'string' ? sizeValue : null,
        modifiedAt: first(file, ['modifiedAt', 'modified_at', 'modified', 'lastModified', 'last_modified', 'mtime']),
        createdAt: first(file, ['createdAt', 'created_at', 'created']),
        hidden: toBool(first(file, ['hidden', 'isHidden', 'is_hidden']), name.startsWith('.')),
        extension: fileExt(name),
        isText: isTextFile(name),
        permissions: first(file, ['permissions', 'mode']),
        raw: file,
      };
    })
    .filter((entry) => entry.name);

  normalized.sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
  });
  return { path: basePath, parent: parentPath(basePath), entries: normalized };
}

export function normalizeFileContent(raw) {
  const payload = parseJsonish(raw, raw);
  if (typeof payload === 'string') return { content: payload, sizeBytes: null, truncated: false, binary: payload.includes('\u0000') };
  const source = isObject(payload) ? payload : {};
  const value = first(source, ['content', 'text', 'data', 'body', 'value'], '');
  const content = typeof value === 'string' ? value : value === undefined || value === null ? '' : JSON.stringify(value, null, 2);
  return {
    content,
    sizeBytes: toNumber(first(source, ['sizeBytes', 'size_bytes', 'size'])),
    truncated: toBool(first(source, ['truncated', 'isTruncated', 'is_truncated']), false),
    binary: toBool(first(source, ['binary', 'isBinary', 'is_binary']), content.includes('\u0000')),
    encoding: first(source, ['encoding', 'charset']),
  };
}

export function normalizeProperties(raw) {
  const payload = parseJsonish(raw, raw);
  let source = payload;
  if (isObject(payload)) source = first(payload, ['properties', 'props', 'data', 'values', 'settings'], payload);
  if (Array.isArray(source)) {
    return source
      .map((entry) => {
        if (typeof entry === 'string') {
          const index = entry.indexOf('=');
          return index > 0
            ? { key: entry.slice(0, index).trim(), value: entry.slice(index + 1).trim(), raw: entry }
            : { key: entry.trim(), value: '', raw: entry };
        }
        const item = isObject(entry) ? entry : {};
        return {
          key: String(first(item, ['key', 'name', 'property'], '')),
          value: String(first(item, ['value', 'val', 'content', 'default'], '')),
          description: first(item, ['description', 'comment', 'help']),
          raw: item,
        };
      })
      .filter((entry) => entry.key);
  }
  if (isObject(source)) {
    return Object.entries(source)
      .filter(([, value]) => value === null || ['string', 'number', 'boolean'].includes(typeof value))
      .map(([key, value]) => ({ key, value: String(value ?? ''), raw: value }));
  }
  return [];
}

export function propertiesToObject(list) {
  return Object.fromEntries((Array.isArray(list) ? list : []).map((entry) => [entry.key, entry.value]));
}

export function normalizeServerSettings(raw) {
  const payload = parseJsonish(raw, raw);
  const source = isObject(payload)
    ? first(payload, ['settings', 'general', 'server', 'data'], payload)
    : {};
  const memory = isObject(source.memory) ? source.memory : {};
  const memoryMb =
    toNumber(first(source, ['memoryMb', 'memory_mb', 'maxMemoryMb', 'max_memory_mb', 'ramMb'])) ??
    toNumber(first(memory, ['maxMb', 'max_mb', 'max', 'totalMb'])) ??
    bytesToMb(first(source, ['memoryBytes', 'memory_bytes', 'maxMemoryBytes'])) ??
    null;
  const minMemoryMb =
    toNumber(first(source, ['minMemoryMb', 'min_memory_mb'])) ??
    toNumber(first(memory, ['minMb', 'min_mb', 'min'])) ??
    null;
  const jvmValue = first(source, ['jvmArgs', 'jvm_args', 'javaArgs', 'java_args', 'additionalArgs'], '');
  const jvmArgs = Array.isArray(jvmValue) ? jvmValue.join(' ') : String(jvmValue ?? '');

  return {
    name: String(first(source, ['name', 'serverName', 'server_name'], '')),
    loader: first(source, ['loader', 'serverType', 'server_type', 'software', 'type']),
    version: first(source, ['version', 'mcVersion', 'minecraftVersion', 'minecraft_version']),
    port: toNumber(first(source, ['port', 'serverPort', 'server_port'])),
    memoryMb,
    minMemoryMb,
    jvmArgs,
    javaPath: first(source, ['javaPath', 'java_path', 'java']),
    javaVersion: first(source, ['javaVersion', 'java_version']),
    autoStart: toBool(first(source, ['autoStart', 'auto_start', 'startOnLaunch']), false),
    restartOnCrash: toBool(first(source, ['restartOnCrash', 'restart_on_crash', 'autoRestart']), true),
    gracefulStop: toBool(first(source, ['gracefulStop', 'graceful_stop']), true),
    stopTimeoutSecs: toNumber(first(source, ['stopTimeoutSecs', 'stop_timeout_secs', 'stopTimeout'])),
    serverDir: first(source, ['serverDir', 'server_dir', 'directory', 'dir', 'path']),
    backupDir: first(source, ['backupDir', 'backup_dir', 'backupsPath', 'backups_path']),
    maxPlayers: toNumber(first(source, ['maxPlayers', 'max_players', 'slots'])),
    onlineMode: toBool(first(source, ['onlineMode', 'online_mode', 'online-mode']), true),
    whitelistEnabled: toBool(first(source, ['whitelistEnabled', 'whitelist_enabled', 'enforceWhitelist', 'enforce_whitelist', 'whiteList', 'white-list']), false),
    motd: first(source, ['motd', 'description']),
    difficulty: first(source, ['difficulty']),
    gamemode: first(source, ['gamemode', 'gameMode', 'game_mode']),
    levelName: first(source, ['levelName', 'level_name', 'world']),
    seed: first(source, ['seed', 'levelSeed', 'level_seed']),
    viewDistance: toNumber(first(source, ['viewDistance', 'view_distance'])),
    simulationDistance: toNumber(first(source, ['simulationDistance', 'simulation_distance'])),
    spawnProtection: toNumber(first(source, ['spawnProtection', 'spawn_protection'])),
    enableCommandBlock: toBool(first(source, ['enableCommandBlock', 'enable_command_block', 'enable-command-block']), false),
    opPermissionLevel: toNumber(first(source, ['opPermissionLevel', 'op_permission_level'])),
    playerIdleTimeout: toNumber(first(source, ['playerIdleTimeout', 'player_idle_timeout'])),
    eulaAccepted: toBool(first(source, ['eulaAccepted', 'eula_accepted']), false),
    createdAt: first(source, ['createdAt', 'created_at']),
    updatedAt: first(source, ['updatedAt', 'updated_at']),
    raw: source,
  };
}

export function normalizeGamerules(raw) {
  const payload = parseJsonish(raw, raw);
  if (!payload) return [];
  let source = payload;
  if (isObject(payload)) {
    source = first(payload, ['gamerules', 'gameRules', 'game_rules', 'rules'], payload);
  }
  if (Array.isArray(source)) {
    return source
      .map((entry) => {
        if (typeof entry === 'string') return { key: entry, value: '', type: 'string' };
        const item = isObject(entry) ? entry : {};
        const key = String(first(item, ['key', 'name', 'rule'], ''));
        const value = first(item, ['value', 'val', 'current'], '');
        return { key, value, type: gameruleType(value) };
      })
      .filter((rule) => rule.key);
  }
  if (isObject(source)) {
    return Object.entries(source).map(([key, value]) => ({ key, value, type: gameruleType(value) }));
  }
  return [];
}

function gameruleType(value) {
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'number') return 'number';
  const text = String(value ?? '').trim().toLowerCase();
  if (['true', 'false'].includes(text)) return 'boolean';
  if (/^-?\d+(\.\d+)?$/.test(text)) return 'number';
  return 'string';
}

function normalizeWorldEntry(entry, activeWorld) {
  if (typeof entry === 'string') {
    return {
      id: entry,
      name: entry,
      isActive: activeWorld ? entry === activeWorld : false,
      sizeBytes: null,
      lastPlayed: null,
      seed: null,
      gamemode: null,
      difficulty: null,
      hardcore: null,
      raw: entry,
    };
  }
  const raw = isObject(entry) ? entry : {};
  const name = String(first(raw, ['name', 'world', 'levelName', 'level_name', 'id', 'slug'], ''));
  return {
    id: String(first(raw, ['id', 'worldId', 'world_id', 'name', 'levelName'], name)),
    name,
    isActive:
      toBool(first(raw, ['isActive', 'is_active', 'active', 'selected', 'current']), false) ||
      (activeWorld ? name === activeWorld : false),
    sizeBytes: firstBytes(
      first(raw, ['sizeBytes', 'size_bytes', 'bytes']),
      first(raw, ['sizeMb', 'size_mb']),
      first(raw, ['sizeGb', 'size_gb']),
    ),
    lastPlayed: first(raw, ['lastPlayed', 'last_played', 'lastPlayedAt', 'updatedAt', 'modifiedAt']),
    seed: first(raw, ['seed']),
    gamemode: first(raw, ['gamemode', 'gameMode', 'game_mode']),
    difficulty: first(raw, ['difficulty']),
    hardcore: raw.hardcore === undefined ? null : toBool(raw.hardcore),
    border: first(raw, ['worldBorder', 'world_border', 'border']),
    raw,
  };
}

export function normalizeWorld(raw) {
  const payload = parseJsonish(raw, raw);
  const root = isObject(payload) ? payload : {};
  let settingsSource = root;
  const nested = first(root, ['settings', 'worldSettings', 'world_settings', 'properties', 'world']);
  if (isObject(nested)) settingsSource = nested;
  const worldsSource = first(root, ['worlds', 'levels', 'saves', 'worldList', 'world_list'], []);
  const activeWorld = first(root, ['activeWorld', 'active_world', 'currentWorld', 'current_world', 'levelName', 'level_name']) ??
    first(settingsSource, ['levelName', 'level_name', 'world']);
  let worlds = (Array.isArray(worldsSource) ? worldsSource : []).map((entry) => normalizeWorldEntry(entry, activeWorld));
  if (!worlds.length && activeWorld) worlds = [normalizeWorldEntry(activeWorld, activeWorld)];

  const border = isObject(first(settingsSource, ['worldBorder', 'world_border', 'border']))
    ? first(settingsSource, ['worldBorder', 'world_border', 'border'])
    : {};
  const gamerules = normalizeGamerules(
    first(settingsSource, ['gamerules', 'gameRules', 'game_rules', 'rules']) ??
    first(root, ['gamerules', 'gameRules', 'game_rules', 'rules']) ??
    [],
  );

  return {
    activeWorld: activeWorld ? String(activeWorld) : null,
    worlds,
    gamerules,
    settings: {
      levelName: first(settingsSource, ['levelName', 'level_name', 'world'], activeWorld),
      seed: first(settingsSource, ['seed', 'levelSeed', 'level_seed']),
      difficulty: first(settingsSource, ['difficulty']),
      gamemode: first(settingsSource, ['gamemode', 'gameMode', 'game_mode']),
      hardcore: toBool(first(settingsSource, ['hardcore']), false),
      pvp: toBool(first(settingsSource, ['pvp', 'PvP']), true),
      spawnProtection: toNumber(first(settingsSource, ['spawnProtection', 'spawn_protection'])),
      generateStructures: toBool(first(settingsSource, ['generateStructures', 'generate_structures', 'structures']), true),
      allowFlight: toBool(first(settingsSource, ['allowFlight', 'allow_flight']), false),
      viewDistance: toNumber(first(settingsSource, ['viewDistance', 'view_distance'])),
      simulationDistance: toNumber(first(settingsSource, ['simulationDistance', 'simulation_distance'])),
      allowNether: toBool(first(settingsSource, ['allowNether', 'allow_nether']), true),
      allowEnd: toBool(first(settingsSource, ['allowEnd', 'allow_end']), true),
      generateBonusChest: toBool(first(settingsSource, ['bonusChest', 'bonus_chest', 'generateBonusChest']), false),
      levelType: first(settingsSource, ['levelType', 'level_type', 'worldType', 'world_type']),
      borderSize: toNumber(first(border, ['size', 'diameter', 'radius'])) ?? toNumber(first(settingsSource, ['borderSize', 'border_size'])),
      borderCenterX: toNumber(first(border, ['centerX', 'center_x', 'x'])) ?? toNumber(first(settingsSource, ['borderCenterX', 'border_center_x'])),
      borderCenterZ: toNumber(first(border, ['centerZ', 'center_z', 'z'])) ?? toNumber(first(settingsSource, ['borderCenterZ', 'border_center_z'])),
      raw: settingsSource,
    },
    raw: root,
  };
}

export function normalizeBackup(entry) {
  if (typeof entry === 'string') {
    return {
      id: entry,
      name: basename(entry),
      sizeBytes: null,
      createdAt: null,
      status: 'complete',
      path: entry,
      raw: entry,
    };
  }
  const raw = isObject(entry) ? entry : {};
  const id = String(first(raw, ['id', 'backupId', 'backup_id', 'name', 'file', 'fileName'], ''));
  const sizeBytes = firstBytes(
    first(raw, ['sizeBytes', 'size_bytes', 'bytes', 'size']),
    first(raw, ['sizeMb', 'size_mb']),
    first(raw, ['sizeGb', 'size_gb']),
  );
  return {
    id,
    name: String(first(raw, ['name', 'label', 'title'], id || 'Backup')),
    sizeBytes,
    createdAt: first(raw, ['createdAt', 'created_at', 'timestamp', 'date', 'time']),
    status: String(first(raw, ['status', 'state'], 'complete')).toLowerCase(),
    note: first(raw, ['note', 'description', 'comment']),
    world: first(raw, ['world', 'levelName', 'level_name']),
    includesWorlds: raw.includesWorlds === undefined ? true : toBool(first(raw, ['includesWorlds', 'includes_worlds', 'includeWorlds']), true),
    path: first(raw, ['path', 'file', 'fileName', 'file_name']),
    raw,
  };
}

export function normalizeBackups(raw) {
  return unwrapList(raw, ['backups', 'data', 'items', 'list', 'result'])
    .filter((entry) => isObject(entry) || typeof entry === 'string')
    .map(normalizeBackup);
}

export function normalizeAddon(entry, fallbackKind = null) {
  if (typeof entry === 'string') {
    const name = basename(entry).replace(/\.jar$/i, '');
    return {
      id: entry,
      name: name || entry,
      fileName: basename(entry),
      version: null,
      enabled: true,
      kind: fallbackKind,
      sizeBytes: null,
      raw: entry,
    };
  }
  const raw = isObject(entry) ? entry : {};
  const fileName = first(raw, ['fileName', 'file_name', 'file', 'filename']);
  const name = String(first(raw, ['name', 'title', 'displayName', 'display_name'], fileName ? basename(fileName).replace(/\.jar$/i, '') : 'Add-on'));
  return {
    id: String(first(raw, ['id', 'addonId', 'addon_id', 'fileName', 'file_name', 'file', 'slug'], name)),
    name,
    fileName: fileName ? basename(String(fileName)) : null,
    version: first(raw, ['version', 'versionNumber', 'version_number', 'latestVersion']),
    latestVersion: first(raw, ['latestVersion', 'latest_version', 'updateVersion']),
    enabled: toBool(first(raw, ['enabled', 'active', 'installed']), true),
    kind: first(raw, ['kind', 'type', 'category'], fallbackKind),
    sizeBytes: firstBytes(
      first(raw, ['sizeBytes', 'size_bytes', 'bytes', 'size']),
      first(raw, ['sizeMb', 'size_mb']),
      first(raw, ['sizeGb', 'size_gb']),
    ),
    author: first(raw, ['author', 'authors', 'owner']),
    description: first(raw, ['description', 'summary', 'about']),
    url: first(raw, ['url', 'sourceUrl', 'source_url', 'homepage']),
    installedAt: first(raw, ['installedAt', 'installed_at', 'createdAt']),
    updatedAt: first(raw, ['updatedAt', 'updated_at']),
    updateAvailable: toBool(first(raw, ['updateAvailable', 'update_available']), false),
    raw,
  };
}

export function normalizeAddons(raw, fallbackKind = null) {
  return unwrapList(raw, ['addons', 'plugins', 'mods', 'data', 'items', 'list', 'result'])
    .filter((entry) => isObject(entry) || typeof entry === 'string')
    .map((entry) => normalizeAddon(entry, fallbackKind));
}

export function normalizeTask(entry) {
  const raw = isObject(entry) ? entry : {};
  const id = String(first(raw, ['id', 'taskId', 'task_id', 'name'], ''));
  return {
    id,
    name: String(first(raw, ['name', 'title', 'label'], id || 'Scheduled task')),
    action: String(first(raw, ['action', 'type', 'taskType', 'task_type'], 'command')).toLowerCase(),
    command: first(raw, ['command', 'payload', 'content']),
    schedule: first(raw, ['schedule', 'cron', 'interval', 'rrule']),
    enabled: toBool(first(raw, ['enabled', 'active']), true),
    nextRunAt: first(raw, ['nextRunAt', 'next_run_at', 'nextRun', 'next_run']),
    lastRunAt: first(raw, ['lastRunAt', 'last_run_at', 'lastRun', 'last_run']),
    lastResult: first(raw, ['lastResult', 'last_result', 'status']),
    createdAt: first(raw, ['createdAt', 'created_at']),
    raw,
  };
}

export function normalizeTasks(raw) {
  return unwrapList(raw, ['tasks', 'schedules', 'automations', 'data', 'items', 'list', 'result'])
    .filter((entry) => isObject(entry))
    .map(normalizeTask);
}

export function normalizeVersions(raw) {
  const payload = parseJsonish(raw, raw);
  let source = payload;
  if (isObject(payload)) source = first(payload, ['versions', 'data', 'items', 'list', 'result'], []);
  if (!Array.isArray(source)) return [];
  return source
    .map((entry) => {
      if (typeof entry === 'string' || typeof entry === 'number') return String(entry);
      if (!isObject(entry)) return null;
      const value = first(entry, ['version', 'id', 'name', 'tag']);
      return value === undefined || value === null ? null : String(value);
    })
    .filter(Boolean);
}

export function normalizeAppInfo(raw) {
  const payload = parseJsonish(raw, raw);
  const source = isObject(payload) ? payload : {};
  return {
    name: first(source, ['name', 'appName', 'productName'], 'NyxFriends'),
    version: first(source, ['version', 'appVersion', 'app_version'], null),
    tauriVersion: first(source, ['tauriVersion', 'tauri_version'], null),
    platform: first(source, ['platform', 'os', 'operatingSystem'], null),
    arch: first(source, ['arch', 'architecture'], null),
    dataDir: first(source, ['dataDir', 'data_dir', 'appDataDir', 'app_data_dir', 'directory'], null),
    javaVersion: first(source, ['javaVersion', 'java_version'], null),
    javaPath: first(source, ['javaPath', 'java_path'], null),
    totalMemoryMb: toNumber(first(source, ['totalMemoryMb', 'total_memory_mb'])) ??
      (toNumber(first(source, ['totalMemoryBytes', 'total_memory_bytes'])) / (1024 * 1024) || null),
    availableMemoryMb: toNumber(first(source, ['availableMemoryMb', 'available_memory_mb'])),
    cpuCores: toNumber(first(source, ['cpuCores', 'cpu_cores'])),
    raw: source,
  };
}
