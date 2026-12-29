import type { Component } from 'solid-js';

import { createEffect } from 'solid-js';

import { glideIn, type GlideGroup } from '../model/glide';

/**
 * Put inside floating content to make it move from the place of its neighbour. It lives as long
 * as the content does, which the component around the content does not.
 */
export const Glide: Component<{ group: GlideGroup }> = (props) => {
  let marker: HTMLSpanElement | undefined;

  createEffect(
    () => props.group,
    (group) => glideIn(marker!.parentElement!, group),
  );

  return <span ref={(element) => (marker = element)} hidden />;
};
