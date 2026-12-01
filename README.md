# NyxFriends

NyxFriends is a free, unrestricted way to host Minecraft servers from your own computer. It is a
desktop app built with **Rust + Tauri 2** and **React + TypeScript**, designed as a self-hosted
alternative to hosted server panels.

Create a Paper, Fabric, Forge, NeoForge or Vanilla world, start it locally, and invite friends
without paying for a hosting plan or accepting someone else's mod restrictions.

> **Project status:** the frontend is fully built and explorable. The Rust backend is a typed
> scaffold with an in-memory state layer, ready for the real download, process and networking
> implementation.

---

## Feature snapshot

| Area                                              | Status          |
| ------------------------------------------------- | --------------- |
| Desktop shell, routing, design system             | ✅ Ready        |
| Dashboard, server list, create-server flow        | ✅ Ready        |
| Console UI + `server-log` event contract          | ✅ Ready        |
| Settings UI (Java, networking, storage, defaults) | ✅ Ready        |
| Mods page (roadmap preview)                       | ✅ Ready        |
| Tauri commands, error shape, shared domain types  | ✅ Scaffolded   |
| Server jar resolution + download                  | 🚧 Backend next |
| Java process management + live log streaming      | 🚧 Backend next |
| Persistence (servers, settings, logs)             | 🚧 Backend next |
| Tunnel / public address integration               | 🚧 Backend next |
| Mod installer                                     | 🗺️ Planned      |

The UI can run in a browser with realistic demo data, so frontend work does not require a Rust
rebuild. See [Browser preview](#browser-preview).

---

## Requirements

- **Node.js** 20.19+ or 22.12+ (Vite 8)
- **Rust** stable (edition 2024; `rust-toolchain.toml` pins stable + rustfmt + clippy)
- **Tauri system dependencies** for your OS — see the
  [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)
- **Java 21+** to actually run modern Minecraft servers (not needed to open the UI)

Linux (Arch/CachyOS) typically needs `webkit2gtk-4.1`, `base-devel`, `librsvg`, and `patchelf`.
Debian/Ubuntu equivalents are listed in the Tauri documentation.

---

## Getting started

```bash
# 1. Install frontend dependencies
npm install

# 2. Run the desktop app (Vite + Tauri)
npm run dev

# Or run only the UI in a browser with demo data
npm run dev:web
```

`npm run dev` starts Vite on `http://localhost:1420` and launches the Tauri window. The Tauri CLI
automatically discovers the Rust project in `src-backend/` — there is intentionally no `src-tauri`
folder.

### Production build

```bash
npm run build
```

This runs the frontend type check + Vite build, compiles the Rust app in release mode, and bundles
the platform installers.

---

## Scripts

| Command             | What it does                           |
| ------------------- | -------------------------------------- |
| `npm run dev`       | Tauri desktop app with hot reload      |
| `npm run dev:web`   | Vite-only UI preview with demo data    |
| `npm run build`     | Full desktop build + bundle            |
| `npm run build:web` | Type check and build the frontend only |
| `npm run typecheck` | TypeScript, no emit                    |
| `npm run lint`      | ESLint                                 |
| `npm run format`    | Prettier write                         |
| `npm run check`     | Typecheck + lint + format check        |
| `npm run tauri`     | Raw Tauri CLI passthrough              |

Rust checks:

```bash
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo check
```

---

## Architecture

```
.
├── src/                          # React frontend
│   ├── components/
│   │   ├── layout/               # App shell, sidebar, topbar
│   │   ├── servers/              # Server card, status badge, type icon
│   │   └── ui/                   # Buttons, cards, fields, dialogs, toasts…
│   ├── contexts/                 # Servers, system info, toast providers
│   ├── data/                     # Software catalogue (versions are placeholders)
│   ├── hooks/                    # Console log subscription
│   ├── lib/
│   │   ├── api.ts                # Backend contract + live/preview switch
│   │   ├── backend.ts            # Tauri invoke wrapper
│   │   ├── demo.ts               # In-memory browser preview adapter
│   │   ├── errors.ts             # Normalised backend errors
│   │   └── platform.ts           # Dialog/opener helpers
│   ├── pages/                    # Dashboard, Servers, Create, Console, Mods, Settings
│   └── types/                    # Shared TypeScript contracts
├── src-backend/                  # Rust + Tauri application
│   ├── capabilities/             # Tauri v2 permissions
│   ├── icons/                    # Generated app icons
│   ├── src/
│   │   ├── commands/             # IPC command handlers (system, servers, settings)
│   │   ├── domain/               # Server/settings/log domain types
│   │   ├── error.rs              # Serializable AppError
│   │   ├── lib.rs                # Tauri builder + command registry
│   │   ├── net.rs                # Shared HTTP client for downloads
│   │   ├── state.rs              # AppState (in-memory scaffold)
│   │   └── main.rs               # Desktop entry point
│   ├── Cargo.toml
│   └── tauri.conf.json
├── assets/brand/logo.svg         # Source logo for icon generation
├── Cargo.toml                    # Cargo workspace
├── package.json
└── vite.config.ts
```

### Data flow

```
React page
  → context / hook
  → src/lib/api.ts (BackendApi)
  → Tauri invoke (src/lib/backend.ts)
  → #[tauri::command] in src-backend
  → AppState / services
```

`src/lib/api.ts` chooses the real adapter when running inside Tauri and `demoApi` otherwise. That
keeps the UI productive in a normal browser while the desktop path stays honest.

### Design system

- Tailwind CSS v4 with tokens defined in `src/index.css` (`canvas`, `surface`, `brand`, `accent`,
  `success`, `warning`, `danger`).
- Reusable primitives in `src/components/ui` rather than one-off styles.
- Dark, low-glare palette with violet/cyan accents; system font stack with optional Inter/JetBrains
  Mono if installed locally.
- Icons from `lucide-react`.
- Accessibility: visible focus rings, semantic buttons, `role="switch"`, labelled dialogs, and
  reduced reliance on colour alone.

---

## Browser preview

```bash
npm run dev:web
```

Open `http://localhost:1420`. The app detects that Tauri is not available and uses
`src/lib/demo.ts`, which provides:

- three sample servers in different states,
- realistic console output,
- a working create/start/stop/delete flow,
- sample system information and settings.

Demo state lives in memory and resets on refresh. The desktop app never uses this adapter.

---

## Backend integration guide

The contract is already defined. To add a feature:

1. **Define the domain type** in `src-backend/src/domain/`.
2. **Implement the command** in `src-backend/src/commands/`.
3. **Register it** in the `invoke_handler` list in `src-backend/src/lib.rs`.
4. **Extend `BackendApi`** in `src/types/api.ts`.
5. **Implement the live adapter** in `src/lib/api.ts` (and optionally the demo adapter).
6. **Call it from a page** through a context/hook, not directly from components.

### IPC commands

| Command               | Arguments                      | Returns           |
| --------------------- | ------------------------------ | ----------------- |
| `get_app_info`        | —                              | `AppInfo`         |
| `get_system_info`     | —                              | `SystemInfo`      |
| `list_servers`        | —                              | `ServerSummary[]` |
| `create_server`       | `{ input: CreateServerInput }` | `ServerSummary`   |
| `start_server`        | `{ id: string }`               | `ServerSummary`   |
| `stop_server`         | `{ id: string }`               | `ServerSummary`   |
| `delete_server`       | `{ id: string }`               | `void`            |
| `get_server_logs`     | `{ id: string }`               | `LogEntry[]`      |
| `send_server_command` | `{ id, command }`              | `void`            |
| `get_settings`        | —                              | `AppSettings`     |
| `save_settings`       | `{ settings: AppSettings }`    | `AppSettings`     |

Errors serialize as:

```ts
{ kind: "validation" | "not_implemented" | "not_found" | "state" | "internal" | "io" | "serialization",
  message: string }
```

The frontend normalises these through `normalizeError()`.

### Console event contract

The console already subscribes to a Tauri event named `server-log`:

```ts
type ServerLogEvent = {
  serverId: string;
  entry: {
    timestamp: string; // RFC 3339
    level: "debug" | "info" | "warn" | "error";
    message: string;
  };
};
```

Emit it from the backend once the Java process stdout/stderr bridge exists:

```rust
app.emit("server-log", ServerLogEvent { server_id, entry })?;
```

### Scaffold notes

- `AppState` keeps servers and settings in memory so the UI is fully testable today. Replace it
  with a persisted repository (SQLite or versioned JSON) before shipping.
- `start_server` / `stop_server` only transition status; they do not spawn Java yet.
- `send_server_command` returns `not_implemented` until process stdin is wired.
- `get_server_logs` returns an empty list until the rolling log buffer exists.
- Software versions in `src/data/serverCatalog.ts` are placeholders. The backend version resolver
  should replace them with live Paper/Fabric/Forge/NeoForge metadata.

---

## Roadmap

### Backend

- [ ] Version resolver for PaperMC, Fabric Meta, Forge/NeoForge promotions
- [ ] Download server jars with checksum verification and cache reuse
- [ ] Generate `eula.txt` and `server.properties`
- [ ] Process manager: spawn Java, capture stdout/stderr, stream `server-log` events
- [ ] Console stdin bridge (`send_server_command`)
- [ ] Persistent storage for servers, settings and logs
- [ ] Port availability checks + UPnP
- [ ] Tunnel integration (Playit.gg / ngrok / custom)
- [ ] World backups and restore points

### Frontend

- [x] Desktop shell, dashboard, server management, create flow, console, settings
- [x] Typed backend contract + browser preview adapter
- [ ] Live `server-log` rendering against the real process
- [ ] Server detail page (properties, players, files)
- [ ] Mod browser and installer
- [ ] Onboarding checklist
- [ ] Tray menu and launch-on-startup wiring
- [ ] First-run Java setup assistant

---

## Conventions

- **Rust:** `cargo fmt` and `clippy -D warnings` must pass. Keep commands thin and move real work
  into services/domain modules.
- **TypeScript:** strict mode, no `any` in public contracts, named exports.
- **Components:** keep IPC calls in contexts/hooks; pages compose UI.
- **Styling:** use Tailwind tokens and the primitives in `src/components/ui`.
- **Commits:** conventional commits are recommended (`feat:`, `fix:`, `chore:`).

---

## License

MIT — see [LICENSE](LICENSE).
