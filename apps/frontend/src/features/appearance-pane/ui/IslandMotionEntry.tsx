import { createMemo, Show, type Component } from 'solid-js';

import type { SettingsEntryProps } from '@/shared/settings-layout';
import type { Option } from '@/shared/ui-kit';

import {
  ISLAND_MOTIONS,
  useThemeContext,
  type IslandMotion,
} from '@/features/appearance';
import { useTranslation } from '@/shared/i18n';
import { SettingsEntry, SettingsSelect } from '@/shared/settings-layout';

export type IslandMotionEntryProps = SettingsEntryProps;

export const IslandMotionEntry: Component<IslandMotionEntryProps> = (props) => {
  const [{ t }] = useTranslation();

  const [themeContext, { setIslandMotion }] = useThemeContext();

  const options = createMemo<Option<IslandMotion>[]>(() => [
    { value: ISLAND_MOTIONS.Swap, name: t('settings.islandMotionSwap') ?? '' },
    { value: ISLAND_MOTIONS.Off, name: t('settings.islandMotionOff') ?? '' },
  ]);

  // Either of them holds the island still whatever is chosen here.
  const isForbidden = () =>
    themeContext.disableAnimations || themeContext.prefersReducedMotion;

  return (
    <SettingsEntry
      title={t('settings.islandMotion')}
      description={
        <div class='gap-2 flex flex-col'>
          <span>{t('settings.islandMotionDescription')}</span>
          <Show when={isForbidden()}>
            <span class='text-warning-soft-foreground'>
              {t('settings.islandMotionForbidden')}
            </span>
          </Show>
        </div>
      }
      {...props}
    >
      <SettingsSelect
        class='w-52 min-w-52'
        options={options()}
        value={themeContext.islandMotion}
        onChange={setIslandMotion}
      />
    </SettingsEntry>
  );
};
