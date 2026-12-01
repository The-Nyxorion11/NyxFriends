export type ServerType = "vanilla" | "paper" | "fabric" | "forge" | "neoforge";

export type ServerStatus = "stopped" | "starting" | "running" | "stopping" | "crashed";

export interface ServerSummary {
  id: string;
  name: string;
  serverType: ServerType;
  version: string;
  status: ServerStatus;
  port: number;
  memoryMb: number;
  playersOnline: number;
  maxPlayers: number;
  createdAt: string;
}

export interface CreateServerInput {
  name: string;
  serverType: ServerType;
  version: string;
  memoryMb: number;
  port: number;
  maxPlayers: number;
  acceptEula: boolean;
}

export interface AppInfo {
  name: string;
  version: string;
  tauriVersion: string;
  platform: string;
  arch: string;
  debug: boolean;
}

export interface SystemInfo {
  totalMemoryMb: number;
  availableMemoryMb: number;
  cpuCount: number;
  osName: string;
  osVersion: string;
  javaDetected: boolean;
  javaVersion: string | null;
  serversDirectory: string;
}

export type TunnelProvider = "none" | "playit" | "ngrok" | "custom";

export interface AppSettings {
  javaPath: string;
  serversDirectory: string;
  defaultMemoryMb: number;
  defaultPort: number;
  acceptEula: boolean;
  checkUpdates: boolean;
  minimizeToTray: boolean;
  launchOnStartup: boolean;
  tunnelProvider: TunnelProvider;
  publicAddress: string | null;
}

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
}

export interface BackendError {
  kind: string;
  message: string;
}
