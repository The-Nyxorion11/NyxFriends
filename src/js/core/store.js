/* Shared server store: one source of truth for list, counts and status updates. */

import { api, listenEvent, normalizeStatusEvent } from './api.js';
import { normalizeServer } from './api-normalize.js';

const state = {
  servers: [],
  loading: false,
  loaded: false,
  error: null,
  loadedAt: null,
};

const listeners = new Set();
let inflight = null;
let unlistenStatus = null;

function emit() {
  const snapshot = {
    ...state,
    servers: [...state.servers],
    byId: new Map(state.servers.map((server) => [server.id, server])),
  };
  for (const listener of listeners) {
    try {
      listener(snapshot);
    } catch (error) {
      console.warn('[nyx] store subscriber failed', error);
    }
  }
}

export function subscribe(listener) {
  listeners.add(listener);
  listener({ ...state, servers: [...state.servers], byId: new Map(state.servers.map((s) => [s.id, s])) });
  return () => listeners.delete(listener);
}

export function getState() {
  return { ...state, servers: [...state.servers] };
}

export function getServers() {
  return [...state.servers];
}

export function getServer(id) {
  return state.servers.find((server) => server.id === id) || null;
}

export function setServers(servers) {
  state.servers = (servers || []).map((server) => (server?.raw ? server : normalizeServer(server)));
  state.loaded = true;
  state.loadedAt = Date.now();
  state.error = null;
  state.loading = false;
  emit();
}

export function upsertServer(server) {
  if (!server) return;
  const normalized = server.raw ? server : normalizeServer(server);
  const index = state.servers.findIndex((entry) => entry.id === normalized.id);
  if (index >= 0) state.servers[index] = { ...state.servers[index], ...normalized };
  else state.servers.push(normalized);
  state.loaded = true;
  emit();
}

export function patchServer(id, patch) {
  const server = state.servers.find((entry) => entry.id === id);
  if (!server) return null;
  Object.assign(server, patch);
  emit();
  return server;
}

export function removeServer(id) {
  state.servers = state.servers.filter((server) => server.id !== id);
  emit();
}

export async function loadServers({ silent = false } = {}) {
  if (inflight) return inflight;
  state.loading = !silent || !state.loaded;
  if (!silent) state.error = null;
  emit();
  inflight = api
    .listServers()
    .then((servers) => {
      setServers(servers);
      return servers;
    })
    .catch((error) => {
      state.error = error;
      state.loading = false;
      emit();
      throw error;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export async function refreshServer(id) {
  try {
    const server = await api.getServer(id);
    upsertServer(server);
    return server;
  } catch (error) {
    const existing = getServer(id);
    if (!existing) throw error;
    return existing;
  }
}

/** Start listening for live status events (safe to call more than once). */
export function startStatusBridge() {
  if (unlistenStatus) return;
  unlistenStatus = listenEvent('server-status', (payload) => {
    const events = Array.isArray(payload) ? payload : [payload];
    let changed = false;
    for (const event of events) {
      const { id, status } = normalizeStatusEvent(event);
      if (!id) continue;
      const server = state.servers.find((entry) => entry.id === id);
      if (!server) continue;
      server.status = status;
      changed = true;
    }
    if (changed) emit();
  });
}

export function stopStatusBridge() {
  unlistenStatus?.();
  unlistenStatus = null;
}
