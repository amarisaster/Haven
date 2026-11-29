import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Avatar from '../components/ui/Avatar';
import IconButton from '../components/ui/IconButton';
import Surface from '../components/ui/Surface';
import {
  emitHavenClassicCssVariables,
  installHavenClassicCssVariables,
} from '../design-system/emit-css-vars';

describe('Haven Classic tokens', () => {
  it('emits semantic variables and legacy aliases', () => {
    const variables = emitHavenClassicCssVariables();

    expect(variables['--haven-color-canvas']).toBe('#0c0a09');
    expect(variables['--haven-color-surface-raised']).toBe('#292524');
    expect(variables['--haven-bg']).toBe('var(--haven-color-canvas)');
    expect(variables['--haven-card']).toBe('var(--haven-color-surface-raised)');
    expect(variables['--haven-text-muted']).toBe('var(--haven-color-text-muted)');
  });

  it('installs every emitted variable on the provided style target', () => {
    const installed = new Map<string, string>();
    installHavenClassicCssVariables({
      setProperty: (name, value) => { installed.set(name, value ?? ''); },
    });

    expect(installed).toEqual(new Map(Object.entries(emitHavenClassicCssVariables())));
  });
});

describe('Haven Classic primitives', () => {
  it('renders a selected interactive Surface as a native button', () => {
    const markup = renderToStaticMarkup(
      <Surface as="button" interactable selected>Open</Surface>,
    );

    expect(markup).toContain('<button');
    expect(markup).toContain('type="button"');
    expect(markup).toContain('data-selected="true"');
    expect(markup).toContain('aria-pressed="true"');
    expect(markup).toContain('haven-surface--interactable');
  });

  it('gives Avatar an accessible name and resilient fallback initial', () => {
    const markup = renderToStaticMarkup(<Avatar name="  Élan" />);

    expect(markup).toContain('role="img"');
    expect(markup).toContain('aria-label="  Élan"');
    expect(markup).toContain('>É</span>');
  });

  it('requires a labelled, titled native IconButton', () => {
    const markup = renderToStaticMarkup(<IconButton label="Settings">⚙</IconButton>);

    expect(markup).toContain('aria-label="Settings"');
    expect(markup).toContain('title="Settings"');
    expect(markup).toContain('type="button"');
    expect(markup).toContain('haven-icon-button');
  });
});
