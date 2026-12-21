import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { getVersion } from '@tauri-apps/api/app';
import { createMemo, Errored, Loading } from 'solid-js';

export type AppVersionProps = ComponentProps<'span'>;

export const AppVersion: Component<AppVersionProps> = (props) => {
  const appVersion = createMemo(() => getVersion());

  return (
    <span {...props}>
      Aether{' '}
      <Errored fallback={null}>
        <Loading>{appVersion()}</Loading>
      </Errored>
    </span>
  );
};
