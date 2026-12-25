import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';

import { MemoryInput, type MemoryInputProps } from '../MemoryInput';

let dispose: (() => void) | undefined;

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

const renderMemoryInput = (props: MemoryInputProps) => {
  const container = document.createElement('div');
  document.body.append(container);

  dispose = render(
    () => (
      <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
        <MemoryInput {...props} />
      </I18nProvider>
    ),
    container,
  );

  return container.querySelector<HTMLInputElement>('input[type="text"]')!;
};

describe('MemoryInput', () => {
  it.each(['', 'abc', '4G', '4.5', '-1'])(
    'should put the current value back instead of taking %j',
    (text) => {
      const onChange = vi.fn();
      const input = renderMemoryInput({
        value: [2048],
        maxValue: 4096,
        onChange,
      });

      input.value = text;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      flush();
      input.dispatchEvent(new FocusEvent('blur'));
      flush();

      expect(onChange).not.toHaveBeenCalled();
      expect(input.value).toBe('2048');
    },
  );

  it('should show the controlled value when the owner clamps the typed one to it', () => {
    // The owner ignores the typed value, as a clamp to the current maximum does.
    const onChange = vi.fn();
    const input = renderMemoryInput({
      value: [2048],
      minValue: 512,
      maxValue: 2048,
      onChange,
    });

    input.value = '999999';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new FocusEvent('blur'));
    flush();

    expect(onChange).toHaveBeenCalledWith([999999]);
    expect(input.value).toBe('2048');
  });
});
