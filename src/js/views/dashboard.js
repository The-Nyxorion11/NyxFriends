/* Server dashboard: plain server list and lifecycle actions. */

import { api, describeError } from '../core/api.js';
import {
  getServers,
  loadServers,
  removeServer,
  refreshServer,
  subscribe,
  upsertServer,
  getState,
} from '../core/store.js';
import {
  avatar,
  confirmDialog,
  emptyState,
  errorState,
  icon,
  openMenu,
  promptDialog,
  setBusy,
  skeletonCards,
  statusPill,
  toast,
  toastError,
  toastSuccess,
} from '../core/ui.js';
import { escapeHtml as esc } from '../core/utils.js';
import { navigate } from '../core/router.js';

export async function renderDashboard(container) {
  let unsubscribe = null;
  let pollTimer = null;
  let destroyed = false;

  container.innerHTML = `
    <section class="view-page dashboard-page">
      <header class="page-header">
        <div class="page-heading">
          <p class="eyebrow"><span class="eyebrow-dot"></span>Workspace</p>
          <h1>Your servers</h1>
          <p class="page-subtitle">Create worlds and keep every server on this machine running.</p>
        </div>
        <div class="page-actions">
          <a class="btn btn-primary" href="#/servers/new">
            ${icon('plus', 16)}<span>New server</span>
          </a>
        </div>
      </header>

      <section class="collection-panel">
        <div id="servers-collection">${skeletonCards(6)}</div>
      </section>
    </section>
  `;

  const collection = container.querySelector('#servers-collection');

  const update = () => {
    if (destroyed) return;
    const servers = getServers();
    const state = getState();

    if (!servers.length && !state.loaded) {
      collection.innerHTML = skeletonCards(6);
      return;
    }
    if (state.error && !servers.length) {
      const error = state.error;
      collection.innerHTML = errorState({
        title: error?.unavailable ? 'Host engine not connected' : 'Servers could not be loaded',
        message: describeError(error),
        command: error?.command || 'list_servers',
      });
      return;
    }
    if (!servers.length) {
      collection.innerHTML = emptyState({
        iconName: 'servers',
        title: 'No servers on this machine yet',
        description: 'Create your first Minecraft server. Everything stays local.',
        action: `<a class="btn btn-primary" href="#/servers/new">${icon('plus', 16)} Create a server</a>`,
      });
      return;
    }

    collection.innerHTML = `<div class="server-grid">${servers.map(renderServerCard).join('')}</div>`;
  };

  const load = async ({ silent = false } = {}) => {
    try {
      await loadServers({ silent });
    } catch (error) {
      if (!silent) toastError(error);
      update();
    }
  };

  const power = async (id, action, button) => {
    const server = getServers().find((entry) => entry.id === id);
    if (!server) return;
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
        message: 'Force stopping can corrupt the world if it is still saving. Use it only when a normal stop does not respond.',
        confirmText: 'Force stop',
        danger: true,
        iconName: 'zap',
      });
      if (!ok) return;
    }
    setBusy(button, true);
    const optimistic = action === 'start' ? 'starting' : action === 'stop' ? 'stopping' : action === 'restart' ? 'starting' : 'stopping';
    try {
      if (action === 'start') await api.startServer(id);
      else if (action === 'stop') await api.stopServer(id);
      else if (action === 'restart') await api.restartServer(id);
      else if (action === 'kill') await api.killServer(id);
      const { patchServer } = await import('../core/store.js');
      patchServer(id, { status: optimistic });
      toastSuccess(
        action === 'start' ? `Starting ${server.name}…` : action === 'restart' ? `Restarting ${server.name}…` : `Stopping ${server.name}…`,
      );
      setTimeout(() => refreshServer(id).catch(() => {}), 2500);
    } catch (error) {
      toastError(error);
      refreshServer(id).catch(() => {});
    } finally {
      setBusy(button, false);
    }
  };

  const openServerMenu = (anchor, id) => {
    const server = getServers().find((entry) => entry.id === id);
    if (!server) return;
    const transitional = ['starting', 'stopping', 'installing', 'updating'].includes(server.status);
    const items = [
      { label: 'Open control panel', icon: 'terminal', onSelect: () => navigate(`/servers/${encodeURIComponent(id)}/overview`) },
      {
        label: 'Copy address',
        icon: 'copy',
        disabled: !server.address,
        onSelect: () => copyAddress(server),
      },
      { separator: true },
      server.status === 'online'
        ? { label: 'Stop server', icon: 'square', onSelect: () => power(id, 'stop') }
        : { label: 'Start server', icon: 'play', disabled: transitional, onSelect: () => power(id, 'start') },
      { label: 'Restart server', icon: 'rotate-cw', disabled: transitional || server.status !== 'online', onSelect: () => power(id, 'restart') },
      { label: 'Force stop', icon: 'zap', danger: true, disabled: transitional || server.status !== 'online', onSelect: () => power(id, 'kill') },
      { separator: true },
      {
        label: 'Duplicate server',
        icon: 'copy',
        disabled: transitional,
        onSelect: async () => {
          const name = await promptDialog({
            title: 'Duplicate server',
            message: 'A new folder will be created with the same loader, version and configuration.',
            label: 'New server name',
            value: `${server.name} copy`,
            confirmText: 'Duplicate',
          });
          if (!name) return;
          try {
            const created = await api.duplicateServer(id, name);
            upsertServer(created);
            toastSuccess(`Duplicated as ${created.name}.`, 'Server created');
          } catch (error) {
            toastError(error);
          }
        },
      },
      {
        label: 'Open server folder',
        icon: 'folder-open',
        onSelect: () => api.openPath(id, '').catch(toastError),
      },
      { separator: true },
      {
        label: 'Delete server',
        icon: 'trash',
        danger: true,
        disabled: transitional,
        onSelect: async () => {
          const ok = await confirmDialog({
            title: `Delete ${server.name}?`,
            message: 'This permanently removes the server folder, including worlds and configuration. This cannot be undone.',
            confirmText: 'Delete server',
            danger: true,
            iconName: 'trash',
            requireText: server.name,
          });
          if (!ok) return;
          try {
            await api.deleteServer(id);
            removeServer(id);
            toastSuccess(`${server.name} was deleted.`);
          } catch (error) {
            toastError(error);
          }
        },
      },
    ];
    openMenu(anchor, items);
  };

  const copyAddress = async (server) => {
    if (!server.address) {
      toast('The host engine did not report an address for this server.', { type: 'warning' });
      return;
    }
    const { copyText } = await import('../core/utils.js');
    const ok = await copyText(server.address);
    toast(ok ? 'Server address copied to the clipboard.' : 'Could not access the clipboard.', {
      type: ok ? 'success' : 'error',
      duration: 2600,
    });
  };

  container.addEventListener('click', (event) => {
    const actionNode = event.target.closest('[data-action]');
    if (actionNode) {
      const action = actionNode.dataset.action;
      if (action === 'retry') {
        load();
        return;
      }
      if (action === 'open-menu') {
        event.preventDefault();
        event.stopPropagation();
        openServerMenu(actionNode, actionNode.dataset.id);
        return;
      }
      if (action === 'copy-address') {
        event.preventDefault();
        const server = getServers().find((entry) => entry.id === actionNode.dataset.id);
        if (server) void copyAddress(server);
        return;
      }
      if (['power-start', 'power-stop', 'power-restart', 'power-kill'].includes(action)) {
        event.preventDefault();
        event.stopPropagation();
        power(actionNode.dataset.id, action.replace('power-', ''), actionNode);
        return;
      }
    }

    const menuButton = event.target.closest('[data-menu-toggle]');
    if (menuButton) {
      openServerMenu(menuButton, menuButton.dataset.id);
      return;
    }

    const card = event.target.closest('[data-server-card]');
    if (card && !event.target.closest('a, button, input, select')) {
      navigate(`/servers/${encodeURIComponent(card.dataset.serverCard)}/overview`);
    }
  });

  container.addEventListener('keydown', (event) => {
    const card = event.target.closest('[data-server-card]');
    if (!card || event.target !== card) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      navigate(`/servers/${encodeURIComponent(card.dataset.serverCard)}/overview`);
    }
  });

  unsubscribe = subscribe((state) => {
    if (destroyed) return;
    if (!state.loading || state.loaded) update();
  });
  update();
  await load();

  pollTimer = setInterval(() => {
    if (document.hidden || destroyed) return;
    load({ silent: true });
  }, 20000);

  return () => {
    destroyed = true;
    unsubscribe?.();
    clearInterval(pollTimer);
  };
}

function renderServerCard(server) {
  const transitional = ['starting', 'stopping', 'installing', 'updating'].includes(server.status);

  const powerButton = transitional
    ? `<button class="btn btn-secondary btn-sm server-power" type="button" disabled>
        <span class="spinner"></span>${server.status === 'starting' || server.status === 'installing' ? 'Starting' : 'Stopping'}
      </button>`
    : server.status === 'online'
      ? `<button class="btn btn-danger-soft btn-sm server-power" type="button" data-action="power-stop" data-id="${esc(server.id)}">
          ${icon('square', 14)}<span>Stop</span>
        </button>`
      : `<button class="btn btn-primary btn-sm server-power" type="button" data-action="power-start" data-id="${esc(server.id)}">
          ${icon('play', 14)}<span>Start</span>
        </button>`;

  const address = server.address || 'Address not reported';
  return `
    <article class="server-card" data-server-card="${esc(server.id)}" tabindex="0" aria-label="${esc(server.name)} server">
      <div class="server-card-head">
        ${avatar(server.name, { image: server.icon, size: 'md', status: server.status, seed: server.id || server.name })}
        <div class="server-card-title">
          <a class="server-name" href="#/servers/${encodeURIComponent(server.id)}/overview">${esc(server.name)}</a>
          <span class="server-meta">${esc(server.loader)}${server.version && server.version !== '—' ? ` · ${esc(server.version)}` : ''}</span>
        </div>
        ${statusPill(server.status)}
        <button class="icon-btn server-menu" type="button" data-action="open-menu" data-id="${esc(server.id)}" aria-label="Server actions">
          ${icon('more-horizontal', 17)}
        </button>
      </div>

      <button class="server-address" type="button" data-action="copy-address" data-id="${esc(server.id)}" title="Copy server address">
        ${icon('link', 14)}
        <span>${esc(address)}</span>
        ${icon('copy', 13, 'address-copy-icon')}
      </button>

      ${
        server.status === 'installing' && server.installProgress !== null
          ? `<div class="server-install"><span>Installing ${server.installProgress}%</span><div class="progress-track"><span class="progress-fill" style="width:${Math.max(0, Math.min(100, server.installProgress))}%"></span></div></div>`
          : ''
      }

      <div class="server-card-foot">
        <span class="server-world" title="Active world">${icon('globe', 14)} ${esc(server.world || 'World not reported')}</span>
        <div class="server-actions">
          <a class="btn btn-ghost btn-sm" href="#/servers/${encodeURIComponent(server.id)}/overview">
            <span class="btn-label">Open panel</span>${icon('chevron-right', 14)}
          </a>
          ${powerButton}
        </div>
      </div>
    </article>
  `;
}
