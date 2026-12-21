import { render } from '@solidjs/web';
import { createSignal, flush } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';

import { UiKitLabelsProvider, useUiKitLabels } from '../UiKitLabels';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

const CloseLabel = () => {
  const labels = useUiKitLabels();

  return <span>{labels.close}</span>;
};

describe('UiKitLabelsProvider', () => {
  it('falls back to the English default for an explicit undefined', () => {
    dispose = render(
      () => (
        <UiKitLabelsProvider labels={{ close: undefined }}>
          <CloseLabel />
        </UiKitLabelsProvider>
      ),
      document.body,
    );
    flush();

    expect(document.body.textContent).toBe('Close');
  });

  it('follows a label given as a getter', () => {
    const [close, setClose] = createSignal<string | undefined>('Закрыть');

    dispose = render(
      () => (
        <UiKitLabelsProvider
          labels={{
            get close() {
              return close();
            },
          }}
        >
          <CloseLabel />
        </UiKitLabelsProvider>
      ),
      document.body,
    );
    flush();

    expect(document.body.textContent).toBe('Закрыть');

    setClose(undefined);
    flush();

    expect(document.body.textContent).toBe('Close');
  });
});
