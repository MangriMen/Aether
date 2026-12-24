import createDOMPurify, { type Config } from 'dompurify';

/** What a link may open: these go to the system browser or mail client. */
const EXTERNAL_PROTOCOLS: readonly string[] = ['http:', 'https:', 'mailto:'];

/** The one kind of class a text may carry: the language of a code block. */
const LANGUAGE_CLASS = /^language-[\w+#-]+$/;

// The text is third-party: nothing in it may act, cover the app or pass for a part of it
const CONFIG: Config = {
  // No SVG and MathML
  USE_PROFILES: { html: true },
  ALLOW_DATA_ATTR: false,
  FORBID_TAGS: [
    'style',
    'form',
    'button',
    'textarea',
    'select',
    'option',
    'optgroup',
    'dialog',
  ],
  FORBID_ATTR: [
    'popover',
    'popovertarget',
    'popovertargetaction',
    'command',
    'commandfor',
    'download',
    'for',
  ],
};

const externalUrl = (href: string) => {
  try {
    const url = new URL(href.startsWith('//') ? `https:${href}` : href);
    return EXTERNAL_PROTOCOLS.includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
};

/**
 * An outside link opens in the browser and shows where it leads. An anchor stays. Any other
 * address is relative to a page the text is not on, so only the text of the link is kept.
 */
const rewriteLink = (link: Element) => {
  link.removeAttribute('target');
  link.removeAttribute('rel');

  const href = link.getAttribute('href') ?? '';
  const url = externalUrl(href);

  if (!url) {
    if (!href.startsWith('#')) {
      link.removeAttribute('href');
    }

    return;
  }

  link.setAttribute('href', url);
  // The webview and the opener plugin hand a new window to the system
  link.setAttribute('target', '_blank');
  link.setAttribute('rel', 'noreferrer noopener');

  // The real address goes first, so that the author's title cannot pass for it. A nested title
  // would hide the tooltip of the link.
  const nested = [...link.querySelectorAll('[title]')];
  const authorTitle = [link, ...nested]
    .map((element) => element.getAttribute('title'))
    .find(Boolean);

  for (const element of nested) {
    element.removeAttribute('title');
  }

  link.setAttribute('title', authorTitle ? `${url}\n${authorTitle}` : url);
};

const keepLanguageClasses = (element: Element) => {
  const classes = [...element.classList].filter((name) =>
    LANGUAGE_CLASS.test(name),
  );

  if (classes.length) {
    element.setAttribute('class', classes.join(' '));
  } else {
    element.removeAttribute('class');
  }
};

/**
 * `app-region: drag` turns an area into a title bar, which no containment clips. The attribute
 * is rewritten from what the engine has parsed, so no spelling of the property gets through.
 */
const dropDragRegion = (element: HTMLElement) => {
  element.style.removeProperty('app-region');
  element.style.removeProperty('-webkit-app-region');
  element.setAttribute('style', element.style.cssText);
};

// An instance of its own: the hooks must not reach other users of DOMPurify
const purifier = createDOMPurify(window);

purifier.addHook('afterSanitizeAttributes', (element) => {
  keepLanguageClasses(element);

  if (element.hasAttribute('style')) {
    dropDragRegion(element as HTMLElement);
  }

  if (element.matches('a, area')) {
    rewriteLink(element);
  }

  // Checkboxes of task lists are the only controls a text needs
  if (element.matches('input')) {
    if (element.getAttribute('type')?.toLowerCase() === 'checkbox') {
      element.setAttribute('disabled', '');
    } else {
      element.remove();
    }
  }
});

export const sanitizeHtml = (html: string): string =>
  purifier.sanitize(html, CONFIG);
