import type { ComponentProps, JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { Dynamic } from '@solidjs/web';
import IconMdiPackage from '~icons/mdi/package-variant';
import IconMdiPlus from '~icons/mdi/plus';

import { useTranslation } from '@/shared/i18n';
import { ARROW_NAV_ITEM_ATTRIBUTE } from '@/shared/ui-kit';

import { useAddInstance } from '../lib/useAddInstance';

const TILE_CLASS = `
  gap-2 p-2 min-h-40 flex flex-col items-center justify-center rounded-md
  border text-center text-sm font-medium text-muted-foreground outline-none
  hover:bg-secondary/hover hover:text-foreground
  focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset
  active:bg-secondary/active
`;

type AddTileProps = {
  icon: Component<ComponentProps<'svg'>>;
  label: JSX.Element;
  onClick: () => void;
};

const AddTile: Component<AddTileProps> = (props) => (
  <button
    type='button'
    class={TILE_CLASS}
    {...{ [ARROW_NAV_ITEM_ATTRIBUTE]: '' }}
    onClick={() => props.onClick()}
  >
    <Dynamic component={props.icon} class='size-6' aria-hidden='true' />
    {props.label}
  </button>
);

/** Stand after the cards of a few instances: a new one, or a ready one from the catalog. */
export const InstanceAddTiles: Component = () => {
  const [{ t }] = useTranslation();
  const { create, openCatalog } = useAddInstance();

  return (
    <>
      <AddTile icon={IconMdiPlus} label={t('home.add.new')} onClick={create} />
      <AddTile
        icon={IconMdiPackage}
        label={t('home.add.find')}
        onClick={openCatalog}
      />
    </>
  );
};
