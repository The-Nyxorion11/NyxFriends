/* Players tab: online, whitelist, operators and bans with moderation actions. */

import { api } from '../../core/api.js';
import { icon } from '../../core/icons.js';
import {
  emptyState,
  inlineError,
  openMenu,
  openModal,
  setBusy,
  statusPill,
  toast,
  toastError,
  toastSuccess,
} from '../../core/ui.js';
import {
  avatarGradient,
  escapeHtml as esc,
  formatDuration,
  formatNumber,
  formatRelativeTime,
  humanizeKey,
} from '../../core/utils.js';

const CATEGORIES = [
  { id: 'online', label: 'Online', icon: 'users' },
  { id: 'whitelist', label: 'Whitelist', icon: 'shield' },
  { id: 'operators', label: 'Operators', icon: 'crown' },
  { id: 'banned', label: 'Banned', icon: 'ban' },
];

export async function renderPlayers(root, ctx) {
  let data = { online: [], whitelist: [], operators: [], banned: [], all: [] };
  let category = 'online';
  let query = '';
  let loading = true;
  let loadError = null;
  let destroyed = false;
  let server = ctx.getServer();
  let pollTimer = null;
  let unsubStatus = null;

  root.innerHTML = `
    <div class="tab-page players-page">
      <section class="panel-card">
        <header class="panel-head players-head">
          <div>
            <h2>Player management</h2>
            <p>See who is connected and manage the server's allow lists.</p>
          </div>
          <div class="panel-actions">
            <button class="icon-btn" type="button" data-players-refresh title="Refresh players" aria-label="Refresh players">${icon('refresh-cw', 16)}</button>
            <button class="btn btn-primary btn-sm" type="button" data-add-player>${icon('user-plus', 15)} Add player</button>
          </div>
        </header>

        <div class="players-toolbar">
          <div class="category-tabs" role="tablist" aria-label="Player lists">
            ${CATEGORIES.map(
              (entry) => `
              <button class="category-tab${entry.id === category ? ' is-active' : ''}" type="button" role="tab" aria-selected="${entry.id === category}" data-category="${entry.id}">
                ${icon(entry.icon, 15)}<span>${entry.label}</span><span class="category-count" data-count="${entry.id}">—</span>
              </button>`,
            ).join('')}
          </div>
          <div class="players-tools">
            <div class="search-field compact">
              ${icon('search', 14)}
              <input class="input search-input" type="search" placeholder="Find a player…" data-player-search autocomplete="off" />
            </div>
          </div>
        </div>

        <div id="players-status-note"></div>
        <div id="players-table" class="players-table">${loadingMarkup()}</div>
      </section>
    </div>
  `;

  const tableRoot = root.querySelector('#players-table');
  const noteRoot = root.querySelector('#players-status-note');
  const searchInput = root.querySelector('[data-player-search]');
  const countNodes = [...root.querySelectorAll('[data-count]')];

  const currentList = () => {
    const list = data[category] || [];
    if (!query) return list;
    return list.filter((player) => player.name.toLowerCase().includes(query));
  };

  const renderStatusNote = () => {
    if (server.status === 'online') {
      noteRoot.innerHTML = '';
      return;
    }
    noteRoot.innerHTML = `<div class="notice notice-muted">${icon('info', 16)}<p>The server is offline. Whitelist, operator and ban lists are still editable${category === 'online' ? '; start the server to see connected players.' : '.'}</p></div>`;
  };

  const render = () => {
    if (destroyed) return;
    countNodes.forEach((node) => {
      const value = (data[node.dataset.count] || []).length;
      node.textContent = formatNumber(value);
    });
    root.querySelectorAll('[data-category]').forEach((node) => {
      const active = node.dataset.category === category;
      node.classList.toggle('is-active', active);
      node.setAttribute('aria-selected', String(active));
    });
    renderStatusNote();

    if (loading) {
      tableRoot.innerHTML = loadingMarkup();
      return;
    }
    if (loadError) {
      tableRoot.innerHTML = inlineError(`Players could not be loaded: ${loadError?.message || loadError}`, {
        command: loadError?.command || 'list_players',
      });
      return;
    }
    const list = currentList();
    if (!list.length) {
      tableRoot.innerHTML = emptyState({
        iconName: CATEGORIES.find((entry) => entry.id === category)?.icon || 'users',
        title: emptyTitle(category, Boolean(query)),
        description: emptyDescription(category, Boolean(query)),
        action:
          category !== 'online'
            ? `<button class="btn btn-primary btn-sm" type="button" data-add-player>${icon('user-plus', 15)} Add player</button>`
            : '',
      });
      return;
    }
    tableRoot.innerHTML = `
      <div class="player-table-head">
        <span>Player</span>
        <span>Status</span>
        <span>Role</span>
        <span>Last seen</span>
        <span></span>
      </div>
      <div class="player-table-body">
        ${list.map((player) => playerRow(player, category, server)).join('')}
      </div>
    `;
  };

  const load = async ({ silent = false } = {}) => {
    if (!silent) {
      loading = true;
      loadError = null;
      render();
    }
    try {
      data = await api.listPlayers(ctx.id);
      loading = false;
      loadError = null;
      render();
    } catch (error) {
      loading = false;
      loadError = error;
      render();
      if (!silent) toastError(error);
    }
  };

  const runAction = async (player, action, label) => {
    try {
      await api.playerAction(ctx.id, action, player.name);
      toastSuccess(`${label}: ${player.name}`, 'Player updated');
      await load({ silent: true });
    } catch (error) {
      toastError(error);
    }
  };

  const confirmAndRun = async (player, action, options) => {
    const { title, message, confirmText, danger = false } = options;
    const { confirmDialog } = await import('../../core/ui.js');
    const ok = await confirmDialog({ title, message, confirmText, danger, iconName: danger ? 'ban' : 'user' });
    if (!ok) return;
    await runAction(player, action, confirmText);
  };

  const openPlayerMenu = (anchor, player) => {
    const items = [];
    if (player.banned) {
      items.push({ label: 'Unban player', icon: 'check-circle', onSelect: () => runAction(player, 'unban', 'Unbanned') });
    } else {
      items.push(
        player.op
          ? { label: 'Remove operator', icon: 'crown', onSelect: () => runAction(player, 'deop', 'Removed operator') }
          : { label: 'Make operator', icon: 'crown', onSelect: () => runAction(player, 'op', 'Made operator') },
        player.whitelisted
          ? { label: 'Remove from whitelist', icon: 'shield', onSelect: () => runAction(player, 'whitelist_remove', 'Removed from whitelist') }
          : { label: 'Add to whitelist', icon: 'shield-check', onSelect: () => runAction(player, 'whitelist_add', 'Added to whitelist') },
        { separator: true },
        {
          label: 'Kick player',
          icon: 'x-circle',
          disabled: !player.online,
          onSelect: () =>
            confirmAndRun(player, 'kick', {
              title: `Kick ${player.name}?`,
              message: 'The player will be disconnected but can reconnect immediately unless they are banned.',
              confirmText: 'Kick player',
              danger: true,
            }),
        },
        {
          label: 'Ban player',
          icon: 'ban',
          danger: true,
          onSelect: () =>
            confirmAndRun(player, 'ban', {
              title: `Ban ${player.name}?`,
              message: 'Banned players cannot reconnect until you unban them from this page.',
              confirmText: 'Ban player',
              danger: true,
            }),
        },
      );
    }
    if (player.online) {
      items.push({ separator: true }, { label: 'Copy username', icon: 'copy', onSelect: () => copyName(player.name) });
    }
    openMenu(anchor, items);
  };

  const addPlayer = () => {
    const modal = openModal({
      title: 'Add a player',
      subtitle: 'Whitelist a username and optionally grant operator rights.',
      size: 'sm',
      body: `
        <label class="field">
          <span class="field-label">Minecraft username</span>
          <input class="input" type="text" data-add-name placeholder="Notch" autocomplete="off" spellcheck="false" autofocus />
          <span class="field-hint">Use the exact case-sensitive Java username.</span>
        </label>
        <div class="toggle-stack">
          <label class="toggle-field">
            <span class="toggle-copy"><span class="field-label">Add to whitelist</span><span class="field-hint">Allow this player to join when the whitelist is enabled.</span></span>
            <input class="toggle-input" type="checkbox" data-add-whitelist checked />
            <span class="toggle-ui"></span>
          </label>
          <label class="toggle-field">
            <span class="toggle-copy"><span class="field-label">Grant operator</span><span class="field-hint">Operators can run administrative commands in-game.</span></span>
            <input class="toggle-input" type="checkbox" data-add-op />
            <span class="toggle-ui"></span>
          </label>
        </div>`,
      footer: `
        <button class="btn btn-ghost" type="button" data-add-cancel>Cancel</button>
        <button class="btn btn-primary" type="button" data-add-submit>${icon('user-plus', 15)} Add player</button>`,
      onMount: ({ dialog, close }) => {
        const nameInput = dialog.querySelector('[data-add-name]');
        const whitelist = dialog.querySelector('[data-add-whitelist]');
        const op = dialog.querySelector('[data-add-op]');
        const submit = dialog.querySelector('[data-add-submit]');
        const submitForm = async () => {
          const name = nameInput.value.trim();
          if (!name) {
            nameInput.focus();
            return;
          }
          if (!whitelist.checked && !op.checked) {
            toast('Choose whitelist, operator, or both.', { type: 'warning' });
            return;
          }
          setBusy(submit, true);
          try {
            if (whitelist.checked) await api.playerAction(ctx.id, 'whitelist_add', name);
            if (op.checked) await api.playerAction(ctx.id, 'op', name);
            close();
            toastSuccess(`${name} was added.`, 'Player updated');
            await load({ silent: true });
          } catch (error) {
            toastError(error);
            setBusy(submit, false);
          }
        };
        submit.addEventListener('click', submitForm);
        dialog.querySelector('[data-add-cancel]')?.addEventListener('click', () => close());
        nameInput.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            void submitForm();
          }
        });
        setTimeout(() => nameInput.focus(), 30);
      },
    });
    void modal;
  };

  root.addEventListener('click', (event) => {
    const categoryButton = event.target.closest('[data-category]');
    if (categoryButton) {
      category = categoryButton.dataset.category;
      render();
      return;
    }
    if (event.target.closest('[data-add-player]')) {
      addPlayer();
      return;
    }
    if (event.target.closest('[data-players-refresh]')) {
      void load();
      return;
    }
    const manage = event.target.closest('[data-manage-player]');
    if (manage) {
      const player = findPlayer(data, manage.dataset.player);
      if (player) openPlayerMenu(manage, player);
    }
  });

  searchInput.addEventListener('input', () => {
    query = searchInput.value.trim().toLowerCase();
    render();
  });

  unsubStatus = ctx.onServerStatus((next) => {
    const wasOnline = server.status === 'online';
    server = next;
    if (wasOnline !== (server.status === 'online')) {
      render();
      void load({ silent: true });
    }
  });

  await load();
  pollTimer = setInterval(() => {
    if (document.hidden || destroyed) return;
    if (server.status === 'online') load({ silent: true });
  }, 20000);

  return () => {
    destroyed = true;
    clearInterval(pollTimer);
    unsubStatus?.();
  };
}

async function copyName(name) {
  const { copyText } = await import('../../core/utils.js');
  const { toast } = await import('../../core/ui.js');
  const ok = await copyText(name);
  toast(ok ? `Copied ${name}.` : 'Could not copy the username.', { type: ok ? 'success' : 'error', duration: 2200 });
}

function findPlayer(data, id) {
  return data.all.find((player) => player.id === id || player.name === id) || null;
}

function playerRow(player, category, server) {
  const role = player.banned ? 'Banned' : player.op ? 'Operator' : player.whitelisted ? 'Whitelisted' : 'Member';
  const roleIcon = player.banned ? 'ban' : player.op ? 'crown' : player.whitelisted ? 'shield' : 'user';
  return `
    <div class="player-row">
      <div class="player-cell">
        <span class="player-avatar" style="background:${avatarGradient(player.name)}">${esc(player.name.slice(0, 2).toUpperCase())}</span>
        <div class="player-identity">
          <strong>${esc(player.name)}</strong>
          <span>${player.uuid ? esc(shortUuid(player.uuid)) : 'Java player'}</span>
        </div>
        ${player.op ? `<span class="player-badge" title="Operator">${icon('crown', 11)} OP</span>` : ''}
        ${player.banned ? `<span class="player-badge is-danger" title="Banned">${icon('ban', 11)} Banned</span>` : ''}
      </div>
      <div class="player-cell-status">
        <span class="status-pill ${player.online ? 'tone-success' : 'tone-neutral'} ${player.online ? '' : 'is-quiet'}">
          <span class="status-dot${player.online ? ' is-pulsing' : ''}"></span>
          <span>${player.online ? 'Online' : 'Offline'}</span>
        </span>
        ${player.ping !== null && player.permission !== undefined ? '' : ''}
        ${player.online && player.ping !== null ? `<span class="player-ping">${formatNumber(player.ping)} ms</span>` : ''}
      </div>
      <div class="player-role">
        <span class="role-chip">${icon(roleIcon, 12)} ${role}</span>
      </div>
      <div class="player-last-seen">
        ${player.lastSeen ? esc(formatRelativeTime(player.lastSeen)) : player.online ? '<span class="text-success">Now</span>' : '—'}
        ${player.playtimeSecs ? `<small>${formatDuration(player.playtimeSecs)} played</small>` : ''}
      </div>
      <div class="player-row-actions">
        <button class="icon-btn" type="button" data-manage-player="${esc(player.id)}" aria-label="Manage ${esc(player.name)}" title="Manage player">
          ${icon('more-horizontal', 16)}
        </button>
      </div>
    </div>
  `;
}

function shortUuid(uuid) {
  return uuid.length > 13 ? uuid.slice(0, 8) : uuid;
}

function loadingMarkup() {
  return `
    <div class="player-loading">
      ${Array.from({ length: 5 })
        .map(() => '<div class="skeleton-row"><span class="skeleton skeleton-avatar"></span><span class="skeleton skeleton-line skeleton-line-lg"></span><span class="skeleton skeleton-line"></span></div>')
        .join('')}
    </div>
  `;
}

function emptyTitle(category, searching) {
  if (searching) return 'No matching players';
  return {
    online: 'No players are online',
    whitelist: 'The whitelist is empty',
    operators: 'No operators yet',
    banned: 'No banned players',
  }[category] || 'Nothing here';
}

function emptyDescription(category, searching) {
  if (searching) return 'Try a different username.';
  return {
    online: 'Connected players will appear here as soon as they join.',
    whitelist: 'Whitelisted players can join while the whitelist is enabled.',
    operators: 'Operators can run commands and manage the server in-game.',
    banned: 'Players banned from this server will be listed here.',
  }[category] || '';
}
