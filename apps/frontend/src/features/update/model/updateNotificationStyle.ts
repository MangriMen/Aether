import type { Accessor, Setter } from 'solid-js';

import { createContext, useContext } from 'solid-js';
import * as v from 'valibot';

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

// A `null` default keeps our own error: Solid 2 throws its generic one for a context without default
export const UpdateNotificationStyleContext =
  createContext<UpdateNotificationStyleContextValue | null>(null);

export const useUpdateNotificationStyle = () => {
  const value = useContext(UpdateNotificationStyleContext);

  if (!value) {
    throw new Error('Missing UpdateNotificationStyleProvider');
  }

  return value;
};
