import { makePersisted } from '@solid-primitives/storage';
import { createSignal } from 'solid-js';

import { INSTANCE_VIEWS } from '@/features/instance';

import {
  DEFAULT_ARRANGEMENT,
  GROUPINGS,
  ORDERS,
  type Arrangement,
} from './instanceOrder';
import { isOneOf } from './isOneOf';

export const ARRANGEMENT_STORAGE_KEY = 'aether:instance-list-view';

/** What is stored may be of an older launcher or edited by hand: unknown values are dropped. */
export const parseArrangement = (stored: string): Arrangement => {
  let data: unknown;

  try {
    data = JSON.parse(stored);
  } catch {
    return DEFAULT_ARRANGEMENT;
  }

  const { order, grouping, view } = (data ?? {}) as Record<string, unknown>;

  return {
    order: isOneOf(ORDERS, order) ? order : DEFAULT_ARRANGEMENT.order,
    grouping: isOneOf(GROUPINGS, grouping)
      ? grouping
      : DEFAULT_ARRANGEMENT.grouping,
    view: isOneOf(INSTANCE_VIEWS, view) ? view : DEFAULT_ARRANGEMENT.view,
  };
};

/** The chosen order, groups and view, kept between the runs of the launcher. */
export const createArrangementPreference = () =>
  makePersisted(createSignal<Arrangement>(DEFAULT_ARRANGEMENT), {
    name: ARRANGEMENT_STORAGE_KEY,
    deserialize: parseArrangement,
  });
