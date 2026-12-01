import type {
  AppInfo,
  AppSettings,
  CreateServerInput,
  LogEntry,
  ServerSummary,
  SystemInfo,
} from "@/types";

/**
 * Contract shared by the real Tauri adapter and the browser preview adapter.
 * Keep this in sync with the `#[tauri::command]` functions in `src-backend`.
 */
export interface BackendApi {
  getAppInfo(): Promise<AppInfo>;
  getSystemInfo(): Promise<SystemInfo>;
  listServers(): Promise<ServerSummary[]>;
  createServer(input: CreateServerInput): Promise<ServerSummary>;
  startServer(id: string): Promise<ServerSummary>;
  stopServer(id: string): Promise<ServerSummary>;
  deleteServer(id: string): Promise<void>;
  getServerLogs(id: string): Promise<LogEntry[]>;
  sendServerCommand(id: string, command: string): Promise<void>;
  getSettings(): Promise<AppSettings>;
  saveSettings(settings: AppSettings): Promise<AppSettings>;
}
