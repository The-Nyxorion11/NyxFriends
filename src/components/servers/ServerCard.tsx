import { Clock, Cpu, Play, Square, Terminal, Trash2, Users } from "lucide-react";
import { Link } from "react-router-dom";

import { ServerStatusBadge } from "@/components/servers/ServerStatusBadge";
import { ServerTypeIcon } from "@/components/servers/ServerTypeIcon";
import { Button, buttonClassName } from "@/components/ui/Button";
import { SERVER_TYPE_META } from "@/data/serverCatalog";
import { cn, formatMemory, formatRelativeTime } from "@/lib/utils";
import type { ServerSummary } from "@/types";

interface ServerCardProps {
  server: ServerSummary;
  onStart: (server: ServerSummary) => void;
  onStop: (server: ServerSummary) => void;
  onDelete: (server: ServerSummary) => void;
}

export function ServerCard({ server, onStart, onStop, onDelete }: ServerCardProps) {
  const meta = SERVER_TYPE_META[server.serverType];
  const isTransitioning = server.status === "starting" || server.status === "stopping";
  const isRunning = server.status === "running";

  return (
    <article className="group relative overflow-hidden rounded-2xl border border-line bg-surface transition-colors hover:border-line-strong">
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand/50 to-transparent opacity-0 transition-opacity group-hover:opacity-100" />

      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={cn(
                "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/5 bg-gradient-to-br [&>svg]:h-5 [&>svg]:w-5",
                meta.tileClass,
              )}
            >
              <ServerTypeIcon type={server.serverType} />
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold text-ink">{server.name}</h3>
              <p className="mt-0.5 truncate text-[11px] text-muted">
                {meta.label} {server.version} · Port {server.port}
              </p>
            </div>
          </div>
          <ServerStatusBadge status={server.status} />
        </div>

        <div className="mt-5 grid grid-cols-3 divide-x divide-line/70 rounded-xl border border-line/70 bg-canvas/40 py-2.5">
          <div className="flex flex-col items-center gap-0.5 px-2">
            <Users className="h-3.5 w-3.5 text-faint" aria-hidden="true" />
            <span className="text-xs font-semibold text-ink">
              {server.playersOnline}/{server.maxPlayers}
            </span>
            <span className="text-[10px] uppercase tracking-wider text-faint">Players</span>
          </div>
          <div className="flex flex-col items-center gap-0.5 px-2">
            <Cpu className="h-3.5 w-3.5 text-faint" aria-hidden="true" />
            <span className="text-xs font-semibold text-ink">{formatMemory(server.memoryMb)}</span>
            <span className="text-[10px] uppercase tracking-wider text-faint">Memory</span>
          </div>
          <div className="flex flex-col items-center gap-0.5 px-2">
            <Clock className="h-3.5 w-3.5 text-faint" aria-hidden="true" />
            <span className="text-xs font-semibold text-ink">
              {formatRelativeTime(server.createdAt)}
            </span>
            <span className="text-[10px] uppercase tracking-wider text-faint">Created</span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-line/70 px-5 py-3">
        <div className="flex items-center gap-2">
          {isRunning ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onStop(server)}
              disabled={isTransitioning}
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              Stop
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              onClick={() => onStart(server)}
              loading={server.status === "starting"}
              disabled={isTransitioning}
            >
              {server.status !== "starting" ? (
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
              ) : null}
              Start
            </Button>
          )}

          <Link
            to={`/console?server=${server.id}`}
            className={buttonClassName({ variant: "ghost", size: "sm" })}
          >
            <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
            Console
          </Link>
        </div>

        <Button
          variant="ghost"
          size="icon"
          aria-label={`Delete ${server.name}`}
          onClick={() => onDelete(server)}
          className="text-faint hover:bg-danger/10 hover:text-danger"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </article>
  );
}
