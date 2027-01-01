import { describe, expect, it, vi } from 'vitest';

import { ContextMenuTrigger } from '@/shared/ui-kit';
import { renderWithLanguage } from '@/test/renderWithLanguage';
import { waitUntil } from '@/test/waitUntil';

import { PluginContextMenu } from '../PluginCardContextMenu';

describe('PluginContextMenu', () => {
  it('should_remove_only_after_the_menu_has_given_the_focus_back', async () => {
    // What the question of the removal would find focused as it opens.
    let focused: Element | null = null;
    const onRemove = vi.fn(() => {
      focused = document.activeElement;
    });

    renderWithLanguage(() => (
      <PluginContextMenu onRemove={onRemove}>
        <ContextMenuTrigger as='button'>card</ContextMenuTrigger>
      </PluginContextMenu>
    ));
    const card = document.querySelector('button')!;
    card.focus();
    card.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
    );
    const item = () =>
      [...document.querySelectorAll<HTMLElement>('[role=menuitem]')].find(
        (element) => element.textContent.trim() === 'Remove',
      );
    await waitUntil(() => expect(item()).toBeDefined());

    item()!.focus();
    item()!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    );

    await waitUntil(() => expect(onRemove).toHaveBeenCalledOnce());
    expect(focused).toBe(card);
  });
});
