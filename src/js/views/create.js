/* Create-server flow. All real data (version catalog, host memory) comes from Tauri. */

import { api } from '../core/api.js';
import { upsertServer, loadServers } from '../core/store.js';
import {
  errorState,
  field,
  icon,
  inlineError,
  readForm,
  setBusy,
  toastError,
  toastSuccess,
} from '../core/ui.js';
import {
  escapeHtml as esc,
  formatMemoryMb,
  formatNumber,
  humanizeKey,
} from '../core/utils.js';
import { navigate } from '../core/router.js';

const LOADERS = [
  {
    id: 'paper',
    name: 'Paper',
    icon: 'file-text',
    description: 'High-performance Spigot fork with plugin support. Recommended for most servers.',
    badge: 'Recommended',
  },
  {
    id: 'vanilla',
    name: 'Vanilla',
    icon: 'box',
    description: 'The official Mojang server. No plugins or mods, closest to the base game.',
  },
  {
    id: 'purpur',
    name: 'Purpur',
    icon: 'sparkles',
    description: 'Paper fork with extra gameplay and performance configuration.',
  },
  {
    id: 'fabric',
    name: 'Fabric',
    icon: 'layers',
    description: 'Lightweight mod loader with fast updates for modern Minecraft versions.',
  },
  {
    id: 'forge',
    name: 'Forge',
    icon: 'hammer',
    description: 'The classic modding platform with a very large mod ecosystem.',
  },
  {
    id: 'neoforge',
    name: 'NeoForge',
    icon: 'wrench',
    description: 'Community-driven successor to Forge for recent Minecraft versions.',
  },
  {
    id: 'quilt',
    name: 'Quilt',
    icon: 'feather',
    description: 'Fabric-compatible mod loader focused on modularity.',
  },
];

const DRAFT_KEY = 'nyxfriends.create-draft.v1';

const DEFAULT_DRAFT = {
  name: '',
  loader: 'paper',
  version: '',
  memoryMb: 4096,
  port: 25565,
  maxPlayers: 20,
  onlineMode: true,
  autoStart: false,
  levelName: 'world',
  seed: '',
  difficulty: 'normal',
  gamemode: 'survival',
  hardcore: false,
  pvp: true,
  generateStructures: true,
  whitelistEnabled: false,
  eulaAccepted: false,
  jvmArgs: '',
  directory: '',
};

function loadDraft() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null');
    if (saved && typeof saved === 'object') return { ...DEFAULT_DRAFT, ...saved };
  } catch {
    /* ignore */
  }
  return { ...DEFAULT_DRAFT };
}

function saveDraft(draft) {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    /* ignore */
  }
}

function clearDraft() {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

export async function renderCreate(container) {
  let draft = loadDraft();
  let step = 0;
  let versions = [];
  let versionsLoading = false;
  let hostInfo = null;
  let destroyed = false;

  container.innerHTML = `
    <section class="view-page create-page">
      <header class="page-header">
        <div class="page-heading">
          <a class="back-link" href="#/servers">${icon('arrow-left', 15)} All servers</a>
          <p class="eyebrow"><span class="eyebrow-dot"></span>New server</p>
          <h1>Create a server</h1>
          <p class="page-subtitle">Pick your software, allocate resources and generate the first world.</p>
        </div>
      </header>

      <div class="create-layout">
        <form class="create-form card" id="create-form" novalidate>
          <nav class="stepper" aria-label="Creation steps">
            ${stepperMarkup(0)}
          </nav>

          <div id="create-error" hidden></div>

          <fieldset class="form-step" data-step="0">
            <div class="form-section-heading">
              <span class="form-step-icon">${icon('servers', 18)}</span>
              <div>
                <h2>Identity &amp; software</h2>
                <p>Name the server and choose what runs inside it.</p>
              </div>
            </div>

            <label class="field">
              <span class="field-label">Server name <em>*</em></span>
              <input class="input" name="name" type="text" maxlength="64" placeholder="Survival SMP" autocomplete="off" autofocus />
              <span class="field-hint">Shown in the launcher and in your server list. You can change it later.</span>
            </label>

            <div class="field">
              <span class="field-label">Server software <em>*</em></span>
              <div class="loader-grid" role="radiogroup" aria-label="Server software">
                ${LOADERS.map(loaderMarkup).join('')}
              </div>
            </div>

            <div class="field-row">
              <label class="field">
                <span class="field-label">Minecraft version <em>*</em></span>
                <input class="input" name="version" type="text" list="version-catalog" placeholder="e.g. 1.21.4" autocomplete="off" spellcheck="false" />
                <datalist id="version-catalog"></datalist>
                <span class="field-hint" id="version-hint">Versions will come from the host engine.</span>
              </label>
              <div class="field field-small">
                <span class="field-label">Loader</span>
                <div class="readonly-value" id="loader-readout">Paper</div>
                <span class="field-hint">Change it above.</span>
              </div>
            </div>
          </fieldset>

          <fieldset class="form-step" data-step="1" hidden>
            <div class="form-section-heading">
              <span class="form-step-icon">${icon('cpu', 18)}</span>
              <div>
                <h2>Performance &amp; network</h2>
                <p>Decide how much of this machine the server can use.</p>
              </div>
            </div>

            <label class="field">
              <span class="field-label">Memory allocation <em>*</em></span>
              <div class="range-row">
                <input class="range" name="memoryMb" type="range" min="512" max="32768" step="512" value="${draft.memoryMb}" />
                <output class="range-output" id="memory-output">${formatMemoryMb(draft.memoryMb)}</output>
              </div>
              <div class="preset-row" data-memory-presets>
                ${[2048, 4096, 8192, 16384]
                  .map((mb) => `<button class="chip" type="button" data-memory="${mb}">${formatMemoryMb(mb)}</button>`)
                  .join('')}
              </div>
              <span class="field-hint" id="memory-hint">A good baseline for Paper with a few players is 2–4 GB.</span>
            </label>

            <div class="field-row">
              <label class="field">
                <span class="field-label">Server port <em>*</em></span>
                <input class="input" name="port" type="number" min="1" max="65535" step="1" value="${draft.port}" />
                <span class="field-hint">Players connect on this port. 25565 is the default Minecraft port.</span>
              </label>
              <label class="field">
                <span class="field-label">Max players</span>
                <input class="input" name="maxPlayers" type="number" min="1" max="10000" step="1" value="${draft.maxPlayers}" />
                <span class="field-hint">The soft limit written to server.properties.</span>
              </label>
            </div>

            <div class="toggle-grid">
              ${field({ type: 'toggle', label: 'Online mode', name: 'onlineMode', value: draft.onlineMode, hint: 'Verify player accounts with Mojang. Disable only for proxy or cracked setups.' })}
              ${field({ type: 'toggle', label: 'Start with the host', name: 'autoStart', value: draft.autoStart, hint: 'Launch this server when NyxFriends opens.' })}
            </div>

            <details class="advanced-panel">
              <summary>${icon('sliders', 16)} Advanced launcher options</summary>
              <div class="advanced-body">
                ${field({
                  label: 'JVM arguments',
                  name: 'jvmArgs',
                  value: draft.jvmArgs,
                  placeholder: '-XX:+UseG1GC -XX:+ParallelRefProcEnabled',
                  hint: 'Optional. Leave blank to use the host defaults.',
                })}
                ${field({
                  label: 'Install directory',
                  name: 'directory',
                  value: draft.directory,
                  placeholder: 'Leave blank for the default servers folder',
                  hint: 'Optional absolute path for this server. The host engine validates it.',
                })}
              </div>
            </details>
          </fieldset>

          <fieldset class="form-step" data-step="2" hidden>
            <div class="form-section-heading">
              <span class="form-step-icon">${icon('globe', 18)}</span>
              <div>
                <h2>First world</h2>
                <p>Set the defaults for the world that will be generated on first launch.</p>
              </div>
            </div>

            <div class="field-row">
              <label class="field">
                <span class="field-label">Level name <em>*</em></span>
                <input class="input" name="levelName" type="text" maxlength="64" value="${esc(draft.levelName)}" autocomplete="off" />
                <span class="field-hint">The folder name for this world.</span>
              </label>
              <label class="field">
                <span class="field-label">Seed</span>
                <input class="input" name="seed" type="text" value="${esc(draft.seed)}" placeholder="Leave blank for a random world" autocomplete="off" />
              </label>
            </div>

            <div class="field-row">
              <label class="field">
                <span class="field-label">Difficulty</span>
                <select class="input select" name="difficulty">
                  ${['peaceful', 'easy', 'normal', 'hard'].map((value) => `<option value="${value}" ${draft.difficulty === value ? 'selected' : ''}>${humanizeKey(value)}</option>`).join('')}
                </select>
              </label>
              <label class="field">
                <span class="field-label">Game mode</span>
                <select class="input select" name="gamemode">
                  ${['survival', 'creative', 'adventure', 'spectator'].map((value) => `<option value="${value}" ${draft.gamemode === value ? 'selected' : ''}>${humanizeKey(value)}</option>`).join('')}
                </select>
              </label>
            </div>

            <div class="toggle-grid">
              ${field({ type: 'toggle', label: 'Hardcore mode', name: 'hardcore', value: draft.hardcore, hint: 'Bans players from respawning after death.' })}
              ${field({ type: 'toggle', label: 'PvP', name: 'pvp', value: draft.pvp, hint: 'Allow players to damage each other.' })}
              ${field({ type: 'toggle', label: 'Generate structures', name: 'generateStructures', value: draft.generateStructures, hint: 'Villages, temples, strongholds and other generated features.' })}
              ${field({ type: 'toggle', label: 'Enable whitelist', name: 'whitelistEnabled', value: draft.whitelistEnabled, hint: 'Only whitelisted players can join once the server starts.' })}
            </div>

            <label class="eula-check">
              <input class="checkbox" type="checkbox" name="eulaAccepted" ${draft.eulaAccepted ? 'checked' : ''} />
              <span>
                <strong>I accept the Minecraft EULA <em>*</em></strong>
                <small>Mojang requires server owners to accept their end-user license before a server can start.</small>
              </span>
            </label>
          </fieldset>

          <fieldset class="form-step" data-step="3" hidden>
            <div class="form-section-heading">
              <span class="form-step-icon">${icon('check-circle', 18)}</span>
              <div>
                <h2>Review &amp; create</h2>
                <p>Check the setup. The host engine will install the loader and generate the world.</p>
              </div>
            </div>
            <div class="review-grid" id="review-grid"></div>
            <div class="install-note">
              ${icon('info', 17)}
              <p>The first launch can take a few minutes while the server software and Java runtime are prepared. Progress will appear in the control panel.</p>
            </div>
          </fieldset>

          <footer class="form-footer">
            <button class="btn btn-ghost" type="button" data-step-back>${icon('arrow-left', 15)} Back</button>
            <span class="form-footer-spacer"></span>
            <span class="step-progress" id="step-progress">Step 1 of 4</span>
            <button class="btn btn-primary" type="button" data-step-next>Continue ${icon('arrow-right', 15)}</button>
            <button class="btn btn-primary" type="submit" data-create hidden>${icon('sparkles', 16)} Create server</button>
          </footer>
        </form>

        <aside class="create-sidebar">
          <div class="summary-card card">
            <div class="summary-head">
              ${icon('clipboard-list', 18)}
              <h2>Server summary</h2>
            </div>
            <div id="summary-content"></div>
          </div>
          <div class="host-note card" id="host-note">
            ${icon('cpu', 18)}
            <div>
              <strong>Local resources</strong>
              <p id="host-note-text">Memory guidance comes from the host engine.</p>
            </div>
          </div>
        </aside>
      </div>
    </section>
  `;

  const form = container.querySelector('#create-form');
  const errorRoot = container.querySelector('#create-error');
  const versionInput = form.elements.version;
  const versionCatalog = container.querySelector('#version-catalog');
  const versionHint = container.querySelector('#version-hint');
  const loaderReadout = container.querySelector('#loader-readout');
  const memoryInput = form.elements.memoryMb;
  const memoryOutput = container.querySelector('#memory-output');
  const memoryHint = container.querySelector('#memory-hint');
  const summaryRoot = container.querySelector('#summary-content');
  const reviewRoot = container.querySelector('#review-grid');
  const stepProgress = container.querySelector('#step-progress');
  const backButton = form.querySelector('[data-step-back]');
  const nextButton = form.querySelector('[data-step-next]');
  const createButton = form.querySelector('[data-create]');
  const steps = [...form.querySelectorAll('.form-step')];
  const stepperButtons = [...container.querySelectorAll('[data-step-target]')];
  const hostNoteText = container.querySelector('#host-note-text');

  const hydrate = () => {
    form.elements.name.value = draft.name;
    form.elements.version.value = draft.version;
    form.elements.port.value = draft.port;
    form.elements.maxPlayers.value = draft.maxPlayers;
    form.elements.memoryMb.value = draft.memoryMb;
    form.elements.levelName.value = draft.levelName;
    form.elements.seed.value = draft.seed;
    form.elements.jvmArgs.value = draft.jvmArgs;
    form.elements.directory.value = draft.directory;
    form.elements.difficulty.value = draft.difficulty;
    form.elements.gamemode.value = draft.gamemode;
    form.elements.onlineMode.checked = draft.onlineMode;
    form.elements.autoStart.checked = draft.autoStart;
    form.elements.hardcore.checked = draft.hardcore;
    form.elements.pvp.checked = draft.pvp;
    form.elements.generateStructures.checked = draft.generateStructures;
    form.elements.whitelistEnabled.checked = draft.whitelistEnabled;
    form.elements.eulaAccepted.checked = draft.eulaAccepted;
    memoryOutput.textContent = formatMemoryMb(draft.memoryMb);
    loaderReadout.textContent = loaderName(draft.loader);
    markLoader();
    updateSummary();
  };

  const syncDraft = () => {
    draft = { ...draft, ...readForm(form) };
    draft.memoryMb = Number(draft.memoryMb);
    draft.port = Number(draft.port);
    draft.maxPlayers = Number(draft.maxPlayers);
    saveDraft(draft);
    memoryOutput.textContent = formatMemoryMb(draft.memoryMb);
    loaderReadout.textContent = loaderName(draft.loader);
    updateSummary();
  };

  const markLoader = () => {
    container.querySelectorAll('[data-loader]').forEach((node) => {
      const active = node.dataset.loader === draft.loader;
      node.classList.toggle('is-active', active);
      node.setAttribute('aria-checked', String(active));
      node.tabIndex = active ? 0 : -1;
    });
  };

  const setError = (message) => {
    if (!message) {
      errorRoot.hidden = true;
      errorRoot.innerHTML = '';
      return;
    }
    errorRoot.hidden = false;
    errorRoot.innerHTML = inlineError(message);
    errorRoot.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const validateStep = (index) => {
    if (index === 0) {
      if (!String(form.elements.name.value).trim()) return 'Give the server a name.';
      if (!String(form.elements.version.value).trim()) return 'Choose or type a Minecraft version.';
      if (!LOADERS.some((loader) => loader.id === draft.loader)) return 'Choose server software.';
    }
    if (index === 1) {
      const memory = Number(form.elements.memoryMb.value);
      const port = Number(form.elements.port.value);
      if (!Number.isFinite(memory) || memory < 512) return 'Allocate at least 512 MB of memory.';
      if (!Number.isInteger(port) || port < 1 || port > 65535) return 'Enter a port between 1 and 65535.';
      const maxPlayers = Number(form.elements.maxPlayers.value);
      if (!Number.isInteger(maxPlayers) || maxPlayers < 1) return 'Max players must be at least 1.';
    }
    if (index === 2) {
      if (!String(form.elements.levelName.value).trim()) return 'The first world needs a level name.';
      if (!form.elements.eulaAccepted.checked) return 'You need to accept the Minecraft EULA to create a server.';
    }
    return null;
  };

  const goToStep = (index, { validate = true } = {}) => {
    if (index > step && validate) {
      for (let current = step; current < index; current += 1) {
        const message = validateStep(current);
        if (message) {
          showStep(current, { scroll: true });
          setError(message);
          return false;
        }
      }
    }
    setError(null);
    showStep(index);
    return true;
  };

  const showStep = (index, { scroll = false } = {}) => {
    step = Math.max(0, Math.min(3, index));
    steps.forEach((node) => {
      node.hidden = Number(node.dataset.step) !== step;
    });
    stepperButtons.forEach((node) => {
      const value = Number(node.dataset.stepTarget);
      node.classList.toggle('is-active', value === step);
      node.classList.toggle('is-complete', value < step);
      node.setAttribute('aria-current', value === step ? 'step' : 'false');
    });
    backButton.disabled = step === 0;
    nextButton.hidden = step === 3;
    createButton.hidden = step !== 3;
    stepProgress.textContent = `Step ${step + 1} of 4`;
    if (step === 3) updateReview();
    if (scroll) form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    form.querySelector(`[data-step="${step}"] input:not([type="hidden"]), [data-step="${step}"] select`)?.focus({ preventScroll: true });
  };

  const updateSummary = () => {
    const memory = Number(draft.memoryMb) || 0;
    summaryRoot.innerHTML = `
      <div class="summary-identity">
        <span class="summary-avatar">${esc((draft.name || 'N').trim().slice(0, 2).toUpperCase() || 'N')}</span>
        <div>
          <strong>${esc(draft.name || 'Untitled server')}</strong>
          <span>${esc(loaderName(draft.loader))}${draft.version ? ` · ${esc(draft.version)}` : ''}</span>
        </div>
      </div>
      <dl class="summary-list">
        <div><dt>${icon('memory', 14)} Memory</dt><dd>${formatMemoryMb(memory)}</dd></div>
        <div><dt>${icon('network', 14)} Address</dt><dd>localhost:${esc(draft.port || '—')}</dd></div>
        <div><dt>${icon('users', 14)} Slots</dt><dd>${formatNumber(draft.maxPlayers)}</dd></div>
        <div><dt>${icon('globe', 14)} World</dt><dd>${esc(draft.levelName || '—')}</dd></div>
        <div><dt>${icon('gamepad', 14)} Mode</dt><dd>${humanizeKey(draft.gamemode)} · ${humanizeKey(draft.difficulty)}</dd></div>
        <div><dt>${icon('shield', 14)} Online mode</dt><dd>${draft.onlineMode ? 'Enabled' : 'Disabled'}</dd></div>
      </dl>
      <div class="summary-foot">
        ${icon('hard-drive', 14)}
        <span>Stored locally on this machine</span>
      </div>
    `;
  };

  const updateReview = () => {
    const rows = [
      { label: 'Name', value: draft.name || '—', step: 0, icon: 'server' },
      { label: 'Software', value: `${loaderName(draft.loader)} ${draft.version || ''}`.trim(), step: 0, icon: 'box' },
      { label: 'Memory', value: formatMemoryMb(draft.memoryMb), step: 1, icon: 'memory' },
      { label: 'Address', value: `localhost:${draft.port}`, step: 1, icon: 'network' },
      { label: 'Slots', value: formatNumber(draft.maxPlayers), step: 1, icon: 'users' },
      { label: 'World', value: `${draft.levelName} · ${humanizeKey(draft.gamemode)} · ${humanizeKey(draft.difficulty)}`, step: 2, icon: 'globe' },
      { label: 'Online mode', value: draft.onlineMode ? 'Enabled' : 'Disabled', step: 1, icon: 'shield' },
      { label: 'Whitelist', value: draft.whitelistEnabled ? 'Enabled' : 'Disabled', step: 2, icon: 'lock' },
    ];
    reviewRoot.innerHTML = rows
      .map(
        (row) => `
        <button class="review-item" type="button" data-step-target="${row.step}">
          <span class="review-icon">${icon(row.icon, 16)}</span>
          <span class="review-copy"><small>${esc(row.label)}</small><strong>${esc(row.value)}</strong></span>
          ${icon('pencil', 13, 'review-edit')}
        </button>`,
      )
      .join('');
  };

  const refreshVersions = async () => {
    if (destroyed) return;
    versionsLoading = true;
    versionHint.textContent = 'Loading versions from the host engine…';
    try {
      const found = await api.listServerVersions(draft.loader);
      versions = Array.isArray(found) ? found : [];
    } catch {
      versions = [];
    }
    versionsLoading = false;
    versionCatalog.innerHTML = versions.map((version) => `<option value="${esc(version)}"></option>`).join('');
    if (!versions.length) {
      versionHint.textContent = 'No version catalog was returned. Type the version supported by your host engine.';
    } else {
      versionHint.textContent = `${formatNumber(versions.length)} ${loaderName(draft.loader)} version${versions.length === 1 ? '' : 's'} available.`;
      if (!form.elements.version.value) {
        form.elements.version.value = versions[0];
        draft.version = versions[0];
        saveDraft(draft);
        updateSummary();
      }
    }
  };

  const fetchHostInfo = async () => {
    try {
      hostInfo = await api.getAppInfo();
      if (!hostInfo) {
        hostNoteText.textContent = 'The host engine did not expose memory information. Allocate conservatively.';
        return;
      }
      if (hostInfo.totalMemoryMb) {
        const total = hostInfo.totalMemoryMb;
        hostNoteText.innerHTML = `This machine has <strong>${formatMemoryMb(total)}</strong> of memory${hostInfo.platform ? ` running ${esc(hostInfo.platform)}` : ''}. Leave headroom for the operating system and other servers.`;
      } else {
        hostNoteText.textContent = 'The host engine is connected, but did not report total memory.';
      }
    } catch {
      hostNoteText.textContent = 'Memory guidance comes from the host engine once it is connected.';
    }
  };

  form.addEventListener('input', (event) => {
    if (event.target === memoryInput) {
      draft.memoryMb = Number(memoryInput.value);
      memoryOutput.textContent = formatMemoryMb(draft.memoryMb);
    }
    syncDraft();
    if (step === 3) updateReview();
    if (event.target.name === 'memoryMb' && hostInfo?.totalMemoryMb) {
      const selected = Number(memoryInput.value);
      memoryHint.classList.toggle('is-warning', selected > hostInfo.totalMemoryMb * 0.8);
      memoryHint.textContent =
        selected > hostInfo.totalMemoryMb * 0.8
          ? `That is more than 80% of this machine's ${formatMemoryMb(hostInfo.totalMemoryMb)}. Leave some headroom.`
          : `A good baseline for Paper with a few players is 2–4 GB. Host memory: ${formatMemoryMb(hostInfo.totalMemoryMb)}.`;
    }
  });

  form.addEventListener('change', () => {
    syncDraft();
    if (step === 3) updateReview();
  });

  container.addEventListener('click', (event) => {
    const loader = event.target.closest('[data-loader]');
    if (loader) {
      draft.loader = loader.dataset.loader;
      draft.version = '';
      form.elements.version.value = '';
      saveDraft(draft);
      markLoader();
      loaderReadout.textContent = loaderName(draft.loader);
      updateSummary();
      void refreshVersions();
      return;
    }
    const preset = event.target.closest('[data-memory]');
    if (preset) {
      const mb = Number(preset.dataset.memory);
      memoryInput.value = mb;
      draft.memoryMb = mb;
      memoryOutput.textContent = formatMemoryMb(mb);
      saveDraft(draft);
      updateSummary();
      memoryInput.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    const stepTarget = event.target.closest('[data-step-target]');
    if (stepTarget) {
      goToStep(Number(stepTarget.dataset.stepTarget), { validate: false });
      return;
    }
    if (event.target.closest('[data-step-back]')) {
      goToStep(step - 1, { validate: false });
      return;
    }
    if (event.target.closest('[data-step-next]')) {
      goToStep(step + 1);
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    for (let index = 0; index < 3; index += 1) {
      const message = validateStep(index);
      if (message) {
        showStep(index, { scroll: true });
        setError(message);
        return;
      }
    }
    syncDraft();
    setError(null);
    setBusy(createButton, true, 'Creating server…');
    try {
      const request = {
        name: draft.name.trim(),
        loader: draft.loader,
        version: String(draft.version).trim(),
        memoryMb: Number(draft.memoryMb),
        port: Number(draft.port),
        maxPlayers: Number(draft.maxPlayers),
        onlineMode: Boolean(draft.onlineMode),
        autoStart: Boolean(draft.autoStart),
        levelName: draft.levelName.trim(),
        seed: String(draft.seed).trim() || null,
        difficulty: draft.difficulty,
        gamemode: draft.gamemode,
        hardcore: Boolean(draft.hardcore),
        pvp: Boolean(draft.pvp),
        generateStructures: Boolean(draft.generateStructures),
        whitelistEnabled: Boolean(draft.whitelistEnabled),
        eulaAccepted: Boolean(draft.eulaAccepted),
        jvmArgs: String(draft.jvmArgs).trim() || null,
        directory: String(draft.directory).trim() || null,
      };
      const created = await api.createServer(request);
      clearDraft();
      upsertServer(created);
      toastSuccess(`${created.name || request.name} is being installed.`, 'Server created');
      if (created?.id) navigate(`/servers/${encodeURIComponent(created.id)}/overview`);
      else {
        await loadServers({ silent: true }).catch(() => {});
        navigate('/servers');
      }
    } catch (error) {
      toastError(error);
      setError(error?.message || 'The server could not be created.');
      setBusy(createButton, false);
      try {
        createButton.innerHTML = `${icon('sparkles', 16)} Create server`;
      } catch {
        /* ignore */
      }
    }
  });

  hydrate();
  await Promise.all([refreshVersions(), fetchHostInfo()]);
  if (!destroyed && !draft.version && versions[0]) {
    form.elements.version.value = versions[0];
    draft.version = versions[0];
    saveDraft(draft);
    updateSummary();
  }
  showStep(0);
  form.elements.name.focus();

  return () => {
    destroyed = true;
    syncDraft();
  };
}

function stepperMarkup(active = 0) {
  const labels = ['Software', 'Resources', 'World', 'Review'];
  return labels
    .map(
      (label, index) => `
      <button class="step-item${index === active ? ' is-active' : ''}" type="button" data-step-target="${index}" aria-current="${index === active ? 'step' : 'false'}">
        <span class="step-number">${index < active ? '✓' : index + 1}</span>
        <span>${label}</span>
      </button>`,
    )
    .join('');
}

function loaderMarkup(loader) {
  return `
    <button class="loader-option${loader.id === DEFAULT_DRAFT.loader ? ' is-active' : ''}" type="button" role="radio" aria-checked="${loader.id === DEFAULT_DRAFT.loader}" data-loader="${loader.id}" tabindex="${loader.id === DEFAULT_DRAFT.loader ? 0 : -1}">
      <span class="loader-icon">${icon(loader.icon, 20)}</span>
      <span class="loader-copy">
        <strong>${esc(loader.name)}</strong>
        <small>${esc(loader.description)}</small>
      </span>
      ${loader.badge ? `<span class="loader-badge">${esc(loader.badge)}</span>` : ''}
      <span class="loader-check">${icon('check', 14)}</span>
    </button>
  `;
}

function loaderName(id) {
  return LOADERS.find((loader) => loader.id === id)?.name || 'Server';
}
