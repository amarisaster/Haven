import { useState, type ReactNode } from 'react';
import BottomNav, { NAV_ITEMS, type PrimaryView } from './BottomNav';

const NAV_HIDDEN_STORAGE_KEY = 'haven_desktop_nav_hidden';

function readInitialHidden(): boolean {
  try {
    return window.localStorage.getItem(NAV_HIDDEN_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

interface AppShellProps {
  activeView: PrimaryView;
  onNavigate: (view: PrimaryView) => void;
  children: ReactNode;
}

export default function AppShell({ activeView, onNavigate, children }: AppShellProps) {
  const [navHidden, setNavHidden] = useState<boolean>(readInitialHidden);

  const setHidden = (next: boolean) => {
    setNavHidden(next);
    try {
      window.localStorage.setItem(NAV_HIDDEN_STORAGE_KEY, next ? '1' : '0');
    } catch {}
  };

  return (
    <div className={`haven-app-shell${navHidden ? ' haven-app-shell--nav-hidden' : ''}`}>
      <aside className={`haven-side-nav${navHidden ? ' haven-side-nav--hidden' : ''}`} aria-label="Primary navigation">
        <div className="haven-side-nav__header">
          <span className="haven-side-nav__brand">HAVEN</span>
          <button
            type="button"
            className="haven-icon-button haven-side-nav__toggle"
            aria-label="Hide menu"
            title="Hide menu"
            onClick={() => setHidden(true)}
          >
            <svg aria-hidden="true" width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <path d="M9 3v18M15 9l-3 3 3 3" />
            </svg>
          </button>
        </div>
        <nav className="haven-side-nav__list" aria-label="Desktop navigation">
          {NAV_ITEMS.map((item) => {
            const active = activeView === item.view;
            return (
              <button
                key={item.view}
                type="button"
                className={`haven-side-nav__item${active ? ' haven-side-nav__item--active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(item.view)}
              >
                <svg aria-hidden="true" width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d={item.path} />
                </svg>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {navHidden && (
        <button
          type="button"
          className="haven-icon-button haven-side-nav-reveal"
          aria-label="Show menu"
          title="Show menu"
          onClick={() => setHidden(false)}
        >
          <svg aria-hidden="true" width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <path d="M9 3v18M13 9l3 3-3 3" />
          </svg>
        </button>
      )}

      <div className="haven-app-shell__content">{children}</div>
      <BottomNav activeView={activeView} onNavigate={onNavigate} />
    </div>
  );
}
