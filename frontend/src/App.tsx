import { useState, useEffect, useCallback, useRef, Component, type ReactNode } from 'react';
import { getCompanion, setActiveCompanionId, activeCompanionId, pullPreferences } from './lib/api';
import type { Thread } from './lib/types';
import { persistSet } from './lib/storage';
import ThreadList from './components/ThreadList';
import ChatContainer from './components/ChatContainer';
import SetupWizard from './components/SetupWizard';
import ImportWizard from './components/ImportWizard';
import CompanionGrid from './components/CompanionGrid';
import AddCompanionWizard from './components/AddCompanionWizard';
import Settings from './pages/Settings';
import UpdateBanner from './components/UpdateBanner';
import SecurityBanner from './components/SecurityBanner';
import AppShell from './components/AppShell';
import type { PrimaryView } from './components/BottomNav';
import ChatToolsSheets from './components/ChatToolsSheets';
import {
  completionBackCount,
  resolveChatToolsPop,
  type ChatToolsChild,
  type ChatToolsPanel,
} from './lib/chat-tools-history';

class AppErrorBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(err: Error) { return { error: err.message }; }
  render() {
    if (this.state.error) {
      return (
        <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#0c0a09', color: '#fafaf9', padding: '40px 20px', textAlign: 'center' }}>
          <p style={{ fontSize: '18px', fontWeight: 600, marginBottom: '8px' }}>Something went wrong</p>
          <p style={{ fontSize: '13px', color: '#a8a29e', marginBottom: '24px', maxWidth: '400px' }}>{this.state.error}</p>
          <div style={{ display: 'flex', gap: '12px' }}>
            <button onClick={() => window.location.reload()} style={{ padding: '10px 24px', borderRadius: '8px', border: 'none', background: '#d4748a', color: 'white', fontSize: '14px', cursor: 'pointer' }}>Reload</button>
            <button onClick={() => { localStorage.removeItem('haven-view'); localStorage.removeItem('haven-active-thread'); window.location.reload(); }} style={{ padding: '10px 24px', borderRadius: '8px', border: '1px solid #3f3f46', background: 'transparent', color: '#a8a29e', fontSize: '14px', cursor: 'pointer' }}>Reset view</button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

class SettingsErrorBoundary extends Component<{ children: ReactNode; onBack: () => void }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(err: Error) { return { error: err.message }; }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: '40px 20px', color: '#fafaf9', textAlign: 'center' }}>
          <p style={{ fontSize: '16px', marginBottom: '12px' }}>Settings failed to load</p>
          <p style={{ fontSize: '12px', color: '#a8a29e', marginBottom: '20px' }}>{this.state.error}</p>
          <button onClick={this.props.onBack} style={{ padding: '10px 24px', borderRadius: '8px', border: 'none', background: '#d4748a', color: 'white', fontSize: '14px' }}>Back</button>
        </div>
      );
    }
    return this.props.children;
  }
}

type View = 'grid' | 'threads' | 'chat' | 'settings';

// Persist view + activeThreadId across refreshes so hitting F5 inside a
// chat thread lands you back in that same thread instead of the grid.
const LS_VIEW = 'haven-view';
const LS_THREAD = 'haven-active-thread';

function readStoredView(): View {
  // Cold-start rule (2026-11-30): opening the phone app always lands on Home;
  // browser refreshes keep restoring the last view for F5-in-thread workflows.
  const capWindow = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
  if (capWindow.Capacitor?.isNativePlatform?.()) return 'grid';
  const v = localStorage.getItem(LS_VIEW);
  if (v === 'grid' || v === 'threads' || v === 'chat' || v === 'settings') return v;
  return 'grid';
}

export default function App() {
  const [view, setView] = useState<View>(() => readStoredView());
  const [activeThreadId, setActiveThreadId] = useState<string | null>(() => localStorage.getItem(LS_THREAD));
  // Persisted "private" flag of the open thread, handed down from the list so
  // the chat header pill starts correct without an extra fetch.
  const [activeThreadEphemeral, setActiveThreadEphemeral] = useState<number | undefined>(undefined);
  const [companionName, setCompanionName] = useState('');
  const [companionAvatar, setCompanionAvatar] = useState('');
  const [needsSetup, setNeedsSetup] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showAddCompanion, setShowAddCompanion] = useState(false);
  const [chatToolsPanel, setChatToolsPanel] = useState<ChatToolsPanel | null>(null);
  const [launcherFocus, setLauncherFocus] = useState<ChatToolsChild | null>(null);
  const [loaded, setLoaded] = useState(false);
  const companionRequest = useRef(0);
  const chatToolsOpener = useRef<HTMLElement | null>(null);
  const pendingChatToolsBacks = useRef(0);

  // Persist on every change. Null thread clears the key so a fresh "new
  // chat" doesn't resurrect a deleted thread on next refresh.
  useEffect(() => { localStorage.setItem(LS_VIEW, view); }, [view]);
  useEffect(() => {
    if (activeThreadId) localStorage.setItem(LS_THREAD, activeThreadId);
    else localStorage.removeItem(LS_THREAD);
  }, [activeThreadId]);

  // Fetch companion data for the active companion id (from localStorage).
  const refreshActiveCompanion = useCallback(async () => {
    const requestedCompanionId = activeCompanionId();
    const requestNumber = ++companionRequest.current;
    try {
      const c = await getCompanion();
      if (requestNumber !== companionRequest.current || requestedCompanionId !== activeCompanionId()) return;
      setCompanionName(c.name || '');
      setCompanionAvatar(c.avatar_url || '');
      const hasRealName = c.name && c.name !== 'Companion';
      if (hasRealName || c.has_identity || c.has_threads) {
        persistSet('haven-setup-done', 'true');
      } else if (!localStorage.getItem('haven-setup-done')) {
        setNeedsSetup(true);
      }
    } catch (e) {
      const is401 = e instanceof Error && e.message.includes('401');
      if (!is401 && !localStorage.getItem('haven-setup-done')) setNeedsSetup(true);
    }
  }, []);

  useEffect(() => {
    refreshActiveCompanion().then(() => pullPreferences()).finally(() => setLoaded(true));
  }, [refreshActiveCompanion]);

  // Handle browser back button
  useEffect(() => {
    const onPop = () => {
      if (chatToolsPanel || pendingChatToolsBacks.current > 0) {
        const transition = resolveChatToolsPop(chatToolsPanel, pendingChatToolsBacks.current);
        pendingChatToolsBacks.current = transition.pendingBacks;
        if (chatToolsPanel === 'import' && transition.panel !== 'import') setShowImport(false);
        setChatToolsPanel(transition.panel);
        if (transition.continueBack) window.history.back();
        if (transition.restoreDotsFocus) requestAnimationFrame(() => chatToolsOpener.current?.focus());
        return;
      }
      if (view === 'chat') setView('threads');
      else if (view === 'settings') setView('threads');
      else if (view === 'threads') setView('grid');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [chatToolsPanel, view]);

  // Android hardware back in the Capacitor app mirrors the browser back path:
  // feed the same popstate unwrap, and exit only when at the app's root view.
  useEffect(() => {
    const capWindow = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
    if (!capWindow.Capacitor?.isNativePlatform?.()) return;
    let removeListener: (() => void) | null = null;
    void (async () => {
      try {
        const { App: CapApp } = await import('@capacitor/app');
        const handle = await CapApp.addListener('backButton', () => {
          const hasBackState = chatToolsPanel !== null
            || pendingChatToolsBacks.current > 0
            || view !== 'grid';
          if (hasBackState) window.history.back();
          else void CapApp.exitApp();
        });
        removeListener = () => { void handle.remove(); };
      } catch {
        // Plugin unavailable — the webview default keeps handling back.
      }
    })();
    return () => { removeListener?.(); };
  }, [chatToolsPanel, view]);

  const openChatTools = useCallback(() => {
    chatToolsOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setLauncherFocus(null);
    setChatToolsPanel('launcher');
    window.history.pushState({ utility: 'launcher' }, '');
  }, []);

  const openChatTool = useCallback((panel: ChatToolsChild) => {
    setLauncherFocus(panel);
    setChatToolsPanel(panel);
    if (panel === 'import') setShowImport(true);
    window.history.pushState({ utility: panel }, '');
  }, []);

  const closeChatTool = useCallback(() => { window.history.back(); }, []);

  const openThread = useCallback((id: string, ephemeral?: number) => {
    setActiveThreadId(id);
    // Carry the thread's persisted "private" flag so the chat header pill
    // starts in the right state without a second fetch.
    setActiveThreadEphemeral(ephemeral);
    setView('chat');
    window.history.pushState({ view: 'chat' }, '');
  }, []);

  const openNewThread = useCallback(() => {
    setActiveThreadId(null);
    setActiveThreadEphemeral(undefined);
    setView('chat');
    window.history.pushState({ view: 'chat' }, '');
  }, []);

  const resumeThread = useCallback((companionId: number, thread: Thread) => {
    setActiveCompanionId(companionId);
    refreshActiveCompanion();
    setActiveThreadId(thread.id);
    setActiveThreadEphemeral(thread.ephemeral);
    setView('chat');
    window.history.pushState({ view: 'chat' }, '');
  }, [refreshActiveCompanion]);

  const goBack = useCallback(() => {
    setView('threads');
    window.history.back();
  }, []);

  const openCompanion = useCallback((companionId: number) => {
    // Grid tile tapped — set active companion in localStorage, refresh the
    // header data for that companion, then navigate into their thread list.
    setActiveCompanionId(companionId);
    refreshActiveCompanion();
    setView('threads');
    window.history.pushState({ view: 'threads' }, '');
  }, [refreshActiveCompanion]);

  const goToGrid = useCallback(() => {
    setView('grid');
    window.history.pushState({ view: 'grid' }, '');
  }, []);

  const handleSwitchCompanion = useCallback((companionId: number) => {
    // Persistent avatar strip in thread list header tapped — same as
    // openCompanion but without a history push (we stay in 'threads' view,
    // just for a different companion).
    setActiveCompanionId(companionId);
    refreshActiveCompanion();
    setActiveThreadId(null);
  }, [refreshActiveCompanion]);

  const handleAddCompanion = useCallback(() => {
    setShowAddCompanion(true);
  }, []);

  const handleAddCompanionComplete = useCallback((newId: number) => {
    setShowAddCompanion(false);
    // Open the newly-created companion's (empty) thread list immediately —
    // feels more satisfying than dumping back onto the grid.
    openCompanion(newId);
  }, [openCompanion]);

  const handleThreadCreated = useCallback((id: string, ephemeral?: number) => {
    setActiveThreadId(id);
    // Carry the new thread's private flag from whoever created it (e.g. a
    // branch), so the chat header pill starts in the right state instead of
    // inheriting the previously open thread's.
    setActiveThreadEphemeral(ephemeral);
  }, []);

  const navigatePrimary = useCallback((nextView: PrimaryView) => {
    setView(nextView);
    if (nextView !== 'threads') {
      setActiveThreadId(null);
      setActiveThreadEphemeral(undefined);
    }
    window.history.pushState({ view: nextView }, '');
  }, []);

  const handleSetupComplete = useCallback(() => {
    persistSet('haven-setup-done', '1');
    setNeedsSetup(false);
    getCompanion()
      .then((c) => {
        setCompanionName(c.name);
        setCompanionAvatar(c.avatar_url || '');
      })
      .catch(() => {});
  }, []);

  if (!loaded) {
    return (
      <div style={{
        height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'var(--haven-bg)',
      }}>
        <div style={{
          width: '24px', height: '24px', border: '2px solid var(--haven-accent)',
          borderTopColor: 'transparent', borderRadius: '50%',
          animation: 'spin 0.8s linear infinite',
        }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (needsSetup) {
    return <AppErrorBoundary><SetupWizard onComplete={handleSetupComplete} /></AppErrorBoundary>;
  }

  return (
    <AppErrorBoundary>
    <div style={{ height: '100%', background: 'var(--haven-bg)' }}>
      <UpdateBanner />
      <SecurityBanner />

      {/* Chat */}
      {view === 'chat' && (
        <ChatContainer
          threadId={activeThreadId}
          onThreadCreated={handleThreadCreated}
          companionName={companionName}
          companionAvatar={companionAvatar}
          onBack={goBack}
          threadEphemeral={activeThreadEphemeral}
        />
      )}

      {view !== 'chat' && (
        <AppShell activeView={view} onNavigate={navigatePrimary}>
          {/* Companion home */}
          {view === 'grid' && (
            <CompanionGrid
              onOpenCompanion={openCompanion}
              onResumeThread={resumeThread}
              onAddCompanion={handleAddCompanion}
            />
          )}

          {/* Thread List — scoped to the active companion */}
          {view === 'threads' && (
            <ThreadList
              companionName={companionName}
              companionAvatar={companionAvatar}
              onSelectThread={openThread}
              onNewThread={openNewThread}
              onOpenSettings={() => navigatePrimary('settings')}
              onOpenTools={openChatTools}
              onSwitchCompanion={handleSwitchCompanion}
              onBackToGrid={goToGrid}
              activeCompanionId={activeCompanionId()}
            />
          )}

          {/* Settings and technical controls remain in their existing screen. */}
          {view === 'settings' && (
            <SettingsErrorBoundary onBack={goBack}>
              <Settings onImport={() => setShowImport(true)} onBack={goBack} />
            </SettingsErrorBoundary>
          )}
        </AppShell>
      )}

      {/* Import Wizard */}
      {showImport && (
        <ImportWizard
          onClose={() => { if (chatToolsPanel === 'import') closeChatTool(); else setShowImport(false); }}
          onComplete={() => {
            setShowImport(false);
            setView('threads');
            const backs = completionBackCount(chatToolsPanel);
            if (backs > 0) {
              pendingChatToolsBacks.current = backs;
              window.history.back();
            }
          }}
        />
      )}

      {chatToolsPanel && chatToolsPanel !== 'import' && (
        <ChatToolsSheets panel={chatToolsPanel} onClose={closeChatTool} onOpen={openChatTool} launcherFocus={launcherFocus} />
      )}

      {/* Add Companion Wizard (v1.7) */}
      {showAddCompanion && (
        <AddCompanionWizard
          onComplete={handleAddCompanionComplete}
          onCancel={() => setShowAddCompanion(false)}
        />
      )}
    </div>
    </AppErrorBoundary>
  );
}
