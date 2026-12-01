/**
 * Tauri bridge.
 *
 * Every function below maps to a Rust `#[tauri::command]`.
 * See src/COMMANDS.md for the full payload/response contract.
 *
 * The bridge is intentionally defensive:
 *  - resolves both the Tauri v2 global (`window.__TAURI__.core.invoke`)
 *    and the lower-level `__TAURI_INTERNALS__` bridge;
 *  - normalizes arrays/objects/snake_case/camelCase payloads before the UI sees them;
 *  - surfaces missing commands as actionable errors instead of breaking a page.
 */

import {
  normalizeServerList,
  normalizeServerResponse,
  normalizeServer,
  normalizeStats,
  normalizeLogs,
  normalizePlayers,
  normalizeFiles,
  normalizeFileContent,
  normalizeProperties,
  normalizeServerSettings,
  normalizeWorld,
  normalizeBackups,
  normalizeBackup,
  normalizeAddons,
  normalizeTasks,
  normalizeTask,
  normalizeVersions,
  normalizeAppInfo,
  normalizeStatusEvent,
} from './api-normalize.js';

export const EVENTS = {
  status: 'server-status',
  stats: 'server-stats',
  log: 'server-log',
  install: 'server-install-progress',
  backup: 'server-backup-progress',
  task: 'server-task',
};

export class BackendUnavailableError extends Error {
  constructor(command = '') {
    super('The local host engine is not reachable from this window.');
    this.name = 'BackendUnavailableError';
    this.code = 'BACKEND_UNAVAILABLE';
    this.command = command;
  }
}

export class BackendCommandError extends Error {
  constructor(command, cause) {
    const message = typeof cause === 'string' ? cause : cause?.message || String(cause ?? 'Unknown backend error');
    super(message);
    this.name = 'BackendCommandError';
    this.code = 'BACKEND_COMMAND_ERROR';
    this.command = command;
    this.cause = cause;
    this.missing = isMissingMessage(message);
  }
}

function isMissingMessage(message) {
  return /not found|unknown command|not registered|not allowed|command .+ does not exist|no command/i.test(String(message ?? ''));
}

function resolveInvoke() {
  const global = typeof window !== 'undefined' ? window : globalThis;
  const tauri = global.__TAURI__;
  if (tauri?.core?.invoke) return tauri.core.invoke.bind(tauri.core);
  if (typeof tauri?.invoke === 'function') return tauri.invoke.bind(tauri);
  const internals = global.__TAURI_INTERNALS__;
  if (internals?.invoke) return internals.invoke.bind(internals);
  return null;
}

export function isTauri() {
  return Boolean(resolveInvoke());
}

export function connectionInfo() {
  const global = typeof window !== 'undefined' ? window : globalThis;
  return {
    available: isTauri(),
    hasGlobal: Boolean(global.__TAURI__),
    hasInternals: Boolean(global.__TAURI_INTERNALS__),
    hasEvents: Boolean(global.__TAURI__?.event?.listen || global.__TAURI_INTERNALS__?.invoke),
    protocol: typeof location !== 'undefined' ? location.protocol : '',
    origin: typeof location !== 'undefined' ? location.origin : '',
  };
}

export async function invokeCommand(command, args = {}) {
  const invoke = resolveInvoke();
  if (!invoke) throw new BackendUnavailableError(command);
  try {
    return await invoke(command, args);
  } catch (error) {
    throw new BackendCommandError(command, error);
  }
}

/** For commands that only enrich a page (app info, version catalogs). */
export async function optionalCommand(command, args = {}, fallback = null) {
  try {
    return await invokeCommand(command, args);
  } catch (error) {
    if (!(error instanceof BackendUnavailableError) && !error?.missing) {
      console.warn(`[nyx] optional command "${command}" failed`, error);
    }
    return fallback;
  }
}

export function describeError(error) {
  if (!error) return 'Something went wrong.';
  if (error instanceof BackendUnavailableError) {
    return 'The local host engine is not connected. Open this UI through Tauri (or start the dev app) so the Rust commands can run.';
  }
  if (error?.missing) {
    return `The "${error.command}" Tauri command is not registered yet. Add it to the Rust handler and try again.`;
  }
  const message = typeof error === 'string' ? error : error?.message || String(error);
  const command = error?.command ? ` (${error.command})` : '';
  return `${message}${command}`;
}

export function errorInfo(error) {
  return {
    message: describeError(error),
    command: error?.command || null,
    missing: Boolean(error?.missing),
    unavailable: error instanceof BackendUnavailableError,
    raw: error,
  };
}

/* ------------------------------------------------------------------ */
/* Events                                                             */
/* ------------------------------------------------------------------ */

/**
 * Subscribe to a Tauri event. Returns an unsubscribe function synchronously;
 * the actual registration is awaited internally.
 */
export function listenEvent(name, handler) {
  const global = typeof window !== 'undefined' ? window : globalThis;
  const listen = global.__TAURI__?.event?.listen;
  if (typeof listen !== 'function' || typeof handler !== 'function') return () => {};
  let unlisten = null;
  let closed = false;
  Promise.resolve(
    listen(name, (event) => {
      if (!closed) handler(event?.payload, event);
    }),
  )
    .then((fn) => {
      if (closed) {
        if (typeof fn === 'function') fn();
      } else {
        unlisten = fn;
      }
    })
    .catch((error) => console.warn(`[nyx] could not listen to "${name}"`, error));
  return () => {
    closed = true;
    if (typeof unlisten === 'function') unlisten();
  };
}

/* ------------------------------------------------------------------ */
/* Commands                                                           */
/* ------------------------------------------------------------------ */

export const api = {
  isTauri,
  connectionInfo,
  invoke: invokeCommand,
  optional: optionalCommand,
  describeError,
  listen: listenEvent,

  /* App / host ------------------------------------------------------ */
  async getAppInfo() {
    const raw = await optionalCommand('get_app_info', {}, null);
    return raw === null ? null : normalizeAppInfo(raw);
  },
  async openAppFolder() {
    return invokeCommand('open_app_folder');
  },

  /* Servers --------------------------------------------------------- */
  async listServers() {
    return normalizeServerList(await invokeCommand('list_servers'));
  },
  async getServer(id) {
    return normalizeServerResponse(await invokeCommand('get_server', { id }));
  },
  async createServer(request) {
    return normalizeServerResponse(await invokeCommand('create_server', { request }));
  },
  async importServer(path, name = null) {
    return normalizeServerResponse(await invokeCommand('import_server', { path, name }));
  },
  async duplicateServer(id, name = null) {
    return normalizeServerResponse(await invokeCommand('duplicate_server', { id, name }));
  },
  async deleteServer(id) {
    return invokeCommand('delete_server', { id });
  },
  async startServer(id) {
    return invokeCommand('start_server', { id });
  },
  async stopServer(id) {
    return invokeCommand('stop_server', { id });
  },
  async restartServer(id) {
    return invokeCommand('restart_server', { id });
  },
  async killServer(id) {
    return invokeCommand('kill_server', { id });
  },
  async getServerStats(id) {
    return normalizeStats(await invokeCommand('get_server_stats', { id }), id);
  },
  async getServerLogs(id, limit = 500) {
    return normalizeLogs(await invokeCommand('get_server_logs', { id, limit }));
  },
  async sendServerCommand(id, command) {
    return invokeCommand('send_server_command', { id, command });
  },
  async broadcastMessage(id, message) {
    return invokeCommand('broadcast_message', { id, message });
  },
  async listServerVersions(loader) {
    return normalizeVersions(await optionalCommand('list_server_versions', { loader }, []));
  },
  async listAvailableLoaders() {
    const raw = await optionalCommand('list_server_loaders', {}, null);
    return raw === null ? null : normalizeVersions(raw);
  },
  async exportLogs(id) {
    return invokeCommand('export_logs', { id });
  },

  /* Players --------------------------------------------------------- */
  async listPlayers(id) {
    return normalizePlayers(await invokeCommand('list_players', { id }));
  },
  async playerAction(id, action, player) {
    return invokeCommand('player_action', { id, action, player });
  },

  /* Files ----------------------------------------------------------- */
  async listFiles(id, path = '') {
    return normalizeFiles(await invokeCommand('list_files', { id, path }));
  },
  async readFile(id, path) {
    return normalizeFileContent(await invokeCommand('read_file', { id, path }));
  },
  async writeFile(id, path, content) {
    return invokeCommand('write_file', { id, path, content });
  },
  async createDirectory(id, path, name) {
    return invokeCommand('create_directory', { id, path, name });
  },
  async createFile(id, path, name) {
    return invokeCommand('create_file', { id, path, name });
  },
  async renamePath(id, path, newName) {
    return invokeCommand('rename_path', { id, path, newName });
  },
  async deletePath(id, path) {
    return invokeCommand('delete_path', { id, path });
  },
  async importFiles(id, destPath) {
    return invokeCommand('import_files', { id, destPath });
  },
  async exportFile(id, path) {
    return invokeCommand('export_file', { id, path });
  },
  async copyExternalFiles(id, destPath, sources) {
    return invokeCommand('copy_external_files', { id, destPath, sources });
  },
  async openPath(id, path = '') {
    return invokeCommand('open_path', { id, path });
  },

  /* Settings -------------------------------------------------------- */
  async getServerSettings(id) {
    return normalizeServerSettings(await invokeCommand('get_server_settings', { id }));
  },
  async updateServerSettings(id, settings) {
    return invokeCommand('update_server_settings', { id, settings });
  },
  async getServerProperties(id) {
    return normalizeProperties(await invokeCommand('get_server_properties', { id }));
  },
  async updateServerProperties(id, properties) {
    return invokeCommand('update_server_properties', { id, properties });
  },
  async reinstallServer(id, loader, version) {
    return invokeCommand('reinstall_server', { id, loader, version });
  },

  /* World ----------------------------------------------------------- */
  async getWorldSettings(id) {
    return normalizeWorld(await invokeCommand('get_world_settings', { id }));
  },
  async updateWorldSettings(id, settings) {
    return invokeCommand('update_world_settings', { id, settings });
  },
  async createWorld(id, request) {
    return invokeCommand('create_world', { id, request });
  },
  async switchWorld(id, world) {
    return invokeCommand('switch_world', { id, world });
  },
  async deleteWorld(id, world) {
    return invokeCommand('delete_world', { id, world });
  },

  /* Backups --------------------------------------------------------- */
  async listBackups(id) {
    return normalizeBackups(await invokeCommand('list_backups', { id }));
  },
  async createBackup(id, name = null, includeWorlds = true) {
    return normalizeBackup(await invokeCommand('create_backup', { id, name, includeWorlds }));
  },
  async restoreBackup(id, backupId) {
    return invokeCommand('restore_backup', { id, backupId });
  },
  async deleteBackup(id, backupId) {
    return invokeCommand('delete_backup', { id, backupId });
  },
  async exportBackup(id, backupId) {
    return invokeCommand('export_backup', { id, backupId });
  },

  /* Add-ons --------------------------------------------------------- */
  async listAddons(id, kind) {
    return normalizeAddons(await invokeCommand('list_addons', { id, kind }), kind);
  },
  async installAddon(id, kind, url) {
    return invokeCommand('install_addon', { id, kind, url });
  },
  async importAddon(id, kind) {
    return invokeCommand('import_addon', { id, kind });
  },
  async toggleAddon(id, kind, addonId, enabled) {
    return invokeCommand('toggle_addon', { id, kind, addonId, enabled });
  },
  async deleteAddon(id, kind, addonId) {
    return invokeCommand('delete_addon', { id, kind, addonId });
  },

  /* Scheduled tasks ------------------------------------------------- */
  async listTasks(id) {
    return normalizeTasks(await invokeCommand('list_tasks', { id }));
  },
  async createTask(id, request) {
    return normalizeTask(await invokeCommand('create_task', { id, request }));
  },
  async toggleTask(id, taskId, enabled) {
    return invokeCommand('toggle_task', { id, taskId, enabled });
  },
  async deleteTask(id, taskId) {
    return invokeCommand('delete_task', { id, taskId });
  },
  async runTask(id, taskId) {
    return invokeCommand('run_task', { id, taskId });
  },
};

export { normalizeStatusEvent, normalizeServer };
