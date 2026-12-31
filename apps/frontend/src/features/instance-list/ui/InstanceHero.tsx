import type { Component } from 'solid-js';

import { createEffect, Show } from 'solid-js';

import {
  getInstanceIconProps,
  InstanceIcon,
  InstanceIsland,
  InstanceMetaLine,
  useRunningInstancesContext,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import { useFitName } from '../lib/useFitName';
import {
  HERO_MENU_ATTRIBUTE,
  InstanceHeroActions,
  type InstanceHeroActionsProps,
} from './InstanceHeroActions';
import { InstanceHeroName } from './InstanceHeroName';

export type InstanceHeroProps = InstanceHeroActionsProps & {
  ref?: (element: HTMLElement) => void;
  /** With only a few instances the block has more of the page. */
  isLarge?: boolean;
};

// The share of the block the words stand in; a long name takes a wider one.
const WORDS_SHARES = [0.44, 0.5, 0.56, 0.6, 0.63] as const;

/** The last instance, at the top of the page: its name in large type and what can be done. */
export const InstanceHero: Component<InstanceHeroProps> = (props) => {
  const [{ t }] = useTranslation();

  const isUsual = () => !props.isLarge;
  const [, { get }] = useRunningInstancesContext();

  // The large block leaves the words all that its island does not take.
  const { fit, setBlock, setStack, setActions, setBox, setText } = useFitName(
    () => props.instance.name,
    () => (isUsual() ? WORDS_SHARES : undefined),
  );

  let section: HTMLElement | undefined;

  // With another instance in the block a press of the same button would do its thing to it.
  createEffect(
    () => props.instance.id,
    () => {
      if (section?.contains(document.activeElement)) {
        section.querySelector<HTMLElement>(`[${HERO_MENU_ATTRIBUTE}]`)?.focus();
      }
    },
  );

  return (
    <section
      ref={(element: HTMLElement) => {
        section = element;
        setBlock(element);
        props.ref?.(element);
      }}
      aria-label={t('home.hero.label')}
      data-flight-scope={props.instance.id}
      // 45% of the window, but a tall enough window keeps room under it for the filters and a
      // whole row of cards: 332px with the title bar.
      // No scroll anchor in it: its words move as the name is measured, and the list would be
      // scrolled after them, away from the place Back has brought it to.
      class={cn(
        `
          gap-4 mb-3 flex shrink-0 [--hero-height:clamp(148px,45vh,560px)]
          @container-size [overflow-anchor:none]
          [@media(min-height:600px)]:[--hero-height:clamp(148px,min(45vh,100vh-332px),560px)]
        `,
        {
          'h-(--hero-height)': isUsual(),
          // With only a few instances it takes what their cards leave of the page, and is never
          // lower than the usual one.
          'grow basis-(--hero-height)': props.isLarge,
        },
      )}
    >
      <div
        class={cn('flex min-w-0 flex-col justify-center', {
          'shrink-0 min-w-min': isUsual(),
          'flex-1': props.isLarge,
        })}
        style={{
          width: isUsual()
            ? `${WORDS_SHARES[fit().widthIndex]! * 100}%`
            : undefined,
        }}
      >
        <div ref={setStack}>
          {/* In a high block the picture stands over the name, in a low one beside the
              lines under it. Its words ask for no width: the buttons set the narrowest. */}
          <div class='grid grid-cols-[auto_minmax(0,1fr)] items-center contain-[inline-size]'>
            <Show when={props.instance.iconPath}>
              <InstanceIcon
                data-flight='picture'
                class='col-start-1 row-start-2 mr-3 size-11 min-[900px]:size-12 min-[1500px]:size-14 [@container(min-height:250px)]:row-start-1 [@container(min-height:250px)]:mr-0 [@container(min-height:250px)]:mb-2 [@container(min-height:250px)]:size-16 min-[1500px]:[@container(min-height:250px)]:mb-5 min-[1500px]:[@container(min-height:250px)]:size-22'
                {...getInstanceIconProps(props.instance)}
                alt=''
              />
            </Show>
            <InstanceHeroName
              ref={setBox}
              textRef={setText}
              class='col-span-2 row-start-1 mb-1.5 min-[900px]:mb-3 min-[1500px]:mb-5 [@container(min-height:250px)]:row-start-2'
              name={props.instance.name}
              size={fit().size}
              isClipped={fit().isClipped}
            />
            <InstanceMetaLine
              isSplit
              class='col-start-2 row-start-2 min-w-0 min-[1500px]:text-base [@container(min-height:250px)]:col-span-2 [@container(min-height:250px)]:col-start-1 [@container(min-height:250px)]:row-start-3'
              instance={props.instance}
            />
          </div>
          <div
            ref={setActions}
            class='mt-3 min-[900px]:mt-5 min-[1500px]:mt-7 w-max'
          >
            <InstanceHeroActions
              instance={props.instance}
              onMenuOpenChange={props.onMenuOpenChange}
              onDialogOpenChange={props.onDialogOpenChange}
            />
          </div>
        </div>
      </div>
      {/* The island stands a little right of the middle of what the words leave. */}
      <div
        class={cn({
          'flex min-w-0 flex-1': isUsual(),
          contents: props.isLarge,
        })}
      >
        <div class={cn('grow-65', { hidden: props.isLarge })} />
        <InstanceIsland
          data-flight='island'
          class={cn('h-full', {
            shrink: isUsual(),
            'max-w-[45%]': props.isLarge,
          })}
          id={props.instance.id}
          installStage={props.instance.installStage}
          timePlayed={props.instance.timePlayed}
          isPlaying={get(props.instance.id)?.isRunning}
        />
        <div class={cn('grow-35', { hidden: props.isLarge })} />
      </div>
    </section>
  );
};
