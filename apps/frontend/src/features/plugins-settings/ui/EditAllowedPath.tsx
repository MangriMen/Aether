import type { ComponentProps } from '@solidjs/web';

import { open } from '@tauri-apps/plugin-dialog';
import { untrack, createSignal, splitProps, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import {
  BrowseTrailingIcon,
  Button,
  Checkbox,
  CombinedTextField,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { EditAllowedItemProps } from '../model/allowedItem';
import type {
  AllowedPathErrors,
  AllowedPathValue,
} from '../model/pluginSettingsValidation';

export type EditAllowedPathProps = ComponentProps<'div'> &
  EditAllowedItemProps<AllowedPathValue, AllowedPathErrors>;

export const EditAllowedPath: Component<EditAllowedPathProps> = (props) => {
  const [local, others] = splitProps(props, [
    'value',
    'error',
    'onSave',
    'onCancel',
    'class',
  ]);

  const [{ t }] = useTranslation();

  // Taken once: the form re-renders its value on every change, which would overwrite the
  // input the user is typing.
  const initial = untrack(() => local.value);
  const [src, setSrc] = createSignal(initial?.hostPath ?? '');
  const [dest, setDest] = createSignal(initial?.pluginPath ?? '');
  const [readOnly, setReadOnly] = createSignal(initial?.readOnly ?? true);

  const handleSubmit = () => {
    local.onSave?.({
      hostPath: src(),
      pluginPath: dest(),
      readOnly: readOnly(),
    });
  };

  const handleBrowse = async () => {
    const file = await open({
      multiple: false,
      directory: true,
    });

    if (file) {
      setSrc(file);
      setDest(file);
    }
  };

  return (
    <div
      class={cn('gap-2 flex size-full items-start', local.class)}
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
        onChange={setSrc}
        errorMessage={local.error?.hostPath}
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
        onChange={setDest}
        errorMessage={local.error?.pluginPath}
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
      <Button variant='secondary' size='sm' onClick={local.onCancel}>
        {t('common.cancel')}
      </Button>
    </div>
  );
};
