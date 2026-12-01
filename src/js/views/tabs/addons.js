/* Add-ons tab: plugins and mods with enable/disable, install and removal. */

import { api, describeError } from '../../core/api.js';
import { icon } from '../../core/icons.js';
import {
  confirmDialog,
  emptyState,
  inlineError,
  openModal,
  promptDialog,
  setBusy,
  toast,
  toastError,
  toastSuccess,
} from '../../core/ui.js';
import {
  escapeHtml as esc,
  formatBytes,
  formatNumber,
  formatRelativeTime,
} from '../../core/utils.js';

const KINDS = [
  { id: 'plugins', label: 'Plugins', icon: 'plug', hint: 'Server-side plugins for Paper, Purpur and Spigot.' },
  { id: 'mods', label: 'Mods', icon: 'package', hint: 'Mods loaded by Fabric, Forge, NeoForge or Quilt.' },
];

export async function renderAddons(root, ctx) {
  const loader = String(ctx.getServer()?.loader || '').toLowerCase();
  const supportsPlugins = /paper|purpur|spigot|bukkit|folia/.test(loader);
  const supportsMods = /fabric|forge|neoforge|quilt/.test(loader);
  let kind = supportsMods && !supportsPlugins ? 'mods' : 'plugins';
  let data = { plugins: [], mods: [] };
  let loading = true;
  let error = null;
  let query = '';
  let destroyed = false;
  let server = ctx.getServer();
  let unsubStatus = null;
  let token = 0;

  root.innerHTML = `
    <div class="tab-page addons-page">
      <section class="panel-card">
        <header class="panel-head">
          <div>
            <h2>Add-ons</h2>
            <p>Install server software extensions and control which ones load on start.</p>
          </div>
          <div class="panel-actions">
            <button class="icon-btn" type="button" data-addon-refresh title="Refresh add-ons" aria-label="Refresh add-ons">${icon('refresh-cw', 16)}</button>
            <button class="btn btn-secondary btn-sm" type="button" data-addon-import>${icon('upload', 15)} Import file</button>
            <button class="btn btn-primary btn-sm" type="button" data-addon-install>${icon('plus', 15)} Install from URL</button>
          </div>
        </header>

        <div class="addons-toolbar">
          <div class="category-tabs" role="tablist" aria-label="Add-on type">
            ${KINDS.map(
              (entry) => `
              <button class="category-tab${entry.id === kind ? ' is-active' : ''}" type="button" role="tab" aria-selected="${entry.id === kind}" data-addon-kind="${entry.id}">
                ${icon(entry.icon, 15)}<span>${entry.label}</span><span class="category-count" data-addon-count="${entry.id}">—</span>
              </button>`,
            ).join('')}
          </div>
          <div class="search-field compact">
            ${icon('search', 14)}
            <input class="input search-input" type="search" placeholder="Filter add-ons…" data-addon-search autocomplete="off" />
          </div>
        </div>

        <div id="addon-note"></div>
        <div id="addons-content">${addonsLoading()}</div>
      </section>
    </div>
  `;

  const content = root.querySelector('#addons-content');
  const noteRoot = root.querySelector('#addon-note');
  const searchInput = root.querySelector('[data-addon-search]');
  const countNodes = [...root.querySelectorAll('[data-addon-count]')];
  const kindHint = KINDS.find((entry) => entry.id === kind)?.hint || '';

  const listFor = (entryKind) => data[entryKind] || [];

  const visibleList = () => {
    const list = listFor(kind);
    if (!query) return list;
    return list.filter((addon) =>
      [addon.name, addon.fileName, addon.author, addon.description].filter(Boolean).join(' ').toLowerCase().includes(query),
    );
  };

  const kindSupported = (entryKind) => (entryKind === 'plugins' ? supportsPlugins : supportsMods);

  const renderNote = () => {
    if (!loader) {
      noteRoot.innerHTML = `<div class="notice notice-muted">${icon('info', 15)}<p>The server loader was not reported. Add-on type support cannot be determined until the host engine returns the loader.</p></div>`;
      return;
    }
    if (!kindSupported(kind)) {
      noteRoot.innerHTML = `<div class="notice notice-warning">${icon('alert', 15)}<p><strong>${esc(loader)}</strong> does not use ${esc(kind)}. Switch to the supported add-on type, or change the server software in Settings.</p></div>`;
      return;
    }
    noteRoot.innerHTML = server.status === 'online'
      ? `<div class="notice notice-muted">${icon('info', 15)}<p>${esc(kindHint)} Changes to enabled add-ons usually take effect after a server restart.</p></div>`
      : `<div class="notice notice-muted">${icon('info', 15)}<p>${esc(kindHint)}</p></div>`;
  };

  const render = () => {
    if (destroyed) return;
    countNodes.forEach((node) => {
      node.textContent = formatNumber(listFor(node.dataset.addonCount).length);
    });
    root.querySelectorAll('[data-addon-kind]').forEach((node) => {
      const active = node.dataset.addonKind === kind;
      node.classList.toggle('is-active', active);
      node.setAttribute('aria-selected', String(active));
    });
    renderNote();
    if (loading) {
      content.innerHTML = addonsLoading();
      return;
    }
    if (error) {
      content.innerHTML = inlineError(`Add-ons could not be loaded: ${describeError(error)}`, {
        command: error?.command || 'list_addons',
      });
      return;
    }
    const list = visibleList();
    if (!list.length) {
      content.innerHTML = emptyState({
        iconName: kind === 'mods' ? 'package' : 'plug',
        title: query ? 'No add-ons match' : `No ${kind} installed`,
        description: query
          ? 'Try a different name or author.'
          : `Install a ${kind === 'mods' ? 'mod' : 'plugin'} jar from a URL or import one already on this machine.`,
        action: query
          ? '<button class="btn btn-secondary btn-sm" type="button" data-addon-clear>Clear search</button>'
          : `<button class="btn btn-primary btn-sm" type="button" data-addon-install>${icon('plus', 15)} Install from URL</button>
             <button class="btn btn-secondary btn-sm" type="button" data-addon-import>${icon('upload', 15)} Import file</button>`,
      });
      return;
    }
    content.innerHTML = `
      <div class="addon-grid">
        ${list.map((addon) => addonCard(addon, kind)).join('')}
      </div>
    `;
  };

  const load = async () => {
    const currentToken = ++token;
    loading = true;
    error = null;
    render();
    try {
      const [plugins, mods] = await Promise.allSettled([api.listAddons(ctx.id, 'plugins'), api.listAddons(ctx.id, 'mods')]);
      if (currentToken !== token || destroyed) return;
      data = {
        plugins: plugins.status === 'fulfilled' ? plugins.value : data.plugins,
        mods: mods.status === 'fulfilled' ? mods.value : data.mods,
      };
      if (plugins.status === 'rejected' && mods.status === 'rejected') error = plugins.reason || mods.reason;
      loading = false;
      render();
    } catch (failure) {
      if (currentToken !== token || destroyed) return;
      loading = false;
      error = failure;
      render();
    }
  };

  const install = () => {
    const modal = openModal({
      title: `Install ${kind === 'mods' ? 'a mod' : 'a plugin'}`,
      subtitle: 'Paste a direct download link to a .jar file. The host engine downloads it into the server folder.',
      size: 'md',
      body: `
        <form id="addon-install-form" class="addon-install-form">
          <label class="field">
            <span class="field-label">Download URL <em>*</em></span>
            <input class="input" type="url" name="addonUrl" placeholder="https://example.com/plugin.jar" autocomplete="off" spellcheck="false" required />
            <span class="field-hint">Direct link to the .jar. Modrinth, Hangar and GitHub release assets usually work.</span>
          </label>
          <label class="field">
            <span class="field-label">File name</span>
            <input class="input" type="text" name="addonFileName" placeholder="Optional, taken from the URL" autocomplete="off" />
          </label>
        </form>`,
      footer: `
        <button class="btn btn-ghost" type="button" data-addon-cancel>Cancel</button>
        <button class="btn btn-primary" type="button" data-addon-confirm>${icon('download', 15)} Download &amp; install</button>`,
      onMount: ({ dialog, close }) => {
        const form = dialog.querySelector('#addon-install-form');
        const submit = dialog.querySelector('[data-addon-confirm]');
        dialog.querySelector('[data-addon-cancel]').addEventListener('click', () => close());
        const run = async () => {
          const url = form.addonUrl.value.trim();
          if (!url) {
            form.addonUrl.focus();
            return;
          }
          setBusy(submit, true, 'Installing…');
          try {
            await api.installAddon(ctx.id, kind, url);
            close();
            toastSuccess('Add-on installed.', 'Add-on ready');
            await load();
          } catch (failure) {
            toastError(failure);
            setBusy(submit, false);
          }
        };
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          void run();
        });
        submit.addEventListener('click', run);
        setTimeout(() => form.addonUrl.focus(), 30);
      },
    });
    void modal;
  };

  const importFile = async () => {
    const kindLabel = kind === 'mods' ? 'mod' : 'plugin';
    const ok = await confirmDialog({
      title: `Import a ${kindLabel} file`,
      message: `A file picker will open. The selected .jar file is copied into this server's <code>${esc(kind)}</code> folder.`,
      confirmText: 'Choose file',
      iconName: 'upload',
    });
    if (!ok) return;
    try {
      const result = await api.importAddon(ctx.id, kind);
      if (result && typeof result === 'object' && (result.imported ?? result.count) !== undefined) {
        toastSuccess(`${formatNumber(result.imported ?? result.count)} file(s) imported.`);
      } else {
        toastSuccess('Add-on imported.', 'Add-on ready');
      }
      await load();
    } catch (failure) {
      toastError(failure);
    }
  };

  const toggle = async (addon, button) => {
    const next = !addon.enabled;
    setBusy(button, true);
    try {
      await api.toggleAddon(ctx.id, kind, addon.id, next);
      addon.enabled = next;
      render();
      toast(`${addon.name} ${next ? 'enabled' : 'disabled'}.`, {
        type: 'success',
        title: 'Add-on updated',
        duration: 3000,
      });
    } catch (failure) {
      toastError(failure);
      setBusy(button, false);
      render();
    }
  };

  const remove = async (addon) => {
    const ok = await confirmDialog({
      title: `Delete ${addon.name}?`,
      message: 'The add-on file will be permanently removed from the server folder. A restart is needed to unload it.',
      confirmText: 'Delete add-on',
      danger: true,
      iconName: 'trash',
    });
    if (!ok) return;
    try {
      await api.deleteAddon(ctx.id, kind, addon.id);
      data[kind] = listFor(kind).filter((entry) => entry.id !== addon.id);
      render();
      toastSuccess(`${addon.name} deleted.`);
    } catch (failure) {
      toastError(failure);
    }
  };

  root.addEventListener('click', (event) => {
    const kindButton = event.target.closest('[data-addon-kind]');
    if (kindButton) {
      kind = kindButton.dataset.addonKind;
      query = '';
      searchInput.value = '';
      render();
      return;
    }
    if (event.target.closest('[data-addon-refresh]')) {
      void load();
      return;
    }
    if (event.target.closest('[data-addon-install]')) {
      install();
      return;
    }
    if (event.target.closest('[data-addon-import]')) {
      void importFile();
      return;
    }
    if (event.target.closest('[data-addon-clear]')) {
      query = '';
      searchInput.value = '';
      render();
      return;
    }
    const toggleButton = event.target.closest('[data-addon-toggle]');
    if (toggleButton) {
      const addon = listFor(kind).find((entry) => entry.id === toggleButton.dataset.addonToggle);
      if (addon) void toggle(addon, toggleButton);
      return;
    }
    const deleteButton = event.target.closest('[data-addon-delete]');
    if (deleteButton) {
      const addon = listFor(kind).find((entry) => entry.id === deleteButton.dataset.addonDelete);
      if (addon) void remove(addon);
    }
  });

  searchInput.addEventListener('input', () => {
    query = searchInput.value.trim().toLowerCase();
    render();
  });

  unsubStatus = ctx.onServerStatus((next) => {
    const changed = server.status !== next.status;
    server = next;
    if (changed) render();
  });

  await load();

  return () => {
    destroyed = true;
    unsubStatus?.();
  };
}

function addonCard(addon, kind) {
  const enabled = addon.enabled;
  const update = addon.updateAvailable && addon.latestVersion ? addon.latestVersion : null;
  return `
    <article class="addon-card${enabled ? '' : ' is-disabled'}">
      <div class="addon-head">
        <span class="addon-icon">${icon(kind === 'mods' ? 'package' : 'plug', 20)}</span>
        <div class="addon-copy">
          <strong title="${esc(addon.name)}">${esc(addon.name)}</strong>
          <span>
            ${addon.version ? `v${esc(addon.version)}` : 'Version not reported'}
            ${addon.author ? ` · ${esc(Array.isArray(addon.author) ? addon.author.join(', ') : addon.author)}` : ''}
          </span>
        </div>
        <button class="toggle-input addon-toggle" type="button" role="switch" aria-checked="${enabled}" aria-label="${enabled ? 'Disable' : 'Enable'} ${esc(addon.name)}" data-addon-toggle="${esc(addon.id)}">
          <span class="toggle-ui" aria-hidden="true"></span>
        </button>
      </div>
      ${addon.description ? `<p class="addon-description">${esc(addon.description)}</p>` : ''}
      <div class="addon-meta">
        <span class="addon-chip">${icon(enabled ? 'check-circle' : 'circle', 12)} ${enabled ? 'Enabled' : 'Disabled'}</span>
        ${addon.sizeBytes !== null ? `<span class="addon-chip">${formatBytes(addon.sizeBytes)}</span>` : ''}
        ${addon.installedAt ? `<span class="addon-chip">${icon('clock', 12)} ${esc(formatRelativeTime(addon.installedAt))}</span>` : ''}
      </div>
      ${update ? `<div class="addon-update">${icon('arrow-up', 13)} Update available: ${esc(update)}</div>` : ''}
      <div class="addon-foot">
        <span class="addon-file" title="${esc(addon.fileName || addon.id)}">${esc(addon.fileName || addon.id)}</span>
        <div class="addon-actions">
          ${addon.url ? `<a class="icon-btn" href="${esc(addon.url)}" target="_blank" rel="noreferrer noopener" title="Open project page" aria-label="Open project page">${icon('external-link', 14)}</a>` : ''}
          <button class="icon-btn is-danger-hover" type="button" data-addon-delete="${esc(addon.id)}" title="Delete add-on" aria-label="Delete ${esc(addon.name)}">${icon('trash', 14)}</button>
        </div>
      </div>
    </article>
  `;
}

function addonsLoading() {
  return `<div class="addon-grid">${Array.from({ length: 6 })
    .map(() => '<div class="addon-card skeleton-card"><span class="skeleton skeleton-line skeleton-line-lg"></span><span class="skeleton skeleton-block"></span><span class="skeleton skeleton-line"></span></div>')
    .join('')}</div>`;
}
