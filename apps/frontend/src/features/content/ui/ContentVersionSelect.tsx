import type { Component } from 'solid-js';

import { MOD_LOADER_NAMES } from '@/features/minecraft';
import { useTranslation } from '@/shared/i18n';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui-kit';

import type { ContentVersion } from '../model/contentItem';

import { summarizeGameVersions } from '../model/gameVersions';

export type ContentVersionSelectProps = {
  versions: ContentVersion[];
  value: ContentVersion | undefined;
  onChange: (version: ContentVersion) => void;
  /** Names the control. */
  label: string | undefined;
};

/** A choice of one version of a content item, in one line; the list may be long. */
export const ContentVersionSelect: Component<ContentVersionSelectProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const describe = (version: ContentVersion) =>
    [
      version.versionType === 'release'
        ? version.versionNumber
        : `${version.versionNumber} (${t(
            `contentVersion.channels.${version.versionType}`,
          )})`,
      summarizeGameVersions(version.gameVersions),
      version.loaders.map((loader) => MOD_LOADER_NAMES[loader]).join(', '),
    ]
      .filter(Boolean)
      .join(' · ');

  return (
    <Select<ContentVersion>
      class='min-w-0'
      virtualized
      options={props.versions}
      optionValue='id'
      optionTextValue='versionNumber'
      // `undefined` would leave the selection to the select itself.
      value={props.value ?? null}
      onChange={(version) => version && props.onChange(version)}
      disallowEmptySelection
    >
      <SelectTrigger class='gap-2 min-w-0' aria-label={props.label}>
        <SelectValue<ContentVersion> class='min-w-0 truncate'>
          {(state) => {
            const selected = () => state.selectedOption();

            return <>{selected() && describe(selected())}</>;
          }}
        </SelectValue>
      </SelectTrigger>
      <SelectContent
        class='h-60'
        virtualized
        options={props.versions}
        optionValue='id'
        itemComponent={(itemProps) => (
          <SelectItem item={itemProps.item} style={itemProps.style}>
            <span class='block truncate'>
              {describe(itemProps.item.rawValue)}
            </span>
          </SelectItem>
        )}
      />
    </Select>
  );
};
