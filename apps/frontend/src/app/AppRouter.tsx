import {
  createRouter,
  type RouteDefinition,
  type RouteSectionProps,
} from '@solidjs/router';
import { type Component } from 'solid-js';

import { HomePage } from '@/app/pages/home';
import { ContentBrowserWrapper } from '@/features/content-browser';
import { ContentItemPage } from '@/features/content-item';
import { ContentPageLayout } from '@/features/content-page';
import { InstanceSettingsDialog } from '@/features/instance-edit';
import { InstancePage } from '@/features/instance-page';

import { AppRoot } from './AppRoot';
import { ROUTE_PATTERNS } from './routePatterns';

const InstanceSettingsRoute: Component<RouteSectionProps> = (props) => (
  <InstanceSettingsDialog instanceId={props.params.id} />
);

const routes: RouteDefinition[] = [
  {
    path: ROUTE_PATTERNS.HOME,
    component: HomePage,
    children: [
      {},
      {
        path: ROUTE_PATTERNS.INSTANCE_DIALOG,
        component: InstanceSettingsRoute,
      },
    ],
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
    children: [
      {},
      {
        path: ROUTE_PATTERNS.INSTANCE_SETTINGS_REL,
        component: InstanceSettingsRoute,
      },
    ],
  },
];

const Router = createRouter({ routes });

export const AppRouter: Component = () => (
  <Router>{(props) => <AppRoot {...props} />}</Router>
);
