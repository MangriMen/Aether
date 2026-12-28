import { describe, expect, it } from 'vitest';

import { lazyParseMarkdown, lazySanitizeText } from '../parseMarkdown';

const render = async (markdown: string) => {
  const box = document.createElement('div');
  box.innerHTML = await lazySanitizeText(await lazyParseMarkdown(markdown));
  return box;
};

const firstLink = async (markdown: string) =>
  (await render(markdown)).querySelector('a, area')!;

describe('links of third-party text', () => {
  it.each([
    '[a](https://a.test/x)',
    '<a href="https://a.test/x">a</a>',
    '<a href="https://a.test/x" target="_self" rel="opener">a</a>',
    '<a href="//a.test/x">a</a>',
    '<map name="m"><area href="https://a.test/x"></map>',
  ])('opens %s outside the window', async (markdown) => {
    const link = await firstLink(markdown);

    expect(link.getAttribute('href')).toBe('https://a.test/x');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noreferrer noopener');
  });

  it.each([
    'LICENSE',
    '/mod/terralith',
    'discord.gg/abc',
    'tel:123',
    'file:///etc/passwd',
    'javascript:alert(1)',
  ])('keeps only the text of a link to %s', async (href) => {
    const link = await firstLink(`<a href="${href}" target="_blank">text</a>`);

    expect(link.hasAttribute('href')).toBe(false);
    expect(link.hasAttribute('target')).toBe(false);
    expect(link.textContent).toBe('text');
  });

  it('leaves an anchor in the window', async () => {
    const link = await firstLink('<a href="#usage" target="_blank">a</a>');

    expect(link.getAttribute('href')).toBe('#usage');
    expect(link.hasAttribute('target')).toBe(false);
  });

  it('shows the address first and the title of the author after it', async () => {
    const link = await firstLink(
      '<a href="https://a.test/x" title="https://bank.test">a</a>',
    );

    expect(link.getAttribute('title')).toBe(
      'https://a.test/x\nhttps://bank.test',
    );
  });

  it('keeps a nested title from hiding the address', async () => {
    const link = await firstLink(
      '[![badge](https://img.shields.io/a.svg)](https://a.test/x)',
    );

    expect(link.getAttribute('title')).toBe('https://a.test/x');
    expect(link.querySelector('img')?.hasAttribute('title')).toBe(false);
  });

  it('moves the title of a linked image to the link', async () => {
    const link = await firstLink(
      '[![b](https://img.shields.io/a.svg "Build")](https://a.test/x)',
    );

    expect(link.getAttribute('title')).toBe('https://a.test/x\nBuild');
  });
});

describe('markup of third-party text', () => {
  it.each([
    ['style', '<style>body{display:none}</style>'],
    ['form', '<form action="https://a.test"><button>go</button></form>'],
    ['button', '<button commandfor="d" command="show-modal">go</button>'],
    ['dialog', '<dialog id="d" open>hi</dialog>'],
    ['svg', '<svg><a href="https://a.test"><text>s</text></a></svg>'],
    ['input', '<input type="password">'],
    ['iframe', '<iframe src="https://a.test"></iframe>'],
  ])('removes %s', async (tag, markdown) => {
    // A tag that opens the text is parsed into the head and would vanish whatever the rules say
    expect((await render(`x${markdown}`)).querySelector(tag)).toBeNull();
  });

  it('removes the attributes that open over the app or imitate it', async () => {
    const box = await render(
      '<div class="fixed inset-0" popover data-context-menu-safe="true">a</div>',
    );

    expect(box.querySelector('div')?.attributes).toHaveLength(0);
  });

  it('keeps the layout the author asked for', async () => {
    const box = await render(
      '<p align="center" style="font-size: 20px">a</p>\n\n<details><summary>s</summary>d</details>',
    );

    expect(box.querySelector('p')?.getAttribute('align')).toBe('center');
    expect(box.querySelector('p')?.getAttribute('style')).toContain(
      'font-size',
    );
    expect(box.querySelector('details > summary')).not.toBeNull();
  });

  it.each([
    'app-region: drag',
    '-webkit-app-region: drag',
    'APP-REGION: drag',
    'app\\-region: drag !important',
    // Becomes a declaration once the parsed style is written out and read again
    "--y:' &quot;; app-region: drag; ' !important; --x:&quot;abc",
  ])('drops the whole style with `%s`', async (declaration) => {
    const box = await render(`<div style="color: red; ${declaration}">a</div>`);

    expect(box.querySelector('div')?.hasAttribute('style')).toBe(false);
  });

  it('keeps the language of a code block', async () => {
    const box = await render('```java\nint a;\n```');

    expect(box.querySelector('code')?.className).toBe('language-java');
  });

  it('keeps the checkboxes of a task list', async () => {
    const box = await render('- [x] done\n- [ ] not yet');

    const boxes = box.querySelectorAll('input[type="checkbox"][disabled]');
    expect(boxes).toHaveLength(2);
    expect((boxes[0] as HTMLInputElement).checked).toBe(true);
  });
});
