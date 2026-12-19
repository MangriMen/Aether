import { makePersisted } from '@solid-primitives/storage';
import { createSignal, type JSX } from 'solid-js';

import {
  deserializeUpdateNotificationStyle,
  UPDATE_NOTIFICATION_STYLE_KEY,
  UpdateNotificationStyle,
  UpdateNotificationStyleContext,
} from '../model/updateNotificationStyle';

export type UpdateNotificationStyleProviderProps = { children?: JSX.Element };

export const UpdateNotificationStyleProvider = (
  props: UpdateNotificationStyleProviderProps,
) => {
  const [style, setStyle] = makePersisted(
    createSignal<UpdateNotificationStyle>(UpdateNotificationStyle.Toast),
    {
      name: UPDATE_NOTIFICATION_STYLE_KEY,
      deserialize: deserializeUpdateNotificationStyle,
    },
  );

  return (
    <UpdateNotificationStyleContext.Provider value={[style, setStyle]}>
      {props.children}
    </UpdateNotificationStyleContext.Provider>
  );
};
