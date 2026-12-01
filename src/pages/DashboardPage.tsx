import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleAlert,
  Cpu,
  Globe2,
  HardDrive,
  MemoryStick,
  Play,
  Plus,
  RefreshCw,
  Server,
  Settings2,
  Sparkles,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";

import { ServerStatusBadge } from "@/components/servers/ServerStatusBadge";
import { ServerTypeIcon } from "@/components/servers/ServerTypeIcon";
import { Badge } from "@/components/ui/Badge";
import { buttonClassName } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Progress } from "@/components/ui/Progress";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatCard } from "@/components/ui/StatCard";
import { useServers } from "@/contexts/ServersContext";
import { useSystem } from "@/contexts/SystemContext";
import { SERVER_TYPE_META } from "@/data/serverCatalog";
import { cn, formatMemory, formatRelativeTime } from "@/lib/utils";

function TerminalPreview({ serverName }: { serverName: string }) {
  return (
    <div className="relative w-full max-w-sm overflow-hidden rounded-xl border border-line-strong/60 bg-[#06070a]/90 shadow-2xl">
      <div className="flex items-center gap-1.5 border-b border-line/70 px-3 py-2">
        <span className="h-2 w-2 rounded-full bg-red-400/70" />
        <span className="h-2 w-2 rounded-full bg-amber-400/70" />
        <span className="h-2 w-2 rounded-full bg-emerald-400/70" />
        <span className="ml-2 font-mono text-[10px] text-faint">nyx@localhost</span>
        <Badge variant="success" dot pulse className="ml-auto">
          Online
        </Badge>
      </div>
      <div className="space-y-1.5 p-3 font-mono text-[10.5px] leading-relaxed">
        <p>
          <span className="text-faint">$</span>{" "}
          <span className="text-ink">nyx start {serverName}</span>
        </p>
        <p className="text-emerald-300">✓ Paper 1.21.8 ready in 3.2s</p>
        <p className="text-cyan-300">→ Listening on 0.0.0.0:25565</p>
        <p className="text-muted">→ 6 friends connected</p>
        <p className="text-faint">... waiting for players</p>
        <p className="flex items-center gap-1 text-faint">
          <span className="inline-block h-3 w-1.5 animate-pulse bg-brand/80" />
        </p>
      </div>
    </div>
  );
}

function Hero({ runningCount, serverName }: { runningCount: number; serverName: string }) {
  return (
    <section className="relative overflow-hidden rounded-2xl border border-line bg-surface p-6 sm:p-7">
      <div className="pointer-events-none absolute inset-0 bg-grid opacity-40" />
      <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-brand/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-28 left-1/3 h-56 w-56 rounded-full bg-cyan-500/10 blur-3xl" />

      <div className="relative flex flex-col gap-7 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-xl space-y-4">
          <Badge variant="brand" dot>
            Free forever · No restrictions
          </Badge>
          <h2 className="text-balance text-3xl font-semibold leading-tight tracking-tight text-ink">
            Your worlds. Your rules.
          </h2>
          <p className="max-w-lg text-sm leading-relaxed text-muted">
            Run Paper, Fabric, Forge or NeoForge from your own computer. Install any mod or plugin
            you want, invite your friends, and keep full control.
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Link to="/servers/new" className={buttonClassName({ variant: "gradient" })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create a server
            </Link>
            <Link to="/servers" className={buttonClassName({ variant: "secondary" })}>
              Browse servers
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-[11px] text-faint">
            <span className="flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              No account required
            </span>
            <span className="flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              Unlimited mods & plugins
            </span>
            <span className="flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              {runningCount > 0 ? `${runningCount} online now` : "Ready when you are"}
            </span>
          </div>
        </div>

        <TerminalPreview serverName={serverName} />
      </div>
    </section>
  );
}

function SystemCard() {
  const { systemInfo, loading, error, refresh } = useSystem();
  const usedMemory = systemInfo
    ? Math.max(systemInfo.totalMemoryMb - systemInfo.availableMemoryMb, 0)
    : 0;
  const usedPercent = systemInfo ? Math.round((usedMemory / systemInfo.totalMemoryMb) * 100) : 0;

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="flex-row items-center justify-between">
        <div>
          <CardTitle>System check</CardTitle>
          <p className="mt-1 text-[11px] text-muted">Everything your servers need, locally.</p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          className="rounded-lg p-1.5 text-faint transition-colors hover:bg-white/5 hover:text-ink"
          aria-label="Refresh system information"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
        </button>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-4 pt-4">
        {error ? (
          <div className="flex items-start gap-2 rounded-lg border border-danger/20 bg-danger/5 p-2.5 text-[11px] text-red-300">
            <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1.5 text-muted">
              <Cpu className="h-3.5 w-3.5 text-faint" aria-hidden="true" />
              Java runtime
            </span>
            {loading ? (
              <Skeleton className="h-4 w-20" />
            ) : systemInfo?.javaDetected ? (
              <Badge variant="success" dot>
                Detected
              </Badge>
            ) : (
              <Badge variant="warning" dot>
                Not found
              </Badge>
            )}
          </div>
          <p className="truncate rounded-lg border border-line/70 bg-canvas/40 px-2.5 py-2 font-mono text-[10.5px] text-faint">
            {loading
              ? "Checking for Java…"
              : (systemInfo?.javaVersion ?? "Install Java 21+ or set the path in Settings.")}
          </p>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1.5 text-muted">
              <MemoryStick className="h-3.5 w-3.5 text-faint" aria-hidden="true" />
              Memory
            </span>
            {loading ? (
              <Skeleton className="h-4 w-16" />
            ) : (
              <span className="font-medium text-ink">{usedPercent}% used</span>
            )}
          </div>
          <Progress value={usedPercent} label="System memory usage" />
          <p className="text-[10.5px] text-faint">
            {systemInfo
              ? `${formatMemory(systemInfo.availableMemoryMb)} free of ${formatMemory(
                  systemInfo.totalMemoryMb,
                )} · ${systemInfo.cpuCount} CPU threads`
              : "Reading memory…"}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-line/70 pt-3 text-[11px]">
          <span className="text-muted">Operating system</span>
          <span className="truncate text-right font-medium text-ink">
            {loading ? "…" : (systemInfo?.osName ?? "Unknown")}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-line/70 pt-3 text-[11px]">
          <span className="flex items-center gap-1.5 text-muted">
            <HardDrive className="h-3.5 w-3.5 text-faint" aria-hidden="true" />
            Storage
          </span>
          <span className="max-w-[58%] truncate text-right font-mono text-[10px] text-ink">
            {loading ? "…" : (systemInfo?.serversDirectory ?? "Not configured")}
          </span>
        </div>

        <Link
          to="/settings"
          className="mt-auto flex items-center justify-between rounded-lg border border-line/70 bg-canvas/30 px-3 py-2 text-[11px] text-muted transition-colors hover:border-line-strong hover:text-ink"
        >
          <span className="flex items-center gap-1.5">
            <Settings2 className="h-3.5 w-3.5 text-faint" aria-hidden="true" />
            Runtime settings
          </span>
          <ArrowRight className="h-3 w-3 text-faint" aria-hidden="true" />
        </Link>
      </CardContent>
    </Card>
  );
}

function RecentServers() {
  const { servers, loading } = useServers();
  const recent = servers.slice(0, 3);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <div>
          <CardTitle>Your servers</CardTitle>
          <p className="mt-1 text-[11px] text-muted">Pick up where you left off.</p>
        </div>
        <Link
          to="/servers"
          className="flex items-center gap-1 text-[11px] font-medium text-brand transition-colors hover:text-violet-300"
        >
          View all
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </CardHeader>

      <CardContent className="space-y-2 pt-4">
        {loading ? (
          <>
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </>
        ) : recent.length === 0 ? (
          <EmptyState
            icon={<Server className="h-5 w-5" />}
            title="No servers yet"
            description="Create your first world and it will show up here, ready to start."
            action={
              <Link to="/servers/new" className={buttonClassName({ size: "sm" })}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Create a server
              </Link>
            }
          />
        ) : (
          recent.map((server) => {
            const meta = SERVER_TYPE_META[server.serverType];

            return (
              <Link
                key={server.id}
                to={`/console?server=${server.id}`}
                className="group flex items-center gap-3 rounded-xl border border-line/70 bg-canvas/30 p-3 transition-colors hover:border-line-strong hover:bg-white/[0.02]"
              >
                <div
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/5 bg-gradient-to-br [&>svg]:h-4 [&>svg]:w-4",
                    meta.tileClass,
                  )}
                >
                  <ServerTypeIcon type={server.serverType} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-ink">{server.name}</p>
                  <p className="mt-0.5 text-[10.5px] text-faint">
                    {meta.label} {server.version} · {formatRelativeTime(server.createdAt)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="hidden items-center gap-1 text-[10.5px] text-muted sm:flex">
                    <Users className="h-3 w-3" aria-hidden="true" />
                    {server.playersOnline}/{server.maxPlayers}
                  </span>
                  <ServerStatusBadge status={server.status} />
                </div>
              </Link>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}

function QuickStart() {
  const steps = [
    {
      icon: Sparkles,
      title: "Create a world",
      description: "Choose Paper, Fabric, Forge or NeoForge and pick a version.",
      to: "/servers/new",
      action: "Start setup",
    },
    {
      icon: Play,
      title: "Launch the server",
      description: "NyxFriends downloads the jar and starts it with your memory settings.",
      to: "/servers",
      action: "Open servers",
    },
    {
      icon: Globe2,
      title: "Invite your friends",
      description: "Share your address once tunneling is configured in Settings.",
      to: "/settings",
      action: "Network settings",
    },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Quick start</CardTitle>
        <p className="mt-1 text-[11px] text-muted">From zero to friends online in three steps.</p>
      </CardHeader>
      <CardContent className="space-y-1 pt-3">
        {steps.map((step, index) => {
          const Icon = step.icon;

          return (
            <Link
              key={step.title}
              to={step.to}
              className="group flex gap-3 rounded-xl p-2.5 transition-colors hover:bg-white/[0.03]"
            >
              <div className="relative flex flex-col items-center">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface-2 text-brand transition-colors group-hover:border-brand/30">
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
                {index < steps.length - 1 ? (
                  <span className="mt-1 h-full w-px flex-1 bg-line" />
                ) : null}
              </div>
              <div className="min-w-0 flex-1 pb-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-ink">{step.title}</p>
                  <span className="text-[10px] font-medium text-brand opacity-0 transition-opacity group-hover:opacity-100">
                    {step.action}
                  </span>
                </div>
                <p className="mt-0.5 text-[10.5px] leading-relaxed text-faint">
                  {step.description}
                </p>
              </div>
            </Link>
          );
        })}
      </CardContent>
    </Card>
  );
}

export function DashboardPage() {
  const { servers, loading } = useServers();
  const { systemInfo } = useSystem();

  const running = servers.filter((server) => server.status === "running");
  const playersOnline = servers.reduce((total, server) => total + server.playersOnline, 0);
  const allocatedMemory = running.reduce((total, server) => total + server.memoryMb, 0);
  const featuredServer = running[0] ?? servers[0];

  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title="Welcome back"
        description="A quiet control room for every world you host. Nothing leaves this computer unless you invite it."
      />

      <div className="grid gap-4 xl:grid-cols-[1.65fr_1fr]">
        <Hero
          runningCount={running.length}
          serverName={
            featuredServer ? featuredServer.name.toLowerCase().replace(/\s+/g, "-") : "aurora-smp"
          }
        />
        <SystemCard />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Servers"
          value={loading ? "—" : servers.length}
          hint={`${running.length} online · ${servers.length - running.length} offline`}
          icon={<Server />}
          accent="brand"
        />
        <StatCard
          label="Players online"
          value={loading ? "—" : playersOnline}
          hint="Across all running worlds"
          icon={<Users />}
          accent="cyan"
        />
        <StatCard
          label="Active processes"
          value={loading ? "—" : running.length}
          hint={running.length === 0 ? "Nothing is running right now" : "Managed by NyxFriends"}
          icon={<Activity />}
          accent="emerald"
        />
        <StatCard
          label="Allocated memory"
          value={loading ? "—" : formatMemory(allocatedMemory)}
          hint={
            systemInfo
              ? `of ${formatMemory(systemInfo.totalMemoryMb)} on this PC`
              : "Across running servers"
          }
          icon={<MemoryStick />}
          accent="amber"
        />
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-[1.65fr_1fr]">
        <RecentServers />
        <QuickStart />
      </div>
    </>
  );
}
