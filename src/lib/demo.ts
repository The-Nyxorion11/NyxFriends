import { AppError } from "@/lib/errors";
import type { BackendApi } from "@/types/api";
import type {
  AppInfo,
  AppSettings,
  CreateServerInput,
  LogEntry,
  LogLevel,
  ServerSummary,
  SystemInfo,
} from "@/types";

/**
 * Browser preview adapter.
 *
 * `npm run dev:web` runs the UI without the Tauri shell, so this module keeps a
 * small in-memory world alive to make the interface fully explorable. It is
 * never used inside the desktop app.
 */

const BOOT_TIME = Date.now();

function iso(secondsAgo: number): string {
  return new Date(BOOT_TIME - secondsAgo * 1000).toISOString();
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

const servers: ServerSummary[] = [
  {
    id: crypto.randomUUID(),
    name: "Aurora SMP",
    serverType: "paper",
    version: "1.21.8",
    status: "running",
    port: 25565,
    memoryMb: 4096,
    playersOnline: 6,
    maxPlayers: 20,
    createdAt: iso(60 * 60 * 24 * 12),
  },
  {
    id: crypto.randomUUID(),
    name: "Create: Above & Beyond",
    serverType: "neoforge",
    version: "1.20.1",
    status: "stopped",
    port: 25566,
    memoryMb: 6144,
    playersOnline: 0,
    maxPlayers: 10,
    createdAt: iso(60 * 60 * 24 * 4),
  },
  {
    id: crypto.randomUUID(),
    name: "Skyblock Lab",
    serverType: "fabric",
    version: "1.21.4",
    status: "starting",
    port: 25567,
    memoryMb: 3072,
    playersOnline: 0,
    maxPlayers: 8,
    createdAt: iso(60 * 60 * 7),
  },
];

const logs = new Map<string, LogEntry[]>();

function entry(level: LogLevel, message: string, secondsAgo: number): LogEntry {
  return { timestamp: iso(secondsAgo), level, message };
}

function seedLogs(server: ServerSummary): LogEntry[] {
  const label = `${server.serverType === "vanilla" ? "Vanilla" : server.serverType} ${server.version}`;

  if (server.status === "running") {
    return [
      entry("info", `Starting ${label}`, 340),
      entry("info", "Loading libraries and mappings", 336),
      entry("info", `Preparing level "world"`, 331),
      entry("info", 'Done (3.812s)! For help, type "help"', 328),
      entry("info", "Steve joined the game", 220),
      entry("info", "Alex joined the game", 204),
      entry("info", "Nyx joined the game", 180),
      entry("warn", "Can't keep up! Is the server overloaded? Running 2318ms behind", 120),
      entry("info", "Steve left the game", 64),
      entry("info", "Saving chunks for level 'world'/minecraft:overworld", 8),
    ];
  }

  if (server.status === "starting") {
    return [
      entry("info", `Starting ${label}`, 14),
      entry("info", "Loading libraries and mappings", 11),
      entry("info", 'Preparing level "world"', 6),
      entry("debug", "Waiting for the world to finish loading", 2),
    ];
  }

  if (server.status === "crashed") {
    return [
      entry("info", `Starting ${label}`, 900),
      entry("error", "java.lang.OutOfMemoryError: Java heap space", 894),
      entry("error", "The server process exited with code 1", 893),
    ];
  }

  return [
    entry("info", `Starting ${label}`, 900),
    entry("info", 'Done (4.102s)! For help, type "help"', 887),
    entry("info", "Stopping the server", 120),
    entry("info", "Saving worlds", 118),
    entry("info", "Server closed", 116),
  ];
}

function logsFor(server: ServerSummary): LogEntry[] {
  let serverLogs = logs.get(server.id);

  if (!serverLogs) {
    serverLogs = seedLogs(server);
    logs.set(server.id, serverLogs);
  }

  return serverLogs;
}

function pushLog(server: ServerSummary, level: LogLevel, message: string): void {
  logsFor(server).push({ timestamp: new Date().toISOString(), level, message });
}

function findServer(id: string): ServerSummary {
  const server = servers.find((candidate) => candidate.id === id);
  if (!server) throw new AppError("not_found", `Server not found: ${id}`);
  return server;
}

const demoAppInfo: AppInfo = {
  name: "NyxFriends",
  version: "0.1.0",
  tauriVersion: "2.12.7",
  platform: "linux",
  arch: "x86_64",
  debug: true,
};

const demoSystemInfo: SystemInfo = {
  totalMemoryMb: 16_384,
  availableMemoryMb: 9_124,
  cpuCount: 12,
  osName: "Linux",
  osVersion: "Preview environment",
  javaDetected: true,
  javaVersion: 'openjdk version "21.0.8" 2025-07-15',
  serversDirectory: "~/.local/share/nyxfriends/servers",
};

let demoSettings: AppSettings = {
  javaPath: "java",
  serversDirectory: "~/.local/share/nyxfriends/servers",
  defaultMemoryMb: 4096,
  defaultPort: 25565,
  acceptEula: false,
  checkUpdates: true,
  minimizeToTray: false,
  launchOnStartup: false,
  tunnelProvider: "none",
  publicAddress: null,
};

export const demoApi: BackendApi = {
  async getAppInfo() {
    await delay(80);
    return clone(demoAppInfo);
  },

  async getSystemInfo() {
    await delay(160);
    return clone(demoSystemInfo);
  },

  async listServers() {
    await delay(180);
    return clone(servers);
  },

  async createServer(input: CreateServerInput) {
    await delay(420);

    if (servers.some((server) => server.port === input.port)) {
      throw new AppError("validation", `Port ${input.port} is already in use.`);
    }

    const server: ServerSummary = {
      id: crypto.randomUUID(),
      name: input.name.trim(),
      serverType: input.serverType,
      version: input.version,
      status: "stopped",
      port: input.port,
      memoryMb: input.memoryMb,
      playersOnline: 0,
      maxPlayers: input.maxPlayers,
      createdAt: new Date().toISOString(),
    };

    servers.unshift(server);
    return clone(server);
  },

  async startServer(id: string) {
    const server = findServer(id);
    server.status = "starting";
    pushLog(server, "info", `Starting ${server.serverType} ${server.version}`);
    await delay(900);
    server.status = "running";
    pushLog(server, "info", 'Done (3.204s)! For help, type "help"');
    return clone(server);
  },

  async stopServer(id: string) {
    const server = findServer(id);
    server.status = "stopping";
    pushLog(server, "info", "Stopping the server");
    await delay(600);
    server.status = "stopped";
    pushLog(server, "info", "Server closed");
    return clone(server);
  },

  async deleteServer(id: string) {
    await delay(260);
    const index = servers.findIndex((server) => server.id === id);
    if (index === -1) throw new AppError("not_found", `Server not found: ${id}`);
    servers.splice(index, 1);
    logs.delete(id);
  },

  async getServerLogs(id: string) {
    await delay(100);
    return clone(logsFor(findServer(id)));
  },

  async sendServerCommand(id: string, command: string) {
    const server = findServer(id);

    if (server.status !== "running") {
      throw new AppError("validation", "Start the server before sending commands.");
    }

    pushLog(server, "info", `> ${command}`);

    const normalized = command.trim().toLowerCase();
    if (normalized === "list") {
      pushLog(server, "info", "There are 3 of a max of 20 players online: Steve, Alex, Nyx");
    } else if (normalized.startsWith("say ")) {
      pushLog(server, "info", `[Server] ${command.slice(4)}`);
    } else if (normalized === "help") {
      pushLog(server, "info", "Available preview commands: list, say <message>, help");
    } else {
      pushLog(server, "warn", `Unknown command: ${command.split(" ")[0]}`);
    }

    await delay(120);
  },

  async getSettings() {
    await delay(120);
    return clone(demoSettings);
  },

  async saveSettings(settings: AppSettings) {
    await delay(280);
    demoSettings = clone(settings);
    return clone(demoSettings);
  },
};
