import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import AppShell from '../components/AppShell';
import ChatToolsSheets from '../components/ChatToolsSheets';
import CompanionSwitcher from '../components/CompanionSwitcher';
import QuickResumeCard from '../components/QuickResumeCard';
import { greetingForHour, isCurrentResumeRequest, selectLatestThread } from '../lib/home';
import type { Companion, Thread } from '../lib/types';
import {
  LEGACY_HOME_NAME_STORAGE_KEY,
  readCanonicalUserName,
  USER_NAME_STORAGE_KEY,
  type UserNameStorage,
} from '../lib/user-name';

const homeSource = readFileSync(new URL('../components/CompanionGrid.tsx', import.meta.url), 'utf8');
const bottomNavSource = readFileSync(new URL('../components/BottomNav.tsx', import.meta.url), 'utf8');
const threadsSource = readFileSync(new URL('../components/ThreadList.tsx', import.meta.url), 'utf8');
const companionSwitcherSource = readFileSync(new URL('../components/CompanionSwitcher.tsx', import.meta.url), 'utf8');
const chatToolsSource = readFileSync(new URL('../components/ChatToolsSheets.tsx', import.meta.url), 'utf8');
const historySource = readFileSync(new URL('../lib/chat-tools-history.ts', import.meta.url), 'utf8');
const appSource = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
const importWizardSource = readFileSync(new URL('../components/ImportWizard.tsx', import.meta.url), 'utf8');
const setupWizardSource = readFileSync(new URL('../components/SetupWizard.tsx', import.meta.url), 'utf8');
const modelSelectorSource = readFileSync(new URL('../components/ModelSelector.tsx', import.meta.url), 'utf8');
const settingsSource = readFileSync(new URL('../pages/Settings.tsx', import.meta.url), 'utf8');
const shellCss = readFileSync(new URL('../haven-classic.css', import.meta.url), 'utf8');
const mobileDensityCss = shellCss.slice(
  shellCss.indexOf('@media (max-width: 619px)'),
  shellCss.indexOf('@media (min-width: 620px)'),
);

class MemoryNameStorage implements UserNameStorage {
  readonly values = new Map<string, string>();
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  setItem(key: string, value: string): void { this.values.set(key, value); }
  removeItem(key: string): void { this.values.delete(key); }
}

const companion: Companion = {
  id: 7,
  name: 'Aster',
  avatar_url: null,
  created_at: '2026-01-01T00:00:00Z',
};

const olderThread: Thread = {
  id: 'older',
  title: 'Old plans',
  created_at: '2026-01-01T00:00:00Z',
  last_message_at: '2026-02-01T00:00:00Z',
};

const privateThread: Thread = {
  id: 'private',
  title: 'Quiet room',
  created_at: '2026-01-02T00:00:00Z',
  last_message_at: '2026-03-01T00:00:00Z',
  ephemeral: 1,
};

describe('visible app shell', () => {
  it('renders persistent, labelled Home, Chats, and Settings navigation', () => {
    const markup = renderToStaticMarkup(
      <AppShell activeView="threads" onNavigate={() => {}}><main>Chats screen</main></AppShell>,
    );

    expect(markup).toContain('aria-label="Primary navigation"');
    expect(markup).toContain('class="haven-bottom-nav__tray"');
    expect(markup).toContain('>Home</span>');
    expect(markup).toContain('>Chats</span>');
    expect(markup).toContain('>Settings</span>');
    expect(markup).toContain('aria-current="page"');
    expect(markup).toContain('Chats screen');
    expect(bottomNavSource).toContain('M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z');
    expect(bottomNavSource).not.toContain('M12 15.25A3.25');
  });

  it('uses a pointer-safe mobile dock with a transparent outer tray and exact active treatment', () => {
    expect(shellCss).toMatch(/\.haven-bottom-nav\s*{[\s\S]*position:\s*absolute/);
    expect(shellCss).toMatch(/\.haven-bottom-nav\s*{[\s\S]*pointer-events:\s*none/);
    expect(shellCss).toMatch(/\.haven-bottom-nav__tray\s*{[\s\S]*pointer-events:\s*auto/);
    expect(shellCss).toMatch(/--haven-nav-clearance:\s*calc\(var\(--haven-nav-height\) \+ var\(--haven-nav-offset\) \+ 20px \+ env\(safe-area-inset-bottom\)\)/);
    expect(shellCss).toMatch(/\.haven-bottom-nav\s*{[\s\S]*?bottom:\s*calc\(var\(--haven-nav-offset\) \+ env\(safe-area-inset-bottom\)\)/);

    expect(mobileDensityCss).toMatch(/\.haven-app-shell\s*{[\s\S]*--haven-nav-height:\s*48px;[\s\S]*--haven-nav-offset:\s*14px/);
    expect(mobileDensityCss).toMatch(/\.haven-bottom-nav\s*{[\s\S]*right:\s*16px;[\s\S]*bottom:\s*calc\(14px \+ env\(safe-area-inset-bottom\)\);[\s\S]*left:\s*16px/);
    expect(mobileDensityCss).toMatch(/\.haven-bottom-nav__tray\s*{[\s\S]*max-width:\s*512px;[\s\S]*min-height:\s*48px;[\s\S]*padding:\s*2px 8px/);
    expect(mobileDensityCss).toMatch(/\.haven-bottom-nav__tray\s*{[\s\S]*border-color:\s*rgba\(242, 181, 201, 0\.55\);[\s\S]*border-radius:\s*12px;[\s\S]*background:\s*var\(--haven-color-surface\);[\s\S]*box-shadow:\s*none;[\s\S]*backdrop-filter:\s*none;[\s\S]*-webkit-backdrop-filter:\s*none/);
    expect(mobileDensityCss).toMatch(/\.haven-bottom-nav__item\s*{[\s\S]*min-height:\s*44px;[\s\S]*padding:\s*4px;[\s\S]*font-size:\s*12px;[\s\S]*line-height:\s*1\.25;[\s\S]*white-space:\s*nowrap/);
    expect(mobileDensityCss).toMatch(/\.haven-bottom-nav__item svg\s*{\s*width:\s*20px;\s*height:\s*20px/);
    expect(mobileDensityCss).toMatch(/\.haven-bottom-nav__item--active\s*{[\s\S]*border-radius:\s*8px;[\s\S]*background:\s*rgba\(126, 54, 77, 0\.85\);[\s\S]*box-shadow:\s*0 0 6px rgba\(201, 126, 155, 0\.25\)/);
  });

  it('lets mobile pages underlap the dock while each scroll root keeps reachable end clearance', () => {
    expect(mobileDensityCss).toMatch(/\.haven-app-shell__content\s*{\s*padding-bottom:\s*0/);
    expect(shellCss).toMatch(/\.haven-scroll-end-spacer\s*{\s*display:\s*none/);
    expect(mobileDensityCss).toMatch(/\.haven-scroll-end-spacer\s*{[\s\S]*display:\s*block;[\s\S]*height:\s*var\(--haven-nav-clearance\);[\s\S]*flex:\s*0 0 auto/);
    expect(homeSource).toMatch(/<\/div>\s*<div className="haven-scroll-end-spacer" aria-hidden="true" \/>\s*<\/main>/);
    expect(threadsSource).toMatch(/<div className="haven-scroll-end-spacer" aria-hidden="true" \/>\s*<\/div>\s*<\/main>/);
    expect(settingsSource).toMatch(/<div className="haven-scroll-end-spacer" aria-hidden="true" \/>\s*<\/div>\s*\);/);
  });
});

describe('chat list foundation', () => {
  it('removes the redundant Chats toolbar while import lives in the chat tools launcher', () => {
    expect(threadsSource).not.toContain('haven-chat-list__toolbar');
    expect(threadsSource).not.toContain('haven-chat-list__actions');
    expect(threadsSource).not.toContain('haven-chat-list__back');
    expect(threadsSource).not.toContain('aria-label="Back to companions"');
    expect(threadsSource).not.toContain('<span>Chats</span>');
    expect(threadsSource).toContain('onBackToGrid?: () => void');
    expect(threadsSource).not.toContain('haven-chat-list__heading');
    expect(threadsSource).not.toContain('<h1>Conversations</h1>');
    expect(threadsSource).not.toContain('Pick up where you left off.');
    expect(threadsSource).not.toContain('onOpenImport');
    expect(threadsSource).not.toContain('aria-label="Import conversations"');
    // Import Conversations moved to the chat page's tools launcher (2026-11-29).
    expect(settingsSource).not.toContain('onClick={onImport}');
    expect(settingsSource).not.toContain('Import Conversations');
    expect(threadsSource).not.toContain('onClick={onOpenSettings}');
    expect(threadsSource).not.toContain('aria-label="Open settings"');
    expect(bottomNavSource).toContain("{ view: 'grid', label: 'Home'");
    expect(threadsSource).not.toMatch(/online|presence/i);
  });

  it('offers one native new-conversation action beside the real selected companion', () => {
    expect(threadsSource.match(/onClick={onNewThread}/g)).toHaveLength(1);
    expect(threadsSource).toContain('<Avatar name={companionName} url={companionAvatar} size="lg" />');
    expect(threadsSource).toContain('className="haven-chat-list__new" onClick={onNewThread}>+ New</button>');
    expect(threadsSource).not.toContain('New message FAB');
    expect(threadsSource).not.toContain("position: 'fixed'");
  });

  it('keeps thread data truthful without repeated portraits, invented previews, or extra fetches', () => {
    expect(threadsSource.match(/<Avatar/g)).toHaveLength(1);
    expect(threadsSource).toContain("thread.title || 'New conversation'");
    expect(threadsSource).toContain('!!thread.ephemeral');
    expect(threadsSource).toContain('formatTime(thread.last_message_at)');
    expect(threadsSource).toContain('dateTime={thread.last_message_at}');
    expect(threadsSource).not.toContain('Tap to continue');
    expect(threadsSource.match(/getThreads\(\)/g)).toHaveLength(1);
  });

  it('preserves thread actions and makes rows and overflow controls keyboard-safe', () => {
    expect(threadsSource).toContain("role={isEditing ? undefined : 'button'}");
    expect(threadsSource).toContain('tabIndex={isEditing ? -1 : 0}');
    expect(threadsSource).toContain("event.key === 'Enter' || event.key === ' '");
    expect(threadsSource).toContain("event.key === 'Escape'");
    expect(threadsSource).toContain('onBlur={commitEdit}');
    expect(threadsSource).toContain('renameThread(editingId, title)');
    expect(threadsSource).toContain('setThreadEphemeral(thread.id, !thread.ephemeral)');
    expect(threadsSource).toContain('deleteThreadPreservingCompanionWallpaper(id)');
    expect(threadsSource).toContain('aria-haspopup="menu"');
    expect(threadsSource).toContain('aria-expanded={menuOpenId === thread.id}');
    expect(threadsSource).toContain('onKeyDown={(event) => event.stopPropagation()}');
  });

  it('uses the shared avatar for an accessible horizontal companion selector', () => {
    const markup = renderToStaticMarkup(<CompanionSwitcher activeId={7} onSwitch={() => {}} onOpenTools={() => {}} />);
    expect(markup).toContain('aria-label="More tools"');
    expect(markup).toContain('title="More tools"');
    expect(companionSwitcherSource).toContain('className="haven-chat-switcher" role="list"');
    expect(companionSwitcherSource).toContain('aria-label={`Show conversations with ${c.name}`}');
    expect(companionSwitcherSource).toContain('aria-pressed={isActive}');
    expect(companionSwitcherSource).toContain('<Avatar name={c.name} url={c.avatar_url} size="sm" />');
    expect(companionSwitcherSource).toContain('setActiveCompanionId(c.id)');
    expect(companionSwitcherSource).not.toContain('AuthMedia');
    const toolsIndex = companionSwitcherSource.indexOf('className="haven-chat-switcher__tools"');
    const portraitsIndex = companionSwitcherSource.indexOf('{companions.map');
    expect(toolsIndex).toBeGreaterThan(0);
    expect(toolsIndex).toBeLessThan(portraitsIndex);
    expect(companionSwitcherSource).toContain('aria-label="More tools"');
    expect(companionSwitcherSource).toContain('title="More tools"');
    expect(companionSwitcherSource).toContain('className="haven-chat-switcher__tools-icon"');
    expect(companionSwitcherSource).toContain('<circle cx="12" cy="5" r="1.6" />');
    expect(companionSwitcherSource).toContain('<circle cx="12" cy="12" r="1.6" />');
    expect(companionSwitcherSource).toContain('<circle cx="12" cy="19" r="1.6" />');
    expect(companionSwitcherSource).not.toContain('M4 6h16M4 12h16M4 18h16');
    expect(companionSwitcherSource).not.toContain('•••');
    expect(shellCss).toMatch(/\.haven-chat-switcher\s*{[\s\S]*--haven-chat-switcher-gap:\s*8px;[\s\S]*--haven-tools-slot-width:\s*28px;[\s\S]*--haven-tools-hit-extension:\s*8px/);
    // Full-bleed horizontal carousel: the avatar row cancels the header's
    // insets on both sides AND widens by exactly those insets (width:100%
    // alone stops short on the right); the content card keeps its own margins.
    expect(shellCss).toMatch(/\.haven-chat-switcher\s*{[\s\S]*width:\s*calc\(100% \+ 48px\);[\s\S]*margin-left:\s*-24px;[\s\S]*margin-right:\s*-24px;[\s\S]*padding:\s*2px 0 4px var\(--haven-tools-hit-extension\)/);
    expect(mobileDensityCss).toMatch(/\.haven-chat-switcher\s*{[^}]*width:\s*calc\(100% \+ 32px\);[^}]*margin-left:\s*-16px;[^}]*margin-right:\s*-16px/);
    expect(shellCss).toMatch(/\.haven-chat-switcher__tools\s*{[\s\S]*width:\s*var\(--haven-tools-slot-width\);[\s\S]*min-width:\s*var\(--haven-tools-slot-width\);[\s\S]*height:\s*44px;[\s\S]*border:\s*0;[\s\S]*background:\s*transparent/);
    expect(shellCss).toMatch(/\.haven-chat-switcher__tools::before\s*{[\s\S]*right:\s*calc\(-1 \* var\(--haven-tools-hit-extension\)\);[\s\S]*left:\s*calc\(-1 \* var\(--haven-tools-hit-extension\)\)/);
    const toolsSlotWidth = 28;
    const hitExtension = 8;
    const switcherGap = 8;
    expect(toolsSlotWidth + (hitExtension * 2)).toBe(44);
    expect(hitExtension).toBe(switcherGap);
  });

  it('offers Chat, Import, Usage, and Profile in an accessible app-owned sheet', () => {
    const markup = renderToStaticMarkup(<ChatToolsSheets panel="launcher" onClose={() => {}} onOpen={() => {}} launcherFocus={null} />);
    expect(markup).toContain('role="dialog"');
    expect(markup.indexOf('>Chat</button>')).toBeLessThan(markup.indexOf('>Import</button>'));
    expect(markup.indexOf('>Import</button>')).toBeLessThan(markup.indexOf('>Usage</button>'));
    expect(markup.indexOf('>Usage</button>')).toBeLessThan(markup.indexOf('>Profile</button>'));
    expect(chatToolsSource).toContain('role="dialog"');
    expect(chatToolsSource).toContain('aria-modal="true"');
    expect(chatToolsSource).toContain("onOpen('chat')");
    expect(chatToolsSource).toContain("onOpen('import')");
    expect(chatToolsSource).toContain("onOpen('usage')");
    expect(chatToolsSource).toContain("onOpen('profile')");
    expect(chatToolsSource).toContain('isChatToolsEscape(event.key)');
    expect(chatToolsSource).toContain('isChatToolsBackdrop(event.target, event.currentTarget)');
    expect(shellCss).toMatch(/\.haven-tools-sheet\s*{[\s\S]*env\(safe-area-inset-bottom\)/);
    // Chat look-and-feel moved from the Settings page (2026-11-29): the shared
    // component renders only in the launcher sheet now.
    expect(markup.indexOf('>Chat</button>')).toBeGreaterThanOrEqual(0);
    expect(historySource).toContain("'launcher' | 'chat' | 'import' | 'usage' | 'profile'");
    expect(settingsSource).toContain('export function ChatSection');
    expect(settingsSource).not.toContain('<ChatSection sectionStyle={sectionStyle}');
    expect(chatToolsSource).toContain('<ChatSection sectionStyle={sectionStyle}');
  });

  it('reuses Settings usage and profile sections without duplicate data paths', () => {
    // Components stay exported from Settings for the chat tools sheets; the
    // Settings page itself no longer renders them (2026-11-29 dedupe).
    expect(settingsSource).toContain('export function UsageSection');
    expect(settingsSource).toContain('export function ProfileSection');
    expect(settingsSource).not.toContain('<UsageSection sectionStyle={sectionStyle}');
    expect(settingsSource).not.toContain('<ProfileSection sectionStyle={sectionStyle}');
    expect(chatToolsSource).toContain("import { ChatSection, ProfileSection, UsageSection } from '../pages/Settings'");
    expect(chatToolsSource).toContain('<UsageSection sectionStyle={sectionStyle}');
    expect(chatToolsSource).toContain('<ProfileSection sectionStyle={sectionStyle}');
    expect(settingsSource.match(/\/api\/usage/g)).toHaveLength(1);
    expect(settingsSource.match(/getUserStatus\(\)/g)).toHaveLength(1);
    expect(settingsSource.match(/setUserStatus\(/g)).toHaveLength(1);
  });

  it('uses the existing App history listener for launcher and child back stacking', () => {
    expect(appSource.match(/addEventListener\('popstate'/g)).toHaveLength(1);
    expect(appSource).toContain('resolveChatToolsPop(chatToolsPanel, pendingChatToolsBacks.current)');
    expect(appSource).toContain("window.history.pushState({ utility: 'launcher' }");
    expect(appSource).toContain('window.history.pushState({ utility: panel }');
    expect(appSource).toContain('chatToolsOpener.current?.focus()');
    expect(appSource).toContain('<ImportWizard');
    expect(appSource).not.toContain('window.history.go(-2)');
    expect(appSource).toContain('pendingChatToolsBacks.current = backs');
    expect(chatToolsSource).toContain('launcherFocusSelector(launcherFocus)');
    expect(importWizardSource).toContain('role="dialog"');
    expect(importWizardSource).toContain('aria-modal="true"');
    expect(importWizardSource).toContain("event.key === 'Escape'");
  });

  it('centralizes responsive chat presentation while retaining the shared scroll clearance', () => {
    expect(shellCss).toMatch(/\.haven-chat-list__header\s*{[\s\S]*max-width:\s*960px;[\s\S]*padding:\s*8px 24px;[\s\S]*gap:\s*6px/);
    expect(shellCss).not.toContain('.haven-chat-list__toolbar');
    expect(shellCss).not.toContain('.haven-chat-list__actions');
    expect(shellCss).toMatch(/\.haven-chat-list__scroll\s*{[\s\S]*overflow-y:\s*auto/);
    expect(shellCss).toMatch(/\.haven-chat-thread\s*{[\s\S]*min-height:\s*76px/);
    expect(shellCss).toMatch(/\.haven-chat-thread__more\s*{[\s\S]*width:\s*44px;[\s\S]*height:\s*44px/);
    expect(mobileDensityCss).toMatch(/\.haven-chat-list__header\s*{[\s\S]*padding:\s*4px 16px 6px;[\s\S]*gap:\s*4px/);
    expect(mobileDensityCss).toMatch(/\.haven-chat-switcher\s*{\s*width:\s*calc\(100% \+ 32px\);\s*margin-left:\s*-16px;\s*margin-right:\s*-16px;\s*padding:\s*0 0 0 var\(--haven-tools-hit-extension\)/);
    expect(mobileDensityCss).toMatch(/\.haven-chat-list__summary\s*{[^}]*min-height:\s*68px;[^}]*padding:\s*8px 10px/);
    expect(threadsSource).toContain('<div className="haven-scroll-end-spacer" aria-hidden="true" />');
  });
});

describe('Settings presentation', () => {
  it('uses a scoped Haven canvas, header, and token-backed card treatment', () => {
    expect(settingsSource).toContain('className="haven-settings hide-scrollbar"');
    expect(settingsSource).toContain('className="haven-settings__header"');
    expect(settingsSource).not.toContain('haven-settings__back');
    expect(settingsSource).not.toContain('Back to chat');
    expect(settingsSource).not.toContain('haven-settings__eyebrow');
    expect(settingsSource).not.toContain('>Your Haven</p>');
    expect(settingsSource).toContain('className="haven-settings__title"');
    expect(settingsSource).toContain('<h1 className="haven-settings__title">Settings</h1>');
    expect(settingsSource).toContain('className="haven-settings__card"');
    expect(settingsSource.match(/const sectionStyle(?:: React\.CSSProperties)? = \{\};/g)).toHaveLength(2);
    expect(settingsSource).not.toContain("padding: 'var(--haven-settings-card-padding)'");
    expect(shellCss).toMatch(/\.haven-settings\s*{[\s\S]*height:\s*100%;[\s\S]*max-width:\s*760px;[\s\S]*overflow-y:\s*auto;[\s\S]*var\(--haven-color-accent-wash\)[\s\S]*var\(--haven-color-canvas\)/);
    expect(shellCss).toMatch(/\.haven-settings__header::after\s*{[\s\S]*background:\s*var\(--haven-color-accent\)/);
    expect(shellCss).toMatch(/\.haven-settings__title\s*{[\s\S]*font-family:\s*Georgia,[\s\S]*font-size:\s*clamp\(34px, 6vw, 46px\)/);
    const settingsCardRule = shellCss.match(/\.haven-settings__card\s*{[^}]*}/)?.[0] ?? '';
    expect(settingsCardRule).toContain('border: 1px solid var(--haven-color-border-strong)');
    expect(settingsCardRule).not.toContain('border-left');
    expect(settingsCardRule).toContain('var(--haven-color-surface-raised)');
    expect(settingsCardRule).toContain('box-shadow: 0 14px 34px');
    expect(shellCss).toMatch(/\.haven-settings \.haven-settings__card h3::after\s*{[\s\S]*var\(--haven-color-accent\)/);
  });

  it('keeps Settings controls touch accessible with a visible keyboard focus state', () => {
    expect(shellCss).toMatch(/\.haven-settings button\s*{[\s\S]*min-height:\s*44px;[\s\S]*background:\s*var\(--haven-color-accent\)/);
    expect(shellCss).toMatch(/\.haven-settings select,[\s\S]*\.haven-settings input:not\(\[type='checkbox'\]\)[\s\S]*{[\s\S]*min-height:\s*44px;[\s\S]*border:\s*1px solid var\(--haven-color-border-strong\) !important;[\s\S]*background:\s*var\(--haven-color-surface\) !important/);
    expect(shellCss).toMatch(/\.haven-settings input\[type='color'\]\s*{[\s\S]*min-width:\s*44px;[\s\S]*width:\s*44px/);
    expect(shellCss).toMatch(/\.haven-settings :is\(button, a, input, select, textarea\):focus-visible\s*{[\s\S]*var\(--haven-focus-ring\)/);
  });

  it('keeps media delete actions compact without shrinking their touch targets', () => {
    expect(settingsSource.match(/className="haven-settings__media-delete"/g)).toHaveLength(2);
    expect(settingsSource).toContain('onClick={() => deleteMedia(e.id)}');
    expect(settingsSource).toContain('onClick={() => deleteMedia(s.id)}');
    expect(settingsSource).toContain('aria-label={`Delete emoji ${e.name}`}');
    expect(settingsSource).toContain('aria-label={`Delete sticker ${s.name}`}');
    expect(shellCss).toMatch(/\.haven-settings \.haven-settings__media-delete\s*{[\s\S]*width:\s*44px;[\s\S]*height:\s*44px;[\s\S]*padding:\s*0;[\s\S]*border:\s*0;[\s\S]*background:\s*transparent/);
    expect(shellCss).toMatch(/\.haven-settings \.haven-settings__media-delete::before\s*{[\s\S]*content:\s*'×';[\s\S]*top:\s*-16px;[\s\S]*right:\s*-16px;[\s\S]*width:\s*20px;[\s\S]*height:\s*20px;[\s\S]*background:\s*var\(--haven-color-danger\);[\s\S]*pointer-events:\s*none/);
  });

  it('tightens spacing without collapsing the mobile card hierarchy', () => {
    expect(mobileDensityCss).toMatch(/\.haven-settings\s*{[\s\S]*--haven-settings-card-padding:\s*17px;[\s\S]*--haven-settings-card-gap:\s*14px;[\s\S]*padding:\s*12px 16px 28px/);
    expect(mobileDensityCss).toMatch(/\.haven-settings__header\s*{[\s\S]*margin-bottom:\s*20px;[\s\S]*padding:\s*0 2px 16px/);
    expect(mobileDensityCss).toMatch(/\.haven-settings__card\s*{[\s\S]*margin-right:\s*-3px;[\s\S]*margin-left:\s*-3px;[\s\S]*border-radius:\s*14px;[\s\S]*box-shadow:\s*0 11px 26px/);
  });

  it('saves NanoGPT as a first-class server-side provider in Settings and setup', () => {
    expect(settingsSource).toContain('<label style={labelStyle}>NanoGPT API Key</label>');
    expect(settingsSource).toContain("await updateSettings({ nanogpt_key: key, provider: 'nanogpt' })");
    expect(settingsSource).toContain("p === 'NanoGPT' ? 'nanogpt' : 'custom'");
    expect(settingsSource).toContain("nanogpt: s.nanogpt_enabled !== 'false'");
    expect(settingsSource).not.toMatch(/localStorage\.(?:setItem|getItem)\([^\n]*nanogpt/i);

    expect(setupWizardSource).toContain("useState<'auto' | 'nanogpt'>('auto')");
    expect(setupWizardSource).toContain('<option value="nanogpt">NanoGPT</option>');
    expect(setupWizardSource).toContain("if (apiProvider === 'nanogpt')");
    expect(setupWizardSource).toContain('settings.nanogpt_key = key');
    expect(setupWizardSource).toContain("settings.provider = 'nanogpt'");
    const nanogptSaveStart = setupWizardSource.indexOf("if (apiProvider === 'nanogpt')");
    const nanogptSaveEnd = setupWizardSource.indexOf('} else if', nanogptSaveStart);
    expect(setupWizardSource.slice(nanogptSaveStart, nanogptSaveEnd)).not.toContain('custom_base_url');
    expect(setupWizardSource).not.toMatch(/localStorage\.(?:setItem|getItem)\([^\n]*nanogpt/i);
    expect(modelSelectorSource).toContain("nanogpt: '🤖'");
    expect(modelSelectorSource).toContain('onModelChange(m.id, m.provider)');
  });
});

describe('home greeting and quick resume', () => {
  it('uses time-based copy, the configured name, and a neutral fallback', () => {
    expect(greetingForHour(7, 'Avery')).toBe('Good morning, Avery.');
    expect(greetingForHour(14, '')).toBe('Good afternoon.');
    expect(greetingForHour(22, '  ')).toBe('Good evening.');
  });

  it('migrates the legacy home name once into the canonical synced key', () => {
    const storage = new MemoryNameStorage();
    storage.values.set(LEGACY_HOME_NAME_STORAGE_KEY, '  Avery  ');

    expect(readCanonicalUserName(storage)).toBe('Avery');
    expect(storage.values.get(USER_NAME_STORAGE_KEY)).toBe('Avery');
    expect(storage.values.has(LEGACY_HOME_NAME_STORAGE_KEY)).toBe(false);

    storage.values.set(LEGACY_HOME_NAME_STORAGE_KEY, 'Legacy duplicate');
    expect(readCanonicalUserName(storage)).toBe('Avery');
    expect(storage.values.has(LEGACY_HOME_NAME_STORAGE_KEY)).toBe(false);
  });

  it('selects only the latest thread metadata', () => {
    expect(selectLatestThread([olderThread, privateThread])?.id).toBe('private');
    expect(selectLatestThread([])).toBeNull();
  });

  it('rejects stale results after a companion or request change', () => {
    expect(isCurrentResumeRequest(7, 7, 3, 3)).toBe(true);
    expect(isCurrentResumeRequest(7, 8, 3, 3)).toBe(false);
    expect(isCurrentResumeRequest(7, 7, 2, 3)).toBe(false);
  });

  it('renders an honest empty state without invented activity', () => {
    const markup = renderToStaticMarkup(
      <QuickResumeCard companion={companion} state={{ status: 'empty' }} onResume={() => {}} />,
    );

    expect(markup).toContain('No conversations yet');
    expect(markup).toContain('Choose a companion to start one.');
    expect(markup).not.toContain('Quiet room');
  });

  it('shows the private indicator using thread metadata', () => {
    const markup = renderToStaticMarkup(
      <QuickResumeCard companion={companion} state={{ status: 'ready', thread: privateThread }} onResume={() => {}} />,
    );

    expect(markup).toContain('Continue with Aster');
    expect(markup).toContain('Quiet room');
    expect(markup).toContain('Private');
  });

  it('does not claim privacy when the thread metadata does not', () => {
    const markup = renderToStaticMarkup(
      <QuickResumeCard companion={companion} state={{ status: 'ready', thread: olderThread }} onResume={() => {}} />,
    );

    expect(markup).toContain('Old plans');
    expect(markup).not.toContain('Private');
  });

  it('degrades to a quiet error state without fake resume content', () => {
    const markup = renderToStaticMarkup(
      <QuickResumeCard companion={companion} state={{ status: 'error' }} onResume={() => {}} />,
    );

    expect(markup).toContain('Recent chat unavailable');
    expect(markup).toContain('open a companion below');
    expect(markup).not.toContain('Quiet room');
  });

  it('keeps the agreed clean header and does not restore home editing or fake household copy', () => {
    expect(homeSource).toContain('haven-home__brand">HAVEN');
    expect(homeSource).not.toContain('haven-home__mark');
    expect(homeSource).not.toContain('Private space');
    expect(homeSource).not.toContain('Customize greeting');
    expect(homeSource).not.toContain('haven-home-display-name');
    expect(homeSource).not.toMatch(/house is awake|all sparks|keeping watch|saved you the/i);
    expect(shellCss).not.toContain('.haven-home__brand::after');
    expect(homeSource).not.toContain('Welcome home');
  });

  it('uses the compact mobile density contract without a forced welcome height', () => {
    expect(mobileDensityCss).toMatch(/\.haven-home\s*{[\s\S]*--haven-home-resume-padding:\s*14px;[\s\S]*--haven-home-card-padding:\s*10px;[\s\S]*--haven-home-avatar-size:\s*48px;[\s\S]*padding:\s*12px 16px 24px/);
    expect(mobileDensityCss).toMatch(/\.haven-home__header\s*{\s*margin-bottom:\s*12px/);
    expect(mobileDensityCss).toMatch(/\.haven-home__brand-row\s*{\s*min-height:\s*18px/);
    expect(mobileDensityCss).toMatch(/\.haven-home__welcome\s*{[\s\S]*?min-height:\s*0;[\s\S]*?margin-top:\s*0;[\s\S]*?padding:\s*4px 0 8px/);
    expect(mobileDensityCss).toMatch(/\.haven-home__title\s*{[^}]*font-size:\s*clamp\(28px, 7\.5vw, 34px\)/);
    expect(mobileDensityCss).toMatch(/\.haven-home__section-heading h2\s*{[^}]*font-size:\s*clamp\(21px, 5\.8vw, 25px\)/);
    expect(mobileDensityCss).toMatch(/\.haven-home__section \+ \.haven-home__section\s*{\s*margin-top:\s*20px/);
    expect(mobileDensityCss).toMatch(/\.haven-resume\s*{\s*min-height:\s*104px/);
    expect(shellCss).toMatch(/\.haven-resume\s*{[\s\S]*padding:\s*var\(--haven-home-resume-padding\);[\s\S]*gap:\s*var\(--haven-home-resume-gap\);[\s\S]*border-radius:\s*var\(--haven-home-resume-radius\)/);
    expect(shellCss).toMatch(/\.haven-resume \.haven-avatar\s*{[\s\S]*width:\s*var\(--haven-home-resume-avatar-size\);[\s\S]*height:\s*var\(--haven-home-resume-avatar-size\)/);
    expect(mobileDensityCss).toMatch(/\.haven-resume__title\s*{[^}]*font-size:\s*clamp\(16px, 4\.3vw, 19px\)/);
    expect(mobileDensityCss).toMatch(/\.haven-home__companion,\s*\n\s*\.haven-home__add\s*{[\s\S]*?min-height:\s*128px/);
    expect(shellCss).toMatch(/\.haven-home__companion,\s*\n\.haven-home__add\s*{[\s\S]*padding:\s*var\(--haven-home-card-padding\);[\s\S]*gap:\s*var\(--haven-home-card-gap\);[\s\S]*border-radius:\s*var\(--haven-home-card-radius\)/);
    expect(shellCss).toMatch(/\.haven-home__companion-portrait\s*{[\s\S]*border-radius:\s*var\(--haven-home-portrait-radius\)/);
    expect(shellCss).toMatch(/\.haven-home__companion \.haven-avatar\s*{[\s\S]*width:\s*var\(--haven-home-avatar-size\);[\s\S]*height:\s*var\(--haven-home-avatar-size\);[\s\S]*border-radius:\s*var\(--haven-home-avatar-radius\)/);
    expect(mobileDensityCss).toMatch(/\.haven-home__companion-copy\s*{\s*gap:\s*3px/);
    expect(shellCss).toMatch(/\.haven-home__add-icon\s*{[\s\S]*width:\s*var\(--haven-home-add-size\);[\s\S]*height:\s*var\(--haven-home-add-size\);[\s\S]*border-radius:\s*var\(--haven-home-add-radius\)/);
    expect(mobileDensityCss).toMatch(/\.haven-home__add-icon\s*{\s*font-size:\s*22px/);
  });

  it('uses a single accessible edit control and removes redundant home copy', () => {
    expect(homeSource).toContain('<p id="resume-heading" className="haven-home__eyebrow">Pick up where you left off</p>');
    expect(homeSource).not.toContain('<h2 id="resume-heading"');
    expect(homeSource).not.toContain('Quick resume</h2>');
    expect(homeSource).not.toContain('Open conversations');
    expect(homeSource).toContain('{companions.length} total');
    expect(homeSource).toContain('aria-pressed={arranging}');
    expect(homeSource).toContain("{arranging ? 'Done' : 'Edit'}");
    expect(homeSource).toContain('onClick={toggleArranging}');
    expect(homeSource).toContain('disabled={arranging}');
    expect(homeSource).toContain('onClick={onAddCompanion}');
    expect(homeSource).not.toContain('haven-home__arrange-bar');
    expect(shellCss).toMatch(/\.haven-home__edit\s*{[\s\S]*min-width:\s*44px;[\s\S]*min-height:\s*44px/);
    expect(shellCss).toMatch(/\.haven-home__section-heading\s*{[^}]*flex-wrap:\s*wrap/);

    const countRule = shellCss.match(/\.haven-home__count\s*{[^}]*}/)?.[0] ?? '';
    expect(countRule).toContain('font-size: 11px');
    expect(countRule).not.toMatch(/background|border|border-radius|min-width|height/);
  });

  it('provides long-press pointer arranging, card-level keyboard reordering, status, and click suppression', () => {
    expect(homeSource).toContain('setPointerCapture');
    expect(homeSource).toContain('onPointerCancel');
    expect(homeSource).toContain('onLostPointerCapture');
    expect(homeSource).toContain('clearLongPressTimer');
    expect(homeSource).toContain('suppressClick.current');
    expect(homeSource).toContain('aria-live="polite"');
    expect(homeSource).toContain('role="button"');
    expect(homeSource).toContain('tabIndex={0}');
    expect(homeSource).toContain('aria-label={`${companion.name}, position ${index + 1} of ${companions.length}`}');
    expect(homeSource).toContain('aria-describedby="companion-arrange-instructions"');
    expect(homeSource).toContain('onKeyDown={(event) => handleArrangeKeyDown(companion.id, index, event)}');
    expect(homeSource).toContain("event.key !== 'ArrowUp' && event.key !== 'ArrowDown'");
    expect(homeSource).toContain('event.preventDefault()');
    expect(homeSource).toContain('if (targetIndex < 0 || targetIndex >= companions.length) return');
    expect(homeSource).toContain('id="companion-arrange-instructions"');
    expect(homeSource).toContain('Arrow Up and Arrow Down');
    expect(homeSource).not.toMatch(/Move earlier|Move later|haven-home__move-control/);
    expect(shellCss).not.toMatch(/haven-home__move-control|haven-home__move-controls/);
    expect(homeSource).toContain("{arranging ? 'Done' : 'Edit'}");
    expect(shellCss).toMatch(/\.haven-home__companion--arranging:focus-visible\s*{\s*outline:\s*3px solid var\(--haven-focus-ring\)/);
    expect(shellCss).toMatch(/\.haven-home__arrange-instructions,[\s\S]*\.haven-home__arrange-status\s*{[\s\S]*position:\s*absolute;[\s\S]*width:\s*1px/);
    expect(shellCss).toMatch(/\.haven-home__companion,[\s\S]*?touch-action:\s*pan-y/);
    expect(shellCss).toMatch(/\.haven-home__companions--arranging \.haven-home__companion\s*{\s*touch-action:\s*none/);
  });

  it('keeps the Add tile outside the persisted reorderable companion map', () => {
    const companionMapEnd = homeSource.indexOf('className={`haven-home__add');
    expect(companionMapEnd).toBeGreaterThan(0);
    expect(homeSource.slice(companionMapEnd)).not.toContain('data-companion-id');
    expect(homeSource).toContain('disabled={arranging}');
  });

  it('uses a bounded vertical companion grid with a narrow-width fallback', () => {
    expect(shellCss).toMatch(/\.haven-home__companions\s*{[\s\S]*grid-template-columns:\s*repeat\(2,/);
    expect(shellCss).toMatch(/@media \(max-width:\s*350px\)[\s\S]*grid-template-columns:\s*minmax\(0, 1fr\)/);
    expect(shellCss).not.toContain('grid-auto-flow: column');
    expect(shellCss).toMatch(/\.haven-home__companions\s*{[^}]*overflow:\s*visible/);
  });
});
