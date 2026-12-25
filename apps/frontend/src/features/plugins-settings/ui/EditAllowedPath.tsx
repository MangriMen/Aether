import type { ComponentProps } from '@solidjs/web';

import { open } from '@tauri-apps/plugin-dialog';
import { untrack, createSignal, type Component, omit } from 'solid-js';
import * as v from 'valibot';

import { translateFormError, useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import {
  BrowseTrailingIcon,
  Button,
  Checkbox,
  CombinedTextField,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { EditAllowedItemProps } from '../model/allowedItem';

import {
  AllowedPathSideSchema,
  type AllowedPathValue,
} from '../model/pluginSettingsSchema';

export type EditAllowedPathProps = ComponentProps<'div'> &
  EditAllowedItemProps<AllowedPathValue>;

export const EditAllowedPath: Component<EditAllowedPathProps> = (props) => {
  const others = omit(props, 'value', 'onSave', 'onCancel', 'class');

  const [{ t }] = useTranslation();

  // Taken once: the form re-renders its value on every change, which would overwrite the
  // input the user is typing.
  const initial = untrack(() => props.value);
  const [src, setSrc] = createSignal(initial?.hostPath ?? '');
  const [dest, setDest] = createSignal(initial?.pluginPath ?? '');
  const [readOnly, setReadOnly] = createSignal(initial?.readOnly ?? true);

  const [srcError, setSrcError] = createSignal<string>();
  const [destError, setDestError] = createSignal<string>();

  const errorOf = (path: string) =>
    v.safeParse(AllowedPathSideSchema, path).issues?.[0].message;

  const changeSrc = (path: string) => {
    setSrc(path);
    setSrcError(undefined);
  };

  const changeDest = (path: string) => {
    setDest(path);
    setDestError(undefined);
  };

  // Checked here, so that an empty field says why under it and keeps the editor open.
  const handleSubmit = () => {
    const invalidSrc = errorOf(src());
    const invalidDest = errorOf(dest());

    setSrcError(invalidSrc);
    setDestError(invalidDest);

    if (invalidSrc || invalidDest) {
      return;
    }

    props.onSave?.({
      hostPath: src(),
      pluginPath: dest(),
      readOnly: readOnly(),
    });
  };

  const handleBrowse = async () => {
    let file: string | null;

    try {
      file = await open({
        multiple: false,
        directory: true,
      });
    } catch (error) {
      logError('Failed to pick a folder:', error);
      return;
    }

    if (file) {
      changeSrc(file);
      changeDest(file);
    }
  };

  return (
    <div
      class={cn('gap-2 flex size-full items-start', props.class)}
      {...others}
    >
      <CombinedTextField
        class='w-full'
        inputProps={{
          type: 'text',
          class: 'h-max py-1 px-1',
          placeholder: t('pluginSettings.hostPathPlaceholder'),
        }}
        value={src()}
        onChange={changeSrc}
        errorMessage={translateFormError(t, srcError())}
        trailingIcons={<BrowseTrailingIcon onBrowse={handleBrowse} />}
      />
      <CombinedTextField
        class='w-full'
        inputProps={{
          type: 'text',
          class: 'h-max py-1 px-1',
          placeholder: t('pluginSettings.pluginPathPlaceholder'),
        }}
        value={dest()}
        onChange={changeDest}
        errorMessage={translateFormError(t, destError())}
      />
      <Checkbox
        class='h-8 shrink-0 text-sm'
        label={t('pluginSettings.readOnly')}
        checked={readOnly()}
        onChange={setReadOnly}
      />
      <Button size='sm' onClick={handleSubmit}>
        {t('common.ok')}
      </Button>
      <Button variant='secondary' size='sm' onClick={props.onCancel}>
        {t('common.cancel')}
      </Button>
    </div>
  );
};
