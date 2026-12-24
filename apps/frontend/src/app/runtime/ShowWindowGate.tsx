import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createSignal, onSettled, Show } from 'solid-js';

import { showWindow } from '@/platform/window';
import { logError } from '@/shared/log';

export type ShowWindowGateProps = { children?: JSX.Element };

/** The window starts hidden: shows it, and renders the children once it is shown. */
export const ShowWindowGate: Component<ShowWindowGateProps> = (props) => {
  const [isReady, setIsReady] = createSignal(false);

  const handleShow = async () => {
    try {
      await showWindow();
    } catch (e) {
      logError(e);
    }

    setIsReady(true);
  };

  onSettled(() => {
    void handleShow();
  });

  return <Show when={isReady()}>{props.children}</Show>;
};
