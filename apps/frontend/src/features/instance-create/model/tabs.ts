import type { DialogRootProps } from '@kobalte/core/dialog';

export const TABS = {
  Custom: 'custom',
  Import: 'import',
} as const;

export const TAB_VALUES = Object.values(TABS);

export type TabKey = (typeof TABS)[keyof typeof TABS];

/** The ways out of the dialog to another page; its opener knows where they lead. */
export type CreateInstanceExits = {
  onOpenPlugins?: () => void;
  onOpenModpacks?: () => void;
};

export type TabContentProps = {
  class?: string;
  /** The user has asked to close the dialog, which may still be on the screen. */
  isDismissed?: () => boolean;
} & CreateInstanceExits &
  Pick<DialogRootProps, 'onOpenChange'>;
