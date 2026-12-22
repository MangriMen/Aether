import type { Accessor, Setter } from 'solid-js';

import * as v from 'valibot';

import { createRequiredContext } from '@/shared/utils';

export const UPDATE_NOTIFICATION_STYLE_KEY = 'aether:update-notification-style';

export const UpdateNotificationStyle = {
  Toast: 'toast',
  Banner: 'banner',
} as const;

export type UpdateNotificationStyle =
  (typeof UpdateNotificationStyle)[keyof typeof UpdateNotificationStyle];

export const deserializeUpdateNotificationStyle = (
  raw: string,
): UpdateNotificationStyle => {
  try {
    const stored: unknown = JSON.parse(raw);

    if (v.is(v.enum(UpdateNotificationStyle), stored)) {
      return stored;
    }
  } catch {
    // not JSON
  }

  return UpdateNotificationStyle.Toast;
};

export type UpdateNotificationStyleContextValue = [
  Accessor<UpdateNotificationStyle>,
  Setter<UpdateNotificationStyle>,
];

export const [UpdateNotificationStyleContext, useUpdateNotificationStyle] =
  createRequiredContext<UpdateNotificationStyleContextValue>(
    'Missing UpdateNotificationStyleProvider',
  );
