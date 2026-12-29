import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import IconMdiClose from '~icons/mdi/close';
import IconMdiMagnify from '~icons/mdi/magnify';
import { Show } from 'solid-js';

import {
  isModLoader,
  MOD_LOADER_NAMES,
  MOD_LOADERS,
} from '@/features/minecraft';
import { useTranslation } from '@/shared/i18n';
import {
  CombinedTextField,
  CombinedTooltip,
  IconButton,
} from '@/shared/ui-kit';

import { useFilterOptions } from '../lib/useFilterOptions';
import {
  ANY,
  hasFilters,
  PLAYED_FILTERS,
  STATE_FILTERS,
  type FilterTarget,
  type InstanceFilters as Filters,
  type PlayedFilter,
  type StateFilter,
} from '../model/instanceFilter';
import { OneFilterSelect, SeveralFilterSelect } from './InstanceFilterSelect';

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
  /** What stands after the filters. */
  children?: JSX.Element;
};

/** The search and the filters above the list of instances. */
export const InstanceFilters: Component<InstanceFiltersProps> = (props) => {
  const [{ t }] = useTranslation();

  const { loaderCount, versionCount, stateCount, playedCount, versionOptions } =
    useFilterOptions(props);

  const change = (change: Partial<Filters>) => {
    props.onFiltersChange({ ...props.filters, ...change });
  };

  const searchLabel = () =>
    t('home.filters.search', { count: props.targets.length });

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
          'aria-label': searchLabel(),
          placeholder: searchLabel(),
        }}
        leadingIcons={
          <div class='px-2.5 my-px flex h-full items-center'>
            <IconMdiMagnify />
          </div>
        }
      />
      {/* Goes to the next line as a whole: the reset is not left alone on it. */}
      <div class='gap-2 flex flex-wrap items-center'>
        <OneFilterSelect
          title={t('home.filters.loader') ?? ''}
          anyValue={ANY}
          options={LOADER_OPTIONS}
          optionLabel={(value) =>
            isModLoader(value)
              ? MOD_LOADER_NAMES[value]
              : (t('home.filters.anyLoader') ?? value)
          }
          count={loaderCount}
          value={props.filters.loader}
          onChange={(value) =>
            change({ loader: isModLoader(value) ? value : null })
          }
        />
        <SeveralFilterSelect
          title={t('home.filters.version') ?? ''}
          options={versionOptions()}
          optionLabel={(value) => value}
          count={versionCount}
          value={props.filters.versions}
          onChange={(value) => change({ versions: value })}
        />
        <SeveralFilterSelect
          title={t('home.filters.states.title') ?? ''}
          options={STATE_OPTIONS}
          optionLabel={(value) =>
            t(`home.filters.states.${value as StateFilter}`) ?? value
          }
          count={stateCount}
          value={props.filters.states}
          onChange={(value) => change({ states: value as StateFilter[] })}
        />
        <OneFilterSelect
          title={t('home.filters.played.title') ?? ''}
          anyValue={ANY}
          options={PLAYED_OPTIONS}
          optionLabel={(value) =>
            value === ANY
              ? (t('home.filters.anyTime') ?? value)
              : (t(`home.filters.played.${value as PlayedFilter}`) ?? value)
          }
          count={playedCount}
          value={props.filters.played}
          onChange={(value) => change({ played: value as PlayedFilter | null })}
        />
        <Show when={hasFilters(props.filters)}>
          <CombinedTooltip
            label={t('home.filters.reset')}
            as={IconButton}
            variant='ghost'
            icon={IconMdiClose}
            onClick={() => props.onReset()}
          />
        </Show>
        {props.children}
      </div>
    </div>
  );
};
