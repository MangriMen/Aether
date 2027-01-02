import { flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import { button } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const open = vi.hoisted(() => vi.fn<() => Promise<string | null>>());

vi.mock('@tauri-apps/plugin-dialog', () => ({ open }));

import { EditAllowedPath } from '../EditAllowedPath';

const { mount } = setupQueryTest();

const render = () => {
  const onSave = vi.fn();
  const { container } = mount(() => <EditAllowedPath onSave={onSave} />);
  const field = (placeholder: string) =>
    container.querySelector<HTMLInputElement>(
      `input[placeholder="${placeholder}"]`,
    )!;

  return {
    container,
    onSave,
    host: () => field('Folder on this computer'),
    plugin: () => field('Path inside the plugin'),
    submit: () => {
      button(container, 'OK')!.click();
      flush();
    },
  };
};

const type = (input: HTMLInputElement, value: string) => {
  input.value = value;
  input.dispatchEvent(new InputEvent('input', { bubbles: true }));
  flush();
};

describe('EditAllowedPath adding a folder', () => {
  it('saves the typed paths, read only unless unchecked', () => {
    const view = render();

    type(view.host(), 'C:/data');
    type(view.plugin(), '/data');
    view.submit();

    expect(view.onSave).toHaveBeenCalledExactlyOnceWith({
      hostPath: 'C:/data',
      pluginPath: '/data',
      readOnly: true,
    });
  });

  it('saves a writable folder once read only is unchecked', () => {
    const view = render();

    type(view.host(), 'C:/data');
    type(view.plugin(), '/data');
    view.container
      .querySelector<HTMLInputElement>('input[type="checkbox"]')!
      .click();
    flush();
    view.submit();

    expect(view.onSave).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ readOnly: false }),
    );
  });

  it('keeps the editor open, saying why, while a path is missing', () => {
    const view = render();
    expect(view.container.textContent).not.toContain('Enter a path');

    type(view.host(), 'C:/data');
    view.submit();

    expect(view.onSave).not.toHaveBeenCalled();
    expect(view.container.textContent).toContain('Enter a path');
    expect(view.plugin().getAttribute('aria-invalid')).toBe('true');
    expect(view.host().getAttribute('aria-invalid')).not.toBe('true');
  });

  it('fills both paths with the picked folder', async () => {
    open.mockResolvedValue('C:/picked');
    const view = render();

    view.container
      .querySelector<HTMLButtonElement>('button[aria-label="Browse"]')!
      .click();

    await waitUntil(() => expect(view.host().value).toBe('C:/picked'));
    expect(view.plugin().value).toBe('C:/picked');
    expect(open).toHaveBeenCalledWith({ multiple: false, directory: true });
  });
});
