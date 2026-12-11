/**
 * Haven API client — talks to the worker
 */

import type { Thread, Message, Companion, CompanionFile, Identity, ModelInfo } from './types';
import { persistSet, persistRemove } from './storage';
import { readCanonicalUserName } from './user-name';

// Resolved per-call so SetupWizard/Settings changes to localStorage take effect
// without a page reload. On native APKs this is the only way the user can
// point the app at their own Worker.
export function apiBase(): string {
  return localStorage.getItem('haven-api-url') || import.meta.env.VITE_API_URL || '';
}

// The currently-active companion. All per-companion API calls scope by this
// via the `X-Companion-Id` header. Defaults to 1 (the seed companion) so
// single-companion installs keep working exactly like pre-v1.7.
export function activeCompanionId(): number {
  const raw = localStorage.getItem('haven-active-companion-id');
  const n = raw ? Number(raw) : 1;
  return Number.isFinite(n) && n > 0 ? n : 1;
}

export function setActiveCompanionId(id: number): void {
  if (Number.isFinite(id) && id > 0) {
    persistSet('haven-active-companion-id', String(id));
  }
}

// Auth token — stored in localStorage after first-time setup or banner click
export function getAuthToken(): string | null {
  return localStorage.getItem('haven-auth-token');
}
export function saveAuthToken(token: string): void {
  persistSet('haven-auth-token', token);
  localStorage.setItem('haven-auth-saved-at', String(Date.now()));
}
export function clearAuthToken(): void {
  persistRemove('haven-auth-token');
}

// Builds the default headers sent on every API call. The X-Companion-Id
// tells the worker which companion's scoped data to return (or which to
// attribute new rows to).
function scopedHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Companion-Id': String(activeCompanionId()),
    ...(extra || {}),
  };
  const token = getAuthToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

export function authedFetch(url: string, init?: RequestInit): Promise<Response> {
  const h = scopedHeaders(init?.headers as Record<string, string> | undefined);
  return fetch(url, { ...init, headers: h });
}

async function parseJson<T>(res: Response, path: string): Promise<T> {
  const text = await res.text();
  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    const head = text.trimStart().slice(0, 20).toLowerCase();
    if (head.startsWith('<!doctype') || head.startsWith('<html')) {
      throw new Error(
        `Worker didn't return JSON for ${path}. Check your Haven Worker URL in Settings — ` +
        `requests are hitting the app shell instead of the API.`
      );
    }
    throw new Error(`Invalid JSON response from ${path}`);
  }
  if (!res.ok) {
    if (res.status === 401 && path !== '/api/auth/status' && path !== '/api/auth/generate') {
      const lastSave = Number(localStorage.getItem('haven-auth-saved-at') || '0');
      if (Date.now() - lastSave > 5000) {
        clearAuthToken();
        window.dispatchEvent(new Event('haven-auth-expired'));
      }
    }
    throw new Error(parsed?.error || `Request failed (${res.status}) for ${path}`);
  }
  return parsed as T;
}

async function safeFetch(path: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(`${apiBase()}${path}`, init);
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error(`Network error — check your connection or Worker URL. (${path})`);
    }
    throw err;
  }
}

async function get<T>(path: string): Promise<T> {
  const res = await safeFetch(path, { headers: scopedHeaders() });
  return parseJson<T>(res, path);
}

async function post<T>(path: string, body?: unknown): Promise<T> {
  const res = await safeFetch(path, {
    method: 'POST',
    headers: scopedHeaders({ 'Content-Type': 'application/json' }),
    body: body ? JSON.stringify(body) : undefined,
  });
  return parseJson<T>(res, path);
}

async function put<T>(path: string, body: unknown): Promise<T> {
  const res = await safeFetch(path, {
    method: 'PUT',
    headers: scopedHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  });
  return parseJson<T>(res, path);
}

async function del(path: string): Promise<void> {
  await safeFetch(path, { method: 'DELETE', headers: scopedHeaders() });
}

// Threads
export const getThreads = () => get<Thread[]>('/api/threads');
export const createThread = (title?: string) => post<{ id: string }>('/api/threads', { title });
export const deleteThread = (id: string) => del(`/api/threads/${id}`);
export const renameThread = (id: string, title: string) => put<{ success: boolean }>(`/api/threads/${id}`, { title });
// "Private" thread — the worker skips the whole proactive-memory pass for it,
// so a roleplay can't leak into long-term memory.
export const setThreadEphemeral = (id: string, ephemeral: boolean) =>
  put<{ success: boolean }>(`/api/threads/${id}`, { ephemeral });
// Fork the conversation into a fresh, independent thread at any message:
// both branches keep the history before that point, and nothing either side
// does afterwards — reactions, edits, deletes, sends — touches the other.
export const branchThread = (threadId: string, messageId: string) =>
  post<{
    id: string;
    title: string;
    // The worker stores the private flag as 0/1; match it rather than
    // coercing through a boolean.
    ephemeral: 0 | 1;
    copied_messages: number;
    branched_from_message_id: string;
  }>(`/api/threads/${threadId}/branch`, { messageId });
// What the model ACTUALLY receives for a thread, vs how much has ever been said
// in it. Asked of the server because only the worker knows how it windows the
// history — computing it client-side is what made the old counter wrong.
export type ThreadContext = {
  window_tokens: number;
  window_messages: number;
  archive_tokens: number;
  archive_messages: number;
  archive_truncated?: boolean;
  compacted: boolean;
  compacted_messages: number;
  summary_chars: number;
  context_length?: number;
  context_length_source?: 'provider_catalog' | 'server_fallback';
  prompt_budget_tokens?: number;
  reserved_tokens?: number;
  fixed_tokens?: number;
  candidate_message_limit?: number;
  estimated?: true;
  estimate_basis?: string;
};

// Fork the conversation into a fresh, independent thread at any message:
// both branches keep the history before that point, and nothing either side
// does afterwards — reactions, edits, deletes, sends — touches the other.
export const branchThread = (threadId: string, messageId: string) =>
  post<{
    id: string;
    title: string;
    ephemeral: 0 | 1;
    copied_messages: number;
    branched_from_message_id: string;
  }>(`/api/threads/${threadId}/branch`, { messageId });

export const getThreadContext = (id: string, provider: string, model: string, webSearch = false) => {
  const query = new URLSearchParams({ provider, model });
  if (webSearch) query.set('web_search', 'true');
  return get<ThreadContext>(`/api/threads/${id}/context?${query}`);
};

// Fold older turns into a digest the companion carries as memory. Keeps the
// most recent `keepRecent` messages verbatim. Deletes nothing.
export const compactThread = (id: string, keepRecent = 20) =>
  post<{ success: boolean; compacted_messages: number; kept_verbatim: number; summary: string }>(
    `/api/threads/${id}/compact`, { keepRecent },
  );

export const deleteMessage = (id: string) => del(`/api/messages/${id}`);
export async function reactMessage(messageId: string, emoji: string): Promise<{ reactions: string[] }> {
  const path = `/api/messages/${messageId}/react`;
  const res = await fetch(`${apiBase()}${path}`, {
    method: 'PATCH',
    headers: scopedHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ emoji }),
  });
  return parseJson<{ reactions: string[] }>(res, path);
}

// Messages
export const getMessages = (threadId: string) => get<Message[]>(`/api/messages/${threadId}`);

// Companion (singular — operates on the active companion via X-Companion-Id)
export const getCompanion = () => get<Companion>('/api/companion');
export const updateCompanion = (data: Partial<Companion>) => put('/api/companion', data);

// Companions (plural — v1.7 multi-companion CRUD)
export const listCompanions = () => get<Companion[]>('/api/companions');
export const listArchivedCompanions = () => get<Companion[]>('/api/companions/archived');
export const createCompanion = (data: { name: string; avatar_url?: string | null }) =>
  post<{ success: boolean; id: number }>('/api/companions', data);
export const updateCompanionById = (id: number, data: Partial<Companion>) =>
  put(`/api/companions/${id}`, data);
export const archiveCompanion = (id: number) =>
  post<{ success: boolean }>(`/api/companions/${id}/archive`);
export const restoreCompanion = (id: number) =>
  post<{ success: boolean }>(`/api/companions/${id}/restore`);

// Companion files
export const listCompanionFiles = (id: number) =>
  get<CompanionFile[]>(`/api/companions/${id}/files`);
export const deleteCompanionFile = (companionId: number, fileId: number) =>
  del(`/api/companions/${companionId}/files/${fileId}`);
export async function uploadCompanionFile(
  companionId: number,
  file: File,
  extractedText?: string,
): Promise<{ success: boolean; id: number; r2_key: string }> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(`File too large (${Math.round(file.size / 1024 / 1024)}MB). Max 20MB.`);
  }
  const form = new FormData();
  form.append('file', file);
  if (extractedText) form.append('extracted_text', extractedText);
  const res = await fetch(`${apiBase()}/api/companions/${companionId}/files`, {
    method: 'POST',
    headers: scopedHeaders(), // no Content-Type — browser sets multipart boundary
    body: form,
  });
  if (!res.ok) {
    const msg = await res.text().catch(() => '');
    throw new Error(`Upload failed (${res.status}): ${msg.slice(0, 120)}`);
  }
  return res.json();
}

// Auth
export async function getAuthStatus(): Promise<{ secured: boolean }> {
  const res = await safeFetch('/api/auth/status');
  return parseJson(res, '/api/auth/status');
}
export async function generateAuthToken(): Promise<{ token: string }> {
  const res = await safeFetch('/api/auth/generate', {
    method: 'POST',
    headers: scopedHeaders({ 'Content-Type': 'application/json' }),
  });
  return parseJson(res, '/api/auth/generate');
}
export async function revokeAuthToken(): Promise<void> {
  await safeFetch('/api/auth/revoke', {
    method: 'POST',
    headers: scopedHeaders({ 'Content-Type': 'application/json' }),
  });
}

export async function downloadAuth(path: string, filename: string): Promise<void> {
  const res = await safeFetch(path, { headers: scopedHeaders() });
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// Companion export / import
export async function exportCompanion(companionId: number, name: string): Promise<void> {
  return downloadAuth(`/api/companions/${companionId}/export`, `companion-${name}.json`);
}
export const importCompanion = (bundle: unknown) =>
  post<{ success: boolean; id: number }>('/api/companions/import', bundle);

// Identity
export const getIdentity = () => get<Identity[]>('/api/identity');
export const addIdentity = (data: Partial<Identity>) => post('/api/identity', data);
export const deleteIdentity = (id: number) => del(`/api/identity/${id}`);

// Memories
export type Memory = { id: number; content: string; memory_type: string; emotional_weight: number; source?: string; created_at?: string };
export const getMemories = () => get<Array<Memory>>('/api/memories');
export const addMemory = (data: { content: string; memory_type?: string; emotional_weight?: number }) => post('/api/memories', data);
export const updateMemory = (data: { id: number; content?: string; memory_type?: string; emotional_weight?: number }) => put('/api/memories', data);
export const deleteMemory = (id: number) => del(`/api/memories?id=${id}`);
export const bulkDeleteMemories = (ids: number[]) => del(`/api/memories?ids=${ids.join(',')}`);

// Consolidated long-term memory — the "dreaming" output. This exact text is
// injected into every system prompt, so it needs to be readable and editable;
// it used to be reachable only by hand-editing D1.
export type MemoryState = {
  consolidated_body: string | null;
  last_consolidated_at: string | null;
  msgs_since_extract?: number;
};
export const getMemoryState = () => get<MemoryState>('/api/memory-state');
export const updateMemoryState = (consolidated_body: string) =>
  put<{ success: boolean }>('/api/memory-state', { consolidated_body });
export const clearMemoryState = () => del('/api/memory-state');

// Models
export const getModels = () => get<ModelInfo[]>('/api/models');

export interface CodexRunContext {
  systemPrompt: string;
  companionId: number;
  companionName?: string | null;
  mcpServers?: Array<{ name: string; url: string; api_key: string | null }>;
}

export interface PersistCodexMessageResult {
  id: string;
  threadId: string;
}

export const getCodexRunContext = (threadId: string | null) =>
  get<CodexRunContext>(`/api/codex/run-context${threadId ? `?threadId=${encodeURIComponent(threadId)}` : ''}`);

export const persistCodexMessage = (
  threadId: string | null,
  role: 'user' | 'companion',
  content: string,
  model = 'codex',
) => post<PersistCodexMessageResult>('/api/codex/messages', { threadId, role, content, model });

export interface CodexPairStatus {
  configured: boolean;
  channelEnabled: boolean;
  providerEnabled: boolean;
}

export const getCodexPairStatus = () => get<CodexPairStatus>('/api/codex/pair/status');
export const generateCodexPairToken = () => post<{ token: string }>('/api/codex/pair/generate');
export const revokeCodexPairToken = () => post<{ success: boolean }>('/api/codex/pair/revoke');

// Settings
export const getSettings = () => get<Record<string, string>>('/api/settings');
export const updateSettings = (data: Record<string, string>) => put('/api/settings', data);

// User Preferences (synced across devices)
const PREF_KEYS = [
  'user-name', 'user-avatar', 'user-status',
  'font-size', 'font-family', 'text-color', 'wallpaper',
  'tts-mode', 'thinking', 'fav-models', 'setup-done',
] as const;

export async function pullPreferences(): Promise<void> {
  try {
    // Migrate the retired home-only greeting key before reconciliation so a
    // legacy name is uploaded through the existing synced preference path.
    readCanonicalUserName();
    const prefs = await get<Record<string, string>>('/api/preferences');
    const serverHasData = Object.keys(prefs).length > 0;
    if (serverHasData) {
      const localOnly: Record<string, string> = {};
      for (const key of PREF_KEYS) {
        const lsKey = `haven-${key}`;
        if (prefs[key]) {
          localStorage.setItem(lsKey, prefs[key]);
        } else {
          const local = localStorage.getItem(lsKey);
          if (local) localOnly[key] = local;
        }
      }
      if (Object.keys(localOnly).length > 0) {
        try { await put('/api/preferences', localOnly); } catch {}
      }
    } else {
      await pushAllPreferences();
    }
  } catch {}
}

export async function pushPreference(key: string, value: string): Promise<void> {
  localStorage.setItem(`haven-${key}`, value);
  try { await put('/api/preferences', { [key]: value }); } catch {}
}

export async function removePreference(key: string): Promise<void> {
  localStorage.removeItem(`haven-${key}`);
  try { await put('/api/preferences', { [key]: '' }); } catch {}
}

export async function pushAllPreferences(): Promise<void> {
  const prefs: Record<string, string> = {};
  for (const key of PREF_KEYS) {
    const val = localStorage.getItem(`haven-${key}`);
    if (val) prefs[key] = val;
  }
  if (Object.keys(prefs).length > 0) {
    try { await put('/api/preferences', prefs); } catch {}
  }
}

// Status
export const getCompanionStatus = () => get<{ custom_status: string | null; presence: string }>('/api/status');
export const setCompanionStatus = (data: { custom_status?: string; presence?: string }) => put('/api/status', data);

// User Status
export const getUserStatus = () => get<{ custom_status: string | null; presence: string }>('/api/user-status');
export const setUserStatus = (data: { custom_status?: string; presence?: string }) => put<{ success: boolean }>('/api/user-status', data);

// Storage
export const getStorageUsage = () => get<{ chat: { count: number; bytes: number }; project: { count: number; bytes: number } }>('/api/storage');
export const clearChatFiles = () => del('/api/storage/chat-files');

// File upload
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB cap — R2 / Workers pay-as-you-go

export async function uploadFile(file: File): Promise<{ key: string; url: string }> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(`File too large (${Math.round(file.size / 1024 / 1024)}MB). Max 20MB.`);
  }
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`${apiBase()}/api/upload`, {
    method: 'POST',
    headers: scopedHeaders(), // no Content-Type — browser sets multipart boundary
    body: form,
  });
  if (!res.ok) {
    const msg = await res.text().catch(() => '');
    throw new Error(`Upload failed (${res.status}): ${msg.slice(0, 120)}`);
  }
  return res.json();
}

// Export
export async function exportThread(threadId: string): Promise<void> {
  return downloadAuth(`/api/export/thread/${threadId}`, `thread-${threadId}.json`);
}

export async function exportAll(): Promise<void> {
  return downloadAuth('/api/export/all', 'haven-export.json');
}

// Chat (SSE stream)
export async function* sendChat(
  message: string,
  threadId: string | null,
  model: string,
  provider: string,
  image?: string,
  thinking?: boolean,
  webSearch?: boolean,
  signal?: AbortSignal,
  // Only honoured by the worker when it lazily creates the thread, so a new
  // "private" chat is born flagged. Ignored for an existing thread.
  ephemeral?: boolean,
): AsyncGenerator<{ type: string; content?: string; threadId?: string; model?: string; message?: string; results?: unknown[]; emoji?: string; notice?: string; user_message_id?: string; companion_message_id?: string }> {
  let res: Response;
  try {
    res = await fetch(`${apiBase()}/api/chat`, {
      method: 'POST',
      headers: scopedHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ message, threadId, model, provider, ...(image ? { image } : {}), ...(thinking ? { thinking: true } : {}), ...(webSearch ? { web_search: true } : {}), ...(ephemeral ? { ephemeral: true } : {}) }),
      signal,
    });
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error('Network error — check your connection or Worker URL.');
    }
    throw err;
  }

  if (!res.ok || !res.body) throw new Error(`Chat failed: ${res.status}`);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const MAX_BUFFER = 512 * 1024;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    if (buffer.length > MAX_BUFFER) {
      buffer = buffer.slice(-MAX_BUFFER);
    }
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const data = line.slice(6).trim();
      if (data === '[DONE]') return;
      try {
        yield JSON.parse(data);
      } catch {}
    }
  }
}
