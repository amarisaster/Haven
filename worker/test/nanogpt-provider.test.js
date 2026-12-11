import { env, exports as workerExports } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveProviderConfig } from '../src/index';

const TOKEN = 'nanogpt-test-client-token';

function request(path, init = {}) {
  return workerExports.default.fetch(`https://haven.test${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
}

async function setSetting(key, value) {
  await env.DB.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
    .bind(key, value).run();
}

beforeEach(async () => {
  const schema = [
    'CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)',
    `CREATE TABLE IF NOT EXISTS companion (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, avatar_url TEXT,
      archived_at TEXT, created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS threads (
      id TEXT PRIMARY KEY, companion_id INTEGER NOT NULL DEFAULT 1,
      title TEXT, ephemeral INTEGER NOT NULL DEFAULT 0, last_message_at TEXT,
      created_at TEXT DEFAULT (datetime('now')), summary TEXT, summary_upto TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, role TEXT NOT NULL,
      content TEXT NOT NULL, model TEXT, reactions TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS identity (
      id INTEGER PRIMARY KEY AUTOINCREMENT, companion_id INTEGER NOT NULL DEFAULT 1,
      content TEXT NOT NULL, identity_type TEXT NOT NULL DEFAULT 'trait',
      priority INTEGER DEFAULT 5, pinned INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS memories (
      id INTEGER PRIMARY KEY AUTOINCREMENT, companion_id INTEGER NOT NULL DEFAULT 1,
      content TEXT NOT NULL, memory_type TEXT DEFAULT 'core', source TEXT DEFAULT 'manual',
      created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS memory_state (
      companion_id INTEGER PRIMARY KEY, msgs_since_extract INTEGER DEFAULT 0,
      consolidated_body TEXT, last_consolidated_at TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS people (
      id INTEGER PRIMARY KEY AUTOINCREMENT, companion_id INTEGER NOT NULL DEFAULT 1,
      name TEXT NOT NULL, category TEXT DEFAULT 'friend', content TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS companion_files (
      id INTEGER PRIMARY KEY AUTOINCREMENT, companion_id INTEGER NOT NULL,
      filename TEXT NOT NULL, r2_key TEXT NOT NULL, extracted_text TEXT,
      added_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS custom_media (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, type TEXT NOT NULL,
      r2_key TEXT NOT NULL, description TEXT, added_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS mcp_servers (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, url TEXT NOT NULL,
      api_key TEXT, enabled INTEGER DEFAULT 1, tools_cache TEXT, last_discovered TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS usage_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT, companion_id INTEGER NOT NULL DEFAULT 1,
      model TEXT, provider TEXT, input_tokens INTEGER DEFAULT 0,
      output_tokens INTEGER DEFAULT 0, exact INTEGER DEFAULT 0,
      source TEXT DEFAULT 'chat', created_at TEXT DEFAULT (datetime('now'))
    )`,
  ];
  for (const statement of schema) await env.DB.prepare(statement).run();
  await env.DB.prepare('DELETE FROM messages').run();
  await env.DB.prepare('DELETE FROM threads').run();
  await env.DB.prepare('DELETE FROM companion').run();
  await env.DB.prepare('DELETE FROM settings').run();
  await setSetting('auth_token', TOKEN);
  await setSetting('openrouter_enabled', 'false');
  await setSetting('ollama_enabled', 'false');
  await setSetting('custom_enabled', 'false');
  await env.DB.prepare('INSERT INTO companion (id, name) VALUES (?, ?)').bind(1, 'Nano').run();
});

afterEach(() => vi.restoreAllMocks());

describe('NanoGPT provider', () => {
  it('resolves only to the fixed NanoGPT endpoint with the server-stored key', async () => {
    await setSetting('nanogpt_key', 'server-only-nanogpt-key');
    const resolved = await resolveProviderConfig('nanogpt', env.DB, env);
    expect(resolved).toEqual({
      url: 'https://api.nano-gpt.com/api/v1',
      key: 'server-only-nanogpt-key',
      format: 'openai',
    });
    expect(resolved.url).not.toContain('openrouter.ai');
    expect(`${resolved.url}/chat/completions`).toBe('https://api.nano-gpt.com/api/v1/chat/completions');
  });

  it('fails closed without a NanoGPT key and never falls unknown providers through to OpenRouter', async () => {
    await expect(resolveProviderConfig('nanogpt', env.DB, env))
      .rejects.toThrow('NanoGPT API key is not configured');
    await setSetting('openrouter_key', 'must-not-be-used');
    await expect(resolveProviderConfig('custom', env.DB, env))
      .rejects.toThrow('Unsupported provider: custom');
  });

  it('discovers exact model IDs with Bearer auth and does not invent capabilities', async () => {
    await setSetting('nanogpt_key', 'catalog-secret');
    await setSetting('nanogpt_enabled', 'true');
    const upstream = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      expect(String(input)).toBe('https://api.nano-gpt.com/api/v1/models');
      expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer catalog-secret');
      return new Response(JSON.stringify({ data: [{ id: 'vendor/Exact.Model:2026' }, { id: 'another/model' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const response = await request('/api/models');
    expect(response.status).toBe(200);
    const models = await response.json();
    expect(models).toEqual([
      { id: 'vendor/Exact.Model:2026', name: 'vendor/Exact.Model:2026', provider: 'nanogpt', tier: 'included' },
      { id: 'another/model', name: 'another/model', provider: 'nanogpt', tier: 'included' },
    ]);
    expect(JSON.stringify(models)).not.toContain('catalog-secret');
    expect(models[0]).not.toHaveProperty('supports_tools');
    expect(models[0]).not.toHaveProperty('supports_vision');
    expect(models[0]).not.toHaveProperty('supports_thinking');
    expect(upstream).toHaveBeenCalledTimes(1);
  });

  it('routes authenticated chat only to NanoGPT and relays the completed reply as SSE', async () => {
    await setSetting('nanogpt_key', 'chat-route-secret');
    await setSetting('nanogpt_enabled', 'true');
    await env.DB.prepare(
      'INSERT INTO threads (id, companion_id, title, ephemeral, last_message_at) VALUES (?, ?, ?, ?, datetime("now"))'
    ).bind('nano-thread', 1, 'Nano route', 0).run();

    const calls = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body));
      calls.push({ url, headers: new Headers(init?.headers), body });
      return new Response(JSON.stringify({
        choices: [{ message: { role: 'assistant', content: 'Nano route reply' } }],
        usage: { prompt_tokens: 12, completion_tokens: 3 },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });

    const response = await request('/api/chat', {
      method: 'POST',
      headers: { 'X-Companion-Id': '1' },
      body: JSON.stringify({
        message: 'Hello from the route',
        threadId: 'nano-thread',
        provider: 'nanogpt',
        model: 'vendor/Exact.Model:2026',
      }),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toContain('text/event-stream');
    const stream = await response.text();
    expect(stream).toContain('"type":"chunk","content":"Nano route reply"');
    expect(stream).toContain('"type":"complete","content":"Nano route reply"');
    expect(stream).toContain('data: [DONE]');

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://api.nano-gpt.com/api/v1/chat/completions');
    expect(calls[0].url).not.toContain('openrouter.ai');
    expect(calls[0].headers.get('Authorization')).toBe('Bearer chat-route-secret');
    expect(calls[0].body.model).toBe('vendor/Exact.Model:2026');
    expect(calls[0].body.stream).toBe(false);
    expect(calls[0].body.messages.at(-1)).toEqual({ role: 'user', content: 'Hello from the route' });
    expect(calls[0].body.messages[0]).toMatchObject({ role: 'system' });
    expect(JSON.stringify(calls)).not.toContain('openrouter.ai');
  });

  it('does not advertise models from an unroutable generic custom endpoint', async () => {
    await setSetting('custom_enabled', 'true');
    await setSetting('custom_key', 'legacy-custom-secret');
    await setSetting('custom_base_url', 'https://generic.example.test/v1');
    const upstream = vi.spyOn(globalThis, 'fetch');

    const response = await request('/api/models');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([]);
    expect(upstream).not.toHaveBeenCalled();
  });

  it('accepts and redacts the dedicated key and provider toggle through settings', async () => {
    const save = await request('/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ nanogpt_key: 'stored-secret', nanogpt_enabled: 'false', ignored_nanogpt_url: 'https://evil.test' }),
    });
    expect(save.status).toBe(200);
    const response = await request('/api/settings');
    const settings = await response.json();
    expect(settings.nanogpt_key).toBe('***set***');
    expect(settings.nanogpt_enabled).toBe('false');
    expect(settings).not.toHaveProperty('ignored_nanogpt_url');
  });
});
