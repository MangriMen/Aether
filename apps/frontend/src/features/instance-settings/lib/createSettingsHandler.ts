import type { Accessor } from 'solid-js';

import { createMemo } from 'solid-js';

export interface SettingsHandlerOptions<TSettings, TInitial, TValues, TEdit> {
  settings: Accessor<TSettings>;
  toValues: (settings: TSettings) => TInitial;
  /** Gets the settings as they are at save time, to complete a partial change. */
  toEdit: (values: Partial<TValues>, settings: TSettings) => TEdit;
  isEmpty: (edit: TEdit) => boolean;
  save: (edit: TEdit) => unknown;
}

/** Connects a settings form to the stored settings it shows and saves. */
export const createSettingsHandler = <TSettings, TInitial, TValues, TEdit>({
  settings,
  toValues,
  toEdit,
  isEmpty,
  save,
}: SettingsHandlerOptions<TSettings, TInitial, TValues, TEdit>) => {
  const initialValues = createMemo(() => toValues(settings()));

  // The form handles a failed save: it puts the stored values back.
  const onChange = async (values: Partial<TValues>) => {
    const edit = toEdit(values, settings());

    if (isEmpty(edit)) {
      return;
    }

    await save(edit);
  };

  return { initialValues, onChange };
};
