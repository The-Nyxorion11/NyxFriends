import { HashRouter, Route, Routes } from "react-router-dom";

import { AppShell } from "@/components/layout/AppShell";
import { ServersProvider } from "@/contexts/ServersContext";
import { SystemProvider } from "@/contexts/SystemContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { ConsolePage } from "@/pages/ConsolePage";
import { CreateServerPage } from "@/pages/CreateServerPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { ModsPage } from "@/pages/ModsPage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { ServersPage } from "@/pages/ServersPage";
import { SettingsPage } from "@/pages/SettingsPage";

export default function App() {
  return (
    <ToastProvider>
      <SystemProvider>
        <ServersProvider>
          <HashRouter>
            <Routes>
              <Route element={<AppShell />}>
                <Route index element={<DashboardPage />} />
                <Route path="servers" element={<ServersPage />} />
                <Route path="servers/new" element={<CreateServerPage />} />
                <Route path="console" element={<ConsolePage />} />
                <Route path="mods" element={<ModsPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
          </HashRouter>
        </ServersProvider>
      </SystemProvider>
    </ToastProvider>
  );
}
