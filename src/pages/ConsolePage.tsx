import {
  ArrowDownToLine,
  CircleAlert,
  Copy,
  Eraser,
  Plus,
  Send,
  Server,
  Terminal,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { ServerStatusBadge } from "@/components/servers/ServerStatusBadge";
import { ServerTypeIcon } from "@/components/servers/ServerTypeIcon";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClassName } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { PageHeader } from "@/components/ui/PageHeader";
import { Select } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { useServers } from "@/contexts/ServersContext";
import { useToast } from "@/contexts/ToastContext";
import { SERVER_TYPE_META } from "@/data/serverCatalog";
import { useServerLogs } from "@/hooks/useServerLogs";
import { normalizeError } from "@/lib/errors";
import { cn, formatClockTime } from "@/lib/utils";
import type { LogLevel, ServerSummary } from "@/types";

const levelStyles: Record<LogLevel, string> = {
  debug: "text-slate-500",
  info: "text-slate-300",
  warn: "text-amber-300",
  error: "text-red-300",
};

const levelLabels: Record<LogLevel, string> = {
  debug: "DBG",
  info: "INF",
  warn: "WRN",
  error: "ERR",
};

function statusDotClass(status: ServerSummary["status"]): string {
  switch (status) {
    case "running":
      return "bg-emerald-400";
    case "starting":
    case "stopping":
      return "bg-amber-400";
    case "crashed":
      return "bg-red-400";
    default:
      return "bg-slate-500";
  }
}

function ServerPicker({
  servers,
  selected,
  onSelect,
}: {
  servers: ServerSummary[];
  selected: ServerSummary | null;
  onSelect: (id: string) => void;
}) {
  return (
    <Card className="hidden h-fit xl:block">
      <CardHeader>
        <CardTitle>Servers</CardTitle>
        <p className="mt-1 text-[11px] text-muted">Switch console target.</p>
      </CardHeader>
      <CardContent className="space-y-1 pt-3">
        {servers.map((server) => {
          const active = selected?.id === server.id;

          return (
            <button
              key={server.id}
              type="button"
              onClick={() => onSelect(server.id)}
              className={cn(
                "w-full rounded-lg border p-2.5 text-left transition-colors",
                active
                  ? "border-brand/40 bg-brand/[0.06]"
                  : "border-transparent hover:border-line hover:bg-white/[0.02]",
              )}
            >
              <div className="flex items-center gap-2">
                <ServerTypeIcon
                  type={server.serverType}
                  className="h-3.5 w-3.5 shrink-0 text-muted"
                />
                <span className="truncate text-[11.5px] font-medium text-ink">{server.name}</span>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-faint">
                <span className="truncate">
                  {SERVER_TYPE_META[server.serverType].label} {server.version}
                </span>
                <span className="flex items-center gap-1 capitalize">
                  <span className={cn("h-1.5 w-1.5 rounded-full", statusDotClass(server.status))} />
                  {server.status}
                </span>
              </div>
            </button>
          );
        })}
      </CardContent>
    </Card>
  );
}

export function ConsolePage() {
  const { servers, loading } = useServers();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const requestedId = searchParams.get("server");
  const selected = servers.find((server) => server.id === requestedId) ?? servers[0] ?? null;

  const {
    logs,
    loading: logsLoading,
    error,
    sending,
    sendCommand,
    clear,
  } = useServerLogs(selected?.id ?? null);

  const [command, setCommand] = useState("");
  const [autoScroll, setAutoScroll] = useState(true);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!autoScroll) return;
    const element = logRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [logs, autoScroll]);

  function selectServer(id: string) {
    setSearchParams({ server: id });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = command.trim();
    if (!trimmed || !selected || selected.status !== "running") return;

    setCommand("");
    try {
      await sendCommand(trimmed);
    } catch (caught) {
      toast({
        title: "Command not sent",
        description: normalizeError(caught).message,
        variant: "error",
      });
    }
  }

  async function copyLogs() {
    try {
      await navigator.clipboard.writeText(
        logs
          .map(
            (entry) =>
              `[${formatClockTime(entry.timestamp)}] [${entry.level.toUpperCase()}] ${entry.message}`,
          )
          .join("\n"),
      );
      toast({ title: "Console copied", variant: "success" });
    } catch {
      toast({
        title: "Clipboard unavailable",
        description: "Your desktop did not allow clipboard access.",
        variant: "error",
      });
    }
  }

  if (loading) {
    return (
      <>
        <PageHeader eyebrow="Live output" title="Console" description="Loading your servers…" />
        <div className="grid gap-4 xl:grid-cols-[240px_1fr]">
          <Skeleton className="hidden h-64 xl:block" />
          <Skeleton className="h-[520px]" />
        </div>
      </>
    );
  }

  if (servers.length === 0) {
    return (
      <>
        <PageHeader
          eyebrow="Live output"
          title="Console"
          description="Read server output and send commands without leaving NyxFriends."
        />
        <EmptyState
          icon={<Terminal className="h-5 w-5" />}
          title="No console to show yet"
          description="Create a server first, then start it to see live output here."
          action={
            <Link to="/servers/new" className={buttonClassName({ size: "sm" })}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Create a server
            </Link>
          }
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Live output"
        title="Console"
        description="Read server output and send commands without leaving NyxFriends."
        actions={
          <Select
            value={selected?.id ?? ""}
            onChange={(event) => selectServer(event.target.value)}
            aria-label="Select server"
            className="w-56"
          >
            {servers.map((server) => (
              <option key={server.id} value={server.id}>
                {server.name}
              </option>
            ))}
          </Select>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[240px_1fr]">
        <ServerPicker servers={servers} selected={selected} onSelect={selectServer} />

        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-canvas/60 text-brand">
                <Terminal className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate text-xs font-semibold text-ink">
                    {selected?.name ?? "No server"}
                  </p>
                  {selected ? <ServerStatusBadge status={selected.status} /> : null}
                </div>
                <p className="mt-0.5 truncate text-[10px] text-faint">
                  {selected
                    ? `${SERVER_TYPE_META[selected.serverType].label} ${selected.version} · port ${selected.port}`
                    : "Select a server"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                variant={autoScroll ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setAutoScroll((value) => !value)}
                title="Toggle auto-scroll"
              >
                <ArrowDownToLine className="h-3.5 w-3.5" aria-hidden="true" />
                Auto-scroll
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => void copyLogs()}
                aria-label="Copy console output"
                title="Copy output"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={clear}
                aria-label="Clear console output"
                title="Clear output"
              >
                <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>

          {error ? (
            <div className="flex items-center gap-2 border-b border-danger/20 bg-danger/5 px-4 py-2 text-[11px] text-red-300">
              <CircleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {error}
            </div>
          ) : null}

          <div
            ref={logRef}
            className="h-[460px] overflow-y-auto bg-[#06070a] p-4 font-mono text-[11px] leading-relaxed"
          >
            {logsLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-3 w-2/3" />
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-3 w-3/4" />
              </div>
            ) : logs.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                <Terminal className="h-6 w-6 text-faint" aria-hidden="true" />
                <p className="text-[11px] text-muted">No output yet.</p>
                <p className="max-w-xs text-[10px] leading-relaxed text-faint">
                  Start the server to stream logs here. The backend will emit{" "}
                  <code className="text-brand">server-log</code> events once the process bridge is
                  connected.
                </p>
              </div>
            ) : (
              logs.map((entry, index) => (
                <div key={`${entry.timestamp}-${index}`} className="flex gap-2 py-0.5">
                  <span className="shrink-0 select-none text-slate-600">
                    {formatClockTime(entry.timestamp)}
                  </span>
                  <span
                    className={cn(
                      "w-7 shrink-0 select-none font-semibold",
                      levelStyles[entry.level],
                    )}
                  >
                    {levelLabels[entry.level]}
                  </span>
                  <span className={cn("whitespace-pre-wrap break-words", levelStyles[entry.level])}>
                    {entry.message}
                  </span>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 border-t border-line/70 bg-surface p-3"
          >
            <span className="pl-1 font-mono text-xs text-brand">&gt;</span>
            <Input
              value={command}
              onChange={(event) => setCommand(event.target.value)}
              placeholder={
                selected?.status === "running"
                  ? "Type a server command and press Enter…"
                  : "Start the server to send commands"
              }
              disabled={selected?.status !== "running" || sending}
              className="h-9 border-0 bg-transparent px-1 font-mono text-xs shadow-none focus:ring-0"
              aria-label="Server command"
            />
            <Button
              type="submit"
              size="sm"
              loading={sending}
              disabled={!command.trim() || selected?.status !== "running"}
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              Send
            </Button>
          </form>
        </div>
      </div>

      {selected ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px] text-faint">
          <Badge variant="outline">{logs.length} lines</Badge>
          <span>·</span>
          <span>
            Event contract: <code className="text-muted">server-log</code> with{" "}
            <code className="text-muted">{"{ serverId, entry }"}</code>
          </span>
          <span className="flex items-center gap-1">
            <Server className="h-3 w-3" aria-hidden="true" />
            {selected.playersOnline}/{selected.maxPlayers} players
          </span>
        </div>
      ) : null}
    </>
  );
}
