import type { Component } from 'solid-js';

import { FieldLabel } from '@/shared/ui-kit';

import { TechnicalText } from './TechnicalText';

/** A repository named in full, for the user to tell whether they trust it. */
export const PluginRepository: Component<{
  label: string | undefined;
  identifier: string;
}> = (props) => (
  <div class='gap-1 flex flex-col'>
    <FieldLabel>{props.label}</FieldLabel>
    <TechnicalText class='font-bold' value={props.identifier} />
  </div>
);
