import type { Renderer, Tokens } from 'marked';

/** Hosts whose images are embedded directly; every other host goes through the wsrv.nl proxy. */
const TRUSTED_IMAGE_HOSTS: readonly string[] = [
  'cdn.modrinth.com',
  'media.forgecdn.net',
  'cdn.curseforge.com',
  'cf.way2muchnoise.eu',
  'bstats.org',
  'cdn-raw.modrinth.com',
  'raw.githubusercontent.com',
  'user-images.githubusercontent.com',
  'github.com',
  'img.shields.io',
  'i.imgur.com',
  'imgur.com',
  'i.postimg.cc',
  'wsrv.nl',
];

/** Hostname suffixes that are trusted as a whole (e.g. project pages on GitHub Pages). */
const TRUSTED_IMAGE_HOST_SUFFIXES: readonly string[] = ['.github.io'];

export const lazyParseMarkdown = async (text: string): Promise<string> => {
  const { marked } = await import('marked');
  const renderer = await createDefaultRenderer();

  return await marked.parse(text, {
    renderer,
    gfm: true,
    breaks: false,
    async: true,
  });
};

export const lazySanitizeText = async (text: string): Promise<string> => {
  const { sanitizeHtml } = await import('./sanitizeHtml');
  return sanitizeHtml(text);
};

/**
 * Keeps a value inside its double-quoted attribute. Only the quote can end it, and `&` stays as
 * it is: authors write entities, `&amp;` in an address above all.
 */
const quoted = (value: string) => value.replaceAll('"', '&quot;');

const createDefaultRenderer = async (): Promise<Renderer<string, string>> => {
  const { marked } = await import('marked');
  const renderer = new marked.Renderer<string, string>();

  // Custom image renderer mirrorring Modrinth proxy logic
  renderer.image = ({ href, title, text }: Tokens.Image): string => {
    let finalSrc = href;

    try {
      const url = new URL(href);

      // Proxy images via wsrv.nl if the hostname is not trusted (avoids CORS/broken assets)
      if (
        !TRUSTED_IMAGE_HOSTS.includes(url.hostname) &&
        !TRUSTED_IMAGE_HOST_SUFFIXES.some((s) => url.hostname.endsWith(s))
      ) {
        finalSrc = `https://wsrv.nl/?url=${encodeURIComponent(href)}&n=-1`;
      }
    } catch {
      // Ignore relative paths
    }

    const titleAttribute = title ? ` title="${quoted(title)}"` : '';

    return `<img src="${quoted(finalSrc)}" alt="${quoted(text)}"${titleAttribute} loading="lazy" />`;
  };

  return renderer;
};
