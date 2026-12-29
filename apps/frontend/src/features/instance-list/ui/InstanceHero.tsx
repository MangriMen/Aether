import type { Component } from 'solid-js';

import { createEffect, Show } from 'solid-js';

import {
  getInstanceState,
  InstanceIcon,
  useRunningInstancesContext,
} from '@/features/instance';
import { MOD_LOADER_NAMES } from '@/features/minecraft';
import { formatPlayedHours, formatRelativeTime } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip } from '@/shared/ui-kit';

import { useFitName } from '../lib/useFitName';
import {
  HERO_MENU_ATTRIBUTE,
  InstanceHeroActions,
  type InstanceHeroActionsProps,
} from './InstanceHeroActions';

export type InstanceHeroProps = InstanceHeroActionsProps & {
  ref?: (element: HTMLElement) => void;
};

/** The last instance, at the top of the page: its name in large type and what can be done. */
export const InstanceHero: Component<InstanceHeroProps> = (props) => {
  const [{ t, locale }] = useTranslation();
  const [, { get }] = useRunningInstancesContext();

  const { fit, setBox, setText } = useFitName(() => props.instance.name);

  const activity = () => {
    const state = getInstanceState(
      props.instance.installStage,
      get(props.instance.id),
    );

    const when = () => {
      if (state === 'notInstalled') {
        return t('instance.notInstalled');
      }

      if (state) {
        return t(`home.hero.${state}`);
      }

      return props.instance.lastPlayed
        ? formatRelativeTime(props.instance.lastPlayed, locale())
        : t('instance.neverPlayed');
    };

    return [when(), formatPlayedHours(props.instance.timePlayed, locale())]
      .filter(Boolean)
      .join(' · ');
  };

  let section: HTMLElement | undefined;
  let hadFocus = false;

  // The buttons are built anew for another instance, and take the focus with them.
  createEffect(
    () => props.instance.id,
    () => {
      if (hadFocus && document.activeElement === document.body) {
        section
          ?.querySelector<HTMLElement>(`[${HERO_MENU_ATTRIBUTE}]`)
          ?.focus();
      }
    },
  );

  return (
    <section
      ref={(element: HTMLElement) => {
        section = element;
        props.ref?.(element);
      }}
      aria-label={t('home.hero.label')}
      onFocusIn={() => (hadFocus = true)}
      onFocusOut={(event: FocusEvent) => {
        // Gone to another place of the page, and not with a removed button.
        const to = event.relatedTarget as Element | null;

        if (to && !section?.contains(to) && !to.closest('[role]')) {
          hadFocus = false;
        }
      }}
      class={`
        gap-4 h-33 mb-3 flex shrink-0
        [@media(min-height:600px)]:h-39
        [@media(min-height:900px)]:h-59
      `}
    >
      <div class='gap-1 min-w-0 flex flex-1 flex-col'>
        <div
          ref={setBox}
          class='min-h-0 flex flex-1 flex-col justify-end overflow-hidden'
        >
          <h3
            ref={setText}
            class='instance-name line-clamp-2 pb-[0.1em] wrap-anywhere'
            style={{ 'font-size': `${fit().size ?? 24}px` }}
          >
            <CombinedTooltip
              label={props.instance.name}
              disableTooltip={!fit().isClipped}
              as='span'
            >
              {props.instance.name}
            </CombinedTooltip>
          </h3>
        </div>
        <p class='text-sm text-muted-foreground truncate'>
          {MOD_LOADER_NAMES[props.instance.loader]} {props.instance.gameVersion}
          {' · '}
          {activity()}
        </p>
        <Show when={props.instance.id} keyed>
          {(_id) => (
            <InstanceHeroActions
              instance={props.instance}
              onMenuOpenChange={props.onMenuOpenChange}
              onDialogOpenChange={props.onDialogOpenChange}
            />
          )}
        </Show>
      </div>
      <InstanceIcon
        class='rounded-lg h-full w-auto shrink-0'
        src={props.instance.iconPath ?? undefined}
        alt=''
      />
    </section>
  );
};
