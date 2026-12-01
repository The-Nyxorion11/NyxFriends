# NyxFriends UI ↔ Rust command contract

This document is the contract between the interface in `src/` and the Rust
backend. The UI is already complete: every screen calls the commands below
through one Tauri bridge (`src/js/core/api.js`). Register these commands in the
Tauri `invoke_handler` and the whole interface becomes live. No other frontend
work is required.

---

## 1. How the bridge calls Rust

The bridge resolves the first available Tauri API, in this order:

1. `window.__TAURI__.core.invoke`
2. `window.__TAURI__.invoke`
3. `window.__TAURI_INTERNALS__.invoke`

Each UI function calls `invoke("<command_name>", { ...args })`. Rust therefore
receives an object of **camelCase** keys. Two equivalent options:

```rust
#[tauri::command(rename_all = "camelCase")]
fn send_server_command(id: String, command: String) -> Result<(), String> { /* ... */ }
```

or a single `serde` request struct whose fields are renamed to camelCase.

| Topic | Rule |
| --- | --- |
| Server identifier | Every per-server command takes `{ id }`. `id` is whatever string `list_servers` returns. |
| Errors | Return `Err(String)` (or a serializable error). The UI shows the message verbatim and, if it contains `not found` / `not registered`, explains that the command is missing. |
| Optional commands | `get_app_info` and `list_server_versions` may fail without breaking a page. Everything else is required by the view that calls it. |
| Events | Emit them with `app.emit("event-name", payload)`. The UI subscribes with `window.__TAURI__.event.listen`. |
| Renaming | Every response passes through `src/js/core/api-normalize.js`, so either `snake_case` or `camelCase` is accepted. Arrays and wrapped objects (`{ "servers": [...] }`, `{ "data": [...] }`) are also accepted. |
| Booleans / numbers | Strings such as `"true"`, `"4096"` and timestamps in seconds, milliseconds or ISO-8601 are normalized too. |

The UI never invents server, file, player or backup data. When a command fails,
the relevant card shows an explicit error and names the missing command.

---

## 2. Command reference

### 2.1 Host

| Command | Arguments | Returns | Used by |
| --- | --- | --- | --- |
| `get_app_info` | none | App/host info object (see §3.1) | Sidebar, app settings, create wizard |
| `open_app_folder` | none | anything | “Open data folder” |
| `list_server_versions` | `{ loader }` | `["1.21.4", ...]` or `{ versions: [...] }` | Create wizard, reinstall dialog |
| `list_server_loaders` | none | Catalog array (optional) | Create wizard loader list falls back to the built-in catalog |

`list_server_loaders` is optional. If it is not registered, the wizard uses its
own list: Paper, Purpur, Vanilla, Fabric, Forge, NeoForge and Quilt.

### 2.2 Servers

| Command | Arguments | Returns |
| --- | --- | --- |
| `list_servers` | none | Array of server objects (§3.2), or `{ servers: [...] }` |
| `get_server` | `{ id }` | One server object, or `{ server: {...} }` |
| `create_server` | `{ request }` | The created server object |
| `import_server` | `{ path, name? }` | The imported server object |
| `duplicate_server` | `{ id, name? }` | The copy |
| `delete_server` | `{ id }` | anything |
| `start_server` | `{ id }` | anything |
| `stop_server` | `{ id }` | anything |
| `restart_server` | `{ id }` | anything |
| `kill_server` | `{ id }` | anything |
| `get_server_stats` | `{ id }` | Stats object (§3.3) |
| `get_server_logs` | `{ id, limit }` | Array of log entries or `{ lines: [...] }` |
| `send_server_command` | `{ id, command }` | anything |
| `broadcast_message` | `{ id, message }` | anything |
| `export_logs` | `{ id }` | anything (open a save dialog, write the log) |

`create_server` receives exactly:

```json
{
  "request": {
    "name": "Survival SMP",
    "loader": "paper",
    "version": "1.21.4",
    "memoryMb": 4096,
    "port": 25565,
    "maxPlayers": 20,
    "onlineMode": true,
    "autoStart": false,
    "levelName": "world",
    "seed": null,
    "difficulty": "normal",
    "gamemode": "survival",
    "hardcore": false,
    "pvp": true,
    "generateStructures": true,
    "whitelistEnabled": false,
    "eulaAccepted": true,
    "jvmArgs": null,
    "directory": null
  }
}
```

`eulaAccepted` is `true` only after the user ticks the EULA box. Reject creation
when it is `false`; the wizard also blocks it client-side.

### 2.3 Players

| Command | Arguments | Returns |
| --- | --- | --- |
| `list_players` | `{ id }` | `{ online, whitelist, operators, banned }` (§3.5) |
| `player_action` | `{ id, action, player }` | anything |

`action` is one of: `kick`, `ban`, `unban`, `op`, `deop`, `whitelist_add`,
`whitelist_remove`. `player` is the player name.

### 2.4 Files

All paths are relative to the server folder. `path` is `""` for the server root.
The UI displays whatever `path` the backend returns, so it may normalize or
reject `..` as it prefers.

| Command | Arguments | Returns |
| --- | --- | --- |
| `list_files` | `{ id, path }` | `{ path, entries: [...] }` (§3.6) |
| `read_file` | `{ id, path }` | `{ content, sizeBytes?, truncated?, binary?, encoding? }` or a string |
| `write_file` | `{ id, path, content }` | anything |
| `create_directory` | `{ id, path, name }` | anything |
| `create_file` | `{ id, path, name }` | anything |
| `rename_path` | `{ id, path, newName }` | anything |
| `delete_path` | `{ id, path }` | anything |
| `import_files` | `{ id, destPath }` | anything (open an OS file picker) |
| `export_file` | `{ id, path }` | anything (open a save dialog) |
| `copy_external_files` | `{ id, destPath, sources }` | anything (`sources` is an array of absolute paths) |
| `open_path` | `{ id, path? }` | anything (reveal in OS file manager) |

`import_files` is called without paths on purpose: the Rust side owns the native
file dialog. `copy_external_files` is the path-based variant for callers that
already have absolute paths.

### 2.5 Settings, properties and world

| Command | Arguments | Returns |
| --- | --- | --- |
| `get_server_settings` | `{ id }` | Runtime settings object (§3.4) |
| `update_server_settings` | `{ id, settings }` | anything |
| `get_server_properties` | `{ id }` | Object (`{ key: value }`) or an array of `{ key, value }` |
| `update_server_properties` | `{ id, properties }` | anything (`properties` is `{ key: value }`) |
| `reinstall_server` | `{ id, loader, version }` | anything |
| `get_world_settings` | `{ id }` | World payload (§3.7) |
| `update_world_settings` | `{ id, settings }` | anything |
| `create_world` | `{ id, request }` | anything |
| `switch_world` | `{ id, world }` | anything |
| `delete_world` | `{ id, world }` | anything |

`update_server_settings` receives only the fields the general form owns:

```json
{
  "name": "Survival SMP",
  "port": 25565,
  "maxPlayers": 12,
  "memoryMb": 6144,
  "motd": "Welcome",
  "onlineMode": true,
  "whitelistEnabled": true,
  "autoStart": true,
  "restartOnCrash": true,
  "gracefulStop": true,
  "stopTimeoutSecs": 30,
  "jvmArgs": "-XX:+UseG1GC",
  "javaPath": null
}
```

`update_world_settings` receives the world form plus `gamerules`:

```json
{
  "levelName": "world",
  "seed": "-4189248330218821",
  "difficulty": "hard",
  "gamemode": "survival",
  "hardcore": false,
  "pvp": true,
  "spawnProtection": 16,
  "generateStructures": true,
  "allowFlight": false,
  "viewDistance": 10,
  "simulationDistance": 8,
  "allowNether": true,
  "allowEnd": true,
  "generateBonusChest": false,
  "levelType": "minecraft:normal",
  "borderSize": 12000,
  "borderCenterX": 0,
  "borderCenterZ": 0,
  "gamerules": { "keepInventory": false, "randomTickSpeed": 3 }
}
```

Changing the seed on an existing world cannot retroactively change generation.
The UI states this in the field hint; the backend should write the value and let
Minecraft apply it to newly generated chunks.

`create_world` request:

```json
{ "name": "creative", "seed": null, "levelType": "minecraft:normal", "generateStructures": true }
```

### 2.6 Backups

| Command | Arguments | Returns |
| --- | --- | --- |
| `list_backups` | `{ id }` | Array of backups (§3.8) |
| `create_backup` | `{ id, name, includeWorlds }` | The new backup object |
| `restore_backup` | `{ id, backupId }` | anything |
| `delete_backup` | `{ id, backupId }` | anything |
| `export_backup` | `{ id, backupId }` | anything (open a save dialog) |

`name` may be `null`; generate a sensible default such as `Manual · 2026-11-30 21:04`.
`backupId` is the `id` returned by `list_backups`.

Restores should be refused while the server is running. The UI already warns and
disables the action in that state, but the backend must enforce it.

### 2.7 Add-ons and tasks

| Command | Arguments | Returns |
| --- | --- | --- |
| `list_addons` | `{ id, kind }` | Array of add-ons (§3.9), or `{ plugins: [...] }` / `{ mods: [...] }` |
| `install_addon` | `{ id, kind, url }` | anything |
| `import_addon` | `{ id, kind }` | anything (open an OS file picker) |
| `toggle_addon` | `{ id, kind, addonId, enabled }` | anything |
| `delete_addon` | `{ id, kind, addonId }` | anything |
| `list_tasks` | `{ id }` | Array of scheduled tasks (§3.10) |
| `create_task` | `{ id, request }` | The new task |
| `toggle_task` | `{ id, taskId, enabled }` | anything |
| `delete_task` | `{ id, taskId }` | anything |
| `run_task` | `{ id, taskId }` | anything |

`kind` is `"plugins"` or `"mods"`. For Paper/Purpur the UI only shows plugins;
for Fabric/Forge/NeoForge/Quilt it shows mods. Datapacks are intentionally out of
scope for now.

`create_task` request:

```json
{
  "name": "Nightly backup",
  "action": "command",
  "command": "save-all",
  "schedule": { "type": "cron", "cron": "0 4 * * *" },
  "enabled": true
}
```

`action` is `command`, `backup`, `restart`, `stop` or `start`. `command` is
`null` unless the action is `command`. `schedule` is one of:

```json
{ "type": "interval", "minutes": 30 }
{ "type": "cron", "cron": "0 4 * * *" }
{ "type": "once", "at": "2026-12-01T04:00:00.000Z" }
```

---

## 3. Response shapes

All fields are optional unless the UI needs them to function. Extra fields are
ignored and can be returned freely. Both naming styles are accepted.

### 3.1 App info

```json
{
  "name": "NyxFriends",
  "version": "0.6.2",
  "tauriVersion": "2.9.1",
  "platform": "Linux",
  "arch": "x86_64",
  "dataDir": "/home/user/.local/share/nyxfriends",
  "javaVersion": "Java 21.0.5",
  "totalMemoryMb": 32048,
  "availableMemoryMb": 18422,
  "cpuCores": 16
}
```

### 3.2 Server

```json
{
  "id": "survival",
  "name": "Survival SMP",
  "status": "online",
  "statusMessage": "",
  "loader": "paper",
  "version": "1.21.4",
  "port": 25565,
  "address": "localhost:25565",
  "playersOnline": 4,
  "playersMax": 12,
  "cpuPercent": 38.4,
  "memoryUsedMb": 3214,
  "memoryMaxMb": 6144,
  "diskUsedMb": 4820,
  "tps": 19.94,
  "uptimeSecs": 198422,
  "world": "world",
  "motd": "&dWelcome to &5NyxFriends",
  "serverDir": "/home/user/.local/share/nyxfriends/servers/survival",
  "javaVersion": "Java 21.0.5",
  "autoStart": true,
  "installProgress": null,
  "lastBackupAt": "2026-11-30T16:00:00Z",
  "createdAt": "2026-09-29T10:12:00Z"
}
```

`status` values understood by the UI: `online`, `offline`, `starting`,
`stopping`, `installing`, `updating`, `error`, `unknown`. Common synonyms such as
`running`, `stopped`, `crashed`, `booting` and `provisioning` are normalized.

For a server that is installing, include `installProgress` (0–100). Cards and the
server hero show a progress bar while status is `installing` or `updating`.

### 3.3 Stats

```json
{
  "id": "survival",
  "cpuPercent": 38.4,
  "memoryUsedMb": 3214,
  "memoryMaxMb": 6144,
  "playersOnline": 4,
  "playersMax": 12,
  "tps": 19.94,
  "mspt": 8.2,
  "uptimeSecs": 198422,
  "diskUsedMb": 4820,
  "diskMaxMb": 20480,
  "networkInKbps": 412,
  "networkOutKbps": 1980
}
```

### 3.4 Runtime settings

```json
{
  "name": "Survival SMP",
  "loader": "paper",
  "version": "1.21.4",
  "port": 25565,
  "memoryMb": 6144,
  "minMemoryMb": 512,
  "jvmArgs": "-XX:+UseG1GC",
  "javaPath": null,
  "javaVersion": "Java 21.0.5",
  "autoStart": true,
  "restartOnCrash": true,
  "gracefulStop": true,
  "stopTimeoutSecs": 30,
  "serverDir": "/home/user/.local/share/nyxfriends/servers/survival",
  "backupDir": "/home/user/.local/share/nyxfriends/backups/survival",
  "maxPlayers": 12,
  "onlineMode": true,
  "whitelistEnabled": true,
  "motd": "Welcome",
  "difficulty": "hard",
  "gamemode": "survival",
  "levelName": "world",
  "seed": "-4189248330218821",
  "viewDistance": 10,
  "simulationDistance": 8,
  "spawnProtection": 16,
  "enableCommandBlock": true,
  "eulaAccepted": true
}
```

The object may also be wrapped in `{ "settings": {...} }`.

### 3.5 Players

```json
{
  "online": [
    { "name": "Nyx", "uuid": "…", "ping": 24, "gamemode": "survival", "dimension": "world", "level": 42, "playtime": "18h 24m" }
  ],
  "whitelist": ["Nyx", "Aurora"],
  "operators": [{ "name": "Nyx", "level": 4 }],
  "banned": [{ "name": "griefer_99", "reason": "Griefing spawn", "bannedAt": "2026-11-27T18:00:00Z" }]
}
```

Any list may contain plain names or objects. Fields such as `lastSeen`,
`playtimeSecs`, `ip`, `health` and `online` are optional.

### 3.6 Files

```json
{
  "path": "plugins",
  "entries": [
    { "name": "EssentialsX.jar", "path": "plugins/EssentialsX.jar", "isDir": false, "sizeBytes": 2104882, "modifiedAt": "2026-11-10T12:00:00Z" },
    { "name": "EssentialsX", "path": "plugins/EssentialsX", "isDir": true, "modifiedAt": "2026-11-30T18:00:00Z" }
  ]
}
```

`list_files` may omit `path` on entries; the UI joins the folder path and name.
Strings are accepted as bare names. The UI sorts folders first, then names.

`read_file` should refuse or flag binary files. If it returns `binary: true`, or
the content contains a NUL byte, the editor shows a “binary file” notice instead
of the textarea. `truncated: true` should be set when the file was capped.

### 3.7 World

```json
{
  "activeWorld": "world",
  "worlds": [
    { "name": "world", "sizeBytes": 892401122, "lastPlayed": "2026-11-30T21:00:00Z", "seed": "-4189248330218821", "difficulty": "hard", "gamemode": "survival" },
    { "name": "world_nether", "sizeBytes": 201229110 }
  ],
  "gamerules": {
    "doDaylightCycle": true,
    "keepInventory": false,
    "randomTickSpeed": 3
  },
  "settings": {
    "levelName": "world",
    "seed": "-4189248330218821",
    "difficulty": "hard",
    "gamemode": "survival",
    "hardcore": false,
    "pvp": true,
    "spawnProtection": 16,
    "generateStructures": true,
    "allowFlight": false,
    "viewDistance": 10,
    "simulationDistance": 8,
    "allowNether": true,
    "allowEnd": true,
    "generateBonusChest": false,
    "levelType": "minecraft:normal",
    "borderSize": 12000,
    "borderCenterX": 0,
    "borderCenterZ": 0
  }
}
```

The UI derives the active marker either from `activeWorld` or from an
`isActive`/`active` flag on a world entry.

### 3.8 Backup

```json
{
  "id": "bk-2026-11-30-0400",
  "name": "Nightly · Nov 30",
  "sizeBytes": 184920110,
  "createdAt": "2026-11-30T04:00:00Z",
  "status": "complete",
  "note": "Automatic nightly snapshot",
  "includesWorlds": true,
  "path": "/home/user/.local/share/nyxfriends/backups/survival/bk-2026-11-30-0400.tar.zst"
}
```

`status` may be `complete`, `running`, `failed` and is rendered as a pill.

### 3.9 Add-on

```json
{
  "id": "essentialsx",
  "name": "EssentialsX",
  "fileName": "EssentialsX.jar",
  "version": "2.21.0",
  "latestVersion": "2.21.0",
  "enabled": true,
  "author": "EssentialsX Team",
  "description": "Essential commands: homes, warps, kits, economy…",
  "sizeBytes": 2104882,
  "updateAvailable": false,
  "url": "https://…",
  "installedAt": "2026-11-10T12:00:00Z"
}
```

`addonId` in `toggle_addon` / `delete_addon` is the `id` returned here. If the
backend prefers file names, returning the file name as `id` also works.

### 3.10 Scheduled task

```json
{
  "id": "task-backup",
  "name": "Nightly backup",
  "action": "backup",
  "command": null,
  "schedule": { "type": "cron", "cron": "0 4 * * *" },
  "enabled": true,
  "nextRunAt": "2026-12-01T04:00:00Z",
  "lastRunAt": "2026-11-30T04:00:00Z",
  "lastResult": "success"
}
```

`schedule` may also be a cron string or an interval in minutes. The UI renders
all three forms.

---

## 4. Events

Emit with `app.emit(name, payload)`. All events are optional; polling in the
views keeps working without them, but events make the UI feel live.

| Event | Payload | Effect |
| --- | --- | --- |
| `server-status` | `{ id, status, message? }` or an array of those | Updates server cards, hero and tab availability |
| `server-stats` | `{ id, cpuPercent, memoryUsedMb, memoryMaxMb, playersOnline, playersMax, tps, uptimeSecs, mspt }` | Appends a sample to the overview charts |
| `server-log` | `{ id, lines: [{ level, message, timestamp }] }`, or `{ id, line }`, or a single line payload | Streams console output |
| `server-install-progress` | `{ id, percent, message, done }` | Server hero + dashboard install bars |
| `server-backup-progress` | `{ id, percent, message, done }` | Backups tab progress card |
| `server-task` | `{ id, taskId, message, lastRunAt, nextRunAt, result }` | Automation tab row updates |

The `id` matches the server `id`. If `id` is missing, a log event is applied to
the currently open console.

---

## 5. Rust wiring

```rust
use tauri::{AppHandle, Emitter, State};

#[tauri::command(rename_all = "camelCase")]
async fn list_servers(state: State<'_, AppState>) -> Result<Vec<ServerInfo>, String> {
    state.servers.list().map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "camelCase")]
async fn start_server(app: AppHandle, state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.servers.start(&id).map_err(|e| e.to_string())?;
    app.emit("server-status", serde_json::json!({ "id": id, "status": "starting" }))
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn run() {
    tauri::Builder::default()
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            get_app_info,
            open_app_folder,
            list_server_versions,
            list_server_loaders,
            list_servers,
            get_server,
            create_server,
            import_server,
            duplicate_server,
            delete_server,
            start_server,
            stop_server,
            restart_server,
            kill_server,
            get_server_stats,
            get_server_logs,
            send_server_command,
            broadcast_message,
            export_logs,
            list_players,
            player_action,
            list_files,
            read_file,
            write_file,
            create_directory,
            create_file,
            rename_path,
            delete_path,
            import_files,
            export_file,
            copy_external_files,
            open_path,
            get_server_settings,
            update_server_settings,
            get_server_properties,
            update_server_properties,
            reinstall_server,
            get_world_settings,
            update_world_settings,
            create_world,
            switch_world,
            delete_world,
            list_backups,
            create_backup,
            restore_backup,
            delete_backup,
            export_backup,
            list_addons,
            install_addon,
            import_addon,
            toggle_addon,
            delete_addon,
            list_tasks,
            create_task,
            toggle_task,
            delete_task,
            run_task,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

Minimal viable backend, in order of payoff:

1. `list_servers`, `get_server`, `start_server`, `stop_server`
2. `get_server_stats`, `get_server_logs`, `send_server_command`
3. `get_server_settings`, `update_server_settings`
4. `list_files`, `read_file`, `write_file`
5. Everything else.

Until then, every view fails gracefully with an explicit “command not registered”
message instead of fake data.

---

## 6. Notes and constraints

- **No fake fallbacks.** Server lists, players, files, worlds, backups, add-ons,
  tasks and properties are only rendered from command responses.
- **Paths.** Return paths relative to the server folder for `list_files`. The UI
  never sends path traversal; the backend should still reject it.
- **Running-server safety.** Restores, world switches and loader reinstalls are
  refused client-side while the server is running. Enforce it server-side too.
- **Time values.** ISO-8601 strings, epoch seconds and epoch milliseconds are all
  accepted. Durations may be numbers of seconds or strings like `"2h 15m"`.
- **MOTD/colors.** `§` and `&` formatting codes are both rendered in the
  multiplayer preview. Raw Minecraft color codes are acceptable in `motd`.
- **CSP.** The app shell loads only local modules and styles. Do not add remote
  fonts or icon libraries; the UI has its own inline SVG icons.
- **Frontend location.** `frontendDist` is `../src`, so the UI files are the ones
  in `src/`, not a separate build output.
