/* Tiny hash router with cleanup + async view support. */

import { errorState } from './ui.js';
import { escapeHtml } from './utils.js';

const routes = [];
let current = null;
let started = false;
let transition = 0;
let onChange = null;

function compile(pattern) {
  const segments = String(pattern).split('/').filter(Boolean);
  const keys = [];
  let source = '^';
  for (const segment of segments) {
    if (segment.startsWith(':')) {
      const optional = segment.endsWith('?');
      const key = segment.slice(1, optional ? -1 : undefined);
      keys.push(key);
      source += optional ? '(?:/([^/]+))?' : '/([^/]+)';
    } else {
      source += `/${segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`;
    }
  }
  source += '/?$';
  return { regex: new RegExp(source), keys };
}

export function registerRoute(pattern, handler, meta = {}) {
  const compiled = compile(pattern);
  routes.push({ pattern, handler, meta, ...compiled });
}

export function currentPath() {
  const raw = typeof location !== 'undefined' ? location.hash.replace(/^#/, '') : '';
  const path = raw || '/servers';
  return path.startsWith('/') ? path : `/${path}`;
}

export function navigate(path, { replace = false } = {}) {
  const next = path.startsWith('#') ? path : `#${path.startsWith('/') ? path : `/${path}`}`;
  if (location.hash === next) {
    void render(false);
    return;
  }
  if (replace) history.replaceState(null, '', next);
  else location.hash = next;
}

export function getCurrentRoute() {
  return current;
}

export function setRouteChangeHandler(handler) {
  onChange = handler;
}

export async function render(force = true) {
  const path = currentPath();
  const token = ++transition;
  const match = matchRoute(path);
  if (!match) {
    const view = document.getElementById('view');
    if (view) {
      view.innerHTML = errorState({
        title: 'Page not found',
        message: `There is no view registered for "${path}".`,
        retry: false,
        action: '<a class="btn btn-primary btn-sm" href="#/servers">Back to servers</a>',
      });
    }
    return;
  }
  if (!force && current?.path === path) return;

  if (current?.cleanup) {
    try {
      await current.cleanup();
    } catch (error) {
      console.warn('[nyx] view cleanup failed', error);
    }
  }

  const view = document.getElementById('view');
  if (!view) return;
  closeTransientUi();
  view.innerHTML = `<div class="route-loading"><span class="spinner spinner-lg"></span></div>`;
  view.scrollTop = 0;
  document.documentElement.scrollTop = 0;

  const next = {
    path,
    params: match.params,
    meta: match.meta,
    cleanup: null,
    title: typeof match.meta.title === 'function' ? match.meta.title(match.params) : match.meta.title,
  };
  current = next;
  updateActiveNav(match.meta, match.params);
  updateTitle(next.title);
  onChange?.(next);

  try {
    const cleanup = await match.handler(view, match.params, { path, meta: match.meta });
    if (token !== transition) {
      if (typeof cleanup === 'function') cleanup();
      return;
    }
    current.cleanup = typeof cleanup === 'function' ? cleanup : null;
    if (!view.querySelector('.view-page')) view.classList.add('is-plain');
    else view.classList.remove('is-plain');
  } catch (error) {
    console.error('[nyx] view render failed', error);
    if (token !== transition) return;
    view.innerHTML = errorState({
      title: 'This view crashed',
      message: error?.message || String(error),
      retry: false,
      action: '<button class="btn btn-secondary btn-sm" type="button" data-action="reload-view">Reload view</button>',
    });
  }
}

function matchRoute(path) {
  for (const route of routes) {
    const match = route.regex.exec(path);
    if (!match) continue;
    const params = {};
    route.keys.forEach((key, index) => {
      params[key] = match[index + 1] ? decodeURIComponent(match[index + 1]) : undefined;
    });
    return { handler: route.handler, meta: route.meta, params, route };
  }
  return null;
}

function updateActiveNav(meta, params) {
  const navKey = typeof meta.navKey === 'function' ? meta.navKey(params) : meta.navKey;
  document.querySelectorAll('[data-nav]').forEach((node) => {
    const isActive = node.dataset.nav === navKey;
    node.classList.toggle('is-active', isActive);
    if (isActive) node.setAttribute('aria-current', 'page');
    else node.removeAttribute('aria-current');
  });
}

function updateTitle(title) {
  if (title) document.title = `${title} · NyxFriends`;
  else document.title = 'NyxFriends';
}

function closeTransientUi() {
  // Menus are positioned against a view that is about to be replaced.
  document.querySelectorAll('.context-menu').forEach((node) => node.remove());
}

export function startRouter() {
  if (started) return;
  started = true;
  window.addEventListener('hashchange', () => {
    void render(true);
  });
  if (!location.hash) history.replaceState(null, '', '#/servers');
  void render(true);
}

export function reloadRoute() {
  if (current?.cleanup) {
    try {
      current.cleanup();
    } catch {
      /* ignore */
    }
  }
  current = null;
  void render(true);
}

export function breadcrumbHtml(parts) {
  return parts
    .map((part, index) => {
      const isLast = index === parts.length - 1;
      const label = `<span class="breadcrumb-item${isLast ? ' is-current' : ''}">${escapeHtml(part.label)}</span>`;
      const separator = index > 0 ? '<span class="breadcrumb-sep">/</span>' : '';
      if (part.href && !isLast) return `${separator}<a class="breadcrumb-item" href="${escapeHtml(part.href)}">${escapeHtml(part.label)}</a>`;
      return `${separator}${label}`;
    })
    .join('');
}
