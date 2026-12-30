import { createMemo, type Accessor } from 'solid-js';

import type {
  ContentFilters,
  ContentFiltersLock,
  ContentSearchCapabilities,
} from '@/features/content';

import {
  CONTENT_ENVIRONMENTS,
  isContentEnvironment,
  useCategoryLabel,
} from '@/features/content';
import {
  MOD_LOADER_NAMES,
  MOD_LOADERS,
  isModLoader,
  useMinecraftVersionManifest,
} from '@/features/minecraft';
import { useTranslation } from '@/shared/i18n';

import {
  groupLock,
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

  const instanceValue = (ref: FilterGroupRef) => {
    const value = groupLock(ref, lock())?.value;

    return value !== undefined && isModLoader(value)
      ? MOD_LOADER_NAMES[value]
      : value;
  };

  const group = (
    ref: FilterGroupRef,
    title: string | undefined,
    options: FilterGroup['options'],
    extra?: Partial<FilterGroup>,
  ): FilterGroup => {
    const key = ref.kind === 'categories' ? `category:${ref.group}` : ref.kind;

    return {
      key,
      ref,
      title: title ?? key,
      options,
      selected: selectedValues(filters(), ref),
      isLocked: isGroupLocked(ref, lock()),
      instanceValue: instanceValue(ref),
      isSingle: false,
      isClosedAtFirst: false,
      ...extra,
    };
  };

  const gameVersions = () => {
    const listed = releases();
    // A picked snapshot is shown even though only releases are offered.
    const others = (filters().gameVersions ?? []).filter(
      (version) => !listed.includes(version),
    );

    return group(
      { kind: 'gameVersions' },
      t('content.filters.groups.gameVersions'),
      [...others, ...listed].map((version) => option(version)),
      { onRetry: manifest.isFailed() ? manifest.refetch : undefined },
    );
  };

  const loaders = (isSingle: boolean) =>
    group(
      { kind: 'loaders' },
      t('content.filters.groups.loaders'),
      // Vanilla is the search without a loader; an instance may still give it.
      (isGroupLocked({ kind: 'loaders' }, lock())
        ? (filters().loaders ?? []).filter(isModLoader)
        : MOD_LOADERS.filter((loader) => loader !== 'vanilla').sort()
      ).map((loader) => option(loader, MOD_LOADER_NAMES[loader])),
      { isSingle },
    );

  const categoryTitle = (id: string, name?: string | null) => {
    const key = categoryGroupKey(id);

    return (
      cleanSourceText(name ?? '') ||
      (key
        ? t(`content.filters.groups.${key}`)
        : cleanSourceText(categoryLabel(id)))
    );
  };

  const categoryName = (id: string, name?: string | null) =>
    cleanSourceText(name ?? '') || cleanSourceText(categoryLabel(id)) || id;

  const categories = ({
    id,
    name,
    categories,
  }: ContentSearchCapabilities['categoryGroups'][number]) =>
    group(
      { kind: 'categories', group: id },
      categoryTitle(id, name),
      categories.map((category) =>
        option(category.id, categoryName(category.id, category.name)),
      ),
    );

  const pickedTitle = (ref: FilterGroupRef) => {
    if (ref.kind === 'categories') {
      return categoryTitle(ref.group);
    }

    return t(
      `content.filters.groups.${ref.kind === 'openSource' ? 'license' : ref.kind}`,
    );
  };

  const pickedLabel = (ref: FilterGroupRef, value: string) => {
    switch (ref.kind) {
      case 'categories':
        return categoryName(value);
      case 'loaders':
        return isModLoader(value) ? MOD_LOADER_NAMES[value] : value;
      case 'environments':
        return isContentEnvironment(value)
          ? t(`content.filters.environment.${value}`)
          : value;
      case 'openSource':
        return t('content.filters.openSource');
      default:
        return value;
    }
  };

  /** A pick the source was not heard to offer is still searched by: it has to be taken back. */
  const addPicked = (groups: FilterGroup[]) => {
    const refs: FilterGroupRef[] = [
      { kind: 'gameVersions' },
      { kind: 'loaders' },
      ...[...new Set(filters().categories?.map((pick) => pick.group))].map(
        (id): FilterGroupRef => ({ kind: 'categories', group: id }),
      ),
      { kind: 'environments' },
      { kind: 'openSource' },
    ];

    for (const ref of refs) {
      const picked = group(ref, pickedTitle(ref), []);
      const index = groups.findIndex(({ key }) => key === picked.key);
      const known = groups[index]?.options ?? [];
      const missing = picked.selected
        .filter((value) => !known.some((offered) => offered.value === value))
        .map((value) => option(value, pickedLabel(ref, value)));

      // An unlocked group with nothing picked is where its lock is put back from.
      const isUnlocked = picked.instanceValue !== undefined && !picked.isLocked;

      if (missing.length === 0 && !(isUnlocked && index === -1)) {
        continue;
      }

      if (index === -1) {
        groups.push({ ...picked, options: missing });
      } else {
        groups[index] = { ...groups[index]!, options: [...known, ...missing] };
      }
    }

    return groups;
  };

  return createMemo((): FilterGroup[] => {
    const offered = capabilities();

    if (!offered) {
      return addPicked([]);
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
          t('content.filters.groups.license'),
          [option(OPEN_SOURCE_VALUE, t('content.filters.openSource'))],
          { isClosedAtFirst: true },
        ),
      );
    }

    // From a complete answer, what is not offered is taken out of the picks instead.
    return offered.categoriesUnavailable ? addPicked(groups) : groups;
  });
};
