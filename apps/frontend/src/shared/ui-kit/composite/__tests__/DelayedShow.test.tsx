import type { JSX } from '@solidjs/web';

import { render } from '@solidjs/web';
import { createSignal, flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DelayedShow } from '../DelayedShow';

let dispose: (() => void) | undefined;

const mount = (ui: () => JSX.Element) => {
  dispose = render(ui, document.body);
  flush();
};

// Writes and timers queue their updates until the next flush.
const advance = (ms: number) => {
  vi.advanceTimersByTime(ms);
  flush();
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('DelayedShow', () => {
  it('renders children immediately when when is truthy', () => {
    mount(() => (
      <DelayedShow when>
        <span>content</span>
      </DelayedShow>
    ));

    expect(document.querySelector('span')!.textContent).toBe('content');
  });

  it('renders the fallback immediately when when is falsy', () => {
    mount(() => (
      <DelayedShow fallback={<span>fallback</span>} when={false}>
        <span>content</span>
      </DelayedShow>
    ));

    expect(document.querySelector('span')!.textContent).toBe('fallback');
  });

  it('keeps children during the delay after when turns falsy', () => {
    const [when, setWhen] = createSignal(true);

    mount(() => (
      <DelayedShow delay={100} fallback={<span>fallback</span>} when={when()}>
        <span>content</span>
      </DelayedShow>
    ));

    setWhen(false);
    flush();

    expect(document.querySelector('span')!.textContent).toBe('content');

    advance(99);

    expect(document.querySelector('span')!.textContent).toBe('content');
  });

  it('shows the fallback after the delay elapses', () => {
    const [when, setWhen] = createSignal(true);

    mount(() => (
      <DelayedShow delay={100} fallback={<span>fallback</span>} when={when()}>
        <span>content</span>
      </DelayedShow>
    ));

    setWhen(false);
    flush();
    advance(100);

    expect(document.querySelector('span')!.textContent).toBe('fallback');
  });

  it('cancels the pending fallback when when turns truthy again', () => {
    const [when, setWhen] = createSignal(true);

    mount(() => (
      <DelayedShow delay={100} fallback={<span>fallback</span>} when={when()}>
        <span>content</span>
      </DelayedShow>
    ));

    setWhen(false);
    flush();
    advance(50);
    setWhen(true);
    flush();
    advance(100);

    expect(document.querySelector('span')!.textContent).toBe('content');
  });

  it('uses a 200ms default delay', () => {
    const [when, setWhen] = createSignal(true);

    mount(() => (
      <DelayedShow fallback={<span>fallback</span>} when={when()}>
        <span>content</span>
      </DelayedShow>
    ));

    setWhen(false);
    flush();
    advance(199);

    expect(document.querySelector('span')!.textContent).toBe('content');

    advance(1);

    expect(document.querySelector('span')!.textContent).toBe('fallback');
  });

  it('passes the value to a render function child', () => {
    mount(() => (
      <DelayedShow when='value'>{(item) => <span>{item()}</span>}</DelayedShow>
    ));

    expect(document.querySelector('span')!.textContent).toBe('value');
  });
});
