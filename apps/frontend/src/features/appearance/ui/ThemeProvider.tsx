import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createThemeContext } from '../lib/createThemeContext';
import { ThemeContext } from '../model/themeContext';

export type ThemeProviderProps = {
  children: JSX.Element;
};

export const ThemeProvider: Component<ThemeProviderProps> = (props) => {
  const context = createThemeContext();

  return <ThemeContext value={context} {...props} />;
};
