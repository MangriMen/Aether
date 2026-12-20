import type { JSX } from '@solidjs/web';

import { platform as getOsPlatform } from '@tauri-apps/plugin-os';
import {
  createEffect,
  createMemo,
  createSignal,
  untrack,
  type Component,
  omit,
} from 'solid-js';

import type { CombinedTextFieldProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { CombinedTextField } from '@/shared/ui-kit';

import { useEditJava, useRemoveJava } from '../api/javaQueries';

export type JavaVersionPathProps = CombinedTextFieldProps & {
  majorVersion: number;
};

const JAVA_PATH_EXAMPLES = {
  windows: 'C:\\Program Files\\Java\\jdk-21\\bin\\javaw.exe',
  unix: '/usr/lib/jvm/java-21-openjdk/bin/javaw',
} as const;

export const JavaVersionPath: Component<JavaVersionPathProps> = (props) => {
  const others = omit(props, 'value', 'majorVersion');

  const [{ t }] = useTranslation();
  const editJava = useEditJava();
  const removeJava = useRemoveJava();

  const [value, setValue] = createSignal('');

  const applyPathChange = async (path: string) => {
    const trimmedPath = path.trim();
    const currentValue = (props.value ?? '').trim();

    if (trimmedPath === currentValue) {
      return;
    }

    if (Number.isNaN(props.majorVersion)) {
      return;
    }

    try {
      if (!trimmedPath) {
        await removeJava.mutateAsync(props.majorVersion);
      } else {
        await editJava.mutateAsync({
          majorVersion: props.majorVersion,
          path: trimmedPath,
        });
      }
    } catch {
      setValue(props.value ?? '');
    }
  };

  const handleBlur: JSX.FocusEventHandler<HTMLInputElement, FocusEvent> = (
    e,
  ) => {
    void applyPathChange(e.currentTarget.value);
  };

  const handleKeyDown: JSX.EventHandler<HTMLInputElement, KeyboardEvent> = (
    e,
  ) => {
    if (e.key === 'Enter') {
      void applyPathChange(e.currentTarget.value);
    }
  };

  createEffect(() => {
    const remoteValue = props.value ?? '';
    untrack(() => {
      if (remoteValue !== value()) {
        setValue(remoteValue);
      }
    });
  });

  const pathPlaceholder = createMemo(() => {
    const platform = getOsPlatform();

    return platform === 'windows'
      ? JAVA_PATH_EXAMPLES.windows
      : JAVA_PATH_EXAMPLES.unix;
  });

  return (
    <CombinedTextField
      value={value()}
      onChange={setValue}
      inputProps={{
        type: 'text',
        'aria-label': t('javaVersion.pathLabel', {
          majorVersion: props.majorVersion,
        }),
        placeholder: pathPlaceholder(),
        onKeyDown: handleKeyDown,
        onBlur: handleBlur,
      }}
      {...others}
    />
  );
};
