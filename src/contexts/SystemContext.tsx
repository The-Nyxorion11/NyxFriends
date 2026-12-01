import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { api } from "@/lib/api";
import { normalizeError } from "@/lib/errors";
import type { AppInfo, SystemInfo } from "@/types";

interface SystemContextValue {
  appInfo: AppInfo | null;
  systemInfo: SystemInfo | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

const SystemContext = createContext<SystemContextValue | null>(null);

export function SystemProvider({ children }: { children: ReactNode }) {
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    const [appResult, systemResult] = await Promise.allSettled([
      api.getAppInfo(),
      api.getSystemInfo(),
    ]);

    if (appResult.status === "fulfilled") {
      setAppInfo(appResult.value);
    } else {
      setError(normalizeError(appResult.reason).message);
    }

    if (systemResult.status === "fulfilled") {
      setSystemInfo(systemResult.value);
      setError(null);
    } else {
      setError(normalizeError(systemResult.reason).message);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo(
    () => ({ appInfo, systemInfo, loading, error, refresh }),
    [appInfo, systemInfo, loading, error, refresh],
  );

  return <SystemContext.Provider value={value}>{children}</SystemContext.Provider>;
}

export function useSystem(): SystemContextValue {
  const context = useContext(SystemContext);
  if (!context) throw new Error("useSystem must be used inside a SystemProvider.");
  return context;
}
