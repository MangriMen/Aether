import type { TFunction } from '@/shared/i18n';

import type { Plugin } from './plugin';

type PluginOrigin = Plugin['origin'];

export const getOriginLabel = (origin: PluginOrigin, t: TFunction) => {
  switch (origin.type) {
    case 'release':
      return t('plugin.sourceGithub');
    case 'unconfirmed':
      return t('plugin.sourceUnconfirmed');
    case 'local':
      return t('plugin.sourceLocal');
  }
};

export const getOriginDescription = (origin: PluginOrigin, t: TFunction) => {
  switch (origin.type) {
    case 'release':
      return t('plugin.sourceGithubDescription', {
        identifier: origin.identifier,
      });
    case 'unconfirmed':
      return t('plugin.sourceUnconfirmedDescription');
    case 'local':
      return t('plugin.sourceLocalDescription');
  }
};
