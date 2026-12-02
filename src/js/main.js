/*
 * NyxFriends UI bootstrap.
 * Registers hash routes, wires the global chrome (sidebar, topbar, command palette)
 * and reports whether the Rust host engine is reachable.
 */

import { api, connectionInfo, describeError, isTauri } from './core/api.js';
import { icon, hydrateIcons } from './core/icons.js';
import { breadcrumbHtml, navigate, registerRoute, setRouteChangeHandler, startRouter } from './core/router.js';
import { getServers, loadServers, startStatusBridge } from './core/store.js';
import { openModal, setBusy, toastError } from './core/ui.js';
import { escapeHtml as esc, formatNumber } from './core/utils.js';
import { renderDashboard } from './views/dashboard.js';
import { renderCreate } from './views/create.js';
import { renderServer } from './views/server.js';
import { applyAppearance, renderAppSettings } from './views/settings.js';

/* Appearance first, so the first paint already uses the saved accent. */
applyAppearance();

/* ------------------------------------------------------------------ */
/* Routes                                                             */
/* ------------------------------------------------------------------ */

registerRoute('/servers', renderDashboard, {
  navKey: 'servers',
  title: 'Servers',
  breadcrumb: [{ label: 'Servers' }],
});
registerRoute('/servers/new', renderCreate, {
  navKey: 'create',
  title: 'Create a server',
  breadcrumb: [{ label: 'Servers', href: '#/servers' }, { label: 'New server' }],
});
registerRoute('/servers/:id/:tab?', renderServer, {
  navKey: 'servers',
  title: 'Server',
  breadcrumb: [{ label: 'Servers', href: '#/servers' }],
});
registerRoute('/settings', renderAppSettings, {
  navKey: 'settings',
  title: 'App settings',
  breadcrumb: [{ label: 'App settings' }],
});

setRouteChangeHandler((route) => {
  if (!route.meta?.breadcrumb) return;
  const root = document.getElementById('breadcrumb');
  if (root) root.innerHTML = breadcrumbHtml(route.meta.breadcrumb);
  closeSidebar();
});

/* ------------------------------------------------------------------ */
/* Chrome                                                             */
/* ------------------------------------------------------------------ */

const shell = document.getElementById('app-shell');

function openSidebar() {
  shell?.classList.add('sidebar-open');
}
function closeSidebar() {
  shell?.classList.remove('sidebar-open');
}
function toggleSidebar() {
  if (shell?.classList.contains('sidebar-open')) closeSidebar();
  else openSidebar();
}

function setHostState(state, label, detail) {
  const card = document.getElementById('host-card');
  const dot = document.getElementById('host-dot');
  const labelNode = document.getElementById('host-label');
  const detailNode = document.getElementById('host-detail');
  const topbar = document.getElementById('topbar-host');
  if (card) card.dataset.state = state;
  if (dot) dot.className = `status-dot${state === 'online' ? ' is-pulsing' : state === 'checking' ? ' is-pulsing' : ''}`;
  if (labelNode) labelNode.textContent = label;
  if (detailNode) detailNode.textContent = detail;
  if (topbar) {
    topbar.dataset.state = state;
    const topLabel = topbar.querySelector('.host-status-label');
    if (topLabel) topLabel.textContent = state === 'online' ? 'Host connected' : state === 'checking' ? 'Checking host' : state === 'degraded' ? 'Host connected' : 'Host offline';
    topbar.title = detail;
  }
}

async function checkHost() {
  if (!isTauri()) {
    const info = connectionInfo();
    setHostState(
      'offline',
      'Host offline',
      info.protocol === 'file:'
        ? 'Open the Tauri app so Rust commands can run.'
        : 'The Tauri bridge is not present in this browser tab.',
    );
    return;
  }
  setHostState('checking', 'Checking host', 'Looking for the local host engine.');
  let info = null;
  try {
    info = await api.getAppInfo();
  } catch {
    info = null;
  }
  const versionNode = document.getElementById('app-version');
  if (info?.version && versionNode) versionNode.textContent = `NyxFriends ${info.version}`;

  try {
    await loadServers({ silent: true });
    setHostState(
      'online',
      'Host connected',
      info?.version ? `NyxFriends ${info.version} · commands available.` : 'Rust commands are registered and responding.',
    );
  } catch (error) {
    setHostState(
      'degraded',
      'Host connected',
      error?.missing ? `Command "${error.command}" is not registered yet.` : describeError(error),
    );
  }
}

/* ------------------------------------------------------------------ */
/* Command palette                                                    */
/* ------------------------------------------------------------------ */

function openSearch() {
  const servers = getServers();
  const modal = openModal({
    title: 'Jump to…',
    size: 'md',
    className: 'command-palette',
    body: `
      <div class="palette-search">
        ${icon('search', 18)}
        <input class="palette-input" type="text" placeholder="Search servers or jump to a page…" data-palette-input autocomplete="off" spellcheck="false" />
      </div>
      <div class="palette-results" data-palette-results role="listbox" aria-label="Results"></div>`,
    onMount: ({ dialog, close }) => {
      const input = dialog.querySelector('[data-palette-input]');
      const results = dialog.querySelector('[data-palette-results]');
      let index = 0;

      const items = () => [
        { id: 'nav-servers', label: 'All servers', hint: 'Workspace', icon: 'servers', href: '#/servers' },
        { id: 'nav-new', label: 'Create a server', hint: 'Workspace', icon: 'plus', href: '#/servers/new' },
        { id: 'nav-settings', label: 'App settings', hint: 'Host', icon: 'settings', href: '#/settings' },
        ...servers.map((server) => ({
          id: `server-${server.id}`,
          label: server.name,
          hint: [server.loader, server.version].filter(Boolean).join(' · ') || 'Server',
          icon: 'server',
          href: `#/servers/${encodeURIComponent(server.id)}/overview`,
          meta: server.status,
        })),
      ];

      const filtered = () => {
        const query = input.value.trim().toLowerCase();
        const all = items();
        if (!query) return all;
        return all.filter((item) => `${item.label} ${item.hint}`.toLowerCase().includes(query));
      };

      const paint = () => {
        const list = filtered();
        index = Math.min(index, Math.max(0, list.length - 1));
        if (!list.length) {
          results.innerHTML = `<div class="palette-empty">${icon('search', 20)}<p>No matches. Try another server name.</p></div>`;
          return;
        }
        results.innerHTML = list
          .map(
            (item, itemIndex) => `
            <button class="palette-item${itemIndex === index ? ' is-active' : ''}" type="button" role="option" aria-selected="${itemIndex === index}" data-palette-index="${itemIndex}" data-href="${esc(item.href)}">
              <span class="palette-icon">${icon(item.icon, 16)}</span>
              <span class="palette-copy"><strong>${esc(item.label)}</strong><small>${esc(item.hint)}</small></span>
              ${item.meta ? `<span class="palette-status tone-${item.meta === 'online' ? 'success' : item.meta === 'error' ? 'danger' : ['starting', 'installing', 'updating', 'stopping'].includes(item.meta) ? 'warning' : 'neutral'}"></span>` : icon('arrow-right', 14)}
            </button>`,
          )
          .join('');
      };

      const activate = (itemIndex) => {
        const list = filtered();
        const item = list[itemIndex];
        if (!item) return;
        close();
        navigate(item.href.replace(/^#/, ''));
      };

      paint();
      input.addEventListener('input', () => {
        index = 0;
        paint();
      });
      input.addEventListener('keydown', (event) => {
        const list = filtered();
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          index = Math.min(list.length - 1, index + 1);
          paint();
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          index = Math.max(0, index - 1);
          paint();
        } else if (event.key === 'Enter') {
          event.preventDefault();
          activate(index);
        }
      });
      results.addEventListener('click', (event) => {
        const button = event.target.closest('[data-palette-index]');
        if (button) activate(Number(button.dataset.paletteIndex));
      });
      setTimeout(() => input.focus(), 20);
    },
  });
  void modal;
}

/* ------------------------------------------------------------------ */
/* Diagnostics                                                        */
/* ------------------------------------------------------------------ */

function openDiagnostics() {
  const info = connectionInfo();
  const state = document.getElementById('host-card')?.dataset.state || 'checking';
  openModal({
    title: 'Host diagnostics',
    subtitle: 'How this window talks to the Rust host engine.',
    size: 'md',
    body: `
      <dl class="diagnostic-list">
        <div><dt>Connection</dt><dd class="${state === 'online' ? 'text-success' : state === 'offline' ? 'text-danger' : 'text-warning'}">${esc(stateLabel(state))}</dd></div>
        <div><dt>Tauri global</dt><dd>${info.hasGlobal ? 'Yes' : 'No'}</dd></div>
        <div><dt>Tauri internals</dt><dd>${info.hasInternals ? 'Yes' : 'No'}</dd></div>
        <div><dt>Event bridge</dt><dd>${info.hasEvents ? 'Yes' : 'No'}</dd></div>
        <div><dt>Protocol</dt><dd class="mono-text">${esc(info.protocol || '—')}</dd></div>
        <div><dt>Origin</dt><dd class="mono-text">${esc(info.origin || '—')}</dd></div>
      </dl>
      <div id="diagnostic-output"></div>
      <div class="notice notice-muted">${icon('info', 16)}<p>If a command is missing, the error names it exactly. Add it to <code>invoke_handler</code> in the Rust backend, then reload.</p></div>`,
    footer: `
      <button class="btn btn-ghost" type="button" data-diag-close>Close</button>
      <button class="btn btn-secondary" type="button" data-diag-test>${icon('activity', 15)} Test host</button>`,
    onMount: ({ dialog, close }) => {
      const output = dialog.querySelector('#diagnostic-output');
      dialog.querySelector('[data-diag-close]')?.addEventListener('click', () => close());
      const testButton = dialog.querySelector('[data-diag-test]');
      testButton?.addEventListener('click', async () => {
        setBusy(testButton, true, 'Testing…');
        output.innerHTML = '';
        try {
          const servers = await api.listServers();
          output.innerHTML = `<div class="notice notice-success">${icon('check-circle', 16)}<p><code>list_servers</code> responded with ${formatNumber(servers.length)} server${servers.length === 1 ? '' : 's'}.</p></div>`;
          setHostState('online', 'Host connected', 'list_servers responded successfully.');
        } catch (error) {
          output.innerHTML = `<div class="notice notice-danger">${icon('alert', 16)}<p>${esc(describeError(error))}</p></div>`;
          toastError(error);
        } finally {
          setBusy(testButton, false);
        }
      });
    },
  });
}

function stateLabel(state) {
  return {
    online: 'Connected',
    degraded: 'Connected, some commands missing',
    offline: 'Not connected',
    checking: 'Checking',
  }[state] || 'Unknown';
}

/* ------------------------------------------------------------------ */
/* Global events                                                      */
/* ------------------------------------------------------------------ */

document.addEventListener('click', (event) => {
  const node = event.target.closest('[data-action]');
  if (!node) return;
  const action = node.dataset.action;
  if (action === 'toggle-sidebar') {
    toggleSidebar();
    return;
  }
  if (action === 'close-sidebar') {
    closeSidebar();
    return;
  }
  if (action === 'open-search') {
    event.preventDefault();
    openSearch();
    return;
  }
  if (action === 'host-details') {
    event.preventDefault();
    openDiagnostics();
    return;
  }
  if (action === 'reload-view') {
    event.preventDefault();
    window.location.reload();
  }
});

let pendingG = false;
let gTimer = null;

document.addEventListener('keydown', (event) => {
  const target = event.target;
  const typing = target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    openSearch();
    return;
  }
  if (typing || event.ctrlKey || event.metaKey || event.altKey) return;

  if (event.key.toLowerCase() === 'g') {
    pendingG = true;
    clearTimeout(gTimer);
    gTimer = setTimeout(() => {
      pendingG = false;
    }, 1200);
    return;
  }
  if (!pendingG) return;
  const key = event.key.toLowerCase();
  if (key === 's') {
    pendingG = false;
    event.preventDefault();
    navigate('/servers');
  } else if (key === 'n') {
    pendingG = false;
    event.preventDefault();
    navigate('/servers/new');
  }
});

window.addEventListener('hashchange', closeSidebar);
window.addEventListener('resize', () => {
  if (window.innerWidth > 1024) closeSidebar();
});

/* ------------------------------------------------------------------ */
/* Boot                                                               */
/* ------------------------------------------------------------------ */

hydrateIcons(document);
startStatusBridge();
void checkHost();
startRouter();
