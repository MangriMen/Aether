import type { Component } from 'solid-js';

import IconMdiClose from '~icons/mdi/close';
import IconMdiMagnify from '~icons/mdi/magnify';
import { createMemo, Show } from 'solid-js';

import {
  isModLoader,
  MOD_LOADER_NAMES,
  MOD_LOADERS,
} from '@/features/minecraft';
import { useTranslation } from '@/shared/i18n';
import { CombinedTextField, IconButton } from '@/shared/ui-kit';

import {
  countByGroup,
  hasFilters,
  listVersions,
  PLAYED_FILTERS,
  STATE_FILTERS,
  type FilterGroup,
  type FilterTarget,
  type InstanceFilters as Filters,
  type PlayedFilter,
  type StateFilter,
} from '../model/instanceFilter';
import { InstanceFilterSelect } from './InstanceFilterSelect';

// Not an empty string: the list takes one for nothing chosen.
const ANY = 'any';

const LOADER_OPTIONS = [ANY, ...MOD_LOADERS];
const PLAYED_OPTIONS = [ANY, ...PLAYED_FILTERS];
const STATE_OPTIONS: string[] = [...STATE_FILTERS];

export type InstanceFiltersProps = {
  targets: readonly FilterTarget[];
  filters: Filters;
  query: string;
  onFiltersChange: (filters: Filters) => void;
  onQueryChange: (query: string) => void;
  onReset: () => void;
  inputRef: (element: HTMLInputElement) => void;
};

/** The search and the filters above the list of instances. */
export const InstanceFilters: Component<InstanceFiltersProps> = (props) => {
  const [{ t }] = useTranslation();

  const counts = (group: FilterGroup) =>
    createMemo(() =>
      countByGroup(
        props.targets,
        props.filters,
        props.query,
        Date.now(),
        group,
      ),
    );

  const loaders = counts('loader');
  const versions = counts('versions');
  const states = counts('states');
  const played = counts('played');

  // The same array while the versions are the same: a new one rebuilds an open list.
  const versionOptions = createMemo(
    () => listVersions(props.targets, props.filters.versions),
    {
      equals: (previous, next) => previous.join('\n') === next.join('\n'),
    },
  );

  const change = (change: Partial<Filters>) => {
    props.onFiltersChange({ ...props.filters, ...change });
  };

  return (
    <div
      role='search'
      aria-label={t('home.filters.label')}
      class='gap-2 flex flex-wrap items-center'
    >
      <CombinedTextField
        class='min-w-50 flex-1'
        value={props.query}
        onChange={props.onQueryChange}
        inputProps={{
          type: 'text',
          class: 'pl-10',
          ref: props.inputRef,
          'aria-label': t('home.filters.search', {
            count: props.targets.length,
          }),
          placeholder: t('home.filters.search', {
            count: props.targets.length,
          }),
        }}
        leadingIcons={
          <div class='px-2.5 my-px flex h-full items-center'>
            <IconMdiMagnify />
          </div>
        }
      />
      {/* Goes to the next line as a whole: the reset is not left alone on it. */}
      <div class='gap-2 flex flex-wrap items-center'>
        <InstanceFilterSelect
          title={t('home.filters.loader') ?? ''}
          anyValue={ANY}
          options={LOADER_OPTIONS}
          optionLabel={(value) =>
            isModLoader(value)
              ? MOD_LOADER_NAMES[value]
              : (t('home.filters.anyLoader') ?? value)
          }
          count={(value) =>
            value === ANY ? loaders().any : (loaders().byValue[value] ?? 0)
          }
          value={props.filters.loader}
          onChange={(value) =>
            change({ loader: isModLoader(value) ? value : null })
          }
        />
        <InstanceFilterSelect
          multiple
          dimEmpty
          title={t('home.filters.version') ?? ''}
          options={versionOptions()}
          optionLabel={(value) => value}
          count={(value) => versions().byValue[value] ?? 0}
          value={props.filters.versions}
          onChange={(value) => change({ versions: value })}
        />
        <InstanceFilterSelect
          multiple
          dimEmpty
          title={t('home.filters.states.title') ?? ''}
          options={STATE_OPTIONS}
          optionLabel={(value) =>
            t(`home.filters.states.${value as StateFilter}`) ?? value
          }
          count={(value) => states().byValue[value] ?? 0}
          value={props.filters.states}
          onChange={(value) => change({ states: value as StateFilter[] })}
        />
        <InstanceFilterSelect
          title={t('home.filters.played.title') ?? ''}
          anyValue={ANY}
          options={PLAYED_OPTIONS}
          optionLabel={(value) =>
            value === ANY
              ? (t('home.filters.anyTime') ?? value)
              : (t(`home.filters.played.${value as PlayedFilter}`) ?? value)
          }
          count={(value) =>
            value === ANY ? played().any : (played().byValue[value] ?? 0)
          }
          value={props.filters.played}
          onChange={(value) => change({ played: value as PlayedFilter | null })}
        />
        <Show when={hasFilters(props.filters)}>
          <IconButton
            variant='ghost'
            icon={IconMdiClose}
            title={t('home.filters.reset')}
            aria-label={t('home.filters.reset')}
            onClick={() => props.onReset()}
          />
        </Show>
      </div>
    </div>
  );
};
