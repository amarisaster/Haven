export type PrimaryView = 'grid' | 'threads' | 'settings';

interface BottomNavProps {
  activeView: PrimaryView;
  onNavigate: (view: PrimaryView) => void;
}

export const NAV_ITEMS: Array<{ view: PrimaryView; label: string; path: string }> = [
  { view: 'grid', label: 'Home', path: 'M3 11.5 12 4l9 7.5M5.5 10v9.5h5v-6h3v6h5V10' },
  { view: 'threads', label: 'Chats', path: 'M5 17.5 3.5 21l4.2-1.8c1.25.52 2.72.8 4.3.8 5 0 9-3.58 9-8s-4-8-9-8-9 3.58-9 8c0 2.13.93 4.08 2.5 5.5Z' },
  { view: 'settings', label: 'Settings', path: 'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.38a2 2 0 0 0-.73-2.73l-.15-.09a2 2 0 0 1-1-1.74v-.51a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z' },
];

export default function BottomNav({ activeView, onNavigate }: BottomNavProps) {
  return (
    <nav className="haven-bottom-nav" aria-label="Primary navigation">
      <div className="haven-bottom-nav__tray">
        {NAV_ITEMS.map((item) => {
          const active = activeView === item.view;
          return (
            <button
              key={item.view}
              type="button"
              className={`haven-bottom-nav__item${active ? ' haven-bottom-nav__item--active' : ''}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => onNavigate(item.view)}
            >
              <svg aria-hidden="true" width="22" height="22" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d={item.path} />
              </svg>
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
