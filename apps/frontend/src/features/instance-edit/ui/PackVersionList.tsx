import { createMemo, createSignal, For, Show, type Component } from 'solid-js';

import type { ContentVersion } from '@/features/content';

import { useTranslation } from '@/shared/i18n';
import { CombinedPagination } from '@/shared/ui-kit';

import { PackVersionRow } from './PackVersionRow';

/** Some packs have hundreds of versions, too many rows to draw at once. A page needs no scrolling. */
const PAGE_SIZE = 6;

export type PackVersionListProps = {
  versions: ContentVersion[];
  installedId: ContentVersion['id'];
  blocked: boolean;
  onChoose: (version: ContentVersion) => void;
};

/** The versions from the newest, opened at the page of the installed one. */
export const PackVersionList: Component<PackVersionListProps> = (props) => {
  const [{ t }] = useTranslation();

  const sorted = createMemo(() =>
    [...props.versions].sort(
      (a, b) => Date.parse(b.datePublished) - Date.parse(a.datePublished),
    ),
  );

  const installedPage = createMemo(() => {
    const index = sorted().findIndex(({ id }) => id === props.installedId);

    return Math.floor(Math.max(index, 0) / PAGE_SIZE) + 1;
  });

  const [chosenPage, setChosenPage] = createSignal<number>();

  const pageCount = () => Math.ceil(sorted().length / PAGE_SIZE);
  const page = () => Math.min(chosenPage() ?? installedPage(), pageCount());

  const versionsOfPage = createMemo(() =>
    sorted().slice((page() - 1) * PAGE_SIZE, page() * PAGE_SIZE),
  );

  return (
    <Show
      when={sorted().length > 0}
      fallback={
        <p class='text-sm text-muted-foreground'>
          {t('instance.instanceSettings.versionsEmpty')}
        </p>
      }
    >
      <ul>
        <For each={versionsOfPage()} keyed={(version) => version.id}>
          {(version) => (
            <PackVersionRow
              version={version()}
              isInstalled={version().id === props.installedId}
              disabled={props.blocked}
              onChoose={() => props.onChoose(version())}
            />
          )}
        </For>
      </ul>
      <Show when={pageCount() > 1}>
        <CombinedPagination
          class='justify-self-end'
          siblingCount={1}
          count={pageCount()}
          page={page()}
          onPageChange={setChosenPage}
        />
      </Show>
    </Show>
  );
};
