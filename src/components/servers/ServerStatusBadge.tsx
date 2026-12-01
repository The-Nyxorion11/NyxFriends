import { Badge } from "@/components/ui/Badge";
import type { ServerStatus } from "@/types";

const statusMeta: Record<
  ServerStatus,
  { label: string; variant: "success" | "warning" | "danger" | "neutral"; pulse: boolean }
> = {
  running: { label: "Online", variant: "success", pulse: true },
  starting: { label: "Starting", variant: "warning", pulse: true },
  stopping: { label: "Stopping", variant: "warning", pulse: true },
  stopped: { label: "Offline", variant: "neutral", pulse: false },
  crashed: { label: "Crashed", variant: "danger", pulse: false },
};

export function ServerStatusBadge({ status }: { status: ServerStatus }) {
  const meta = statusMeta[status];

  return (
    <Badge variant={meta.variant} dot pulse={meta.pulse}>
      {meta.label}
    </Badge>
  );
}
