import { Box, Flame, Gem, Layers, ScrollText, type LucideIcon } from "lucide-react";

import type { ServerType } from "@/types";

const icons: Record<ServerType, LucideIcon> = {
  paper: ScrollText,
  fabric: Layers,
  forge: Flame,
  neoforge: Gem,
  vanilla: Box,
};

export function ServerTypeIcon({ type, className }: { type: ServerType; className?: string }) {
  const Icon = icons[type];
  return <Icon className={className} aria-hidden="true" />;
}
