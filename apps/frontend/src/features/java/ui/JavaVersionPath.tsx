import type { JSX } from '@solidjs/web';

import { platform as getOsPlatform } from '@tauri-apps/plugin-os';
import { createMemo, createSignal, type Component, omit } from 'solid-js';

import type { CombinedTextFieldProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { CombinedTextField } from '@/shared/ui-kit';

import { useEditJava, useRemoveJava } from '../api/javaQueries';

export type JavaVersionPathProps = CombinedTextFieldProps & {
  majorVersion: number;
};

const JAVA_PATH_EXAMPLES = {
  windows: 'C:\\Program Files\\Java\\jdk-21\\bin\\javaw.exe',
  unix: '/usr/lib/jvm/java-21-openjdk/bin/java',
  macos:
    '/Library/Java/JavaVirtualMachines/temurin-21.jdk/Contents/Home/bin/java',
} as const;

export const JavaVersionPath: Component<JavaVersionPathProps> = (props) => {
  const others = omit(props, 'value', 'majorVersion');

  const [{ t }] = useTranslation();
  const editJava = useEditJava();
  const removeJava = useRemoveJava();

  // The memo holds back an equal path: a change in another row does not drop what is typed.
  const savedPath = createMemo(() => props.value ?? '');
  const [value, setValue] = createSignal(() => savedPath());

  // Leaving the field follows Enter before the list shows what Enter saved.
  let savingPath: string | undefined;

  const applyPathChange = async (path: string) => {
    const trimmedPath = path.trim();
    const currentValue = (props.value ?? '').trim();

    if (trimmedPath === currentValue || trimmedPath === savingPath) {
      return;
    }

    if (Number.isNaN(props.majorVersion)) {
      return;
    }

    savingPath = trimmedPath;

    try {
      if (!trimmedPath) {
        await removeJava.mutate(props.majorVersion);
      } else {
        await editJava.mutate({
          majorVersion: props.majorVersion,
          path: trimmedPath,
        });
      }
    } catch {
      setValue(props.value ?? '');
    } finally {
      // Another path may have been sent in the meantime.
      if (savingPath === trimmedPath) {
        savingPath = undefined;
      }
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

  const pathPlaceholder = createMemo(() => {
    switch (getOsPlatform()) {
      case 'windows': {
        return JAVA_PATH_EXAMPLES.windows;
      }

      case 'macos': {
        return JAVA_PATH_EXAMPLES.macos;
      }

      default: {
        return JAVA_PATH_EXAMPLES.unix;
      }
    }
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
