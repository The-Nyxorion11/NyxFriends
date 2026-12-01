/* Reusable UI primitives: toasts, modals, prompts, menus, state blocks. */

import { icon, hydrateIcons } from './icons.js';
import {
  escapeHtml as esc,
  formatPercent,
  initials,
  avatarGradient,
  statusMeta,
  uid,
} from './utils.js';
import { errorInfo } from './api.js';

const modalStack = [];
let menuState = null;

/* ------------------------------------------------------------------ */
/* Toasts                                                             */
/* ------------------------------------------------------------------ */

export function toast(message, options = {}) {
  const {
    type = 'info',
    title = null,
    duration = type === 'error' ? 8000 : 5000,
    action = null,
  } = options;
  const root = document.getElementById('toasts');
  if (!root) return () => {};
  const node = document.createElement('div');
  node.className = `toast toast-${type}`;
  const iconName = type === 'success' ? 'check-circle' : type === 'error' ? 'alert-circle' : type === 'warning' ? 'alert' : 'info';
  node.innerHTML = `
    <span class="toast-icon">${icon(iconName, 20)}</span>
    <div class="toast-content">
      ${title ? `<strong>${esc(title)}</strong>` : ''}
      <p>${esc(message)}</p>
      ${action ? `<button class="toast-action" type="button">${esc(action.label)}</button>` : ''}
    </div>
    <button class="toast-close" type="button" aria-label="Dismiss notification">${icon('x', 15)}</button>
  `;
  root.append(node);
  let timer = null;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    node.classList.add('is-leaving');
    setTimeout(() => node.remove(), 180);
  };
  const restart = () => {
    clearTimeout(timer);
    if (duration > 0) timer = setTimeout(close, duration);
  };
  node.querySelector('.toast-close')?.addEventListener('click', close);
  node.querySelector('.toast-action')?.addEventListener('click', () => {
    close();
    action?.onClick?.();
  });
  node.addEventListener('mouseenter', () => clearTimeout(timer));
  node.addEventListener('mouseleave', restart);
  requestAnimationFrame(() => node.classList.add('is-visible'));
  restart();
  return close;
}

export function toastError(error, fallback = 'The action could not be completed.') {
  const info = errorInfo(error);
  return toast(info.message || fallback, {
    type: 'error',
    title: info.unavailable ? 'Host engine offline' : info.missing ? 'Command not available' : 'Something went wrong',
    duration: 9000,
  });
}

export function toastSuccess(message, title = null) {
  return toast(message, { type: 'success', title, duration: 3800 });
}

/* ------------------------------------------------------------------ */
/* Modal                                                              */
/* ------------------------------------------------------------------ */

/**
 * Open a modal. `body` and `footer` are trusted HTML strings built by the app
 * (backend data must already be escaped by the caller).
 */
export function openModal({
  title,
  subtitle = null,
  body = '',
  footer = '',
  size = 'md',
  className = '',
  dismissible = true,
  onClose = null,
  onMount = null,
} = {}) {
  const root = document.getElementById('modal-root');
  if (!root) throw new Error('Modal root is missing');
  const titleId = uid('modal-title');
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal modal-${size} ${className}" role="dialog" aria-modal="true" aria-labelledby="${titleId}" tabindex="-1">
      <header class="modal-header">
        <div class="modal-heading">
          <h2 id="${titleId}">${esc(title || '')}</h2>
          ${subtitle ? `<p>${esc(subtitle)}</p>` : ''}
        </div>
        ${dismissible ? `<button class="icon-btn modal-close" type="button" aria-label="Close dialog">${icon('x', 18)}</button>` : ''}
      </header>
      <div class="modal-body">${body}</div>
      ${footer ? `<footer class="modal-footer">${footer}</footer>` : ''}
    </div>
  `;
  root.append(overlay);
  const dialog = overlay.querySelector('.modal');
  let closed = false;
  const close = (value) => {
    if (closed) return;
    closed = true;
    const index = modalStack.indexOf(entry);
    if (index >= 0) modalStack.splice(index, 1);
    if (!modalStack.length) document.body.classList.remove('has-overlay');
    overlay.classList.remove('is-open');
    document.removeEventListener('keydown', escapeHandler);
    setTimeout(() => {
      overlay.remove();
      onClose?.(value);
    }, 160);
  };
  const entry = { overlay, dialog, close, dismissible };
  modalStack.push(entry);
  document.body.classList.add('has-overlay');

  const escapeHandler = (event) => {
    if (event.key !== 'Escape') return;
    const top = modalStack[modalStack.length - 1];
    if (top === entry && dismissible) {
      event.preventDefault();
      close();
    }
  };
  document.addEventListener('keydown', escapeHandler);
  overlay.addEventListener('mousedown', (event) => {
    if (event.target === overlay && dismissible) close();
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    const focusable = [...dialog.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(
      (node) => node.offsetParent !== null,
    );
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === dialog) {
      event.preventDefault();
      last.focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  overlay.querySelector('.modal-close')?.addEventListener('click', () => close());
  hydrateIcons(overlay);
  requestAnimationFrame(() => {
    overlay.classList.add('is-open');
    const target = dialog.querySelector('[autofocus]') || dialog.querySelector('input:not([type="hidden"]), textarea, select, button');
    target?.focus();
  });
  onMount?.({ dialog, overlay, close });
  return { overlay, dialog, close };
}

export function closeTopModal() {
  const top = modalStack[modalStack.length - 1];
  if (top?.dismissible) top.close();
}

export function confirmDialog({
  title = 'Are you sure?',
  message = '',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  danger = false,
  iconName = null,
  requireText = null,
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const body = `
      <div class="confirm-layout">
        ${iconName ? `<span class="confirm-icon ${danger ? 'is-danger' : ''}">${icon(iconName, 24)}</span>` : ''}
        <div class="confirm-copy">${message}</div>
      </div>
      ${
        requireText
          ? `<label class="field confirm-require">
              <span class="field-label">Type <strong>${esc(requireText)}</strong> to confirm</span>
              <input class="input" type="text" data-confirm-input autocomplete="off" spellcheck="false" />
            </label>`
          : ''
      }
    `;
    const footer = `
      <button class="btn btn-ghost" type="button" data-confirm-cancel>${esc(cancelText)}</button>
      <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" data-confirm-ok ${requireText ? 'disabled' : ''} autofocus>${esc(confirmText)}</button>
    `;
    const modal = openModal({
      title,
      body,
      footer,
      size: 'sm',
      className: 'modal-confirm',
      onClose: () => finish(false),
      onMount: ({ dialog, close }) => {
        const input = dialog.querySelector('[data-confirm-input]');
        const ok = dialog.querySelector('[data-confirm-ok]');
        const sync = () => {
          if (!input) return;
          ok.disabled = input.value.trim() !== requireText;
        };
        input?.addEventListener('input', sync);
        input?.focus();
        dialog.querySelector('[data-confirm-cancel]')?.addEventListener('click', () => {
          finish(false);
          close();
        });
        ok?.addEventListener('click', () => {
          if (requireText && input.value.trim() !== requireText) return;
          finish(true);
          close();
        });
        dialog.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' && (!requireText || input?.value.trim() === requireText)) {
            event.preventDefault();
            ok?.click();
          }
        });
      },
    });
    void modal;
  });
}

export function promptDialog({
  title = 'Enter a value',
  message = '',
  label = 'Value',
  value = '',
  placeholder = '',
  confirmText = 'Save',
  type = 'text',
  validate = null,
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    const body = `
      ${message ? `<p class="dialog-message">${message}</p>` : ''}
      <form class="dialog-form" novalidate>
        <label class="field">
          <span class="field-label">${esc(label)}</span>
          <input class="input" type="${type}" data-prompt-input placeholder="${esc(placeholder)}" value="${esc(value)}" autocomplete="off" autofocus />
          <span class="field-error" data-prompt-error hidden></span>
        </label>
      </form>
    `;
    const footer = `
      <button class="btn btn-ghost" type="button" data-prompt-cancel>Cancel</button>
      <button class="btn btn-primary" type="submit" form="" data-prompt-ok>${esc(confirmText)}</button>
    `;
    openModal({
      title,
      body,
      footer,
      size: 'sm',
      onClose: () => finish(null),
      onMount: ({ dialog, close }) => {
        const form = dialog.querySelector('.dialog-form');
        const input = dialog.querySelector('[data-prompt-input]');
        const error = dialog.querySelector('[data-prompt-error]');
        const submit = () => {
          const result = input.value.trim();
          const messageText = validate ? validate(result) : result ? null : `${label} cannot be empty.`;
          if (messageText) {
            error.textContent = messageText;
            error.hidden = false;
            input.focus();
            return;
          }
          finish(result);
          close();
        };
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          submit();
        });
        dialog.querySelector('[data-prompt-ok]')?.addEventListener('click', submit);
        dialog.querySelector('[data-prompt-cancel]')?.addEventListener('click', () => {
          finish(null);
          close();
        });
        input.addEventListener('input', () => {
          error.hidden = true;
        });
        setTimeout(() => {
          input.focus();
          input.select();
        }, 20);
      },
    });
  });
}

/* ------------------------------------------------------------------ */
/* Menus                                                              */
/* ------------------------------------------------------------------ */

export function openMenu(anchor, items) {
  closeMenu();
  if (!anchor) return;
  const menu = document.createElement('div');
  menu.className = 'context-menu';
  menu.setAttribute('role', 'menu');
  menu.innerHTML = items
    .map((item, index) => {
      if (item.separator) return '<div class="context-separator" role="separator"></div>';
      const tag = item.href ? 'a' : 'button';
      const attrs = [
        `class="context-item ${item.danger ? 'is-danger' : ''}"`,
        `role="menuitem"`,
        `data-menu-index="${index}"`,
        tag === 'a' ? `href="${esc(item.href)}"` : 'type="button"',
        item.disabled ? 'disabled' : '',
      ]
        .filter(Boolean)
        .join(' ');
      return `<${tag} ${attrs}>
        ${item.icon ? icon(item.icon, 16) : ''}
        <span>${esc(item.label)}</span>
        ${item.hint ? `<kbd>${esc(item.hint)}</kbd>` : ''}
      </${tag}>`;
    })
    .join('');
  document.body.append(menu);
  const rect = anchor.getBoundingClientRect();
  const menuRect = menu.getBoundingClientRect();
  const padding = 8;
  let left = Math.min(rect.right - menuRect.width, window.innerWidth - menuRect.width - padding);
  left = Math.max(padding, left);
  let top = rect.bottom + 6;
  if (top + menuRect.height > window.innerHeight - padding) top = Math.max(padding, rect.top - menuRect.height - 6);
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
  requestAnimationFrame(() => menu.classList.add('is-open'));

  const close = () => {
    if (menuState?.menu === menu) menuState = null;
    menu.classList.remove('is-open');
    document.removeEventListener('mousedown', onOutside, true);
    document.removeEventListener('keydown', onKey, true);
    setTimeout(() => menu.remove(), 120);
  };
  const onOutside = (event) => {
    if (!menu.contains(event.target) && !anchor.contains(event.target)) close();
  };
  const onKey = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      anchor.focus?.();
    }
  };
  menu.querySelectorAll('[data-menu-index]').forEach((node) => {
    node.addEventListener('click', () => {
      const item = items[Number(node.dataset.menuIndex)];
      close();
      item?.onSelect?.();
    });
  });
  setTimeout(() => {
    document.addEventListener('mousedown', onOutside, true);
    document.addEventListener('keydown', onKey, true);
  }, 0);
  menuState = { menu, close };
  return close;
}

export function closeMenu() {
  menuState?.close();
  menuState = null;
}

/* ------------------------------------------------------------------ */
/* Page state blocks                                                  */
/* ------------------------------------------------------------------ */

export function loadingState(label = 'Loading…') {
  return `
    <div class="state-block state-loading">
      <span class="spinner spinner-lg" aria-hidden="true"></span>
      <p>${esc(label)}</p>
    </div>
  `;
}

export function skeletonCards(count = 6) {
  return `<div class="server-grid">${Array.from({ length: count })
    .map(
      () => `
      <div class="server-card skeleton-card" aria-hidden="true">
        <div class="skeleton skeleton-avatar"></div>
        <div class="skeleton-lines">
          <span class="skeleton skeleton-line skeleton-line-lg"></span>
          <span class="skeleton skeleton-line skeleton-line-sm"></span>
        </div>
        <span class="skeleton skeleton-pill"></span>
        <span class="skeleton skeleton-block"></span>
        <span class="skeleton skeleton-block skeleton-block-sm"></span>
      </div>`,
    )
    .join('')}</div>`;
}

export function emptyState({ iconName = 'sparkles', title, description = '', action = '' }) {
  return `
    <div class="state-block empty-state">
      <span class="state-icon">${icon(iconName, 30)}</span>
      <h3>${esc(title)}</h3>
      ${description ? `<p>${esc(description)}</p>` : ''}
      ${action ? `<div class="state-actions">${action}</div>` : ''}
    </div>
  `;
}

export function errorState({ title = 'Could not load this view', message = '', command = null, retry = true, action = null }) {
  return `
    <div class="state-block error-state">
      <span class="state-icon state-icon-danger">${icon('alert', 28)}</span>
      <h3>${esc(title)}</h3>
      <p>${esc(message)}</p>
      ${command ? `<code class="command-chip">${esc(command)}</code>` : ''}
      ${
        retry || action
          ? `<div class="state-actions">
              ${retry ? `<button class="btn btn-secondary btn-sm" type="button" data-action="retry">${icon('refresh-cw', 15)} Retry</button>` : ''}
              ${action || ''}
            </div>`
          : ''
      }
    </div>
  `;
}

export function inlineError(message, { command = null } = {}) {
  return `<div class="inline-error">${icon('alert-circle', 17)}<span>${esc(message)}</span>${command ? `<code>${esc(command)}</code>` : ''}</div>`;
}

/* ------------------------------------------------------------------ */
/* Small components                                                   */
/* ------------------------------------------------------------------ */

export function statusPill(status, options = {}) {
  const meta = statusMeta(status);
  const pulse = meta.pulse && !options.static;
  return `<span class="status-pill tone-${meta.tone}" title="${esc(meta.label)}">
    <span class="status-dot${pulse ? ' is-pulsing' : ''}"></span>
    <span>${esc(meta.label)}</span>
  </span>`;
}

export function avatar(name, { image = null, size = 'md', seed = name, status = null } = {}) {
  const classes = `avatar avatar-${size}`;
  const inner = image
    ? `<img src="${esc(image)}" alt="" loading="lazy" />`
    : `<span>${esc(initials(name))}</span>`;
  const style = image ? '' : ` style="background:${avatarGradient(seed || name)}"`;
  return `<span class="${classes}"${style}>${inner}${
    status ? `<span class="avatar-status tone-${statusMeta(status).tone}"></span>` : ''
  }</span>`;
}

export function meter(value, { tone = 'accent', label = null, valueLabel = null } = {}) {
  const percentValue = value === null || value === undefined ? null : Math.max(0, Math.min(100, Number(value)));
  return `
    <div class="meter" ${label ? `aria-label="${esc(label)}"` : ''}>
      <div class="meter-track"><span class="meter-fill tone-${tone}" style="width:${percentValue === null ? 0 : percentValue}%"></span></div>
      ${valueLabel ? `<span class="meter-label">${esc(valueLabel)}</span>` : ''}
    </div>
  `;
}

export function sparkline(values, { width = 280, height = 56, color = 'var(--accent-primary)', fill = true, minValue = null, maxValue = null } = {}) {
  const points = Array.isArray(values) ? values.filter((value) => Number.isFinite(value)) : [];
  if (points.length < 2) {
    return `<div class="sparkline-empty">Collecting live samples…</div>`;
  }
  const dataMax = Math.max(...points);
  const dataMin = Math.min(...points);
  const max = Number.isFinite(maxValue) ? Math.max(maxValue, dataMax) : Math.max(dataMax, 1);
  const min = Number.isFinite(minValue) ? Math.min(minValue, dataMin) : Math.min(dataMin, 0);
  const range = max - min || 1;
  const step = width / (points.length - 1);
  const coords = points.map((value, index) => [index * step, height - ((value - min) / range) * (height - 6) - 3]);
  const path = coords.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${path} L${width},${height} L0,${height} Z`;
  return `<svg class="sparkline" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">
    ${fill ? `<path d="${area}" fill="${color}" opacity=".12"></path>` : ''}
    <path d="${path}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path>
  </svg>`;
}

export function progressBar(value, { label = null } = {}) {
  const percentValue = value === null || value === undefined ? null : Math.max(0, Math.min(100, Number(value)));
  return `<div class="progress-wrap">
    <div class="progress-track"><span class="progress-fill" style="width:${percentValue ?? 0}%"></span></div>
    ${label || percentValue !== null ? `<span class="progress-label">${esc(label ?? formatPercent(percentValue, 0))}</span>` : ''}
  </div>`;
}

export function setBusy(button, busy, busyLabel = null) {
  if (!button) return;
  if (busy) {
    if (!button.dataset.originalHtml) button.dataset.originalHtml = button.innerHTML;
    button.disabled = true;
    button.classList.add('is-busy');
    button.innerHTML = `<span class="spinner" aria-hidden="true"></span>${busyLabel ? `<span>${esc(busyLabel)}</span>` : ''}`;
  } else {
    button.disabled = false;
    button.classList.remove('is-busy');
    if (button.dataset.originalHtml) {
      button.innerHTML = button.dataset.originalHtml;
      delete button.dataset.originalHtml;
    }
  }
}

export function readForm(form) {
  const result = {};
  if (!form) return result;
  for (const element of form.elements) {
    if (!element.name || element.disabled) continue;
    if (element.type === 'checkbox') {
      result[element.name] = element.checked;
    } else if (element.type === 'radio') {
      if (element.checked) result[element.name] = element.value;
    } else if (element.type === 'number' || element.type === 'range') {
      result[element.name] = element.value === '' ? '' : Number(element.value);
    } else if (element.tagName === 'SELECT' && element.multiple) {
      result[element.name] = [...element.selectedOptions].map((option) => option.value);
    } else {
      result[element.name] = element.value;
    }
  }
  return result;
}

export function field({
  label,
  name,
  type = 'text',
  value = '',
  placeholder = '',
  hint = '',
  required = false,
  disabled = false,
  min,
  max,
  step,
  options = null,
  rows = null,
  className = '',
  autocomplete = 'off',
}) {
  const id = uid('field');
  const baseAttrs = `id="${id}" name="${esc(name)}" ${required ? 'required' : ''} ${disabled ? 'disabled' : ''} autocomplete="${esc(autocomplete)}"`;
  let control = '';
  if (type === 'textarea') {
    control = `<textarea class="input textarea" ${baseAttrs} rows="${rows || 4}" placeholder="${esc(placeholder)}">${esc(value)}</textarea>`;
  } else if (type === 'select') {
    control = `<select class="input select" ${baseAttrs}>
      ${(options || [])
        .map((option) => {
          const optionValue = typeof option === 'string' ? option : option.value;
          const optionLabel = typeof option === 'string' ? option : option.label;
          return `<option value="${esc(optionValue)}" ${String(optionValue) === String(value) ? 'selected' : ''}>${esc(optionLabel)}</option>`;
        })
        .join('')}
    </select>`;
  } else if (type === 'toggle') {
    return `<label class="toggle-field ${className}">
      <span class="toggle-copy">
        <span class="field-label">${esc(label)}</span>
        ${hint ? `<span class="field-hint">${esc(hint)}</span>` : ''}
      </span>
      <input class="toggle-input" type="checkbox" name="${esc(name)}" ${value ? 'checked' : ''} ${disabled ? 'disabled' : ''} />
      <span class="toggle-ui" aria-hidden="true"></span>
    </label>`;
  } else {
    control = `<input class="input" type="${type}" ${baseAttrs} value="${esc(value)}" placeholder="${esc(placeholder)}" ${
      min !== undefined ? `min="${min}"` : ''
    } ${max !== undefined ? `max="${max}"` : ''} ${step !== undefined ? `step="${step}"` : ''} />`;
  }
  return `<label class="field ${className}" for="${id}">
    <span class="field-label">${esc(label)}${required ? ' <em>*</em>' : ''}</span>
    ${control}
    ${hint ? `<span class="field-hint">${esc(hint)}</span>` : ''}
  </label>`;
}

export { icon, hydrateIcons };
