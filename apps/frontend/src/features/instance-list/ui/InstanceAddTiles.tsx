import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { Dynamic } from '@solidjs/web';
import IconMdiPackage from '~icons/mdi/package-variant';
import IconMdiPlus from '~icons/mdi/plus';

import { INSTANCE_TILE_HEIGHT_CLASS } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { ARROW_NAV_ITEM_ATTRIBUTE, CombinedTooltip } from '@/shared/ui-kit';
import { cn, createMediaQuery } from '@/shared/utils';

import { useAddInstance } from '../lib/useAddInstance';

// Under these widths a row with two or three tiles of instances has no room for the words of
// these ones.
const TWO_NARROW_QUERY = '(max-width: 959px)';
// Three are only there with no block above, when none of them can be read.
const THREE_NARROW_QUERY = '(max-width: 1279px)';

// Quieter than the tiles of the instances: no fill of its own.
const TILE_CLASS = `
  ${INSTANCE_TILE_HEIGHT_CLASS} flex shrink-0 items-center justify-center gap-2
  rounded-md border px-4 text-sm font-medium whitespace-nowrap
  text-muted-foreground outline-none
  hover:bg-secondary/hover hover:text-foreground
  focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset
  active:bg-secondary/active
`;

type AddTileProps = {
  icon: Component<ComponentProps<'svg'>>;
  label: string | undefined;
  /** Only the icon is seen: the words go to the tooltip. */
  isIconOnly: boolean;
  onClick: () => void;
};

const AddTile: Component<AddTileProps> = (props) => (
  <CombinedTooltip
    as='button'
    type='button'
    class={TILE_CLASS}
    label={props.label}
    disableTooltip={!props.isIconOnly}
    placement='top'
    {...{ [ARROW_NAV_ITEM_ATTRIBUTE]: '' }}
    onClick={() => props.onClick()}
  >
    <Dynamic component={props.icon} class='size-5' aria-hidden='true' />
    <span class={cn({ 'sr-only': props.isIconOnly })}>{props.label}</span>
  </CombinedTooltip>
);

export type InstanceAddTilesProps = {
  /** How many tiles of instances stand in the row with them. */
  neighbours: number;
};

/** Stand after the tiles of a few instances: a new one, or a ready one from the catalog. */
export const InstanceAddTiles: Component<InstanceAddTilesProps> = (props) => {
  const [{ t }] = useTranslation();
  const { create, openCatalog } = useAddInstance();

  const isNarrowForTwo = createMediaQuery(TWO_NARROW_QUERY);
  const isNarrowForThree = createMediaQuery(THREE_NARROW_QUERY);

  const isIconOnly = () => {
    if (props.neighbours > 2) {
      return isNarrowForThree();
    }

    return props.neighbours === 2 && isNarrowForTwo();
  };

  return (
    <>
      <AddTile
        icon={IconMdiPlus}
        label={t('home.add.new')}
        isIconOnly={isIconOnly()}
        onClick={create}
      />
      <AddTile
        icon={IconMdiPackage}
        label={t('home.add.find')}
        isIconOnly={isIconOnly()}
        onClick={openCatalog}
      />
    </>
  );
};
