import type { ServerType } from "@/types";

export interface SoftwareOption {
  type: ServerType;
  name: string;
  category: "Plugins" | "Mods" | "Vanilla";
  tagline: string;
  description: string;
  defaultMemoryMb: number;
  recommended?: boolean;
  versions: string[];
}

/**
 * Static catalogue used by the create-server flow.
 *
 * TODO(backend): replace the hard-coded version lists with the version
 * resolver command (Paper API, Fabric meta, Forge/NeoForge promotions).
 */
export const SOFTWARE_OPTIONS: SoftwareOption[] = [
  {
    type: "paper",
    name: "Paper",
    category: "Plugins",
    tagline: "The standard for plugin servers",
    description: "High-performance Spigot fork with the full Bukkit and Paper plugin ecosystem.",
    defaultMemoryMb: 4096,
    recommended: true,
    versions: ["1.21.8", "1.21.7", "1.21.4", "1.20.6", "1.20.4", "1.19.4"],
  },
  {
    type: "fabric",
    name: "Fabric",
    category: "Mods",
    tagline: "Lightweight and modern",
    description:
      "Fast updates and a huge mod library. Great for performance and client-friendly modpacks.",
    defaultMemoryMb: 4096,
    versions: ["1.21.8", "1.21.4", "1.20.1", "1.19.2"],
  },
  {
    type: "neoforge",
    name: "NeoForge",
    category: "Mods",
    tagline: "The modern Forge successor",
    description: "Actively maintained fork of Forge with strong support for large modpacks.",
    defaultMemoryMb: 6144,
    versions: ["1.21.8", "1.21.4", "1.20.6", "1.20.1"],
  },
  {
    type: "forge",
    name: "Forge",
    category: "Mods",
    tagline: "The classic modding platform",
    description: "Maximum compatibility with older modpacks and long-running community favourites.",
    defaultMemoryMb: 6144,
    versions: ["1.20.1", "1.19.2", "1.18.2", "1.16.5"],
  },
  {
    type: "vanilla",
    name: "Vanilla",
    category: "Vanilla",
    tagline: "Pure Minecraft",
    description: "The official Mojang server. No plugins, no mods, exactly as intended.",
    defaultMemoryMb: 2048,
    versions: ["1.21.8", "1.21.4", "1.20.6", "1.20.1"],
  },
];

export const SERVER_TYPE_META: Record<
  ServerType,
  { label: string; category: string; badgeClass: string; tileClass: string }
> = {
  paper: {
    label: "Paper",
    category: "Plugins",
    badgeClass: "border-violet-400/20 bg-violet-500/10 text-violet-200",
    tileClass: "from-violet-500/25 to-violet-500/5 text-violet-200",
  },
  fabric: {
    label: "Fabric",
    category: "Mods",
    badgeClass: "border-cyan-400/20 bg-cyan-500/10 text-cyan-200",
    tileClass: "from-cyan-500/25 to-cyan-500/5 text-cyan-200",
  },
  forge: {
    label: "Forge",
    category: "Mods",
    badgeClass: "border-orange-400/20 bg-orange-500/10 text-orange-200",
    tileClass: "from-orange-500/25 to-orange-500/5 text-orange-200",
  },
  neoforge: {
    label: "NeoForge",
    category: "Mods",
    badgeClass: "border-emerald-400/20 bg-emerald-500/10 text-emerald-200",
    tileClass: "from-emerald-500/25 to-emerald-500/5 text-emerald-200",
  },
  vanilla: {
    label: "Vanilla",
    category: "Vanilla",
    badgeClass: "border-slate-400/20 bg-slate-500/10 text-slate-200",
    tileClass: "from-slate-400/20 to-slate-400/5 text-slate-200",
  },
};

export function softwareFor(type: ServerType): SoftwareOption {
  return SOFTWARE_OPTIONS.find((option) => option.type === type) ?? SOFTWARE_OPTIONS[0];
}
