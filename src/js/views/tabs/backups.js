/* Backups tab: create snapshots, restore, export and delete. */

import { api, EVENTS, listenEvent, describeError } from '../../core/api.js';
import { icon } from '../../core/icons.js';
import {
  confirmDialog,
  emptyState,
  inlineError,
  openMenu,
  openModal,
  promptDialog,
  readForm,
  setBusy,
  toast,
  toastError,
  toastSuccess,
} from '../../core/ui.js';
import {
  escapeHtml as esc,
  formatBytes,
  formatDateTime,
  formatNumber,
  formatRelativeTime,
  humanizeKey,
} from '../../core/utils.js';

export async function renderBackups(root, ctx) {
  let backups = [];
  let loading = true;
  let error = null;
  let destroyed = false;
  let server = ctx.getServer();
  let unsubStatus = null;
  let unsubProgress = null;
  let progress = null;
  let token = 0;

  root.innerHTML = `
    <div class="tab-page backups-page">
      <section class="panel-card">
        <header class="panel-head">
          <div>
            <h2>Backups</h2>
            <p>Snapshots of the server folder, worlds and configuration.</p>
          </div>
          <div class="panel-actions">
            <button class="icon-btn" type="button" data-backup-refresh title="Refresh backups" aria-label="Refresh backups">${icon('refresh-cw', 16)}</button>
            <button class="btn btn-primary btn-sm" type="button" data-backup-create>${icon('archive', 15)} Create backup</button>
          </div>
        </header>
        <div id="backup-note"></div>
        <div id="backup-progress"></div>
        <div id="backups-content">${backupsLoading()}</div>
      </section>
    </div>
  `;

  const content = root.querySelector('#backups-content');
  const noteRoot = root.querySelector('#backup-note');
  const progressRoot = root.querySelector('#backup-progress');

  const renderNote = () => {
    noteRoot.innerHTML =
      server.status === 'online'
        ? `<div class="notice notice-warning">${icon('alert', 15)}<p>The server is running. You can create a backup, but stop the server before restoring one so file locks do not corrupt the world.</p></div>`
        : `<div class="notice notice-muted">${icon('info', 15)}<p>Backups are written by the host engine. Restoring replaces the current server files with the snapshot.</p></div>`;
  };

  const renderProgress = () => {
    if (!progress) {
      progressRoot.innerHTML = '';
      return;
    }
    const percent = progress.percent;
    progressRoot.innerHTML = `
      <div class="backup-progress-card">
        <div class="backup-progress-head">
          <span class="spinner"></span>
          <strong>${esc(progress.message || 'Creating backup…')}</strong>
          <span>${percent !== null && percent !== undefined ? `${Math.round(percent)}%` : ''}</span>
        </div>
        <div class="progress-track"><span class="progress-fill" style="width:${percent === null || percent === undefined ? 30 : Math.max(0, Math.min(100, percent))}%"></span></div>
      </div>`;
  };

  const render = () => {
    if (destroyed) return;
    renderNote();
    renderProgress();
    if (loading) {
      content.innerHTML = backupsLoading();
      return;
    }
    if (error) {
      content.innerHTML = inlineError(`Backups could not be loaded: ${describeError(error)}`, {
        command: error?.command || 'list_backups',
      });
      return;
    }
    if (!backups.length) {
      content.innerHTML = emptyState({
        iconName: 'archive',
        title: 'No backups yet',
        description: 'Create a snapshot before updating plugins, changing a world or inviting new players.',
        action: `<button class="btn btn-primary btn-sm" type="button" data-backup-create>${icon('archive', 15)} Create the first backup</button>`,
      });
      return;
    }
    content.innerHTML = `
      <div class="backup-table-head">
        <span>Backup</span>
        <span>Size</span>
        <span>Created</span>
        <span>Status</span>
        <span></span>
      </div>
      <div class="backup-table-body">
        ${backups.map((backup) => backupRow(backup, server)).join('')}
      </div>
      <div class="backup-foot">
        ${icon('hard-drive', 14)}
        <span>${formatNumber(backups.length)} snapshot${backups.length === 1 ? '' : 's'} · ${formatBytes(backups.reduce((total, item) => total + (item.sizeBytes || 0), 0))} total</span>
      </div>
    `;
  };

  const load = async () => {
    const currentToken = ++token;
    loading = true;
    error = null;
    render();
    try {
      const result = await api.listBackups(ctx.id);
      if (currentToken !== token || destroyed) return;
      backups = result;
      loading = false;
      error = null;
      render();
    } catch (failure) {
      if (currentToken !== token || destroyed) return;
      loading = false;
      error = failure;
      render();
      toastError(failure);
    }
  };

  const createBackup = () => {
    const modal = openModal({
      title: 'Create a backup',
      subtitle: 'Captures the server folder using the host engine backup pipeline.',
      size: 'sm',
      body: `
        <form id="backup-form" class="backup-form">
          ${fieldMarkup({ label: 'Backup name', name: 'backupName', value: '', placeholder: 'Before the 1.21 update', hint: 'Optional. The host engine will generate a timestamped name if left blank.' })}
          <label class="toggle-field">
            <span class="toggle-copy"><span class="field-label">Include worlds</span><span class="field-hint">Include region files, player data and dimension folders.</span></span>
            <input class="toggle-input" type="checkbox" name="includeWorlds" checked />
            <span class="toggle-ui"></span>
          </label>
        </form>`,
      footer: `
        <button class="btn btn-ghost" type="button" data-backup-cancel>Cancel</button>
        <button class="btn btn-primary" type="button" data-backup-confirm>${icon('archive', 15)} Start backup</button>`,
      onMount: ({ dialog, close }) => {
        const form = dialog.querySelector('#backup-form');
        const submit = dialog.querySelector('[data-backup-confirm]');
        dialog.querySelector('[data-backup-cancel]').addEventListener('click', () => close());
        const run = async () => {
          const values = readForm(form);
          setBusy(submit, true, 'Starting…');
          try {
            const backup = await api.createBackup(ctx.id, String(values.backupName || '').trim() || null, Boolean(values.includeWorlds));
            close();
            if (backup?.id) {
              backups = [backup, ...backups.filter((entry) => entry.id !== backup.id)];
              render();
            }
            toastSuccess('Backup created.', 'Backup ready');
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

  const restore = async (backup) => {
    if (server.status === 'online') {
      toast('Stop the server before restoring a backup.', { type: 'warning' });
      return;
    }
    const ok = await confirmDialog({
      title: `Restore ${backup.name}?`,
      message: 'Every current server file and world will be replaced with the contents of this snapshot. This cannot be undone.',
      confirmText: 'Restore backup',
      danger: true,
      iconName: 'rotate-ccw',
      requireText: backup.name,
    });
    if (!ok) return;
    try {
      await api.restoreBackup(ctx.id, backup.id);
      toastSuccess(`${backup.name} was restored.`, 'Backup restored');
      await ctx.refreshServer().catch(() => {});
      await load();
    } catch (failure) {
      toastError(failure);
    }
  };

  const remove = async (backup) => {
    const ok = await confirmDialog({
      title: `Delete ${backup.name}?`,
      message: 'The snapshot will be permanently removed. The server itself is not affected.',
      confirmText: 'Delete backup',
      danger: true,
      iconName: 'trash',
    });
    if (!ok) return;
    try {
      await api.deleteBackup(ctx.id, backup.id);
      backups = backups.filter((entry) => entry.id !== backup.id);
      render();
      toastSuccess(`${backup.name} deleted.`);
    } catch (failure) {
      toastError(failure);
    }
  };

  const exportBackup = async (backup) => {
    try {
      await api.exportBackup(ctx.id, backup.id);
      toast('Backup export started.', { type: 'success' });
    } catch (failure) {
      toastError(failure);
    }
  };

  const openBackupMenu = (anchor, backup) => {
    openMenu(anchor, [
      { label: 'Restore backup', icon: 'rotate-ccw', disabled: server.status === 'online', onSelect: () => restore(backup) },
      { label: 'Export backup', icon: 'download', onSelect: () => exportBackup(backup) },
      { separator: true },
      { label: 'Delete backup', icon: 'trash', danger: true, onSelect: () => remove(backup) },
    ]);
  };

  root.addEventListener('click', (event) => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'retry') {
      void load();
      return;
    }
    if (event.target.closest('[data-backup-refresh]')) {
      void load();
      return;
    }
    if (event.target.closest('[data-backup-create]')) {
      createBackup();
      return;
    }
    const menu = event.target.closest('[data-backup-menu]');
    if (menu) {
      const backup = backups.find((entry) => entry.id === menu.dataset.backupMenu);
      if (backup) openBackupMenu(menu, backup);
    }
  });

  unsubStatus = ctx.onServerStatus((next) => {
    server = next;
    render();
  });

  unsubProgress = listenEvent(EVENTS.backup, (payload) => {
    const entryId = payload?.id ?? payload?.serverId ?? payload?.server_id;
    if (entryId && String(entryId) !== String(ctx.id)) return;
    let percent = payload?.percent ?? payload?.progress ?? payload?.percentage;
    if (percent !== undefined && percent !== null) {
      percent = Number(percent);
      if (Number.isFinite(percent) && percent <= 1) percent *= 100;
    }
    const done = payload?.done === true || (percent !== undefined && percent !== null && percent >= 100) || /complete|done|finished/i.test(String(payload?.status || ''));
    if (done) {
      progress = null;
      renderProgress();
      void load();
      if (payload?.message) toastSuccess(payload.message, 'Backup');
      return;
    }
    progress = {
      percent: percent === undefined ? null : percent,
      message: payload?.message || payload?.phase || 'Creating backup…',
    };
    renderProgress();
  });

  await load();

  return () => {
    destroyed = true;
    unsubStatus?.();
    unsubProgress?.();
  };
}

function fieldMarkup({ label, name, value = '', placeholder = '', hint = '' }) {
  return `<label class="field">
    <span class="field-label">${esc(label)}</span>
    <input class="input" type="text" name="${esc(name)}" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off" />
    ${hint ? `<span class="field-hint">${esc(hint)}</span>` : ''}
  </label>`;
}

function backupRow(backup, server) {
  const status = String(backup.status || 'complete').toLowerCase();
  const tone = /fail|error/.test(status) ? 'danger' : /restor|running|progress/.test(status) ? 'warning' : 'success';
  const statusLabel = /complete|done|ready/.test(status) ? 'Complete' : /fail|error/.test(status) ? 'Failed' : humanizeKey(status);
  return `
    <div class="backup-row">
      <div class="backup-name-cell">
        <span class="file-type-icon is-backup">${icon('archive', 17)}</span>
        <div>
          <strong>${esc(backup.name)}</strong>
          <span>${backup.note ? esc(backup.note) : backup.world ? `World: ${esc(backup.world)}` : backup.createdAt ? esc(formatDateTime(backup.createdAt)) : 'Snapshot'}</span>
        </div>
      </div>
      <div class="backup-size">${backup.sizeBytes !== null ? formatBytes(backup.sizeBytes) : '—'}</div>
      <div class="backup-created" title="${esc(formatDateTime(backup.createdAt))}">${backup.createdAt ? esc(formatRelativeTime(backup.createdAt)) : '—'}</div>
      <div><span class="backup-status tone-${tone}">${esc(statusLabel)}</span></div>
      <div class="backup-row-actions">
        <button class="icon-btn" type="button" data-backup-menu="${esc(backup.id)}" aria-label="Actions for ${esc(backup.name)}">${icon('more-horizontal', 16)}</button>
      </div>
    </div>
  `;
}

function backupsLoading() {
  return `<div class="backup-loading">${Array.from({ length: 4 })
    .map(() => '<div class="skeleton-row"><span class="skeleton skeleton-avatar"></span><span class="skeleton skeleton-line skeleton-line-lg"></span><span class="skeleton skeleton-line"></span></div>')
    .join('')}</div>`;
}
