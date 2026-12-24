import { createRouter, memoryHistory, useParams } from '@solidjs/router';
import { render } from '@solidjs/web';
import { type ParentProps } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CONTENT_ROUTE_PATTERNS, CONTENT_ROUTES } from '../contentRoutes';

let dispose: (() => void) | undefined;

const Layout = (props: ParentProps) => <>{props.children}</>;

const page = (name: string) => () => {
  const params = useParams();
  return <div>{`${name} ${JSON.stringify(params)}`}</div>;
};

// The patterns, nested as AppRouter nests them.
const renderAt = async (url: string) => {
  const Router = createRouter({
    history: memoryHistory(url),
    routes: [
      {
        path: CONTENT_ROUTE_PATTERNS.CONTENT,
        component: Layout,
        children: [
          { path: '/', component: page('browser') },
          {
            path: CONTENT_ROUTE_PATTERNS.CONTENT_ITEM_REL,
            component: Layout,
            children: [
              { path: '/', component: page('item') },
              {
                path: CONTENT_ROUTE_PATTERNS.CONTENT_ITEM_VERSIONS_REL,
                component: page('versions'),
              },
            ],
          },
        ],
      },
    ],
  });

  const container = document.createElement('div');
  dispose = render(() => <Router />, container);
  await vi.waitFor(() => expect(container.textContent).not.toBe(''));

  return container.textContent;
};

afterEach(() => {
  dispose?.();
  dispose = undefined;
});

describe('CONTENT_ROUTES', () => {
  it.each([
    [CONTENT_ROUTES.CONTENT, 'browser {}'],
    [CONTENT_ROUTES.CONTENT_ITEM('a'), 'item {"contentId":"a"}'],
    [CONTENT_ROUTES.CONTENT_ITEM_VERSIONS('a'), 'versions {"contentId":"a"}'],
    [
      CONTENT_ROUTES.CONTENT_VERSION('a', 'b'),
      'versions {"contentId":"a","versionId":"b"}',
    ],
  ])('should match %s to its page when navigated to', async (url, expected) => {
    expect(await renderAt(url)).toBe(expected);
  });
});
