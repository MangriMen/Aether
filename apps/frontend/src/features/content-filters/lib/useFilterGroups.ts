import { createMemo, type Accessor } from 'solid-js';

import type {
  ContentFilters,
  ContentFiltersLock,
  ContentSearchCapabilities,
} from '@/features/content';

import { CONTENT_ENVIRONMENTS, useCategoryLabel } from '@/features/content';
import {
  MOD_LOADER_NAMES,
  MOD_LOADERS,
  isModLoader,
  useMinecraftVersionManifest,
} from '@/features/minecraft';
import { useTranslation } from '@/shared/i18n';

import {
  isGroupLocked,
  OPEN_SOURCE_VALUE,
  selectedValues,
  type FilterGroupRef,
} from '../model/catalogFilters';
import { categoryGroupKey, type FilterGroup } from '../model/filterGroups';
import { cleanSourceText } from '../model/sourceText';

const option = (value: string, label?: string) => ({
  value,
  label: label ?? value,
});

/** The groups of the panel: only what the source says its search can filter by. */
export const useFilterGroups = (
  capabilities: Accessor<ContentSearchCapabilities | undefined>,
  filters: Accessor<ContentFilters>,
  lock: Accessor<ContentFiltersLock | undefined>,
) => {
  const [{ t }] = useTranslation();
  const categoryLabel = useCategoryLabel();
  const manifest = useMinecraftVersionManifest();

  const releases = createMemo(
    () =>
      manifest
        .data()
        ?.versions.filter(({ type }) => type === 'release')
        .map(({ id }) => id) ?? [],
  );

  const group = (
    ref: FilterGroupRef,
    key: string,
    title: string | undefined,
    options: FilterGroup['options'],
    extra?: Partial<FilterGroup>,
  ): FilterGroup => ({
    key,
    ref,
    title: title ?? key,
    options,
    selected: selectedValues(filters(), ref),
    isLocked: isGroupLocked(ref, lock()),
    isSingle: false,
    isClosedAtFirst: false,
    ...extra,
  });

  const gameVersions = () => {
    const listed = releases();
    // A picked snapshot is shown even though only releases are offered.
    const others = (filters().gameVersions ?? []).filter(
      (version) => !listed.includes(version),
    );

    return group(
      { kind: 'gameVersions' },
      'gameVersions',
      t('content.filters.groups.gameVersions'),
      [...others, ...listed].map((version) => option(version)),
      { onRetry: manifest.isFailed() ? manifest.refetch : undefined },
    );
  };

  const loaders = (isSingle: boolean) =>
    group(
      { kind: 'loaders' },
      'loaders',
      t('content.filters.groups.loaders'),
      // Vanilla is the search without a loader; an instance may still give it.
      (lock()?.loader
        ? (filters().loaders ?? []).filter(isModLoader)
        : MOD_LOADERS.filter((loader) => loader !== 'vanilla').sort()
      ).map((loader) => option(loader, MOD_LOADER_NAMES[loader])),
      { isSingle },
    );

  const categories = ({
    id,
    name,
    categories,
  }: ContentSearchCapabilities['categoryGroups'][number]) => {
    const key = categoryGroupKey(id);

    return group(
      { kind: 'categories', group: id },
      `category:${id}`,
      cleanSourceText(name ?? '') ||
        (key
          ? t(`content.filters.groups.${key}`)
          : cleanSourceText(categoryLabel(id))),
      categories.map((category) =>
        option(
          category.id,
          cleanSourceText(category.name ?? '') ||
            cleanSourceText(categoryLabel(category.id)) ||
            category.id,
        ),
      ),
    );
  };

  return createMemo((): FilterGroup[] => {
    const offered = capabilities();

    if (!offered) {
      return [];
    }

    const groups: FilterGroup[] = [];

    if (offered.gameVersions) {
      groups.push(gameVersions());
    }

    if (offered.loaders !== 'none') {
      groups.push(loaders(offered.loaders === 'one'));
    }

    groups.push(...offered.categoryGroups.map(categories));

    if (offered.environments) {
      groups.push(
        group(
          { kind: 'environments' },
          'environments',
          t('content.filters.groups.environments'),
          CONTENT_ENVIRONMENTS.map((side) =>
            option(side, t(`content.filters.environment.${side}`)),
          ),
          { isClosedAtFirst: true },
        ),
      );
    }

    if (offered.openSource) {
      groups.push(
        group(
          { kind: 'openSource' },
          'openSource',
          t('content.filters.groups.license'),
          [option(OPEN_SOURCE_VALUE, t('content.filters.openSource'))],
          { isClosedAtFirst: true },
        ),
      );
    }

    return groups;
  });
};
