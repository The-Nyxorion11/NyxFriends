import {
  ArrowLeft,
  Boxes,
  Download,
  Layers,
  PackageSearch,
  Puzzle,
  Sparkles,
  Wand2,
} from "lucide-react";
import { Link } from "react-router-dom";

import { Badge } from "@/components/ui/Badge";
import { buttonClassName } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";

const features = [
  {
    icon: PackageSearch,
    title: "Search every major library",
    description:
      "Browse Modrinth and CurseForge without opening a browser, filtered by your server version and loader.",
  },
  {
    icon: Layers,
    title: "Dependency resolution",
    description:
      "NyxFriends reads mod metadata and installs required libraries so the server starts on the first try.",
  },
  {
    icon: Download,
    title: "One-click installs",
    description:
      "Drop jars straight into the right server folder, with checksum verification and version pinning.",
  },
  {
    icon: Boxes,
    title: "Modpack imports",
    description:
      "Import a pack you already love, or export your setup so friends can join with the same mods.",
  },
];

export function ModsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Extend"
        title="Mods"
        description="A friendlier way to install and manage mods. Currently in design."
        actions={
          <Badge variant="brand" dot>
            Coming soon
          </Badge>
        }
      />

      <section className="relative overflow-hidden rounded-2xl border border-line bg-surface p-6 sm:p-8">
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-40" />
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-brand/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/4 h-56 w-56 rounded-full bg-cyan-500/10 blur-3xl" />

        <div className="relative max-w-2xl space-y-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-brand/20 bg-brand/10 text-brand">
            <Puzzle className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-balance text-3xl font-semibold tracking-tight text-ink">
            A mod library that just works.
          </h2>
          <p className="max-w-xl text-sm leading-relaxed text-muted">
            Today NyxFriends focuses on running servers without restrictions. Next up is a mod
            installer that understands loaders, versions and dependencies — so you can spend time
            playing instead of debugging.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Link to="/servers" className={buttonClassName({ variant: "secondary" })}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to servers
            </Link>
            <Link to="/servers/new" className={buttonClassName({ variant: "gradient" })}>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Create a modded server
            </Link>
          </div>
        </div>
      </section>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {features.map((feature) => {
          const Icon = feature.icon;

          return (
            <Card key={feature.title} className="transition-colors hover:border-line-strong">
              <CardHeader className="flex-row items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-2 text-brand">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <CardTitle>{feature.title}</CardTitle>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted">
                    {feature.description}
                  </p>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <Badge variant="outline">Planned</Badge>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="mt-4 flex items-start gap-3 rounded-2xl border border-line bg-surface/60 p-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-2 text-cyan-300">
          <Wand2 className="h-4 w-4" aria-hidden="true" />
        </div>
        <div>
          <p className="text-xs font-semibold text-ink">Backend contract already reserved</p>
          <p className="mt-1 max-w-3xl text-[11px] leading-relaxed text-muted">
            The UI is ready to consume mod search, install and dependency commands. When the backend
            exposes those endpoints, this page becomes the browser and installer without a redesign.
          </p>
        </div>
      </div>
    </>
  );
}
