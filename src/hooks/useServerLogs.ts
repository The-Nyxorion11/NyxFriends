import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useState } from "react";

import { api } from "@/lib/api";
import { isDesktop } from "@/lib/backend";
import { normalizeError } from "@/lib/errors";
import type { LogEntry } from "@/types";

const MAX_LOG_LINES = 2_000;

export function useServerLogs(serverId: string | null) {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!serverId) {
      setLogs([]);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    setLogs([]);

    api
      .getServerLogs(serverId)
      .then((entries) => {
        if (active) setLogs(entries);
      })
      .catch((caught) => {
        if (active) setError(normalizeError(caught).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    let unlisten: (() => void) | undefined;

    if (isDesktop) {
      listen<{ serverId: string; entry: LogEntry }>("server-log", (event) => {
        if (event.payload.serverId !== serverId) return;

        setLogs((current) => [...current, event.payload.entry].slice(-MAX_LOG_LINES));
      })
        .then((dispose) => {
          if (active) unlisten = dispose;
          else dispose();
        })
        .catch(() => {
          // The event bridge is optional until the backend starts emitting it.
        });
    }

    return () => {
      active = false;
      unlisten?.();
    };
  }, [serverId]);

  const sendCommand = useCallback(
    async (command: string) => {
      if (!serverId) return;

      setSending(true);
      try {
        await api.sendServerCommand(serverId, command);

        // In preview mode there is no event bridge, so pull the refreshed log.
        if (!isDesktop) {
          const entries = await api.getServerLogs(serverId);
          setLogs(entries);
        }
      } finally {
        setSending(false);
      }
    },
    [serverId],
  );

  const clear = useCallback(() => setLogs([]), []);

  return { logs, loading, error, sending, sendCommand, clear };
}
