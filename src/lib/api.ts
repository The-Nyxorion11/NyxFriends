import { isDesktop, invokeCommand } from "@/lib/backend";
import { demoApi } from "@/lib/demo";
import type { BackendApi } from "@/types/api";
import type {
  AppInfo,
  AppSettings,
  CreateServerInput,
  LogEntry,
  ServerSummary,
  SystemInfo,
} from "@/types";

const liveApi: BackendApi = {
  getAppInfo: () => invokeCommand<AppInfo>("get_app_info"),
  getSystemInfo: () => invokeCommand<SystemInfo>("get_system_info"),
  listServers: () => invokeCommand<ServerSummary[]>("list_servers"),
  createServer: (input: CreateServerInput) =>
    invokeCommand<ServerSummary>("create_server", { input }),
  startServer: (id: string) => invokeCommand<ServerSummary>("start_server", { id }),
  stopServer: (id: string) => invokeCommand<ServerSummary>("stop_server", { id }),
  deleteServer: (id: string) => invokeCommand<void>("delete_server", { id }),
  getServerLogs: (id: string) => invokeCommand<LogEntry[]>("get_server_logs", { id }),
  sendServerCommand: (id: string, command: string) =>
    invokeCommand<void>("send_server_command", { id, command }),
  getSettings: () => invokeCommand<AppSettings>("get_settings"),
  saveSettings: (settings: AppSettings) =>
    invokeCommand<AppSettings>("save_settings", { settings }),
};

export const api: BackendApi = isDesktop ? liveApi : demoApi;

export const usingPreviewData = !isDesktop;
