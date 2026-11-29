export const havenClassicTokens = {
  'color-canvas': '#0c0a09',
  'color-surface': '#1c1917',
  'color-surface-raised': '#292524',
  'color-border': '#3f3f46',
  'color-border-strong': '#57534e',
  'color-accent': '#d4748a',
  'color-accent-soft': '#e8a4b8',
  'color-accent-wash': 'rgba(212, 116, 138, 0.12)',
  'color-text': '#fafaf9',
  'color-text-secondary': '#a8a29e',
  'color-text-muted': '#78716c',
  'color-danger': '#f87171',
  'focus-ring': 'rgba(232, 164, 184, 0.72)',
  'radius-sm': '10px',
  'radius-md': '16px',
  'radius-round': '999px',
  'space-1': '4px',
  'space-2': '8px',
  'space-3': '12px',
  'space-4': '16px',
  'space-5': '20px',
  'space-6': '24px',
  'shadow-card': '0 10px 30px rgba(0, 0, 0, 0.22)',
  'shadow-selected': '0 12px 34px rgba(0, 0, 0, 0.3), 0 0 0 1px rgba(212, 116, 138, 0.25)',
} as const;

export type HavenClassicTokenName = keyof typeof havenClassicTokens;

/** Legacy variables remain aliases so existing screens keep their current theme. */
export const legacyHavenAliases = {
  '--haven-bg': '--haven-color-canvas',
  '--haven-surface': '--haven-color-surface',
  '--haven-card': '--haven-color-surface-raised',
  '--haven-border': '--haven-color-border',
  '--haven-accent': '--haven-color-accent',
  '--haven-accent-soft': '--haven-color-accent-soft',
  '--haven-text': '--haven-color-text',
  '--haven-text-secondary': '--haven-color-text-secondary',
  '--haven-text-muted': '--haven-color-text-muted',
} as const;

