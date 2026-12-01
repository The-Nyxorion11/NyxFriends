import {
  BookOpen,
  CircleAlert,
  Coffee,
  ExternalLink,
  FolderOpen,
  Globe2,
  HardDrive,
  Info,
  MemoryStick,
  Monitor,
  RefreshCw,
  Save,
  Server,
  Settings2,
  ShieldCheck,
} from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { PageHeader } from "@/components/ui/PageHeader";
import { Select } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { Switch } from "@/components/ui/Switch";
import { useSystem } from "@/contexts/SystemContext";
import { useToast } from "@/contexts/ToastContext";
import { api } from "@/lib/api";
import { normalizeError } from "@/lib/errors";
import { openExternal, pickDirectory, pickJavaExecutable, revealPath } from "@/lib/platform";
import { formatMemory } from "@/lib/utils";
import type { AppSettings, TunnelProvider } from "@/types";

const MEMORY_OPTIONS = [2048, 3072, 4096, 6144, 8192, 12_288, 16_384];

const tunnelLabels: Record<TunnelProvider, string> = {
  none: "No tunnel (local network only)",
  playit: "Playit.gg",
  ngrok: "ngrok",
  custom: "Custom tunnel",
};

function SettingsSection({
  icon,
  title,
  description,
  children,
  footer,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-2 text-brand [&>svg]:h-4 [&>svg]:w-4">
          {icon}
        </div>
        <div>
          <CardTitle>{title}</CardTitle>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">{description}</p>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">{children}</CardContent>
      {footer ? <div className="border-t border-line/70 px-5 py-3">{footer}</div> : null}
    </Card>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onCheckedChange,
  disabled,
}: {
  label: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="space-y-0.5">
        <p className="text-[11.5px] font-medium text-ink">{label}</p>
        <p className="text-[10.5px] leading-relaxed text-faint">{description}</p>
      </div>
      <Switch
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        aria-label={label}
      />
    </div>
  );
}

function LinkRow({ label, href }: { label: string; href: string }) {
  return (
    <button
      type="button"
      onClick={() => void openExternal(href)}
      className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-[11px] text-muted transition-colors hover:bg-white/[0.03] hover:text-ink"
    >
      {label}
      <ExternalLink className="h-3 w-3 text-faint" aria-hidden="true" />
    </button>
  );
}

export function SettingsPage() {
  const { systemInfo, appInfo } = useSystem();
  const { toast } = useToast();

  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [savedSettings, setSavedSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const loaded = await api.getSettings();
      setSettings(loaded);
      setSavedSettings(loaded);
    } catch (caught) {
      setError(normalizeError(caught).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function update<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
    setSettings((current) => (current ? { ...current, [key]: value } : current));
  }

  async function handleSave() {
    if (!settings) return;

    setSaving(true);
    try {
      const saved = await api.saveSettings(settings);
      setSettings(saved);
      setSavedSettings(saved);
      toast({ title: "Settings saved", variant: "success" });
    } catch (caught) {
      toast({
        title: "Could not save settings",
        description: normalizeError(caught).message,
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  async function browseJava() {
    const path = await pickJavaExecutable();
    if (path) update("javaPath", path);
  }

  async function browseServersDirectory() {
    const path = await pickDirectory("Select where NyxFriends stores server files");
    if (path) update("serversDirectory", path);
  }

  const dirty =
    settings !== null &&
    savedSettings !== null &&
    JSON.stringify(settings) !== JSON.stringify(savedSettings);

  if (loading) {
    return (
      <>
        <PageHeader eyebrow="Preferences" title="Settings" description="Loading preferences…" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      </>
    );
  }

  if (!settings || error) {
    return (
      <>
        <PageHeader eyebrow="Preferences" title="Settings" />
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-danger/20 bg-danger/5 p-5">
          <div className="flex items-center gap-2 text-sm text-red-300">
            <CircleAlert className="h-4 w-4" aria-hidden="true" />
            {error ?? "Settings are unavailable."}
          </div>
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Try again
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Preferences"
        title="Settings"
        description="Tune the local runtime, networking and defaults for every server you create."
        actions={
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSettings(savedSettings)}
              disabled={!dirty || saving}
            >
              Reset
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => void handleSave()}
              loading={saving}
              disabled={!dirty}
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Save changes
            </Button>
          </>
        }
      />

      <div className="mb-5 flex items-start gap-2 rounded-xl border border-cyan-400/15 bg-cyan-400/[0.04] p-3 text-[10.5px] leading-relaxed text-cyan-100/70">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
        <span>
          Backend scaffold note: the Rust side currently keeps settings and servers in memory.
          Persistence to disk is the next backend milestone, so values reset when the app restarts.
        </span>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <SettingsSection
          icon={<Settings2 />}
          title="General"
          description="Desktop behaviour and update checks."
        >
          <ToggleRow
            label="Check for updates"
            description="Look for new NyxFriends releases when the app starts."
            checked={settings.checkUpdates}
            onCheckedChange={(value) => update("checkUpdates", value)}
          />
          <ToggleRow
            label="Launch on startup"
            description="Open NyxFriends when you sign in to this computer."
            checked={settings.launchOnStartup}
            onCheckedChange={(value) => update("launchOnStartup", value)}
          />
          <ToggleRow
            label="Minimize to tray"
            description="Keep running servers alive in the system tray when the window closes."
            checked={settings.minimizeToTray}
            onCheckedChange={(value) => update("minimizeToTray", value)}
          />
        </SettingsSection>

        <SettingsSection
          icon={<Coffee />}
          title="Java runtime"
          description="Minecraft servers run on Java. NyxFriends uses the path below."
          footer={
            <div className="flex items-center justify-between gap-2 text-[10px]">
              <span className="text-faint">Detected on this computer</span>
              {systemInfo?.javaDetected ? (
                <Badge variant="success" dot>
                  Java found
                </Badge>
              ) : (
                <Badge variant="warning" dot>
                  Not detected
                </Badge>
              )}
            </div>
          }
        >
          <Field
            label="Java executable"
            htmlFor="java-path"
            hint="Use the full path to the java binary, or leave “java” to use your PATH."
          >
            <div className="flex gap-2">
              <Input
                id="java-path"
                value={settings.javaPath}
                onChange={(event) => update("javaPath", event.target.value)}
                placeholder="java"
                className="font-mono text-xs"
              />
              <Button type="button" variant="secondary" size="md" onClick={() => void browseJava()}>
                Browse
              </Button>
            </div>
          </Field>

          <div className="rounded-lg border border-line/70 bg-canvas/40 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-faint">
              Version
            </p>
            <p className="mt-1 break-words font-mono text-[10.5px] leading-relaxed text-muted">
              {systemInfo?.javaVersion ?? "Java was not found. Install Java 21+ or choose a path."}
            </p>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-line/70 bg-canvas/30 p-3 text-[10px] leading-relaxed text-faint">
            <ShieldCheck
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400"
              aria-hidden="true"
            />
            Java 21 or newer is recommended for Minecraft 1.20.5+ and modern mod loaders.
          </div>
        </SettingsSection>

        <SettingsSection
          icon={<MemoryStick />}
          title="Server defaults"
          description="Pre-filled values for new servers. You can override them per server."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Default memory"
              htmlFor="default-memory"
              hint="Keep some headroom for the OS."
            >
              <Select
                id="default-memory"
                value={settings.defaultMemoryMb}
                onChange={(event) => update("defaultMemoryMb", Number(event.target.value))}
              >
                {MEMORY_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {formatMemory(value)}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Default port" htmlFor="default-port" hint="25565 is Minecraft's default.">
              <Input
                id="default-port"
                type="number"
                min={1024}
                max={65_535}
                value={settings.defaultPort}
                onChange={(event) => update("defaultPort", Number(event.target.value))}
              />
            </Field>
          </div>

          <ToggleRow
            label="Pre-accept the Minecraft EULA"
            description="Skip the EULA checkbox for servers you create on this machine."
            checked={settings.acceptEula}
            onCheckedChange={(value) => update("acceptEula", value)}
          />
        </SettingsSection>

        <SettingsSection
          icon={<Globe2 />}
          title="Networking"
          description="How friends reach your server. Tunnels are managed by the backend."
        >
          <Field
            label="Tunnel provider"
            htmlFor="tunnel-provider"
            hint="Playit.gg and ngrok support will be wired to the backend process manager."
          >
            <Select
              id="tunnel-provider"
              value={settings.tunnelProvider}
              onChange={(event) => update("tunnelProvider", event.target.value as TunnelProvider)}
            >
              {(Object.keys(tunnelLabels) as TunnelProvider[]).map((provider) => (
                <option key={provider} value={provider}>
                  {tunnelLabels[provider]}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Public address"
            htmlFor="public-address"
            hint="Shown to friends once a tunnel is running."
          >
            <Input
              id="public-address"
              value={settings.publicAddress ?? ""}
              onChange={(event) => update("publicAddress", event.target.value || null)}
              placeholder="play.example.com:25565"
              disabled={settings.tunnelProvider === "none"}
              className="font-mono text-xs"
            />
          </Field>

          <div className="flex items-start gap-2 rounded-lg border border-amber-400/15 bg-amber-400/[0.04] p-3 text-[10px] leading-relaxed text-amber-100/70">
            <Server className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
            Opening a port manually works too, but a tunnel avoids router configuration and hides
            your home IP.
          </div>
        </SettingsSection>

        <SettingsSection
          icon={<HardDrive />}
          title="Storage"
          description="Where worlds, jars and server configuration live."
          footer={
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-faint">
                Backups will live beside each server folder.
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void revealPath(settings.serversDirectory)}
              >
                <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                Open folder
              </Button>
            </div>
          }
        >
          <Field label="Servers directory" htmlFor="servers-directory">
            <div className="flex gap-2">
              <Input
                id="servers-directory"
                value={settings.serversDirectory}
                onChange={(event) => update("serversDirectory", event.target.value)}
                className="font-mono text-xs"
              />
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => void browseServersDirectory()}
              >
                Choose
              </Button>
            </div>
          </Field>

          <div className="rounded-lg border border-line/70 bg-canvas/40 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-faint">
              Layout
            </p>
            <pre className="mt-1.5 overflow-x-auto font-mono text-[10px] leading-relaxed text-muted">{`servers/
  aurora-smp/
    server.jar
    eula.txt
    server.properties
    world/`}</pre>
          </div>
        </SettingsSection>

        <SettingsSection
          icon={<Monitor />}
          title="About"
          description="Version information and useful references."
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-line/70 bg-canvas/40 p-3">
              <p className="text-[9.5px] uppercase tracking-[0.14em] text-faint">NyxFriends</p>
              <p className="mt-1 font-mono text-xs text-ink">v{appInfo?.version ?? "0.1.0"}</p>
            </div>
            <div className="rounded-lg border border-line/70 bg-canvas/40 p-3">
              <p className="text-[9.5px] uppercase tracking-[0.14em] text-faint">Tauri</p>
              <p className="mt-1 font-mono text-xs text-ink">v{appInfo?.tauriVersion ?? "2.12"}</p>
            </div>
            <div className="rounded-lg border border-line/70 bg-canvas/40 p-3">
              <p className="text-[9.5px] uppercase tracking-[0.14em] text-faint">Platform</p>
              <p className="mt-1 font-mono text-xs text-ink">
                {appInfo?.platform ?? "—"} / {appInfo?.arch ?? "—"}
              </p>
            </div>
            <div className="rounded-lg border border-line/70 bg-canvas/40 p-3">
              <p className="text-[9.5px] uppercase tracking-[0.14em] text-faint">Build</p>
              <p className="mt-1 font-mono text-xs text-ink">
                {appInfo?.debug ? "development" : "release"}
              </p>
            </div>
          </div>

          <div className="space-y-0.5 border-t border-line/70 pt-2">
            <LinkRow
              label="Minecraft End User License Agreement"
              href="https://aka.ms/MinecraftEULA"
            />
            <LinkRow label="Paper documentation" href="https://docs.papermc.io/" />
            <LinkRow label="Fabric documentation" href="https://docs.fabricmc.net/" />
            <LinkRow label="NeoForge documentation" href="https://docs.neoforged.net/" />
            <LinkRow label="Tauri documentation" href="https://v2.tauri.app/" />
          </div>

          <p className="flex items-center gap-1.5 text-[10px] text-faint">
            <BookOpen className="h-3 w-3" aria-hidden="true" />
            Built with Rust, Tauri, React and Tailwind CSS.
          </p>
        </SettingsSection>
      </div>
    </>
  );
}
