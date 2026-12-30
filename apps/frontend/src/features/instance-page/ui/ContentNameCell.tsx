import { Show } from 'solid-js';

import type { ContentFile } from '@/features/content';

import {
  getContentFileAuthor,
  isContentFileAuthorPending,
  getContentFileDisplayTitle,
  getContentFileIconSrc,
  isLocalContentFile,
} from '@/features/content';
import { useTranslation } from '@/shared/i18n';
import { Image, Skeleton } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

interface ContentNameCellProps {
  file: ContentFile;
}

export const ContentNameCell = (props: ContentNameCellProps) => {
  const [{ t }] = useTranslation();

  const subtitle = () =>
    isLocalContentFile(props.file)
      ? t('common.local')
      : getContentFileAuthor(props.file);

  return (
    <span class='gap-2 inline-flex items-center'>
      {/* Not the icon of an instance: content without a picture gets no world of its own. */}
      <Image
        class='size-8 shrink-0 overflow-hidden'
        imgClass='object-contain'
        src={getContentFileIconSrc(props.file)}
      />
      <span class='inline-flex flex-col'>
        <span
          class={cn('font-medium', {
            'text-muted-foreground': props.file.disabled,
          })}
        >
          {getContentFileDisplayTitle(props.file)}
        </span>
        <Show
          when={subtitle()}
          fallback={
            <Show when={isContentFileAuthorPending(props.file)}>
              <Skeleton width={80} height={16} radius={4} />
            </Show>
          }
        >
          {(text) => <span class='text-muted-foreground'>{text()}</span>}
        </Show>
      </span>
    </span>
  );
};
