import { useEffect, useState } from 'react';
import type { Memory } from '../lib/api';
import {
  getMemories, addMemory, updateMemory, deleteMemory, bulkDeleteMemories,
  getMemoryState, updateMemoryState, clearMemoryState,
} from '../lib/api';
import { parseServerDate } from '../lib/time';

function formatWhen(dateStr?: string): string {
  if (!dateStr) return '';
  const d = parseServerDate(dateStr);
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'today';
  if (diffDays === 1) return 'yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

// Companion memories — facts/preferences/events the companion has stored,
// either manually added here or auto-saved by proactive extraction/
// consolidation during chat. Mirrors FilesPanel's structure/styling.
export default function MemoriesPanel() {
  const [memories, setMemories] = useState<Memory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newContent, setNewContent] = useState('');
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState('');
  const [saving, setSaving] = useState(false);
  // Bulk selection — off by default so the normal one-at-a-time flow is unchanged.
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  // Consolidated long-term memory ("dreaming" output).
  const [ltm, setLtm] = useState('');
  const [ltmAt, setLtmAt] = useState<string | null>(null);
  const [ltmSaving, setLtmSaving] = useState(false);
  const [ltmMsg, setLtmMsg] = useState('');

  const reload = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getMemories();
      setMemories(Array.isArray(data) ? data : []);
      setSelectedIds(new Set());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load memories');
    } finally {
      setLoading(false);
    }
  };

  const reloadLtm = async () => {
    try {
      const st = await getMemoryState();
      setLtm(st?.consolidated_body || '');
      setLtmAt(st?.last_consolidated_at || null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load long-term memory');
    }
  };

  useEffect(() => { reload(); reloadLtm(); }, []);

  const saveLtm = async () => {
    setLtmSaving(true);
    setError(null);
    try {
      await updateMemoryState(ltm);
      await reloadLtm();
      setLtmMsg('Saved');
      setTimeout(() => setLtmMsg(''), 2000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setLtmSaving(false);
    }
  };

  const wipeLtm = async () => {
    if (!confirm('Clear the consolidated long-term memory? The companion will forget everything summarised here. This cannot be undone.')) return;
    setLtmSaving(true);
    setError(null);
    try {
      await clearMemoryState();
      await reloadLtm();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Clear failed');
    } finally {
      setLtmSaving(false);
    }
  };

  const toggleSelected = (id: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const allSelected = memories.length > 0 && selectedIds.size === memories.length;

  const removeSelected = async () => {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    if (!confirm(`Delete ${ids.length} ${ids.length === 1 ? 'memory' : 'memories'}? This cannot be undone.`)) return;
    setBulkDeleting(true);
    setError(null);
    try {
      await bulkDeleteMemories(ids);
      setSelectMode(false);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed');
    } finally {
      setBulkDeleting(false);
    }
  };

  const onAdd = async () => {
    const content = newContent.trim();
    if (!content) return;
    setAdding(true);
    setError(null);
    try {
      await addMemory({ content });
      setNewContent('');
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Add failed');
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (m: Memory) => {
    setEditingId(m.id);
    setEditContent(m.content);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditContent('');
  };

  const saveEdit = async (id: number) => {
    const content = editContent.trim();
    if (!content) return;
    setSaving(true);
    setError(null);
    try {
      await updateMemory({ id, content });
      setEditingId(null);
      setEditContent('');
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: number) => {
    if (!confirm('Delete this memory? This cannot be undone.')) return;
    try {
      await deleteMemory(id);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed');
    }
  };

  return (
    <div>
      {/* Consolidated long-term memory. This is the text the periodic
          "dreaming" pass folds memories into — it goes into every system
          prompt and used to be unreachable outside the database. */}
      <div style={{
        marginBottom: '16px', padding: '10px', borderRadius: '8px',
        background: 'var(--haven-card)', border: '1px solid var(--haven-border)',
      }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px', marginBottom: '6px' }}>
          <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--haven-text)' }}>
            Long-term memory
          </span>
          <span style={{ fontSize: '10px', color: 'var(--haven-text-muted)' }}>
            {ltmAt ? `consolidated ${formatWhen(ltmAt)}` : 'never consolidated'}
          </span>
        </div>
        <p style={{ fontSize: '11px', color: 'var(--haven-text-muted)', marginBottom: '8px', lineHeight: '1.5' }}>
          Written automatically by folding older memories together. <strong>This exact text is
          included in every message the companion sees</strong> — edit it by hand to correct
          anything that got summarised wrongly, like roleplay treated as real.
        </p>
        <textarea
          value={ltm}
          onChange={e => setLtm(e.target.value)}
          rows={8}
          placeholder="Nothing consolidated yet."
          style={{
            width: '100%', padding: '8px', borderRadius: '6px',
            background: 'var(--haven-bg)', border: '1px solid var(--haven-border)',
            color: 'var(--haven-text)', fontSize: '12px', lineHeight: '1.5',
            resize: 'vertical', marginBottom: '6px',
          }}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            onClick={saveLtm}
            disabled={ltmSaving}
            style={{
              background: 'transparent', border: 'none', cursor: ltmSaving ? 'default' : 'pointer',
              color: 'var(--haven-accent)', fontSize: '11px', fontWeight: 600, padding: '2px 4px',
              opacity: ltmSaving ? 0.6 : 1,
            }}
          >
            {ltmSaving ? 'Saving…' : 'Save'}
          </button>
          <button
            onClick={wipeLtm}
            disabled={ltmSaving || !ltm}
            style={{
              background: 'transparent', border: 'none',
              cursor: ltmSaving || !ltm ? 'default' : 'pointer',
              color: '#f87171', fontSize: '11px', padding: '2px 4px',
              opacity: ltmSaving || !ltm ? 0.5 : 1,
            }}
          >
            Clear
          </button>
          {ltmMsg && (
            <span style={{ fontSize: '11px', color: 'var(--haven-text-muted)' }}>{ltmMsg}</span>
          )}
        </div>
      </div>

      <p style={{ fontSize: '11px', color: 'var(--haven-text-muted)', marginBottom: '12px', lineHeight: '1.5' }}>
        Facts, preferences, and events the companion remembers. "auto" entries were saved automatically during chat — everything else was added here.
      </p>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
        <input
          type="text"
          value={newContent}
          onChange={e => setNewContent(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') onAdd(); }}
          placeholder="Add a memory..."
          disabled={adding}
          style={{
            flex: 1, padding: '10px', borderRadius: '8px',
            background: 'var(--haven-card)', border: '1px solid var(--haven-border)',
            color: 'var(--haven-text)', fontSize: '13px',
          }}
        />
        <button
          onClick={onAdd}
          disabled={adding || !newContent.trim()}
          style={{
            padding: '10px 14px', borderRadius: '8px',
            background: 'var(--haven-card)', border: '1px dashed var(--haven-border)',
            color: 'var(--haven-text-secondary)', fontSize: '13px',
            cursor: adding || !newContent.trim() ? 'default' : 'pointer',
            opacity: adding || !newContent.trim() ? 0.6 : 1,
            whiteSpace: 'nowrap',
          }}
        >
          {adding ? 'Adding…' : '+ Add memory'}
        </button>
      </div>

      {memories.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
          <button
            onClick={() => { setSelectMode(!selectMode); setSelectedIds(new Set()); }}
            style={{
              fontSize: '11px', color: 'var(--haven-accent)', background: 'none',
              border: 'none', cursor: 'pointer', padding: 0,
            }}
          >
            {selectMode ? 'Done' : 'Select'}
          </button>
          {selectMode && (
            <>
              <button
                onClick={() => setSelectedIds(allSelected ? new Set() : new Set(memories.map(m => m.id)))}
                style={{
                  fontSize: '11px', color: 'var(--haven-accent)', background: 'none',
                  border: 'none', cursor: 'pointer', padding: 0,
                }}
              >
                {allSelected ? 'Deselect all' : 'Select all'}
              </button>
              <button
                onClick={removeSelected}
                disabled={selectedIds.size === 0 || bulkDeleting}
                style={{
                  marginLeft: 'auto', fontSize: '11px', color: '#f87171', background: 'none',
                  border: 'none', padding: 0,
                  cursor: selectedIds.size === 0 || bulkDeleting ? 'default' : 'pointer',
                  opacity: selectedIds.size === 0 || bulkDeleting ? 0.5 : 1,
                }}
              >
                {bulkDeleting ? 'Deleting…' : `Delete selected (${selectedIds.size})`}
              </button>
            </>
          )}
        </div>
      )}

      {error && (
        <p style={{ fontSize: '12px', color: '#f87171', marginBottom: '8px' }}>{error}</p>
      )}

      {loading ? (
        <p style={{ fontSize: '12px', color: 'var(--haven-text-muted)' }}>Loading…</p>
      ) : memories.length === 0 ? (
        <p style={{ fontSize: '12px', color: 'var(--haven-text-muted)' }}>No memories yet.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {memories.map(m => (
            <div
              key={m.id}
              style={{
                display: 'flex', alignItems: 'flex-start', gap: '8px',
                padding: '8px 10px', borderRadius: '8px',
                background: 'var(--haven-card)',
                border: '1px solid var(--haven-border)',
              }}
            >
              {selectMode ? (
                <input
                  type="checkbox"
                  checked={selectedIds.has(m.id)}
                  onChange={() => toggleSelected(m.id)}
                  style={{ flexShrink: 0, marginTop: '2px', cursor: 'pointer' }}
                  aria-label="Select memory"
                />
              ) : (
                <span style={{ fontSize: '16px', flexShrink: 0 }}>🧠</span>
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                {editingId === m.id ? (
                  <div>
                    <textarea
                      value={editContent}
                      onChange={e => setEditContent(e.target.value)}
                      rows={2}
                      style={{
                        width: '100%', padding: '6px 8px', borderRadius: '6px',
                        background: 'var(--haven-bg)', border: '1px solid var(--haven-border)',
                        color: 'var(--haven-text)', fontSize: '12px', resize: 'vertical',
                        marginBottom: '6px',
                      }}
                    />
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        onClick={() => saveEdit(m.id)}
                        disabled={saving || !editContent.trim()}
                        style={{
                          background: 'transparent', border: 'none', cursor: 'pointer',
                          color: 'var(--haven-text-secondary)', fontSize: '11px', padding: '2px 4px',
                        }}
                      >
                        {saving ? 'Saving…' : 'Save'}
                      </button>
                      <button
                        onClick={cancelEdit}
                        style={{
                          background: 'transparent', border: 'none', cursor: 'pointer',
                          color: 'var(--haven-text-muted)', fontSize: '11px', padding: '2px 4px',
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div style={{ fontSize: '12px', color: 'var(--haven-text)', lineHeight: '1.4' }}>
                      {m.content}
                      {(m.source === 'extracted' || m.source === 'consolidated') && (
                        <span style={{
                          marginLeft: '6px', fontSize: '9px', fontWeight: 600,
                          color: 'var(--haven-text-muted)', border: '1px solid var(--haven-border)',
                          borderRadius: '4px', padding: '1px 4px', verticalAlign: 'middle',
                        }}>
                          auto
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '10px', color: 'var(--haven-text-muted)', marginTop: '2px' }}>
                      {[
                        m.memory_type,
                        `weight ${m.emotional_weight}`,
                        formatWhen(m.created_at),
                      ].filter(Boolean).join(' · ')}
                    </div>
                  </>
                )}
              </div>
              {editingId !== m.id && !selectMode && (
                <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
                  <button
                    onClick={() => startEdit(m)}
                    style={{
                      background: 'transparent', border: 'none', cursor: 'pointer',
                      color: 'var(--haven-text-muted)', fontSize: '12px', padding: '4px 6px',
                    }}
                    title="Edit"
                    aria-label="Edit memory"
                  >
                    ✎
                  </button>
                  <button
                    onClick={() => remove(m.id)}
                    style={{
                      background: 'transparent', border: 'none', cursor: 'pointer',
                      color: 'var(--haven-text-muted)', fontSize: '14px', padding: '4px 6px',
                    }}
                    title="Delete"
                    aria-label="Delete memory"
                  >
                    ×
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
