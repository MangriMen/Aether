import { createRouter, memoryHistory, useParams } from '@solidjs/router';
import { render } from '@solidjs/web';
import { type ParentProps } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { INSTANCE_ROUTE_PATTERNS, INSTANCE_ROUTES } from '../instanceRoutes';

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
        path: INSTANCE_ROUTE_PATTERNS.INSTANCE,
        component: Layout,
        children: [
          { path: '/', component: page('instance') },
          {
            path: INSTANCE_ROUTE_PATTERNS.INSTANCE_SETTINGS_REL,
            component: page('settings'),
          },
        ],
      },
      {
        path: INSTANCE_ROUTE_PATTERNS.INSTANCE_DIALOG,
        component: page('dialog'),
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

describe('INSTANCE_ROUTES', () => {
  it.each([
    [INSTANCE_ROUTES.INSTANCE('a'), 'instance {"id":"a"}'],
    [INSTANCE_ROUTES.INSTANCE_SETTINGS('a'), 'settings {"id":"a"}'],
    [INSTANCE_ROUTES.INSTANCE_DIALOG('a'), 'dialog {"id":"a"}'],
  ])('should match %s to its page when navigated to', async (url, expected) => {
    expect(await renderAt(url)).toBe(expected);
  });
});
