import { KB_THEME_ATTRIBUTE, THEME_ATTRIBUTE } from './themeConstants';
import { setThemeToDocument } from './themeDom';

export const setFallbackAttributes = () => {
  // A theme already on the page is the user's own: it stays.
  if (
    typeof document === 'undefined' ||
    document.documentElement.hasAttribute(THEME_ATTRIBUTE)
  ) {
    return;
  }

  const theme: 'light' | 'dark' = 'dark';

  setThemeToDocument(THEME_ATTRIBUTE, theme);
  document.documentElement.setAttribute(KB_THEME_ATTRIBUTE, theme);
  document.documentElement.style.colorScheme = theme;
};
