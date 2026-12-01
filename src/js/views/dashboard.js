/* Server dashboard: list, stats, filters and lifecycle actions. */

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
  inlineError,
  meter,
  openMenu,
  promptDialog,
  setBusy,
  skeletonCards,
  statusPill,
  toast,
  toastError,
  toastSuccess,
} from '../core/ui.js';
import {
  escapeHtml as esc,
  formatDuration,
  formatMemoryMb,
  formatNumber,
  formatPercent,
  formatUptime,
  humanizeKey,
  percent,
} from '../core/utils.js';
import { navigate } from '../core/router.js';

const viewState = {
  search: '',
  status: 'all',
  sort: 'default',
  layout: 'grid',
};

let mounted = false;

const STATUS_FILTERS = [
  { value: 'all', label: 'All statuses' },
  { value: 'online', label: 'Online' },
  { value: 'busy', label: 'Starting / stopping' },
  { value: 'offline', label: 'Offline' },
  { value: 'error', label: 'Crashed' },
];

const SORTS = [
  { value: 'default', label: 'Default order' },
  { value: 'name', label: 'Name (A–Z)' },
  { value: 'status', label: 'Status' },
  { value: 'players', label: 'Players online' },
  { value: 'memory', label: 'Memory usage' },
  { value: 'recent', label: 'Recently active' },
];

export async function renderDashboard(container) {
  mounted = true;
  let unsubscribe = null;
  let pollTimer = null;
  let destroyed = false;

  container.innerHTML = `
    <section class="view-page dashboard-page">
      <header class="page-header">
        <div class="page-heading">
          <p class="eyebrow"><span class="eyebrow-dot"></span>Workspace</p>
          <h1>Your servers</h1>
          <p class="page-subtitle">Create worlds, manage players and keep every server on this machine running.</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-ghost" type="button" data-action="import-server">
            ${icon('folder-open', 16)}<span class="btn-label">Import folder</span>
          </button>
          <button class="btn btn-secondary" type="button" data-action="refresh">
            ${icon('refresh-cw', 16)}<span class="btn-label">Refresh</span>
          </button>
          <a class="btn btn-primary" href="#/servers/new">
            ${icon('plus', 16)}<span>New server</span>
          </a>
        </div>
      </header>

      <div class="stats-grid" id="dashboard-stats">${renderStats([])}</div>

      <section class="collection-panel">
        <div class="collection-toolbar">
          <div class="search-field">
            ${icon('search', 16)}
            <input class="input search-input" type="search" placeholder="Search servers, loaders or addresses…" data-filter="search" autocomplete="off" />
            <kbd>Ctrl K</kbd>
          </div>
          <div class="toolbar-group">
            <label class="select-wrap" aria-label="Filter by status">
              ${icon('filter', 15)}
              <select class="input compact-select" data-filter="status">
                ${STATUS_FILTERS.map((entry) => `<option value="${entry.value}">${esc(entry.label)}</option>`).join('')}
              </select>
            </label>
            <label class="select-wrap" aria-label="Sort servers">
              ${icon('sliders', 15)}
              <select class="input compact-select" data-filter="sort">
                ${SORTS.map((entry) => `<option value="${entry.value}">${esc(entry.label)}</option>`).join('')}
              </select>
            </label>
            <div class="segmented" role="group" aria-label="Layout">
              <button class="segmented-btn is-active" type="button" data-layout="grid" aria-pressed="true" title="Grid view">
                ${icon('grid', 16)}
              </button>
              <button class="segmented-btn" type="button" data-layout="list" aria-pressed="false" title="List view">
                ${icon('list', 16)}
              </button>
            </div>
          </div>
        </div>

        <div class="collection-meta">
          <span id="collection-count">Loading servers…</span>
          <span class="collection-meta-spacer"></span>
          <span class="live-indicator" id="live-indicator"><span class="status-dot is-pulsing"></span>Live</span>
        </div>

        <div id="servers-collection">${skeletonCards(6)}</div>
      </section>
    </section>
  `;

  const statsRoot = container.querySelector('#dashboard-stats');
  const collection = container.querySelector('#servers-collection');
  const countLabel = container.querySelector('#collection-count');
  const searchInput = container.querySelector('[data-filter="search"]');
  const statusSelect = container.querySelector('[data-filter="status"]');
  const sortSelect = container.querySelector('[data-filter="sort"]');
  const layoutButtons = [...container.querySelectorAll('[data-layout]')];
  const liveIndicator = container.querySelector('#live-indicator');

  const applyLayout = () => {
    collection.classList.toggle('is-list', viewState.layout === 'list');
    layoutButtons.forEach((button) => {
      const active = button.dataset.layout === viewState.layout;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  };

  const filtered = () => {
    const servers = getServers();
    const query = viewState.search.trim().toLowerCase();
    const statusFilter = viewState.status;
    const list = servers.filter((server) => {
      if (query) {
        const haystack = [server.name, server.loader, server.version, server.address, server.world, ...(server.tags || [])]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      if (statusFilter === 'all') return true;
      if (statusFilter === 'busy') return ['starting', 'stopping', 'installing', 'updating'].includes(server.status);
      return server.status === statusFilter;
    });
    return sortServers(list, viewState.sort);
  };

  const update = () => {
    if (destroyed) return;
    const servers = getServers();
    const state = getState();
    statsRoot.innerHTML = renderStats(servers);
    applyLayout();

    if (!servers.length && !state.loaded) {
      collection.innerHTML = skeletonCards(6);
      countLabel.textContent = 'Loading servers…';
      return;
    }
    if (state.error && !servers.length) {
      const error = state.error;
      collection.innerHTML = errorState({
        title: error?.unavailable ? 'Host engine not connected' : 'Servers could not be loaded',
        message: describeError(error),
        command: error?.command || 'list_servers',
      });
      countLabel.textContent = 'Servers unavailable';
      liveIndicator.classList.add('is-offline');
      return;
    }
    liveIndicator.classList.remove('is-offline');
    if (!servers.length) {
      collection.innerHTML = emptyState({
        iconName: 'servers',
        title: 'No servers on this machine yet',
        description: 'Create your first Minecraft server, or import an existing server folder. Everything stays local.',
        action: `
          <a class="btn btn-primary" href="#/servers/new">${icon('plus', 16)} Create a server</a>
          <button class="btn btn-secondary" type="button" data-action="import-server">${icon('folder-open', 16)} Import folder</button>
        `,
      });
      countLabel.textContent = '0 servers';
      return;
    }

    const visible = filtered();
    countLabel.innerHTML = `${formatNumber(visible.length)} of ${formatNumber(servers.length)} server${servers.length === 1 ? '' : 's'}`;
    if (!visible.length) {
      collection.innerHTML = emptyState({
        iconName: 'search',
        title: 'No servers match these filters',
        description: 'Try another search term or reset the status filter.',
        action: '<button class="btn btn-secondary btn-sm" type="button" data-action="clear-filters">Clear filters</button>',
      });
      return;
    }
    collection.innerHTML = `<div class="server-grid">${visible.map(renderServerCard).join('')}</div>`;
    collection.classList.toggle('is-list', viewState.layout === 'list');
  };

  const load = async ({ silent = false } = {}) => {
    try {
      await loadServers({ silent });
      if (!silent) liveIndicator.classList.remove('is-offline');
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

  const importFolder = async () => {
    const path = await promptDialog({
      title: 'Import an existing server',
      message: 'Enter the folder that contains <code>server.properties</code> or the server jar. The UI will show whatever the host engine discovers.',
      label: 'Server folder path',
      placeholder: '/home/you/servers/survival',
      confirmText: 'Import server',
      validate: (value) => (value ? null : 'Enter the folder path.'),
    });
    if (!path) return;
    try {
      const server = await api.importServer(path);
      upsertServer(server);
      toastSuccess(`${server.name} was imported.`, 'Server ready');
      if (server.id) navigate(`/servers/${encodeURIComponent(server.id)}/overview`);
    } catch (error) {
      toastError(error);
    }
  };

  container.addEventListener('click', (event) => {
    const actionNode = event.target.closest('[data-action]');
    if (actionNode) {
      const action = actionNode.dataset.action;
      if (action === 'retry') {
        load();
        return;
      }
      if (action === 'refresh') {
        void (async () => {
          setBusy(actionNode, true);
          await load();
          setBusy(actionNode, false);
        })();
        return;
      }
      if (action === 'import-server') {
        void importFolder();
        return;
      }
      if (action === 'clear-filters') {
        viewState.search = '';
        viewState.status = 'all';
        searchInput.value = '';
        statusSelect.value = 'all';
        update();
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

  searchInput.value = viewState.search;
  statusSelect.value = viewState.status;
  sortSelect.value = viewState.sort;
  searchInput.addEventListener('input', () => {
    viewState.search = searchInput.value;
    update();
  });
  statusSelect.addEventListener('change', () => {
    viewState.status = statusSelect.value;
    update();
  });
  sortSelect.addEventListener('change', () => {
    viewState.sort = sortSelect.value;
    update();
  });
  layoutButtons.forEach((button) => {
    button.addEventListener('click', () => {
      viewState.layout = button.dataset.layout;
      update();
    });
  });

  unsubscribe = subscribe((state) => {
    if (destroyed) return;
    if (!state.loading || state.loaded) update();
  });
  applyLayout();
  await load();

  pollTimer = setInterval(() => {
    if (document.hidden || destroyed) return;
    load({ silent: true });
  }, 20000);

  return () => {
    destroyed = true;
    mounted = false;
    unsubscribe?.();
    clearInterval(pollTimer);
  };
}

function sortServers(list, sort) {
  const copy = [...list];
  const rank = { online: 0, starting: 1, installing: 1, updating: 1, stopping: 2, error: 3, offline: 4, unknown: 5 };
  if (sort === 'name') copy.sort((a, b) => a.name.localeCompare(b.name));
  else if (sort === 'status') copy.sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9) || a.name.localeCompare(b.name));
  else if (sort === 'players') copy.sort((a, b) => (b.playersOnline ?? -1) - (a.playersOnline ?? -1) || a.name.localeCompare(b.name));
  else if (sort === 'memory') copy.sort((a, b) => (b.memoryUsedMb ?? -1) - (a.memoryUsedMb ?? -1) || a.name.localeCompare(b.name));
  else if (sort === 'recent') {
    copy.sort((a, b) => timestamp(b.lastStartedAt || b.updatedAt || b.createdAt) - timestamp(a.lastStartedAt || a.updatedAt || a.createdAt));
  }
  return copy;
}

function timestamp(value) {
  if (!value) return 0;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

function sum(values) {
  const numbers = values.filter((value) => typeof value === 'number' && Number.isFinite(value));
  return numbers.length ? numbers.reduce((total, value) => total + value, 0) : null;
}

function renderStats(servers) {
  const online = servers.filter((server) => server.status === 'online');
  const totalPlayers = sum(servers.map((server) => server.playersOnline));
  const totalSlots = sum(servers.map((server) => server.playersMax));
  const memoryUsed = sum(servers.map((server) => server.memoryUsedMb));
  const memoryMax = sum(servers.map((server) => server.memoryMaxMb));
  const cpuValues = servers.map((server) => server.cpuPercent).filter((value) => typeof value === 'number');
  const cpu = cpuValues.length ? cpuValues.reduce((total, value) => total + value, 0) / cpuValues.length : null;
  const memoryPercentValue = percent(memoryUsed, memoryMax);

  return `
    <article class="stat-card">
      <span class="stat-icon tone-accent">${icon('servers', 20)}</span>
      <div class="stat-copy">
        <span class="stat-label">Servers</span>
        <strong>${formatNumber(servers.length)}</strong>
        <span class="stat-sub">${online.length ? `${formatNumber(online.length)} online now` : servers.length ? 'None online' : 'No servers yet'}</span>
      </div>
    </article>
    <article class="stat-card">
      <span class="stat-icon tone-success">${icon('users', 20)}</span>
      <div class="stat-copy">
        <span class="stat-label">Players online</span>
        <strong>${totalPlayers === null ? '—' : formatNumber(totalPlayers)}${totalSlots ? `<small>/ ${formatNumber(totalSlots)}</small>` : ''}</strong>
        <span class="stat-sub">${online.length ? `Across ${formatNumber(online.length)} running server${online.length === 1 ? '' : 's'}` : 'No live player data'}</span>
      </div>
    </article>
    <article class="stat-card stat-card-meter">
      <span class="stat-icon tone-warning">${icon('memory', 20)}</span>
      <div class="stat-copy">
        <span class="stat-label">Memory in use</span>
        <strong>${memoryUsed === null ? '—' : formatMemoryMb(memoryUsed)}</strong>
        <span class="stat-sub">${memoryMax ? `of ${formatMemoryMb(memoryMax)} allocated` : 'No allocation reported'}</span>
      </div>
      ${meter(memoryPercentValue, { tone: 'warning', label: 'Allocated memory in use' })}
    </article>
    <article class="stat-card">
      <span class="stat-icon tone-cool">${icon('cpu', 20)}</span>
      <div class="stat-copy">
        <span class="stat-label">Average CPU</span>
        <strong>${cpu === null ? '—' : formatPercent(cpu, 0)}</strong>
        <span class="stat-sub">${cpuValues.length ? `From ${cpuValues.length} reporting server${cpuValues.length === 1 ? '' : 's'}` : 'No live CPU data'}</span>
      </div>
    </article>
  `;
}

function renderServerCard(server) {
  const transitional = ['starting', 'stopping', 'installing', 'updating'].includes(server.status);
  const memoryPercentValue = server.memoryPercent ?? percent(server.memoryUsedMb, server.memoryMaxMb);
  const playersText =
    server.playersOnline === null && server.playersMax === null
      ? '—'
      : `${server.playersOnline === null ? '—' : formatNumber(server.playersOnline)}${server.playersMax ? ` / ${formatNumber(server.playersMax)}` : ''}`;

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

      <div class="server-metrics">
        <div class="server-metric">
          <span class="metric-icon">${icon('users', 15)}</span>
          <div>
            <span class="metric-label">Players</span>
            <strong>${playersText}</strong>
          </div>
        </div>
        <div class="server-metric">
          <span class="metric-icon">${icon('clock', 15)}</span>
          <div>
            <span class="metric-label">Uptime</span>
            <strong>${server.status === 'online' ? formatUptime(server.uptimeSecs) : server.status === 'offline' ? 'Offline' : formatDuration(server.uptimeSecs)}</strong>
          </div>
        </div>
        <div class="server-metric">
          <span class="metric-icon">${icon('cpu', 15)}</span>
          <div>
            <span class="metric-label">CPU</span>
            <strong>${formatPercent(server.cpuPercent, 0)}</strong>
          </div>
        </div>
        <div class="server-metric">
          <span class="metric-icon">${icon('memory', 15)}</span>
          <div>
            <span class="metric-label">Memory</span>
            <strong>${server.memoryUsedMb !== null ? formatMemoryMb(server.memoryUsedMb) : memoryPercentValue === null ? '—' : formatPercent(memoryPercentValue, 0)}</strong>
          </div>
        </div>
      </div>

      ${memoryPercentValue !== null ? meter(memoryPercentValue, { tone: memoryPercentValue > 88 ? 'danger' : memoryPercentValue > 70 ? 'warning' : 'accent', label: 'Memory usage' }) : ''}

      ${
        server.status === 'installing' && server.installProgress !== null
          ? `<div class="server-install"><span>Installing ${formatPercent(server.installProgress, 0)}</span><div class="progress-track"><span class="progress-fill" style="width:${Math.max(0, Math.min(100, server.installProgress))}%"></span></div></div>`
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
