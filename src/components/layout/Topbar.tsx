import { Menu, Plus, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";

import { Badge } from "@/components/ui/Badge";
import { buttonClassName } from "@/components/ui/Button";
import { usingPreviewData } from "@/lib/api";

export function Topbar({ onOpenMenu }: { onOpenMenu: () => void }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-canvas/80 backdrop-blur-xl">
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMenu}
            className="rounded-lg border border-line bg-surface p-2 text-muted transition-colors hover:text-ink lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="hidden items-center gap-2 text-[11px] text-faint sm:flex">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            <span>Private by design — your world stays on your PC</span>
          </div>

          {usingPreviewData ? (
            <Badge variant="warning" dot className="sm:hidden">
              Preview
            </Badge>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          {usingPreviewData ? (
            <Badge variant="warning" dot className="hidden sm:inline-flex">
              Preview mode
            </Badge>
          ) : (
            <Badge variant="success" dot pulse className="hidden sm:inline-flex">
              Backend connected
            </Badge>
          )}

          <Link to="/servers/new" className={buttonClassName({ variant: "secondary", size: "sm" })}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New server
          </Link>
        </div>
      </div>
    </header>
  );
}
