import { themeOrDefault, type ThemeId } from './themes';

export const currentTheme = (): ThemeId => themeOrDefault(document.documentElement.dataset.theme).id;

export function applyTheme(id: string) {
  const theme = themeOrDefault(id);
  document.documentElement.dataset.theme = theme.id;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.brand);
  document.querySelector('link[type="image/svg+xml"]')?.setAttribute('href', `/icons/${theme.id}.svg`);
  document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute('href', `/icons/${theme.id}.png`);
}
