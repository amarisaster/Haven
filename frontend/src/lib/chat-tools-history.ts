export type ChatToolsPanel = 'launcher' | 'chat' | 'import' | 'usage' | 'profile';
export type ChatToolsChild = Exclude<ChatToolsPanel, 'launcher'>;

export interface ChatToolsPopTransition {
  panel: ChatToolsPanel | null;
  pendingBacks: number;
  continueBack: boolean;
  restoreDotsFocus: boolean;
}

export function resolveChatToolsPop(
  panel: ChatToolsPanel | null,
  pendingBacks = 0,
): ChatToolsPopTransition {
  if (pendingBacks > 0) {
    const remaining = pendingBacks - 1;
    return {
      panel: remaining === 0 ? null : panel,
      pendingBacks: remaining,
      continueBack: remaining > 0,
      restoreDotsFocus: remaining === 0,
    };
  }
  if (panel === 'chat' || panel === 'import' || panel === 'usage' || panel === 'profile') {
    return { panel: 'launcher', pendingBacks: 0, continueBack: false, restoreDotsFocus: false };
  }
  if (panel === 'launcher') {
    return { panel: null, pendingBacks: 0, continueBack: false, restoreDotsFocus: true };
  }
  return { panel: null, pendingBacks: 0, continueBack: false, restoreDotsFocus: false };
}

export function completionBackCount(panel: ChatToolsPanel | null): number {
  return panel === 'import' ? 2 : panel === 'launcher' ? 1 : 0;
}

export function isChatToolsEscape(key: string): boolean { return key === 'Escape'; }
export function isChatToolsBackdrop(target: EventTarget | null, currentTarget: EventTarget | null): boolean {
  return target === currentTarget;
}

export function launcherFocusSelector(panel: ChatToolsChild | null): string | null {
  return panel ? `[data-chat-tool="${panel}"]` : null;
}
