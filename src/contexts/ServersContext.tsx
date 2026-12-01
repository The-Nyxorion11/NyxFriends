import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { api } from "@/lib/api";
import { normalizeError } from "@/lib/errors";
import type { CreateServerInput, ServerSummary } from "@/types";

interface ServersContextValue {
  servers: ServerSummary[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  createServer: (input: CreateServerInput) => Promise<ServerSummary>;
  startServer: (id: string) => Promise<void>;
  stopServer: (id: string) => Promise<void>;
  deleteServer: (id: string) => Promise<void>;
}

const ServersContext = createContext<ServersContextValue | null>(null);

export function ServersProvider({ children }: { children: ReactNode }) {
  const [servers, setServers] = useState<ServerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const serversRef = useRef<ServerSummary[]>([]);

  useEffect(() => {
    serversRef.current = servers;
  }, [servers]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.listServers();
      serversRef.current = list;
      setServers(list);
      setError(null);
    } catch (caught) {
      setError(normalizeError(caught).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const createServer = useCallback(async (input: CreateServerInput) => {
    const created = await api.createServer(input);
    setServers((current) => [created, ...current]);
    setError(null);
    return created;
  }, []);

  const startServer = useCallback(async (id: string) => {
    const previous = serversRef.current.find((server) => server.id === id);

    setServers((current) =>
      current.map((server) => (server.id === id ? { ...server, status: "starting" } : server)),
    );

    try {
      const updated = await api.startServer(id);
      setServers((current) => current.map((server) => (server.id === id ? updated : server)));
      setError(null);
    } catch (caught) {
      if (previous) {
        setServers((current) => current.map((server) => (server.id === id ? previous : server)));
      }
      throw caught;
    }
  }, []);

  const stopServer = useCallback(async (id: string) => {
    const previous = serversRef.current.find((server) => server.id === id);

    setServers((current) =>
      current.map((server) => (server.id === id ? { ...server, status: "stopping" } : server)),
    );

    try {
      const updated = await api.stopServer(id);
      setServers((current) => current.map((server) => (server.id === id ? updated : server)));
      setError(null);
    } catch (caught) {
      if (previous) {
        setServers((current) => current.map((server) => (server.id === id ? previous : server)));
      }
      throw caught;
    }
  }, []);

  const deleteServer = useCallback(async (id: string) => {
    await api.deleteServer(id);
    setServers((current) => current.filter((server) => server.id !== id));
    setError(null);
  }, []);

  const value = useMemo(
    () => ({
      servers,
      loading,
      error,
      refresh,
      createServer,
      startServer,
      stopServer,
      deleteServer,
    }),
    [servers, loading, error, refresh, createServer, startServer, stopServer, deleteServer],
  );

  return <ServersContext.Provider value={value}>{children}</ServersContext.Provider>;
}

export function useServers(): ServersContextValue {
  const context = useContext(ServersContext);
  if (!context) throw new Error("useServers must be used inside a ServersProvider.");
  return context;
}
