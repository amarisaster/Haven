import { useEffect, useState } from 'react';
import type { Thread } from '../lib/types';
import { getThreads, renameThread, setThreadEphemeral } from '../lib/api';
import { deleteThreadPreservingCompanionWallpaper } from '../lib/thread-actions';
import { parseServerDate } from '../lib/time';
import Avatar from './ui/Avatar';
import CompanionSwitcher from './CompanionSwitcher';

interface ThreadListProps {
  companionName: string;
  companionAvatar: string;
  onSelectThread: (id: string, ephemeral?: number) => void;
  onNewThread: () => void;
  onOpenSettings: () => void;
  onOpenTools: () => void;
  onSwitchCompanion?: (companionId: number) => void;
  onBackToGrid?: () => void;
  activeCompanionId?: number;
}

function formatTime(dateStr: string | null): string {
  if (!dateStr) return '';
  const date = parseServerDate(dateStr);
  const now = new Date();
  const diff = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
  if (diff === 0) return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (diff === 1) return 'Yesterday';
  if (diff < 7) return date.toLocaleDateString([], { weekday: 'short' });
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export default function ThreadList({
  companionName, companionAvatar, onSelectThread, onNewThread,
  onSwitchCompanion, onOpenTools, activeCompanionId,
}: ThreadListProps) {
  const [threads, setThreads] = useState<Thread[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);

  useEffect(() => {
    if (!menuOpenId) return;
    const close = () => setMenuOpenId(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [menuOpenId]);

  const loadThreads = async () => {
    try {
      const data = await getThreads();
      setThreads(Array.isArray(data) ? data : []);
    } catch {
      // Keep the existing quiet failure behavior; an empty list remains usable.
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadThreads(); }, [activeCompanionId]);

  const handleDelete = async (event: React.MouseEvent, id: string) => {
    event.stopPropagation();
    if (!confirm('Delete this thread?')) return;
    await deleteThreadPreservingCompanionWallpaper(id);
    loadThreads();
  };

  const togglePrivate = async (event: React.MouseEvent, thread: Thread) => {
    event.stopPropagation();
    try {
      await setThreadEphemeral(thread.id, !thread.ephemeral);
      loadThreads();
    } catch {
      // The server remains authoritative, so leave the current row unchanged.
    }
  };

  const startEdit = (event: React.MouseEvent, thread: Thread) => {
    event.stopPropagation();
    setEditingId(thread.id);
    setEditingTitle(thread.title || '');
  };

  const commitEdit = async () => {
    if (!editingId) return;
    const title = editingTitle.trim();
    if (title) {
      try {
        await renameThread(editingId, title);
      } catch {
        // Leave the server title in place when the rename cannot be saved.
      }
    }
    setEditingId(null);
    setEditingTitle('');
    loadThreads();
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditingTitle('');
  };

  const openThread = (thread: Thread) => {
    if (editingId !== thread.id) onSelectThread(thread.id, thread.ephemeral);
  };

  const handleRowKeyDown = (event: React.KeyboardEvent<HTMLDivElement>, thread: Thread) => {
    if (event.target !== event.currentTarget || editingId === thread.id) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openThread(thread);
    }
  };

  return (
    <main className="haven-chat-list">
      <header className="haven-chat-list__header">
        {onSwitchCompanion && activeCompanionId !== undefined ? (
          <CompanionSwitcher activeId={activeCompanionId} onSwitch={onSwitchCompanion} onOpenTools={onOpenTools} />
        ) : null}

        <div className="haven-chat-list__summary">
          <div className="haven-chat-list__companion">
            <Avatar name={companionName} url={companionAvatar} size="lg" />
            <strong>{companionName}</strong>
          </div>
          <button type="button" className="haven-chat-list__new" onClick={onNewThread}>+ New</button>
        </div>
      </header>

      <div className="haven-chat-list__scroll hide-scrollbar">
        {loading ? (
          <div className="haven-chat-list__loading" role="status" aria-label="Loading conversations">
            <span className="haven-chat-list__spinner" />
          </div>
        ) : threads.length === 0 ? (
          <div className="haven-chat-list__empty">
            <p>No conversations yet</p>
            <span>Start a new conversation with {companionName}.</span>
          </div>
        ) : (
          <div className="haven-chat-list__threads" aria-label={`Conversations with ${companionName}`}>
            {threads.map(thread => {
              const isEditing = editingId === thread.id;
              const title = thread.title || 'New conversation';
              const menuId = `thread-menu-${thread.id}`;
              return (
                <div
                  key={thread.id}
                  className={`haven-chat-thread${isEditing ? ' haven-chat-thread--editing' : ''}`}
                >
                  <div
                    className="haven-chat-thread__content"
                    role={isEditing ? undefined : 'button'}
                    tabIndex={isEditing ? -1 : 0}
                    aria-label={isEditing ? undefined : `Open ${title}`}
                    onClick={() => openThread(thread)}
                    onKeyDown={(event) => handleRowKeyDown(event, thread)}
                  >
                    {isEditing ? (
                      <input
                        autoFocus
                        className="haven-chat-thread__rename"
                        aria-label="Conversation title"
                        value={editingTitle}
                        onChange={(event) => setEditingTitle(event.target.value)}
                        onClick={(event) => event.stopPropagation()}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') { event.preventDefault(); commitEdit(); }
                          else if (event.key === 'Escape') { event.preventDefault(); cancelEdit(); }
                        }}
                        onBlur={commitEdit}
                      />
                    ) : (
                      <div className="haven-chat-thread__title-row">
                        <strong className="haven-chat-thread__title">{title}</strong>
                        {!!thread.ephemeral && (
                          <span className="haven-chat-thread__privacy" title="Private — nothing from this thread is saved to memory">🔒 Private</span>
                        )}
                      </div>
                    )}
                    {!isEditing && thread.last_message_at ? (
                      <time className="haven-chat-thread__time" dateTime={thread.last_message_at}>{formatTime(thread.last_message_at)}</time>
                    ) : null}
                  </div>

                  {!isEditing && (
                    <div className="haven-chat-thread__menu-wrap" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
                      <button
                        type="button"
                        className="haven-chat-thread__more"
                        onClick={(event) => {
                          event.stopPropagation();
                          setMenuOpenId(menuOpenId === thread.id ? null : thread.id);
                        }}
                        title="More"
                        aria-label={`Actions for ${title}`}
                        aria-haspopup="menu"
                        aria-expanded={menuOpenId === thread.id}
                        aria-controls={menuOpenId === thread.id ? menuId : undefined}
                      >
                        <svg width="20" height="20" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <circle cx="5" cy="12" r="1.6" />
                          <circle cx="12" cy="12" r="1.6" />
                          <circle cx="19" cy="12" r="1.6" />
                        </svg>
                      </button>
                      {menuOpenId === thread.id && (
                        <div id={menuId} className="haven-chat-thread__menu" role="menu">
                          <button type="button" role="menuitem" onClick={(event) => { event.stopPropagation(); setMenuOpenId(null); startEdit(event, thread); }}>Rename</button>
                          <button type="button" role="menuitem" onClick={(event) => { event.stopPropagation(); setMenuOpenId(null); togglePrivate(event, thread); }} title="Private threads are never used for memory extraction">
                            {thread.ephemeral ? 'Unmark private' : 'Mark private'}
                          </button>
                          <button type="button" role="menuitem" className="haven-chat-thread__delete" onClick={(event) => { event.stopPropagation(); setMenuOpenId(null); handleDelete(event, thread.id); }}>Delete</button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        <div className="haven-scroll-end-spacer" aria-hidden="true" />
      </div>
    </main>
  );
}
