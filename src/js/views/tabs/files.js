/* Files tab: browse, search, edit, upload and manage server files. */

import { api, describeError } from '../../core/api.js';
import { icon } from '../../core/icons.js';
import {
  confirmDialog,
  emptyState,
  inlineError,
  openMenu,
  openModal,
  promptDialog,
  setBusy,
  toast,
  toastError,
  toastSuccess,
} from '../../core/ui.js';
import {
  copyText,
  escapeHtml as esc,
  fileExt,
  formatBytes,
  formatDateTime,
  formatNumber,
  formatRelativeTime,
  isTextFile,
  parentPath,
} from '../../core/utils.js';

export async function renderFiles(root, ctx) {
  let currentPath = '';
  let entries = [];
  let query = '';
  let loading = true;
  let error = null;
  let destroyed = false;
  let requestToken = 0;
  let server = ctx.getServer();
  let unsubStatus = null;

  root.innerHTML = `
    <div class="tab-page files-page">
      <section class="panel-card files-panel">
        <header class="panel-head files-head">
          <div>
            <h2>Server files</h2>
            <p>Edit configuration, install jars and inspect the world folder.</p>
          </div>
          <div class="panel-actions">
            <div class="search-field compact">
              ${icon('search', 14)}
              <input class="input search-input" type="search" placeholder="Filter this folder…" data-file-search autocomplete="off" />
            </div>
            <button class="btn btn-secondary btn-sm" type="button" data-action="new-folder">${icon('folder-plus', 15)} Folder</button>
            <button class="btn btn-secondary btn-sm" type="button" data-action="new-file">${icon('file-plus', 15)} File</button>
            <button class="btn btn-primary btn-sm" type="button" data-action="upload">${icon('upload', 15)} Upload</button>
          </div>
        </header>

        <div class="file-toolbar">
          <div class="file-path-row">
            <button class="icon-btn" type="button" data-action="up" title="Up one folder" aria-label="Up one folder" disabled>${icon('arrow-up', 16)}</button>
            <button class="icon-btn" type="button" data-action="refresh-files" title="Refresh" aria-label="Refresh folder">${icon('refresh-cw', 16)}</button>
            <nav class="file-breadcrumbs" id="file-breadcrumbs" aria-label="File path"></nav>
          </div>
          <span class="file-count" id="file-count">Loading…</span>
        </div>

        <div id="files-status-note"></div>
        <div id="files-table" class="files-table">${filesLoading()}</div>
      </section>
    </div>
  `;

  const tableRoot = root.querySelector('#files-table');
  const breadcrumbRoot = root.querySelector('#file-breadcrumbs');
  const countLabel = root.querySelector('#file-count');
  const searchInput = root.querySelector('[data-file-search]');
  const noteRoot = root.querySelector('#files-status-note');
  const upButton = root.querySelector('[data-action="up"]');

  const currentEntries = () => {
    if (!query) return entries;
    return entries.filter((entry) => entry.name.toLowerCase().includes(query));
  };

  const renderNote = () => {
    if (server.status === 'online') {
      noteRoot.innerHTML = `<div class="notice notice-muted">${icon('info', 15)}<p>This server is running. Restart it after changing files such as <code>server.properties</code> or installed jars.</p></div>`;
    } else {
      noteRoot.innerHTML = '';
    }
  };

  const renderBreadcrumbs = () => {
    const parts = breadcrumbParts(currentPath);
    breadcrumbRoot.innerHTML = `
      <button class="crumb ${parts.length ? '' : 'is-current'}" type="button" data-file-path="">
        ${icon('home', 13)} <span>Server root</span>
      </button>
      ${parts
        .map(
          (part, index) => `
          ${index > 0 || parts.length ? `<span class="crumb-sep">/</span>` : ''}
          <button class="crumb ${index === parts.length - 1 ? 'is-current' : ''}" type="button" data-file-path="${esc(part.path)}" title="${esc(part.path)}">${esc(part.name)}</button>`,
        )
        .join('')}
    `;
    upButton.disabled = !currentPath;
  };

  const render = () => {
    if (destroyed) return;
    renderBreadcrumbs();
    renderNote();
    const visible = currentEntries();
    countLabel.textContent = loading
      ? 'Loading…'
      : `${formatNumber(visible.length)}${visible.length !== entries.length ? ` of ${formatNumber(entries.length)}` : ''} item${entries.length === 1 ? '' : 's'}`;
    if (loading) {
      tableRoot.innerHTML = filesLoading();
      return;
    }
    if (error) {
      tableRoot.innerHTML = errorStateMarkup(error);
      return;
    }
    if (!entries.length) {
      tableRoot.innerHTML = emptyState({
        iconName: 'folder-open',
        title: currentPath ? 'This folder is empty' : 'This server folder is empty',
        description: 'Upload software, create configuration files or add a world folder.',
        action: `
          <button class="btn btn-primary btn-sm" type="button" data-action="upload">${icon('upload', 15)} Upload files</button>
          <button class="btn btn-secondary btn-sm" type="button" data-action="new-folder">${icon('folder-plus', 15)} New folder</button>
        `,
      });
      return;
    }
    if (!visible.length) {
      tableRoot.innerHTML = emptyState({
        iconName: 'search',
        title: 'No files match',
        description: 'Clear the search field to see everything in this folder.',
        action: '<button class="btn btn-secondary btn-sm" type="button" data-action="clear-file-search">Clear search</button>',
      });
      return;
    }
    tableRoot.innerHTML = `
      <div class="file-table-head">
        <span>Name</span>
        <span>Size</span>
        <span>Modified</span>
        <span></span>
      </div>
      <div class="file-table-body">
        ${visible.map((entry) => fileRow(entry)).join('')}
      </div>
    `;
  };

  const load = async (path = currentPath) => {
    const token = ++requestToken;
    loading = true;
    error = null;
    render();
    try {
      const result = await api.listFiles(ctx.id, path);
      if (token !== requestToken || destroyed) return;
      entries = result.entries || [];
      currentPath = result.path || path;
      loading = false;
      error = null;
      render();
    } catch (failure) {
      if (token !== requestToken || destroyed) return;
      loading = false;
      error = failure;
      render();
      toastError(failure);
    }
  };

  const openEntry = (entry) => {
    if (entry.isDir) {
      void load(entry.path);
      return;
    }
    void openEditor(entry);
  };

  const openEditor = (entry) => {
    if (!entry.isText) {
      openBinaryInfo(entry);
      return;
    }
    const modal = openModal({
      title: entry.name,
      subtitle: `${entry.path}${entry.sizeBytes !== null ? ` · ${formatBytes(entry.sizeBytes)}` : ''}`,
      size: 'xl',
      className: 'file-editor-modal',
      body: `<div class="editor-loading"><span class="spinner"></span> Reading file…</div>`,
      footer: `
        <span class="editor-state" id="editor-state"></span>
        <button class="btn btn-ghost" type="button" data-editor-close>Close</button>
        <button class="btn btn-secondary" type="button" data-editor-download>${icon('download', 15)} Download</button>
        <button class="btn btn-primary" type="button" data-editor-save disabled>${icon('save', 15)} Save changes</button>`,
      onMount: async ({ dialog, close }) => {
        const body = dialog.querySelector('.modal-body');
        const footer = dialog.querySelector('.modal-footer');
        const state = dialog.querySelector('#editor-state');
        const saveButton = dialog.querySelector('[data-editor-save]');
        const downloadButton = dialog.querySelector('[data-editor-download]');
        const closeButton = dialog.querySelector('[data-editor-close]');
        let original = '';
        let textarea = null;
        let dirty = false;

        closeButton.addEventListener('click', () => close());
        downloadButton.addEventListener('click', async () => {
          try {
            await api.exportFile(ctx.id, entry.path);
            toast('File export started.', { type: 'success' });
          } catch (failure) {
            toastError(failure);
          }
        });

        const save = async () => {
          if (!textarea || !dirty) return;
          setBusy(saveButton, true, 'Saving…');
          try {
            await api.writeFile(ctx.id, entry.path, textarea.value);
            original = textarea.value;
            dirty = false;
            afterChange();
            toastSuccess(`${entry.name} saved.`);
            await load(currentPath);
          } catch (failure) {
            toastError(failure);
          } finally {
            setBusy(saveButton, false);
            saveButton.disabled = !dirty;
          }
        };
        saveButton.addEventListener('click', save);

        const afterChange = () => {
          state.textContent = dirty ? 'Unsaved changes' : 'Saved';
          state.className = `editor-state${dirty ? ' is-dirty' : ''}`;
          saveButton.disabled = !dirty;
        };

        const keyHandler = (event) => {
          if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
            event.preventDefault();
            void save();
          }
        };
        dialog.addEventListener('keydown', keyHandler);

        try {
          const file = await api.readFile(ctx.id, entry.path);
          original = file.content;
          if (file.binary) {
            body.innerHTML = binaryBody(file, entry);
            saveButton.disabled = true;
            state.textContent = 'Binary file';
            return;
          }
          body.innerHTML = `
            ${file.truncated ? `<div class="notice notice-warning">${icon('alert', 15)}<p>The host engine returned a truncated file. Saving will replace it with the visible content only.</p></div>` : ''}
            <textarea class="code-editor" data-file-editor spellcheck="false" wrap="off">${esc(file.content)}</textarea>
            <div class="editor-meta">
              <span id="editor-lines"></span>
              <span>${file.sizeBytes !== null ? formatBytes(file.sizeBytes) : `${formatNumber(file.content.length)} characters`}</span>
              <span>Ctrl + S to save</span>
            </div>`;
          textarea = body.querySelector('[data-file-editor]');
          const lines = body.querySelector('#editor-lines');
          const countLines = () => {
            lines.textContent = `${formatNumber(textarea.value.split('\n').length)} lines`;
          };
          countLines();
          textarea.addEventListener('input', () => {
            dirty = textarea.value !== original;
            countLines();
            afterChange();
          });
          afterChange();
          setTimeout(() => textarea.focus(), 40);
        } catch (failure) {
          body.innerHTML = `<div class="modal-error">${inlineError(`The file could not be opened: ${describeError(failure)}`, {
            command: failure?.command || 'read_file',
          })}</div>`;
          state.textContent = 'Could not read file';
        }
      },
    });
    void modal;
  };

  const openBinaryInfo = (entry) => {
    const modal = openModal({
      title: entry.name,
      subtitle: entry.path,
      size: 'sm',
      body: `
        <div class="binary-preview">
          <span class="binary-icon">${icon(fileIcon(entry), 30)}</span>
          <p>This looks like a binary file (${fileExt(entry.name) ? `.${esc(fileExt(entry.name))}` : 'unknown format'})${entry.sizeBytes !== null ? `, ${formatBytes(entry.sizeBytes)}` : ''}. The built-in editor only opens text files.</p>
        </div>`,
      footer: `
        <button class="btn btn-ghost" type="button" data-binary-close>Close</button>
        <button class="btn btn-primary" type="button" data-binary-download>${icon('download', 15)} Download</button>`,
      onMount: ({ dialog, close }) => {
        dialog.querySelector('[data-binary-close]').addEventListener('click', () => close());
        dialog.querySelector('[data-binary-download]').addEventListener('click', async () => {
          try {
            await api.exportFile(ctx.id, entry.path);
            close();
            toast('File export started.', { type: 'success' });
          } catch (failure) {
            toastError(failure);
          }
        });
      },
    });
    void modal;
  };

  const createNew = async (kind) => {
    const isFolder = kind === 'folder';
    const name = await promptDialog({
      title: isFolder ? 'New folder' : 'New file',
      message: `Created inside <code>${esc(currentPath || 'the server root')}</code>.`,
      label: isFolder ? 'Folder name' : 'File name',
      placeholder: isFolder ? 'plugins' : 'server.properties',
      confirmText: isFolder ? 'Create folder' : 'Create file',
      validate: (value) => {
        if (!value) return 'Enter a name.';
        if (/[\\/]/.test(value)) return 'Names cannot contain slashes.';
        return null;
      },
    });
    if (!name) return;
    try {
      if (isFolder) await api.createDirectory(ctx.id, currentPath, name);
      else await api.createFile(ctx.id, currentPath, name);
      toastSuccess(`${isFolder ? 'Folder' : 'File'} ${name} created.`);
      await load(currentPath);
      if (!isFolder && isTextFile(name)) {
        const created = entries.find((entry) => entry.name === name);
        if (created) openEditor(created);
      }
    } catch (failure) {
      toastError(failure);
    }
  };

  const renameEntry = async (entry) => {
    const name = await promptDialog({
      title: 'Rename',
      message: `Renaming <code>${esc(entry.name)}</code>.`,
      label: 'New name',
      value: entry.name,
      confirmText: 'Rename',
      validate: (value) => {
        if (!value) return 'Enter a name.';
        if (/[\\/]/.test(value)) return 'Names cannot contain slashes.';
        if (value === entry.name) return 'Choose a different name.';
        return null;
      },
    });
    if (!name) return;
    try {
      await api.renamePath(ctx.id, entry.path, name);
      toastSuccess(`${entry.name} renamed to ${name}.`);
      await load(currentPath);
    } catch (failure) {
      toastError(failure);
    }
  };

  const deleteEntry = async (entry) => {
    const ok = await confirmDialog({
      title: `Delete ${entry.name}?`,
      message: entry.isDir
        ? 'This permanently deletes the folder and everything inside it. This cannot be undone.'
        : 'This permanently deletes the file. This cannot be undone.',
      confirmText: entry.isDir ? 'Delete folder' : 'Delete file',
      danger: true,
      iconName: 'trash',
      requireText: entry.isDir ? entry.name : null,
    });
    if (!ok) return;
    try {
      await api.deletePath(ctx.id, entry.path);
      toastSuccess(`${entry.name} deleted.`);
      await load(currentPath);
    } catch (failure) {
      toastError(failure);
    }
  };

  const upload = async () => {
    try {
      const result = await api.importFiles(ctx.id, currentPath);
      if (result && typeof result === 'object' && (result.imported !== undefined || result.count !== undefined)) {
        toastSuccess(`${formatNumber(result.imported ?? result.count)} file(s) imported.`);
      } else {
        toastSuccess('Files imported.');
      }
      await load(currentPath);
    } catch (failure) {
      toastError(failure);
    }
  };

  const openMenuForEntry = (anchor, entry) => {
    const items = [
      entry.isDir
        ? { label: 'Open folder', icon: 'folder-open', onSelect: () => load(entry.path) }
        : { label: entry.isText ? 'Edit file' : 'File details', icon: entry.isText ? 'pencil' : 'info', onSelect: () => openEntry(entry) },
      { label: 'Copy path', icon: 'copy', onSelect: () => copyPath(entry.path) },
    ];
    if (!entry.isDir) items.push({ label: 'Download', icon: 'download', onSelect: () => api.exportFile(ctx.id, entry.path).then(() => toast('File export started.', { type: 'success' })).catch(toastError) });
    if (entry.isDir) items.push({ label: 'Open in file manager', icon: 'external-link', onSelect: () => api.openPath(ctx.id, entry.path).catch(toastError) });
    items.push(
      { separator: true },
      { label: 'Rename', icon: 'pencil', onSelect: () => renameEntry(entry) },
      { label: 'Delete', icon: 'trash', danger: true, onSelect: () => deleteEntry(entry) },
    );
    openMenu(anchor, items);
  };

  const copyPath = async (path) => {
    const ok = await copyText(path);
    toast(ok ? 'Path copied to the clipboard.' : 'Could not copy the path.', { type: ok ? 'success' : 'error', duration: 2400 });
  };

  root.addEventListener('click', async (event) => {
    const crumb = event.target.closest('[data-file-path]');
    if (crumb) {
      if (loading) return;
      query = '';
      searchInput.value = '';
      await load(crumb.dataset.filePath);
      return;
    }
    const open = event.target.closest('[data-open-entry]');
    if (open) {
      const entry = entries.find((item) => item.path === open.dataset.openEntry);
      if (entry) openEntry(entry);
      return;
    }
    const menu = event.target.closest('[data-file-menu]');
    if (menu) {
      const entry = entries.find((item) => item.path === menu.dataset.fileMenu);
      if (entry) openMenuForEntry(menu, entry);
      return;
    }
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (!action) return;
    if (action === 'up') {
      await load(parentPath(currentPath));
    } else if (action === 'refresh-files') {
      await load(currentPath);
    } else if (action === 'new-folder') {
      await createNew('folder');
    } else if (action === 'new-file') {
      await createNew('file');
    } else if (action === 'upload') {
      await upload();
    } else if (action === 'clear-file-search') {
      query = '';
      searchInput.value = '';
      render();
    }
  });

  searchInput.addEventListener('input', () => {
    query = searchInput.value.trim().toLowerCase();
    render();
  });

  unsubStatus = ctx.onServerStatus((next) => {
    server = next;
    renderNote();
  });

  await load('');
  renderNote();

  return () => {
    destroyed = true;
    unsubStatus?.();
  };
}

function breadcrumbParts(path) {
  const raw = String(path || '');
  if (!raw) return [];
  const separator = raw.includes('\\') && !raw.includes('/') ? '\\' : '/';
  const pieces = raw.split(/[\\/]/).filter((piece) => piece !== '' && piece !== '.');
  let acc = raw.startsWith(separator) ? separator : '';
  return pieces.map((piece) => {
    if (!acc) acc = piece;
    else if (acc.endsWith('/') || acc.endsWith('\\')) acc = `${acc}${piece}`;
    else acc = `${acc}${separator}${piece}`;
    return { name: piece, path: acc };
  });
}

function fileRow(entry) {
  const size = entry.isDir ? '—' : entry.sizeLabelRaw || (entry.sizeBytes !== null ? formatBytes(entry.sizeBytes) : '—');
  const modified = entry.modifiedAt ? formatRelativeTime(entry.modifiedAt) : '—';
  return `
    <div class="file-row${entry.isDir ? ' is-folder' : ''}">
      <div class="file-name-cell">
        <span class="file-type-icon ${entry.isDir ? 'is-folder' : ''}">${icon(fileIcon(entry), 18)}</span>
        <button class="file-name-button" type="button" data-open-entry="${esc(entry.path)}" title="${esc(entry.name)}">
          <span>${esc(entry.name)}</span>
          ${entry.hidden ? '<span class="file-hidden">hidden</span>' : ''}
        </button>
        <span class="file-kind">${entry.isDir ? 'Folder' : fileExt(entry.name) ? `.${esc(fileExt(entry.name))}` : 'File'}</span>
      </div>
      <div class="file-size">${esc(size)}</div>
      <div class="file-modified" title="${esc(formatDateTime(entry.modifiedAt))}">${esc(modified)}</div>
      <div class="file-row-actions">
        <button class="icon-btn" type="button" data-file-menu="${esc(entry.path)}" aria-label="Actions for ${esc(entry.name)}" title="Actions">${icon('more-horizontal', 16)}</button>
      </div>
    </div>
  `;
}

function fileIcon(entry) {
  if (entry.isDir) return 'folder';
  const ext = fileExt(entry.name);
  if (['jar', 'zip', 'gz', 'tar', '7z', 'rar'].includes(ext)) return 'package';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico'].includes(ext)) return 'camera';
  if (['log', 'txt'].includes(ext)) return 'file-text';
  if (['json', 'yml', 'yaml', 'toml', 'properties', 'conf', 'cfg', 'ini', 'xml'].includes(ext)) return 'file-text';
  if (['sh', 'bat', 'cmd', 'ps1', 'js', 'ts', 'lua', 'py', 'java'].includes(ext)) return 'code';
  if (['dat', 'mca', 'nbt', 'lock'].includes(ext)) return 'database';
  return 'file';
}

function filesLoading() {
  return `<div class="file-loading">${Array.from({ length: 7 })
    .map(() => '<div class="skeleton-row"><span class="skeleton skeleton-avatar"></span><span class="skeleton skeleton-line skeleton-line-lg"></span><span class="skeleton skeleton-line"></span></div>')
    .join('')}</div>`;
}

function errorStateMarkup(error) {
  return inlineError(`This folder could not be loaded: ${describeError(error)}`, {
    command: error?.command || 'list_files',
  });
}

function binaryBody(file, entry) {
  return `<div class="binary-preview">
    <span class="binary-icon">${icon(fileIcon(entry), 32)}</span>
    <p>This file contains binary data${file.sizeBytes !== null ? ` (${formatBytes(file.sizeBytes)})` : ''}, so it cannot be edited as text.</p>
    <p class="binary-hint">Use the download button to open it with another application.</p>
  </div>`;
}
