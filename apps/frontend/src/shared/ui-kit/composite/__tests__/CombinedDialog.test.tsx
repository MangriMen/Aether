import type { JSX } from '@solidjs/web';

import { render } from '@solidjs/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { UiKitLabelsProvider } from '../../primitives/UiKitLabels';
import { CombinedDialog } from '../CombinedDialog';

let dispose: (() => void) | undefined;

const mount = (ui: () => JSX.Element) => {
  dispose = render(ui, document.body);
};

const buttons = () => [...document.querySelectorAll('button')];

const buttonByText = (text: string) =>
  buttons().find((button) => button.textContent === text)!;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('CombinedDialog', () => {
  it('renders nothing while closed', () => {
    mount(() => <CombinedDialog header='Title' open={false} />);

    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('renders the header and description when open', () => {
    mount(() => (
      <CombinedDialog description='Some description' header='Title' open />
    ));

    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(document.body.textContent).toContain('Title');
    expect(document.body.textContent).toContain('Some description');
  });

  it('renders the default ok and cancel buttons', () => {
    mount(() => <CombinedDialog open />);

    expect(buttonByText('Ok')).toBeDefined();
    expect(buttonByText('Cancel')).toBeDefined();
  });

  it('uses custom button texts', () => {
    mount(() => (
      <CombinedDialog buttonCancelText='Nope' buttonOkText='Yep' open />
    ));

    expect(buttonByText('Yep')).toBeDefined();
    expect(buttonByText('Nope')).toBeDefined();
  });

  it('uses labels from the provider', () => {
    mount(() => (
      <UiKitLabelsProvider labels={{ cancel: 'Отмена', ok: 'Ок' }}>
        <CombinedDialog open />
      </UiKitLabelsProvider>
    ));

    expect(buttonByText('Ок')).toBeDefined();
    expect(buttonByText('Отмена')).toBeDefined();
  });

  it('calls onOk and onCancel', () => {
    const onOk = vi.fn();
    const onCancel = vi.fn();

    mount(() => <CombinedDialog onCancel={onCancel} onOk={onOk} open />);

    buttonByText('Ok').click();
    buttonByText('Cancel').click();

    expect(onOk).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('focuses cancel when confirming is destructive', async () => {
    mount(() => <CombinedDialog buttonOkVariant='destructive' open />);

    await vi.waitFor(() =>
      expect(document.activeElement).toBe(buttonByText('Cancel')),
    );
  });

  it('focuses ok otherwise', async () => {
    mount(() => <CombinedDialog open />);

    await vi.waitFor(() =>
      expect(document.activeElement).toBe(buttonByText('Ok')),
    );
  });

  it('renders no header or description when they are omitted', () => {
    mount(() => <CombinedDialog open />);

    const dialog = document.querySelector('[role="dialog"]')!;

    // An empty title or description would still be announced as the dialog's
    expect(dialog.hasAttribute('aria-labelledby')).toBe(false);
    expect(dialog.hasAttribute('aria-describedby')).toBe(false);
    expect(dialog.querySelector('h2, p')).toBeNull();
  });
});

describe('CombinedDialog accessibility', () => {
  it('names the dialog by its header', () => {
    mount(() => <CombinedDialog header='Delete it?' open />);

    const dialog = document.querySelector('[role="dialog"]')!;
    const titleId = dialog.getAttribute('aria-labelledby')!;

    expect(document.getElementById(titleId)?.textContent).toBe('Delete it?');
  });
});
