import type { ContentProviderEntry } from '@/features/content-browser';

import { contentProvidersToOptions } from '@/features/content-browser';
import { cleanPluginText } from '@/features/plugins';

/** The sources that can look a file up, to choose from, and the names of those that cannot. */
export const toSearchProviders = (providers: ContentProviderEntry[]) => ({
  options: contentProvidersToOptions(
    providers.filter((provider) => provider.identifiesFiles),
  ),
  unable: providers
    .filter((provider) => !provider.identifiesFiles)
    .map((provider) => cleanPluginText(provider.capability.name)),
});
