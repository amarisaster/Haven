import { describe, expect, it } from 'vitest';
import {
  completionBackCount,
  isChatToolsBackdrop,
  isChatToolsEscape,
  launcherFocusSelector,
  resolveChatToolsPop,
  type ChatToolsPanel,
} from '../lib/chat-tools-history';

describe('Chats tools history controller', () => {
  it.each<ChatToolsPanel>(['usage', 'profile', 'import'])('backs from %s to launcher, then Chats', (child) => {
    const toLauncher = resolveChatToolsPop(child);
    expect(toLauncher).toEqual({ panel: 'launcher', pendingBacks: 0, continueBack: false, restoreDotsFocus: false });

    const toChats = resolveChatToolsPop(toLauncher.panel);
    expect(toChats).toEqual({ panel: null, pendingBacks: 0, continueBack: false, restoreDotsFocus: true });
  });

  it('unwinds import completion one entry at a time without stale panel state', () => {
    expect(completionBackCount('import')).toBe(2);
    const firstPop = resolveChatToolsPop('import', completionBackCount('import'));
    expect(firstPop).toEqual({ panel: 'import', pendingBacks: 1, continueBack: true, restoreDotsFocus: false });

    const secondPop = resolveChatToolsPop(firstPop.panel, firstPop.pendingBacks);
    expect(secondPop).toEqual({ panel: null, pendingBacks: 0, continueBack: false, restoreDotsFocus: true });
    expect(completionBackCount(null)).toBe(0);
  });

  it('recognizes Escape and backdrop-only dismissal', () => {
    expect(isChatToolsEscape('Escape')).toBe(true);
    expect(isChatToolsEscape('Enter')).toBe(false);
    const backdrop = {} as EventTarget;
    const child = {} as EventTarget;
    expect(isChatToolsBackdrop(backdrop, backdrop)).toBe(true);
    expect(isChatToolsBackdrop(child, backdrop)).toBe(false);
  });

  it('restores focus to the launcher action that opened a child', () => {
    expect(launcherFocusSelector('usage')).toBe('[data-chat-tool="usage"]');
    expect(launcherFocusSelector('profile')).toBe('[data-chat-tool="profile"]');
    expect(launcherFocusSelector('import')).toBe('[data-chat-tool="import"]');
    expect(launcherFocusSelector(null)).toBeNull();
  });
});
