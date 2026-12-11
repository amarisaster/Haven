import { useEffect, useState } from 'react';
import type { Companion } from '../lib/types';
import { listCompanions, setActiveCompanionId } from '../lib/api';
import Avatar from './ui/Avatar';

interface CompanionSwitcherProps {
  activeId: number;
  onSwitch: (companionId: number) => void;
  onOpenTools: () => void;
}

// Horizontal avatar strip shown in the thread-list header. Tapping any
// companion's avatar switches the active companion (localStorage + header
// used on all subsequent requests) and triggers a nav back into their own
// thread list. Only non-archived companions show up. If only one companion
// exists the strip collapses (no need to switch).
export default function CompanionSwitcher({ activeId, onSwitch, onOpenTools }: CompanionSwitcherProps) {
  const [companions, setCompanions] = useState<Companion[]>([]);

  useEffect(() => {
    let active = true;
    listCompanions()
      .then(rows => { if (active) setCompanions(Array.isArray(rows) ? rows : []); })
      .catch(() => { /* keep empty — strip just won't render */ });
    return () => { active = false; };
  }, []);

  return (
    <div className="haven-chat-switcher" role="list" aria-label="Choose a companion">
      <span role="listitem" className="haven-chat-switcher__entry">
        <button type="button" className="haven-chat-switcher__tools" onClick={onOpenTools} aria-label="More tools" title="More tools">
          <svg className="haven-chat-switcher__tools-icon" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="12" cy="5" r="1.6" />
            <circle cx="12" cy="12" r="1.6" />
            <circle cx="12" cy="19" r="1.6" />
          </svg>
        </button>
      </span>
      {companions.map(c => {
        const isActive = c.id === activeId;
        return (
          <span key={c.id} role="listitem" className="haven-chat-switcher__entry">
            <button
              type="button"
              className={`haven-chat-switcher__item${isActive ? ' haven-chat-switcher__item--active' : ''}`}
              onClick={() => {
                if (isActive) return;
                setActiveCompanionId(c.id);
                onSwitch(c.id);
              }}
              title={c.name}
              aria-label={`Show conversations with ${c.name}`}
              aria-pressed={isActive}
            >
              <Avatar name={c.name} url={c.avatar_url} size="sm" />
              <span className="haven-chat-switcher__name">{c.name}</span>
            </button>
          </span>
        );
      })}
    </div>
  );
}
