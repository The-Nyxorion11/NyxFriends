/* Overview tab: live metrics, details, MOTD preview, players and recent log. */

import { api, EVENTS, listenEvent } from '../../core/api.js';
import { normalizeStats } from '../../core/api-normalize.js';
import { patchServer } from '../../core/store.js';
import {
  inlineError,
  sparkline,
  statusPill,
  toast,
  toastError,
} from '../../core/ui.js';
import {
  ansiToHtml,
  avatarGradient,
  copyText,
  escapeHtml as esc,
  formatDuration,
  formatMemoryMb,
  formatNumber,
  formatPercent,
  formatRelativeTime,
  formatUptime,
  humanizeKey,
  motdToHtml,
  percent,
} from '../../core/utils.js';
import { icon } from '../../core/icons.js';

export async function renderOverview(root, ctx) {
  let server = ctx.getServer();
  let stats = {
    cpuPercent: server.cpuPercent,
    memoryUsedMb: server.memoryUsedMb,
    memoryMaxMb: server.memoryMaxMb,
    playersOnline: server.playersOnline,
    tps: server.tps,
    uptimeSecs: server.uptimeSecs,
  };
  let players = { online: [], all: [] };
  let logs = [];
  let settings = null;
  const cpuHistory = [];
  const ramHistory = [];
  let pollTimer = null;
  let failures = 0;
  let destroyed = false;
  let lastStatus = server.status;
  let unsubStatus = null;
  let unsubStats = null;

  root.innerHTML = `
    <div class="tab-page overview-page">
      <div class="overview-grid">
        <div class="overview-main">
          <section class="panel-card live-card">
            <header class="panel-head">
              <div>
                <h2>Live performance</h2>
                <p>Metrics reported by the host engine for this server.</p>
              </div>
              <span class="live-chip"><span class="status-dot is-pulsing"></span>Live</span>
            </header>
            <div id="live-metrics" class="live-metrics">${liveMetricsMarkup(stats, server)}</div>
            <div class="chart-grid">
              <div class="chart-card">
                <div class="chart-head"><span>${icon('cpu', 15)} CPU load</span><strong id="chart-cpu-value">${formatPercent(stats.cpuPercent, 0)}</strong></div>
                <div id="chart-cpu">${sparkline(cpuHistory, { color: 'var(--accent-primary-hover)', minValue: 0, maxValue: 100 })}</div>
              </div>
              <div class="chart-card">
                <div class="chart-head"><span>${icon('memory', 15)} Memory</span><strong id="chart-ram-value">${formatMemoryMb(stats.memoryUsedMb)}</strong></div>
                <div id="chart-ram">${sparkline(ramHistory, { color: 'var(--status-warning)', minValue: 0, maxValue: stats.memoryMaxMb || null })}</div>
              </div>
            </div>
            <div id="live-error" class="overview-error" hidden></div>
          </section>

          <section class="panel-card details-card">
            <header class="panel-head">
              <div>
                <h2>Server details</h2>
                <p>Paths, runtime and connection information.</p>
              </div>
              <span class="panel-icon">${icon('clipboard-list', 18)}</span>
            </header>
            <div id="details-grid" class="details-grid">${detailsMarkup(server, settings)}</div>
          </section>

          <section class="panel-card log-preview-card">
            <header class="panel-head">
              <div>
                <h2>Recent console output</h2>
                <p>The latest lines returned by the server process.</p>
              </div>
              <a class="btn btn-ghost btn-sm" href="#/servers/${encodeURIComponent(ctx.id)}/console">Open console ${icon('arrow-right', 14)}</a>
            </header>
            <div id="recent-log" class="recent-log">${recentLogMarkup(null)}</div>
          </section>
        </div>

        <aside class="overview-side">
          <section class="panel-card motd-preview-card">
            <header class="panel-head compact">
              <h2>Multiplayer preview</h2>
              <span id="motd-status">${statusPill(server.status)}</span>
            </header>
            <div id="motd-preview" class="motd-preview">${motdMarkup(server, players, settings)}</div>
          </section>

          <section class="panel-card players-preview-card">
            <header class="panel-head compact">
              <div>
                <h2>Players</h2>
                <p id="players-summary">${playersSummary(players, server)}</p>
              </div>
              <a class="btn btn-ghost btn-sm" href="#/servers/${encodeURIComponent(ctx.id)}/players">Manage</a>
            </header>
            <div id="players-preview">${playersPreviewMarkup(players, server)}</div>
          </section>

          <section class="panel-card quick-card">
            <header class="panel-head compact"><h2>Quick actions</h2></header>
            <div class="quick-actions">
              <button class="quick-action" type="button" data-action="quick-broadcast" ${server.status !== 'online' ? 'disabled' : ''}>
                <span>${icon('send', 17)}</span><strong>Broadcast</strong><small>Message all players</small>
              </button>
              <button class="quick-action" type="button" data-action="quick-backup">
                <span>${icon('archive', 17)}</span><strong>Back up now</strong><small>Create a snapshot</small>
              </button>
              <button class="quick-action" type="button" data-action="quick-folder">
                <span>${icon('folder-open', 17)}</span><strong>Open folder</strong><small>Browse server files</small>
              </button>
              <button class="quick-action" type="button" data-action="quick-logs">
                <span>${icon('download', 17)}</span><strong>Export log</strong><small>Save console output</small>
              </button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  `;

  const metricsRoot = root.querySelector('#live-metrics');
  const cpuChartRoot = root.querySelector('#chart-cpu');
  const ramChartRoot = root.querySelector('#chart-ram');
  const cpuValue = root.querySelector('#chart-cpu-value');
  const ramValue = root.querySelector('#chart-ram-value');
  const liveError = root.querySelector('#live-error');
  const detailsGrid = root.querySelector('#details-grid');
  const recentLog = root.querySelector('#recent-log');
  const motdPreview = root.querySelector('#motd-preview');
  const motdStatus = root.querySelector('#motd-status');
  const playersPreview = root.querySelector('#players-preview');
  const playersSummaryRoot = root.querySelector('#players-summary');

  const mergeSettings = (nextSettings) => {
    settings = nextSettings || settings;
    detailsGrid.innerHTML = detailsMarkup(server, settings);
    motdPreview.innerHTML = motdMarkup(server, players, settings);
  };

  const pushHistory = (nextStats) => {
    if (typeof nextStats.cpuPercent === 'number') cpuHistory.push(nextStats.cpuPercent);
    if (typeof nextStats.memoryPercent === 'number') ramHistory.push(nextStats.memoryPercent);
    else {
      const pct = percent(nextStats.memoryUsedMb, nextStats.memoryMaxMb);
      if (pct !== null) ramHistory.push(pct);
    }
    if (cpuHistory.length > 48) cpuHistory.shift();
    if (ramHistory.length > 48) ramHistory.shift();
  };

  const applyStats = (nextStats) => {
    if (destroyed) return;
    stats = { ...stats, ...nextStats };
    pushHistory(nextStats);
    metricsRoot.innerHTML = liveMetricsMarkup(stats, server);
    cpuChartRoot.innerHTML = sparkline(cpuHistory, { color: 'var(--accent-primary-hover)', minValue: 0, maxValue: 100 });
    ramChartRoot.innerHTML = sparkline(ramHistory, { color: 'var(--status-warning)', minValue: 0, maxValue: stats.memoryMaxMb || null });
    cpuValue.textContent = formatPercent(stats.cpuPercent, 0);
    ramValue.textContent =
      stats.memoryUsedMb !== null && stats.memoryMaxMb
        ? `${formatMemoryMb(stats.memoryUsedMb)} / ${formatMemoryMb(stats.memoryMaxMb)}`
        : formatMemoryMb(stats.memoryUsedMb);
    playersSummaryRoot.textContent = playersSummary(players, server);
    motdPreview.innerHTML = motdMarkup(server, players, settings);
    if (stats.playersOnline !== null && stats.playersOnline !== players.online.length && server.status === 'online') {
      // The player API is authoritative; stats will catch up on the next refresh.
    }
    patchServer(ctx.id, {
      cpuPercent: stats.cpuPercent,
      memoryUsedMb: stats.memoryUsedMb,
      memoryMaxMb: stats.memoryMaxMb,
      playersOnline: stats.playersOnline,
      tps: stats.tps,
      uptimeSecs: stats.uptimeSecs,
    });
  };

  const loadStats = async () => {
    if (destroyed) return;
    try {
      const nextStats = await api.getServerStats(ctx.id);
      failures = 0;
      liveError.hidden = true;
      applyStats(nextStats);
    } catch (error) {
      failures += 1;
      if (failures === 1) {
        liveError.hidden = false;
        liveError.innerHTML = inlineError(`Live metrics are unavailable: ${error?.message || error}`, { command: error?.command || 'get_server_stats' });
      }
      if (failures >= 3) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    }
  };

  const loadPlayers = async () => {
    try {
      players = await api.listPlayers(ctx.id);
      if (destroyed) return;
      playersPreview.innerHTML = playersPreviewMarkup(players, server);
      playersSummaryRoot.textContent = playersSummary(players, server);
      motdPreview.innerHTML = motdMarkup(server, players, settings);
    } catch (error) {
      if (destroyed) return;
      playersPreview.innerHTML = inlineError(`Players could not be loaded: ${error?.message || error}`, {
        command: error?.command || 'list_players',
      });
    }
  };

  const loadLogs = async () => {
    try {
      logs = await api.getServerLogs(ctx.id, 12);
      if (destroyed) return;
      recentLog.innerHTML = recentLogMarkup(logs);
    } catch (error) {
      if (destroyed) return;
      recentLog.innerHTML = inlineError(`Console output is unavailable: ${error?.message || error}`, {
        command: error?.command || 'get_server_logs',
      });
    }
  };

  const loadSettings = async () => {
    try {
      const next = await api.getServerSettings(ctx.id);
      if (!destroyed) mergeSettings(next);
    } catch {
      /* Server summary data is enough; this is an enhancement. */
    }
  };

  root.addEventListener('click', async (event) => {
    const copy = event.target.closest('[data-copy]');
    if (copy) {
      const ok = await copyText(copy.dataset.copy);
      toast(ok ? 'Copied to the clipboard.' : 'Could not copy that value.', { type: ok ? 'success' : 'error', duration: 2200 });
      return;
    }
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (!action) return;
    if (action === 'retry-live') {
      failures = 0;
      liveError.hidden = true;
      await loadStats();
      if (!pollTimer && !destroyed) pollTimer = setInterval(loadStats, 5000);
      return;
    }
    if (action === 'quick-broadcast') {
      ctx.broadcast();
      return;
    }
    if (action === 'quick-backup') {
      try {
        const created = await api.createBackup(ctx.id, `Manual backup ${new Date().toLocaleString()}`, true);
        toast(`Backup created${created?.name ? `: ${created.name}` : ''}.`, { type: 'success' });
      } catch (error) {
        toastError(error);
      }
      return;
    }
    if (action === 'quick-folder') {
      api.openPath(ctx.id, '').catch(toastError);
      return;
    }
    if (action === 'quick-logs') {
      try {
        await api.exportLogs(ctx.id);
        toast('Console log exported.', { type: 'success' });
      } catch (error) {
        toastError(error);
      }
      return;
    }
    if (action === 'retry-players') {
      void loadPlayers();
    }
  });

  // First paint.
  const [statsResult, playersResult, logsResult] = await Promise.allSettled([
    api.getServerStats(ctx.id),
    api.listPlayers(ctx.id),
    api.getServerLogs(ctx.id, 12),
  ]);
  if (destroyed) return undefined;
  if (statsResult.status === 'fulfilled') {
    pushHistory(statsResult.value);
    stats = { ...stats, ...statsResult.value };
    applyStats(statsResult.value);
  } else {
    liveError.hidden = false;
    liveError.innerHTML = inlineError(`Live metrics are unavailable: ${statsResult.reason?.message || statsResult.reason}`, {
      command: statsResult.reason?.command || 'get_server_stats',
    });
  }
  if (playersResult.status === 'fulfilled') {
    players = playersResult.value;
    playersPreview.innerHTML = playersPreviewMarkup(players, server);
  } else {
    playersPreview.innerHTML = inlineError(`Players could not be loaded: ${playersResult.reason?.message || playersResult.reason}`, {
      command: playersResult.reason?.command || 'list_players',
    });
  }
  if (logsResult.status === 'fulfilled') {
    logs = logsResult.value;
    recentLog.innerHTML = recentLogMarkup(logs);
  } else {
    recentLog.innerHTML = inlineError(`Console output is unavailable: ${logsResult.reason?.message || logsResult.reason}`, {
      command: logsResult.reason?.command || 'get_server_logs',
    });
  }
  playersSummaryRoot.textContent = playersSummary(players, server);
  detailsGrid.innerHTML = detailsMarkup(server, settings);
  motdPreview.innerHTML = motdMarkup(server, players, settings);
  void loadSettings();

  pollTimer = setInterval(loadStats, 5000);

  unsubStats = listenEvent(EVENTS.stats, (payload) => {
    const entryId = payload?.id ?? payload?.serverId ?? payload?.server_id;
    if (entryId && String(entryId) !== String(ctx.id)) return;
    if (payload) applyStats(normalizeStats(payload, ctx.id));
  });

  unsubStatus = ctx.onServerStatus((nextServer) => {
    const previous = server;
    server = nextServer;
    if (previous.status !== server.status) {
      lastStatus = server.status;
      motdStatus.innerHTML = statusPill(server.status);
      detailsGrid.innerHTML = detailsMarkup(server, settings);
      motdPreview.innerHTML = motdMarkup(server, players, settings);
      if (server.status === 'online') {
        void loadPlayers();
        void loadLogs();
      } else if (server.status === 'offline') {
        players = { online: [], whitelist: [], operators: [], banned: [], all: [] };
        playersPreview.innerHTML = playersPreviewMarkup(players, server);
        playersSummaryRoot.textContent = playersSummary(players, server);
        motdPreview.innerHTML = motdMarkup(server, players, settings);
      }
    }
  });

  return () => {
    destroyed = true;
    clearInterval(pollTimer);
    unsubStats?.();
    unsubStatus?.();
  };
}

function liveMetricsMarkup(stats, server) {
  const memPercent = stats.memoryPercent ?? percent(stats.memoryUsedMb, stats.memoryMaxMb);
  return `
    <div class="live-metric">
      <span class="live-metric-icon tone-accent">${icon('cpu', 18)}</span>
      <div><span>CPU</span><strong>${formatPercent(stats.cpuPercent, 0)}</strong></div>
    </div>
    <div class="live-metric">
      <span class="live-metric-icon tone-warning">${icon('memory', 18)}</span>
      <div><span>Memory</span><strong${stats.memoryMaxMb ? ` title="${esc(`${formatMemoryMb(stats.memoryUsedMb)} of ${formatMemoryMb(stats.memoryMaxMb)}`)}"` : ''}>${stats.memoryUsedMb !== null ? formatMemoryMb(stats.memoryUsedMb) : '—'}</strong></div>
      ${memPercent !== null ? `<div class="mini-meter"><span style="width:${Math.min(100, memPercent)}%"></span></div>` : ''}
    </div>
    <div class="live-metric">
      <span class="live-metric-icon tone-success">${icon('activity', 18)}</span>
      <div><span>TPS</span><strong class="${tpsTone(stats.tps)}">${stats.tps === null || stats.tps === undefined ? '—' : Number(stats.tps).toFixed(1)}</strong></div>
    </div>
    <div class="live-metric">
      <span class="live-metric-icon tone-cool">${icon('clock', 18)}</span>
      <div><span>Uptime</span><strong>${formatUptime(stats.uptimeSecs)}</strong></div>
    </div>
  `;
}

function tpsTone(tps) {
  if (typeof tps !== 'number') return '';
  if (tps < 15) return 'is-danger';
  if (tps < 18) return 'is-warning';
  return 'is-success';
}

function detailsMarkup(server, settings) {
  const address = server.address;
  const path = settings?.serverDir || server.path;
  const java = settings?.javaVersion || server.javaVersion;
  const world = server.world || settings?.levelName;
  const fields = [
    { label: 'Address', value: address || 'Not reported', copy: address, icon: 'link' },
    { label: 'Port', value: server.port ?? settings?.port ?? '—', icon: 'network' },
    { label: 'Java runtime', value: java || 'Not reported', icon: 'coffee' },
    { label: 'Active world', value: world || 'Not reported', icon: 'globe' },
    { label: 'Uptime', value: server.status === 'online' ? formatUptime(server.uptimeSecs) : formatDuration(server.uptimeSecs), icon: 'clock' },
    { label: 'Last backup', value: server.lastBackupAt ? formatRelativeTime(server.lastBackupAt) : 'No backup reported', icon: 'archive' },
    { label: 'Memory limit', value: settings?.memoryMb ? formatMemoryMb(settings.memoryMb) : server.memoryMaxMb ? formatMemoryMb(server.memoryMaxMb) : 'Not reported', icon: 'memory' },
    { label: 'Server folder', value: path || 'Not reported', copy: path, icon: 'folder', wide: true },
  ];
  return fields
    .map(
      (field) => `
      <div class="detail-item${field.wide ? ' is-wide' : ''}">
        <span class="detail-icon">${icon(field.icon, 15)}</span>
        <div>
          <span class="detail-label">${esc(field.label)}</span>
          <span class="detail-value" title="${esc(field.value)}">${esc(field.value)}</span>
        </div>
        ${field.copy ? `<button class="icon-btn tiny" type="button" data-copy="${esc(field.copy)}" aria-label="Copy ${esc(field.label)}">${icon('copy', 13)}</button>` : ''}
      </div>`,
    )
    .join('');
}

function motdMarkup(server, players, settings) {
  const motd = server.motd || settings?.motd || '';
  const address = server.address || `localhost:${server.port || '—'}`;
  const online = server.status === 'online';
  return `
    <div class="motd-frame">
      <div class="motd-top">
        ${server.icon ? `<img class="motd-icon" src="${esc(server.icon)}" alt="" />` : `<span class="motd-icon motd-icon-placeholder">${icon('box', 22)}</span>`}
        <div class="motd-info">
          <strong>${esc(server.name)}</strong>
          <span class="motd-line">${motd ? motdToHtml(motd) : `<em>${online ? 'No MOTD reported by the host engine.' : 'Offline'}</em>`}</span>
        </div>
      </div>
      <div class="motd-bottom">
        <span>${online ? `${formatNumber(server.playersOnline ?? players.online.length)} / ${formatNumber(server.playersMax ?? '—')}` : 'Offline'}</span>
        <button class="motd-address" type="button" data-copy="${esc(address)}">${esc(address)} ${icon('copy', 11)}</button>
      </div>
    </div>
    <dl class="motd-facts">
      <div><dt>Version</dt><dd>${esc(server.loader)}${server.version && server.version !== '—' ? ` ${esc(server.version)}` : ''}</dd></div>
      <div><dt>World</dt><dd>${esc(server.world || settings?.levelName || '—')}</dd></div>
      <div><dt>Online mode</dt><dd>${settings ? (settings.onlineMode ? 'Enabled' : 'Disabled') : 'Not reported'}</dd></div>
    </dl>
  `;
}

function playersSummary(players, server) {
  if (server.status !== 'online') return 'Server is offline';
  const online = players.online.length;
  const max = server.playersMax;
  return `${formatNumber(online)} online${max ? ` of ${formatNumber(max)} slots` : ''}`;
}

function playersPreviewMarkup(players, server) {
  if (server.status !== 'online') {
    return `<div class="mini-empty">${icon('users', 22)}<p>Player list appears when the server is online.</p></div>`;
  }
  if (!players.online.length) {
    return `<div class="mini-empty">${icon('users', 22)}<p>Nobody is online right now.</p></div>`;
  }
  return `
    <ul class="player-mini-list">
      ${players.online
        .slice(0, 6)
        .map(
          (player) => `
        <li>
          <span class="player-mini-avatar" style="background:${avatarGradient(player.name)}">${esc(player.name.slice(0, 2).toUpperCase())}</span>
          <div><strong>${esc(player.name)}</strong><small>${player.gamemode ? esc(humanizeKey(player.gamemode)) : 'Online'}${player.ping !== null ? ` · ${formatNumber(player.ping)} ms` : ''}</small></div>
          ${player.op ? `<span class="mini-tag" title="Operator">${icon('crown', 12)}</span>` : ''}
        </li>`,
        )
        .join('')}
    </ul>
    ${players.online.length > 6 ? `<p class="mini-more">+${players.online.length - 6} more players</p>` : ''}
  `;
}

function recentLogMarkup(logs) {
  if (!logs) {
    return `<div class="log-skeleton">${Array.from({ length: 5 }).map(() => '<span class="skeleton skeleton-line"></span>').join('')}</div>`;
  }
  if (!logs.length) {
    return `<div class="mini-empty">${icon('terminal', 22)}<p>No console lines have been captured yet.</p></div>`;
  }
  return `<div class="mini-terminal">${logs
    .slice(-8)
    .map(
      (line) => `
      <div class="mini-log-line level-${esc(line.level)}">
        <span class="mini-log-time">${esc(shortTime(line.timestamp))}</span>
        <span class="mini-log-text">${ansiToHtml(line.message)}</span>
      </div>`,
    )
    .join('')}</div>`;
}

function shortTime(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
