import type { ReactNode } from 'react';
import BottomNav, { type PrimaryView } from './BottomNav';

interface AppShellProps {
  activeView: PrimaryView;
  onNavigate: (view: PrimaryView) => void;
  children: ReactNode;
}

export default function AppShell({ activeView, onNavigate, children }: AppShellProps) {
  return (
    <div className="haven-app-shell">
      <div className="haven-app-shell__content">{children}</div>
      <BottomNav activeView={activeView} onNavigate={onNavigate} />
    </div>
  );
}
