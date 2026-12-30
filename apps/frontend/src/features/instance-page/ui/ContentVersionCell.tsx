import { useParams } from '@solidjs/router';
import { createMemo, Match, Show, Switch } from 'solid-js';

import type { ContentFile } from '@/features/content';

import {
  getContentFileVersionHref,
  getContentFileVersionNumber,
  getContentFileVersionState,
} from '@/features/content';
import { useTranslation } from '@/shared/i18n';

interface ContentVersionCellProps {
  file: ContentFile;
}

export const ContentVersionCell = (props: ContentVersionCellProps) => {
  const [{ t }] = useTranslation();
  const params = useParams();

  const href = () => getContentFileVersionHref(props.file, params.id);

  const state = createMemo(() => getContentFileVersionState(props.file));
  const versionNumber = () => getContentFileVersionNumber(props.file);

  return (
    <span class='text-muted-foreground inline-flex flex-col'>
      <Switch>
        <Match when={state() === 'known'}>
          <Show when={href()} fallback={<span>{versionNumber()}</span>}>
            {(link) => (
              <a href={link()} class='hover:text-foreground hover:underline'>
                {versionNumber()}
              </a>
            )}
          </Show>
        </Match>
        <Match when={state() === 'pending'}>
          <span>{t('common.loading')}</span>
        </Match>
        <Match when>
          <span>{t('common.unknown')}</span>
        </Match>
      </Switch>
      <span>{props.file.fileName}</span>
    </span>
  );
};
