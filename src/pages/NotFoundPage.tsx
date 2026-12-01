import { ArrowLeft, Compass } from "lucide-react";
import { Link } from "react-router-dom";

import { buttonClassName } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";

export function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <EmptyState
        className="w-full max-w-lg"
        icon={<Compass className="h-5 w-5" />}
        title="This path does not exist"
        description="The page you tried to open is not part of NyxFriends. Head back to your workspace."
        action={
          <Link to="/" className={buttonClassName({ size: "sm" })}>
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to overview
          </Link>
        }
      />
    </div>
  );
}
