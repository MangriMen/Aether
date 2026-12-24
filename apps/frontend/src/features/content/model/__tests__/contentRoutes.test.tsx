import {
  createRouter,
  memoryHistory,
  useMatch,
  useParams,
} from '@solidjs/router';
import { render } from '@solidjs/web';
import { type ParentProps } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CONTENT_ROUTE_PATTERNS, CONTENT_ROUTES } from '../contentRoutes';

let dispose: (() => void) | undefined;

const Layout = (props: ParentProps) => <>{props.children}</>;

const page = (name: string) => () => {
  const params = useParams();
  // As the item page picks its tab.
  const versions = useMatch(() => CONTENT_ROUTE_PATTERNS.CONTENT_ITEM_VERSIONS);
  return (
    <div>{`${name}${versions() ? ' tab' : ''} ${JSON.stringify(params)}`}</div>
  );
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
    [
      CONTENT_ROUTES.CONTENT_ITEM_VERSIONS('a'),
      'versions tab {"contentId":"a"}',
    ],
    [
      CONTENT_ROUTES.CONTENT_VERSION('a', 'b'),
      'versions tab {"contentId":"a","versionId":"b"}',
    ],
  ])('should match %s to its page when navigated to', async (url, expected) => {
    expect(await renderAt(url)).toBe(expected);
  });

  it.each(['a b', 'мод', 'a/b', 'a?b', 'a#b', '50%', 'a+b', 'a:b'])(
    'should keep the id %s through the URL',
    async (id) => {
      const text = await renderAt(CONTENT_ROUTES.CONTENT_VERSION(id, id));

      expect(text).toBe(
        `versions tab ${JSON.stringify({ contentId: id, versionId: id })}`,
      );
    },
  );
});
