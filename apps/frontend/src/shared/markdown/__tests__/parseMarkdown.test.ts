import { describe, expect, it } from 'vitest';

import { lazyParseMarkdown, lazySanitizeText } from '../parseMarkdown';

const imgSrc = (html: string) => /<img[^>]*\ssrc="([^"]*)"/.exec(html)?.[1];

describe('lazyParseMarkdown image hosts', () => {
  it.each([
    'https://cdn.modrinth.com/data/a.png',
    'https://media.forgecdn.net/a.png',
    'https://i.imgur.com/a.png',
    'https://img.shields.io/badge/a-b-green',
    'https://user.github.io/a.png',
    'https://cf.way2muchnoise.eu/a.png',
    'https://bstats.org/a.png',
    'https://cdn-raw.modrinth.com/a.png',
  ])('keeps trusted host %s direct', async (src) => {
    expect(imgSrc(await lazyParseMarkdown(`![a](${src})`))).toBe(src);
  });

  it.each([
    'https://example.com/a.png',
    'https://evilgithub.io/a.png',
    'https://github.io.evil.com/a.png',
    'https://notgithub.com/a.png',
  ])('proxies untrusted host %s through wsrv.nl', async (src) => {
    expect(imgSrc(await lazyParseMarkdown(`![a](${src})`))).toBe(
      `https://wsrv.nl/?url=${encodeURIComponent(src)}&n=-1`,
    );
  });
});

describe('lazyParseMarkdown image attributes', () => {
  const image = async (markdown: string) => {
    const box = document.createElement('div');
    box.innerHTML = await lazyParseMarkdown(markdown);
    return box.querySelector('img')!;
  };

  it('keeps a quoted word in the caption and the title', async () => {
    const img = await image(
      `![The "best" mod](https://img.shields.io/a.svg 'Say "hi"')`,
    );

    expect(img.getAttribute('alt')).toBe('The "best" mod');
    expect(img.getAttribute('title')).toBe('Say "hi"');
  });

  it('keeps a quote in the address', async () => {
    const img = await image('![a](https://img.shields.io/a.svg?x="y)');

    expect(img.getAttribute('src')).toBe('https://img.shields.io/a.svg?x="y');
  });

  it('reads an entity in the address once', async () => {
    const img = await image('![a](https://img.shields.io/a.svg?x=1&amp;y=2)');

    expect(img.getAttribute('src')).toBe(
      'https://img.shields.io/a.svg?x=1&y=2',
    );
  });

  it('gives an image without a title no tooltip', async () => {
    const img = await image('![a](https://img.shields.io/a.svg)');

    expect(img.hasAttribute('title')).toBe(false);
  });
});

describe('lazyParseMarkdown embedded frames', () => {
  it('should_strip_an_iframe_when_the_markdown_embeds_one', async () => {
    const html = await lazySanitizeText(
      '<iframe src="https://example.com/embed" allow="autoplay"></iframe>',
    );
    expect(html).not.toContain('iframe');
  });
});
