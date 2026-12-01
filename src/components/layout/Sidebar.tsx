import {
  LayoutDashboard,
  Puzzle,
  Server,
  Settings,
  Terminal,
  X,
  type LucideIcon,
} from "lucide-react";
import { NavLink } from "react-router-dom";

import { Badge } from "@/components/ui/Badge";
import { buttonClassName } from "@/components/ui/Button";
import { useSystem } from "@/contexts/SystemContext";
import { usingPreviewData } from "@/lib/api";
import { cn } from "@/lib/utils";

interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  end?: boolean;
  badge?: string;
}

const primaryNav: NavItem[] = [
  { label: "Overview", to: "/", icon: LayoutDashboard, end: true },
  { label: "Servers", to: "/servers", icon: Server },
  { label: "Console", to: "/console", icon: Terminal },
];

const secondaryNav: NavItem[] = [
  { label: "Mods", to: "/mods", icon: Puzzle, badge: "Soon" },
  { label: "Settings", to: "/settings", icon: Settings },
];

function SidebarLink({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const Icon = item.icon;

  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          "group relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors",
          isActive
            ? "bg-white/[0.06] text-ink"
            : "text-muted hover:bg-white/[0.035] hover:text-ink",
        )
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={cn(
              "absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-gradient-to-b from-brand to-accent transition-opacity",
              isActive ? "opacity-100" : "opacity-0",
            )}
          />
          <Icon
            className={cn(
              "h-4 w-4 transition-colors",
              isActive ? "text-brand" : "text-faint group-hover:text-muted",
            )}
            aria-hidden="true"
          />
          <span className="flex-1">{item.label}</span>
          {item.badge ? (
            <Badge variant="outline" className="px-1.5 py-0 text-[9px] uppercase tracking-wider">
              {item.badge}
            </Badge>
          ) : null}
        </>
      )}
    </NavLink>
  );
}

export function Sidebar({ mobileOpen, onClose }: { mobileOpen: boolean; onClose: () => void }) {
  const { appInfo } = useSystem();

  return (
    <>
      <div
        className={cn(
          "fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity lg:hidden",
          mobileOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col border-r border-line bg-canvas/95 transition-transform duration-200 lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-16 items-center justify-between gap-3 border-b border-line/70 px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <img src="/favicon.svg" alt="" className="h-9 w-9 shrink-0 rounded-xl" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-tight text-ink">NyxFriends</p>
              <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-faint">
                Local host
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-faint transition-colors hover:bg-white/5 hover:text-ink lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-3">
          <NavLink
            to="/servers/new"
            onClick={onClose}
            className={buttonClassName({
              variant: "gradient",
              size: "md",
              className: "w-full",
            })}
          >
            <span className="text-base leading-none">+</span>
            New server
          </NavLink>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
          <div className="space-y-1">
            <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-faint">
              Workspace
            </p>
            {primaryNav.map((item) => (
              <SidebarLink key={item.to} item={item} onNavigate={onClose} />
            ))}
          </div>

          <div className="space-y-1">
            <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-faint">
              Extend
            </p>
            {secondaryNav.map((item) => (
              <SidebarLink key={item.to} item={item} onNavigate={onClose} />
            ))}
          </div>
        </nav>

        <div className="border-t border-line/70 p-3">
          <div className="rounded-xl border border-line/70 bg-surface/60 p-3">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "relative flex h-2 w-2",
                  usingPreviewData ? "text-amber-400" : "text-emerald-400",
                )}
              >
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-40" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-current" />
              </span>
              <p className="text-[11px] font-medium text-ink">
                {usingPreviewData ? "Browser preview" : "Desktop backend"}
              </p>
            </div>
            <p className="mt-1.5 text-[10px] leading-relaxed text-faint">
              {usingPreviewData
                ? "Demo data is stored in memory for UI development."
                : "Everything runs on this computer. No cloud required."}
            </p>
            <p className="mt-2 text-[10px] text-faint">v{appInfo?.version ?? "0.1.0"}</p>
          </div>
        </div>
      </aside>
    </>
  );
}
