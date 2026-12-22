import type { JSX } from '@solidjs/web';

import { render } from '@solidjs/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LoadError } from '../LoadError';

let dispose: (() => void) | undefined;

const mount = (ui: () => JSX.Element) => {
  dispose = render(ui, document.body);
};

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('LoadError', () => {
  it('shows the message as an alert', () => {
    mount(() => <LoadError message='Failed to load' />);

    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      'Failed to load',
    );
  });

  it('has its own message and retry label', () => {
    mount(() => <LoadError onRetry={() => {}} />);

    expect(document.querySelector('p')?.textContent).toBe(
      'Failed to load the data',
    );
    expect(document.querySelector('button')?.textContent).toBe('Retry');
  });

  it('renders no retry button without a handler', () => {
    mount(() => <LoadError message='Failed' retryLabel='Retry' />);

    expect(document.querySelector('button')).toBeNull();
  });

  it('calls the handler when retry is clicked', () => {
    const onRetry = vi.fn();
    mount(() => (
      <LoadError message='Failed' retryLabel='Retry' onRetry={onRetry} />
    ));

    document.querySelector('button')!.click();

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('takes no clicks while retrying', () => {
    const onRetry = vi.fn();
    mount(() => (
      <LoadError
        message='Failed'
        retryLabel='Retry'
        onRetry={onRetry}
        retrying
      />
    ));

    document.querySelector('button')!.click();

    expect(document.querySelector('button')!.disabled).toBe(true);
    expect(onRetry).not.toHaveBeenCalled();
  });
});
