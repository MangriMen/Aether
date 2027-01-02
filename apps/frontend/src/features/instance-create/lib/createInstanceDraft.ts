import type { Accessor } from 'solid-js';

import { createForm, getInput } from '@formisch/solid/v2';
import { createSignal } from 'solid-js';

import type { NewInstance } from '@/features/instance';

import { rollSeed } from '@/features/world';

import type { CreateInstanceChoices } from '../model/instanceChoices';

import { CreateCustomInstanceSchema } from '../model/createCustomInstanceSchema';
import { buildNewInstance } from '../model/newInstance';
import { createInstanceIcon } from './createInstanceIcon';
import { createInstanceName } from './createInstanceName';
import { createInstanceSelection } from './createInstanceSelection';

/**
 * The instance being filled in: what the fields hold and what the picture beside them shows. It
 * lives as long as its dialog, so a visit to another tab loses nothing.
 */
export const createInstanceDraft = (
  choices: Accessor<CreateInstanceChoices>,
) => {
  const form = createForm({ schema: CreateCustomInstanceSchema });
  const selection = createInstanceSelection(choices);
  const icon = createInstanceIcon();
  const name = createInstanceName(
    () => (getInput(form, { path: ['name'] }) ?? '').trim(),
    selection,
  );

  // Drawn once: only the button changes it, not the name or the loader.
  const [cubeSeed, setCubeSeed] = createSignal(rollSeed());

  // Plain: read once, by the flight that starts from it.
  let picture: HTMLElement | undefined;

  return {
    choices,
    form,
    selection,
    icon,
    name,
    cubeSeed,
    rollCube: () => setCubeSeed((previous) => rollSeed(previous)),
    /** The element that shows the cube or the own picture. */
    picture: () => picture,
    setPicture: (element: HTMLElement) => {
      picture = element;
    },
    canSubmit: () =>
      !form.isSubmitting && selection.gameVersion().id !== undefined,
    /**
     * `onSubmit` stays busy until the instance is made; `false` says that nothing was, and the
     * form is to go on as before.
     */
    submitTo:
      (onSubmit: (instance: NewInstance) => Promise<boolean | void> | void) =>
      async (values: { name: string }) => {
        const gameVersion = selection.gameVersion().id;

        if (!gameVersion) {
          return;
        }

        const instance = buildNewInstance({
          name: values.name,
          defaultName: name.defaultName(),
          loader: selection.loader(),
          gameVersion,
          loaderVersion: selection.loaderVersion(),
          iconPath: icon.path(),
          cubeSeed: cubeSeed(),
        });

        name.hold();

        if ((await onSubmit(instance)) === false) {
          name.release();
        }
      },
  };
};

export type InstanceDraft = ReturnType<typeof createInstanceDraft>;
