import {
  browserHistory,
  createRouter,
  type RouteDefinition,
} from '@solidjs/router';
import { type Component } from 'solid-js';

import { withPageTransitions } from '@/app/shell';
import { ContentBrowserWrapper } from '@/features/content-browser';
import { ContentItemPage } from '@/features/content-item';
import { ContentPageLayout } from '@/features/content-page';
import { InstanceListPage } from '@/features/instance-list';
import { InstancePage } from '@/features/instance-page';

import { AppRoot } from './AppRoot';
import { ROUTE_PATTERNS } from './routePatterns';

const routes: RouteDefinition[] = [
  {
    path: ROUTE_PATTERNS.HOME,
    component: InstanceListPage,
    // The settings dialog of an instance has URLs of its own; DialogUrlBridge draws it over the page.
    children: [{}, { path: ROUTE_PATTERNS.INSTANCE_DIALOG }],
  },
  {
    path: ROUTE_PATTERNS.CONTENT,
    component: ContentPageLayout,
    children: [
      { path: '/', component: ContentBrowserWrapper },
      {
        path: ROUTE_PATTERNS.CONTENT_ITEM_REL,
        component: ContentItemPage,
        children: [
          { path: '/' },
          { path: ROUTE_PATTERNS.CONTENT_ITEM_VERSIONS_REL },
        ],
      },
    ],
  },
  {
    path: ROUTE_PATTERNS.INSTANCE,
    component: InstancePage,
    children: [{}, { path: ROUTE_PATTERNS.INSTANCE_SETTINGS_REL }],
  },
];

const Router = createRouter({
  routes,
  history: withPageTransitions(browserHistory()),
  // A router given its history leaves scroll restoration off; keep it as by default.
  scrollRestoration: true,
});

export const AppRouter: Component = () => (
  <Router>{(props) => <AppRoot {...props} />}</Router>
);
