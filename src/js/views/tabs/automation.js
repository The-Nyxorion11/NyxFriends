/* Automation tab: scheduled commands and maintenance actions. */

import { api, EVENTS, listenEvent, describeError } from '../../core/api.js';
import { icon } from '../../core/icons.js';
import {
  confirmDialog,
  emptyState,
  inlineError,
  openModal,
  openMenu,
  field,
  readForm,
  setBusy,
  toast,
  toastError,
  toastSuccess,
} from '../../core/ui.js';
import {
  escapeHtml as esc,
  formatDateTime,
  formatNumber,
  formatRelativeTime,
  humanizeKey,
} from '../../core/utils.js';

const ACTIONS = [
  { value: 'command', label: 'Run a console command' },
  { value: 'backup', label: 'Create a backup' },
  { value: 'restart', label: 'Restart the server' },
  { value: 'stop', label: 'Stop the server' },
  { value: 'start', label: 'Start the server' },
];

const SCHEDULES = [
  { value: 'interval', label: 'Every N minutes' },
  { value: 'cron', label: 'Cron expression' },
  { value: 'once', label: 'Once at a date and time' },
];

export async function renderAutomation(root, ctx) {
  let tasks = [];
  let loading = true;
  let error = null;
  let destroyed = false;
  let server = ctx.getServer();
  let unsubStatus = null;
  let unsubTask = null;
  let token = 0;

  root.innerHTML = `
    <div class="tab-page automation-page">
      <section class="panel-card">
        <header class="panel-head">
          <div>
            <h2>Automation</h2>
            <p>Schedule commands, backups and restarts without keeping the panel open.</p>
          </div>
          <div class="panel-actions">
            <button class="icon-btn" type="button" data-task-refresh title="Refresh tasks" aria-label="Refresh tasks">${icon('refresh-cw', 16)}</button>
            <button class="btn btn-primary btn-sm" type="button" data-task-create>${icon('plus', 15)} New task</button>
          </div>
        </header>
        <div id="task-note"></div>
        <div id="tasks-content">${tasksLoading()}</div>
      </section>
    </div>
  `;

  const content = root.querySelector('#tasks-content');
  const noteRoot = root.querySelector('#task-note');

  const renderNote = () => {
    noteRoot.innerHTML = `<div class="notice notice-muted">${icon('info', 15)}<p>Tasks are executed by the host engine, so they continue while this window is closed. Times use the host machine's local timezone.</p></div>`;
  };

  const render = () => {
    if (destroyed) return;
    renderNote();
    if (loading) {
      content.innerHTML = tasksLoading();
      return;
    }
    if (error) {
      content.innerHTML = inlineError(`Scheduled tasks could not be loaded: ${describeError(error)}`, {
        command: error?.command || 'list_tasks',
      });
      return;
    }
    if (!tasks.length) {
      content.innerHTML = emptyState({
        iconName: 'timer',
        title: 'No scheduled tasks',
        description: 'Automate restarts, recurring backups or a console command such as a daily save-all.',
        action: `<button class="btn btn-primary btn-sm" type="button" data-task-create>${icon('plus', 15)} Create a task</button>`,
      });
      return;
    }
    const enabled = tasks.filter((task) => task.enabled);
    content.innerHTML = `
      <div class="task-summary">
        <span>${formatNumber(tasks.length)} task${tasks.length === 1 ? '' : 's'}</span>
        <span class="task-summary-sep">·</span>
        <span>${formatNumber(enabled.length)} enabled</span>
        <span class="task-summary-spacer"></span>
        <span class="live-indicator"><span class="status-dot${enabled.length ? ' is-pulsing' : ''}"></span>${enabled.length ? 'Scheduler active' : 'Scheduler idle'}</span>
      </div>
      <div class="task-list">
        ${tasks.map((task) => taskCard(task)).join('')}
      </div>
    `;
  };

  const load = async () => {
    const currentToken = ++token;
    loading = true;
    error = null;
    render();
    try {
      const result = await api.listTasks(ctx.id);
      if (currentToken !== token || destroyed) return;
      tasks = result;
      loading = false;
      render();
    } catch (failure) {
      if (currentToken !== token || destroyed) return;
      loading = false;
      error = failure;
      render();
      toastError(failure);
    }
  };

  const createTask = () => {
    const modal = openModal({
      title: 'New scheduled task',
      subtitle: 'The host engine runs this task on the schedule you choose.',
      size: 'md',
      body: `
        <form id="task-form" class="task-form">
          <div class="settings-grid">
            ${field({ label: 'Task name', name: 'taskName', value: '', placeholder: 'Nightly backup', required: true })}
            ${field({
              label: 'Action',
              name: 'taskAction',
              type: 'select',
              value: 'command',
              options: ACTIONS,
            })}
          </div>
          <label class="field" data-command-field>
            <span class="field-label">Console command <em>*</em></span>
            <input class="input" type="text" name="taskCommand" placeholder="save-all" autocomplete="off" spellcheck="false" />
            <span class="field-hint">Sent exactly as typed, without a leading slash.</span>
          </label>

          <div class="subsection-heading"><h3>Schedule</h3><p>Pick how often the task should run.</p></div>
          <div class="schedule-types" role="radiogroup" aria-label="Schedule type">
            ${SCHEDULES.map(
              (entry) => `
              <button class="schedule-type${entry.value === 'interval' ? ' is-active' : ''}" type="button" role="radio" aria-checked="${entry.value === 'interval'}" data-schedule-type="${entry.value}">
                ${icon(entry.value === 'interval' ? 'refresh-cw' : entry.value === 'cron' ? 'code' : 'calendar', 16)}
                <span>${entry.label}</span>
              </button>`,
            ).join('')}
          </div>

          <div class="schedule-panel" data-schedule-panel="interval">
            <div class="settings-grid">
              ${field({ label: 'Repeat every', name: 'intervalValue', type: 'number', min: 1, value: 60, hint: 'Minutes between runs.' })}
              ${field({
                label: 'Unit',
                name: 'intervalUnit',
                type: 'select',
                value: 'minutes',
                options: [
                  { value: 'minutes', label: 'Minutes' },
                  { value: 'hours', label: 'Hours' },
                ],
              })}
            </div>
          </div>
          <div class="schedule-panel" data-schedule-panel="cron" hidden>
            <label class="field">
              <span class="field-label">Cron expression</span>
              <input class="input mono-input" type="text" name="cron" value="0 4 * * *" autocomplete="off" spellcheck="false" />
              <span class="field-hint">Five fields: minute hour day-of-month month day-of-week. <code>0 4 * * *</code> is daily at 04:00.</span>
            </label>
          </div>
          <div class="schedule-panel" data-schedule-panel="once" hidden>
            <label class="field">
              <span class="field-label">Run at</span>
              <input class="input" type="datetime-local" name="runAt" />
              <span class="field-hint">One-off tasks disable themselves after running.</span>
            </label>
          </div>

          <div class="toggle-field">
            <span class="toggle-copy"><span class="field-label">Enable immediately</span><span class="field-hint">Disabled tasks stay saved but do not run.</span></span>
            <input class="toggle-input" type="checkbox" name="taskEnabled" checked />
            <span class="toggle-ui" aria-hidden="true"></span>
          </div>
        </form>`,
      footer: `
        <button class="btn btn-ghost" type="button" data-task-cancel>Cancel</button>
        <button class="btn btn-primary" type="button" data-task-confirm>${icon('timer', 15)} Create task</button>`,
      onMount: ({ dialog, close }) => {
        const form = dialog.querySelector('#task-form');
        const submit = dialog.querySelector('[data-task-confirm]');
        const commandField = dialog.querySelector('[data-command-field]');
        const panels = [...dialog.querySelectorAll('[data-schedule-panel]')];
        const typeButtons = [...dialog.querySelectorAll('[data-schedule-type]')];
        let scheduleType = 'interval';

        const syncAction = () => {
          commandField.hidden = form.taskAction.value !== 'command';
        };
        const syncSchedule = () => {
          typeButtons.forEach((button) => {
            const active = button.dataset.scheduleType === scheduleType;
            button.classList.toggle('is-active', active);
            button.setAttribute('aria-checked', String(active));
          });
          panels.forEach((panel) => {
            panel.hidden = panel.dataset.schedulePanel !== scheduleType;
          });
        };
        typeButtons.forEach((button) => {
          button.addEventListener('click', () => {
            scheduleType = button.dataset.scheduleType;
            syncSchedule();
          });
        });
        form.taskAction.addEventListener('change', syncAction);
        dialog.querySelector('[data-task-cancel]').addEventListener('click', () => close());

        const run = async () => {
          const values = readForm(form);
          const name = String(values.taskName || '').trim();
          if (!name) {
            toast('Give the task a name.', { type: 'warning' });
            return;
          }
          if (values.taskAction === 'command' && !String(values.taskCommand || '').trim()) {
            toast('Enter the console command to run.', { type: 'warning' });
            return;
          }
          if (scheduleType === 'cron' && !String(values.cron || '').trim()) {
            toast('Enter a cron expression.', { type: 'warning' });
            return;
          }
          if (scheduleType === 'once' && !values.runAt) {
            toast('Choose when the task should run.', { type: 'warning' });
            return;
          }
          const schedule =
            scheduleType === 'cron'
              ? { type: 'cron', cron: String(values.cron).trim() }
              : scheduleType === 'once'
                ? { type: 'once', at: new Date(values.runAt).toISOString() }
                : {
                    type: 'interval',
                    minutes:
                      values.intervalUnit === 'hours'
                        ? Math.max(1, Number(values.intervalValue) || 1) * 60
                        : Math.max(1, Number(values.intervalValue) || 1),
                  };
          setBusy(submit, true, 'Creating…');
          try {
            const created = await api.createTask(ctx.id, {
              name,
              action: values.taskAction,
              command: String(values.taskCommand || '').trim() || null,
              schedule,
              enabled: Boolean(values.taskEnabled),
            });
            close();
            if (created?.id) tasks = [...tasks.filter((entry) => entry.id !== created.id), created];
            render();
            toastSuccess(`Task "${name}" created.`, 'Automation ready');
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
        syncAction();
        syncSchedule();
      },
    });
    void modal;
  };

  const runTask = async (task, button) => {
    setBusy(button, true);
    try {
      await api.runTask(ctx.id, task.id);
      toastSuccess(`Running "${task.name}" now.`, 'Task triggered');
      await load();
    } catch (failure) {
      toastError(failure);
    } finally {
      setBusy(button, false);
    }
  };

  const toggleTask = async (task, button) => {
    setBusy(button, true);
    try {
      await api.toggleTask(ctx.id, task.id, !task.enabled);
      task.enabled = !task.enabled;
      render();
      toast(`${task.name} ${task.enabled ? 'enabled' : 'disabled'}.`, { type: 'success', duration: 2800 });
    } catch (failure) {
      toastError(failure);
      setBusy(button, false);
      render();
    }
  };

  const deleteTask = async (task) => {
    const ok = await confirmDialog({
      title: `Delete "${task.name}"?`,
      message: 'The schedule will be removed. Any command it already sent stays applied.',
      confirmText: 'Delete task',
      danger: true,
      iconName: 'trash',
    });
    if (!ok) return;
    try {
      await api.deleteTask(ctx.id, task.id);
      tasks = tasks.filter((entry) => entry.id !== task.id);
      render();
      toastSuccess(`Task "${task.name}" deleted.`);
    } catch (failure) {
      toastError(failure);
    }
  };

  root.addEventListener('click', (event) => {
    if (event.target.closest('[data-task-refresh]')) {
      void load();
      return;
    }
    if (event.target.closest('[data-task-create]')) {
      createTask();
      return;
    }
    const toggleButton = event.target.closest('[data-task-toggle]');
    if (toggleButton) {
      const task = tasks.find((entry) => entry.id === toggleButton.dataset.taskToggle);
      if (task) void toggleTask(task, toggleButton);
      return;
    }
    const runButton = event.target.closest('[data-task-run]');
    if (runButton) {
      const task = tasks.find((entry) => entry.id === runButton.dataset.taskRun);
      if (task) void runTask(task, runButton);
      return;
    }
    const deleteButton = event.target.closest('[data-task-delete]');
    if (deleteButton) {
      const task = tasks.find((entry) => entry.id === deleteButton.dataset.taskDelete);
      if (task) void deleteTask(task);
      return;
    }
    const menuButton = event.target.closest('[data-task-menu]');
    if (menuButton) {
      const task = tasks.find((entry) => entry.id === menuButton.dataset.taskMenu);
      if (task) {
        openMenu(menuButton, [
          { label: 'Run now', icon: 'play', onSelect: () => runTask(task, menuButton) },
          { label: task.enabled ? 'Disable task' : 'Enable task', icon: task.enabled ? 'pause' : 'play', onSelect: () => toggleTask(task, menuButton) },
          { separator: true },
          { label: 'Delete task', icon: 'trash', danger: true, onSelect: () => deleteTask(task) },
        ]);
      }
    }
  });

  unsubStatus = ctx.onServerStatus((next) => {
    server = next;
    renderNote();
  });

  unsubTask = listenEvent(EVENTS.task, (payload) => {
    const entryId = payload?.serverId ?? payload?.server_id ?? payload?.id;
    if (entryId && String(entryId) !== String(ctx.id) && payload?.taskId) return;
    if (payload?.taskId || payload?.task_id) {
      const taskId = String(payload.taskId ?? payload.task_id);
      const task = tasks.find((entry) => entry.id === taskId);
      if (task) {
        if (payload.lastRunAt || payload.last_run_at) task.lastRunAt = payload.lastRunAt ?? payload.last_run_at;
        if (payload.nextRunAt || payload.next_run_at) task.nextRunAt = payload.nextRunAt ?? payload.next_run_at;
        if (payload.result || payload.status) task.lastResult = payload.result ?? payload.status;
        render();
      }
      if (payload.message) toast(payload.message, { type: 'info', title: 'Scheduled task' });
    } else {
      void load();
    }
  });

  await load();

  return () => {
    destroyed = true;
    unsubStatus?.();
    unsubTask?.();
  };
}

function taskCard(task) {
  const next = task.nextRunAt ? formatRelativeTime(task.nextRunAt) : null;
  const scheduleLabel = describeSchedule(task.schedule);
  return `
    <article class="task-card${task.enabled ? '' : ' is-disabled'}">
      <div class="task-icon tone-${task.enabled ? 'accent' : 'neutral'}">${icon(taskIcon(task.action), 18)}</div>
      <div class="task-main">
        <div class="task-title-row">
          <strong>${esc(task.name)}</strong>
          <span class="task-action-chip">${esc(humanizeKey(task.action))}</span>
          ${task.enabled ? '' : '<span class="task-action-chip is-muted">Disabled</span>'}
        </div>
        <div class="task-meta">
          <span>${icon('clock', 13)} ${esc(scheduleLabel)}</span>
          ${next ? `<span class="${task.enabled ? 'text-accent' : ''}">${icon('calendar', 13)} ${task.enabled ? `Next ${esc(next)}` : 'Paused'}</span>` : ''}
          ${task.lastRunAt ? `<span>${icon('history', 13)} Last ran ${esc(formatRelativeTime(task.lastRunAt))}</span>` : ''}
        </div>
        ${task.command ? `<code class="task-command">${esc(task.command)}</code>` : ''}
      </div>
      <div class="task-actions">
        <button class="icon-btn" type="button" data-task-run="${esc(task.id)}" title="Run now" aria-label="Run ${esc(task.name)} now">${icon('play', 15)}</button>
        <button class="toggle-input task-toggle" type="button" role="switch" aria-checked="${task.enabled}" aria-label="${task.enabled ? 'Disable' : 'Enable'} ${esc(task.name)}" data-task-toggle="${esc(task.id)}">
          <span class="toggle-ui" aria-hidden="true"></span>
        </button>
        <button class="icon-btn" type="button" data-task-menu="${esc(task.id)}" aria-label="More actions for ${esc(task.name)}">${icon('more-horizontal', 16)}</button>
      </div>
    </article>
  `;
}

function taskIcon(action) {
  return {
    command: 'terminal',
    backup: 'archive',
    restart: 'rotate-cw',
    stop: 'square',
    start: 'play',
  }[action] || 'timer';
}

function describeSchedule(schedule) {
  if (!schedule) return 'No schedule reported';
  if (typeof schedule === 'string') {
    if (/^\d+$/.test(schedule)) return `Every ${schedule} minutes`;
    return schedule;
  }
  if (typeof schedule !== 'object') return String(schedule);
  const type = String(schedule.type || schedule.kind || '').toLowerCase();
  if (type === 'cron' || schedule.cron) return `Cron · ${schedule.cron || '—'}`;
  if (type === 'once' || type === 'date' || schedule.at) return `Once · ${formatDateTime(schedule.at || schedule.runAt)}`;
  if (schedule.minutes) return `Every ${formatNumber(schedule.minutes)} minute${Number(schedule.minutes) === 1 ? '' : 's'}`;
  if (schedule.hours) return `Every ${formatNumber(schedule.hours)} hour${Number(schedule.hours) === 1 ? '' : 's'}`;
  if (schedule.seconds) return `Every ${formatNumber(schedule.seconds)} seconds`;
  if (schedule.interval) return `Every ${esc(String(schedule.interval))}`;
  return JSON.stringify(schedule);
}

function tasksLoading() {
  return `<div class="task-list">${Array.from({ length: 4 })
    .map(() => '<div class="task-card skeleton-card"><span class="skeleton skeleton-avatar"></span><div class="skeleton-lines"><span class="skeleton skeleton-line skeleton-line-lg"></span><span class="skeleton skeleton-line"></span></div></div>')
    .join('')}</div>`;
}
