import { Show, type Component } from 'solid-js';

import type { SettingsEntryProps } from '@/shared/settings-layout';

import { useThemeContext } from '@/features/appearance';
import { useTranslation } from '@/shared/i18n';
import { SettingsEntry, useSettingsEntryLabel } from '@/shared/settings-layout';
import { Switch, SwitchControl, SwitchThumb } from '@/shared/ui-kit';

export type PageFlightsEntryProps = SettingsEntryProps;

export const PageFlightsEntry: Component<PageFlightsEntryProps> = (props) => {
  const [{ t }] = useTranslation();

  const [themeContext, { setPageFlights }] = useThemeContext();

  return (
    <SettingsEntry
      title={t('settings.pageFlights')}
      description={
        <div class='gap-2 flex flex-col'>
          <span>{t('settings.pageFlightsDescription')}</span>
          <Show when={themeContext.isPageFlightsStopped}>
            <span class='text-warning-soft-foreground'>
              {t('settings.pageFlightsStopped')}
            </span>
          </Show>
        </div>
      }
      {...props}
    >
      <Switch checked={themeContext.pageFlights} onChange={setPageFlights}>
        <SwitchControl {...useSettingsEntryLabel()}>
          <SwitchThumb />
        </SwitchControl>
      </Switch>
    </SettingsEntry>
  );
};
