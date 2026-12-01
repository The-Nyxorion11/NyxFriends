import {
  ArrowLeft,
  Check,
  Cpu,
  Download,
  Globe2,
  MemoryStick,
  Server,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";

import { ServerTypeIcon } from "@/components/servers/ServerTypeIcon";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClassName } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { PageHeader } from "@/components/ui/PageHeader";
import { Select } from "@/components/ui/Select";
import { useServers } from "@/contexts/ServersContext";
import { useSystem } from "@/contexts/SystemContext";
import { useToast } from "@/contexts/ToastContext";
import { SERVER_TYPE_META, SOFTWARE_OPTIONS, softwareFor } from "@/data/serverCatalog";
import { normalizeError } from "@/lib/errors";
import { openExternal } from "@/lib/platform";
import { cn, formatMemory } from "@/lib/utils";
import type { ServerType } from "@/types";

interface FormErrors {
  name?: string;
  port?: string;
  maxPlayers?: string;
  eula?: string;
}

function Section({
  step,
  title,
  description,
  children,
}: {
  step: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <div className="mb-5 flex gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-brand/20 bg-brand/10 font-mono text-[10px] font-semibold text-brand">
          {step}
        </span>
        <div>
          <h2 className="text-sm font-semibold text-ink">{title}</h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function SummaryRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-[11px]">
      <span className="text-muted">{label}</span>
      <span className="text-right font-medium text-ink">{value}</span>
    </div>
  );
}

export function CreateServerPage() {
  const { createServer } = useServers();
  const { systemInfo } = useSystem();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [serverType, setServerType] = useState<ServerType>("paper");
  const [version, setVersion] = useState(softwareFor("paper").versions[0]);
  const [memoryMb, setMemoryMb] = useState(softwareFor("paper").defaultMemoryMb);
  const [port, setPort] = useState(25565);
  const [maxPlayers, setMaxPlayers] = useState(20);
  const [acceptEula, setAcceptEula] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const software = softwareFor(serverType);
  const meta = SERVER_TYPE_META[serverType];

  const maxMemoryMb = useMemo(() => {
    const total = systemInfo?.totalMemoryMb ?? 16_384;
    return Math.min(32_768, Math.max(1024, Math.floor((total - 1024) / 512) * 512));
  }, [systemInfo]);

  const effectiveMemoryMb = Math.min(memoryMb, maxMemoryMb);

  function selectSoftware(next: ServerType) {
    const option = softwareFor(next);
    setServerType(next);
    setVersion(option.versions[0]);
    setMemoryMb(Math.min(option.defaultMemoryMb, maxMemoryMb));
  }

  function validate(): boolean {
    const next: FormErrors = {};

    if (!name.trim()) next.name = "Give your server a name.";
    else if (name.trim().length > 48) next.name = "Keep the name under 48 characters.";

    if (!Number.isInteger(port) || port < 1024 || port > 65_535) {
      next.port = "Use a port between 1024 and 65535.";
    }

    if (!Number.isInteger(maxPlayers) || maxPlayers < 1 || maxPlayers > 1000) {
      next.maxPlayers = "Allow between 1 and 1000 players.";
    }

    if (!acceptEula) next.eula = "The Minecraft EULA must be accepted to continue.";

    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validate()) {
      toast({
        title: "A few details are missing",
        description: "Check the highlighted fields and try again.",
        variant: "error",
      });
      return;
    }

    setSubmitting(true);
    try {
      const server = await createServer({
        name: name.trim(),
        serverType,
        version,
        memoryMb: effectiveMemoryMb,
        port,
        maxPlayers,
        acceptEula,
      });

      toast({
        title: `${server.name} is ready`,
        description: "Start it from the Servers page to download the jar and launch the world.",
        variant: "success",
      });
      navigate("/servers");
    } catch (caught) {
      toast({
        title: "Could not create server",
        description: normalizeError(caught).message,
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="New server"
        title="Create a server"
        description="Pick your software, set your resources, and NyxFriends handles the rest locally."
        actions={
          <Link to="/servers" className={buttonClassName({ variant: "ghost", size: "sm" })}>
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to servers
          </Link>
        }
      />

      <form onSubmit={handleSubmit} className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <Section
            step="01"
            title="Identity"
            description="A name your friends will recognise in the server list."
          >
            <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
              <Field
                label="Server name"
                htmlFor="server-name"
                error={errors.name}
                hint="You can rename it later without touching the world files."
              >
                <Input
                  id="server-name"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    setErrors((current) => ({ ...current, name: undefined }));
                  }}
                  placeholder="e.g. Aurora SMP"
                  autoFocus
                  maxLength={48}
                  aria-invalid={Boolean(errors.name)}
                />
              </Field>

              <Field
                label="Max players"
                htmlFor="max-players"
                error={errors.maxPlayers}
                hint="Slots, not a hard limit on friends."
              >
                <Input
                  id="max-players"
                  type="number"
                  min={1}
                  max={1000}
                  value={maxPlayers}
                  onChange={(event) => {
                    setMaxPlayers(Number(event.target.value));
                    setErrors((current) => ({ ...current, maxPlayers: undefined }));
                  }}
                  aria-invalid={Boolean(errors.maxPlayers)}
                />
              </Field>
            </div>
          </Section>

          <Section
            step="02"
            title="Server software"
            description="Choose the loader that matches the mods or plugins you want to run."
          >
            <div className="grid gap-2 sm:grid-cols-2">
              {SOFTWARE_OPTIONS.map((option) => {
                const selected = option.type === serverType;
                const optionMeta = SERVER_TYPE_META[option.type];

                return (
                  <button
                    key={option.type}
                    type="button"
                    onClick={() => selectSoftware(option.type)}
                    className={cn(
                      "relative rounded-xl border p-3 text-left transition-all",
                      selected
                        ? "border-brand/50 bg-brand/[0.06] ring-1 ring-brand/30"
                        : "border-line bg-canvas/30 hover:border-line-strong hover:bg-white/[0.02]",
                    )}
                  >
                    <div className="flex items-start gap-2.5">
                      <div
                        className={cn(
                          "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/5 bg-gradient-to-br [&>svg]:h-4 [&>svg]:w-4",
                          optionMeta.tileClass,
                        )}
                      >
                        <ServerTypeIcon type={option.type} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-ink">{option.name}</span>
                          <Badge
                            variant="outline"
                            className="px-1.5 py-0 text-[9px] uppercase tracking-wider"
                          >
                            {option.category}
                          </Badge>
                          {option.recommended ? (
                            <Badge variant="brand" className="px-1.5 py-0 text-[9px]">
                              Recommended
                            </Badge>
                          ) : null}
                        </div>
                        <p className="mt-1 text-[10.5px] leading-relaxed text-muted">
                          {option.tagline}
                        </p>
                      </div>

                      <span
                        className={cn(
                          "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors",
                          selected
                            ? "border-brand bg-brand text-white"
                            : "border-line-strong text-transparent",
                        )}
                      >
                        <Check className="h-2.5 w-2.5" aria-hidden="true" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-[10.5px] leading-relaxed text-faint">
              Version lists are placeholders for now. The backend version resolver will replace them
              with live Paper, Fabric, Forge and NeoForge metadata.
            </p>
          </Section>

          <Section
            step="03"
            title="Version & network"
            description="Minecraft version and the local port friends will connect through."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Minecraft version"
                htmlFor="minecraft-version"
                hint={`Latest available for ${software.name}.`}
              >
                <Select
                  id="minecraft-version"
                  value={version}
                  onChange={(event) => setVersion(event.target.value)}
                >
                  {software.versions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field
                label="Server port"
                htmlFor="server-port"
                error={errors.port}
                hint="25565 is the default Minecraft port."
              >
                <Input
                  id="server-port"
                  type="number"
                  min={1024}
                  max={65_535}
                  value={port}
                  onChange={(event) => {
                    setPort(Number(event.target.value));
                    setErrors((current) => ({ ...current, port: undefined }));
                  }}
                  aria-invalid={Boolean(errors.port)}
                />
              </Field>
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-lg border border-cyan-400/15 bg-cyan-400/[0.04] p-3 text-[10.5px] leading-relaxed text-cyan-100/70">
              <Globe2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
              <span>
                Friends on the same network can use your local IP. For internet play, configure a
                tunnel in Settings — automatic public addresses are on the roadmap.
              </span>
            </div>
          </Section>

          <Section
            step="04"
            title="Resources & agreement"
            description="Memory is the main lever for modpacks. Leave headroom for your desktop."
          >
            <div className="space-y-3">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-[11px] font-medium text-ink">Allocated memory</p>
                  <p className="mt-0.5 text-[10.5px] text-faint">
                    {systemInfo
                      ? `${formatMemory(systemInfo.totalMemoryMb)} detected · ${formatMemory(
                          maxMemoryMb,
                        )} maximum recommended`
                      : "Detecting system memory…"}
                  </p>
                </div>
                <p className="font-mono text-lg font-semibold text-ink">
                  {formatMemory(effectiveMemoryMb)}
                </p>
              </div>

              <input
                type="range"
                min={1024}
                max={maxMemoryMb}
                step={512}
                value={effectiveMemoryMb}
                onChange={(event) => setMemoryMb(Number(event.target.value))}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-brand"
                aria-label="Allocated memory"
              />

              <div className="flex justify-between font-mono text-[9.5px] text-faint">
                <span>1 GB</span>
                <span>{formatMemory(maxMemoryMb)}</span>
              </div>
            </div>

            <div className="mt-5 space-y-2">
              <label
                htmlFor="accept-eula"
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors",
                  errors.eula
                    ? "border-danger/40 bg-danger/[0.04]"
                    : "border-line bg-canvas/30 hover:border-line-strong",
                )}
              >
                <input
                  id="accept-eula"
                  type="checkbox"
                  checked={acceptEula}
                  onChange={(event) => {
                    setAcceptEula(event.target.checked);
                    setErrors((current) => ({ ...current, eula: undefined }));
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-line-strong bg-canvas accent-brand"
                />
                <span className="text-[11px] leading-relaxed text-muted">
                  I accept the{" "}
                  <button
                    type="button"
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      void openExternal("https://aka.ms/MinecraftEULA");
                    }}
                    className="font-medium text-brand underline decoration-brand/40 underline-offset-2 hover:text-violet-300"
                  >
                    Minecraft End User License Agreement
                  </button>
                  . NyxFriends stores the world and server files on this computer.
                </span>
              </label>
              {errors.eula ? <p className="text-[11px] text-red-300">{errors.eula}</p> : null}
            </div>
          </Section>
        </div>

        <aside className="xl:sticky xl:top-24 xl:self-start">
          <div className="overflow-hidden rounded-2xl border border-line bg-surface">
            <div className="relative border-b border-line/70 p-5">
              <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-brand/10 blur-2xl" />
              <div className="relative flex items-center gap-3">
                <div
                  className={cn(
                    "flex h-11 w-11 items-center justify-center rounded-xl border border-white/5 bg-gradient-to-br [&>svg]:h-5 [&>svg]:w-5",
                    meta.tileClass,
                  )}
                >
                  <ServerTypeIcon type={serverType} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">
                    {name.trim() || "Untitled server"}
                  </p>
                  <p className="text-[10.5px] text-faint">
                    {meta.label} · {meta.category}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3 p-5">
              <SummaryRow label="Software" value={software.name} />
              <SummaryRow label="Version" value={version} />
              <SummaryRow
                label="Memory"
                value={
                  <span className="flex items-center gap-1.5">
                    <MemoryStick className="h-3 w-3 text-faint" aria-hidden="true" />
                    {formatMemory(effectiveMemoryMb)}
                  </span>
                }
              />
              <SummaryRow
                label="Port"
                value={
                  <span className="flex items-center gap-1.5">
                    <Globe2 className="h-3 w-3 text-faint" aria-hidden="true" />
                    {port}
                  </span>
                }
              />
              <SummaryRow
                label="Max players"
                value={
                  <span className="flex items-center gap-1.5">
                    <Users className="h-3 w-3 text-faint" aria-hidden="true" />
                    {maxPlayers}
                  </span>
                }
              />
              <SummaryRow
                label="CPU threads"
                value={
                  <span className="flex items-center gap-1.5">
                    <Cpu className="h-3 w-3 text-faint" aria-hidden="true" />
                    {systemInfo?.cpuCount ?? "—"}
                  </span>
                }
              />

              <div className="border-t border-line/70 pt-4">
                <Button
                  type="submit"
                  variant="gradient"
                  size="lg"
                  loading={submitting}
                  className="w-full"
                >
                  <Server className="h-4 w-4" aria-hidden="true" />
                  Create server
                </Button>
                <p className="mt-2.5 flex items-center justify-center gap-1.5 text-center text-[10px] text-faint">
                  <Download className="h-3 w-3" aria-hidden="true" />
                  The jar downloads on first launch
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2 border-t border-line/70 bg-canvas/30 p-4 text-[10px] leading-relaxed text-faint">
              <ShieldCheck
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400"
                aria-hidden="true"
              />
              No account, no telemetry, no hidden limits. Your world files stay on this computer.
            </div>
          </div>
        </aside>
      </form>
    </>
  );
}
