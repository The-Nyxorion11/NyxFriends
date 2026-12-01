import { CircleAlert, Plus, Search, Server } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { ServerCard } from "@/components/servers/ServerCard";
import { Button, buttonClassName } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { useServers } from "@/contexts/ServersContext";
import { useToast } from "@/contexts/ToastContext";
import { normalizeError } from "@/lib/errors";
import { cn } from "@/lib/utils";
import type { ServerSummary } from "@/types";

type Filter = "all" | "online" | "offline";

const filters: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "online", label: "Online" },
  { id: "offline", label: "Offline" },
];

function isOnline(server: ServerSummary): boolean {
  return ["running", "starting", "stopping"].includes(server.status);
}

export function ServersPage() {
  const { servers, loading, error, refresh, startServer, stopServer, deleteServer } = useServers();
  const { toast } = useToast();

  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [pendingDelete, setPendingDelete] = useState<ServerSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const counts = useMemo(
    () => ({
      all: servers.length,
      online: servers.filter(isOnline).length,
      offline: servers.filter((server) => !isOnline(server)).length,
    }),
    [servers],
  );

  const visible = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return servers.filter((server) => {
      if (filter === "online" && !isOnline(server)) return false;
      if (filter === "offline" && isOnline(server)) return false;

      if (!normalizedQuery) return true;

      return [server.name, server.serverType, server.version, String(server.port)]
        .join(" ")
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [servers, filter, query]);

  async function handleStart(server: ServerSummary) {
    try {
      await startServer(server.id);
      toast({
        title: `${server.name} is starting`,
        description: "NyxFriends is preparing the server process.",
        variant: "success",
      });
    } catch (caught) {
      toast({
        title: "Could not start server",
        description: normalizeError(caught).message,
        variant: "error",
      });
    }
  }

  async function handleStop(server: ServerSummary) {
    try {
      await stopServer(server.id);
      toast({
        title: `${server.name} stopped`,
        description: "The world was saved and the process closed.",
        variant: "info",
      });
    } catch (caught) {
      toast({
        title: "Could not stop server",
        description: normalizeError(caught).message,
        variant: "error",
      });
    }
  }

  async function handleDelete() {
    if (!pendingDelete) return;

    setDeleting(true);
    try {
      await deleteServer(pendingDelete.id);
      toast({
        title: "Server deleted",
        description: `${pendingDelete.name} was removed from NyxFriends.`,
        variant: "success",
      });
      setPendingDelete(null);
    } catch (caught) {
      toast({
        title: "Could not delete server",
        description: normalizeError(caught).message,
        variant: "error",
      });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Workspace"
        title="Servers"
        description="Every world you host, with its software, version and live state in one place."
        actions={
          <Link to="/servers/new" className={buttonClassName({ variant: "primary" })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New server
          </Link>
        }
      />

      <div className="mb-5 flex flex-col gap-3 rounded-xl border border-line bg-surface/60 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 rounded-lg border border-line bg-canvas/50 p-1">
          {filters.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[11px] font-medium transition-colors",
                filter === item.id
                  ? "bg-surface-3 text-ink shadow-sm"
                  : "text-muted hover:text-ink",
              )}
            >
              {item.label}
              <span
                className={cn(
                  "rounded px-1 text-[9px] font-semibold",
                  filter === item.id ? "bg-brand/15 text-brand" : "bg-white/5 text-faint",
                )}
              >
                {counts[item.id]}
              </span>
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint"
            aria-hidden="true"
          />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name, type or port…"
            className="h-9 pl-9 text-xs"
            aria-label="Search servers"
          />
        </div>
      </div>

      {error ? (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/20 bg-danger/5 px-4 py-3">
          <div className="flex items-center gap-2 text-xs text-red-300">
            <CircleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </div>
          <Button variant="secondary" size="sm" onClick={() => void refresh()}>
            Try again
          </Button>
        </div>
      ) : null}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <Skeleton key={index} className="h-[248px] w-full rounded-2xl" />
          ))}
        </div>
      ) : servers.length === 0 ? (
        <EmptyState
          icon={<Server className="h-5 w-5" />}
          title="Your first world starts here"
          description="Create a Paper, Fabric, Forge or NeoForge server. NyxFriends downloads the right jar and keeps everything local."
          action={
            <Link to="/servers/new" className={buttonClassName({ size: "sm" })}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Create a server
            </Link>
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<Search className="h-5 w-5" />}
          title="No servers match"
          description="Try a different search term or switch back to the All filter."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setQuery("");
                setFilter("all");
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((server) => (
            <ServerCard
              key={server.id}
              server={server}
              onStart={handleStart}
              onStop={handleStop}
              onDelete={setPendingDelete}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Delete ${pendingDelete?.name ?? "server"}?`}
        description="This removes the server from NyxFriends. World files and configuration will stay on disk so nothing is lost by accident."
        confirmLabel="Delete server"
        destructive
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
}
