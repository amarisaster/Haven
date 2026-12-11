import { useEffect, useRef } from 'react';
import { ChatSection, ProfileSection, UsageSection } from '../pages/Settings';
import {
  isChatToolsBackdrop,
  isChatToolsEscape,
  launcherFocusSelector,
  type ChatToolsChild,
  type ChatToolsPanel,
} from '../lib/chat-tools-history';

interface ChatToolsSheetsProps {
  panel: Exclude<ChatToolsPanel, 'import'>;
  onClose: () => void;
  onOpen: (panel: ChatToolsChild) => void;
  launcherFocus: ChatToolsChild | null;
}

const sectionStyle: React.CSSProperties = { background: 'transparent', border: 0, borderRadius: 0, padding: 0, marginBottom: 0 };
const labelStyle: React.CSSProperties = { display: 'block', marginBottom: '6px', color: 'var(--haven-text-secondary)', fontSize: '12px' };
const inputStyle: React.CSSProperties = { width: '100%', padding: '10px 12px', border: '1px solid var(--haven-border)', borderRadius: '8px', outline: 'none', background: 'var(--haven-card)', color: 'var(--haven-text)', fontSize: '14px' };
const btnStyle: React.CSSProperties = { minHeight: '44px', padding: '8px 20px', border: 0, borderRadius: '8px', background: 'var(--haven-accent)', color: 'white', cursor: 'pointer', fontSize: '13px', fontWeight: 600 };

export default function ChatToolsSheets({ panel, onClose, onOpen, launcherFocus }: ChatToolsSheetsProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const selector = panel === 'launcher' ? launcherFocusSelector(launcherFocus) : null;
    const focusTarget = selector ? dialogRef.current?.querySelector<HTMLElement>(selector) : null;
    (focusTarget || dialogRef.current)?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (isChatToolsEscape(event.key)) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [launcherFocus, onClose, panel]);

  const title = panel === 'launcher' ? 'More tools' : panel === 'usage' ? 'Usage' : panel === 'chat' ? 'Chat' : 'Profile';

  return (
    <div className="haven-tools-sheet" onPointerDown={(event) => { if (isChatToolsBackdrop(event.target, event.currentTarget)) onClose(); }}>
      <div ref={dialogRef} className="haven-tools-sheet__dialog" role="dialog" aria-modal="true" aria-labelledby="haven-tools-title" tabIndex={-1}>
        <div className="haven-tools-sheet__header">
          <h2 id="haven-tools-title">{title}</h2>
          <button type="button" className="haven-tools-sheet__close" onClick={onClose} aria-label="Close tools">×</button>
        </div>
        {panel === 'launcher' ? (
          <div className="haven-tools-sheet__actions">
            <button type="button" data-chat-tool="chat" onClick={() => onOpen('chat')}>Chat</button>
            <button type="button" data-chat-tool="import" onClick={() => onOpen('import')}>Import</button>
            <button type="button" data-chat-tool="usage" onClick={() => onOpen('usage')}>Usage</button>
            <button type="button" data-chat-tool="profile" onClick={() => onOpen('profile')}>Profile</button>
          </div>
        ) : (
          <div className="haven-tools-sheet__content">
            {panel === 'usage' ? (
              <UsageSection sectionStyle={sectionStyle} btnStyle={btnStyle} inputStyle={inputStyle} labelStyle={labelStyle} />
            ) : panel === 'chat' ? (
              <ChatSection sectionStyle={sectionStyle} labelStyle={labelStyle} />
            ) : (
              <ProfileSection sectionStyle={sectionStyle} btnStyle={btnStyle} inputStyle={inputStyle} labelStyle={labelStyle} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
