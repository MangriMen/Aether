import { For, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';

import type { ContentFactsData } from '../model/contentFacts';

import { ContentExternalLink } from './ContentExternalLink';
import { ContentField } from './ContentField';

export const ContentDonationsField: Component<{
  donations: ContentFactsData['donations'];
}> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <ContentField label={t('content.item.facts.support')}>
      <ul class='gap-1 flex flex-col items-start'>
        <For each={props.donations}>
          {(donation) => (
            <li>
              <ContentExternalLink
                href={donation.url}
                label={donation.site ?? t('content.item.facts.otherSite')}
              />
            </li>
          )}
        </For>
      </ul>
    </ContentField>
  );
};
