import type { PluginInstallOutcomeDto } from '@/platform/bindings/plugin';
import type { TFunction } from '@/shared/i18n';

import { showToast } from '@/shared/ui-kit';

/** Says that the files of the plugin are in place, but the launcher has not taken them up. */
export const warnIfRestartRequired = (
  outcome: PluginInstallOutcomeDto,
  name: string,
  t: TFunction,
) => {
  if (outcome === 'restart_required') {
    showToast({
      title: t('plugins.restartRequired.title'),
      description: t('plugins.restartRequired.description', { name }),
      variant: 'warning',
    });
  }
};
