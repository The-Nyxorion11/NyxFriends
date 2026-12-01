/* World tab: worlds list, world generation settings and gamerules. */

import { api, describeError } from '../../core/api.js';
import { icon } from '../../core/icons.js';
import {
  confirmDialog,
  emptyState,
  errorState,
  field,
  inlineError,
  openMenu,
  openModal,
  readForm,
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
  humanizeKey,
  toBool,
  toNumber,
} from '../../core/utils.js';

export async function renderWorld(root, ctx) {
  let data = null;
  let loading = true;
  let error = null;
  let destroyed = false;
  let server = ctx.getServer();
  let originalSnapshot = '';
  let dirty = false;
  let unsubStatus = null;
  let token = 0;

  root.innerHTML = `
    <div class="tab-page world-page">
      <div class="tab-header">
        <div>
          <h2>Worlds</h2>
          <p>Manage the worlds stored with this server and tune generation rules.</p>
        </div>
        <div class="tab-actions">
          <button class="btn btn-secondary btn-sm" type="button" data-world-refresh>${icon('refresh-cw', 15)} Refresh</button>
          <button class="btn btn-primary btn-sm" type="button" data-world-create>${icon('plus', 15)} New world</button>
        </div>
      </div>
      <div id="world-status-note"></div>
      <div id="world-content"><div class="route-loading"><span class="spinner spinner-lg"></span></div></div>
    </div>
  `;

  const content = root.querySelector('#world-content');
  const noteRoot = root.querySelector('#world-status-note');

  const renderNote = () => {
    if (server.status === 'online') {
      noteRoot.innerHTML = `<div class="notice notice-warning">${icon('alert', 15)}<p>The server is running. Stop it before switching or deleting worlds so the host engine can release file locks.</p></div>`;
    } else {
      noteRoot.innerHTML = '';
    }
  };

  const updateDirty = () => {
    const form = root.querySelector('#world-settings-form');
    if (!form) return;
    const current = JSON.stringify(collectWorldSettings(form));
    dirty = current !== originalSnapshot;
    root.querySelectorAll('.save-state').forEach((state) => {
      state.textContent = dirty ? 'Unsaved changes' : 'All changes saved';
      state.className = `save-state${dirty ? ' is-dirty' : ''}`;
    });
    const save = form.querySelector('[data-world-save]');
    if (save) save.disabled = !dirty;
  };

  const render = () => {
    if (destroyed) return;
    renderNote();
    if (loading) {
      content.innerHTML = `<div class="world-loading">${'<div class="skeleton skeleton-block"></div>'.repeat(3)}</div>`;
      return;
    }
    if (error) {
      content.innerHTML = errorState({
        title: 'World settings could not be loaded',
        message: describeError(error),
        command: error?.command || 'get_world_settings',
        retry: true,
      });
      return;
    }
    if (!data) return;
    const worlds = data.worlds || [];
    const active = data.activeWorld || data.settings?.levelName;
    content.innerHTML = `
      <div class="world-layout">
        <section class="panel-card worlds-list-card">
          <header class="panel-head compact">
            <div>
              <h2>World folders</h2>
              <p>${worlds.length ? `${formatNumber(worlds.length)} world${worlds.length === 1 ? '' : 's'} on disk` : 'No world folders reported'}</p>
            </div>
            <span class="panel-icon">${icon('map', 17)}</span>
          </header>
          ${
            worlds.length
              ? `<div class="world-list">${worlds.map((world) => worldRow(world, active)).join('')}</div>`
              : emptyState({
                  iconName: 'globe',
                  title: 'No worlds yet',
                  description: 'Create a world folder or start the server once so it can generate one.',
                  action: `<button class="btn btn-primary btn-sm" type="button" data-world-create>${icon('plus', 15)} Create world</button>`,
                })
          }
          <div class="world-list-foot">
            ${icon('info', 14)}
            <span>Switching the active world normally requires a server restart.</span>
          </div>
        </section>

        ${
          active
            ? `<form class="world-settings-form" id="world-settings-form" novalidate>
                <section class="panel-card">
                  <header class="panel-head">
                    <div>
                      <h2>World configuration</h2>
                      <p>Applied to <strong class="text-accent">${esc(active)}</strong> by the host engine.</p>
                    </div>
                    <div class="panel-actions">
                      <span class="save-state" id="world-save-state">All changes saved</span>
                      <button class="btn btn-ghost btn-sm" type="button" data-world-reset>${icon('rotate-ccw', 14)} Reset</button>
                      <button class="btn btn-primary btn-sm" type="submit" data-world-save disabled>${icon('save', 15)} Save changes</button>
                    </div>
                  </header>
                  <div class="settings-grid">
                    ${field({ label: 'Level name', name: 'levelName', value: data.settings.levelName || active, hint: 'The folder name of the active world.' })}
                    ${field({ label: 'Seed', name: 'seed', value: data.settings.seed ?? '', hint: 'Changing the seed only affects newly generated chunks.', placeholder: 'Random seed' })}
                    ${field({
                      label: 'Difficulty',
                      name: 'difficulty',
                      type: 'select',
                      value: data.settings.difficulty || 'normal',
                      options: ['peaceful', 'easy', 'normal', 'hard'].map((value) => ({ value, label: humanizeKey(value) })),
                    })}
                    ${field({
                      label: 'Game mode',
                      name: 'gamemode',
                      type: 'select',
                      value: data.settings.gamemode || 'survival',
                      options: ['survival', 'creative', 'adventure', 'spectator'].map((value) => ({ value, label: humanizeKey(value) })),
                    })}
                    ${field({
                      label: 'World type',
                      name: 'levelType',
                      type: 'select',
                      value: data.settings.levelType || 'default',
                      options: ['default', 'flat', 'large_biomes', 'amplified', 'single_biome_surface'].map((value) => ({ value, label: humanizeKey(value) })),
                      hint: 'Usually chosen when the world is first generated.',
                    })}
                    ${field({ label: 'Spawn protection', name: 'spawnProtection', type: 'number', min: 0, max: 1000, value: data.settings.spawnProtection ?? 16 })}
                    ${field({ label: 'View distance', name: 'viewDistance', type: 'number', min: 2, max: 32, value: data.settings.viewDistance ?? 10, hint: 'Chunks sent to clients.' })}
                    ${field({ label: 'Simulation distance', name: 'simulationDistance', type: 'number', min: 2, max: 32, value: data.settings.simulationDistance ?? 10, hint: 'Chunks that tick around players.' })}
                  </div>

                  <div class="toggle-grid settings-toggles">
                    ${field({ type: 'toggle', label: 'Hardcore', name: 'hardcore', value: data.settings.hardcore, hint: 'Players are banned from respawning.' })}
                    ${field({ type: 'toggle', label: 'PvP', name: 'pvp', value: data.settings.pvp, hint: 'Allow player versus player damage.' })}
                    ${field({ type: 'toggle', label: 'Generate structures', name: 'generateStructures', value: data.settings.generateStructures, hint: 'Villages, temples and other structures.' })}
                    ${field({ type: 'toggle', label: 'Allow flight', name: 'allowFlight', value: data.settings.allowFlight, hint: 'Permit flight outside creative mode.' })}
                    ${field({ type: 'toggle', label: 'Allow Nether', name: 'allowNether', value: data.settings.allowNether, hint: 'Let players travel to the Nether.' })}
                    ${field({ type: 'toggle', label: 'Allow End', name: 'allowEnd', value: data.settings.allowEnd, hint: 'Let players travel to the End.' })}
                  </div>

                  <div class="subsection-heading">
                    <h3>World border</h3>
                    <p>Limit how far players can travel from the border center.</p>
                  </div>
                  <div class="settings-grid settings-grid-3">
                    ${field({ label: 'Border size', name: 'borderSize', type: 'number', min: 1, step: 1, value: data.settings.borderSize ?? '' })}
                    ${field({ label: 'Center X', name: 'borderCenterX', type: 'number', step: 1, value: data.settings.borderCenterX ?? 0 })}
                    ${field({ label: 'Center Z', name: 'borderCenterZ', type: 'number', step: 1, value: data.settings.borderCenterZ ?? 0 })}
                  </div>
                </section>

                <section class="panel-card gamerules-card">
                  <header class="panel-head">
                    <div>
                      <h2>Game rules</h2>
                      <p>Rules are rendered from the object returned by the host engine.</p>
                    </div>
                    <span class="rule-count">${formatNumber(data.gamerules.length)} rule${data.gamerules.length === 1 ? '' : 's'}</span>
                  </header>
                  ${renderGamerules(data.gamerules)}
                </section>

                <footer class="world-form-footer">
                  <span class="save-state" id="world-foot-state">All changes saved</span>
                  <span class="form-footer-spacer"></span>
                  <button class="btn btn-ghost" type="button" data-world-reset>${icon('rotate-ccw', 14)} Reset</button>
                  <button class="btn btn-primary" type="submit" data-world-save disabled>${icon('save', 15)} Save changes</button>
                </footer>
              </form>`
            : emptyState({
                iconName: 'globe',
                title: 'No active world',
                description: 'Create or activate a world before editing its generation settings.',
                action: `<button class="btn btn-primary btn-sm" type="button" data-world-create>${icon('plus', 15)} Create world</button>`,
              })
        }
      </div>
    `;
    const form = root.querySelector('#world-settings-form');
    if (form) originalSnapshot = JSON.stringify(collectWorldSettings(form));
    updateDirty();
  };

  const load = async () => {
    const currentToken = ++token;
    loading = true;
    error = null;
    render();
    try {
      const result = await api.getWorldSettings(ctx.id);
      if (currentToken !== token || destroyed) return;
      data = result;
      loading = false;
      error = null;
      render();
    } catch (failure) {
      if (currentToken !== token || destroyed) return;
      loading = false;
      error = failure;
      render();
    }
  };

  const createWorld = () => {
    const modal = openModal({
      title: 'Create a new world',
      subtitle: 'The world is generated the next time the server starts.',
      size: 'md',
      body: `
        <form id="new-world-form" class="new-world-form">
          <div class="settings-grid">
            ${field({ label: 'World name', name: 'worldName', value: '', placeholder: 'adventure', required: true, hint: 'Used as the folder and level name.' })}
            ${field({ label: 'Seed', name: 'worldSeed', value: '', placeholder: 'Random seed' })}
            ${field({
              label: 'Difficulty',
              name: 'worldDifficulty',
              type: 'select',
              value: 'normal',
              options: ['peaceful', 'easy', 'normal', 'hard'].map((value) => ({ value, label: humanizeKey(value) })),
            })}
            ${field({
              label: 'Game mode',
              name: 'worldGamemode',
              type: 'select',
              value: 'survival',
              options: ['survival', 'creative', 'adventure', 'spectator'].map((value) => ({ value, label: humanizeKey(value) })),
            })}
          </div>
          <div class="toggle-stack">
            ${field({ type: 'toggle', label: 'Generate structures', name: 'worldStructures', value: true, hint: 'Villages, temples, strongholds and other features.' })}
            ${field({ type: 'toggle', label: 'Hardcore', name: 'worldHardcore', value: false, hint: 'Players cannot respawn.' })}
          </div>
        </form>`,
      footer: `
        <button class="btn btn-ghost" type="button" data-world-cancel>Cancel</button>
        <button class="btn btn-primary" type="button" data-world-confirm>${icon('plus', 15)} Create world</button>`,
      onMount: ({ dialog, close }) => {
        const form = dialog.querySelector('#new-world-form');
        const submit = dialog.querySelector('[data-world-confirm]');
        dialog.querySelector('[data-world-cancel]').addEventListener('click', () => close());
        const run = async () => {
          const values = readForm(form);
          const name = String(values.worldName || '').trim();
          if (!name) {
            toast('Give the world a name.', { type: 'warning' });
            return;
          }
          setBusy(submit, true);
          try {
            await api.createWorld(ctx.id, {
              name,
              seed: String(values.worldSeed || '').trim() || null,
              difficulty: values.worldDifficulty,
              gamemode: values.worldGamemode,
              generateStructures: Boolean(values.worldStructures),
              hardcore: Boolean(values.worldHardcore),
            });
            close();
            toastSuccess(`World ${name} created.`, 'World ready');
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
      },
    });
    void modal;
  };

  const switchWorld = async (world) => {
    const ok = await confirmDialog({
      title: `Activate ${world.name}?`,
      message: 'The server will use this world the next time it starts. Restart the server to apply the change.',
      confirmText: 'Activate world',
      iconName: 'play',
    });
    if (!ok) return;
    try {
      await api.switchWorld(ctx.id, world.name);
      toastSuccess(`${world.name} is now the active world.`, 'World switched');
      await load();
    } catch (failure) {
      toastError(failure);
    }
  };

  const deleteWorld = async (world) => {
    const ok = await confirmDialog({
      title: `Delete ${world.name}?`,
      message: 'The world folder and every region inside it will be permanently removed. This cannot be undone.',
      confirmText: 'Delete world',
      danger: true,
      iconName: 'trash',
      requireText: world.name,
    });
    if (!ok) return;
    try {
      await api.deleteWorld(ctx.id, world.name);
      toastSuccess(`World ${world.name} deleted.`);
      await load();
    } catch (failure) {
      toastError(failure);
    }
  };

  const backupWorld = async (world) => {
    try {
      await api.createBackup(ctx.id, `World backup · ${world.name}`, true);
      toastSuccess(`Backup of ${world.name} started.`, 'Backup');
    } catch (failure) {
      toastError(failure);
    }
  };

  const openWorldMenu = (anchor, world, active) => {
    openMenu(anchor, [
      { label: 'Activate world', icon: 'play', disabled: world.isActive || active === world.name, onSelect: () => switchWorld(world) },
      { label: 'Back up world', icon: 'archive', onSelect: () => backupWorld(world) },
      { separator: true },
      {
        label: 'Delete world',
        icon: 'trash',
        danger: true,
        disabled: world.isActive || active === world.name,
        onSelect: () => deleteWorld(world),
      },
    ]);
  };

  const save = async (form, button) => {
    if (!dirty) return;
    const settings = collectWorldSettings(form);
    setBusy(button, true, 'Saving…');
    try {
      await api.updateWorldSettings(ctx.id, settings);
      data.settings = { ...data.settings, ...settings };
      originalSnapshot = JSON.stringify(collectWorldSettings(form));
      dirty = false;
      updateDirty();
      toastSuccess('World settings saved.', 'Saved');
    } catch (failure) {
      toastError(failure);
    } finally {
      setBusy(button, false);
      updateDirty();
    }
  };

  root.addEventListener('submit', (event) => {
    const form = event.target.closest('#world-settings-form');
    if (!form) return;
    event.preventDefault();
    const button = form.querySelector('[data-world-save]:not([disabled])') || form.querySelector('[data-world-save]');
    void save(form, button);
  });

  root.addEventListener('input', (event) => {
    if (event.target.closest('#world-settings-form')) updateDirty();
  });
  root.addEventListener('change', (event) => {
    if (event.target.closest('#world-settings-form')) updateDirty();
  });

  root.addEventListener('click', async (event) => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'retry') {
      await load();
      return;
    }
    if (event.target.closest('[data-world-refresh]')) {
      await load();
      return;
    }
    if (event.target.closest('[data-world-create]')) {
      createWorld();
      return;
    }
    if (event.target.closest('[data-world-reset]')) {
      if (dirty) {
        const ok = await confirmDialog({
          title: 'Discard unsaved changes?',
          message: 'The form will reload the values currently stored by the host engine.',
          confirmText: 'Discard changes',
          danger: true,
        });
        if (!ok) return;
      }
      await load();
      return;
    }
    const menu = event.target.closest('[data-world-menu]');
    if (menu) {
      const world = data?.worlds?.find((entry) => entry.name === menu.dataset.worldMenu);
      if (world) openWorldMenu(menu, world, data.activeWorld);
      return;
    }
  });

  unsubStatus = ctx.onServerStatus((next) => {
    server = next;
    renderNote();
  });

  await load();
  renderNote();

  return () => {
    destroyed = true;
    unsubStatus?.();
  };
}

function collectWorldSettings(form) {
  const values = readForm(form);
  const settings = {
    levelName: String(values.levelName || '').trim(),
    seed: String(values.seed ?? '').trim(),
    difficulty: values.difficulty,
    gamemode: values.gamemode,
    levelType: values.levelType,
    spawnProtection: numeric(values.spawnProtection),
    viewDistance: numeric(values.viewDistance),
    simulationDistance: numeric(values.simulationDistance),
    borderSize: numeric(values.borderSize),
    borderCenterX: numeric(values.borderCenterX),
    borderCenterZ: numeric(values.borderCenterZ),
    hardcore: Boolean(values.hardcore),
    pvp: Boolean(values.pvp),
    generateStructures: Boolean(values.generateStructures),
    allowFlight: Boolean(values.allowFlight),
    allowNether: Boolean(values.allowNether),
    allowEnd: Boolean(values.allowEnd),
    gamerules: {},
  };
  for (const node of form.querySelectorAll('[data-gamerule]')) {
    const key = node.dataset.gamerule;
    const type = node.dataset.ruleType;
    if (!key) continue;
    if (type === 'boolean') settings.gamerules[key] = Boolean(node.checked);
    else if (type === 'number') settings.gamerules[key] = numeric(node.value);
    else settings.gamerules[key] = node.value;
  }
  return settings;
}

function numeric(value) {
  const number = toNumber(value);
  return number === null ? null : number;
}

function worldRow(world, active) {
  const isActive = world.isActive || world.name === active;
  return `
    <div class="world-row${isActive ? ' is-active' : ''}">
      <span class="world-icon">${icon(isActive ? 'globe' : 'map', 18)}</span>
      <div class="world-copy">
        <strong>${esc(world.name)}</strong>
        <span>
          ${world.sizeBytes !== null ? formatBytes(world.sizeBytes) : 'Size not reported'}
          ${world.lastPlayed ? ` · ${esc(formatRelativeTime(world.lastPlayed))}` : ''}
        </span>
      </div>
      ${isActive ? '<span class="world-active">Active</span>' : ''}
      <button class="icon-btn" type="button" data-world-menu="${esc(world.name)}" aria-label="Manage ${esc(world.name)}">${icon('more-horizontal', 16)}</button>
    </div>
  `;
}

function renderGamerules(rules) {
  if (!rules.length) {
    return `<div class="gamerules-empty">${icon('info', 18)}<p>The host engine did not return any gamerules. They will appear here automatically when <code>get_world_settings</code> includes a <code>gamerules</code> object or array.</p></div>`;
  }
  const booleans = rules.filter((rule) => rule.type === 'boolean');
  const others = rules.filter((rule) => rule.type !== 'boolean');
  return `
    <div class="gamerules-grid">
      ${booleans
        .map(
          (rule) => `
        <label class="gamerule-toggle">
          <span>
            <strong>${esc(humanizeKey(rule.key))}</strong>
            <small>${esc(rule.key)}</small>
          </span>
          <input class="toggle-input" type="checkbox" data-gamerule="${esc(rule.key)}" data-rule-type="boolean" ${toBool(rule.value) ? 'checked' : ''} />
          <span class="toggle-ui"></span>
        </label>`,
        )
        .join('')}
    </div>
    ${
      others.length
        ? `<div class="gamerules-other settings-grid">
            ${others
              .map((rule) =>
                field({
                  label: humanizeKey(rule.key),
                  name: `gamerule_${rule.key}`,
                  type: rule.type === 'number' ? 'number' : 'text',
                  value: rule.value,
                  hint: rule.key,
                }).replace('<input class="input"', `<input data-gamerule="${esc(rule.key)}" data-rule-type="${rule.type}" class="input"`),
              )
              .join('')}
          </div>`
        : ''
    }
  `;
}
