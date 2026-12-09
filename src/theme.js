export const THEMES = ['system', 'light', 'dark'];

export function normalizeTheme(value) {
  return THEMES.includes(value) ? value : 'system';
}

export function nextTheme(value) {
  const current = normalizeTheme(value);
  return THEMES[(THEMES.indexOf(current) + 1) % THEMES.length];
}

export function themeLabel(value) {
  return {
    system: 'Sistema',
    light: 'Claro',
    dark: 'Escuro'
  }[normalizeTheme(value)];
}
