import { afterEach, describe, expect, it, vi } from 'vitest';

import { copyText } from '../copyText';

const writeText = vi.fn<(text: string) => Promise<void>>();

vi.stubGlobal('navigator', { clipboard: { writeText } });

afterEach(() => {
  writeText.mockReset();
});

describe('copyText', () => {
  it('should_return_true_when_the_clipboard_takes_the_text', async () => {
    writeText.mockResolvedValue();

    await expect(copyText('text')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('text');
  });

  it('should_return_false_when_the_clipboard_refuses', async () => {
    writeText.mockRejectedValue(new Error('denied'));

    await expect(copyText('text')).resolves.toBe(false);
  });
});
