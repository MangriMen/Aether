import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { createThemeContext } from '../lib/createThemeContext';
import { ThemeContext } from '../model/themeContext';

export type ThemeProviderProps = {
  themeStateKey: string;
  themeAttribute: string;
  disableAnimationsAttribute: string;
  transparencyProperty: string;
  children: JSX.Element;
};

export const ThemeProvider: Component<ThemeProviderProps> = (props) => {
  const others = omit(
    props,
    'themeStateKey',
    'themeAttribute',
    'disableAnimationsAttribute',
    'transparencyProperty',
  );

  const context = createThemeContext(
    () => props.themeStateKey,
    () => props.themeAttribute,
    () => props.disableAnimationsAttribute,
    () => props.transparencyProperty,
  );

  return <ThemeContext.Provider value={context} {...others} />;
};
