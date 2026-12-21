import { render } from '@solidjs/web';
import { createSignal } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type * as ParseMarkdownModule from '../parseMarkdown';

// A test sets `impl` to control how the markdown is parsed.
const parser = vi.hoisted(() => ({
  impl: undefined as ((text: string) => Promise<string>) | undefined,
}));

vi.mock('../parseMarkdown', async (importOriginal) => {
  const actual = await importOriginal<typeof ParseMarkdownModule>();
  return {
    ...actual,
    lazyParseMarkdown: (text: string) =>
      (parser.impl ?? actual.lazyParseMarkdown)(text),
  };
});

import { MarkdownRenderer } from '../MarkdownRenderer';

let dispose: (() => void) | undefined;

const renderMarkdown = (initialText: string) => {
  const [text, setText] = createSignal(initialText);
  const container = document.createElement('div');
  document.body.append(container);

  dispose = render(
    () => <MarkdownRenderer data-testid='markdown' children={text()} />,
    container,
  );

  return { container, setText };
};

const markdownHtml = (container: HTMLElement) =>
  container.querySelector('[data-testid="markdown"]')?.innerHTML;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  parser.impl = undefined;
  vi.restoreAllMocks();
});

describe('MarkdownRenderer', () => {
  it('should render the markdown as html', async () => {
    const { container } = renderMarkdown('# Title\n\n**bold**');

    await vi.waitFor(() => {
      expect(container.querySelector('h1')?.textContent).toBe('Title');
    });
    expect(container.querySelector('strong')?.textContent).toBe('bold');
  });

  it('should render the latest text when an earlier parse finishes last', async () => {
    const pending = new Map<string, (html: string) => void>();
    parser.impl = (text) =>
      new Promise((resolve) => {
        pending.set(text, resolve);
      });

    const { container, setText } = renderMarkdown('first');

    await vi.waitFor(() => {
      expect(pending.has('first')).toBe(true);
    });
    pending.get('first')?.('<p>first</p>');
    await vi.waitFor(() => {
      expect(markdownHtml(container)).toBe('<p>first</p>');
    });

    setText('second');
    await vi.waitFor(() => {
      expect(pending.has('second')).toBe(true);
    });
    setText('third');
    await vi.waitFor(() => {
      expect(pending.has('third')).toBe(true);
    });

    pending.get('third')?.('<p>third</p>');
    await vi.waitFor(() => {
      expect(markdownHtml(container)).toBe('<p>third</p>');
    });

    pending.get('second')?.('<p>second</p>');
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(markdownHtml(container)).toBe('<p>third</p>');
  });

  it('should show the raw text when parsing fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    parser.impl = () => Promise.reject(new Error('boom'));

    const { container } = renderMarkdown('# Raw **text**');

    await vi.waitFor(() => {
      expect(
        container.querySelector('[data-testid="markdown"]')?.textContent,
      ).toBe('# Raw **text**');
    });
    expect(container.querySelector('h1')).toBeNull();
  });
});
