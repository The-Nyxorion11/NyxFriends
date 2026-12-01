/* Server control panel shell: header, tabs, lifecycle actions and live events. */

import { api, EVENTS, listenEvent, describeError } from '../core/api.js';
import {
  getServer as getCachedServer,
  patchServer,
  refreshServer as storeRefreshServer,
  removeServer,
  upsertServer,
} from '../core/store.js';
import {
  avatar,
  confirmDialog,
  errorState,
  icon,
  openMenu,
  openModal,
  promptDialog,
  setBusy,
  statusPill,
  toast,
  toastError,
  toastSuccess,
} from '../core/ui.js';
import {
  escapeHtml as esc,
  copyText,
  formatPercent,
  statusMeta,
} from '../core/utils.js';
import { breadcrumbHtml, navigate } from '../core/router.js';
import { renderOverview } from './tabs/overview.js';
import { renderConsole } from './tabs/console.js';
import { renderPlayers } from './tabs/players.js';
import { renderFiles } from './tabs/files.js';
import { renderWorld } from './tabs/world.js';
import { renderBackups } from './tabs/backups.js';
import { renderAddons } from './tabs/addons.js';
import { renderAutomation } from './tabs/automation.js';
import { renderServerSettings } from './tabs/settings.js';

export const TABS = [
  { id: 'overview', label: 'Overview', icon: 'activity' },
  { id: 'console', label: 'Console', icon: 'terminal' },
  { id: 'players', label: 'Players', icon: 'users' },
  { id: 'files', label: 'Files', icon: 'folder' },
  { id: 'world', label: 'World', icon: 'globe' },
  { id: 'backups', label: 'Backups', icon: 'archive' },
  { id: 'addons', label: 'Add-ons', icon: 'package' },
  { id: 'automation', label: 'Automation', icon: 'timer' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

const TAB_RENDERERS = {
  overview: renderOverview,
  console: renderConsole,
  players: renderPlayers,
  files: renderFiles,
  world: renderWorld,
  backups: renderBackups,
  addons: renderAddons,
  automation: renderAutomation,
  settings: renderServerSettings,
};

export async function renderServer(container, params) {
  const id = params.id;
  let tab = params.tab || 'overview';
  if (!TAB_RENDERERS[tab]) tab = 'overview';
  let server = getCachedServer(id);
  let destroyed = false;
  const unsubscribers = [];
  const statusListeners = new Set();
  let tabCleanup = null;

  if (!server) {
    container.innerHTML = '<div class="route-loading"><span class="spinner spinner-lg"></span></div>';
    try {
      server = await api.getServer(id);
      upsertServer(server);
    } catch (error) {
      container.innerHTML = `
        <section class="view-page">
          <header class="page-header">
            <div class="page-heading">
              <a class="back-link" href="#/servers">${icon('arrow-left', 15)} All servers</a>
              <h1>Server unavailable</h1>
            </div>
          </header>
          ${errorState({
            title: error?.unavailable ? 'Host engine not connected' : 'This server could not be loaded',
            message: describeError(error),
            command: error?.command || 'get_server',
            retry: false,
            action: '<a class="btn btn-secondary btn-sm" href="#/servers">Back to servers</a>',
          })}
        </section>`;
      return undefined;
    }
  }

  if (!server) {
    container.innerHTML = errorState({
      title: 'Server not found',
      message: 'The host engine did not return this server. It may have been deleted.',
      retry: false,
      action: '<a class="btn btn-secondary btn-sm" href="#/servers">Back to servers</a>',
    });
    return undefined;
  }

  if (server.id !== id && server.id) {
    // Some backends use the folder name as ID. Keep navigation stable.
    if (!params.tab) navigate(`/servers/${encodeURIComponent(server.id)}/overview`, { replace: true });
    return undefined;
  }

  container.innerHTML = `
    <section class="view-page server-page">
      <div id="server-hero"></div>
      <nav class="server-tabs" id="server-tabs" aria-label="Server sections"></nav>
      <div class="server-tab-content" id="server-tab-content"></div>
    </section>
  `;

  const heroRoot = container.querySelector('#server-hero');
  const tabsRoot = container.querySelector('#server-tabs');
  const tabRoot = container.querySelector('#server-tab-content');

  const renderHero = () => {
    if (destroyed) return;
    heroRoot.innerHTML = heroMarkup(server);
    document.title = `${server.name} · NyxFriends`;
    updateBreadcrumb(server, tab);
  };

  const renderTabs = () => {
    if (destroyed) return;
    tabsRoot.innerHTML = TABS.map((entry) => {
      const active = entry.id === tab;
      const badge =
        entry.id === 'players' && server.playersOnline !== null && server.playersOnline !== undefined
          ? `<span class="tab-badge">${server.playersOnline}</span>`
          : '';
      return `<a class="server-tab${active ? ' is-active' : ''}" href="#/servers/${encodeURIComponent(id)}/${entry.id}" ${active ? 'aria-current="page"' : ''}>
        ${icon(entry.icon, 16)}<span>${esc(entry.label)}</span>${badge}
      </a>`;
    }).join('');
  };

  const notifyStatus = () => {
    for (const listener of statusListeners) {
      try {
        listener(server);
      } catch (error) {
        console.warn('[nyx] status listener failed', error);
      }
    }
  };

  const applyServer = (next) => {
    if (!next) return;
    server = { ...server, ...next };
    upsertServer(server);
    renderHero();
    renderTabs();
    notifyStatus();
    if (document.querySelector('#server-tab-content') === tabRoot) updateBreadcrumb(server, tab);
  };

  const copyAddress = async () => {
    if (!server.address) {
      toast('The host engine has not reported an address for this server yet.', { type: 'warning' });
      return;
    }
    const ok = await copyText(server.address);
    toast(ok ? 'Server address copied.' : 'Could not write to the clipboard.', {
      type: ok ? 'success' : 'error',
      duration: 2400,
    });
  };

  const runPower = async (action, button) => {
    if (action === 'stop') {
      const ok = await confirmDialog({
        title: `Stop ${server.name}?`,
        message: 'The world will be saved and every connected player will be disconnected.',
        confirmText: 'Stop server',
        danger: true,
        iconName: 'square',
      });
      if (!ok) return;
    }
    if (action === 'kill') {
      const ok = await confirmDialog({
        title: `Force stop ${server.name}?`,
        message: 'Force stopping can corrupt the world if it is still writing data. Use only if a normal stop hangs.',
        confirmText: 'Force stop',
        danger: true,
        iconName: 'zap',
      });
      if (!ok) return;
    }
    setBusy(button, true);
    const optimistic = action === 'start' ? 'starting' : action === 'restart' ? 'starting' : 'stopping';
    try {
      if (action === 'start') await api.startServer(id);
      else if (action === 'stop') await api.stopServer(id);
      else if (action === 'restart') await api.restartServer(id);
      else if (action === 'kill') await api.killServer(id);
      patchServer(id, { status: optimistic });
      server = { ...server, status: optimistic };
      renderHero();
      renderTabs();
      notifyStatus();
      toastSuccess(
        action === 'start' ? `Starting ${server.name}…` : action === 'restart' ? `Restarting ${server.name}…` : `Stopping ${server.name}…`,
      );
      setTimeout(() => {
        storeRefreshServer(id)
          .then((next) => applyServer(next))
          .catch(() => {});
      }, 2600);
    } catch (error) {
      toastError(error);
      storeRefreshServer(id)
        .then((next) => applyServer(next))
        .catch(() => {});
    } finally {
      setBusy(button, false);
    }
  };

  const refreshHeader = async (button = null) => {
    setBusy(button, true);
    try {
      const next = await api.getServer(id);
      applyServer(next);
    } catch (error) {
      toastError(error);
    } finally {
      setBusy(button, false);
    }
  };

  const broadcast = () => {
    const modal = openModal({
      title: 'Broadcast to the server',
      subtitle: 'Sends a message to every player currently online.',
      size: 'sm',
      body: `
        <label class="field">
          <span class="field-label">Message</span>
          <textarea class="input textarea" data-broadcast-input rows="3" maxlength="240" placeholder="Server restarting in 5 minutes…" autofocus></textarea>
          <span class="field-hint">Delivered through the server console (say).</span>
        </label>`,
      footer: `
        <button class="btn btn-ghost" type="button" data-broadcast-cancel>Cancel</button>
        <button class="btn btn-primary" type="button" data-broadcast-send>${icon('send', 15)} Send message</button>`,
      onMount: ({ dialog, close }) => {
        const input = dialog.querySelector('[data-broadcast-input]');
        const send = async () => {
          const message = input.value.trim();
          if (!message) {
            input.focus();
            return;
          }
          const button = dialog.querySelector('[data-broadcast-send]');
          setBusy(button, true, 'Sending…');
          try {
            await api.broadcastMessage(id, message);
            close();
            toastSuccess('Message sent to the server.');
          } catch (error) {
            toastError(error);
            setBusy(button, false);
          }
        };
        dialog.querySelector('[data-broadcast-send]')?.addEventListener('click', send);
        dialog.querySelector('[data-broadcast-cancel]')?.addEventListener('click', () => close());
        input.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            void send();
          }
        });
        setTimeout(() => input.focus(), 30);
      },
    });
    void modal;
  };

  const openServerMenu = (anchor) => {
    const transitional = ['starting', 'stopping', 'installing', 'updating'].includes(server.status);
    openMenu(anchor, [
      { label: 'Copy address', icon: 'copy', disabled: !server.address, onSelect: copyAddress },
      { label: 'Open server folder', icon: 'folder-open', onSelect: () => api.openPath(id, '').catch(toastError) },
      { label: 'Export console log', icon: 'download', onSelect: () => api.exportLogs(id).then(() => toastSuccess('Console log exported.')).catch(toastError) },
      { separator: true },
      { label: 'Broadcast message', icon: 'send', disabled: server.status !== 'online', onSelect: broadcast },
      { label: 'Restart server', icon: 'rotate-cw', disabled: transitional || server.status !== 'online', onSelect: () => runPower('restart') },
      { label: 'Force stop', icon: 'zap', danger: true, disabled: transitional || server.status !== 'online', onSelect: () => runPower('kill') },
      { separator: true },
      {
        label: 'Duplicate server',
        icon: 'copy',
        disabled: transitional,
        onSelect: async () => {
          const name = await promptDialog({
            title: 'Duplicate server',
            message: 'A new server folder will be created with the same loader and configuration.',
            label: 'New server name',
            value: `${server.name} copy`,
            confirmText: 'Duplicate',
          });
          if (!name) return;
          try {
            const created = await api.duplicateServer(id, name);
            upsertServer(created);
            toastSuccess(`${created.name} was created.`, 'Server duplicated');
          } catch (error) {
            toastError(error);
          }
        },
      },
      {
        label: 'Delete server',
        icon: 'trash',
        danger: true,
        disabled: transitional,
        onSelect: async () => {
          const ok = await confirmDialog({
            title: `Delete ${server.name}?`,
            message: 'This permanently deletes the server folder, worlds, plugins and configuration. It cannot be undone.',
            confirmText: 'Delete server',
            danger: true,
            iconName: 'trash',
            requireText: server.name,
          });
          if (!ok) return;
          try {
            await api.deleteServer(id);
            removeServer(id);
            navigate('/servers');
            toastSuccess(`${server.name} was deleted.`);
          } catch (error) {
            toastError(error);
          }
        },
      },
    ]);
  };

  container.addEventListener('click', (event) => {
    const actionNode = event.target.closest('[data-action]');
    if (actionNode) {
      const action = actionNode.dataset.action;
      if (action === 'copy-address') {
        void copyAddress();
        return;
      }
      if (action === 'server-refresh') {
        void refreshHeader(actionNode);
        return;
      }
      if (['power-start', 'power-stop', 'power-restart', 'power-kill'].includes(action)) {
        void runPower(action.replace('power-', ''), actionNode);
        return;
      }
      if (action === 'open-server-menu') {
        openServerMenu(actionNode);
        return;
      }
      if (action === 'broadcast') {
        broadcast();
        return;
      }
    }
    const menuButton = event.target.closest('[data-menu-toggle]');
    if (menuButton) openServerMenu(menuButton);
  });

  renderHero();
  renderTabs();
  updateBreadcrumb(server, tab);

  /* Live status / install events ---------------------------------- */
  unsubscribers.push(
    listenEvent(EVENTS.status, (payload) => {
      const events = Array.isArray(payload) ? payload : [payload];
      for (const entry of events) {
        const entryId = entry?.id ?? entry?.serverId ?? entry?.server_id;
        if (String(entryId ?? '') !== String(id)) continue;
        const status = entry.status ?? entry.state;
        if (status === undefined) continue;
        const nextStatus = String(status).toLowerCase().includes('run') ? 'online' : String(status).toLowerCase().includes('stop') ? 'offline' : String(status).toLowerCase();
        server = {
          ...server,
          status: ['online', 'starting', 'stopping', 'installing', 'updating', 'error', 'offline'].includes(nextStatus) ? nextStatus : server.status,
          statusDetail: entry.message || entry.statusMessage || '',
        };
        patchServer(id, { status: server.status, statusDetail: server.statusDetail });
        renderHero();
        renderTabs();
        notifyStatus();
      }
    }),
  );
  unsubscribers.push(
    listenEvent(EVENTS.install, (payload) => {
      const entryId = payload?.id ?? payload?.serverId ?? payload?.server_id;
      if (entryId && String(entryId) !== String(id)) return;
      let progress = payload?.percent ?? payload?.progress ?? payload?.percentage;
      if (progress !== undefined && progress !== null) {
        progress = Number(progress);
        if (Number.isFinite(progress) && progress <= 1) progress *= 100;
        server = {
          ...server,
          installProgress: progress,
          status: progress >= 100 || payload?.done ? 'offline' : 'installing',
        };
        patchServer(id, { installProgress: server.installProgress, status: server.status });
        renderHero();
        renderTabs();
        notifyStatus();
      }
    }),
  );

  /* Tab ------------------------------------------------------------- */
  const ctx = {
    id,
    tab,
    get server() {
      return server;
    },
    getServer: () => server,
    setServer: applyServer,
    refreshServer: async () => {
      const next = await api.getServer(id);
      applyServer(next);
      return next;
    },
    refreshHeader,
    openPower: runPower,
    broadcast,
    copyAddress,
    onServerStatus(listener) {
      statusListeners.add(listener);
      return () => statusListeners.delete(listener);
    },
    navigateTab: (nextTab) => navigate(`/servers/${encodeURIComponent(id)}/${nextTab}`),
  };

  try {
    const cleanup = await TAB_RENDERERS[tab](tabRoot, ctx);
    tabCleanup = typeof cleanup === 'function' ? cleanup : null;
  } catch (error) {
    console.error('[nyx] tab render failed', error);
    tabRoot.innerHTML = errorState({
      title: 'This section could not be opened',
      message: error?.message || String(error),
      retry: false,
      action: '<button class="btn btn-secondary btn-sm" type="button" data-action="server-refresh">Reload server</button>',
    });
  }

  // Refresh the header in the background when arriving from a cached list.
  if (!destroyed) {
    api.getServer(id)
      .then((next) => applyServer(next))
      .catch(() => {});
  }

  return () => {
    destroyed = true;
    try {
      tabCleanup?.();
    } catch (error) {
      console.warn('[nyx] tab cleanup failed', error);
    }
    for (const unsubscribe of unsubscribers) {
      try {
        unsubscribe?.();
      } catch {
        /* ignore */
      }
    }
    statusListeners.clear();
  };
}

function heroMarkup(server) {
  const transitional = ['starting', 'stopping', 'installing', 'updating'].includes(server.status);
  const online = server.status === 'online';
  const meta = statusMeta(server.status);
  const powerButton = transitional
    ? `<button class="btn btn-secondary" type="button" disabled><span class="spinner"></span>${esc(meta.label)}</button>`
    : online
      ? `<button class="btn btn-danger-soft" type="button" data-action="power-stop">${icon('square', 15)} Stop</button>`
      : `<button class="btn btn-primary" type="button" data-action="power-start">${icon('play', 15)} Start</button>`;
  const restartButton =
    online && !transitional
      ? `<button class="icon-btn hero-icon-btn" type="button" data-action="power-restart" title="Restart server" aria-label="Restart server">${icon('rotate-cw', 17)}</button>`
      : '';

  const install =
    server.status === 'installing' && server.installProgress !== null && server.installProgress !== undefined
      ? `<div class="hero-install"><span>Installing server software · ${formatPercent(server.installProgress, 0)}</span><div class="progress-track"><span class="progress-fill" style="width:${Math.max(0, Math.min(100, server.installProgress))}%"></span></div></div>`
      : '';

  return `
    <header class="server-hero">
      <div class="server-hero-glow" aria-hidden="true"></div>
      <div class="server-hero-top">
        <a class="back-link" href="#/servers">${icon('arrow-left', 15)} All servers</a>
        <div class="server-hero-actions">
          <button class="icon-btn hero-icon-btn" type="button" data-action="server-refresh" title="Refresh server" aria-label="Refresh server">${icon('refresh-cw', 17)}</button>
          <button class="btn btn-secondary btn-sm" type="button" data-action="broadcast" ${server.status !== 'online' ? 'disabled' : ''}>
            ${icon('send', 15)}<span class="btn-label">Broadcast</span>
          </button>
          ${restartButton}
          ${powerButton}
          <button class="icon-btn hero-icon-btn" type="button" data-action="open-server-menu" aria-label="More server actions">${icon('more-horizontal', 18)}</button>
        </div>
      </div>

      <div class="server-hero-main">
        ${avatar(server.name, { image: server.icon, size: 'xl', status: server.status, seed: server.id || server.name })}
        <div class="server-hero-copy">
          <div class="server-title-row">
            <h1>${esc(server.name)}</h1>
            ${statusPill(server.status)}
          </div>
          <div class="server-subline">
            <span class="server-chip">${icon('box', 14)} ${esc(server.loader)}${server.version && server.version !== '—' ? ` ${esc(server.version)}` : ''}</span>
            <button class="server-chip is-button" type="button" data-action="copy-address" title="Copy server address" ${server.address ? '' : 'disabled'}>
              ${icon('link', 14)} ${esc(server.address || 'Address not reported')} ${icon('copy', 12)}
            </button>
            ${server.world ? `<span class="server-chip">${icon('globe', 14)} ${esc(server.world)}</span>` : ''}
            ${server.statusDetail ? `<span class="server-status-detail">${esc(server.statusDetail)}</span>` : ''}
          </div>
          ${install}
        </div>
      </div>
    </header>
  `;
}

function updateBreadcrumb(server, tab) {
  const label = TABS.find((entry) => entry.id === tab)?.label || 'Overview';
  const root = document.getElementById('breadcrumb');
  if (!root) return;
  root.innerHTML = breadcrumbHtml([
    { label: 'Servers', href: '#/servers' },
    { label: server.name, href: `#/servers/${encodeURIComponent(server.id)}/overview` },
    { label },
  ]);
}
