import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Instance } from '@/features/instance';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';

const mocks = vi.hoisted(() => ({ remove: vi.fn() }));

vi.mock('@solidjs/router', () => ({ useNavigate: () => vi.fn() }));

vi.mock('@/features/instance', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useInstanceActions: () => ({
    remove: mocks.remove,
    notifyRemovalBlocked: () => false,
  }),
  useRevealInstanceDir: () => ({ mutate: vi.fn() }),
  useRunningInstancesContext: () => [{}, { get: () => undefined }],
  InstanceActionButton: () => null,
  InstanceCard: (props: object) => <button {...props}>card</button>,
}));

import { InstanceControlledCard } from '../InstanceControlledCard';

const UNFINISHED = 'not fully installed';

let dispose: (() => void) | undefined;

const buttonsByText = (text: string) =>
  [...document.querySelectorAll('button')].filter((b) =>
    b.textContent.includes(text),
  );

/** Asks to remove the instance through the menu of its card. */
const askToRemove = async (installStage: Instance['installStage']) => {
  const container = document.createElement('div');
  document.body.append(container);

  dispose = render(
    () => (
      <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
        <InstanceControlledCard
          instance={{ id: 'a', name: 'A', installStage } as Instance}
        />
      </I18nProvider>
    ),
    container,
  );

  buttonsByText('card')
    .at(0)
    ?.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
    );
  await Promise.resolve();

  [...document.querySelectorAll<HTMLElement>('[role=menuitem]')]
    .find((item) => item.textContent.includes('Remove'))
    ?.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, button: 0 }));
  await Promise.resolve();
  flush();
};

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  // A removal that is still going on.
  mocks.remove.mockReset().mockReturnValue(new Promise(() => {}));
});

afterEach(() => {
  vi.unstubAllGlobals();
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('InstanceControlledCard removal', () => {
  it('says that an instance is not fully installed yet', async () => {
    await askToRemove('installing');

    expect(document.body.textContent).toContain(UNFINISHED);
  });

  it('says nothing of the kind about an installed one', async () => {
    await askToRemove('installed');

    expect(document.body.textContent).toContain('permanently erased');
    expect(document.body.textContent).not.toContain(UNFINISHED);
  });

  it('closes the confirmation before the removal is over', async () => {
    await askToRemove('installed');

    buttonsByText('Remove').at(-1)?.click();
    flush();

    expect(mocks.remove).toHaveBeenCalledOnce();
    await vi.waitFor(() =>
      expect(document.body.textContent).not.toContain('permanently erased'),
    );
  });
});
