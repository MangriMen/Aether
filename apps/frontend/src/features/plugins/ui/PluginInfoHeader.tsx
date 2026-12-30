import { Show, type Component } from 'solid-js';

import { ErrorDetails } from '@/features/errors';
import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import type { Plugin } from '../model/plugin';

import {
  getTranslatedStateLabel,
  getStateReasonDetails,
  getTranslatedStateReason,
} from '../model/pluginState';
import { cleanPluginText } from '../model/pluginText';
import { PluginApiCompatibilityBadge } from './PluginApiCompatibilityBadge';
import { PluginSourceBadge } from './PluginSourceBadge';

export type PluginInfoHeaderProps = {
  name: string;
  version: string;
  apiVersion?: string | null;
  /** Omit when verification does not apply (e.g. a not yet installed plugin). */
  verified?: boolean;
  authors?: string | null;
  description?: string | null;
  /** Installed plugin whose refusal reason (`Incompatible`/`Failed`) is shown. */
  plugin?: Pick<Plugin, 'state' | 'stateReason'>;
  class?: string;
};

/**
 * Reusable header info block showing plugin name, version, API badge,
 * authors, and description. Meant to be placed inside a parent flex row
 * alongside an image/icon.
 */
export const PluginInfoHeader: Component<PluginInfoHeaderProps> = (props) => {
  const [{ t }] = useTranslation();

  const refusal = () => {
    const title =
      props.plugin && getTranslatedStateLabel(props.plugin.state, t);

    if (!props.plugin || !title) {
      return null;
    }

    return {
      title,
      reason: getTranslatedStateReason(props.plugin.stateReason, t),
      details: getStateReasonDetails(props.plugin.stateReason),
    };
  };

  return (
    <div class={cn('flex flex-col', props.class)}>
      {/* Title + version + badge */}
      <div class='gap-x-2 flex flex-wrap items-end'>
        <h2 class='line-clamp-2 min-w-0 text-lg font-semibold wrap-anywhere'>
          {cleanPluginText(props.name)}
        </h2>
        <div class='min-w-0 gap-1 flex items-end'>
          <span class='line-clamp-2 min-w-0 wrap-anywhere text-muted-foreground'>
            <bdi>{props.version}</bdi>
          </span>
          <Show when={props.apiVersion}>
            {(apiVersion) => (
              <PluginApiCompatibilityBadge
                class='mb-0.75'
                apiVersion={apiVersion()}
              />
            )}
          </Show>
          <Show
            when={
              props.verified === undefined
                ? undefined
                : { value: props.verified }
            }
          >
            {(verified) => (
              <PluginSourceBadge class='mb-0.75' verified={verified().value} />
            )}
          </Show>
        </div>
      </div>
      {/* Why the core refused to run the plugin */}
      <Show when={refusal()}>
        {(r) => (
          <>
            <span class='text-sm text-destructive-soft-foreground wrap-break-word'>
              {r().title}: {r().reason}
            </span>
            <Show when={r().details}>
              {(details) => <ErrorDetails details={details()} />}
            </Show>
          </>
        )}
      </Show>
      {/* Authors */}
      <Show when={props.authors}>
        {(authors) => (
          <span class='line-clamp-2 text-sm wrap-anywhere text-muted-foreground'>
            {cleanPluginText(authors())}
          </span>
        )}
      </Show>
      {/* Description */}
      <Show when={props.description}>
        {/* The height is limited: a long one would push the tabs under it out of reach. */}
        <span class='my-1 max-h-24 text-sm wrap-anywhere overflow-y-auto'>
          {props.description}
        </span>
      </Show>
    </div>
  );
};
