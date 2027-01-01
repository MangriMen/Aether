import IconMdiFileSearch from '~icons/mdi/file-search-outline';
import { Show, type Component } from 'solid-js';

import type { ContentFile } from '@/features/content';

import { useTranslation } from '@/shared/i18n';
import { Button, CombinedTooltip } from '@/shared/ui-kit';
import { createMediaQuery } from '@/shared/utils';

import { useFindSources } from '../lib/useFindSources';

/** Where the text would take the room of the search beside it. */
const NARROW_QUERY = '(max-width: 899px)';

export type FindSourcesButtonProps = {
  instanceId: string;
  files: ContentFile[];
};

/** Above the list of content, while any of it has no source. */
export const FindSourcesButton: Component<FindSourcesButtonProps> = (props) => {
  const [{ t }] = useTranslation();

  const sources = useFindSources(
    () => props.instanceId,
    () => props.files,
  );
  const isNarrow = createMediaQuery(NARROW_QUERY);
  const label = () => t('instance.linkSources.action');

  return (
    <Show when={sources.hasFiles()}>
      {/* `aria-disabled`, not `disabled`: the keyboard reaches it and hears why. */}
      <CombinedTooltip
        as={Button}
        label={sources.blockedReason() ?? label()}
        disableTooltip={!sources.blockedReason() && !isNarrow()}
        variant='secondary'
        class='
          shrink-0
          aria-disabled:cursor-not-allowed aria-disabled:opacity-50
        '
        size={isNarrow() ? 'icon' : 'default'}
        leadingIcon={IconMdiFileSearch}
        aria-label={isNarrow() ? label() : undefined}
        aria-disabled={sources.blockedReason() ? 'true' : undefined}
        onClick={sources.open}
      >
        <Show when={!isNarrow()}>{label()}</Show>
      </CombinedTooltip>
    </Show>
  );
};
