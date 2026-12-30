import { createMemo, Show, type Component } from 'solid-js';

import type { SettingsEntryProps } from '@/shared/settings-layout';
import type { Option } from '@/shared/ui-kit';

import {
  getIslandMotion,
  getNoGpuNoteKey,
  ISLAND_MOTIONS,
  isMotionForbidden,
  useThemeContext,
  type IslandMotion,
} from '@/features/appearance';
import { isGpuMissing, isIslandStopped, retryIsland } from '@/features/world';
import { useTranslation } from '@/shared/i18n';
import { SettingsEntry, SettingsSelect } from '@/shared/settings-layout';

export type IslandMotionEntryProps = SettingsEntryProps;

export const IslandMotionEntry: Component<IslandMotionEntryProps> = (props) => {
  const [{ t }] = useTranslation();

  const [themeContext, { setIslandMotion }] = useThemeContext();

  const options = createMemo<Option<IslandMotion>[]>(() => [
    { value: ISLAND_MOTIONS.Full, name: t('settings.islandMotionFull') ?? '' },
    { value: ISLAND_MOTIONS.Swap, name: t('settings.islandMotionSwap') ?? '' },
    { value: ISLAND_MOTIONS.Off, name: t('settings.islandMotionOff') ?? '' },
  ]);

  const noGpuNoteKey = () =>
    getNoGpuNoteKey(themeContext, isGpuMissing(), isIslandStopped());

  const choose = (islandMotion: IslandMotion) => {
    setIslandMotion(islandMotion);
    retryIsland();
  };

  return (
    <SettingsEntry
      title={t('settings.islandMotion')}
      description={
        <div class='gap-2 flex flex-col'>
          <span>{t('settings.islandMotionDescription')}</span>
          <Show when={isMotionForbidden(themeContext)}>
            <span class='text-warning-soft-foreground'>
              {t('settings.islandMotionForbidden')}
            </span>
          </Show>
          <Show when={noGpuNoteKey()}>
            <span class='text-warning-soft-foreground'>
              {t(noGpuNoteKey()!)}
            </span>
          </Show>
        </div>
      }
      {...props}
    >
      <SettingsSelect
        class='w-52 min-w-52'
        options={options()}
        value={getIslandMotion(themeContext, isGpuMissing())}
        onChange={choose}
      />
    </SettingsEntry>
  );
};
