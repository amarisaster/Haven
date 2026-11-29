import {
  havenClassicTokens,
  legacyHavenAliases,
  type HavenClassicTokenName,
} from './tokens';

export type CssVariableTarget = Pick<CSSStyleDeclaration, 'setProperty'>;

export function havenTokenVariable(name: HavenClassicTokenName): `--haven-${HavenClassicTokenName}` {
  return `--haven-${name}`;
}

export function emitHavenClassicCssVariables(): Record<string, string> {
  const variables: Record<string, string> = {};

  for (const [name, value] of Object.entries(havenClassicTokens)) {
    variables[havenTokenVariable(name as HavenClassicTokenName)] = value;
  }

  for (const [legacyName, semanticName] of Object.entries(legacyHavenAliases)) {
    variables[legacyName] = `var(${semanticName})`;
  }

  return variables;
}

export function installHavenClassicCssVariables(target: CssVariableTarget): void {
  for (const [name, value] of Object.entries(emitHavenClassicCssVariables())) {
    target.setProperty(name, value);
  }
}

