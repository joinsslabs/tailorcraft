/** Shared by the site and the worker. Colours live in index.css under [data-theme]; icons in public/icons. */
export const THEMES = [
  { id: 'night', name: 'Night and yellow', brand: '#17153b', accent: '#ffd34d' },
  { id: 'royal', name: 'Royal blue and lime', brand: '#1d3fbb', accent: '#c9f24b' },
  { id: 'green', name: 'Green and yellow', brand: '#0f3b31', accent: '#f6be1a' },
  { id: 'navy', name: 'Navy and coral', brand: '#14213d', accent: '#ff7a59' },
  { id: 'plum', name: 'Plum and peach', brand: '#3b1746', accent: '#ffb38a' },
  { id: 'ink', name: 'Ink and sky blue', brand: '#15181e', accent: '#5cc8ff' },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];

export const findTheme = (id: unknown) => THEMES.find((t) => t.id === id);
export const themeOrDefault = (id: unknown) => findTheme(id) ?? THEMES[0];
