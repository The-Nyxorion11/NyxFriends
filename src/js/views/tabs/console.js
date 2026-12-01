/* Console tab: live log stream, filters, command input and history. */

import { api, EVENTS, listenEvent } from '../../core/api.js';
import { normalizeLogs } from '../../core/api-normalize.js';
import { icon } from '../../core/icons.js';
import {
  inlineError,
  statusPill,
  toast,
  toastError,
} from '../../core/ui.js';
import {
  ansiToHtml,
  copyText,
  escapeHtml as esc,
  formatNumber,
  stripMinecraftColors,
  uid,
} from '../../core/utils.js';

const MAX_LINES = 2000;

export async function renderConsole(root, ctx) {
  let lines = [];
  const seen = new Set();
  const hiddenIds = new Set();
  let levelFilter = 'all';
  let query = '';
  let autoscroll = true;
  let pollTimer = null;
  let destroyed = false;
  let server = ctx.getServer();
  let unsubLog = null;
  let unsubStatus = null;
  const history = [];
  let historyIndex = -1;

  root.innerHTML = `
    <div class="tab-page console-page">
      <section class="console-panel">
        <header class="console-toolbar">
          <div class="console-toolbar-left">
            <span class="console-title">${icon('terminal', 17)} Server console</span>
            <span id="console-status">${statusPill(server.status)}</span>
            <span class="console-count" id="console-count">0 lines</span>
          </div>
          <div class="console-toolbar-right">
            <div class="console-search">
              ${icon('search', 14)}
              <input class="input input-inline" type="search" placeholder="Filter output…" data-console-search autocomplete="off" />
            </div>
            <label class="select-wrap compact" aria-label="Log level">
              <select class="input compact-select" data-console-level>
                <option value="all">All levels</option>
                <option value="info">Info</option>
                <option value="warn">Warnings</option>
                <option value="error">Errors</option>
                <option value="debug">Debug</option>
              </select>
            </label>
            <button class="chip-button is-active" type="button" data-console-autoscroll aria-pressed="true" title="Follow new output">
              ${icon('arrow-down', 14)} Auto-scroll
            </button>
            <button class="icon-btn" type="button" data-console-copy title="Copy visible log" aria-label="Copy visible log">${icon('copy', 15)}</button>
            <button class="icon-btn" type="button" data-console-export title="Export log file" aria-label="Export log file">${icon('download', 15)}</button>
            <button class="icon-btn" type="button" data-console-clear title="Clear the view" aria-label="Clear view">${icon('eraser', 15)}</button>
          </div>
        </header>

        <div class="terminal" id="console-terminal" tabindex="0" role="log" aria-live="polite" aria-label="Server console output">
          <div class="console-loading"><span class="spinner"></span> Loading console output…</div>
        </div>

        <button class="jump-bottom" type="button" data-console-bottom hidden>${icon('arrow-down', 14)} Jump to latest</button>

        <form class="console-input-row" id="console-form">
          <span class="console-prompt">${icon('chevron-right', 15)}</span>
          <input class="console-input" type="text" id="console-input" placeholder="Type a server command…" autocomplete="off" spellcheck="false" ${server.status !== 'online' ? 'disabled' : ''} />
          <span class="console-hint">Enter to send · ↑ for history</span>
          <button class="btn btn-primary btn-sm" type="submit" ${server.status !== 'online' ? 'disabled' : ''}>
            ${icon('send', 15)} <span class="btn-label">Send</span>
          </button>
        </form>
      </section>
    </div>
  `;

  const terminal = root.querySelector('#console-terminal');
  const countLabel = root.querySelector('#console-count');
  const statusRoot = root.querySelector('#console-status');
  const searchInput = root.querySelector('[data-console-search]');
  const levelSelect = root.querySelector('[data-console-level]');
  const autoscrollButton = root.querySelector('[data-console-autoscroll]');
  const input = root.querySelector('#console-input');
  const form = root.querySelector('#console-form');
  const jumpButton = root.querySelector('[data-console-bottom]');
  const submitButton = form.querySelector('button[type="submit"]');

  const setAutoscroll = (value) => {
    autoscroll = value;
    autoscrollButton.classList.toggle('is-active', value);
    autoscrollButton.setAttribute('aria-pressed', String(value));
    if (value) scrollToBottom();
  };

  const scrollToBottom = () => {
    terminal.scrollTop = terminal.scrollHeight;
    jumpButton.hidden = true;
  };

  const shouldShow = (line) => {
    if (levelFilter !== 'all' && line.level !== levelFilter) {
      if (!(levelFilter === 'error' && line.level === 'error')) return false;
    }
    if (query && !stripMinecraftColors(line.message).toLowerCase().includes(query)) return false;
    return true;
  };

  const lineNode = (line) => {
    const node = document.createElement('div');
    node.className = `console-line level-${line.level || 'info'}`;
    const time = line.timestamp ? formatClock(line.timestamp) : '';
    node.innerHTML = `
      <span class="console-time">${esc(time)}</span>
      <span class="console-level">${esc((line.level || 'info').toUpperCase())}</span>
      <span class="console-text">${ansiToHtml(line.message)}</span>
    `;
    return node;
  };

  const renderAll = () => {
    const visible = lines.filter(shouldShow);
    const fragment = document.createDocumentFragment();
    for (const line of visible) fragment.append(lineNode(line));
    terminal.replaceChildren(fragment);
    if (!visible.length) {
      terminal.innerHTML = `<div class="console-empty">${icon('terminal', 26)}<p>${lines.length ? 'No output matches this filter.' : 'No console output yet. Start the server to see logs stream in.'}</p></div>`;
    }
    countLabel.textContent = `${formatNumber(lines.length)} line${lines.length === 1 ? '' : 's'}${visible.length !== lines.length ? ` · ${formatNumber(visible.length)} shown` : ''}`;
    if (autoscroll) scrollToBottom();
  };

  const addLines = (incoming, { replace = false } = {}) => {
    if (!incoming?.length) {
      if (replace) {
        lines = [];
        seen.clear();
        renderAll();
      }
      return;
    }
    let added = 0;
    if (replace) {
      lines = [];
      seen.clear();
    }
    for (const line of incoming) {
      const key = line.id || `${line.timestamp}-${line.message}`;
      if (seen.has(key) || hiddenIds.has(key)) continue;
      seen.add(key);
      lines.push(line);
      added += 1;
    }
    if (lines.length > MAX_LINES) {
      const removed = lines.splice(0, lines.length - MAX_LINES);
      for (const line of removed) seen.delete(line.id);
      renderAll();
      return;
    }
    if (replace || added > 8) {
      renderAll();
      return;
    }
    // Incremental append for streamed lines.
    if (added) {
      if (terminal.querySelector('.console-empty, .console-loading')) terminal.innerHTML = '';
      const fragment = document.createDocumentFragment();
      for (const line of incoming) {
        if (shouldShow(line)) fragment.append(lineNode(line));
      }
      terminal.append(fragment);
      countLabel.textContent = `${formatNumber(lines.length)} line${lines.length === 1 ? '' : 's'}`;
      if (autoscroll) scrollToBottom();
    }
  };

  const loadLogs = async ({ silent = false } = {}) => {
    try {
      const logs = await api.getServerLogs(ctx.id, 500);
      if (destroyed) return false;
      addLines(logs, { replace: true });
      return true;
    } catch (error) {
      if (destroyed) return false;
      if (!silent) {
        terminal.innerHTML = inlineError(`Console output is unavailable: ${error?.message || error}`, {
          command: error?.command || 'get_server_logs',
        });
        countLabel.textContent = 'Unavailable';
      }
      return false;
    }
  };

  const clearView = () => {
    for (const line of lines) hiddenIds.add(line.id || `${line.timestamp}-${line.message}`);
    lines = [];
    seen.clear();
    renderAll();
  };

  const sendCommand = async () => {
    const command = input.value.trim();
    if (!command) return;
    if (server.status !== 'online') {
      toast('Start the server before sending console commands.', { type: 'warning' });
      return;
    }
    history.push(command);
    historyIndex = history.length;
    input.value = '';
    addLines([
      {
        id: uid('local'),
        message: `> ${command}`,
        level: 'command',
        timestamp: Date.now(),
      },
    ]);
    try {
      await api.sendServerCommand(ctx.id, command);
    } catch (error) {
      addLines([
        {
          id: uid('local-error'),
          message: `Command failed: ${error?.message || error}`,
          level: 'error',
          timestamp: Date.now(),
        },
      ]);
      toastError(error);
    }
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void sendCommand();
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!history.length) return;
      historyIndex = Math.max(0, historyIndex - 1);
      input.value = history[historyIndex] || '';
      input.setSelectionRange(input.value.length, input.value.length);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!history.length) return;
      historyIndex = Math.min(history.length, historyIndex + 1);
      input.value = history[historyIndex] || '';
    }
  });

  root.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'l') {
      event.preventDefault();
      clearView();
    }
  });

  root.addEventListener('click', async (event) => {
    if (event.target.closest('[data-console-clear]')) {
      clearView();
      return;
    }
    if (event.target.closest('[data-console-autoscroll]')) {
      setAutoscroll(!autoscroll);
      return;
    }
    if (event.target.closest('[data-console-export]')) {
      try {
        await api.exportLogs(ctx.id);
        toast('Console log exported.', { type: 'success' });
      } catch (error) {
        toastError(error);
      }
      return;
    }
    if (event.target.closest('[data-console-copy]')) {
      const text = lines
        .filter(shouldShow)
        .map((line) => `${line.timestamp ? `[${formatClock(line.timestamp)}] ` : ''}[${(line.level || 'info').toUpperCase()}] ${stripMinecraftColors(line.message)}`)
        .join('\n');
      const ok = await copyText(text);
      toast(ok ? 'Visible console output copied.' : 'Could not access the clipboard.', {
        type: ok ? 'success' : 'error',
        duration: 2400,
      });
      return;
    }
    if (event.target.closest('[data-console-bottom]')) {
      setAutoscroll(true);
      return;
    }
  });

  searchInput.addEventListener('input', () => {
    query = searchInput.value.trim().toLowerCase();
    renderAll();
  });
  levelSelect.addEventListener('change', () => {
    levelFilter = levelSelect.value;
    renderAll();
  });

  terminal.addEventListener('scroll', () => {
    const distance = terminal.scrollHeight - terminal.scrollTop - terminal.clientHeight;
    const atBottom = distance < 40;
    jumpButton.hidden = atBottom || autoscroll;
    if (!atBottom && autoscroll) setAutoscroll(false);
  });

  const updateStatus = (nextServer) => {
    const wasOnline = server.status === 'online';
    server = nextServer;
    statusRoot.innerHTML = statusPill(server.status);
    const online = server.status === 'online';
    input.disabled = !online;
    submitButton.disabled = !online;
    input.placeholder = online ? 'Type a server command…' : 'Start the server to run commands';
    if (!wasOnline && online) {
      void loadLogs({ silent: true });
      setTimeout(() => input.focus(), 50);
    }
  };

  const firstLoad = await loadLogs();
  if (firstLoad) renderAll();

  pollTimer = setInterval(() => {
    if (document.hidden || destroyed) return;
    loadLogs({ silent: true });
  }, 5000);

  unsubLog = listenEvent(EVENTS.log, (payload) => {
    const entryId = payload?.id ?? payload?.serverId ?? payload?.server_id;
    if (entryId && String(entryId) !== String(ctx.id)) return;
    let incoming = [];
    if (typeof payload === 'string') incoming = normalizeLogs(payload);
    else if (Array.isArray(payload)) incoming = normalizeLogs(payload);
    else if (payload) {
      const list = payload.lines ?? payload.logs ?? payload.entries;
      if (Array.isArray(list)) incoming = normalizeLogs(list);
      else if (payload.line !== undefined || payload.message !== undefined || payload.text !== undefined) incoming = normalizeLogs([payload]);
      else incoming = normalizeLogs(payload);
    }
    addLines(incoming);
  });

  unsubStatus = ctx.onServerStatus(updateStatus);
  setAutoscroll(true);
  updateStatus(server);

  return () => {
    destroyed = true;
    clearInterval(pollTimer);
    unsubLog?.();
    unsubStatus?.();
  };
}

function formatClock(timestamp) {
  if (!timestamp) return '';
  const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}
