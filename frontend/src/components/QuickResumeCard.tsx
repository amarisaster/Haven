import type { Companion, Thread } from '../lib/types';
import { formatThreadActivity } from '../lib/home';
import Avatar from './ui/Avatar';
import Surface from './ui/Surface';

export type ResumeState =
  | { status: 'loading' }
  | { status: 'empty' }
  | { status: 'error' }
  | { status: 'ready'; thread: Thread };

interface QuickResumeCardProps {
  companion?: Companion;
  state: ResumeState;
  onResume: (thread: Thread) => void;
}

export default function QuickResumeCard({ companion, state, onResume }: QuickResumeCardProps) {
  if (state.status === 'loading') {
    return <div className="haven-resume haven-resume--placeholder" role="status">Finding your latest conversation…</div>;
  }

  if (state.status === 'error') {
    return (
      <div className="haven-resume haven-resume--quiet" role="status">
        <span className="haven-resume__quiet-icon" aria-hidden="true">↻</span>
        <span><strong>Recent chat unavailable</strong><small>You can still open a companion below.</small></span>
      </div>
    );
  }

  if (state.status === 'empty' || !companion) {
    return (
      <div className="haven-resume haven-resume--quiet">
        <span className="haven-resume__quiet-icon" aria-hidden="true">✦</span>
        <span><strong>No conversations yet</strong><small>Choose a companion to start one.</small></span>
      </div>
    );
  }

  const thread = state.thread;
  return (
    <Surface as="button" interactable className="haven-resume" onClick={() => onResume(thread)}>
      <Avatar name={companion.name} url={companion.avatar_url} size="lg" />
      <span className="haven-resume__body">
        <span className="haven-resume__label">Continue with {companion.name}</span>
        <strong className="haven-resume__title">{thread.title || 'New conversation'}</strong>
        <span className="haven-resume__meta">
          {formatThreadActivity(thread)}
          {!!thread.ephemeral && <span className="haven-private-badge">🔒 Private</span>}
        </span>
      </span>
      <span className="haven-resume__arrow" aria-hidden="true">→</span>
    </Surface>
  );
}
