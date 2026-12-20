import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { getVersion } from '@tauri-apps/api/app';
import { createSignal, onSettled } from 'solid-js';

export type AppVersionProps = ComponentProps<'span'>;

export const AppVersion: Component<AppVersionProps> = (props) => {
  const [appVersion, setAppVersion] = createSignal<string>();

  onSettled(() => {
    void getVersion().then(setAppVersion);
  });

  return <span {...props}>Aether {appVersion()}</span>;
};
