/* App settings: appearance, host information and diagnostics. */

import { api, connectionInfo, describeError, isTauri } from '../core/api.js';
import { icon } from '../core/icons.js';
import { toast, toastError, toastSuccess } from '../core/ui.js';
import {
  escapeHtml as esc,
  formatMemoryMb,
  formatNumber,
} from '../core/utils.js';

const SETTINGS_KEY = 'nyxfriends.appearance.v1';

const ACCENTS = [
  { id: 'violet', label: 'Violet', color: '#9d4edd', rgb: '157, 78, 221', hover: '#b56eff', hoverRgb: '181, 110, 255' },
  { id: 'orchid', label: 'Orchid', color: '#c264f5', rgb: '194, 100, 245', hover: '#d78cff', hoverRgb: '215, 140, 255' },
  { id: 'indigo', label: 'Indigo', color: '#7258f0', rgb: '114, 88, 240', hover: '#9179ff', hoverRgb: '145, 121, 255' },
  { id: 'magenta', label: 'Magenta', color: '#e055c8', rgb: '224, 85, 200', hover: '#f478dd', hoverRgb: '244, 120, 221' },
];

export function loadAppearance() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (saved && typeof saved === 'object') return { accent: 'violet', compact: false, reduceMotion: false, ...saved };
  } catch {
    /* ignore */
  }
  return { accent: 'violet', compact: false, reduceMotion: false };
}

export function applyAppearance(appearance = loadAppearance()) {
  const accent = ACCENTS.find((entry) => entry.id === appearance.accent) || ACCENTS[0];
  const root = document.documentElement;
  root.style.setProperty('--accent-primary', accent.color);
  root.style.setProperty('--accent-primary-hover', accent.hover);
  root.style.setProperty('--accent-rgb', accent.rgb);
  root.style.setProperty('--accent-hover-rgb', accent.hoverRgb);
  root.classList.toggle('is-compact', Boolean(appearance.compact));
  root.classList.toggle('reduce-motion', Boolean(appearance.reduceMotion));
}

export async function renderAppSettings(container) {
  let appearance = loadAppearance();
  let info = null;
  let infoError = null;
  let loadingInfo = true;
  let destroyed = false;
  const connection = connectionInfo();

  container.innerHTML = `
    <section class="view-page app-settings-page">
      <header class="page-header">
        <div class="page-heading">
          <p class="eyebrow"><span class="eyebrow-dot"></span>Host</p>
          <h1>App settings</h1>
          <p class="page-subtitle">Appearance, local resources and the connection between this window and the Rust host engine.</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-secondary" type="button" data-settings-refresh>${icon('refresh-cw', 16)} Recheck host</button>
          <button class="btn btn-primary" type="button" data-action="open-api">${icon('code', 16)} API reference</button>
        </div>
      </header>

      <div class="settings-layout">
        <div class="settings-column">
          <section class="panel-card">
            <header class="panel-head">
              <div>
                <h2>Appearance</h2>
                <p>Saved in this window. The layout stays dark to match the NyxFriends brand.</p>
              </div>
              <span class="panel-icon">${icon('sparkles', 17)}</span>
            </header>
            <div class="field">
              <span class="field-label">Accent colour</span>
              <div class="accent-picker" role="radiogroup" aria-label="Accent colour">
                ${ACCENTS.map(
                  (accent) => `
                  <button class="accent-swatch${appearance.accent === accent.id ? ' is-active' : ''}" type="button" role="radio" aria-checked="${appearance.accent === accent.id}" data-accent="${accent.id}" title="${esc(accent.label)}">
                    <span style="background:${accent.color}"></span>
                    <small>${esc(accent.label)}</small>
                  </button>`,
                ).join('')}
              </div>
            </div>
            <div class="toggle-grid settings-toggles">
              <label class="toggle-field">
                <span class="toggle-copy"><span class="field-label">Compact density</span><span class="field-hint">Reduce padding to fit more on screen.</span></span>
                <input class="toggle-input" type="checkbox" data-setting="compact" ${appearance.compact ? 'checked' : ''} />
                <span class="toggle-ui" aria-hidden="true"></span>
              </label>
              <label class="toggle-field">
                <span class="toggle-copy"><span class="field-label">Reduce motion</span><span class="field-hint">Turn off ambient and transition animations.</span></span>
                <input class="toggle-input" type="checkbox" data-setting="reduceMotion" ${appearance.reduceMotion ? 'checked' : ''} />
                <span class="toggle-ui" aria-hidden="true"></span>
              </label>
            </div>
          </section>

          <section class="panel-card">
            <header class="panel-head">
              <div>
                <h2>Local storage</h2>
                <p>Where NyxFriends keeps servers, backups and configuration on this machine.</p>
              </div>
              <span class="panel-icon">${icon('hard-drive', 17)}</span>
            </header>
            <div id="host-info">${infoLoading()}</div>
            <div class="settings-actions">
              <button class="btn btn-secondary btn-sm" type="button" data-open-data-folder>${icon('folder-open', 15)} Open data folder</button>
            </div>
          </section>

          <section class="panel-card">
            <header class="panel-head">
              <div>
                <h2>Host connection</h2>
                <p>Diagnostics for the Tauri bridge used by every action in this UI.</p>
              </div>
              <span class="status-pill ${connection.available ? 'tone-success' : 'tone-warning'}">
                <span class="status-dot${connection.available ? '' : ' is-pulsing'}"></span>
                <span>${connection.available ? 'Reachable' : 'Not connected'}</span>
              </span>
            </header>
            <dl class="diagnostic-list">
              <div><dt>Tauri global API</dt><dd class="${connection.hasGlobal ? 'text-success' : 'text-muted'}">${connection.hasGlobal ? 'Detected' : 'Not present'}</dd></div>
              <div><dt>Tauri internals</dt><dd class="${connection.hasInternals ? 'text-success' : 'text-muted'}">${connection.hasInternals ? 'Detected' : 'Not present'}</dd></div>
              <div><dt>Event bridge</dt><dd class="${connection.hasEvents ? 'text-success' : 'text-muted'}">${connection.hasEvents ? 'Available' : 'Unavailable'}</dd></div>
              <div><dt>Page origin</dt><dd class="mono-text">${esc(connection.origin || 'unknown')}</dd></div>
              <div><dt>Protocol</dt><dd class="mono-text">${esc(connection.protocol || 'unknown')}</dd></div>
            </dl>
            ${
              connection.available
                ? `<div class="notice notice-muted">${icon('check-circle', 15)}<p>The host engine is connected. Commands listed in the API reference can be invoked.</p></div>`
                : `<div class="notice notice-warning">${icon('alert', 15)}<p>This page is not running inside Tauri. Every command will return a “host engine not connected” error until you launch the Tauri app.</p></div>`
            }
          </section>
        </div>

        <aside class="settings-column settings-side">
          <section class="panel-card about-card">
            <img class="about-logo" src="./assets/logo.svg" alt="" width="56" height="56" />
            <h2>NyxFriends</h2>
            <p class="about-version" id="about-version">Free Minecraft server hosting</p>
            <p class="about-copy">Run Minecraft servers on your own computer. Everything stays local: worlds, backups, logs and configuration.</p>
            <div class="about-links">
              <button class="btn btn-secondary btn-sm" type="button" data-action="open-api">${icon('code', 15)} API reference</button>
              <button class="btn btn-ghost btn-sm" type="button" data-action="host-details">${icon('circle-help', 15)} Diagnostics</button>
            </div>
            <p class="about-license">MIT licensed · Built with Tauri and Rust</p>
          </section>

          <section class="panel-card shortcut-card">
            <header class="panel-head compact"><h2>Keyboard shortcuts</h2></header>
            <dl class="shortcut-list">
              <div><dt>Search servers</dt><dd><kbd>Ctrl</kbd><kbd>K</kbd></dd></div>
              <div><dt>Go to servers</dt><dd><kbd>G</kbd><kbd>S</kbd></dd></div>
              <div><dt>New server</dt><dd><kbd>G</kbd><kbd>N</kbd></dd></div>
              <div><dt>Save file (editor)</dt><dd><kbd>Ctrl</kbd><kbd>S</kbd></dd></div>
              <div><dt>Clear console view</dt><dd><kbd>Ctrl</kbd><kbd>L</kbd></dd></div>
            </dl>
          </section>
        </aside>
      </div>
    </section>
  `;

  const infoRoot = container.querySelector('#host-info');
  const aboutVersion = container.querySelector('#about-version');

  const renderInfo = () => {
    if (destroyed) return;
    if (loadingInfo) {
      infoRoot.innerHTML = infoLoading();
      return;
    }
    if (infoError) {
      infoRoot.innerHTML = `<div class="inline-error">${icon('alert-circle', 17)}<span>${esc(describeError(infoError))}</span><code>get_app_info</code></div>`;
      return;
    }
    if (!info) {
      infoRoot.innerHTML = `<div class="notice notice-muted">${icon('info', 15)}<p>The host engine did not return app information. Data locations will appear once <code>get_app_info</code> is implemented.</p></div>`;
      return;
    }
    infoRoot.innerHTML = `
      <dl class="host-info-grid">
        <div><dt>App version</dt><dd>${esc(info.version || 'Not reported')}</dd></div>
        <div><dt>Tauri</dt><dd>${esc(info.tauriVersion || 'Not reported')}</dd></div>
        <div><dt>Platform</dt><dd>${esc(info.platform || 'Not reported')}${info.arch ? ` · ${esc(info.arch)}` : ''}</dd></div>
        <div><dt>Java</dt><dd>${esc(info.javaVersion || 'Not reported')}</dd></div>
        <div><dt>Memory</dt><dd>${info.totalMemoryMb ? `${formatMemoryMb(info.availableMemoryMb)} free of ${formatMemoryMb(info.totalMemoryMb)}` : 'Not reported'}</dd></div>
        <div><dt>CPU cores</dt><dd>${info.cpuCores ? formatNumber(info.cpuCores) : 'Not reported'}</dd></div>
        <div class="is-wide"><dt>Data folder</dt><dd class="mono-text">${esc(info.dataDir || 'Not reported')}</dd></div>
      </dl>
    `;
    if (info.version) aboutVersion.textContent = `Version ${info.version}`;
  };

  const loadInfo = async () => {
    loadingInfo = true;
    infoError = null;
    renderInfo();
    try {
      info = await api.getAppInfo();
    } catch (error) {
      infoError = error;
    }
    loadingInfo = false;
    renderInfo();
  };

  const saveAppearance = () => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(appearance));
    } catch {
      /* ignore */
    }
    applyAppearance(appearance);
  };

  container.addEventListener('click', (event) => {
    const swatch = event.target.closest('[data-accent]');
    if (swatch) {
      appearance = { ...appearance, accent: swatch.dataset.accent };
      container.querySelectorAll('[data-accent]').forEach((node) => {
        const active = node.dataset.accent === appearance.accent;
        node.classList.toggle('is-active', active);
        node.setAttribute('aria-checked', String(active));
      });
      saveAppearance();
      return;
    }
    if (event.target.closest('[data-settings-refresh]')) {
      void loadInfo();
      return;
    }
    if (event.target.closest('[data-open-data-folder]')) {
      api.openAppFolder().catch(toastError);
      return;
    }
  });

  container.addEventListener('change', (event) => {
    const input = event.target.closest('[data-setting]');
    if (!input) return;
    appearance = { ...appearance, [input.dataset.setting]: input.checked };
    saveAppearance();
    toast('Appearance updated.', { type: 'success', duration: 1800 });
  });

  await loadInfo();

  return () => {
    destroyed = true;
  };
}

function infoLoading() {
  return `<div class="skeleton-lines"><span class="skeleton skeleton-line skeleton-line-lg"></span><span class="skeleton skeleton-line"></span><span class="skeleton skeleton-line skeleton-line-sm"></span></div>`;
}
