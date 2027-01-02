import type { Component } from 'solid-js';

import IconMdiOpenInNew from '~icons/mdi/open-in-new';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

import { getSite, type ManualDownload } from '../model/manualDownloads';

export type ManualDownloadRowProps = {
  file: ManualDownload;
  onOpenFolder: () => void;
};

/** A file to download: its page, and the place it goes to. */
export const ManualDownloadRow: Component<ManualDownloadRowProps> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <li class='gap-x-3 gap-y-1 py-2 text-sm flex flex-wrap items-center'>
      <div class='min-w-48 flex flex-1 flex-col'>
        <span class='font-medium wrap-anywhere'>{props.file.name}</span>
        <span class='text-muted-foreground break-all select-text'>
          {props.file.path}
        </span>
      </div>
      <div class='gap-1 flex shrink-0 items-center'>
        <Button
          size='sm'
          variant='ghost'
          aria-label={`${t('instance.openFolder')}: ${props.file.name}`}
          onClick={() => props.onOpenFolder()}
        >
          {t('instance.openFolder')}
        </Button>
        {/* The webview hands a new window to the system browser. */}
        <Button
          as='a'
          size='sm'
          variant='secondary'
          class='max-w-60'
          href={props.file.url}
          target='_blank'
          rel='noreferrer'
          aria-label={`${getSite(props.file.url)}: ${props.file.name}`}
          trailingIcon={IconMdiOpenInNew}
        >
          <span class='truncate'>{getSite(props.file.url)}</span>
        </Button>
      </div>
    </li>
  );
};
