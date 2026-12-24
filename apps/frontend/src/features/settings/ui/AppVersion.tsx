import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { getVersion } from '@tauri-apps/api/app';
import { createMemo, Errored, Loading } from 'solid-js';

import { logError } from '@/shared/log';

export type AppVersionProps = ComponentProps<'span'>;

export const AppVersion: Component<AppVersionProps> = (props) => {
  const appVersion = createMemo(() => getVersion());

  return (
    <span {...props}>
      Aether{' '}
      <Errored
        fallback={(error) => {
          logError('Failed to read the app version:', error());
          return null;
        }}
      >
        <Loading>{appVersion()}</Loading>
      </Errored>
    </span>
  );
};
