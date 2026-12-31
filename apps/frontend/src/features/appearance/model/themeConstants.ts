import { INSTALL_STYLES } from './installStyle';
import { ISLAND_MOTIONS } from './islandMotion';
import { type ThemeConfig } from './theme';
import { type ThemeContextValue } from './themeContext';
import { UI_FONTS } from './uiFont';

export const THEME_ATTRIBUTE = 'data-theme';
export const TRANSPARENCY_PROPERTY = '--transparency';
export const FONT_SANS_PROPERTY = '--font-sans';
export const KB_THEME_ATTRIBUTE = 'data-kb-theme';

export const THEME_STATE_LS_KEY = 'theme-state';

export const COLOR_MODE_CHANGE_THROTTLE_DELAY = 200;

const DEFAULT_THEME: ThemeConfig = 'aether-dark';
const DEFAULT_LIGHT_THEME = 'light';
const DEFAULT_DARK_THEME = 'dark';

export const DEFAULT_THEME_CONTEXT_VALUE: ThemeContextValue = {
  theme: DEFAULT_THEME,
  rawTheme: DEFAULT_THEME,
  lightTheme: DEFAULT_LIGHT_THEME,
  darkTheme: DEFAULT_DARK_THEME,
  isActualTransparent: false,
  transparency: 1,
  disableAnimations: false,
  prefersReducedMotion: false,
  uiFont: UI_FONTS.System,
  customFontFamily: '',
  islandMotion: ISLAND_MOTIONS.Full,
  isIslandMotionChosen: false,
  installStyle: INSTALL_STYLES.Fall,
  pageFlights: false,
  isPageFlightsStopped: false,
};
