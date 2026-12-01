/* Server settings tab: runtime configuration, server.properties and danger zone. */

import { api, describeError } from '../../core/api.js';
import { icon } from '../../core/icons.js';
import {
  confirmDialog,
  field,
  inlineError,
  openModal,
  promptDialog,
  readForm,
  setBusy,
  toast,
  toastError,
  toastSuccess,
} from '../../core/ui.js';
import { navigate } from '../../core/router.js';
import { removeServer } from '../../core/store.js';
import {
  escapeHtml as esc,
  formatMemoryMb,
  formatNumber,
  humanizeKey,
  toNumber,
} from '../../core/utils.js';

export async function renderServerSettings(root, ctx) {
  let settings = null;
  let properties = [];
  let loading = true;
  let error = null;
  let destroyed = false;
  let dirty = false;
  let propertiesDirty = false;
  let propertyQuery = '';
  let server = ctx.getServer();
  let unsubStatus = null;
  let token = 0;

  root.innerHTML = `
    <div class="tab-page server-settings-page">
      <div id="settings-note"></div>
      <div id="settings-content"><div class="route-loading"><span class="spinner spinner-lg"></span></div></div>
    </div>
  `;

  const content = root.querySelector('#settings-content');
  const noteRoot = root.querySelector('#settings-note');

  const renderNote = () => {
    noteRoot.innerHTML = server.status === 'online'
      ? `<div class="notice notice-warning">${icon('alert', 15)}<p>The server is running. Runtime settings and <code>server.properties</code> are usually read on start, so restart the server after saving.</p></div>`
      : '';
  };

  const markDirty = () => {
    const form = root.querySelector('#server-general-form');
    const runtime = root.querySelector('#server-runtime-form');
    if (form || runtime) {
      dirty = true;
      root.querySelectorAll('.save-state').forEach((node) => {
        node.textContent = 'Unsaved changes';
        node.className = 'save-state is-dirty';
      });
      root.querySelectorAll('[data-settings-save]').forEach((node) => {
        node.disabled = false;
      });
    }
  };

  const render = () => {
    if (destroyed) return;
    renderNote();
    if (loading) {
      content.innerHTML = '<div class="route-loading"><span class="spinner spinner-lg"></span></div>';
      return;
    }
    if (error) {
      content.innerHTML = inlineError(`Server settings could not be loaded: ${describeError(error)}`, {
        command: error?.command || 'get_server_settings',
      });
      return;
    }
    if (!settings) return;

    content.innerHTML = `
      <form class="settings-form" id="server-general-form" novalidate>
        <section class="panel-card">
          <header class="panel-head">
            <div>
              <h2>General</h2>
              <p>Identity and defaults for this server.</p>
            </div>
            <div class="panel-actions">
              <span class="save-state">All changes saved</span>
              <button class="btn btn-primary btn-sm" type="submit" data-settings-save disabled>${icon('save', 15)} Save</button>
            </div>
          </header>
          <div class="settings-grid">
            ${field({ label: 'Server name', name: 'name', value: settings.name, required: true })}
            ${field({
              label: 'Software',
              name: 'loader',
              type: 'select',
              value: settings.loader || 'paper',
              options: ['paper', 'vanilla', 'purpur', 'fabric', 'forge', 'neoforge', 'quilt'].map((value) => ({ value, label: humanizeKey(value) })),
              hint: 'Changing the loader requires a reinstall from the danger zone.',
              disabled: true,
            })}
            ${field({ label: 'Minecraft version', name: 'version', value: settings.version || '', disabled: true, hint: 'Use the reinstall action below to change the version.' })}
            ${field({ label: 'Server port', name: 'port', type: 'number', min: 1, max: 65535, value: settings.port ?? '', hint: 'Players connect to this port.' })}
            ${field({ label: 'Max players', name: 'maxPlayers', type: 'number', min: 1, value: settings.maxPlayers ?? '' })}
            ${field({ label: 'MOTD', name: 'motd', value: settings.motd || '', placeholder: 'A NyxFriends server', hint: 'Shown in the multiplayer server list.' })}
          </div>
          <div class="toggle-grid settings-toggles">
            ${field({ type: 'toggle', label: 'Online mode', name: 'onlineMode', value: settings.onlineMode, hint: 'Verify player accounts with Mojang.' })}
            ${field({ type: 'toggle', label: 'Whitelist', name: 'whitelistEnabled', value: settings.whitelistEnabled, hint: 'Only whitelisted players can join.' })}
          </div>
        </section>

        <section class="panel-card">
          <header class="panel-head">
            <div>
              <h2>Runtime &amp; lifecycle</h2>
              <p>How the host engine launches and stops the Java process.</p>
            </div>
          </header>
          <div class="settings-grid">
            ${field({ label: 'Memory allocation (MB)', name: 'memoryMb', type: 'number', min: 512, step: 256, value: settings.memoryMb ?? 4096, hint: settings.minMemoryMb ? `Minimum allowed: ${formatMemoryMb(settings.minMemoryMb)}.` : 'Allocate in megabytes.' })}
            ${field({ label: 'Stop timeout (seconds)', name: 'stopTimeoutSecs', type: 'number', min: 5, value: settings.stopTimeoutSecs ?? 30, hint: 'How long to wait before force stopping.' })}
            ${field({ label: 'Java path', name: 'javaPath', value: settings.javaPath || '', placeholder: 'Use the bundled runtime', hint: 'Optional absolute path to a Java executable.', className: 'is-wide' })}
          </div>
          <label class="field">
            <span class="field-label">JVM arguments</span>
            <input class="input mono-input" type="text" name="jvmArgs" value="${esc(settings.jvmArgs || '')}" placeholder="-XX:+UseG1GC -XX:+ParallelRefProcEnabled" autocomplete="off" spellcheck="false" />
            <span class="field-hint">Appended to the launch command. Leave blank for host defaults.</span>
          </label>
          <div class="toggle-grid settings-toggles">
            ${field({ type: 'toggle', label: 'Start with the host', name: 'autoStart', value: settings.autoStart, hint: 'Launch when NyxFriends opens.' })}
            ${field({ type: 'toggle', label: 'Restart on crash', name: 'restartOnCrash', value: settings.restartOnCrash, hint: 'Automatically relaunch after an unexpected exit.' })}
            ${field({ type: 'toggle', label: 'Graceful stop', name: 'gracefulStop', value: settings.gracefulStop, hint: 'Send the stop command before terminating the process.' })}
          </div>
          <dl class="settings-facts">
            <div><dt>Server folder</dt><dd>${esc(settings.serverDir || 'Not reported')}</dd></div>
            <div><dt>Backup folder</dt><dd>${esc(settings.backupDir || 'Not reported')}</dd></div>
            <div><dt>Java version</dt><dd>${esc(settings.javaVersion || 'Not reported')}</dd></div>
          </dl>
        </section>

        <footer class="settings-footer">
          <span class="save-state">All changes saved</span>
          <span class="form-footer-spacer"></span>
          <button class="btn btn-ghost" type="button" data-settings-reload>${icon('rotate-ccw', 14)} Reload</button>
          <button class="btn btn-primary" type="submit" data-settings-save disabled>${icon('save', 15)} Save settings</button>
        </footer>
      </form>

      <section class="panel-card properties-card">
        <header class="panel-head">
          <div>
            <h2>server.properties</h2>
            <p>Every property the host engine returned. Edit values directly.</p>
          </div>
          <div class="panel-actions">
            <div class="search-field compact">
              ${icon('search', 14)}
              <input class="input search-input" type="search" placeholder="Find a property…" data-property-search autocomplete="off" />
            </div>
            <button class="btn btn-secondary btn-sm" type="button" data-property-add>${icon('plus', 15)} Add property</button>
            <button class="btn btn-primary btn-sm" type="button" data-properties-save disabled>${icon('save', 15)} Save properties</button>
          </div>
        </header>
        <div id="properties-list" class="properties-list">${propertiesMarkup(properties, propertyQuery)}</div>
      </section>

      <section class="panel-card danger-card">
        <header class="panel-head">
          <div>
            <h2>Danger zone</h2>
            <p>These actions cannot be undone.</p>
          </div>
          <span class="panel-icon is-danger">${icon('alert', 17)}</span>
        </header>
        <div class="danger-row">
          <div>
            <strong>Reinstall server software</strong>
            <p>Replace the server jar with a different loader or version. Worlds and configuration are kept.</p>
          </div>
          <button class="btn btn-secondary btn-sm" type="button" data-action="reinstall">${icon('download', 15)} Reinstall</button>
        </div>
        <div class="danger-row">
          <div>
            <strong>Delete this server</strong>
            <p>Permanently remove the folder, worlds, add-ons and backups created inside it.</p>
          </div>
          <button class="btn btn-danger btn-sm" type="button" data-action="delete-server">${icon('trash', 15)} Delete server</button>
        </div>
      </section>
    `;

    const generalForm = root.querySelector('#server-general-form');
    generalForm.addEventListener('input', markDirty);
    generalForm.addEventListener('change', markDirty);
    generalForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const button = generalForm.querySelector('.panel-actions [data-settings-save]');
      void saveGeneral(generalForm, button);
    });
  };

  const load = async () => {
    const currentToken = ++token;
    loading = true;
    error = null;
    render();
    const [settingsResult, propertiesResult] = await Promise.allSettled([
      api.getServerSettings(ctx.id),
      api.getServerProperties(ctx.id),
    ]);
    if (currentToken !== token || destroyed) return;
    if (settingsResult.status === 'fulfilled') {
      settings = settingsResult.value;
      if (settings.name) ctx.setServer({ name: settings.name });
    } else {
      error = settingsResult.reason;
    }
    properties = propertiesResult.status === 'fulfilled' ? propertiesResult.value : [];
    loading = false;
    render();
  };

  const saveGeneral = async (form, button) => {
    const values = readForm(form);
    const payload = {
      name: String(values.name || '').trim(),
      port: toNumber(values.port),
      maxPlayers: toNumber(values.maxPlayers),
      memoryMb: toNumber(values.memoryMb),
      motd: String(values.motd || ''),
      onlineMode: Boolean(values.onlineMode),
      whitelistEnabled: Boolean(values.whitelistEnabled),
      autoStart: Boolean(values.autoStart),
      restartOnCrash: Boolean(values.restartOnCrash),
      gracefulStop: Boolean(values.gracefulStop),
      stopTimeoutSecs: toNumber(values.stopTimeoutSecs),
      jvmArgs: String(values.jvmArgs || ''),
      javaPath: String(values.javaPath || '').trim() || null,
    };
    if (!payload.name) {
      toast('The server needs a name.', { type: 'warning' });
      return;
    }
    if (payload.port !== null && (payload.port < 1 || payload.port > 65535)) {
      toast('Enter a port between 1 and 65535.', { type: 'warning' });
      return;
    }
    setBusy(button, true, 'Saving…');
    try {
      await api.updateServerSettings(ctx.id, payload);
      settings = { ...settings, ...payload };
      ctx.setServer({ name: payload.name, port: payload.port, memoryMaxMb: payload.memoryMb });
      dirty = false;
      root.querySelectorAll('.save-state').forEach((node) => {
        node.textContent = 'All changes saved';
        node.className = 'save-state';
      });
      root.querySelectorAll('[data-settings-save]').forEach((node) => {
        node.disabled = false;
      });
      toastSuccess('Server settings saved.', 'Saved');
    } catch (failure) {
      toastError(failure);
    } finally {
      setBusy(button, false);
      const submitButtons = root.querySelectorAll('#server-general-form [data-settings-save]');
      submitButtons.forEach((node) => {
        node.disabled = false;
      });
    }
  };

  const saveProperties = async (button) => {
    const values = {};
    root.querySelectorAll('[data-property-key]').forEach((input) => {
      const key = input.dataset.propertyKey;
      const valueInput = root.querySelector(`[data-property-value="${cssEscape(key)}"]`);
      if (key && valueInput) values[key] = valueInput.value;
    });
    setBusy(button, true, 'Saving…');
    try {
      await api.updateServerProperties(ctx.id, values);
      properties = Object.entries(values).map(([key, value]) => ({ key, value }));
      propertiesDirty = false;
      if (button) {
        button.disabled = true;
        button.innerHTML = `${icon('save', 15)} Save properties`;
        delete button.dataset.originalHtml;
      }
      toastSuccess('server.properties saved.', 'Properties updated');
      await ctx.refreshServer().catch(() => {});
    } catch (failure) {
      toastError(failure);
    } finally {
      setBusy(button, false);
      if (button) button.disabled = !propertiesDirty;
    }
  };

  const applyPropertyChanges = () => {
    propertiesDirty = true;
    const saveButton = root.querySelector('[data-properties-save]');
    if (saveButton) saveButton.disabled = false;
  };

  const addProperty = () => {
    const modal = openModal({
      title: 'Add a property',
      subtitle: 'Adds a key to server.properties. Existing keys are overwritten.',
      size: 'sm',
      body: `
        <form id="property-form" class="property-form">
          <label class="field">
            <span class="field-label">Key</span>
            <input class="input mono-input" type="text" name="propKey" placeholder="max-world-size" autocomplete="off" spellcheck="false" />
          </label>
          <label class="field">
            <span class="field-label">Value</span>
            <input class="input mono-input" type="text" name="propValue" placeholder="29999984" autocomplete="off" />
          </label>
        </form>`,
      footer: `
        <button class="btn btn-ghost" type="button" data-prop-cancel>Cancel</button>
        <button class="btn btn-primary" type="button" data-prop-confirm>${icon('plus', 15)} Add property</button>`,
      onMount: ({ dialog, close }) => {
        const form = dialog.querySelector('#property-form');
        const submit = dialog.querySelector('[data-prop-confirm]');
        dialog.querySelector('[data-prop-cancel]').addEventListener('click', () => close());
        const run = () => {
          const key = form.propKey.value.trim();
          if (!key) {
            form.propKey.focus();
            return;
          }
          const value = form.propValue.value;
          properties = [...properties.filter((entry) => entry.key !== key), { key, value }];
          const list = root.querySelector('#properties-list');
          if (list) list.innerHTML = propertiesMarkup(properties, propertyQuery);
          applyPropertyChanges();
          close();
          toast(`Property ${key} added. Save to write it.`, { type: 'success', duration: 3200 });
        };
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          run();
        });
        submit.addEventListener('click', run);
        setTimeout(() => form.propKey.focus(), 30);
      },
    });
    void modal;
  };

  const reinstall = async () => {
    const ok = await confirmDialog({
      title: 'Reinstall server software',
      message: 'The server jar will be replaced. You will choose the loader and version next. Worlds and configuration are kept.',
      confirmText: 'Continue',
      iconName: 'download',
    });
    if (!ok) return;
    const loader = await promptDialog({
      title: 'Server software',
      message: 'Enter the loader: <code>paper</code>, <code>vanilla</code>, <code>purpur</code>, <code>fabric</code>, <code>forge</code>, <code>neoforge</code> or <code>quilt</code>.',
      label: 'Loader',
      value: settings.loader || 'paper',
      confirmText: 'Next',
      validate: (value) => (value ? null : 'Enter a loader.'),
    });
    if (!loader) return;
    const version = await promptDialog({
      title: 'Minecraft version',
      message: 'Enter the version to install, for example <code>1.21.4</code>.',
      label: 'Version',
      value: settings.version || '',
      confirmText: 'Reinstall',
      validate: (value) => (value ? null : 'Enter a version.'),
    });
    if (!version) return;
    try {
      await api.reinstallServer(ctx.id, loader, version);
      toastSuccess(`Reinstalling ${loader} ${version}.`, 'Reinstall started');
      setTimeout(() => ctx.refreshServer().catch(() => {}), 1800);
    } catch (failure) {
      toastError(failure);
    }
  };

  const deleteServer = async () => {
    const ok = await confirmDialog({
      title: `Delete ${server.name}?`,
      message: 'This permanently deletes the server folder, worlds, add-ons and configuration. It cannot be undone.',
      confirmText: 'Delete server',
      danger: true,
      iconName: 'trash',
      requireText: server.name,
    });
    if (!ok) return;
    try {
      await api.deleteServer(ctx.id);
      removeServer(ctx.id);
      navigate('/servers');
      toastSuccess(`${server.name} was deleted.`);
    } catch (failure) {
      toastError(failure);
    }
  };

  root.addEventListener('click', (event) => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'retry') {
      void load();
      return;
    }
    if (action === 'reinstall') {
      void reinstall();
      return;
    }
    if (action === 'delete-server') {
      void deleteServer();
      return;
    }
    if (event.target.closest('[data-settings-reload]')) {
      void load();
      return;
    }
    if (event.target.closest('[data-property-add]')) {
      addProperty();
      return;
    }
    const propertiesSave = event.target.closest('[data-properties-save]');
    if (propertiesSave) {
      void saveProperties(propertiesSave);
    }
  });

  root.addEventListener('input', (event) => {
    if (event.target.closest('#properties-list')) applyPropertyChanges();
    if (event.target.matches('[data-property-search]')) {
      propertyQuery = event.target.value.trim().toLowerCase();
      const list = root.querySelector('#properties-list');
      if (list) list.innerHTML = propertiesMarkup(properties, propertyQuery);
    }
  });

  unsubStatus = ctx.onServerStatus((next) => {
    server = next;
    renderNote();
  });

  await load();

  return () => {
    destroyed = true;
    unsubStatus?.();
  };
}

function propertiesMarkup(list, query) {
  if (!list.length) {
    return `<div class="properties-empty">${icon('file-text', 22)}<p>No properties were returned by <code>get_server_properties</code>. The host engine may not have generated <code>server.properties</code> yet.</p></div>`;
  }
  const filtered = query
    ? list.filter((entry) => `${entry.key} ${entry.value}`.toLowerCase().includes(query))
    : list;
  if (!filtered.length) {
    return `<div class="properties-empty">${icon('search', 22)}<p>No properties match "${escapeText(query)}".</p></div>`;
  }
  return filtered
    .map(
      (entry) => `
      <div class="property-row">
        <code class="property-key" title="${esc(entry.key)}">${esc(entry.key)}</code>
        <input class="input mono-input property-value" type="text" data-property-key="${esc(entry.key)}" data-property-value="${esc(entry.key)}" value="${esc(entry.value)}" spellcheck="false" />
      </div>`,
    )
    .join('');
}

function escapeText(value) {
  return esc(value);
}

function cssEscape(value) {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(value);
  return String(value).replace(/["\\]/g, '\\$&');
}
