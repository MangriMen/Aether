import { createRoot } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { TFunction } from '@/shared/i18n';

const showToast = vi.hoisted(() => vi.fn());
const logError = vi.hoisted(() => vi.fn());

vi.mock('@/shared/ui-kit', () => ({ showToast }));
vi.mock('@/shared/log', () => ({ logError }));
vi.mock('../ErrorDetails', () => ({
  ErrorDetails: (props: { details: string }) => <>{props.details}</>,
}));

import { registerErrorAction } from '../../model/errorActions';
import { showError } from '../showError';

const t = ((key: string) => key) as unknown as TFunction;

/** A launcher error that has details (the plugin's own words) to show. */
const refused = {
  type: 'plugin',
  payload: {
    code: 'HOST_NOT_ALLOWED',
    payload: {
      pluginId: 'packwiz',
      host: 'cdn.example',
      cause: { type: 'unknown', details: 'cdn refused' },
    },
  },
};

const toastAction = (): unknown => {
  const [params] = showToast.mock.calls[0] as [{ action?: unknown }];

  return params.action;
};

describe('showError', () => {
  beforeEach(() => {
    showToast.mockClear();
  });

  it('should still show the details when the caller passes `action: undefined`', () => {
    showError({ err: refused, t, action: undefined });

    expect(typeof toastAction()).toBe('function');
  });

  it('should show a launcher error as a destructive toast that tells why', () => {
    showError({ err: refused, t });

    expect(showToast).toHaveBeenCalledWith(
      expect.objectContaining({
        description: expect.stringContaining('HOST_NOT_ALLOWED'),
        variant: 'destructive',
      }),
    );
  });

  it.each([
    [true, 'download a.jar'],
    [undefined, 'download https://cdn.example/mods/a.jar'],
  ])(
    'should_tell_an_address_by_its_file_only_when_asked: %s',
    (shortUrls, description) => {
      const translate = (() =>
        'download https://cdn.example/mods/a.jar') as unknown as TFunction;

      showError({ err: refused, t: translate, shortUrls });

      expect(showToast).toHaveBeenCalledWith(
        expect.objectContaining({ description }),
      );
    },
  );

  it('should show a registered fix above the details', () => {
    const unregister = registerErrorAction(() => () => <>Allow host</>);

    showError({ err: refused, t });
    unregister();

    const render = toastAction() as () => HTMLElement;

    // A toast renders its action under an owner: the root stands in for it.
    createRoot((dispose) => {
      expect(render().textContent).toBe('Allow hostcdn refused');
      dispose();
    });
  });

  it('should use the action of the caller when it passes one', () => {
    const own = () => 'own';

    showError({ err: refused, t, action: own });

    expect(toastAction()).toBe(own);
  });

  // The query client logs a failed mutation: a record here would be a second one.
  it('should_log_nothing_when_the_error_is_not_a_launcher_one', () => {
    showError({ err: new Error('ipc failed'), t });

    expect(showToast).toHaveBeenCalledOnce();
    expect(logError).not.toHaveBeenCalled();
  });

  it('should_offer_the_text_of_a_foreign_error_as_details', () => {
    showError({ err: 'dialog refused', t });

    // A fragment comes out as an accessor of its content.
    const render = toastAction() as () => () => string;

    expect(render()()).toBe('dialog refused');
  });

  it('should_offer_no_details_when_nothing_was_thrown', () => {
    showError({ err: undefined, t });

    expect(toastAction()).toBeUndefined();
  });

  it('should_keep_a_passing_error_up_when_it_has_something_to_press', () => {
    showError({ err: refused, t, persistent: false });
    showError({ err: refused, t, persistent: false, buttons: () => <></> });

    expect(showToast.mock.calls.map(([params]) => params)).toEqual([
      expect.objectContaining({ persistent: false }),
      expect.objectContaining({ persistent: true }),
    ]);
  });
});
