import type { JSX } from '@solidjs/web';

import {
  createEffect,
  createMemo,
  createSignal,
  untrack,
  type Component,
} from 'solid-js';

import type { SettingsEntryProps } from '@/shared/settings-layout';

import {
  MAX_CUSTOM_FONT_FAMILY_LENGTH,
  sanitizeFontFamily,
  UI_FONTS,
  useThemeContext,
  type UiFont,
} from '@/features/appearance';
import { useSystemFonts } from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { SettingsEntry, useSettingsEntryLabel } from '@/shared/settings-layout';
import {
  Combobox,
  ComboboxContent,
  ComboboxControl,
  ComboboxInput,
  ComboboxItem,
  ComboboxTrigger,
  useComboboxContext,
  type CollectionNode,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

/** The keys the combobox moves its highlighted row with. */
const NAVIGATION_KEYS = new Set([
  'ArrowDown',
  'ArrowUp',
  'Home',
  'End',
  'PageDown',
  'PageUp',
]);

/** From this many rows the list draws only the ones in view. */
const VIRTUALIZE_FROM = 50;

type FontOption = { value: UiFont; label: string };

export type UiFontEntryProps = SettingsEntryProps;

export const UiFontEntry: Component<UiFontEntryProps> = (props) => {
  const [{ t }] = useTranslation();

  const [themeContext, { setUiFont, setCustomFontFamily }] = useThemeContext();

  const systemOption = createMemo<FontOption>(() => ({
    value: UI_FONTS.System,
    label: t('settings.uiFontSystem') ?? '',
  }));
  const interOption: FontOption = { value: UI_FONTS.Inter, label: 'Inter' };

  // Typed, and neither applied nor dropped yet; `undefined` when nothing is pending.
  const [draft, setDraft] = createSignal<string>();

  // The typed name is the built-in choice of that name, or else a custom font of its own.
  const draftOption = createMemo<FontOption | undefined>(() => {
    const name = sanitizeFontFamily(draft() ?? '');

    if (!name) {
      return undefined;
    }

    return (
      [systemOption(), interOption].find(
        (option) => option.label.toLowerCase() === name.toLowerCase(),
      ) ?? { value: UI_FONTS.Custom, label: name }
    );
  });

  const systemFonts = useSystemFonts();

  // The installed fonts, but not the ones the built-in choices already stand for. A name typed
  // in or stored that is not installed is shown in the field only, not as a row of the list.
  const installedOptions = createMemo<FontOption[]>(() => {
    const taken = new Set(
      [systemOption(), interOption].map((option) => option.label.toLowerCase()),
    );

    // The built-in choices stand alone until the list comes.
    return (systemFonts.data() ?? [])
      .filter((name) => !taken.has(name.toLowerCase()))
      .map((name) => ({ value: UI_FONTS.Custom, label: name }));
  });

  // The applied name that is not installed (not in the list), kept among the options only so
  // the field can show it: the list itself leaves it out.
  const unlistedOption = createMemo<FontOption | undefined>(() => {
    const stored = sanitizeFontFamily(themeContext.customFontFamily);
    const isListed = installedOptions().some(
      (option) => option.label.toLowerCase() === stored.toLowerCase(),
    );

    return themeContext.uiFont === UI_FONTS.Custom && stored && !isListed
      ? { value: UI_FONTS.Custom, label: stored }
      : undefined;
  });

  const options = createMemo(() => {
    const unlisted = unlistedOption();

    return [
      systemOption(),
      interOption,
      ...(unlisted ? [unlisted] : []),
      ...installedOptions(),
    ];
  });

  // Drawing only the rows in view costs more than it saves on a short list.
  const isVirtualized = () => options().length > VIRTUALIZE_FROM;

  // Quoted the way the interface font is, so the name is a safe `font-family` value.
  const previewStyle = (option: FontOption): JSX.CSSProperties | undefined => {
    if (option.value !== UI_FONTS.Custom) {
      return undefined;
    }

    const family = sanitizeFontFamily(option.label);

    return family ? { 'font-family': `'${family}', sans-serif` } : undefined;
  };

  // The row that closes the built-in choices, set off from the installed fonts after it.
  const hasSeparatorAfter = (option: FontOption) =>
    option.value === UI_FONTS.Inter && installedOptions().length > 0;

  const currentOption = createMemo<FontOption>(() => {
    if (themeContext.uiFont === UI_FONTS.Inter) {
      return interOption;
    }

    const stored = sanitizeFontFamily(themeContext.customFontFamily);

    return themeContext.uiFont === UI_FONTS.Custom && stored
      ? { value: UI_FONTS.Custom, label: stored }
      : systemOption();
  });

  const FontItem = (itemProps: {
    item: CollectionNode<FontOption>;
    style?: JSX.CSSProperties;
  }) => (
    <ComboboxItem
      class={cn(
        'whitespace-nowrap',
        hasSeparatorAfter(itemProps.item.rawValue) &&
          'after:absolute after:inset-x-2 after:bottom-0 after:h-px after:bg-border',
      )}
      item={itemProps.item}
      style={{
        ...itemProps.style,
        ...previewStyle(itemProps.item.rawValue),
      }}
    >
      {itemProps.item.rawValue.label}
    </ComboboxItem>
  );

  const applyOption = (option: FontOption | null) => {
    if (option) {
      if (option.value === UI_FONTS.Custom) {
        setCustomFontFamily(option.label);
      }

      setUiFont(option.value);
    }

    setDraft(undefined);
  };

  // A name typed in is applied by Enter and by leaving the field, not by every letter: the
  // whole interface would flicker through the half-typed names. Text that names no font is
  // dropped.
  const applyDraft = () => applyOption(draftOption() ?? null);

  const FontInput = () => {
    const combobox = useComboboxContext();
    const selection = () => combobox.listState().selectionManager();

    // Whether the keys moved the highlight since the last typing. The list also highlights
    // rows by itself: the applied one on opening, the one under the mouse.
    let isNavigated = false;

    createEffect(
      () => combobox.isOpen(),
      (isOpen) => {
        if (!isOpen) {
          isNavigated = false;
        }
      },
    );

    // With nothing typed pending the field shows the applied name. The combobox puts it back
    // only when the value changes, and empties the field on Escape with the list closed.
    createEffect(
      () =>
        draft() === undefined &&
        combobox.inputValue() !==
          (combobox.selectedOptions()[0] as FontOption | undefined)?.label
          ? selection().selectedKeys()
          : undefined,
      (keys) => {
        if (keys) {
          untrack(() => combobox.resetInputValue(keys));
        }
      },
    );

    // Listened to before the combobox does: it handles a key whatever `onKeyDown` does, so a
    // key that is not for it has to be stopped here.
    const handleKeyDown = (e: KeyboardEvent) => {
      // The key belongs to the input method. WebKit marks its confirming Enter by 229 only.
      if (e.isComposing || e.keyCode === 229) {
        e.stopImmediatePropagation();
        return;
      }

      if (NAVIGATION_KEYS.has(e.key)) {
        isNavigated = true;
      }

      // Both close the list and drop what was typed.
      if (
        e.key === 'Escape' ||
        (e.key === 'ArrowUp' && e.altKey && combobox.isOpen())
      ) {
        setDraft(undefined);
      }

      if (e.key === 'Enter') {
        const isPick =
          combobox.isOpen() &&
          selection().focusedKey() != null &&
          (isNavigated || draft() === undefined);

        // The combobox applies a pick itself.
        if (!isPick) {
          e.preventDefault();
          e.stopImmediatePropagation();
          applyDraft();
          combobox.close();
        }
      }
    };

    return (
      <ComboboxInput
        {...useSettingsEntryLabel()}
        ref={(element: HTMLInputElement) =>
          element.addEventListener('keydown', handleKeyDown, { capture: true })
        }
        maxlength={MAX_CUSTOM_FONT_FAMILY_LENGTH}
        // Not the combobox's own onInputChange: it also reports the label it puts back into
        // the field when the focus leaves, which is not what was typed.
        onInput={(e: InputEvent & { currentTarget: HTMLInputElement }) => {
          isNavigated = false;
          setDraft(e.currentTarget.value);
        }}
        onFocus={(e: FocusEvent & { currentTarget: HTMLInputElement }) =>
          e.currentTarget.select()
        }
        onBlur={(e: FocusEvent) => {
          // The chevron takes the focus on a touch: the field is not left yet.
          if (combobox.controlRef()?.contains(e.relatedTarget as Node | null)) {
            return;
          }

          applyDraft();
          combobox.close();
        }}
        placeholder={t('settings.uiFontCustomPlaceholder')}
      />
    );
  };

  return (
    <SettingsEntry
      title={t('settings.uiFont')}
      description={t('settings.uiFontDescription')}
      {...props}
    >
      <Combobox<FontOption>
        class='w-52'
        virtualized={isVirtualized()}
        triggerMode='focus'
        // Opened without typing, the list shows every choice, not only the one named in the field.
        defaultFilter={(option, inputValue) =>
          option.label !== unlistedOption()?.label &&
          (!draft() ||
            option.label.toLowerCase().includes(inputValue.toLowerCase()))
        }
        options={options()}
        // A typed name is the listed font whatever its case, as it is for `font-family`.
        optionValue={(option) => option.label.toLowerCase()}
        optionTextValue='label'
        optionLabel='label'
        value={currentOption()}
        onChange={applyOption}
        // Picking the applied option again closes the list as any pick does.
        disallowEmptySelection
        itemComponent={(itemProps) => <FontItem item={itemProps.item} />}
      >
        <ComboboxControl<FontOption>>
          <FontInput />
          <ComboboxTrigger />
        </ComboboxControl>
        {/* A click outside the open list is leaving the field */}
        <ComboboxContent<FontOption>
          virtualized={isVirtualized()}
          class='max-h-72'
          onInteractOutside={applyDraft}
          itemComponent={(itemProps) => (
            <FontItem item={itemProps.item} style={itemProps.style} />
          )}
        />
      </Combobox>
    </SettingsEntry>
  );
};
