import { render } from '@solidjs/web';
import { createRoot } from 'solid-js';
import { describe, expect, it } from 'vitest';

import { createRequiredContext } from '../createRequiredContext';

describe('createRequiredContext', () => {
  it('should_throw_the_given_message_when_there_is_no_provider', () => {
    const [, useValue] = createRequiredContext<number>('Missing Provider');

    createRoot((dispose) => {
      expect(() => useValue()).toThrow('Missing Provider');
      dispose();
    });
  });

  it('should_return_a_falsy_value_the_provider_gives', () => {
    const [Context, useValue] =
      createRequiredContext<number>('Missing Provider');
    const Child = () => <>{String(useValue())}</>;
    const container = document.createElement('div');

    const dispose = render(
      () => (
        <Context value={0}>
          <Child />
        </Context>
      ),
      container,
    );

    expect(container.textContent).toBe('0');
    dispose();
  });
});
